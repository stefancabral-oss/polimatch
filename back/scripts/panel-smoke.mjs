import assert from "node:assert/strict";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import pg from "pg";
import CATALOG from "../../shared/elections-2026.json" with { type: "json" };
import { SMALL_CUT_MIN } from "../../shared/panel-analysis.js";
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { PROFILE_CONSENT_VERSION } from "../../shared/profile.js";
import { CONSENT_VERSION, CONSENT_VERSION_PREVIOUS, isValidCpf } from "../../shared/registration.js";
import { createApprovedTestRegistry } from "../test-support/editorial-fixtures.js";
import { requireDisposableDatabase } from "../test-support/disposable-db.js";
import { createHttpApp } from "../src/http-app.js";
import { PANEL_EMAILS_ENV, PANEL_SESSION_HOURS } from "../src/panel-access.js";
import { PANEL_ACCESS_PAGE, PANEL_INVALID_TARGET, PANEL_MIGRATION_ID, PANEL_PEOPLE_PAGE, PANEL_ROUTES } from "../src/panel-store.js";
import { cpfPseudonym } from "../src/registration-store.js";
import { createTopicStore } from "../src/topic-store.js";

// Painel interno dos dados (ICM 89, #381, decisão 0018) contra um PostgreSQL
// de verdade, pelas rotas. Roda só no banco descartável do workflow de
// integração. O store e o servidor são criados como em produção; só a
// conferência do Google é de mentira, para a entrada não sair da máquina.
// A conta que abre o painel é painel@example.test. Nenhum e-mail, nome ou
// CPF de verdade entra aqui.
const connection = requireDisposableDatabase();

const OWNER_EMAIL = "painel@example.test";
const SECRET = "segredo-do-smoke-do-painel-com-mais-de-32-caracteres";
// Códigos do IBGE: São Paulo e Campinas (SP), Rio de Janeiro (RJ), Goiânia (GO).
const SAO_PAULO = 3550308;
const CAMPINAS = 3509502;
const RIO = 3304557;
const GOIANIA = 5208707;
// Um dia que nenhum outro smoke usa: os 14 dias do painel só têm o que este cria.
const START = new Date("2037-06-20T15:00:00.000Z");
const TODAY = "2037-06-20";
let now = START;
const advance = (milliseconds) => { now = new Date(now.getTime() + milliseconds); };
const HOUR = 60 * 60 * 1000;
const run = randomBytes(3).toString("hex");

const options = {
  candidateRegistry: createApprovedTestRegistry(CATALOG.map((person) => person.id)),
  clock: () => now,
  photoSurveys: PHOTO_SURVEYS,
};
const store = createTopicStore(connection, options);
const audit = new pg.Pool({ connectionString: connection });

const count = async (table, where = "", values = []) => Number((await audit.query(`SELECT count(*) AS total FROM ${table} ${where}`, values)).rows[0].total);
const columnsOf = async (table) => (await audit.query(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
  WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table])).rows;
const indexesOf = async (table) => (await audit.query("SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = current_schema() AND tablename = $1 ORDER BY indexname", [table])).rows;
const schemaPicture = async () => ({
  sessions: await columnsOf("player_sessions"),
  events: await columnsOf("panel_access_events"),
  sessionIndexes: await indexesOf("player_sessions"),
  eventIndexes: await indexesOf("panel_access_events"),
  migrations: await count("schema_migrations"),
  sequence: (await audit.query("SELECT last_value, is_called FROM panel_access_events_id_seq")).rows[0],
});

// --- A migração: aditiva, e roda duas vezes sem mudar nada ---
await store.init();
const firstPicture = await schemaPicture();
await store.init();
assert.deepEqual(await schemaPicture(), firstPicture, "a segunda instalação não muda nada");
assert.equal(await count("schema_migrations", "WHERE id = $1", [PANEL_MIGRATION_ID]), 1);
assert.deepEqual(
  firstPicture.sessions.find((column) => column.column_name === "panel_until"),
  { column_name: "panel_until", data_type: "timestamp with time zone", is_nullable: "YES", column_default: null },
  "a coluna nova da sessão é nula e sem padrão",
);
// As colunas de antes da sessão continuam as mesmas, na mesma ordem.
assert.deepEqual(firstPicture.sessions.map((column) => column.column_name), ["session_hash", "player_id", "expires_at", "created_at", "panel_until"]);
assert.deepEqual(firstPicture.events.map((column) => [column.column_name, column.data_type, column.is_nullable]), [
  ["id", "bigint", "NO"],
  ["player_id", "uuid", "NO"],
  ["route", "text", "NO"],
  ["target", "text", "NO"],
  ["at", "timestamp with time zone", "NO"],
]);
assert.match(firstPicture.events.find((column) => column.column_name === "target").column_default, /^''/);
assert.match(firstPicture.events.find((column) => column.column_name === "at").column_default, /now\(\)/);

// --- O servidor, com a lista de quem abre ---
const env = { PHOTO_SURVEYS_ENABLED: "true", VOTER_NETWORK_SECRET: SECRET, [PANEL_EMAILS_ENV]: OWNER_EMAIL };
const logs = [];
const logger = Object.fromEntries(["debug", "info", "warn", "error"].map((level) => [level, (entry) => logs.push(entry)]));
// A credencial de mentira é a identidade em JSON, como o Google a devolveria conferida.
const googleIdentity = { configured: true, verify: async (credential) => JSON.parse(credential) };
const app = createHttpApp({ store, googleIdentity, env, logger, clock: () => now });
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve, reject) => {
  server.once("listening", resolve);
  server.once("error", reject);
});
const baseUrl = `http://127.0.0.1:${server.address().port}`;

// Tudo o que o servidor respondeu, para conferir no fim que nada vazou.
const bodies = [];
async function request(path, { token, method = "GET", body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  bodies.push(text);
  const type = response.headers.get("content-type") || "";
  return { status: response.status, type, cache: response.headers.get("cache-control"), text, json: type.startsWith("application/json") ? JSON.parse(text) : null };
}
const read = async (path, token) => {
  const answer = await request(path, { token });
  assert.equal(answer.status, 200, `${path}: ${answer.text.slice(0, 200)}`);
  assert.equal(answer.cache, "no-store", path);
  return answer.json;
};

function newCpf() {
  for (;;) {
    const base = Array.from({ length: 9 }, () => randomInt(10));
    const digit = (digits, weight) => {
      const rest = (digits.reduce((sum, value, index) => sum + value * (weight - index), 0) * 10) % 11;
      return rest === 10 ? 0 : rest;
    };
    const first = digit(base, 10);
    const cpf = [...base, first, digit([...base, first], 11)].join("");
    if (isValidCpf(cpf)) return cpf;
  }
}

const subjects = [];
const cpfCodes = [];
// A entrada passa pela rota, como no aplicativo. `email` é o que o Google
// informaria; `verified`, se ele diz que o e-mail é conferido.
async function signIn({ subject = `panel-smoke-${randomUUID()}`, name, email = `${randomBytes(4).toString("hex")}@example.test`, verified = true } = {}) {
  if (!subjects.includes(subject)) subjects.push(subject);
  const answer = await request("/api/auth/google", { method: "POST", body: { credential: JSON.stringify({ subject, displayName: name, avatarUrl: "", email, emailVerified: verified }) } });
  assert.equal(answer.status, 200, answer.text);
  const playerId = (await audit.query("SELECT player_id FROM player_identities WHERE provider = 'google' AND subject = $1", [subject])).rows[0].player_id;
  return { subject, name, token: answer.json.sessionToken, panel: answer.json.panel, hasPanelField: Object.hasOwn(answer.json, "panel"), playerId };
}
async function register(account, { state = "SP", city = SAO_PAULO, ageRange = "25-34", gender = "mulher", oldConsent = false } = {}) {
  const cpfHash = cpfPseudonym(newCpf(), SECRET);
  cpfCodes.push(cpfHash);
  const done = await store.registerCpf({
    recoveryKey: account.token, cpfHash, ageRange, gender, state,
    ...(oldConsent ? { consentVersion: CONSENT_VERSION_PREVIOUS } : { cityCode: city, consentVersion: CONSENT_VERSION }),
  });
  assert.equal(done.status, "created");
  return account;
}
const person = async (name, registration) => register(await signIn({ name }), registration);

const JPEG = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(64)]);
async function createSurvey(account, photoCount, title) {
  const photoIds = [];
  for (let index = 0; index < photoCount; index += 1) photoIds.push((await store.uploadPhoto({ recoveryKey: account.token, type: "image/jpeg", bytes: JPEG() })).photoId);
  const survey = await store.createSurvey({ recoveryKey: account.token, title, photoIds });
  return { id: survey.id, title, photoIds };
}
// Responde um lote da criada: em cada duelo escolhe a foto que vem antes em
// `order`, com superlike na primeira de `order`. `duelMs` é o tempo de cada
// duelo, ou nada (o aplicativo de antes não manda tempo).
async function answer(account, survey, order, duelMs) {
  const drawn = await store.createdSurveyDraw(account.token, survey.id, { next: true });
  const rank = new Map(order.map((id, index) => [id, index]));
  const pickIds = drawn.draw.groups.map(([left, right]) => (rank.get(left) < rank.get(right) ? left : right));
  const done = await store.createdSurveyRespond({
    recoveryKey: account.token, surveyId: survey.id, answerId: randomUUID(), pickIds, superIds: [order[0]], round: drawn.round,
    ...(duelMs ? { duelMs } : {}),
  });
  assert.equal(done.status, "created");
  return { groups: drawn.draw.groups, pickIds, duelMs: duelMs || [] };
}

// Uma resposta posta direto no banco, com as duplas escolhidas pelo teste: o
// sorteio do servidor é ao acaso, e "contra a corrente" e as duplas mais
// demoradas precisam de várias pessoas na mesma dupla. As linhas têm o mesmo
// formato das que o servidor grava (o sorteio e a resposta da rodada 1).
async function recorded(account, survey, pairs, pickIds, { superIds = [], duelMs = [] } = {}) {
  const shownIds = pairs.flat();
  await audit.query("INSERT INTO photo_survey_draws (survey_id, player_id, shown_ids, issued_at) VALUES ($1, $2, $3, $4)", [survey.id, account.playerId, shownIds, now]);
  await audit.query(`INSERT INTO photo_survey_responses (survey_id, player_id, answer_id, shown_ids, pick_ids, champion_id, responded_at, super_ids, duel_ms)
    VALUES ($1, $2, $3, $4, $5, '', $6, $7, $8)`, [survey.id, account.playerId, randomUUID(), shownIds, pickIds, now, superIds, duelMs]);
}

const missingRoute = async (token) => {
  const path = `/api/rota-que-nao-existe-${run}`;
  const answer = await request(path, { token });
  return { status: answer.status, type: answer.type, cache: answer.cache, text: answer.text.replaceAll(path, "<caminho>") };
};
// A resposta de uma rota do painel, no mesmo formato, para comparar com a de cima.
const asMissing = async (path, token) => {
  const answer = await request(path, { token });
  return { status: answer.status, type: answer.type, cache: answer.cache, text: answer.text.replaceAll(path.split("?")[0], "<caminho>") };
};
const PANEL_PATHS = (surveyId, personId) => [
  "/api/panel/overview",
  `/api/panel/surveys/${surveyId}`,
  `/api/panel/surveys/${surveyId}/groups`,
  `/api/panel/crossings?a=${surveyId}&b=${PHOTO_SURVEYS[0].id}`,
  "/api/panel/people",
  `/api/panel/people/${personId}`,
  "/api/panel/access",
];

try {
  // As linhas do registro de acesso que este smoke grava vêm depois desta.
  const eventsStart = Number((await audit.query("SELECT coalesce(max(id), 0) AS id FROM panel_access_events")).rows[0].id);

  // --- Quem abre: só a sessão nascida da conta da lista, com e-mail conferido ---
  const owner = await signIn({ name: "Paula", email: OWNER_EMAIL });
  assert.equal(owner.panel, true, "a entrada da conta da lista responde panel: true");
  const marked = (await audit.query("SELECT panel_until FROM player_sessions WHERE player_id = $1", [owner.playerId])).rows;
  assert.deepEqual(marked.map((row) => row.panel_until.toISOString()), [new Date(START.getTime() + PANEL_SESSION_HOURS * HOUR).toISOString()], "a sessão fica marcada por 12 horas");
  await register(owner, { state: "SP", city: SAO_PAULO, ageRange: "35-44", gender: "mulher" });
  // O que o painel mostra antes de este smoke criar as pessoas e as respostas:
  // as contas são comparadas com esta leitura, para o smoke poder rodar de
  // novo no mesmo banco.
  const before = await read("/api/panel/overview", owner.token);

  const bruno = await signIn({ name: "Bruno" });
  assert.equal(bruno.hasPanelField, false, "quem não está na lista entra sem o campo");
  const unverified = await signIn({ name: "Caio", email: OWNER_EMAIL, verified: false });
  assert.equal(unverified.hasPanelField, false, "e-mail não conferido não abre");
  const shouted = await signIn({ name: "Paula", subject: owner.subject, email: `  ${OWNER_EMAIL.toUpperCase()} ` });
  assert.equal(shouted.panel, true, "a lista vale sem diferença de maiúscula nem de espaços em volta");
  assert.equal(await count("player_sessions", "WHERE panel_until IS NOT NULL AND player_id = ANY($1)", [[bruno.playerId, unverified.playerId]]), 0);
  const visitor = await store.createPlayer({ networkHash: randomBytes(32).toString("hex") });

  // --- As pessoas e as respostas ---
  await register(bruno, { state: "SP", city: SAO_PAULO, ageRange: "25-34", gender: "homem" });
  const ana = await person("Ana", { state: "SP", city: SAO_PAULO, ageRange: "45-59", gender: "mulher" });
  // Ana cria as pesquisas: para os outros responderem, o perfil dela fica ligado.
  const anaHandle = `ana${run}`;
  await store.updateProfile({ recoveryKey: ana.token, enabled: true, handle: anaHandle, consentVersion: PROFILE_CONSENT_VERSION });
  const carla = await person("Carla", { state: "RJ", city: RIO, ageRange: "25-34", gender: "mulher" });
  const eva = await person("Eva", { state: "SP", city: CAMPINAS, ageRange: "16-24", gender: "mulher" });
  // Davi está no aceite antigo: tem estado, idade e gênero, e não tem cidade.
  const davi = await person("Davi", { state: "MG", ageRange: "35-44", gender: "homem", oldConsent: true });
  // Gil entrou com Google e não fez o cadastro.
  const gil = await signIn({ name: "Gil" });
  // Cinco pessoas do aceite antigo com o mesmo estado, a mesma idade e o mesmo
  // gênero: juntas chegam ao recorte pequeno (5). Davi, sozinho no estado e na
  // idade dele, não chega.
  assert.equal(SMALL_CUT_MIN, 5);
  const olds = [];
  for (let index = 0; index < SMALL_CUT_MIN; index += 1) olds.push(await person(`Pessoa antiga ${index + 1}`, { state: "GO", ageRange: "60+", gender: "homem", oldConsent: true }));
  // Uma delas tem cidade gravada no banco, o que o cadastro antigo nunca
  // gravou: é para provar que a cidade de quem não está em dia não é lida.
  // No fim desta parte a linha volta a ficar sem cidade.
  const setCity = (account, cityCode) => audit.query("UPDATE cpf_registrations SET city_code = $1 WHERE provider = 'google' AND subject = $2", [cityCode, account.subject]);
  assert.equal((await setCity(olds[0], GOIANIA)).rowCount, 1);

  const first = await createSurvey(ana, 6, `Qual destas? ${run}`);
  const second = await createSurvey(ana, 4, `E destas? ${run}`);
  const [p0, , , , , p5] = first.photoIds;
  const forward = first.photoIds;
  const backward = [...first.photoIds].reverse();
  advance(60 * 1000);
  const brunoLot = await answer(bruno, first, forward, [1000, 2000, 3000]);
  advance(60 * 1000);
  await answer(carla, first, forward, [3000, 2000, 1000]);
  advance(60 * 1000);
  // O aplicativo de antes não manda tempo.
  await answer(davi, first, forward);
  advance(60 * 1000);
  await answer(eva, first, backward, [5000, 5000, 5000]);
  advance(60 * 1000);
  await answer(bruno, second, second.photoIds, [700, 900]);
  advance(60 * 1000);
  await answer(eva, second, [...second.photoIds].reverse(), [800, 600]);
  advance(60 * 1000);
  assert.deepEqual(await store.suggestionTap({ recoveryKey: bruno.token, fromSurveyId: first.id, toSurveyId: second.id, shownIds: [second.id, PHOTO_SURVEYS[0].id], position: 0 }), { ok: true });
  const tappedAt = now.toISOString();
  advance(60 * 1000);
  // Gil não tem cadastro: a resposta dele é como as de antes do cadastro
  // obrigatório. Conta nos totais e fica na chave vazia dos recortes.
  await recorded(gil, second, [[second.photoIds[0], second.photoIds[1]], [second.photoIds[2], second.photoIds[3]]], [second.photoIds[0], second.photoIds[2]], { superIds: [second.photoIds[0]] });
  advance(60 * 1000);
  const thirdAt = now.toISOString();
  // A terceira pesquisa tem as mesmas duas duplas para as quatro pessoas.
  const third = await createSurvey(ana, 4, `Qual das quatro? ${run}`);
  const [t0, t1, t2, t3] = third.photoIds;
  const samePairs = [[t0, t1], [t2, t3]];
  await recorded(bruno, third, samePairs, [t0, t2], { superIds: [t0], duelMs: [1000, 2000] });
  await recorded(carla, third, samePairs, [t0, t2], { superIds: [t0], duelMs: [3000, 2000] });
  await recorded(davi, third, samePairs, [t0, t3], { superIds: [t0] });
  await recorded(eva, third, samePairs, [t1, t3], { superIds: [t1], duelMs: [5000, 9000] });
  // A quarta pesquisa só tem resposta de quem não está em dia: as cinco pessoas
  // do aceite antigo (três põem a primeira foto em primeiro, duas a segunda) e Davi.
  const fourth = await createSurvey(ana, 4, `E destas quatro? ${run}`);
  const [f0, f1, f2, f3] = fourth.photoIds;
  const fourthPairs = [[f0, f1], [f2, f3]];
  for (const [index, account] of olds.entries()) await recorded(account, fourth, fourthPairs, index < 3 ? [f0, f2] : [f1, f3], { superIds: [index < 3 ? f0 : f1] });
  await recorded(davi, fourth, fourthPairs, [f0, f2], { superIds: [f0] });
  advance(60 * 1000);

  // --- Sem permissão, as rotas respondem como uma rota que não existe ---
  const paths = PANEL_PATHS(first.id, bruno.playerId);
  const eventsBeforeRefusals = await count("panel_access_events");
  for (const token of [undefined, bruno.token, unverified.token, visitor.recoveryKey]) {
    const missing = await missingRoute(token);
    assert.equal(missing.status, 404);
    assert.match(missing.type, /^text\/html/);
    assert.equal(missing.cache, null);
    for (const path of paths) assert.deepEqual(await asMissing(path, token), missing, `${path} sem permissão`);
    // Outro método e o caminho com barra no fim também respondem como rota que não existe.
    for (const method of ["POST", "HEAD", "DELETE"]) {
      const unknown = await request(`/api/rota-que-nao-existe-${run}`, { token, method });
      const closed = await request("/api/panel/overview", { token, method });
      assert.deepEqual([closed.status, closed.type, closed.cache, closed.text.replaceAll("/api/panel/overview", "<caminho>")], [unknown.status, unknown.type, unknown.cache, unknown.text.replaceAll(`/api/rota-que-nao-existe-${run}`, "<caminho>")], `${method} sem permissão`);
      assert.equal(closed.status, 404);
    }
    const slashed = await request("/api/panel/overview/", { token });
    assert.deepEqual([slashed.status, slashed.cache, slashed.text.replaceAll("/api/panel/overview/", "<caminho>")], [missing.status, missing.cache, missing.text], "com barra no fim, sem permissão");
    const profile = token && token.startsWith("pms_") ? await request("/api/me/profile", { token }) : null;
    if (profile) assert.equal(Object.hasOwn(profile.json, "panel"), false, "a leitura da conta não traz o campo");
  }
  assert.equal(await count("panel_access_events"), eventsBeforeRefusals, "quem não abre não deixa registro");
  // O sinal do painel sai só na resposta da entrada com Google: a leitura da
  // conta é a de antes e não traz o campo nem para a sessão que abre.
  const ownerProfile = await request("/api/me/profile", { token: owner.token });
  assert.equal(ownerProfile.status, 200);
  assert.equal(Object.hasOwn(ownerProfile.json, "panel"), false, "a leitura da conta não traz o campo nem para quem abre");

  // --- O painel só lê: a única gravação é o registro de acesso ---
  const TABLES = ["anonymous_players", "player_identities", "player_sessions", "player_history_links", "cpf_registrations", "cpf_consent_events",
    "profile_settings", "created_surveys", "social_photos", "photo_survey_draws", "photo_survey_responses", "photo_survey_round_draws",
    "photo_survey_round_responses", "survey_suggestion_taps", "social_events"];
  const tableCounts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (table) => [table, await count(table)])));
  const countsBefore = await tableCounts();

  // --- Cada leitura deixa uma linha no registro de acesso, com a rota e o alvo ---
  const eventsOf = async () => (await audit.query("SELECT player_id, route, target, at FROM panel_access_events ORDER BY id DESC LIMIT 1")).rows[0];
  async function logged(path, route, target) {
    const total = await count("panel_access_events");
    const body = await read(path, owner.token);
    assert.equal(await count("panel_access_events"), total + 1, `${path}: uma linha por leitura`);
    const last = await eventsOf();
    assert.deepEqual([last.player_id, last.route, last.target, last.at.toISOString()], [owner.playerId, route, target, now.toISOString()], path);
    return body;
  }
  // Uma leitura que o painel recusa também deixa a linha, gravada antes da
  // leitura. O alvo só é guardado quando tem o formato certo; senão, `invalido`.
  async function refusedLogged(path, route, target, status, code) {
    const total = await count("panel_access_events");
    const answer = await request(path, { token: owner.token });
    assert.deepEqual([answer.status, answer.json?.code, answer.cache], [status, code, "no-store"], path);
    assert.equal(await count("panel_access_events"), total + 1, `${path}: a recusa também deixa uma linha`);
    const last = await eventsOf();
    assert.deepEqual([last.player_id, last.route, last.target], [owner.playerId, route, target], path);
  }

  // --- Resumo ---
  const overview = await logged("/api/panel/overview", PANEL_ROUTES.overview, "");
  const delta = Object.fromEntries(Object.keys(overview.totals).map((key) => [key, overview.totals[key] - before.totals[key]]));
  // Entre as duas leituras: 12 contas (Bruno, Caio, Ana, Carla, Eva, Davi, Gil
  // e as cinco do aceite antigo), 10 cadastros, seis deles no aceite antigo
  // (Davi e as cinco), 10 pessoas que responderam, 4 lotes de 3 duelos, 13
  // lotes de 2 duelos e um toque.
  assert.deepEqual(delta, { accounts: 12, registrations: 10, currentRegistrations: 4, oldConsentRegistrations: 6, respondents: 10, lots: 17, duels: 38, suggestionTaps: 1 });
  assert.equal(overview.totals.registrations, overview.totals.currentRegistrations + overview.totals.oldConsentRegistrations);
  assert.ok(overview.totals.oldConsentRegistrations >= 1, "quem está no aceite antigo conta nos totais");
  const totalsFromDatabase = {
    accounts: await count("player_identities", "WHERE provider = 'google'"),
    registrations: await count("cpf_registrations"),
    currentRegistrations: await count("cpf_registrations", "WHERE consent_version = $1 AND city_code IS NOT NULL", [CONSENT_VERSION]),
    suggestionTaps: await count("survey_suggestion_taps"),
  };
  for (const [key, value] of Object.entries(totalsFromDatabase)) assert.equal(overview.totals[key], value, key);
  assert.deepEqual(overview.surveys.slice(0, PHOTO_SURVEYS.length).map((survey) => [survey.id, survey.kind]), PHOTO_SURVEYS.map((survey) => [survey.id, "site"]), "as do site vêm primeiro, na ordem da capa");
  assert.equal(overview.surveys[0].theme, PHOTO_SURVEYS[0].subject);
  assert.deepEqual(overview.surveys.find((survey) => survey.id === first.id), { id: first.id, name: first.title, kind: "created", theme: null, status: "active", people: 4, lots: 4, duels: 12 });
  assert.deepEqual(overview.surveys.find((survey) => survey.id === second.id), { id: second.id, name: second.title, kind: "created", theme: null, status: "active", people: 3, lots: 3, duels: 6 });
  assert.deepEqual(overview.surveys.find((survey) => survey.id === third.id), { id: third.id, name: third.title, kind: "created", theme: null, status: "active", people: 4, lots: 4, duels: 8 });
  assert.deepEqual(overview.surveys.find((survey) => survey.id === fourth.id), { id: fourth.id, name: fourth.title, kind: "created", theme: null, status: "active", people: 6, lots: 6, duels: 12 });
  // Os 14 dias, do mais novo para o mais antigo, pelo calendário de São Paulo.
  assert.equal(overview.days.length, 14);
  assert.deepEqual([overview.days[0].day, overview.days[13].day], [TODAY, "2037-06-07"]);
  const today = { registrations: overview.days[0].registrations - before.days[0].registrations, people: overview.days[0].people - before.days[0].people, lots: overview.days[0].lots - before.days[0].lots };
  assert.deepEqual(today, { registrations: 10, people: 10, lots: 17 }, "os cadastros, as pessoas e os lotes do dia");
  assert.deepEqual(overview.days.slice(1).map((day) => [day.registrations, day.people, day.lots]), Array.from({ length: 13 }, () => [0, 0, 0]));

  // --- Uma pesquisa: cartas, recortes e tempo ---
  const survey = await logged(`/api/panel/surveys/${first.id}`, PANEL_ROUTES.survey, first.id);
  assert.deepEqual(survey.survey, { id: first.id, name: first.title, kind: "created", theme: null, status: "active", cardIds: first.photoIds });
  assert.deepEqual([survey.people, survey.withChoice, survey.lots, survey.duels], [4, 4, 4, 12]);
  const cards = Object.fromEntries(survey.cards.map((card) => [card.cardId, card]));
  assert.equal(survey.cards.length, 6);
  assert.deepEqual([cards[p0].firstChoices, cards[p5].firstChoices], [3, 1], "a primeira escolha é a carta com superlike de cada pessoa");
  assert.equal(survey.cards[0].cardId, p0);
  // Cada lote mostra as 6 fotos uma vez: cada foto aparece em 4 duplas.
  assert.ok(survey.cards.every((card) => card.inDuels === 4));
  assert.equal(survey.cards.reduce((sum, card) => sum + card.chosen, 0), 12);
  assert.equal(cards[p0].chosen, 3, "quem prefere a primeira foto a escolhe; para Eva ela é a última");
  const cut = (dimension) => Object.fromEntries(survey.cuts[dimension].map((row) => [row.key, row]));
  // Davi, do aceite antigo, é o único que não está em dia nesta pesquisa:
  // sozinho no estado, na idade e no gênero dele, fica fora das linhas dos
  // recortes e vira só um número. Os totais por carta contam com ele (acima).
  assert.deepEqual(survey.cutsWithheld, { state: 1, city: 1, ageRange: 1, gender: 1 });
  assert.equal(cut("state").SP.people, 2);
  assert.deepEqual(cut("state").SP.cards.map((card) => card.people), [1, 1]);
  assert.deepEqual(new Set(cut("state").SP.cards.map((card) => card.cardId)), new Set([p0, p5]));
  assert.deepEqual(cut("state").RJ, { key: "RJ", people: 1, cards: [{ cardId: p0, people: 1 }] });
  assert.deepEqual(survey.cuts.state.map((row) => row.key), ["SP", "RJ"], "o estado de Davi (MG) não aparece");
  assert.deepEqual(new Set(survey.cuts.ageRange.map((row) => row.key)), new Set(["25-34", "16-24"]), "a idade de Davi (35-44) não aparece");
  assert.deepEqual(cut("ageRange")["25-34"].people, 2);
  // Bruno e Davi têm o mesmo gênero: a linha fica só com Bruno, que está em
  // dia. Tirando da linha quem tem nome, não sobra Davi.
  assert.deepEqual(cut("gender").homem, { key: "homem", people: 1, cards: [{ cardId: p0, people: 1 }] });
  assert.equal(cut("gender").mulher.people, 2);
  // A cidade sai com o nome do município, só de quem está em dia.
  assert.deepEqual(cut("city")[String(CAMPINAS)], { key: String(CAMPINAS), people: 1, cards: [{ cardId: p5, people: 1 }], name: "Campinas", state: "SP" });
  assert.deepEqual([cut("city")[String(SAO_PAULO)].name, cut("city")[String(RIO)].name], ["São Paulo", "Rio de Janeiro"]);
  assert.deepEqual(new Set(survey.cuts.city.map((row) => row.key)), new Set([SAO_PAULO, CAMPINAS, RIO].map(String)), "sem linha para quem não informou a cidade");
  // Em cada recorte, as linhas mais os retidos somam quem tem primeira escolha.
  for (const dimension of ["state", "city", "ageRange", "gender"]) {
    assert.equal(survey.cuts[dimension].reduce((sum, row) => sum + row.people, 0) + survey.cutsWithheld[dimension], survey.withChoice, dimension);
  }
  assert.equal(survey.pairs.reduce((sum, pair) => sum + pair.seen, 0), 12, "12 duelos ao todo");
  assert.equal(survey.pairs.reduce((sum, pair) => sum + pair.timed, 0), 9, "os três duelos de Davi não têm tempo");
  assert.ok(survey.pairs.every((pair) => pair.cardIds.length === 2 && (pair.timed === 0 ? pair.medianMs === null : Number.isInteger(pair.medianMs))));
  assert.ok(survey.slowestPairs.every((pair) => pair.timed >= 3));
  // Na terceira pesquisa as quatro pessoas viram as mesmas duas duplas: três
  // com tempo em cada uma (Davi respondeu sem tempo). Da mais demorada para a menos.
  const timed = await read(`/api/panel/surveys/${third.id}`, owner.token);
  const pairOf = (pair) => ({ ...pair, cardIds: [...pair.cardIds].sort() });
  assert.deepEqual(timed.slowestPairs.map(pairOf), [
    { cardIds: [t0, t1].sort(), seen: 4, timed: 3, medianMs: 3000 },
    { cardIds: [t2, t3].sort(), seen: 4, timed: 3, medianMs: 2000 },
  ]);
  assert.deepEqual(timed.pairs.map(pairOf).sort((left, right) => right.medianMs - left.medianMs), timed.slowestPairs.map(pairOf));
  const timedCards = Object.fromEntries(timed.cards.map((card) => [card.cardId, card]));
  assert.deepEqual([timedCards[t0], timedCards[t3]], [{ cardId: t0, inDuels: 4, chosen: 3, firstChoices: 3 }, { cardId: t3, inDuels: 4, chosen: 2, firstChoices: 0 }]);
  // Gil, sem cadastro, é o único sem dado na segunda pesquisa: também fica
  // fora das linhas e vira só um número.
  const unregistered = await read(`/api/panel/surveys/${second.id}`, owner.token);
  assert.equal(unregistered.cuts.state.some((row) => row.key === ""), false);
  // As duas cartas empatam em 1 pessoa: a ordem do empate segue a posição na
  // pesquisa criada, que não é a dos identificadores sorteados aqui.
  const byCard = (left, right) => (left.cardId < right.cardId ? -1 : 1);
  assert.deepEqual(unregistered.cuts.state.map((row) => ({ ...row, cards: [...row.cards].sort(byCard) })),
    [{ key: "SP", people: 2, cards: [{ cardId: second.photoIds[0], people: 1 }, { cardId: second.photoIds[3], people: 1 }].sort(byCard) }]);
  assert.deepEqual(unregistered.cutsWithheld, { state: 1, city: 1, ageRange: 1, gender: 1 });
  assert.deepEqual([unregistered.people, unregistered.withChoice], [3, 3]);

  // --- Recorte pequeno: cinco do aceite antigo com o mesmo valor entram; menos, não ---
  const small = await read(`/api/panel/surveys/${fourth.id}`, owner.token);
  assert.deepEqual([small.people, small.withChoice, small.lots, small.duels], [6, 6, 6, 12]);
  // Os totais por carta contam todo mundo.
  assert.deepEqual(small.cards.slice(0, 2).map((card) => [card.cardId, card.firstChoices]), [[f0, 4], [f1, 2]]);
  const both = [{ cardId: f0, people: 3 }, { cardId: f1, people: 2 }];
  // Estado e idade: as cinco entram juntas; Davi, sozinho no valor dele, fica fora.
  assert.deepEqual(small.cuts.state, [{ key: "GO", people: 5, cards: both }]);
  assert.deepEqual(small.cuts.ageRange, [{ key: "60+", people: 5, cards: both }]);
  // Gênero: com Davi são seis com o mesmo valor, e os seis entram.
  assert.deepEqual(small.cuts.gender, [{ key: "homem", people: 6, cards: [{ cardId: f0, people: 4 }, { cardId: f1, people: 2 }] }]);
  // Cidade: nenhum dos seis está em dia, então nenhum tem cidade para o painel,
  // nem a pessoa que tem uma gravada no banco. São seis "sem cidade".
  assert.deepEqual(small.cuts.city, [{ key: "", people: 6, cards: [{ cardId: f0, people: 4 }, { cardId: f1, people: 2 }], name: null, state: null }]);
  assert.deepEqual(small.cutsWithheld, { state: 1, city: 0, ageRange: 1, gender: 0 });
  const smallKeys = Object.values(small.cuts).flat().map((row) => row.key);
  for (const absent of [String(GOIANIA), "MG", "35-44"]) assert.equal(smallKeys.includes(absent), false, `${absent} não aparece: nem a cidade gravada, nem o estado e a idade de Davi`);
  assert.equal(small.cuts.city.some((row) => row.name !== null), false);
  // O perfil somado dos grupos segue a mesma decisão.
  const smallGroups = (await read(`/api/panel/surveys/${fourth.id}/groups`, owner.token)).groups;
  assert.deepEqual(smallGroups.map((group) => [group.cardId, group.size, group.named, group.unnamed, group.names]), [[f0, 4, 0, 4, []], [f1, 2, 0, 2, []]]);
  assert.deepEqual(smallGroups[0].profile, { state: [{ key: "GO", people: 3 }], ageRange: [{ key: "60+", people: 3 }], gender: [{ key: "homem", people: 4 }] });
  assert.deepEqual(smallGroups[0].profileWithheld, { state: 1, ageRange: 1, gender: 0 });
  assert.deepEqual(smallGroups[1].profile, { state: [{ key: "GO", people: 2 }], ageRange: [{ key: "60+", people: 2 }], gender: [{ key: "homem", people: 2 }] });
  assert.deepEqual(smallGroups[1].profileWithheld, { state: 0, ageRange: 0, gender: 0 });
  // A linha do cadastro volta a ficar como o cadastro antigo a deixou.
  assert.equal((await setCity(olds[0], null)).rowCount, 1);

  // Pesquisa que não existe: a linha fica no registro; texto livre não é guardado.
  await refusedLogged(`/api/panel/surveys/nao-existe-${run}`, PANEL_ROUTES.survey, PANEL_INVALID_TARGET, 404, "PANEL_SURVEY_NOT_FOUND");
  await refusedLogged(`/api/panel/surveys/${encodeURIComponent("Ana da Silva")}`, PANEL_ROUTES.survey, PANEL_INVALID_TARGET, 404, "PANEL_SURVEY_NOT_FOUND");
  await refusedLogged(`/api/panel/surveys/nao-existe-${run}/groups`, PANEL_ROUTES.groups, PANEL_INVALID_TARGET, 404, "PANEL_SURVEY_NOT_FOUND");
  // No formato certo, a tentativa fica com o identificador pedido, mesmo sem existir.
  const noSurvey = randomUUID();
  await refusedLogged(`/api/panel/surveys/${noSurvey}`, PANEL_ROUTES.survey, noSurvey, 404, "PANEL_SURVEY_NOT_FOUND");
  // Uma pesquisa do site abre do mesmo jeito.
  const site = await read(`/api/panel/surveys/${PHOTO_SURVEYS[0].id}`, owner.token);
  assert.deepEqual([site.survey.kind, site.survey.name, site.cards.length], ["site", PHOTO_SURVEYS[0].question, PHOTO_SURVEYS[0].cardIds.length]);

  // --- Grupos pelo padrão de voto ---
  const groups = await logged(`/api/panel/surveys/${first.id}/groups`, PANEL_ROUTES.groups, first.id);
  assert.deepEqual(groups.groups.map((group) => [group.cardId, group.size, group.named, group.unnamed]), [[p0, 3, 2, 1], [p5, 1, 1, 0]]);
  // Só quem está em dia aparece com nome. Davi conta no tamanho do grupo; no
  // perfil somado fica fora (recorte pequeno) e vira só um número.
  assert.deepEqual(groups.groups[0].names, [{ id: bruno.playerId, name: "Bruno", handle: null }, { id: carla.playerId, name: "Carla", handle: null }]);
  assert.deepEqual(groups.groups[1].names, [{ id: eva.playerId, name: "Eva", handle: null }]);
  assert.deepEqual(groups.groups[0].profile.state, [{ key: "RJ", people: 1 }, { key: "SP", people: 1 }]);
  assert.deepEqual(groups.groups[0].profile.gender, [{ key: "homem", people: 1 }, { key: "mulher", people: 1 }]);
  assert.deepEqual(groups.groups[0].profileWithheld, { state: 1, ageRange: 1, gender: 1 });
  assert.deepEqual(groups.groups[1].profileWithheld, { state: 0, ageRange: 0, gender: 0 });
  assert.equal(Object.hasOwn(groups.groups[0].profile, "city"), false);
  assert.ok(groups.groups[0].next.length >= 1 && groups.groups[0].next.length <= 3);
  assert.equal(groups.groups[0].next.reduce((sum, entry) => sum + entry.people, 0), 3, "cada pessoa do grupo tem uma carta logo depois");
  assert.ok(groups.againstCurrent.rows.every((row) => [bruno.playerId, carla.playerId, eva.playerId].includes(row.id)), "só quem está em dia aparece na lista");
  // Contra a corrente, na terceira pesquisa, em que todos viram as mesmas duplas.
  // t0|t1: Bruno, Carla e Davi escolheram t0; Eva, t1. t2|t3: Bruno e Carla t2; Davi e Eva t3.
  // Eva ficou contra a maioria das outras pessoas nas duas; os outros, em uma.
  const against = (await read(`/api/panel/surveys/${third.id}/groups`, owner.token)).againstCurrent;
  assert.deepEqual([against.named, against.unnamed], [3, 1], "Davi conta e não aparece");
  assert.deepEqual(against.rows[0], { id: eva.playerId, name: "Eva", handle: null, compared: 2, withMajority: 0, share: 0 });
  assert.deepEqual(new Set(against.rows.slice(1).map((row) => JSON.stringify(row))), new Set([bruno, carla].map((account) => JSON.stringify({ id: account.playerId, name: account.name, handle: null, compared: 2, withMajority: 1, share: 0.5 }))));
  // Na segunda pesquisa, Gil conta no grupo e não aparece com nome.
  const secondGroups = (await read(`/api/panel/surveys/${second.id}/groups`, owner.token)).groups;
  assert.deepEqual(secondGroups.map((group) => [group.cardId, group.size, group.names.map((entry) => entry.name), group.unnamed]), [
    [second.photoIds[0], 2, ["Bruno"], 1],
    [second.photoIds[3], 1, ["Eva"], 0],
  ]);
  assert.deepEqual(secondGroups[0].profile.state, [{ key: "SP", people: 1 }]);
  assert.deepEqual(secondGroups[0].profileWithheld, { state: 1, ageRange: 1, gender: 1 });

  // --- Cruzamento entre duas pesquisas ---
  const crossing = await logged(`/api/panel/crossings?a=${first.id}&b=${second.id}`, PANEL_ROUTES.crossings, `${first.id},${second.id}`);
  // Bruno e Eva responderam as duas (Gil só respondeu a segunda).
  assert.deepEqual([crossing.a.id, crossing.b.id, crossing.answeredBoth, crossing.people], [first.id, second.id, 2, 2]);
  assert.deepEqual(new Set(crossing.cells.map((cell) => `${cell.a}|${cell.b}|${cell.people}`)), new Set([`${p0}|${second.photoIds[0]}|1`, `${p5}|${second.photoIds[3]}|1`]));
  // A mesma pesquisa dos dois lados tem o formato certo: a recusa é da leitura.
  await refusedLogged(`/api/panel/crossings?a=${first.id}&b=${first.id}`, PANEL_ROUTES.crossings, `${first.id},${first.id}`, 400, "PANEL_CROSSING_INVALID");
  // Sem um dos dois, ou com texto livre num deles, nada do que foi pedido é guardado.
  await refusedLogged(`/api/panel/crossings?a=${first.id}`, PANEL_ROUTES.crossings, PANEL_INVALID_TARGET, 404, "PANEL_SURVEY_NOT_FOUND");
  await refusedLogged(`/api/panel/crossings?a=${first.id}&b=${encodeURIComponent("Ana da Silva")}`, PANEL_ROUTES.crossings, PANEL_INVALID_TARGET, 404, "PANEL_SURVEY_NOT_FOUND");
  await logged(`/api/panel/crossings?a=${PHOTO_SURVEYS[0].id}&b=${first.id}`, PANEL_ROUTES.crossings, `${PHOTO_SURVEYS[0].id},${first.id}`);

  // --- Pessoas: só quem está em dia, da resposta mais recente para a mais antiga ---
  const people = await logged("/api/panel/people", PANEL_ROUTES.people, "");
  assert.ok(people.people.length <= PANEL_PEOPLE_PAGE);
  // A lista inteira, página por página: 50 por página, sem repetir ninguém, e
  // o total é o de quem está em dia. Os outros smokes também deixam cadastros
  // neste banco, então a conta desta parte olha todas as páginas.
  async function everyPage() {
    const rows = [];
    let cursor = "";
    let pages = 0;
    do {
      const page = await read(`/api/panel/people?cursor=${encodeURIComponent(cursor)}`, owner.token);
      assert.ok(page.people.length <= PANEL_PEOPLE_PAGE);
      if (page.nextCursor) assert.equal(page.people.length, PANEL_PEOPLE_PAGE);
      assert.equal(page.total, await count("cpf_registrations", "WHERE consent_version = $1 AND city_code IS NOT NULL", [CONSENT_VERSION]), "o total é o de quem está em dia");
      rows.push(...page.people);
      cursor = page.nextCursor;
      pages += 1;
    } while (cursor);
    assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, "ninguém aparece duas vezes");
    assert.equal(rows.length, await count("cpf_registrations", "WHERE consent_version = $1 AND city_code IS NOT NULL", [CONSENT_VERSION]), "ninguém fica de fora");
    assert.ok(rows.every((row, index) => index === 0 || (rows[index - 1].lastResponseAt || "") >= (row.lastResponseAt || "")), "da resposta mais recente para a mais antiga");
    return { rows, pages };
  }
  const everyone = (await everyPage()).rows;
  assert.deepEqual(everyone.slice(0, people.people.length), people.people, "a primeira página é o começo da lista");
  const listed = new Map(everyone.map((row) => [row.id, row]));
  // Bruno, Carla e Eva responderam por último na mesma hora (a terceira
  // pesquisa); Ana e Paula não responderam e vêm depois.
  const mine = everyone.filter((row) => [owner, ana, bruno, carla, eva].some((account) => account.playerId === row.id)).map((row) => row.id);
  assert.deepEqual(new Set(mine.slice(0, 3)), new Set([bruno.playerId, carla.playerId, eva.playerId]));
  assert.deepEqual(new Set(mine.slice(3)), new Set([ana.playerId, owner.playerId]));
  // Bruno: 3 duelos na primeira, 2 na segunda e 2 na terceira; a mediana dos 7 tempos.
  assert.deepEqual(listed.get(bruno.playerId), {
    id: bruno.playerId, name: "Bruno", handle: null, ageRange: "25-34", gender: "homem", state: "SP", city: "São Paulo",
    surveys: 3, duels: 7, medianMs: 1000, lastResponseAt: thirdAt,
  });
  // Ana e Paula estão em dia e não responderam: aparecem, sem resposta.
  assert.deepEqual([listed.get(ana.playerId).surveys, listed.get(ana.playerId).duels, listed.get(ana.playerId).medianMs, listed.get(ana.playerId).lastResponseAt], [0, 0, null, null]);
  assert.ok(listed.has(owner.playerId));
  // O nome é o primeiro nome da conta do Google; o apelido, o do perfil, quando há.
  assert.deepEqual([listed.get(ana.playerId).name, listed.get(ana.playerId).handle], ["Ana", anaHandle]);
  assert.ok((await read(`/api/panel/people?q=${anaHandle.toUpperCase()}`, owner.token)).people.some((row) => row.id === ana.playerId), "a busca acha pelo apelido");
  // Davi (aceite antigo), Gil e Caio (sem cadastro) não aparecem na lista.
  for (const hidden of [davi, gil, unverified, ...olds]) assert.equal(listed.has(hidden.playerId), false, `${hidden.name} não aparece na lista`);
  const found = await read(`/api/panel/people?q=${encodeURIComponent("CAMPÍNAS")}`, owner.token);
  assert.ok(found.people.some((row) => row.id === eva.playerId) && found.people.every((row) => row.city === "Campinas"), "a busca acha pela cidade, sem olhar acento nem maiúscula");
  const byName = await read("/api/panel/people?q=carla", owner.token);
  assert.ok(byName.people.some((row) => row.id === carla.playerId) && byName.people.every((row) => /carla/i.test(row.name) || /carla/i.test(row.city || "")));
  assert.equal((await read(`/api/panel/people?q=${encodeURIComponent("davi")}`, owner.token)).people.some((row) => row.id === davi.playerId), false, "a busca também não acha quem está no aceite antigo");
  assert.equal((await request("/api/panel/people?cursor=torto", { token: owner.token })).json.code, "PANEL_CURSOR_INVALID");

  // Mais de uma página: 50 por página, sem repetir nem pular ninguém.
  const extras = [];
  for (let index = 0; index < PANEL_PEOPLE_PAGE + 3; index += 1) extras.push(await person(`Pessoa ${index + 1}`, { state: "SP", city: CAMPINAS }));
  const paged = await everyPage();
  assert.ok(paged.pages >= 2);
  const seen = paged.rows.map((row) => row.id);
  for (const account of [owner, ana, bruno, carla, eva, ...extras]) assert.ok(seen.includes(account.playerId), `${account.name} aparece em alguma página`);
  assert.equal(seen.includes(davi.playerId), false);

  // --- Uma pessoa: a ordem dela, os duelos de cada lote e os toques ---
  const detail = await logged(`/api/panel/people/${bruno.playerId}`, PANEL_ROUTES.person, bruno.playerId);
  assert.deepEqual(detail.person, { ...listed.get(bruno.playerId), consentedAt: START.toISOString(), registeredAt: START.toISOString() });
  assert.deepEqual(detail.surveys.map((entry) => entry.survey.id), [third.id, second.id, first.id], "da pesquisa respondida por último para a primeira");
  assert.deepEqual(detail.surveys[0].lots, [{ round: 1, respondedAt: thirdAt, duels: [
    { cardIds: [t0, t1], chosenId: t0, superLike: true, ms: 1000 },
    { cardIds: [t2, t3], chosenId: t2, superLike: false, ms: 2000 },
  ] }]);
  assert.deepEqual(detail.surveys[0].ranking.map((entry) => entry.cardId), [t0, t2]);
  const brunoFirst = detail.surveys[2];
  assert.equal(brunoFirst.ranking[0].cardId, p0);
  assert.deepEqual(brunoFirst.survey.cardIds, first.photoIds);
  assert.equal(brunoFirst.lots.length, 1);
  // Os duelos na ordem em que apareceram: a dupla, a escolhida, o superlike e o tempo.
  assert.deepEqual(brunoFirst.lots[0].duels, brunoLot.groups.map((cardIds, index) => ({
    cardIds, chosenId: brunoLot.pickIds[index], superLike: brunoLot.pickIds[index] === p0, ms: brunoLot.duelMs[index],
  })));
  assert.deepEqual(detail.taps, [{
    from: { id: first.id, name: first.title, kind: "created", theme: null, status: "active" },
    to: { id: second.id, name: second.title, kind: "created", theme: null, status: "active" },
    at: tappedAt,
  }]);
  // Quem está no aceite antigo não abre por identificador; a resposta é a de quem não existe.
  const strip = (body) => ({ ...body, requestId: null });
  const hidden = await request(`/api/panel/people/${davi.playerId}`, { token: owner.token });
  const nobody = await request(`/api/panel/people/${randomUUID()}`, { token: owner.token });
  assert.deepEqual([hidden.status, hidden.json.code, hidden.cache], [404, "PANEL_PERSON_NOT_FOUND", "no-store"]);
  assert.deepEqual(strip(hidden.json), strip(nobody.json));
  // A tentativa também fica registrada: com o identificador, quando tem o
  // formato certo; sem o texto digitado, quando não tem.
  assert.equal(await count("panel_access_events", "WHERE route = $1 AND target = $2", [PANEL_ROUTES.person, davi.playerId]), 1);
  await refusedLogged(`/api/panel/people/${gil.playerId}`, PANEL_ROUTES.person, gil.playerId, 404, "PANEL_PERSON_NOT_FOUND");
  await refusedLogged(`/api/panel/people/${olds[0].playerId}`, PANEL_ROUTES.person, olds[0].playerId, 404, "PANEL_PERSON_NOT_FOUND");
  await refusedLogged("/api/panel/people/nao-e-um-identificador", PANEL_ROUTES.person, PANEL_INVALID_TARGET, 404, "PANEL_PERSON_NOT_FOUND");
  await refusedLogged(`/api/panel/people/${encodeURIComponent("Ana da Silva")}`, PANEL_ROUTES.person, PANEL_INVALID_TARGET, 404, "PANEL_PERSON_NOT_FOUND");
  await refusedLogged(`/api/panel/people/${PHOTO_SURVEYS[0].id}`, PANEL_ROUTES.person, PANEL_INVALID_TARGET, 404, "PANEL_PERSON_NOT_FOUND");

  // --- Registro de acesso: quem leu o quê, do mais novo para o mais antigo ---
  const access = await logged("/api/panel/access", PANEL_ROUTES.access, "");
  assert.ok(access.events.length <= PANEL_ACCESS_PAGE);
  assert.ok(access.events.every((event, index) => index === 0 || access.events[index - 1].at >= event.at), "do mais novo para o mais antigo");
  // Uma rodada anterior deste smoke no mesmo banco deixou leituras com hora
  // mais adiante (o relógio dele anda 12 horas no fim): até a hora de agora, a
  // leitura mais nova é esta.
  const untilNow = access.events.filter((event) => event.at <= now.toISOString());
  assert.deepEqual(untilNow[0], { at: now.toISOString(), route: PANEL_ROUTES.access, target: "", reader: "Paula" });
  assert.ok(untilNow.some((event) => event.route === PANEL_ROUTES.person && event.target === bruno.playerId));
  assert.ok(untilNow.some((event) => event.route === PANEL_ROUTES.survey && event.target === first.id));
  assert.deepEqual(Object.keys(untilNow[0]), ["at", "route", "target", "reader"]);
  assert.ok(untilNow.some((event) => event.target === PANEL_INVALID_TARGET), "o alvo fora do formato aparece como `invalido`");
  // Nenhuma linha gravada por este smoke guarda texto livre: o alvo é vazio,
  // `invalido`, o código de uma pesquisa do site ou identificadores em formato de UUID.
  const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  const written = (await audit.query("SELECT DISTINCT target FROM panel_access_events WHERE id > $1", [eventsStart])).rows.map((row) => row.target);
  const siteIds = new Set(PHOTO_SURVEYS.map((entry) => entry.id));
  const wellFormed = (target) => target === "" || target === PANEL_INVALID_TARGET || target.split(",").every((part) => siteIds.has(part) || new RegExp(`^${UUID}$`).test(part));
  assert.ok(written.length >= 5);
  assert.deepEqual(written.filter((target) => !wellFormed(target)), []);
  assert.equal(written.some((target) => /nao-existe|Ana|identificador/.test(target)), false);

  // --- Nada além do registro de acesso foi gravado pelas leituras ---
  const countsAfter = await tableCounts();
  // As pessoas da paginação entraram no meio: tirando o que elas criaram, nada mudou.
  const grown = { anonymous_players: extras.length, player_identities: extras.length, player_sessions: extras.length, cpf_registrations: extras.length, cpf_consent_events: extras.length };
  for (const table of TABLES) assert.equal(countsAfter[table] - countsBefore[table], grown[table] || 0, `${table}: o painel não grava`);

  // --- A permissão é da sessão: 12 horas, sair encerra, lista vazia desliga ---
  const stillOpen = new Date(START.getTime() + PANEL_SESSION_HOURS * HOUR - 1000);
  now = stillOpen;
  assert.equal((await request("/api/panel/overview", { token: owner.token })).status, 200, "um segundo antes das 12 horas ainda abre");
  now = new Date(START.getTime() + PANEL_SESSION_HOURS * HOUR);
  const expired = await missingRoute(owner.token);
  for (const path of paths) assert.deepEqual(await asMissing(path, owner.token), expired, `${path} depois de 12 horas`);
  assert.equal(Object.hasOwn((await request("/api/me/profile", { token: owner.token })).json, "panel"), false, "passadas 12 horas a leitura da conta não traz o campo");
  // A sessão continua valendo para o resto: só o painel fecha.
  assert.equal((await request("/api/me/profile", { token: owner.token })).status, 200);

  // Entrando de novo, abre de novo.
  const again = await signIn({ name: "Paula", subject: owner.subject, email: OWNER_EMAIL });
  assert.equal(again.panel, true);
  assert.equal((await request("/api/panel/overview", { token: again.token })).status, 200);

  // Lista vazia: ninguém abre, na hora, mesmo com sessão marcada.
  for (const empty of ["", " , ", undefined]) {
    env[PANEL_EMAILS_ENV] = empty;
    for (const path of paths) assert.deepEqual(await asMissing(path, again.token), await missingRoute(again.token), `${path} com a lista vazia`);
    assert.equal(Object.hasOwn((await request("/api/me/profile", { token: again.token })).json, "panel"), false);
    const off = await signIn({ name: "Paula", subject: owner.subject, email: OWNER_EMAIL });
    assert.equal(off.hasPanelField, false, "com a lista vazia a entrada não marca a sessão");
    assert.equal(await count("player_sessions", "WHERE panel_until IS NOT NULL AND session_hash = encode(sha256($1::bytea), 'hex')", [off.token]), 0);
  }
  env[PANEL_EMAILS_ENV] = OWNER_EMAIL;
  assert.equal((await request("/api/panel/overview", { token: again.token })).status, 200, "com a lista de volta, a sessão marcada abre de novo");

  // Conta tirada da lista: a sessão já marcada segue até as 12 horas dela, e a
  // entrada seguinte não abre mais (decisão 0018, riscos aceitos).
  env[PANEL_EMAILS_ENV] = "outra@example.test";
  assert.equal((await request("/api/panel/overview", { token: again.token })).status, 200);
  const removed = await signIn({ name: "Paula", subject: owner.subject, email: OWNER_EMAIL });
  assert.equal(removed.hasPanelField, false);
  assert.equal((await request("/api/panel/overview", { token: removed.token })).status, 404);
  env[PANEL_EMAILS_ENV] = OWNER_EMAIL;

  // Sair encerra.
  assert.equal((await request("/api/auth/logout", { token: again.token, method: "POST" })).status, 204);
  assert.deepEqual(await asMissing("/api/panel/overview", again.token), await missingRoute(again.token), "depois de sair a sessão não abre");

  // --- Nenhuma resposta traz e-mail, código do CPF ou identificador do Google ---
  const everything = bodies.join("\n");
  assert.ok(bodies.length > 100);
  assert.doesNotMatch(everything, /example\.test/i, "nenhuma resposta traz e-mail");
  for (const subject of subjects) assert.equal(everything.includes(subject), false, "nenhuma resposta traz o identificador do Google");
  for (const code of cpfCodes) assert.equal(everything.includes(code), false, "nenhuma resposta traz o código do CPF");
  assert.doesNotMatch(everything, /"(?:subject|email|emailVerified|cpf|cpfHash|cpf_hmac|provider)"/);
  // O e-mail também não foi para o log nem para o banco.
  assert.doesNotMatch(JSON.stringify(logs), /example\.test/i, "o e-mail não vai para o log");
  for (const subject of subjects) assert.equal(JSON.stringify(logs).includes(subject), false);
  const textColumns = (await audit.query(`SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND data_type IN ('text', 'character varying', 'character')
      AND table_name IN ('player_identities', 'player_sessions', 'anonymous_players', 'panel_access_events', 'cpf_registrations', 'profile_settings')`)).rows;
  for (const { table_name: table, column_name: column } of textColumns) {
    assert.equal(await count(table, `WHERE ${column} ILIKE '%example.test%'`), 0, `${table}.${column} não guarda e-mail`);
  }

  // --- Um segundo boot no mesmo banco não falha nem perde nada ---
  const eventsStored = await count("panel_access_events");
  const marksStored = await count("player_sessions", "WHERE panel_until IS NOT NULL");
  const restarted = createTopicStore(connection, options);
  try {
    await restarted.init();
    assert.equal(await count("panel_access_events"), eventsStored, "os registros de acesso ficam");
    assert.equal(await count("player_sessions", "WHERE panel_until IS NOT NULL"), marksStored, "as marcas das sessões ficam");
    assert.equal(await count("schema_migrations", "WHERE id = $1", [PANEL_MIGRATION_ID]), 1);
  } finally {
    await restarted.close();
  }

  console.log("Smoke do painel aprovado: migração aditiva que roda duas vezes sem mudar nada, sessão da lista abre e as outras não, e-mail não conferido não abre, 12 horas, sair, lista vazia e conta tirada da lista, rotas sem permissão iguais a rota que não existe (também com outro método e com barra no fim), leitura da conta sem o campo do painel, totais e 14 dias, pesquisa com recortes e tempo, recorte pequeno (um do aceite antigo fica fora e vira número, cinco entram, cidade só de quem está em dia) no recorte e no perfil dos grupos, grupos e contra a corrente só com nome de quem está em dia, cruzamento, lista paginada e busca, pessoa com duelos e toques, aceite antigo fora de lista, de grupo e de leitura por identificador, uma linha de acesso por leitura gravada antes dela e sem texto livre no alvo, nenhuma outra gravação e nenhuma resposta com e-mail, código do CPF ou identificador do Google.");
} finally {
  await new Promise((resolve) => server.close(resolve));
  await audit.end();
  await store.close();
}

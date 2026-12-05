import assert from "node:assert/strict";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import pg from "pg";
import CATALOG from "../../shared/elections-2026.json" with { type: "json" };
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { CONSENT_VERSION, CONSENT_VERSION_PREVIOUS, isValidCpf } from "../../shared/registration.js";
import { createApprovedTestRegistry } from "../test-support/editorial-fixtures.js";
import {
  REGISTRATION_ATTEMPTS_PER_DAY,
  REGISTRATION_CITY_MIGRATION_ID,
  cpfPseudonym,
  installRegistrationSchema,
} from "../src/registration-store.js";
import { createTopicStore } from "../src/topic-store.js";
import { requireDisposableDatabase } from "../test-support/disposable-db.js";

// Cadastro com CPF (ICM 71, #336) contra um PostgreSQL de verdade. Roda só no
// banco descartável do workflow de integração. O store é criado como o
// servidor cria: com a exigência do cadastro ligada.
// Desde a ICM 88 (#377) confere também a cidade, o histórico de aceites, a
// atualização do cadastro e a migração que os criou.
const connection = requireDisposableDatabase();

const SURVEY = PHOTO_SURVEYS[0];
const SECRET = "segredo-do-smoke-de-cadastro-com-mais-de-32-caracteres";
// Um dia que nenhum outro smoke usa.
const DAY_ONE = new Date("2034-06-12T15:00:00.000Z");
let now = DAY_ONE;
const options = {
  candidateRegistry: createApprovedTestRegistry(CATALOG.map((person) => person.id)),
  clock: () => now,
  photoSurveys: PHOTO_SURVEYS,
};
const store = createTopicStore(connection, options);
// Só para montar o que existia antes da exigência: respostas de quem não tinha conta.
const legacy = createTopicStore(connection, { ...options, requirePhotoSurveyRegistration: async () => {} });
const audit = new pg.Pool({ connectionString: connection });
await store.init();

const rejectsWith = (promise, status, code) => assert.rejects(promise, (error) => {
  assert.equal(error.code, code, error.message);
  assert.equal(error.status, status, error.message);
  return true;
});
const count = async (table, where = "", values = []) => Number((await audit.query(`SELECT count(*) AS total FROM ${table} ${where}`, values)).rows[0].total);
const surveyRows = async () => [
  await count("photo_survey_draws"), await count("photo_survey_responses"),
  await count("photo_survey_round_draws"), await count("photo_survey_round_responses"),
];
const picksOf = (draw, offset = 0) => draw.groups.map((group, index) => group[(index + offset) % group.length]);

// CPFs válidos e novos a cada execução, por uma conta separada da de shared/.
const usedCpfs = [];
function newCpf() {
  for (;;) {
    const base = Array.from({ length: 9 }, () => randomInt(10));
    const digit = (digits, weight) => {
      const rest = (digits.reduce((sum, value, index) => sum + value * (weight - index), 0) * 10) % 11;
      return rest === 10 ? 0 : rest;
    };
    const first = digit(base, 10);
    const cpf = [...base, first, digit([...base, first], 11)].join("");
    if (!isValidCpf(cpf) || usedCpfs.includes(cpf)) continue;
    usedCpfs.push(cpf);
    return cpf;
  }
}
const hashOf = (cpf) => cpfPseudonym(cpf, SECRET);
// Códigos de município do IBGE, um por estado usado aqui.
const CITY = Object.freeze({ SP: 3550308, RJ: 3304557, AC: 1200401, MG: 3106200 });
const profile = { ageRange: "25-34", gender: "mulher", state: "SP", cityCode: CITY.SP, consentVersion: CONSENT_VERSION };
// O que o aplicativo de antes da cidade manda: o texto de aceite anterior, sem cidade.
const oldAppProfile = { ageRange: "25-34", gender: "mulher", state: "SP", consentVersion: CONSENT_VERSION_PREVIOUS };
const register = (token, cpf, extra = {}) => store.registerCpf({ recoveryKey: token, cpfHash: hashOf(cpf), ...profile, ...extra });
const newAnonymous = () => store.createPlayer({ networkHash: randomBytes(32).toString("hex") });
const subjects = [];
async function newAccount(currentToken = "") {
  const subject = `cpf-smoke-${randomUUID()}`;
  subjects.push(subject);
  const login = await store.signInWithGoogle({ identity: { subject, displayName: "Teste" }, currentToken, topicId: "eleicoes-2026" });
  return { subject, token: login.sessionToken, login };
}
const signIn = (subject, currentToken = "") => store.signInWithGoogle({ identity: { subject, displayName: "Teste" }, currentToken, topicId: "eleicoes-2026" });
const attemptsOf = async (subject) => Number((await audit.query(
  "SELECT coalesce(sum(used), 0) AS used FROM cpf_registration_attempts WHERE subject = $1",
  [subject],
)).rows[0].used);
const respond = (token, body, surveyId = SURVEY.id) => store.photoSurveyRespond({ recoveryKey: token, surveyId, answerId: randomUUID(), ...body });
const registrationRow = async (subject) => (await audit.query("SELECT * FROM cpf_registrations WHERE subject = $1", [subject])).rows[0];
// O histórico de aceites de uma conta, na ordem em que foi gravado.
const consentsOf = async (subject) => (await audit.query(
  "SELECT consent_version, accepted_at FROM cpf_consent_events WHERE provider = 'google' AND subject = $1 ORDER BY id",
  [subject],
)).rows.map((row) => [row.consent_version, new Date(row.accepted_at).toISOString()]);
const update = (token, extra = {}) => store.updateRegistration({ recoveryKey: token, state: "MG", cityCode: CITY.MG, consentVersion: CONSENT_VERSION, ...extra });

try {
  assert.equal(await count("schema_migrations", "WHERE id = '2026-11-16-cpf-registration-v1'"), 1);
  assert.equal(await count("schema_migrations", "WHERE id = $1", [REGISTRATION_CITY_MIGRATION_ID]), 1);

  // --- Sem cadastro não há sorteio nem resposta, e nada é gravado ---
  const visitor = await newAnonymous();
  const ana = await newAccount();
  const rowsBefore = await surveyRows();
  for (const token of [visitor.recoveryKey, ana.token]) {
    await rejectsWith(store.photoSurveyDraw(token, SURVEY.id), 403, "CPF_REGISTRATION_REQUIRED");
    await rejectsWith(respond(token, { pickIds: ["a", "b", "c", "d"], superIds: ["a"] }), 403, "CPF_REGISTRATION_REQUIRED");
    // Rodadas (ICM 75, #350): pedir a rodada seguinte ou dizer a rodada não muda a recusa.
    await rejectsWith(store.photoSurveyDraw(token, SURVEY.id, { next: true }), 403, "CPF_REGISTRATION_REQUIRED");
    await rejectsWith(respond(token, { pickIds: ["a", "b", "c", "d"], superIds: ["a"], round: 2 }), 403, "CPF_REGISTRATION_REQUIRED");
  }
  assert.deepEqual(await surveyRows(), rowsBefore, "a recusa não emite sorteio nem grava resposta");
  await rejectsWith(store.photoSurveyDraw("pm2_chave-que-nao-existe", SURVEY.id), 401, undefined);
  // A definição pública continua aberta a qualquer visitante.
  assert.equal((await store.photoSurvey(SURVEY.id)).id, SURVEY.id);

  // --- O cadastro só vale para conta Google ---
  const registrationsBefore = await count("cpf_registrations");
  await rejectsWith(register(visitor.recoveryKey, newCpf()), 403, "GOOGLE_ACCOUNT_REQUIRED");
  await rejectsWith(register("pms_sessao-que-nao-existe", newCpf()), 401, undefined);
  assert.equal(await count("cpf_registrations"), registrationsBefore);

  // --- Pedido malformado chega ao store: recusado antes de qualquer gravação ---
  for (const cpfHash of [undefined, "", "abc", usedCpfs[0], hashOf(usedCpfs[0]).toUpperCase(), `${hashOf(usedCpfs[0])}0`]) {
    await rejectsWith(store.registerCpf({ recoveryKey: ana.token, cpfHash, ...profile }), 400, "CPF_INVALID");
  }
  for (const change of [{ ageRange: "0-15" }, { gender: "x" }, { state: "sp" }, { state: "XX" }]) {
    await rejectsWith(register(ana.token, usedCpfs[0], change), 400, "REGISTRATION_INVALID");
  }
  // Só o texto atual e o de antes entram (ICM 88, #377).
  for (const consentVersion of ["", undefined, "2020-01-01"]) {
    await rejectsWith(register(ana.token, usedCpfs[0], { consentVersion }), 400, "CONSENT_VERSION_MISMATCH");
  }
  // A cidade (ICM 88, #377): de outro estado, fora da lista, ausente ou em
  // texto; e, com o texto de antes, cidade nenhuma.
  for (const change of [
    { cityCode: CITY.RJ }, { state: "RJ" }, { cityCode: 3599999 }, { cityCode: null }, { cityCode: undefined }, { cityCode: String(CITY.SP) },
    { consentVersion: CONSENT_VERSION_PREVIOUS },
  ]) {
    await rejectsWith(register(ana.token, usedCpfs[0], change), 400, "REGISTRATION_INVALID");
  }
  assert.equal(await count("cpf_registrations"), registrationsBefore);
  assert.equal(await attemptsOf(ana.subject), 0, "pedido malformado não conta tentativa");
  assert.deepEqual(await consentsOf(ana.subject), [], "pedido recusado não deixa aceite no histórico");

  // --- Cadastro: grava o código, nunca o número ---
  const anaCpf = newCpf();
  const created = await register(ana.token, anaCpf);
  assert.deepEqual(created, { status: "created", registeredAt: DAY_ONE.toISOString() });
  const row = await registrationRow(ana.subject);
  assert.equal(row.provider, "google");
  assert.equal(row.cpf_hmac, hashOf(anaCpf));
  assert.equal(row.age_range, "25-34");
  assert.equal(row.gender, "mulher");
  assert.equal(row.state, "SP");
  assert.equal(row.consent_version, CONSENT_VERSION);
  assert.equal(new Date(row.consented_at).toISOString(), DAY_ONE.toISOString());
  assert.deepEqual(Object.keys(row).sort(), ["age_range", "city_code", "consent_version", "consented_at", "cpf_hmac", "gender", "provider", "registered_at", "state", "subject"]);
  assert.equal(await attemptsOf(ana.subject), 1);
  // Cadastro novo (ICM 88, #377): a cidade fica na linha e o aceite, no histórico.
  assert.equal(row.city_code, CITY.SP);
  assert.deepEqual(await consentsOf(ana.subject), [[CONSENT_VERSION, DAY_ONE.toISOString()]]);

  // --- A mesma conta: o mesmo CPF repete sem gravar; outro CPF é recusado ---
  now = new Date(DAY_ONE.getTime() + 60_000);
  assert.deepEqual(await register(ana.token, anaCpf), { status: "alreadyRegistered", registeredAt: DAY_ONE.toISOString() });
  await rejectsWith(register(ana.token, newCpf()), 409, "REGISTRATION_EXISTS");
  assert.equal(await count("cpf_registrations", "WHERE subject = $1", [ana.subject]), 1);
  assert.equal(await attemptsOf(ana.subject), 1, "quem já tem cadastro não gasta tentativa");
  assert.deepEqual(await consentsOf(ana.subject), [[CONSENT_VERSION, DAY_ONE.toISOString()]], "repetir o cadastro não repete o aceite");
  now = DAY_ONE;

  // --- Com cadastro, o percurso da pesquisa passa inteiro ---
  const anaDraw = await store.photoSurveyDraw(ana.token, SURVEY.id);
  assert.equal(anaDraw.response, null);
  // O sorteio diz que o cadastro está em dia, e só isso (ICM 88, #377).
  assert.deepEqual(Object.keys(anaDraw), ["survey", "draw", "response", "round", "progress", "lastAnswered", "registration"]);
  assert.deepEqual(anaDraw.registration, { current: true });
  assert.deepEqual(anaDraw.draw.groups.map((group) => group.length), Array(8).fill(2), "oito duelos de duas fotos (ICM 83)");
  const anaPicks = picksOf(anaDraw.draw, 1);
  const anaAnswer = await respond(ana.token, { pickIds: anaPicks, superIds: [anaPicks[2]] });
  assert.equal(anaAnswer.status, "created");
  assert.deepEqual((await store.photoSurveyDraw(ana.token, SURVEY.id)).response, anaAnswer.response);
  await rejectsWith(respond(ana.token, { pickIds: picksOf(anaDraw.draw, 2), superIds: [picksOf(anaDraw.draw, 2)[0]] }), 409, "PHOTO_SURVEY_ALREADY_ANSWERED");
  // Outra sessão da mesma conta, em outro aparelho, já entra cadastrada.
  const anaOtherDevice = await signIn(ana.subject);
  assert.deepEqual((await store.photoSurveyDraw(anaOtherDevice.sessionToken, SURVEY.id)).response, anaAnswer.response);

  // --- Um CPF, uma conta ---
  const bruno = await newAccount();
  await rejectsWith(register(bruno.token, anaCpf), 409, "CPF_ALREADY_REGISTERED");
  assert.equal(await count("cpf_registrations", "WHERE subject = $1", [bruno.subject]), 0);
  assert.equal(await attemptsOf(bruno.subject), 1, "a tentativa recusada fica contada");
  await rejectsWith(store.photoSurveyDraw(bruno.token, SURVEY.id), 403, "CPF_REGISTRATION_REQUIRED");
  // O perfil diferente não muda nada: quem decide é o CPF.
  await rejectsWith(register(bruno.token, anaCpf, { ageRange: "60+", gender: "homem", state: "RJ", cityCode: CITY.RJ }), 409, "CPF_ALREADY_REGISTERED");
  assert.deepEqual(await consentsOf(bruno.subject), [], "cadastro recusado não deixa aceite no histórico");
  assert.equal((await register(bruno.token, newCpf(), { ageRange: "60+", gender: "nao-informado", state: "AC", cityCode: CITY.AC })).status, "created");
  assert.equal((await registrationRow(bruno.subject)).city_code, CITY.AC);
  assert.equal((await store.photoSurveyDraw(bruno.token, SURVEY.id)).response, null);

  // --- Rodadas (ICM 75, #350): com cadastro, a conta joga a rodada seguinte ---
  const brunoOne = await store.photoSurveyDraw(bruno.token, SURVEY.id);
  const brunoPicks = picksOf(brunoOne.draw, 0);
  const brunoAnswer = await respond(bruno.token, { pickIds: brunoPicks, superIds: [brunoPicks[1]] });
  assert.deepEqual([brunoAnswer.status, brunoAnswer.round, brunoAnswer.progress.canContinue], ["created", 1, true]);
  const brunoTwo = await store.photoSurveyDraw(bruno.token, SURVEY.id, { next: true });
  assert.equal(brunoTwo.round, 2);
  assert.equal(brunoTwo.response, null);
  assert.deepEqual(brunoTwo.lastAnswered, { round: 1, response: brunoAnswer.response });
  const brunoTwoPicks = picksOf(brunoTwo.draw, 3);
  const brunoTwoAnswer = await respond(bruno.token, { pickIds: brunoTwoPicks, superIds: [brunoTwoPicks[0]], round: 2 });
  assert.equal(brunoTwoAnswer.status, "created");
  assert.equal(brunoTwoAnswer.progress.answeredRounds, 2);
  // Outra sessão da mesma conta, em outro aparelho, continua de onde a conta parou.
  const brunoOtherDevice = await signIn(bruno.subject);
  const brunoElsewhere = await store.photoSurveyDraw(brunoOtherDevice.sessionToken, SURVEY.id);
  assert.equal(brunoElsewhere.round, 2);
  assert.deepEqual(brunoElsewhere.response, brunoTwoAnswer.response);
  assert.deepEqual(brunoElsewhere.lastAnswered, { round: 2, response: brunoTwoAnswer.response });
  assert.equal((await store.photoSurveyDraw(brunoOtherDevice.sessionToken, SURVEY.id, { next: true })).round, 3);
  // Sem cadastro, a rodada aberta de outra conta não muda nada para o visitante.
  await rejectsWith(store.photoSurveyDraw(visitor.recoveryKey, SURVEY.id, { next: true }), 403, "CPF_REGISTRATION_REQUIRED");

  // --- Duas contas disputam o mesmo CPF ao mesmo tempo: uma grava, a outra recebe 409, nunca 500 ---
  for (let round = 0; round < 6; round += 1) {
    const pair = [await newAccount(), await newAccount()];
    const disputed = newCpf();
    const settled = await Promise.allSettled(pair.map((account) => register(account.token, disputed)));
    assert.deepEqual(settled.map((result) => result.status).sort(), ["fulfilled", "rejected"], `CPF disputado, rodada ${round}`);
    const refused = settled.find((result) => result.status === "rejected").reason;
    assert.equal(refused.code, "CPF_ALREADY_REGISTERED", refused.message);
    assert.equal(refused.status, 409);
    assert.equal(await count("cpf_registrations", "WHERE cpf_hmac = $1", [hashOf(disputed)]), 1);
    // Só quem gravou o cadastro tem aceite no histórico.
    assert.equal(await count("cpf_consent_events", "WHERE subject = ANY($1)", [pair.map((account) => account.subject)]), 1);
  }

  // --- A mesma conta manda o cadastro duas vezes ao mesmo tempo (duas abas) ---
  const carla = await newAccount();
  const carlaCpf = newCpf();
  const twice = await Promise.all([register(carla.token, carlaCpf), register(carla.token, carlaCpf)]);
  assert.deepEqual(twice.map((result) => result.status).sort(), ["alreadyRegistered", "created"]);
  assert.equal(await count("cpf_registrations", "WHERE subject = $1", [carla.subject]), 1);
  assert.equal(await count("cpf_consent_events", "WHERE subject = $1", [carla.subject]), 1);

  // --- Limite de tentativas por conta e por dia ---
  const dora = await newAccount();
  for (let attempt = 1; attempt <= REGISTRATION_ATTEMPTS_PER_DAY; attempt += 1) {
    await rejectsWith(register(dora.token, anaCpf), 409, "CPF_ALREADY_REGISTERED");
    assert.equal(await attemptsOf(dora.subject), attempt);
  }
  // Esgotado o limite, nem um CPF livre entra hoje.
  const doraCpf = newCpf();
  now = new Date("2034-06-12T23:00:00.000Z");
  await assert.rejects(register(dora.token, doraCpf), (error) => {
    assert.equal(error.status, 429);
    assert.equal(error.code, "REGISTRATION_ATTEMPT_LIMIT");
    // Até a meia-noite de São Paulo: 03:00 UTC do dia seguinte.
    assert.equal(error.retryAfterSeconds, 4 * 3600);
    return true;
  });
  await rejectsWith(register(dora.token, anaCpf), 429, "REGISTRATION_ATTEMPT_LIMIT");
  // O dia do limite é o de São Paulo: à 01:00 UTC do dia 13 ainda é dia 12 lá,
  // e a conta continua barrada até a meia-noite de São Paulo.
  now = new Date("2034-06-13T01:00:00.000Z");
  await assert.rejects(register(dora.token, doraCpf), (error) => {
    assert.equal(error.code, "REGISTRATION_ATTEMPT_LIMIT");
    assert.equal(error.retryAfterSeconds, 2 * 3600);
    return true;
  });
  now = new Date("2034-06-13T02:59:59.999Z");
  await rejectsWith(register(dora.token, doraCpf), 429, "REGISTRATION_ATTEMPT_LIMIT");
  assert.equal(await attemptsOf(dora.subject), REGISTRATION_ATTEMPTS_PER_DAY, "a recusa por limite não passa do teto");
  assert.equal(await count("cpf_registrations", "WHERE subject = $1", [dora.subject]), 0);
  // O limite é da conta: outra conta segue podendo se cadastrar.
  assert.equal((await register((await newAccount()).token, newCpf())).status, "created");
  // No dia editorial seguinte a conta volta a poder.
  now = new Date("2034-06-13T03:00:00.000Z");
  assert.equal((await register(dora.token, doraCpf)).status, "created");
  now = DAY_ONE;

  // --- Resposta dada sem conta, antes da exigência: a pessoa entra, se cadastra e continua com ela ---
  const elis = await newAnonymous();
  const elisDraw = await legacy.photoSurveyDraw(elis.recoveryKey, SURVEY.id);
  const elisPicks = picksOf(elisDraw.draw, 3);
  const elisAnswer = (await legacy.photoSurveyRespond({
    recoveryKey: elis.recoveryKey, surveyId: SURVEY.id, answerId: randomUUID(), pickIds: elisPicks, superIds: [elisPicks[0]],
  })).response;
  // Sem conta, nem a resposta que ela deu é devolvida.
  await rejectsWith(store.photoSurveyDraw(elis.recoveryKey, SURVEY.id), 403, "CPF_REGISTRATION_REQUIRED");
  const elisAccount = await newAccount(elis.recoveryKey);
  await rejectsWith(store.photoSurveyDraw(elisAccount.token, SURVEY.id), 403, "CPF_REGISTRATION_REQUIRED");
  assert.equal((await register(elisAccount.token, newCpf())).status, "created");
  const elisSeen = await store.photoSurveyDraw(elisAccount.token, SURVEY.id);
  assert.deepEqual(elisSeen.response, elisAnswer, "a resposta dada sem conta continua sendo a da pessoa");
  // As mesmas telas. Respondido, o lote volta sem os motivos, que só vão no lote por responder (ICM 86, #373).
  assert.deepEqual(elisSeen.draw, { groups: elisDraw.draw.groups });
  assert.deepEqual(elisDraw.draw.reasons, elisDraw.draw.groups.map(() => ""));
  // Outras escolhas (no duelo, o deslocamento par troca a foto de cada dupla): a resposta dada vale.
  await rejectsWith(respond(elisAccount.token, { pickIds: picksOf(elisSeen.draw, 2), superIds: [picksOf(elisSeen.draw, 2)[0]] }), 409, "PHOTO_SURVEY_ALREADY_ANSWERED");

  // O mesmo, entrando numa conta que já existia e já tinha cadastro.
  const fabio = await newAccount();
  assert.equal((await register(fabio.token, newCpf())).status, "created");
  const gil = await newAnonymous();
  const gilDraw = await legacy.photoSurveyDraw(gil.recoveryKey, SURVEY.id);
  const gilPicks = picksOf(gilDraw.draw, 2);
  const gilAnswer = (await legacy.photoSurveyRespond({
    recoveryKey: gil.recoveryKey, surveyId: SURVEY.id, answerId: randomUUID(), pickIds: gilPicks, superIds: [gilPicks[1]],
  })).response;
  const linked = await signIn(fabio.subject, gil.recoveryKey);
  assert.equal(linked.merge.status, "linked");
  for (const token of [linked.sessionToken, fabio.token]) {
    assert.deepEqual((await store.photoSurveyDraw(token, SURVEY.id)).response, gilAnswer);
  }
  // A chave antiga deixou de valer: 401, não um jeito de responder sem cadastro.
  await rejectsWith(store.photoSurveyDraw(gil.recoveryKey, SURVEY.id), 401, undefined);

  // --- O cadastro é da conta: se o jogador ativo muda, ele acompanha ---
  const hugo = await newAccount();
  assert.equal((await register(hugo.token, newCpf())).status, "created");
  const hugoDraw = await store.photoSurveyDraw(hugo.token, SURVEY.id);
  const iris = await newAnonymous();
  const daily = await store.dailySession(iris.recoveryKey, "eleicoes-2026");
  await store.dailyVote({
    topicId: "eleicoes-2026", editionId: daily.edition.id, slot: 1, winnerId: daily.round.candidateIds[1],
    answerId: randomUUID(), recoveryKey: iris.recoveryKey, playerVersion: 0,
  });
  const switched = await signIn(hugo.subject, iris.recoveryKey);
  assert.equal(switched.merge.status, "combined");
  assert.equal(switched.merge.activeDaily, "anonymous");
  for (const token of [switched.sessionToken, hugo.token]) {
    // Sem resposta ainda: o jogador que virou o ativo recebe o próprio sorteio.
    const seen = await store.photoSurveyDraw(token, SURVEY.id);
    assert.equal(seen.response, null);
    assert.equal(seen.draw.groups.length, hugoDraw.draw.groups.length);
  }
  assert.deepEqual(await register(switched.sessionToken, usedCpfs.at(-1)), { status: "alreadyRegistered", registeredAt: DAY_ONE.toISOString() });

  // ===== Cidade e aceite novo (ICM 88, #377) =====

  // --- O aplicativo de antes: cadastra com o texto anterior, sem cidade, e responde ---
  const DAY_OLD = new Date("2034-06-14T15:00:00.000Z");
  const DAY_UPDATE = new Date("2034-06-15T18:30:00.000Z");
  now = DAY_OLD;
  const julia = await newAccount();
  const juliaCpf = newCpf();
  assert.deepEqual(
    await store.registerCpf({ recoveryKey: julia.token, cpfHash: hashOf(juliaCpf), ...oldAppProfile }),
    { status: "created", registeredAt: DAY_OLD.toISOString() },
  );
  const juliaOld = await registrationRow(julia.subject);
  assert.deepEqual([juliaOld.state, juliaOld.city_code, juliaOld.consent_version], ["SP", null, CONSENT_VERSION_PREVIOUS]);
  assert.deepEqual(await consentsOf(julia.subject), [[CONSENT_VERSION_PREVIOUS, DAY_OLD.toISOString()]]);
  // O sorteio sai, diz que o cadastro não está em dia e leva o estado informado.
  const juliaDraw = await store.photoSurveyDraw(julia.token, SURVEY.id);
  assert.deepEqual(juliaDraw.registration, { current: false, state: "SP" });
  // O servidor não recusa resposta por aceite antigo.
  const juliaPicks = picksOf(juliaDraw.draw, 0);
  const juliaAnswer = await respond(julia.token, { pickIds: juliaPicks, superIds: [juliaPicks[0]] });
  assert.equal(juliaAnswer.status, "created");
  assert.ok(!("registration" in juliaAnswer), "só o sorteio diz como está o cadastro");
  const juliaNext = await store.photoSurveyDraw(julia.token, SURVEY.id, { next: true });
  assert.deepEqual([juliaNext.round, juliaNext.registration], [2, { current: false, state: "SP" }]);

  // --- Atualização malformada: recusada antes de qualquer gravação ---
  now = DAY_UPDATE;
  for (const change of [{ cityCode: CITY.SP }, { cityCode: null }, { cityCode: String(CITY.MG) }, { cityCode: 3199999 }, { state: "mg" }, { state: "XX" }]) {
    await rejectsWith(update(julia.token, change), 400, "REGISTRATION_INVALID");
  }
  for (const consentVersion of [CONSENT_VERSION_PREVIOUS, "", undefined]) {
    await rejectsWith(update(julia.token, { consentVersion }), 400, "CONSENT_VERSION_MISMATCH");
  }
  assert.deepEqual(await registrationRow(julia.subject), juliaOld);
  assert.equal((await consentsOf(julia.subject)).length, 1);

  // --- Atualização: grava estado, cidade, versão e hora; o histórico fica com os dois aceites ---
  assert.deepEqual(await update(julia.token), { updated: true });
  const juliaNew = await registrationRow(julia.subject);
  assert.deepEqual(
    [juliaNew.state, juliaNew.city_code, juliaNew.consent_version, new Date(juliaNew.consented_at).toISOString()],
    ["MG", CITY.MG, CONSENT_VERSION, DAY_UPDATE.toISOString()],
  );
  // O que a atualização não toca: o código do CPF, a idade, o gênero e a data do cadastro.
  assert.deepEqual(
    [juliaNew.cpf_hmac, juliaNew.age_range, juliaNew.gender, new Date(juliaNew.registered_at).toISOString()],
    [hashOf(juliaCpf), "25-34", "mulher", DAY_OLD.toISOString()],
  );
  assert.deepEqual(await consentsOf(julia.subject), [
    [CONSENT_VERSION_PREVIOUS, DAY_OLD.toISOString()],
    [CONSENT_VERSION, DAY_UPDATE.toISOString()],
  ]);
  // A rodada aberta continua a mesma, agora com o cadastro em dia.
  const juliaAfter = await store.photoSurveyDraw(julia.token, SURVEY.id);
  assert.deepEqual([juliaAfter.round, juliaAfter.registration], [2, { current: true }]);
  assert.deepEqual(juliaAfter.draw, juliaNext.draw);
  // Outra sessão da mesma conta já vê o cadastro em dia.
  assert.deepEqual((await store.photoSurveyDraw((await signIn(julia.subject)).sessionToken, SURVEY.id)).registration, { current: true });

  // --- A atualização vale uma vez por versão: repetida, responde igual e não muda nada ---
  now = new Date(DAY_UPDATE.getTime() + 3_600_000);
  assert.deepEqual(await update(julia.token, { state: "RJ", cityCode: CITY.RJ }), { updated: true });
  assert.deepEqual(await registrationRow(julia.subject), juliaNew);
  assert.equal((await consentsOf(julia.subject)).length, 2);
  // Quem se cadastrou já com o texto atual também não muda.
  assert.deepEqual(await update(ana.token), { updated: true });
  assert.deepEqual(await registrationRow(ana.subject), row);
  assert.deepEqual(await consentsOf(ana.subject), [[CONSENT_VERSION, DAY_ONE.toISOString()]]);

  // --- Duas atualizações da mesma conta ao mesmo tempo (duas abas): uma grava, as duas respondem igual ---
  now = DAY_OLD;
  const lia = await newAccount();
  await store.registerCpf({ recoveryKey: lia.token, cpfHash: hashOf(newCpf()), ...oldAppProfile });
  now = DAY_UPDATE;
  assert.deepEqual(
    await Promise.all([update(lia.token), update(lia.token, { state: "RJ", cityCode: CITY.RJ })]),
    [{ updated: true }, { updated: true }],
  );
  const liaRow = await registrationRow(lia.subject);
  assert.ok([["MG", CITY.MG], ["RJ", CITY.RJ]].some(([state, city]) => liaRow.state === state && liaRow.city_code === city), "o estado e a cidade gravados são do mesmo pedido");
  assert.equal(liaRow.consent_version, CONSENT_VERSION);
  assert.deepEqual((await consentsOf(lia.subject)).map(([version]) => version), [CONSENT_VERSION_PREVIOUS, CONSENT_VERSION]);

  // --- Atualização sem cadastro: a recusa de sempre, e nada é gravado ---
  const semCadastro = await newAccount();
  const totalsBefore = [await count("cpf_registrations"), await count("cpf_consent_events")];
  await rejectsWith(update(semCadastro.token), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(update(visitor.recoveryKey), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(update("pms_sessao-que-nao-existe"), 401, undefined);
  assert.deepEqual([await count("cpf_registrations"), await count("cpf_consent_events")], totalsBefore);

  // --- Cadastro gravado por um servidor de antes, depois da migração, e atualizado antes do boot seguinte ---
  // A linha entra sem cidade e sem registro no histórico, e nenhuma instalação
  // roda no meio. A atualização põe no histórico o aceite que a linha tinha,
  // com a versão e a hora dela, e depois o novo.
  const DAY_GAP = new Date("2034-05-20T09:15:00.000Z");
  const nina = await newAccount();
  await audit.query(`INSERT INTO cpf_registrations
      (provider, subject, cpf_hmac, age_range, gender, state, consent_version, consented_at, registered_at)
    VALUES ('google', $1, $2, '35-44', 'mulher', 'AC', $3, $4, $4)`, [nina.subject, hashOf(newCpf()), CONSENT_VERSION_PREVIOUS, DAY_GAP]);
  assert.deepEqual(await consentsOf(nina.subject), []);
  now = DAY_UPDATE;
  assert.deepEqual(await store.updateRegistration({ recoveryKey: nina.token, state: "AC", cityCode: CITY.AC, consentVersion: CONSENT_VERSION }), { updated: true });
  assert.deepEqual(await consentsOf(nina.subject), [
    [CONSENT_VERSION_PREVIOUS, DAY_GAP.toISOString()],
    [CONSENT_VERSION, DAY_UPDATE.toISOString()],
  ]);
  const ninaRow = await registrationRow(nina.subject);
  assert.deepEqual(
    [ninaRow.state, ninaRow.city_code, ninaRow.consent_version, new Date(ninaRow.consented_at).toISOString(), new Date(ninaRow.registered_at).toISOString()],
    ["AC", CITY.AC, CONSENT_VERSION, DAY_UPDATE.toISOString(), DAY_GAP.toISOString()],
  );
  now = DAY_ONE;

  // --- O número do CPF não está em lugar nenhum das tabelas do cadastro ---
  const dump = JSON.stringify((await audit.query(`SELECT
    (SELECT coalesce(json_agg(r), '[]'::json) FROM cpf_registrations r) AS registrations,
    (SELECT coalesce(json_agg(a), '[]'::json) FROM cpf_registration_attempts a) AS attempts,
    (SELECT coalesce(json_agg(e), '[]'::json) FROM cpf_consent_events e) AS consents`)).rows[0]);
  for (const cpf of usedCpfs) assert.ok(!dump.includes(cpf), "um CPF apareceu em texto no banco");
  assert.ok(dump.includes(hashOf(anaCpf)));

  // --- Cadastro que já existia antes da migração: ganha o aceite que tinha ---
  // A linha entra como o servidor de antes gravava: sem cidade e sem registro
  // no histórico. O boot seguinte preenche o histórico com a versão e a hora
  // que estão na linha.
  const DAY_BEFORE = new Date("2034-05-02T12:00:00.000Z");
  const maya = await newAccount();
  const mayaHash = hashOf(newCpf());
  await audit.query(`INSERT INTO cpf_registrations
      (provider, subject, cpf_hmac, age_range, gender, state, consent_version, consented_at, registered_at)
    VALUES ('google', $1, $2, '35-44', 'homem', 'RJ', $3, $4, $4)`, [maya.subject, mayaHash, CONSENT_VERSION_PREVIOUS, DAY_BEFORE]);
  assert.deepEqual(await consentsOf(maya.subject), []);

  // --- Um segundo boot no mesmo banco não falha, não perde cadastros e não duplica o histórico ---
  const registered = await count("cpf_registrations");
  const consentsBefore = (await audit.query("SELECT id, provider, subject, consent_version, accepted_at FROM cpf_consent_events ORDER BY id")).rows;
  // O último número que a sequência do histórico entregou. Cada número gasto
  // sem virar linha aparece aqui.
  const consentSequence = async (db = audit) => Number((await db.query("SELECT last_value FROM cpf_consent_events_id_seq")).rows[0].last_value);
  const sequenceBefore = await consentSequence();
  const restarted = createTopicStore(connection, options);
  try {
    await restarted.init();
    assert.equal(await count("cpf_registrations"), registered);
    assert.deepEqual((await restarted.photoSurveyDraw(ana.token, SURVEY.id)).response, anaAnswer.response);
    await rejectsWith(restarted.photoSurveyDraw(visitor.recoveryKey, SURVEY.id), 403, "CPF_REGISTRATION_REQUIRED");
    // O histórico de antes ficou igual, linha por linha; só entrou o aceite do
    // cadastro que não tinha registro.
    const consentsAfter = (await audit.query("SELECT id, provider, subject, consent_version, accepted_at FROM cpf_consent_events ORDER BY id")).rows;
    assert.deepEqual(consentsAfter.slice(0, consentsBefore.length), consentsBefore);
    assert.equal(consentsAfter.length, consentsBefore.length + 1);
    // O boot só gastou o número do aceite que faltava: quem já tinha registro
    // ficou de fora do preenchimento.
    assert.equal(await consentSequence(), sequenceBefore + 1);
    assert.deepEqual(await consentsOf(maya.subject), [[CONSENT_VERSION_PREVIOUS, DAY_BEFORE.toISOString()]]);
    // A linha do cadastro não mudou, e a pessoa passa pela atualização como as outras.
    const mayaRow = await registrationRow(maya.subject);
    assert.deepEqual(
      [mayaRow.cpf_hmac, mayaRow.state, mayaRow.city_code, mayaRow.consent_version, new Date(mayaRow.consented_at).toISOString()],
      [mayaHash, "RJ", null, CONSENT_VERSION_PREVIOUS, DAY_BEFORE.toISOString()],
    );
    assert.deepEqual((await restarted.photoSurveyDraw(maya.token, SURVEY.id)).registration, { current: false, state: "RJ" });
    now = DAY_UPDATE;
    assert.deepEqual(await restarted.updateRegistration({ recoveryKey: maya.token, state: "RJ", cityCode: CITY.RJ, consentVersion: CONSENT_VERSION }), { updated: true });
    now = DAY_ONE;
    assert.deepEqual(await consentsOf(maya.subject), [
      [CONSENT_VERSION_PREVIOUS, DAY_BEFORE.toISOString()],
      [CONSENT_VERSION, DAY_UPDATE.toISOString()],
    ]);
    assert.deepEqual((await restarted.photoSurveyDraw(maya.token, SURVEY.id)).registration, { current: true });
    // Mais um boot: o histórico inteiro fica igual.
    const settled = (await audit.query("SELECT id, provider, subject, consent_version, accepted_at FROM cpf_consent_events ORDER BY id")).rows;
    const sequenceSettled = await consentSequence();
    await restarted.init();
    assert.deepEqual((await audit.query("SELECT id, provider, subject, consent_version, accepted_at FROM cpf_consent_events ORDER BY id")).rows, settled);
    assert.equal(await consentSequence(), sequenceSettled, "o boot sem aceite por preencher não gasta número da sequência");
  } finally {
    await restarted.close();
  }
  assert.equal(await count("schema_migrations", "WHERE id = '2026-11-16-cpf-registration-v1'"), 1);
  assert.equal(await count("schema_migrations", "WHERE id = $1", [REGISTRATION_CITY_MIGRATION_ID]), 1);
  // Cada cadastro tem o aceite que está na linha dele no histórico, e nenhuma
  // conta tem dois registros da mesma versão.
  assert.equal(await count("cpf_registrations r", `WHERE NOT EXISTS (SELECT 1 FROM cpf_consent_events e
    WHERE e.provider = r.provider AND e.subject = r.subject AND e.consent_version = r.consent_version AND e.accepted_at = r.consented_at)`), 0);
  assert.equal(Number((await audit.query(`SELECT count(*) AS total FROM (
    SELECT 1 FROM cpf_consent_events GROUP BY provider, subject, consent_version HAVING count(*) > 1) repeated`)).rows[0].total), 0);

  // --- A migração sobre as tabelas de antes dela, já com cadastros ---
  // Num esquema à parte, só deste teste: a tabela do cadastro como era antes
  // da ICM 88, com dois cadastros. A instalação roda duas vezes.
  const scratch = await audit.connect();
  try {
    await scratch.query("BEGIN");
    await scratch.query("CREATE SCHEMA icm88_migration_check");
    await scratch.query("SET LOCAL search_path TO icm88_migration_check");
    await scratch.query(`
      CREATE TABLE schema_migrations (id text PRIMARY KEY);
      CREATE TABLE player_identities (provider text NOT NULL, subject text NOT NULL, PRIMARY KEY (provider, subject));
      CREATE TABLE cpf_registrations (
        provider text NOT NULL,
        subject text NOT NULL,
        cpf_hmac char(64) NOT NULL UNIQUE CHECK (cpf_hmac ~ '^[0-9a-f]{64}$'),
        age_range text NOT NULL CHECK (age_range <> ''),
        gender text NOT NULL CHECK (gender <> ''),
        state char(2) NOT NULL CHECK (state ~ '^[A-Z]{2}$'),
        consent_version text NOT NULL CHECK (consent_version <> ''),
        consented_at timestamptz NOT NULL,
        registered_at timestamptz NOT NULL,
        PRIMARY KEY (provider, subject),
        FOREIGN KEY (provider, subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE
      );
      INSERT INTO schema_migrations(id) VALUES ('2026-11-16-cpf-registration-v1');
      INSERT INTO player_identities VALUES ('google', 'antes-1'), ('google', 'antes-2');
      INSERT INTO cpf_registrations VALUES
        ('google', 'antes-1', '${"c".repeat(64)}', '18-24', 'mulher', 'BA', '${CONSENT_VERSION_PREVIOUS}', '2034-04-01T10:00:00Z', '2034-04-01T10:00:00Z'),
        ('google', 'antes-2', '${"d".repeat(64)}', '60+', 'homem', 'PA', '${CONSENT_VERSION_PREVIOUS}', '2034-04-02T11:00:00Z', '2034-04-02T11:00:00Z');
    `);
    const before = (await scratch.query("SELECT * FROM cpf_registrations ORDER BY subject")).rows;
    const snapshot = async () => ({
      registrations: (await scratch.query("SELECT * FROM cpf_registrations ORDER BY subject")).rows,
      consents: (await scratch.query("SELECT id, provider, subject, consent_version, accepted_at FROM cpf_consent_events ORDER BY id")).rows,
      migrations: (await scratch.query("SELECT id FROM schema_migrations ORDER BY id")).rows.map((entry) => entry.id),
      // A sequência do histórico deste esquema: a instalação repetida não a gasta.
      sequence: await consentSequence(scratch),
    });
    await installRegistrationSchema(scratch);
    const once = await snapshot();
    // As linhas de antes ficam como estavam, só com a coluna nova, vazia.
    assert.deepEqual(once.registrations, before.map((entry) => ({ ...entry, city_code: null })));
    assert.deepEqual(
      once.consents.map((entry) => [entry.subject, entry.consent_version, new Date(entry.accepted_at).toISOString()]),
      [["antes-1", CONSENT_VERSION_PREVIOUS, "2034-04-01T10:00:00.000Z"], ["antes-2", CONSENT_VERSION_PREVIOUS, "2034-04-02T11:00:00.000Z"]],
    );
    assert.deepEqual(once.migrations, ["2026-11-16-cpf-registration-v1", REGISTRATION_CITY_MIGRATION_ID]);
    assert.equal(once.sequence, 2, "dois cadastros, dois números");
    await installRegistrationSchema(scratch);
    assert.deepEqual(await snapshot(), once, "a segunda instalação não muda nada");
  } finally {
    // O esquema do teste não fica no banco.
    await scratch.query("ROLLBACK");
    scratch.release();
  }
  assert.equal(await count("information_schema.schemata", "WHERE schema_name = 'icm88_migration_check'"), 0);

  console.log("Smoke do cadastro com CPF aprovado: sem cadastro nada é emitido nem gravado, cadastro só com conta Google, código no lugar do número, um CPF por conta e uma conta por CPF também em disputa simultânea, limite de tentativas por dia, resposta antiga preservada, cadastro acompanha a conta, rodada seguinte só com cadastro e segundo boot. Cidade e aceite novo (ICM 88): cadastro novo com cidade, cidade de outro estado recusada, cadastro do aplicativo de antes aceito sem cidade, atualização com os dois aceites no histórico e uma vez só por versão, atualização sem cadastro recusada, cadastro gravado depois da migração por um servidor de antes e atualizado antes do boot seguinte com os dois aceites no histórico, cadastro de antes da migração com o aceite preenchido e a migração repetida sem duplicar o histórico nem gastar a sequência.");
} finally {
  await audit.end();
  await legacy.close();
  await store.close();
}

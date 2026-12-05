import assert from "node:assert/strict";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import pg from "pg";
import CATALOG from "../../shared/elections-2026.json" with { type: "json" };
import { PHOTO_SURVEYS, personalRanking, sumRankings } from "../../shared/photo-survey.js";
import { PROFILE_CONSENT_VERSION } from "../../shared/profile.js";
import { CONSENT_VERSION, CONSENT_VERSION_PREVIOUS, isValidCpf } from "../../shared/registration.js";
import { SOCIAL_PHOTO_MAX_BYTES, createdPhotoSurvey } from "../../shared/social.js";
import { createApprovedTestRegistry } from "../test-support/editorial-fixtures.js";
import { requireDisposableDatabase } from "../test-support/disposable-db.js";
import { cpfPseudonym } from "../src/registration-store.js";
import { CREATED_SURVEYS_PER_DAY, PENDING_PHOTO_LIMIT, SOCIAL_MIGRATION_ID, SUGGESTION_TAPS_DAILY_MAX, SUGGESTION_TAPS_MIGRATION_ID } from "../src/social-store.js";
import { createTopicStore } from "../src/topic-store.js";

// Parte social (ICM 80, #358, decisão 0010) contra um PostgreSQL de verdade.
// Roda só no banco descartável do workflow de integração. O store é criado
// como o servidor cria.
const connection = requireDisposableDatabase();

const [POLITICS, POLITICS_TWO] = PHOTO_SURVEYS;
const SECRET = "segredo-do-smoke-social-com-mais-de-32-caracteres";
// O código do IBGE de um município de SP: o cadastro pede a cidade (ICM 88, #377).
const SP_CITY = 3550308;
// Um dia que nenhum outro smoke usa.
const START = new Date("2036-05-10T12:00:00.000Z");
let now = START;
const advance = (minutes) => { now = new Date(now.getTime() + minutes * 60 * 1000); };
const options = {
  candidateRegistry: createApprovedTestRegistry(CATALOG.map((person) => person.id)),
  clock: () => now,
  photoSurveys: PHOTO_SURVEYS,
};
const store = createTopicStore(connection, options);
const audit = new pg.Pool({ connectionString: connection });
await store.init();

const rejectsWith = (promise, status, code, current) => assert.rejects(promise, (error) => {
  assert.equal(error.code, code, error.message);
  assert.equal(error.status, status, error.message);
  if (current !== undefined) assert.deepEqual(error.current, current, error.message);
  return true;
});
const count = async (table, where = "", values = []) => Number((await audit.query(`SELECT count(*) AS total FROM ${table} ${where}`, values)).rows[0].total);
const handleOf = (prefix) => `${prefix}_${randomBytes(4).toString("hex")}`;
const picksOf = (draw, offset = 0) => draw.groups.map((group, index) => group[(index + offset) % group.length]);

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
const newAnonymous = () => store.createPlayer({ networkHash: randomBytes(32).toString("hex") });
// `oldApp`: o cadastro como o aplicativo de antes da cidade manda, com o texto
// de aceite anterior e sem cidade.
async function newAccount({ registered = true, handle, isPrivate = false, oldApp = false } = {}) {
  const subject = `social-smoke-${randomUUID()}`;
  const login = await store.signInWithGoogle({ identity: { subject, displayName: "Teste", avatarUrl: "https://lh3.googleusercontent.com/a/teste" }, currentToken: "", topicId: "eleicoes-2026" });
  const token = login.sessionToken;
  if (registered) {
    await store.registerCpf({
      recoveryKey: token, cpfHash: cpfPseudonym(newCpf(), SECRET), ageRange: "25-34", gender: "mulher", state: "SP",
      ...(oldApp ? { consentVersion: CONSENT_VERSION_PREVIOUS } : { cityCode: SP_CITY, consentVersion: CONSENT_VERSION }),
    });
  }
  if (handle) {
    await store.updateProfile({ recoveryKey: token, enabled: true, handle, consentVersion: PROFILE_CONSENT_VERSION });
    if (isPrivate) await store.setPrivacy({ recoveryKey: token, private: true });
  }
  return { subject, token, handle };
}

// Imagens pequenas com a assinatura certa: o banco guarda os bytes como vêm.
const JPEG = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(64)]);
const PNG = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
const WEBP = () => Buffer.concat([Buffer.from("RIFF"), randomBytes(4), Buffer.from("WEBP"), randomBytes(32)]);
const upload = (account, bytes = JPEG(), type = "image/jpeg") => store.uploadPhoto({ recoveryKey: account.token, type, bytes });
async function createSurvey(account, photoCount = 8, title = "Qual você prefere?") {
  const ids = [];
  for (let index = 0; index < photoCount; index += 1) ids.push((await upload(account, [JPEG, PNG, WEBP][index % 3](), ["image/jpeg", "image/png", "image/webp"][index % 3])).photoId);
  return store.createSurvey({ recoveryKey: account.token, title, photoIds: ids });
}
// Responde `rounds` lotes de duelos da criada (uma foto por duelo, um superlike
// por lote) e devolve o que foi gravado.
async function answer(account, surveyId, rounds = 1, offset = 0) {
  const answers = [];
  for (let index = 0; index < rounds; index += 1) {
    const drawn = await store.createdSurveyDraw(account.token, surveyId, { next: true });
    const pickIds = picksOf(drawn.draw, offset + index);
    const superIds = [pickIds[(offset + index) % pickIds.length]];
    const done = await store.createdSurveyRespond({ recoveryKey: account.token, surveyId, answerId: randomUUID(), pickIds, superIds, round: drawn.round });
    assert.equal(done.status, "created");
    assert.deepEqual([done.response.championId, done.response.superIds], ["", superIds]);
    // Com as cartas mostradas: é delas que sai a dedução do duelo (ICM 85, #371).
    answers.push({ shownIds: drawn.draw.groups.flat(), pickIds, superIds, round: done.round });
  }
  return answers;
}

try {
  assert.equal(await count("schema_migrations", "WHERE id = $1", [SOCIAL_MIGRATION_ID]), 1);
  assert.equal(await count("schema_migrations", "WHERE id = $1", [SUGGESTION_TAPS_MIGRATION_ID]), 1);

  const ana = await newAccount({ handle: handleOf("ana") });
  const bruno = await newAccount({ handle: handleOf("bruno") });
  const dora = await newAccount({ handle: handleOf("dora"), isPrivate: true });
  const semPerfil = await newAccount();
  const semCadastro = await newAccount({ registered: false });
  const visitor = await newAnonymous();

  // --- Fotos: cadastro, tipo pelos bytes, tamanho ---
  await rejectsWith(upload(semCadastro), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(store.uploadPhoto({ recoveryKey: visitor.recoveryKey, type: "image/jpeg", bytes: JPEG() }), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(upload(ana, Buffer.from("GIF89a-de-mentira"), "image/jpeg"), 415, "SOCIAL_PHOTO_TYPE_INVALID");
  await rejectsWith(upload(ana, PNG(), "image/jpeg"), 415, "SOCIAL_PHOTO_TYPE_INVALID");
  await rejectsWith(upload(ana, Buffer.from("<svg/>"), "image/svg+xml"), 415, "SOCIAL_PHOTO_TYPE_INVALID");
  await rejectsWith(upload(ana, Buffer.alloc(0)), 400, "SOCIAL_PHOTO_EMPTY");
  await rejectsWith(upload(ana, Buffer.concat([JPEG(), Buffer.alloc(SOCIAL_PHOTO_MAX_BYTES)])), 413, "SOCIAL_PHOTO_TOO_LARGE");
  assert.equal(await count("social_photos", "WHERE subject = ANY($1)", [[ana.subject, semCadastro.subject]]), 0, "nenhuma recusa grava");
  const big = await upload(ana, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(SOCIAL_PHOTO_MAX_BYTES - 3)]));
  assert.equal(big.bytes, SOCIAL_PHOTO_MAX_BYTES, "2 MB exatos passam");
  const stored = (await audit.query("SELECT mime, octet_length(bytes) AS size, survey_id FROM social_photos WHERE id = $1", [big.photoId])).rows[0];
  assert.deepEqual([stored.mime, Number(stored.size), stored.survey_id], ["image/jpeg", SOCIAL_PHOTO_MAX_BYTES, null]);
  // O banco segura tipo e tamanho mesmo sem passar pelo store.
  for (const [mime, size] of [["image/gif", 10], ["image/jpeg", SOCIAL_PHOTO_MAX_BYTES + 1]]) {
    await assert.rejects(audit.query("INSERT INTO social_photos (id, provider, subject, mime, bytes, uploaded_at) VALUES ($1, 'google', $2, $3, $4, now())",
      [randomUUID(), ana.subject, mime, Buffer.alloc(size)]), (error) => error.code === "23514", mime);
  }
  // A foto sem pesquisa é só de quem enviou.
  assert.equal((await store.socialPhoto(ana.token, big.photoId)).bytes.length, SOCIAL_PHOTO_MAX_BYTES);
  await rejectsWith(store.socialPhoto(bruno.token, big.photoId), 404, "SOCIAL_PHOTO_NOT_FOUND");
  await rejectsWith(store.socialPhoto(ana.token, "nao-e-uuid"), 404, "SOCIAL_PHOTO_NOT_FOUND");

  // --- Criar: título, 4 a 20 fotos da própria conta, sem reaproveitar ---
  const anaPhotos = [];
  for (let index = 0; index < 6; index += 1) anaPhotos.push((await upload(ana)).photoId);
  const brunoPhoto = (await upload(bruno)).photoId;
  await rejectsWith(store.createSurvey({ recoveryKey: ana.token, title: " ", photoIds: anaPhotos }), 400, "SOCIAL_SURVEY_INVALID", { reason: "title" });
  await rejectsWith(store.createSurvey({ recoveryKey: ana.token, title: "Ok", photoIds: anaPhotos.slice(0, 3) }), 400, "SOCIAL_SURVEY_INVALID", { reason: "photo-count" });
  await rejectsWith(store.createSurvey({ recoveryKey: ana.token, title: "Ok", photoIds: [...anaPhotos.slice(0, 3), brunoPhoto] }), 400, "SOCIAL_SURVEY_INVALID", { reason: "photos" });
  await rejectsWith(store.createSurvey({ recoveryKey: ana.token, title: "Ok", photoIds: [...anaPhotos.slice(0, 3), randomUUID()] }), 400, "SOCIAL_SURVEY_INVALID", { reason: "photos" });
  await rejectsWith(store.createSurvey({ recoveryKey: semCadastro.token, title: "Ok", photoIds: anaPhotos }), 403, "CPF_REGISTRATION_REQUIRED");
  assert.equal(await count("created_surveys", "WHERE subject = $1", [ana.subject]), 0);
  const first = await store.createSurvey({ recoveryKey: ana.token, title: "  Qual   camiseta? ", photoIds: anaPhotos });
  assert.deepEqual(
    [first.title, first.photoIds, first.photoCount, first.coverPhotoId, first.drawSize, first.groupSize, first.status, first.mine, first.owner],
    ["Qual camiseta?", anaPhotos, 6, anaPhotos[0], 6, 2, "active", true, { handle: ana.handle, avatarUrl: "https://lh3.googleusercontent.com/a/teste" }],
  );
  assert.deepEqual((await audit.query("SELECT id, position FROM social_photos WHERE survey_id = $1 ORDER BY position", [first.id])).rows.map((row) => row.id), anaPhotos);
  await rejectsWith(store.createSurvey({ recoveryKey: ana.token, title: "De novo", photoIds: anaPhotos.slice(0, 4) }), 400, "SOCIAL_SURVEY_INVALID", { reason: "photos" });
  // O banco segura 4 a 20 fotos e os estados.
  await assert.rejects(audit.query("INSERT INTO created_surveys (id, provider, subject, title, photo_ids, status, created_at, status_changed_at) VALUES ($1, 'google', $2, 'x', $3, 'active', now(), now())",
    [randomUUID(), ana.subject, anaPhotos.slice(0, 3)]), (error) => error.code === "23514");
  await assert.rejects(audit.query("UPDATE created_surveys SET status = 'arquivada' WHERE id = $1", [first.id]), (error) => error.code === "23514");

  // --- Seguir: perfil público na hora, privado com pedido ---
  await rejectsWith(store.follow({ recoveryKey: semPerfil.token, handle: ana.handle }), 403, "SOCIAL_PROFILE_REQUIRED");
  await rejectsWith(store.follow({ recoveryKey: semCadastro.token, handle: ana.handle }), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(store.follow({ recoveryKey: visitor.recoveryKey, handle: ana.handle }), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(store.follow({ recoveryKey: ana.token, handle: ana.handle }), 400, "SOCIAL_FOLLOW_SELF");
  await rejectsWith(store.follow({ recoveryKey: ana.token, handle: handleOf("ninguem") }), 404, "PROFILE_NOT_FOUND");
  advance(1);
  assert.deepEqual(await store.follow({ recoveryKey: bruno.token, handle: ana.handle.toUpperCase() }), { handle: ana.handle, status: "following" });
  assert.deepEqual(await store.follow({ recoveryKey: bruno.token, handle: ana.handle }), { handle: ana.handle, status: "following" }, "repetir não muda nada");
  assert.equal(await count("social_events", "WHERE recipient_subject = $1 AND kind = 'follow'", [ana.subject]), 1);
  assert.deepEqual(await store.follow({ recoveryKey: bruno.token, handle: dora.handle }), { handle: dora.handle, status: "requested" });
  assert.deepEqual(await store.follow({ recoveryKey: ana.token, handle: dora.handle }), { handle: dora.handle, status: "requested" });
  const requests = await store.followRequests(dora.token);
  assert.deepEqual(requests.requests.map((entry) => entry.handle).sort(), [ana.handle, bruno.handle].sort());
  assert.deepEqual(Object.keys(requests.requests[0]), ["handle", "avatarUrl", "requestedAt"]);
  await rejectsWith(store.followRequests(visitor.recoveryKey), 403, "GOOGLE_ACCOUNT_REQUIRED");

  // Perfil privado: sem aceite, só o cabeçalho.
  const doraSurvey = await createSurvey(dora, 4, "Qual praia?");
  const closed = await store.socialProfile(bruno.token, dora.handle);
  assert.deepEqual([closed.private, closed.relation, closed.visible, closed.created, closed.answered, closed.counts.surveys], [true, "requested", false, [], [], null]);
  // O perfil público da ICM 76, sem sessão, também não mostra perfil privado.
  await rejectsWith(store.publicProfile(dora.handle), 404, "PROFILE_NOT_FOUND");
  await rejectsWith(store.createdSurvey(bruno.token, doraSurvey.id), 403, "SOCIAL_PROFILE_PRIVATE");
  await rejectsWith(store.createdSurveyDraw(bruno.token, doraSurvey.id), 403, "SOCIAL_PROFILE_PRIVATE");
  await rejectsWith(store.socialPhoto(bruno.token, doraSurvey.photoIds[0]), 404, "SOCIAL_PHOTO_NOT_FOUND");
  advance(1);
  assert.deepEqual(await store.answerFollowRequest({ recoveryKey: dora.token, handle: bruno.handle, accept: true }), { handle: bruno.handle, status: "accepted" });
  assert.deepEqual(await store.answerFollowRequest({ recoveryKey: dora.token, handle: ana.handle, accept: false }), { handle: ana.handle, status: "declined" });
  await rejectsWith(store.answerFollowRequest({ recoveryKey: dora.token, handle: ana.handle, accept: true }), 404, "SOCIAL_REQUEST_NOT_FOUND");
  assert.equal(await count("social_events", "WHERE kind = 'follow_request' AND recipient_subject = $1", [dora.subject]), 0, "pedidos resolvidos saem da atividade");
  const open = await store.socialProfile(bruno.token, dora.handle);
  assert.deepEqual([open.relation, open.visible, open.created.map((entry) => entry.id)], ["following", true, [doraSurvey.id]]);
  assert.equal((await store.socialPhoto(bruno.token, doraSurvey.photoIds[0])).type, "image/jpeg");
  // Ana pede de novo; Dora vira pública e o pedido é aceito na hora.
  assert.equal((await store.follow({ recoveryKey: ana.token, handle: dora.handle })).status, "requested");
  assert.deepEqual(await store.setPrivacy({ recoveryKey: dora.token, private: false }), { private: false, accepted: 1 });
  assert.equal((await store.socialProfile(ana.token, dora.handle)).relation, "following");
  await rejectsWith(store.setPrivacy({ recoveryKey: semPerfil.token, private: true }), 403, "SOCIAL_PROFILE_REQUIRED");
  await rejectsWith(store.setPrivacy({ recoveryKey: dora.token, private: "sim" }), 400, "SOCIAL_PRIVACY_INVALID");
  // Deixar de seguir e cancelar não exigem nada além da conta.
  assert.deepEqual(await store.unfollow({ recoveryKey: ana.token, handle: dora.handle }), { handle: dora.handle, status: "none" });
  assert.equal((await store.socialProfile(ana.token, dora.handle)).relation, "none");
  // O banco segura: sem seguir a si mesmo, aceito com data.
  await assert.rejects(audit.query("INSERT INTO social_follows VALUES ('google', $1, 'google', $1, 'accepted', now(), now())", [ana.subject]), (error) => error.code === "23514");
  await assert.rejects(audit.query("INSERT INTO social_follows VALUES ('google', $1, 'google', $2, 'accepted', now(), NULL)", [ana.subject, dora.subject]), (error) => error.code === "23514");

  // --- Responder a criada: a regra das pesquisas do site, para quem vê ---
  await rejectsWith(store.createdSurveyDraw(semCadastro.token, first.id), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(store.createdSurveyDraw(visitor.recoveryKey, first.id), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(store.createdSurveyDraw(bruno.token, randomUUID()), 404, "SOCIAL_SURVEY_NOT_FOUND");
  const drawn = await store.createdSurveyDraw(bruno.token, first.id);
  assert.deepEqual([drawn.round, drawn.draw.groups.length, drawn.draw.groups[0].length, drawn.survey.question, drawn.survey.drawSize], [1, 3, 2, "Qual camiseta?", 6]);
  // O sorteio da criada também diz se o cadastro está em dia (ICM 88, #377):
  // quem se cadastrou pelo aplicativo de antes responde, e o sorteio leva o
  // estado para a tela de atualização. Depois de atualizar, em dia.
  assert.deepEqual(Object.keys(drawn), ["survey", "draw", "response", "round", "progress", "lastAnswered", "registration"]);
  assert.deepEqual(drawn.registration, { current: true });
  const antiga = await newAccount({ oldApp: true });
  const antigaDraw = await store.createdSurveyDraw(antiga.token, first.id);
  assert.deepEqual(antigaDraw.registration, { current: false, state: "SP" });
  assert.deepEqual(await store.updateRegistration({ recoveryKey: antiga.token, state: "SP", cityCode: SP_CITY, consentVersion: CONSENT_VERSION }), { updated: true });
  const antigaAgain = await store.createdSurveyDraw(antiga.token, first.id);
  assert.deepEqual(antigaAgain.registration, { current: true });
  assert.deepEqual(antigaAgain.draw, antigaDraw.draw, "o lote aberto continua o mesmo depois da atualização");
  assert.ok(drawn.draw.groups.flat().every((id) => anaPhotos.includes(id)));
  await rejectsWith(store.createdSurveyRespond({ recoveryKey: bruno.token, surveyId: first.id, answerId: randomUUID(), pickIds: [anaPhotos.find((id) => !drawn.draw.groups[0].includes(id)), "", ""], round: 1 }),
    400, "PHOTO_SURVEY_RESPONSE_INVALID", { reason: "pick-outside-group" });
  // O primeiro duelo leva superlike, o segundo é pulado.
  const picks = [drawn.draw.groups[0][1], "", drawn.draw.groups[2][0]];
  const firstAnswer = { pickIds: picks, superIds: [picks[0]] };
  const firstRound = { shownIds: drawn.draw.groups.flat(), ...firstAnswer };
  const answerId = randomUUID();
  // Com o tempo de cada duelo (ICM 86, #373): guardado como nas pesquisas do
  // site, arredondado e cortado em 10 minutos, e fora de toda resposta.
  const answered = await store.createdSurveyRespond({ recoveryKey: bruno.token, surveyId: first.id, answerId, ...firstAnswer, duelMs: [1200.4, 300, 700000], round: 1 });
  assert.deepEqual([answered.status, answered.round, answered.response.pickIds, answered.response.championId, answered.response.superIds], ["created", 1, picks, "", [picks[0]]]);
  assert.deepEqual((await audit.query("SELECT duel_ms FROM photo_survey_responses WHERE survey_id = $1", [first.id])).rows, [{ duel_ms: [1200, 300, 600000] }]);
  assert.doesNotMatch(JSON.stringify(answered), /duel_?ms/i);
  // O lote por responder leva os motivos, um por duelo: no primeiro, nenhum.
  assert.deepEqual(drawn.draw.reasons, ["", "", ""]);
  assert.equal((await store.createdSurveyRespond({ recoveryKey: bruno.token, surveyId: first.id, answerId, ...firstAnswer, round: 1 })).status, "alreadyProcessed");
  const brunoAnswers = [firstRound, ...(await answer(bruno, first.id, 2, 1))];
  assert.equal(await count("social_events", "WHERE kind = 'answer' AND survey_id = $1", [first.id]), 1, "só a primeira resposta avisa quem criou");
  // O resultado da própria pessoa (ICM 81, #360): as escolhas dela, nada de outras pessoas.
  const brunoResult = await store.createdSurveyResult(bruno.token, first.id);
  assert.doesNotMatch(JSON.stringify(brunoResult), /duel_?ms/i);
  assert.equal(brunoResult.surveyId, first.id);
  assert.equal(brunoResult.answeredRounds, 3);
  assert.ok(brunoResult.ranking.every((row) => anaPhotos.includes(row.cardId)));
  await rejectsWith(store.createdSurveyResult(semCadastro.token, first.id), 403, "CPF_REGISTRATION_REQUIRED");
  assert.equal(await count("photo_survey_responses", "WHERE survey_id = $1", [first.id]), 1);
  assert.equal(await count("photo_survey_round_responses", "WHERE survey_id = $1", [first.id]), 2);

  // --- Quem criou responde a própria pesquisa (ICM 84, #369) ---
  // As mesmas regras de todo mundo; a resposta dela não avisa ninguém.
  advance(1);
  const definition = createdPhotoSurvey({ id: first.id, title: first.title, photoIds: first.photoIds });
  const anaAnswers = await answer(ana, first.id, 2, 3);
  const anaResult = await store.createdSurveyResult(ana.token, first.id);
  assert.deepEqual([anaResult.surveyId, anaResult.answeredRounds], [first.id, 2]);
  assert.deepEqual(anaResult.ranking, personalRanking(definition, anaAnswers), "o resultado dela são as escolhas dela");
  assert.equal(await count("photo_survey_responses", "WHERE survey_id = $1", [first.id]), 2);
  assert.equal(await count("photo_survey_round_responses", "WHERE survey_id = $1", [first.id]), 3);
  assert.equal(await count("social_events", "WHERE kind = 'answer' AND survey_id = $1", [first.id]), 1, "responder a própria não gera aviso");

  // --- Insights: só quem criou, contagens, ranking somado em blocos de 5 ---
  await rejectsWith(store.surveyInsights(bruno.token, first.id), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.surveyInsights(visitor.recoveryKey, first.id), 403, "GOOGLE_ACCOUNT_REQUIRED");
  // As respostas de quem criou não entram: segue 1 pessoa (Bruno) e as 3 rodadas dele.
  assert.deepEqual(await store.surveyInsights(ana.token, first.id), { surveyId: first.id, status: "active", people: 1, rounds: 3, rankedPeople: 0, ranking: [] });
  const crowd = [];
  for (let index = 0; index < 5; index += 1) crowd.push(await newAccount({ handle: handleOf(`p${index}`) }));
  const crowdAnswers = [];
  for (const [index, person] of crowd.entries()) {
    advance(1);
    crowdAnswers.push(await answer(person, first.id, index === 0 ? 2 : 1, index));
  }
  // As 5 primeiras pessoas: Bruno e as 4 primeiras da turma, com todas as rodadas delas.
  // Ana respondeu antes da turma e, por ter criado, não ocupa lugar no bloco.
  // O ranking é a soma do resultado de cada pessoa: a dedução é de cada uma, não das rodadas juntas.
  const counted = [brunoAnswers, ...crowdAnswers.slice(0, 4)];
  const insights = await store.surveyInsights(ana.token, first.id);
  assert.deepEqual([insights.people, insights.rounds, insights.rankedPeople], [6, 3 + 2 + 4, 5]);
  assert.deepEqual(insights.ranking, sumRankings(definition, counted.map((rounds) => personalRanking(definition, rounds))));
  assert.deepEqual(Object.keys(insights), ["surveyId", "status", "people", "rounds", "rankedPeople", "ranking"]);
  assert.doesNotMatch(JSON.stringify(insights), /duel_?ms/i, "os insights não leem o tempo de decisão (ICM 86)");
  assert.ok(!JSON.stringify(insights).includes(bruno.handle), "nenhum nome nos insights");
  // O bloco congelou: uma rodada nova de quem está no ranking muda as rodadas, não o ranking.
  advance(1);
  await answer(crowd[1], first.id, 1, 5);
  const frozen = await store.surveyInsights(ana.token, first.id);
  assert.deepEqual([frozen.rounds, frozen.ranking], [insights.rounds + 1, insights.ranking]);

  // --- Fixar: até 3, pesquisa do site só marcada ---
  await rejectsWith(store.pinSurvey({ recoveryKey: ana.token, surveyId: POLITICS.id }), 400, "SOCIAL_PIN_INVALID", { reason: "not-marked" });
  await rejectsWith(store.pinSurvey({ recoveryKey: ana.token, surveyId: "nao-existe" }), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.pinSurvey({ recoveryKey: ana.token, surveyId: doraSurvey.id }), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.pinSurvey({ recoveryKey: semPerfil.token, surveyId: POLITICS.id }), 403, "SOCIAL_PROFILE_REQUIRED");
  await store.updateProfile({ recoveryKey: ana.token, enabled: true, consentVersion: PROFILE_CONSENT_VERSION, surveys: [POLITICS.id, POLITICS_TWO.id] });
  advance(1);
  const second = await createSurvey(ana, 4, "Qual sapato?");
  advance(1);
  const third = await createSurvey(ana, 5, "Qual boné?");
  advance(1);
  assert.deepEqual(await store.pinSurvey({ recoveryKey: ana.token, surveyId: POLITICS.id }), { pinned: [POLITICS.id] });
  advance(1);
  await store.pinSurvey({ recoveryKey: ana.token, surveyId: first.id });
  advance(1);
  assert.deepEqual(await store.pinSurvey({ recoveryKey: ana.token, surveyId: second.id }), { pinned: [POLITICS.id, first.id, second.id] });
  assert.deepEqual(await store.pinSurvey({ recoveryKey: ana.token, surveyId: second.id }), { pinned: [POLITICS.id, first.id, second.id] }, "repetir não muda nada");
  await rejectsWith(store.pinSurvey({ recoveryKey: ana.token, surveyId: third.id }), 409, "SOCIAL_PIN_LIMIT");
  await assert.rejects(audit.query("UPDATE profile_surveys SET pinned = true, pinned_at = now() WHERE subject = $1 AND survey_id = $2", [ana.subject, POLITICS_TWO.id]), (error) => error.code === "23514", "o banco segura o limite");
  // Trocar marcações do site não mexe no alfinete das que continuam nem nas criadas.
  const kept = await store.updateProfile({ recoveryKey: ana.token, enabled: true, consentVersion: PROFILE_CONSENT_VERSION, surveys: [POLITICS.id] });
  assert.deepEqual(kept.surveys, [POLITICS.id], "a vista do perfil segue só com as pesquisas do site");
  assert.deepEqual((await store.unpinSurvey({ recoveryKey: ana.token, surveyId: "nada" })).pinned, [POLITICS.id, first.id, second.id]);
  await store.updateProfile({ recoveryKey: ana.token, enabled: true, consentVersion: PROFILE_CONSENT_VERSION, surveys: [] });
  assert.deepEqual((await store.unpinSurvey({ recoveryKey: ana.token, surveyId: second.id })).pinned, [first.id], "desmarcar tira o alfinete; desafixar a criada");
  assert.deepEqual((await store.pinSurvey({ recoveryKey: ana.token, surveyId: third.id })).pinned, [first.id, third.id]);
  // O perfil público de antes (ICM 76) não muda com as linhas novas.
  assert.deepEqual(await store.publicProfile(ana.handle), { handle: ana.handle, surveys: [] });

  // --- Perfil como o do Instagram ---
  const anaSeen = await store.socialProfile(bruno.token, ana.handle);
  assert.deepEqual(
    [anaSeen.relation, anaSeen.followsYou, anaSeen.counts, anaSeen.pinned, anaSeen.created.map((entry) => entry.id)],
    ["following", false, { surveys: 3, followers: 1, following: 0 }, [first.id, third.id], [third.id, second.id, first.id]],
  );
  assert.deepEqual(Object.keys(anaSeen), ["handle", "avatarUrl", "enabled", "private", "relation", "followsYou", "counts", "visible", "pinned", "answered", "created"]);
  assert.equal((await store.socialProfile(ana.token, bruno.handle)).followsYou, true);
  const mine = await store.mySocialProfile(ana.token);
  assert.deepEqual([mine.relation, mine.handle, mine.created.length], ["self", ana.handle, 3]);
  assert.doesNotMatch(JSON.stringify([anaSeen, mine]), /duel_?ms/i, "o perfil não lê o tempo de decisão (ICM 86)");
  assert.equal((await store.mySocialProfile(semPerfil.token)).handle, null);
  await rejectsWith(store.mySocialProfile(visitor.recoveryKey), 403, "GOOGLE_ACCOUNT_REQUIRED");
  assert.equal((await store.socialProfile(visitor.recoveryKey, ana.handle)).visible, true, "perfil público, qualquer sessão vê");

  // --- Busca e sugestões ---
  assert.deepEqual((await store.searchProfiles(bruno.token, `@${ana.handle.slice(0, 6).toUpperCase()}`)).profiles.map((entry) => entry.handle), [ana.handle]);
  assert.deepEqual((await store.searchProfiles(bruno.token, "ana_")).profiles.every((entry) => entry.handle.startsWith("ana_")), true, "o sublinhado não vira curinga");
  await rejectsWith(store.searchProfiles(bruno.token, "a%"), 400, "SOCIAL_SEARCH_INVALID");
  const suggestions = (await store.followSuggestions(bruno.token)).profiles;
  assert.ok(!suggestions.some((entry) => [bruno.handle, ana.handle, dora.handle].includes(entry.handle)), "nem a própria conta nem quem já segue");
  assert.ok(suggestions.length > 0);

  // --- Feed na ordem da escolha 7 ---
  const leitor = await newAccount({ handle: handleOf("leitor") });
  const autores = [];
  for (let index = 0; index < 9; index += 1) {
    const autor = await newAccount({ handle: handleOf(`autor${index}`) });
    await store.follow({ recoveryKey: leitor.token, handle: autor.handle });
    advance(30);
    autores.push({ autor, survey: await createSurvey(autor, 4, `Pesquisa ${index}`) });
  }
  // A mais antiga das seguidas ganha respostas recentes e sobe.
  for (const person of crowd.slice(0, 3)) await answer(person, autores[0].survey.id);
  // Quem criou responder a própria não a faz subir (ICM 84, #369): segue em último.
  await answer(autores[1].autor, autores[1].survey.id, 2);
  // E não apaga as respostas dos outros: a primeira segue com as 3 da turma.
  await answer(autores[0].autor, autores[0].survey.id, 2);
  // Uma das seguidas já foi respondida pelo leitor: sai do feed.
  await answer(leitor, autores[8].survey.id);
  const feed = await store.feed(leitor.token, { limit: 50 });
  assert.doesNotMatch(JSON.stringify(feed), /duel_?ms/i, "o feed não lê o tempo de decisão (ICM 86)");
  const followingIds = feed.items.filter((item) => item.kind === "following").map((item) => item.survey.id);
  assert.equal(followingIds.length, 8);
  assert.ok(!followingIds.includes(autores[8].survey.id), "respondida não aparece");
  // 3 respostas: 2 dobras = 12 h de vantagem; tinha 4 h a mais de idade.
  assert.equal(followingIds[0], autores[0].survey.id);
  assert.deepEqual(followingIds.slice(1), autores.slice(1, 8).map((entry) => entry.survey.id).reverse());
  const kinds = feed.items.map((item) => item.kind);
  assert.deepEqual(kinds.slice(0, 11), ["following", "following", "following", "following", "suggested", "following", "following", "following", "following", "suggested", "sponsored"]);
  assert.equal(kinds[11], "caughtUp");
  assert.equal(feed.items[10].survey.surveyId, PHOTO_SURVEYS[0].id, "patrocinado é pesquisa do PoliMatch");
  assert.deepEqual(Object.keys(feed.items[0].survey), ["id", "title", "owner", "photoCount", "coverPhotoId", "createdAt"], "sem contagem de respostas");
  const suggestedIds = feed.items.filter((item) => item.kind === "suggested").map((item) => item.survey.id);
  assert.ok(!suggestedIds.some((id) => followingIds.includes(id)), "indicação não repete seguida");
  // Paginação: as páginas juntas são o feed inteiro.
  const allPages = async (limit) => {
    const items = [];
    let cursor;
    do {
      const page = await store.feed(leitor.token, { limit, ...(cursor ? { cursor } : {}) });
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  };
  const pages = await allPages(4);
  assert.deepEqual(pages.slice(0, feed.items.length), feed.items);
  assert.deepEqual(pages, await allPages(50));
  await rejectsWith(store.feed(leitor.token, { limit: 0 }), 400, "SOCIAL_FEED_INVALID", { reason: "limit" });
  await rejectsWith(store.feed(leitor.token, { cursor: "-1" }), 400, "SOCIAL_FEED_INVALID", { reason: "cursor" });
  // Sem conta, o feed tem só indicações e patrocinado.
  const anonymousFeed = await store.feed(visitor.recoveryKey);
  assert.equal(anonymousFeed.items[0].kind, "caughtUp");

  // --- Atividade ---
  const activity = await store.activity(ana.token);
  const answeredItem = activity.items.find((item) => item.kind === "answer" && item.actor?.handle === bruno.handle);
  assert.deepEqual(answeredItem.survey, { id: first.id, title: first.title });
  assert.ok(activity.items.some((item) => item.kind === "follow" && item.actor.handle === bruno.handle));
  for (const item of activity.items) assert.deepEqual(Object.keys(item), ["kind", "actor", "survey", "at"]);
  const readerActivity = await store.activity(leitor.token);
  assert.equal(readerActivity.items.filter((item) => item.kind === "new_survey").length, 9);
  const brunoActivity = await store.activity(bruno.token);
  assert.ok(brunoActivity.items.some((item) => item.kind === "follow_accepted" && item.actor.handle === dora.handle));
  await rejectsWith(store.activity(ana.token, { before: "ontem" }), 400, "SOCIAL_ACTIVITY_INVALID");
  // Quem desliga o perfil aparece sem nome.
  await store.updateProfile({ recoveryKey: bruno.token, enabled: false });
  assert.equal((await store.activity(ana.token)).items.find((item) => item.kind === "answer" && item.survey?.id === first.id && item.actor === null) !== undefined, true);
  await store.updateProfile({ recoveryKey: bruno.token, enabled: true, consentVersion: PROFILE_CONSENT_VERSION });

  // --- Denunciar, tirar do ar, apagar ---
  await rejectsWith(store.reportSurvey({ recoveryKey: ana.token, surveyId: first.id }), 400, "SOCIAL_REPORT_INVALID", { reason: "own" });
  await rejectsWith(store.reportSurvey({ recoveryKey: bruno.token, surveyId: first.id, reason: "chato" }), 400, "SOCIAL_REPORT_INVALID", { reason: "reason" });
  assert.deepEqual(await store.reportSurvey({ recoveryKey: bruno.token, surveyId: first.id, reason: "spam" }), { id: first.id, reported: true });
  assert.deepEqual(await store.reportSurvey({ recoveryKey: bruno.token, surveyId: first.id, reason: "nudez" }), { id: first.id, reported: true });
  await store.reportSurvey({ recoveryKey: crowd[0].token, surveyId: first.id });
  assert.equal((await store.reportedSurveys()).find((entry) => entry.id === first.id).reports, 2);
  await store.takeDownSurvey(first.id);
  await rejectsWith(store.takeDownSurvey(first.id), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.createdSurvey(bruno.token, first.id), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.createdSurveyDraw(crowd[4].token, first.id), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.socialPhoto(bruno.token, first.photoIds[0]), 404, "SOCIAL_PHOTO_NOT_FOUND");
  assert.equal((await store.createdSurvey(ana.token, first.id)).status, "removed", "quem criou vê que saiu do ar");
  assert.equal((await store.surveyInsights(ana.token, first.id)).people, 6);
  assert.ok(!(await store.socialProfile(bruno.token, ana.handle)).created.some((entry) => entry.id === first.id));
  assert.deepEqual((await store.socialProfile(ana.token, ana.handle)).pinned, [third.id], "o alfinete da tirada do ar sai");

  const responsesBefore = await count("photo_survey_responses", "WHERE survey_id = $1", [second.id]);
  await answer(bruno, second.id);
  await rejectsWith(store.deleteSurvey({ recoveryKey: bruno.token, surveyId: second.id }), 404, "SOCIAL_SURVEY_NOT_FOUND");
  assert.deepEqual(await store.deleteSurvey({ recoveryKey: ana.token, surveyId: second.id }), { id: second.id, status: "deleted" });
  assert.equal(await count("social_photos", "WHERE survey_id = $1", [second.id]), 0, "as fotos saem do banco");
  assert.equal(await count("photo_survey_responses", "WHERE survey_id = $1", [second.id]), responsesBefore + 1, "as respostas ficam");
  await rejectsWith(store.createdSurvey(ana.token, second.id), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.surveyInsights(ana.token, second.id), 404, "SOCIAL_SURVEY_NOT_FOUND");
  await rejectsWith(store.deleteSurvey({ recoveryKey: ana.token, surveyId: second.id }), 404, "SOCIAL_SURVEY_NOT_FOUND");

  // --- Limites: fotos esperando pesquisa e pesquisas em 24 h ---
  const heavy = await newAccount({ handle: handleOf("limite") });
  for (let index = 0; index < PENDING_PHOTO_LIMIT; index += 1) await upload(heavy);
  await rejectsWith(upload(heavy), 429, "SOCIAL_UPLOAD_LIMIT");
  advance(25 * 60);
  await upload(heavy);
  assert.equal(await count("social_photos", "WHERE subject = $1 AND survey_id IS NULL", [heavy.subject]), 1, "as esperando há mais de 24 h saem");
  await audit.query("DELETE FROM social_photos WHERE subject = $1", [heavy.subject]);
  for (let index = 0; index < CREATED_SURVEYS_PER_DAY; index += 1) await createSurvey(heavy, 4, `Limite ${index}`);
  const extra = [];
  for (let index = 0; index < 4; index += 1) extra.push((await upload(heavy)).photoId);
  await rejectsWith(store.createSurvey({ recoveryKey: heavy.token, title: "Uma a mais", photoIds: extra }), 429, "SOCIAL_CREATE_LIMIT");

  // --- Seguir em disputa: dois pedidos iguais ao mesmo tempo, uma linha só ---
  const alvo = await newAccount({ handle: handleOf("alvo") });
  const fan = await newAccount({ handle: handleOf("fan") });
  const both = await Promise.all([0, 1].map(() => store.follow({ recoveryKey: fan.token, handle: alvo.handle })));
  assert.deepEqual(both.map((entry) => entry.status), ["following", "following"]);
  assert.equal(await count("social_follows", "WHERE follower_subject = $1", [fan.subject]), 1);
  await store.unfollow({ recoveryKey: fan.token, handle: alvo.handle });
  await store.follow({ recoveryKey: fan.token, handle: alvo.handle });
  assert.equal(await count("social_events", "WHERE kind = 'follow' AND actor_subject = $1", [fan.subject]), 1, "seguir de novo não repete o aviso");

  // --- As pesquisas do site seguem pelas rotas delas, em duelos de duas fotos ---
  const sorteio = await store.photoSurveyDraw(bruno.token, POLITICS.id);
  assert.equal(sorteio.survey.id, POLITICS.id);
  assert.deepEqual(sorteio.draw.groups.map((group) => group.length), Array(8).fill(2));

  // --- Toque em sugestão da faixa "A seguir" (ICM 87, #375): só grava ---
  const playerOf = async (subject) => (await audit.query("SELECT player_id FROM player_identities WHERE provider = 'google' AND subject = $1", [subject])).rows[0].player_id;
  const tapsOf = async (playerId) => (await audit.query(`SELECT player_id, from_survey_id, to_survey_id, shown_ids, position, tapped_at
    FROM survey_suggestion_taps WHERE player_id = $1 ORDER BY id`, [playerId])).rows;
  const brunoPlayer = await playerOf(bruno.subject);
  // O que as outras tabelas tinham antes: o toque não muda nenhuma delas.
  const untouched = ["photo_survey_responses", "photo_survey_round_responses", "photo_survey_draws", "created_surveys", "social_events", "social_follows", "profile_surveys"];
  const totalsBefore = [];
  for (const table of untouched) totalsBefore.push(await count(table));
  const feedBefore = await store.feed(bruno.token);
  const shown = [third.id, POLITICS_TWO.id, "famosos-01"];
  const tap = { recoveryKey: bruno.token, fromSurveyId: POLITICS.id, toSurveyId: third.id, shownIds: shown, position: 0 };
  assert.deepEqual(await store.suggestionTap(tap), { ok: true });
  const [savedTap] = await tapsOf(brunoPlayer);
  assert.deepEqual([savedTap.player_id, savedTap.from_survey_id, savedTap.to_survey_id, savedTap.shown_ids, savedTap.position, savedTap.tapped_at.toISOString()],
    [brunoPlayer, POLITICS.id, third.id, shown, 0, now.toISOString()], "quem tocou, de onde saiu, para onde foi, o que havia na faixa, a posição e a hora");
  // De uma criada para uma do site, na última posição.
  advance(1);
  assert.deepEqual(await store.suggestionTap({ ...tap, fromSurveyId: third.id, toSurveyId: "famosos-01", shownIds: [POLITICS.id, "famosos-01"], position: 1 }), { ok: true });
  // A pesquisa criada vale em qualquer estado: de uma apagada para uma tirada do ar.
  assert.deepEqual(await store.suggestionTap({ ...tap, fromSurveyId: second.id, toSurveyId: first.id, shownIds: [first.id] }), { ok: true });
  assert.deepEqual((await tapsOf(brunoPlayer)).map((row) => [row.from_survey_id, row.to_survey_id, row.shown_ids, row.position]), [
    [POLITICS.id, third.id, shown, 0],
    [third.id, "famosos-01", [POLITICS.id, "famosos-01"], 1],
    [second.id, first.id, [first.id], 0],
  ]);
  // Só grava quem entrou com Google e fez o cadastro, como nas outras rotas
  // que pedem cadastro: o visitante e a conta sem cadastro são recusados, e
  // nada é gravado. Sem sessão, também não.
  const tapsOfBruno = await count("survey_suggestion_taps");
  await rejectsWith(store.suggestionTap({ ...tap, recoveryKey: visitor.recoveryKey }), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(store.suggestionTap({ ...tap, recoveryKey: semCadastro.token }), 403, "CPF_REGISTRATION_REQUIRED");
  await assert.rejects(store.suggestionTap({ ...tap, recoveryKey: "pms_sessao-que-nao-existe" }), (error) => error.status === 401);
  await assert.rejects(store.suggestionTap({ ...tap, recoveryKey: "" }), (error) => error.status === 401);
  assert.equal(await count("survey_suggestion_taps"), tapsOfBruno, "sem cadastro ou sem sessão, nada é gravado");
  // Toque inválido: corpo fora do contrato e pesquisa que não existe. Nada é gravado.
  const tapsBefore = await count("survey_suggestion_taps");
  const unknown = randomUUID();
  for (const [change, reason] of [
    [{ fromSurveyId: undefined }, "from"],
    [{ fromSurveyId: "Política 2026" }, "from"],
    [{ fromSurveyId: unknown }, "from"],
    [{ fromSurveyId: "pesquisa-que-nao-existe" }, "from"],
    [{ toSurveyId: POLITICS.id }, "to"],
    [{ toSurveyId: unknown, shownIds: [unknown] }, "to"],
    [{ toSurveyId: "pesquisa-que-nao-existe", shownIds: ["pesquisa-que-nao-existe"] }, "to"],
    [{ shownIds: [] }, "shown"],
    [{ shownIds: [third.id, third.id] }, "shown"],
    [{ shownIds: [third.id, POLITICS.id] }, "shown"],
    [{ shownIds: Array.from({ length: 13 }, (_, index) => (index ? `pesquisa-${index}` : third.id)) }, "shown"],
    [{ shownIds: "famosos-01" }, "shown"],
    [{ position: 1 }, "position"],
    [{ position: -1 }, "position"],
    [{ position: "0" }, "position"],
    [{ position: 0.5 }, "position"],
  ]) {
    await rejectsWith(store.suggestionTap({ ...tap, ...change }), 400, "SOCIAL_SUGGESTION_INVALID", { reason });
  }
  assert.equal(await count("survey_suggestion_taps"), tapsBefore, "nenhuma recusa grava");
  // O banco segura o jogador mesmo sem passar pelo store.
  await assert.rejects(audit.query("INSERT INTO survey_suggestion_taps (player_id, from_survey_id, to_survey_id, shown_ids, position) VALUES ($1, 'a', 'b', '{b}', 0)", [randomUUID()]), (error) => error.code === "23503");
  // O toque é dado de interesse, não é voto: nenhuma outra tabela mudou, e o feed é o mesmo.
  const totalsAfter = [];
  for (const table of untouched) totalsAfter.push(await count(table));
  assert.deepEqual(totalsAfter, totalsBefore);
  assert.deepEqual(await store.feed(bruno.token), feedBefore);
  // Teto: 200 toques guardados por jogador a cada 24 horas. Acima disso a
  // resposta é a mesma e nada é gravado; o teto é de cada jogador.
  const tapper = await newAccount();
  const tapperPlayer = await playerOf(tapper.subject);
  for (let index = 0; index < SUGGESTION_TAPS_DAILY_MAX; index += 1) {
    assert.deepEqual(await store.suggestionTap({ ...tap, recoveryKey: tapper.token }), { ok: true });
  }
  assert.equal(await count("survey_suggestion_taps", "WHERE player_id = $1", [tapperPlayer]), SUGGESTION_TAPS_DAILY_MAX);
  advance(1);
  assert.deepEqual(await store.suggestionTap({ ...tap, recoveryKey: tapper.token }), { ok: true });
  assert.deepEqual(await Promise.all([0, 1, 2].map(() => store.suggestionTap({ ...tap, recoveryKey: tapper.token }))), [{ ok: true }, { ok: true }, { ok: true }]);
  assert.equal(await count("survey_suggestion_taps", "WHERE player_id = $1", [tapperPlayer]), SUGGESTION_TAPS_DAILY_MAX, "acima do teto, nada é gravado");
  assert.deepEqual(await store.suggestionTap(tap), { ok: true });
  assert.equal(await count("survey_suggestion_taps", "WHERE player_id = $1", [brunoPlayer]), 4, "o teto de um jogador não segura o outro");
  // Passadas 24 horas dos toques de antes, volta a gravar.
  advance(24 * 60);
  assert.deepEqual(await store.suggestionTap({ ...tap, recoveryKey: tapper.token }), { ok: true });
  assert.equal(await count("survey_suggestion_taps", "WHERE player_id = $1", [tapperPlayer]), SUGGESTION_TAPS_DAILY_MAX + 1);
  // Dois toques ao mesmo tempo, na beira do teto: só um cabe.
  const edge = await newAccount();
  const edgePlayer = await playerOf(edge.subject);
  await audit.query(`INSERT INTO survey_suggestion_taps (player_id, from_survey_id, to_survey_id, shown_ids, position, tapped_at)
    SELECT $1, $2, $3, $4, 0, $5 FROM generate_series(1, $6)`, [edgePlayer, POLITICS.id, third.id, [third.id], now, SUGGESTION_TAPS_DAILY_MAX - 1]);
  await Promise.all([0, 1, 2].map(() => store.suggestionTap({ ...tap, recoveryKey: edge.token })));
  assert.equal(await count("survey_suggestion_taps", "WHERE player_id = $1", [edgePlayer]), SUGGESTION_TAPS_DAILY_MAX, "em disputa, o teto não é furado");

  // --- Um segundo boot no mesmo banco não falha nem perde nada ---
  const surveysBefore = await count("created_surveys");
  const tapsStored = await count("survey_suggestion_taps");
  const restarted = createTopicStore(connection, options);
  try {
    await restarted.init();
    assert.equal(await count("created_surveys"), surveysBefore);
    assert.equal(await count("survey_suggestion_taps"), tapsStored, "os toques guardados ficam");
    assert.equal((await restarted.socialProfile(bruno.token, ana.handle)).relation, "following");
  } finally {
    await restarted.close();
  }
  assert.equal(await count("schema_migrations", "WHERE id = $1", [SOCIAL_MIGRATION_ID]), 1);
  assert.equal(await count("schema_migrations", "WHERE id = $1", [SUGGESTION_TAPS_MIGRATION_ID]), 1);

  console.log("Smoke social aprovado: fotos com tipo pelos bytes e teto de 2 MB, criar com 4 a 20 fotos da própria conta, seguir público na hora e privado com pedido, aceitar, recusar e virar público, responder a criada com a regra do site, insights só para quem criou com ranking em blocos de 5, fixar até 3, perfil, busca, sugestões, feed na ordem da escolha 7 e paginado, atividade, denunciar, tirar do ar, apagar, limites, disputa, toque em sugestão (gravado, só com cadastro, inválido, teto por jogador) e segundo boot.");
} finally {
  await audit.end();
  await store.close();
}

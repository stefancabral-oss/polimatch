import assert from "node:assert/strict";
import test from "node:test";
import { MILESTONES, SOCIAL_PHOTO_MAX_BYTES } from "../../shared/social.js";
import { createHttpApp } from "./http-app.js";
import { SUGGESTION_TAPS_DAILY_MAX, SUGGESTION_TAPS_MIGRATION_ID, checkPhotoUpload, installSocialSchema, socialStore } from "./social-store.js";

// Rotas da parte social (ICM 80, #358): o store é um espião. O SQL e as
// regras de quem vê o quê são provados em back/scripts/social-smoke.mjs.

const NOW = new Date("2026-12-02T15:00:00.000Z");
const SURVEY = "11111111-2222-4333-8444-555555555555";
const PHOTO = "66666666-7777-4888-8999-aaaaaaaaaaaa";
const googleIdentity = { configured: false, verify: async () => ({ subject: "test" }) };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 7)]);

const ROUTES = [
  ["POST", "/api/social/follows/ana_01", "follow"],
  ["DELETE", "/api/social/follows/ana_01", "unfollow"],
  ["GET", "/api/social/requests", "followRequests"],
  ["POST", "/api/social/requests/ana_01/accept", "answerFollowRequest"],
  ["POST", "/api/social/requests/ana_01/decline", "answerFollowRequest"],
  ["PUT", "/api/social/privacy", "setPrivacy"],
  ["GET", "/api/social/me", "mySocialProfile"],
  ["GET", "/api/social/profiles/ana_01", "socialProfile"],
  ["GET", "/api/social/search?q=ana", "searchProfiles"],
  ["GET", "/api/social/suggestions", "followSuggestions"],
  ["PUT", `/api/social/pins/${SURVEY}`, "pinSurvey"],
  ["DELETE", `/api/social/pins/${SURVEY}`, "unpinSurvey"],
  ["POST", "/api/social/photos", "uploadPhoto"],
  ["GET", `/api/social/photos/${PHOTO}`, "socialPhoto"],
  ["POST", "/api/social/surveys", "createSurvey"],
  ["GET", `/api/social/surveys/${SURVEY}`, "createdSurvey"],
  ["DELETE", `/api/social/surveys/${SURVEY}`, "deleteSurvey"],
  ["POST", `/api/social/surveys/${SURVEY}/report`, "reportSurvey"],
  ["GET", `/api/social/surveys/${SURVEY}/insights`, "surveyInsights"],
  ["POST", `/api/social/surveys/${SURVEY}/draw`, "createdSurveyDraw"],
  ["POST", `/api/social/surveys/${SURVEY}/response`, "createdSurveyRespond"],
  ["GET", `/api/social/surveys/${SURVEY}/result`, "createdSurveyResult"],
  ["GET", "/api/feed", "feed"],
  ["GET", "/api/social/activity", "activity"],
  ["POST", "/api/social/suggestion-taps", "suggestionTap"],
];

function spyStore(overrides = {}) {
  const calls = [];
  const names = new Set(ROUTES.map(([, , name]) => name));
  const store = { health: async () => {}, checkUploader: async (key) => { calls.push(["checkUploader", key]); } };
  for (const name of names) {
    store[name] = async (...args) => {
      calls.push([name, ...args]);
      if (name === "socialPhoto") return { type: "image/jpeg", bytes: JPEG };
      return { ok: name };
    };
  }
  return { calls, store: Object.assign(store, overrides) };
}

async function withApp(store, env, run) {
  const app = createHttpApp({ store, googleIdentity, env, clock: () => NOW });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

const ENABLED = { PHOTO_SURVEYS_ENABLED: "true" };
const KEY = { Authorization: "Bearer pms_sessao" };
const send = (url, { method = "GET", headers = {}, json, body } = {}) => fetch(url, {
  method,
  headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
  ...(json !== undefined ? { body: JSON.stringify(json) } : body !== undefined ? { body } : {}),
});
const read = async (response) => {
  const text = await response.text();
  try {
    const { requestId: _ignored, ...body } = JSON.parse(text);
    return body;
  } catch {
    return text;
  }
};

test("desligadas sem PHOTO_SURVEYS_ENABLED: 404 sem cache e nada chega ao store", async () => {
  const { calls, store } = spyStore();
  await withApp(store, {}, async (base) => {
    for (const [method, path] of ROUTES) {
      const response = await send(`${base}${path}`, { method, headers: KEY });
      assert.deepEqual([response.status, (await read(response)).code, response.headers.get("cache-control")], [404, "PHOTO_SURVEYS_DISABLED", "no-store"], `${method} ${path}`);
    }
  });
  assert.deepEqual(calls, []);
});

test("todas pedem sessão: 401 sem cache e nada chega ao store, nem a foto é lida", async () => {
  const { calls, store } = spyStore();
  await withApp(store, ENABLED, async (base) => {
    for (const [method, path] of ROUTES) {
      const upload = path === "/api/social/photos";
      const response = await send(`${base}${path}`, upload ? { method, headers: { "Content-Type": "image/jpeg" }, body: JPEG } : { method });
      assert.deepEqual([response.status, (await read(response)).code, response.headers.get("cache-control")], [401, "PLAYER_SESSION_REQUIRED", "no-store"], `${method} ${path}`);
    }
  });
  assert.deepEqual(calls, []);
});

test("com sessão: cada rota chama o store com a chave, os parâmetros e só os campos do contrato", async () => {
  const { calls, store } = spyStore();
  await withApp(store, ENABLED, async (base) => {
    const extra = { recoveryKey: "pms_outra", now: "2000-01-01", subject: "outra-conta" };
    const expectations = [
      [["POST", "/api/social/follows/Ana_01", { json: extra }], 200, ["follow", { recoveryKey: "pms_sessao", handle: "Ana_01", now: NOW }]],
      [["DELETE", "/api/social/follows/ana_01"], 200, ["unfollow", { recoveryKey: "pms_sessao", handle: "ana_01" }]],
      [["GET", "/api/social/requests"], 200, ["followRequests", "pms_sessao"]],
      [["POST", "/api/social/requests/ana_01/accept", { json: { accept: false } }], 200, ["answerFollowRequest", { recoveryKey: "pms_sessao", handle: "ana_01", accept: true, now: NOW }]],
      [["POST", "/api/social/requests/ana_01/decline", { json: { accept: true } }], 200, ["answerFollowRequest", { recoveryKey: "pms_sessao", handle: "ana_01", accept: false, now: NOW }]],
      [["PUT", "/api/social/privacy", { json: { private: true, ...extra } }], 200, ["setPrivacy", { recoveryKey: "pms_sessao", private: true, now: NOW }]],
      [["GET", "/api/social/me"], 200, ["mySocialProfile", "pms_sessao"]],
      [["GET", "/api/social/profiles/ana_01"], 200, ["socialProfile", "pms_sessao", "ana_01"]],
      [["GET", "/api/social/search?q=ana&q=bia"], 200, ["searchProfiles", "pms_sessao", undefined]],
      [["GET", "/api/social/search?q=ana"], 200, ["searchProfiles", "pms_sessao", "ana"]],
      [["GET", "/api/social/suggestions"], 200, ["followSuggestions", "pms_sessao"]],
      [["PUT", `/api/social/pins/${SURVEY}`], 200, ["pinSurvey", { recoveryKey: "pms_sessao", surveyId: SURVEY, now: NOW }]],
      [["DELETE", "/api/social/pins/politica-2026-01"], 200, ["unpinSurvey", { recoveryKey: "pms_sessao", surveyId: "politica-2026-01" }]],
      [["POST", "/api/social/surveys", { json: { title: "Qual?", photoIds: [PHOTO], status: "removed", ...extra } }], 201, ["createSurvey", { recoveryKey: "pms_sessao", title: "Qual?", photoIds: [PHOTO], now: NOW }]],
      [["GET", `/api/social/surveys/${SURVEY}`], 200, ["createdSurvey", "pms_sessao", SURVEY]],
      [["DELETE", `/api/social/surveys/${SURVEY}`], 200, ["deleteSurvey", { recoveryKey: "pms_sessao", surveyId: SURVEY, now: NOW }]],
      [["POST", `/api/social/surveys/${SURVEY}/report`, { json: { reason: "spam", ...extra } }], 200, ["reportSurvey", { recoveryKey: "pms_sessao", surveyId: SURVEY, reason: "spam", now: NOW }]],
      [["GET", `/api/social/surveys/${SURVEY}/insights`], 200, ["surveyInsights", "pms_sessao", SURVEY]],
      [["POST", `/api/social/surveys/${SURVEY}/draw`, { json: { next: true, ...extra } }], 200, ["createdSurveyDraw", "pms_sessao", SURVEY, { now: NOW, next: true }]],
      [["POST", `/api/social/surveys/${SURVEY}/draw`, { json: {} }], 200, ["createdSurveyDraw", "pms_sessao", SURVEY, { now: NOW }]],
      [["POST", `/api/social/surveys/${SURVEY}/response`, { json: { answerId: "a", pickIds: ["x"], championId: "x", round: 2, ...extra } }], 200,
        ["createdSurveyRespond", { recoveryKey: "pms_sessao", surveyId: SURVEY, answerId: "a", pickIds: ["x"], championId: "x", round: 2, now: NOW }]],
      // Duelo (ICM 83) e tempo de decisão (ICM 86): `superIds` e `duelMs` seguem como vieram.
      [["POST", `/api/social/surveys/${SURVEY}/response`, { json: { answerId: "a", pickIds: ["x", ""], superIds: ["x"], duelMs: [900, 1500.4], round: 1, ...extra } }], 200,
        ["createdSurveyRespond", { recoveryKey: "pms_sessao", surveyId: SURVEY, answerId: "a", pickIds: ["x", ""], championId: undefined, superIds: ["x"], duelMs: [900, 1500.4], round: 1, now: NOW }]],
      [["POST", `/api/social/surveys/${SURVEY}/response`, { json: { answerId: "a", pickIds: ["x", ""], duelMs: "rápido" } }], 200,
        ["createdSurveyRespond", { recoveryKey: "pms_sessao", surveyId: SURVEY, answerId: "a", pickIds: ["x", ""], championId: undefined, duelMs: "rápido", now: NOW }]],
      [["GET", "/api/feed?cursor=20&limit=10"], 200, ["feed", "pms_sessao", { cursor: "20", limit: "10", now: NOW }]],
      [["GET", "/api/feed"], 200, ["feed", "pms_sessao", { cursor: undefined, limit: undefined, now: NOW }]],
      [["GET", "/api/social/activity?before=2026-12-01T00:00:00.000Z"], 200, ["activity", "pms_sessao", { before: "2026-12-01T00:00:00.000Z" }]],
      // Toque em sugestão (ICM 87): só os quatro campos do contrato, como vieram.
      [["POST", "/api/social/suggestion-taps", { json: { fromSurveyId: "politica-2026-01", toSurveyId: SURVEY, shownIds: [SURVEY, "famosos-01"], position: 0, playerId: "outro", tappedAt: "2000-01-01", ...extra } }], 200,
        ["suggestionTap", { recoveryKey: "pms_sessao", fromSurveyId: "politica-2026-01", toSurveyId: SURVEY, shownIds: [SURVEY, "famosos-01"], position: 0, now: NOW }]],
      [["POST", "/api/social/suggestion-taps"], 200,
        ["suggestionTap", { recoveryKey: "pms_sessao", fromSurveyId: undefined, toSurveyId: undefined, shownIds: undefined, position: undefined, now: NOW }]],
    ];
    for (const [[method, path, init = {}], status, call] of expectations) {
      calls.length = 0;
      const response = await send(`${base}${path}`, { method, headers: KEY, ...init });
      assert.deepEqual([response.status, response.headers.get("cache-control")], [status, "no-store"], `${method} ${path}`);
      assert.deepEqual(calls, [call], `${method} ${path}`);
    }
  });
});

test("sorteio e resposta da criada recusam `next` e `round` fora do contrato antes do store", async () => {
  const { calls, store } = spyStore();
  await withApp(store, ENABLED, async (base) => {
    const draw = await send(`${base}/api/social/surveys/${SURVEY}/draw`, { method: "POST", headers: KEY, json: { next: "sim" } });
    assert.deepEqual([draw.status, await read(draw)], [400, { error: "pedido de sorteio inválido", code: "PHOTO_SURVEY_DRAW_INVALID", current: { reason: "next" } }]);
    const respond = await send(`${base}/api/social/surveys/${SURVEY}/response`, { method: "POST", headers: KEY, json: { round: 0 } });
    assert.deepEqual([respond.status, (await read(respond)).code], [400, "PHOTO_SURVEY_RESPONSE_INVALID"]);
  });
  assert.deepEqual(calls, []);
});

test("envio de foto: corpo cru com o tipo, 201; acima de 2 MB, 413 sem chegar ao store", async () => {
  const { calls, store } = spyStore({
    uploadPhoto: async (args) => {
      calls.push(["uploadPhoto", args]);
      const photo = checkPhotoUpload(args);
      return { photoId: PHOTO, type: photo.type, bytes: photo.bytes.length };
    },
  });
  await withApp(store, ENABLED, async (base) => {
    const created = await send(`${base}/api/social/photos`, { method: "POST", headers: { ...KEY, "Content-Type": "image/jpeg" }, body: JPEG });
    assert.deepEqual([created.status, created.headers.get("cache-control"), await read(created)], [201, "no-store", { photoId: PHOTO, type: "image/jpeg", bytes: JPEG.length }]);
    assert.deepEqual(calls[0], ["checkUploader", "pms_sessao"], "a sessão é conferida antes de ler a foto");
    assert.equal(calls[1][1].recoveryKey, "pms_sessao");
    assert.ok(calls[1][1].bytes.equals(JPEG));

    calls.length = 0;
    const tooBig = await send(`${base}/api/social/photos`, { method: "POST", headers: { ...KEY, "Content-Type": "image/png" }, body: Buffer.alloc(SOCIAL_PHOTO_MAX_BYTES + 1) });
    assert.deepEqual([tooBig.status, (await read(tooBig)).code], [413, "PAYLOAD_TOO_LARGE"]);
    assert.deepEqual(calls, [["checkUploader", "pms_sessao"]], "a foto grande não chega ao envio");

    for (const [type, body] of [["text/plain", "oi"], ["image/svg+xml", "<svg/>"], ["application/json", "{}"], ["image/png", JPEG]]) {
      const refused = await send(`${base}/api/social/photos`, { method: "POST", headers: { ...KEY, "Content-Type": type }, body });
      assert.deepEqual([refused.status, (await read(refused)).code, refused.headers.get("cache-control")], [415, "SOCIAL_PHOTO_TYPE_INVALID", "no-store"], type);
    }
    const gzip = await send(`${base}/api/social/photos`, { method: "POST", headers: { ...KEY, "Content-Type": "image/jpeg", "Content-Encoding": "gzip" }, body: JPEG });
    assert.equal(gzip.status, 415);
  });
});

test("envio de foto: sessão inválida ou sem cadastro é recusada antes de ler o corpo", async () => {
  const { calls, store } = spyStore({ checkUploader: async () => { throw Object.assign(new Error("cadastro com CPF obrigatório para responder"), { status: 403, code: "CPF_REGISTRATION_REQUIRED" }); } });
  await withApp(store, ENABLED, async (base) => {
    const refused = await send(`${base}/api/social/photos`, { method: "POST", headers: { ...KEY, "Content-Type": "image/jpeg" }, body: JPEG });
    assert.deepEqual([refused.status, (await read(refused)).code, refused.headers.get("cache-control")], [403, "CPF_REGISTRATION_REQUIRED", "no-store"]);
  });
  assert.deepEqual(calls, []);
});

test("a foto sai com o tipo gravado, sem adivinhar tipo, sem rodar nada e com cache só do aparelho", async () => {
  const { store } = spyStore();
  await withApp(store, ENABLED, async (base) => {
    const response = await send(`${base}/api/social/photos/${PHOTO}`, { headers: KEY });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("content-security-policy"), "default-src 'none'; sandbox");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(JPEG));
  });
  const refused = spyStore({ socialPhoto: async () => { throw Object.assign(new Error("foto não encontrada"), { status: 404, code: "SOCIAL_PHOTO_NOT_FOUND" }); } });
  await withApp(refused.store, ENABLED, async (base) => {
    const response = await send(`${base}/api/social/photos/${PHOTO}`, { headers: KEY });
    assert.deepEqual([response.status, (await read(response)).code, response.headers.get("cache-control")], [404, "SOCIAL_PHOTO_NOT_FOUND", "no-store"]);
  });
});

test("recusas do store saem com o código e sem cache", async () => {
  const { store } = spyStore({ surveyInsights: async () => { throw Object.assign(new Error("pesquisa não encontrada"), { status: 404, code: "SOCIAL_SURVEY_NOT_FOUND" }); } });
  await withApp(store, ENABLED, async (base) => {
    const response = await send(`${base}/api/social/surveys/${SURVEY}/insights`, { headers: KEY });
    assert.deepEqual([response.status, await read(response), response.headers.get("cache-control")], [404, { error: "pesquisa não encontrada", code: "SOCIAL_SURVEY_NOT_FOUND" }, "no-store"]);
  });
});

test("checkPhotoUpload: tipo declarado, vazio, teto e tipo pelos bytes", () => {
  const refuses = (input, status, code) => assert.throws(() => checkPhotoUpload(input), (error) => error.status === status && error.code === code);
  assert.deepEqual(checkPhotoUpload({ type: "image/jpeg; charset=binary", bytes: JPEG }), { type: "image/jpeg", bytes: JPEG });
  refuses({ type: "image/gif", bytes: JPEG }, 415, "SOCIAL_PHOTO_TYPE_INVALID");
  refuses({ type: undefined, bytes: JPEG }, 415, "SOCIAL_PHOTO_TYPE_INVALID");
  refuses({ type: "image/jpeg", bytes: Buffer.alloc(0) }, 400, "SOCIAL_PHOTO_EMPTY");
  refuses({ type: "image/jpeg", bytes: "texto" }, 400, "SOCIAL_PHOTO_EMPTY");
  refuses({ type: "image/jpeg", bytes: Buffer.concat([JPEG, Buffer.alloc(SOCIAL_PHOTO_MAX_BYTES)]) }, 413, "SOCIAL_PHOTO_TOO_LARGE");
  refuses({ type: "image/webp", bytes: JPEG }, 415, "SOCIAL_PHOTO_TYPE_INVALID");
});

// --- Toque em sugestão (ICM 87, #375, decisão 0016) ---

// Um banco de mentira só para o toque: guarda o que foi gravado e responde
// às consultas que `suggestionTap` faz. O SQL de verdade é provado no smoke.
function tapDb({ created = [SURVEY], playerId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" } = {}) {
  // `google` são os jogadores com conta Google; `registered`, os com cadastro.
  const db = { taps: [], statements: [], playerId, committed: 0, rolledBack: 0, google: new Set([playerId]), registered: new Set([playerId]) };
  const client = {
    async query(sql, values = []) {
      db.statements.push(sql.trim().split(/\s+/).slice(0, 4).join(" "));
      if (sql === "BEGIN") return { rows: [] };
      if (sql === "COMMIT") { db.committed += 1; return { rows: [] }; }
      if (sql === "ROLLBACK") { db.rolledBack += 1; return { rows: [] }; }
      if (sql.includes("FROM player_identities")) return { rows: db.google.has(values[0]) ? [{ provider: "google", subject: `sub-${values[0]}` }] : [] };
      if (sql.includes("FROM created_surveys")) return { rows: values[0].filter((id) => created.includes(id)).map((id) => ({ id })) };
      if (sql.includes("pg_advisory_xact_lock")) return { rows: [] };
      if (sql.includes("count(*)") && sql.includes("FROM survey_suggestion_taps")) {
        return { rows: [{ total: db.taps.filter((tap) => tap.playerId === values[0] && tap.at > values[1]).length }] };
      }
      if (sql.includes("INSERT INTO survey_suggestion_taps")) {
        const [player, from, to, shown, position, at] = values;
        db.taps.push({ playerId: player, from, to, shown, position, at });
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`consulta não esperada: ${sql}`);
    },
    release() {},
  };
  db.pool = { connect: async () => client };
  return db;
}

const tapStore = (db, { findPlayer } = {}) => socialStore({
  pool: db.pool,
  findPlayer: findPlayer || (async (_client, key) => {
    if (key !== "pms_sessao") throw Object.assign(new Error("sessão de jogador obrigatória"), { status: 401, code: "PLAYER_SESSION_REQUIRED" });
    return { id: db.playerId };
  }),
  hasRegistration: async (_client, playerId) => db.registered.has(playerId),
  clock: () => NOW,
});

const TAP = { recoveryKey: "pms_sessao", fromSurveyId: "politica-2026-01", toSurveyId: SURVEY, shownIds: [SURVEY, "famosos-01", "politica-2026-02"], position: 0 };
const refusedTap = (promise, reason) => assert.rejects(promise, (error) => {
  assert.deepEqual([error.status, error.code, error.current], [400, "SOCIAL_SUGGESTION_INVALID", { reason }]);
  return true;
});

test("toque em sugestão: grava quem tocou, de onde saiu, para onde foi, o que havia na faixa e a posição", async () => {
  const db = tapDb();
  const store = tapStore(db);
  assert.deepEqual(await store.suggestionTap(TAP), { ok: true });
  assert.deepEqual(db.taps, [{ playerId: db.playerId, from: "politica-2026-01", to: SURVEY, shown: TAP.shownIds, position: 0, at: NOW }]);
  // De uma criada para uma do site, na última posição, com a hora que a rota passou.
  const later = new Date(NOW.getTime() + 60_000);
  assert.deepEqual(await store.suggestionTap({ ...TAP, fromSurveyId: SURVEY, toSurveyId: "famosos-01", shownIds: ["politica-2026-02", "famosos-01"], position: 1, now: later }), { ok: true });
  assert.deepEqual(db.taps[1], { playerId: db.playerId, from: SURVEY, to: "famosos-01", shown: ["politica-2026-02", "famosos-01"], position: 1, at: later });
  assert.equal(db.committed, 2);
  // Só escreve na tabela do toque: nenhuma outra tabela é alterada.
  assert.deepEqual(db.statements.filter((sql) => /^(INSERT|UPDATE|DELETE)/.test(sql)), ["INSERT INTO survey_suggestion_taps (player_id,", "INSERT INTO survey_suggestion_taps (player_id,"]);
});

test("toque em sugestão: corpo fora do contrato é recusado antes de tocar o banco", async () => {
  const db = tapDb();
  const store = tapStore(db);
  for (const [change, reason] of [
    [{ fromSurveyId: undefined }, "from"],
    [{ fromSurveyId: "Política 2026" }, "from"],
    [{ toSurveyId: "politica-2026-01" }, "to"],
    [{ toSurveyId: 7 }, "to"],
    [{ shownIds: [] }, "shown"],
    [{ shownIds: [SURVEY, SURVEY] }, "shown"],
    [{ shownIds: [SURVEY, "politica-2026-01"] }, "shown"],
    [{ shownIds: Array.from({ length: 13 }, (_, index) => (index ? `pesquisa-${index}` : SURVEY)) }, "shown"],
    [{ position: 1 }, "position"],
    [{ position: "0" }, "position"],
    [{ position: 0.5 }, "position"],
    [{ position: undefined }, "position"],
  ]) {
    await refusedTap(store.suggestionTap({ ...TAP, ...change }), reason);
  }
  await refusedTap(store.suggestionTap(), "from");
  assert.deepEqual([db.statements, db.taps], [[], []], "nada chegou ao banco");
});

test("toque em sugestão: só de quem entrou com Google e fez o cadastro; visitante e conta sem cadastro não gravam", async () => {
  const VISITOR = "cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const NO_CPF = "dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const db = tapDb();
  db.google.add(NO_CPF);
  const players = { pm2_visitante: VISITOR, pms_sem_cadastro: NO_CPF, pms_sessao: db.playerId };
  const store = tapStore(db, { findPlayer: async (_client, key) => ({ id: players[key] }) });
  // A mesma recusa das outras rotas que pedem cadastro.
  const refused = (key) => assert.rejects(store.suggestionTap({ ...TAP, recoveryKey: key }), (error) => {
    assert.deepEqual([error.status, error.code], [403, "CPF_REGISTRATION_REQUIRED"], key);
    return true;
  });
  await refused("pm2_visitante");
  await refused("pms_sem_cadastro");
  assert.deepEqual(db.taps, [], "nenhuma das duas recusas grava");
  assert.equal(db.rolledBack, 2);
  // Cadastro sem conta Google (não acontece pelo aplicativo): também não grava.
  db.registered.add(VISITOR);
  await refused("pm2_visitante");
  assert.deepEqual(db.taps, []);
  assert.deepEqual(await store.suggestionTap(TAP), { ok: true });
  assert.equal(db.taps.length, 1);
});

test("toque em sugestão: pede sessão, e as duas pesquisas precisam existir (do site ou criada)", async () => {
  const db = tapDb();
  const store = tapStore(db);
  await assert.rejects(store.suggestionTap({ ...TAP, recoveryKey: "pms_outra" }), (error) => error.status === 401 && error.code === "PLAYER_SESSION_REQUIRED");
  const UNKNOWN = "99999999-2222-4333-8444-555555555555";
  // Id no formato certo de uma pesquisa que não existe: criada ou do site, na saída ou na chegada.
  await refusedTap(store.suggestionTap({ ...TAP, toSurveyId: UNKNOWN, shownIds: [UNKNOWN] }), "to");
  await refusedTap(store.suggestionTap({ ...TAP, fromSurveyId: UNKNOWN }), "from");
  await refusedTap(store.suggestionTap({ ...TAP, toSurveyId: "pesquisa-que-nao-existe", shownIds: ["pesquisa-que-nao-existe"] }), "to");
  await refusedTap(store.suggestionTap({ ...TAP, fromSurveyId: "pesquisa-que-nao-existe" }), "from");
  assert.deepEqual(db.taps, []);
  assert.equal(db.rolledBack, 5);
  // O que mais havia na faixa não é conferido no banco: só a saída e a chegada.
  assert.deepEqual(await store.suggestionTap({ ...TAP, shownIds: [SURVEY, UNKNOWN, "pesquisa-que-nao-existe"] }), { ok: true });
  assert.equal(db.taps.length, 1);
});

test("toque em sugestão: acima do teto do dia a resposta é a mesma e nada é gravado; passadas 24 horas, volta a gravar", async () => {
  const db = tapDb();
  const store = tapStore(db);
  const minute = (count) => new Date(NOW.getTime() + count * 60_000);
  for (let count = 0; count < SUGGESTION_TAPS_DAILY_MAX; count += 1) {
    assert.deepEqual(await store.suggestionTap({ ...TAP, now: minute(count) }), { ok: true });
  }
  assert.equal(db.taps.length, SUGGESTION_TAPS_DAILY_MAX);
  assert.deepEqual(await store.suggestionTap({ ...TAP, now: minute(SUGGESTION_TAPS_DAILY_MAX) }), { ok: true });
  assert.equal(db.taps.length, SUGGESTION_TAPS_DAILY_MAX, "o toque acima do teto não é gravado");
  // O teto é de cada jogador: outro jogador grava.
  const OTHER = "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  db.google.add(OTHER);
  db.registered.add(OTHER);
  const other = tapStore(db, { findPlayer: async () => ({ id: OTHER }) });
  assert.deepEqual(await other.suggestionTap({ ...TAP, now: minute(SUGGESTION_TAPS_DAILY_MAX) }), { ok: true });
  assert.equal(db.taps.length, SUGGESTION_TAPS_DAILY_MAX + 1);
  // 24 horas depois do primeiro toque, ele sai da conta e cabe mais um.
  assert.deepEqual(await store.suggestionTap({ ...TAP, now: new Date(minute(0).getTime() + 24 * 60 * 60 * 1000) }), { ok: true });
  assert.equal(db.taps.filter((tap) => tap.playerId === db.playerId).length, SUGGESTION_TAPS_DAILY_MAX + 1);
});

test("a tabela do toque nasce na subida da API, com migração própria, sem alterar tabela que já existia", async () => {
  const statements = [];
  await installSocialSchema({ query: async (sql) => { statements.push(sql); } });
  const sql = statements.join("\n");
  assert.equal(SUGGESTION_TAPS_MIGRATION_ID, "2026-12-05-survey-suggestion-taps-v1");
  const table = sql.match(/CREATE TABLE IF NOT EXISTS survey_suggestion_taps \(([^;]*)\);/);
  assert.ok(table, "a tabela é criada só se não existe");
  assert.deepEqual(table[1].split(",\n").map((line) => line.trim()), [
    "id bigserial PRIMARY KEY",
    "player_id uuid NOT NULL REFERENCES anonymous_players(id)",
    "from_survey_id text NOT NULL",
    "to_survey_id text NOT NULL",
    "shown_ids text[] NOT NULL",
    "position smallint NOT NULL",
    "tapped_at timestamptz NOT NULL DEFAULT now()",
  ]);
  assert.ok(sql.includes("CREATE INDEX IF NOT EXISTS survey_suggestion_taps_player_idx ON survey_suggestion_taps (player_id, tapped_at);"));
  assert.deepEqual(sql.match(/\('20\d\d-\d\d-\d\d-[a-z0-9-]+'\)/g), ["('2026-12-02-social-v1')", "('2026-12-05-survey-suggestion-taps-v1')"], "a migração social de antes segue registrada, e a do toque vem depois");
  // As alterações de tabela são as três de antes (ICM 80): o toque não muda tabela que já existia.
  assert.deepEqual(sql.match(/ALTER TABLE[^;]*;/g), [
    "ALTER TABLE profile_settings ADD COLUMN IF NOT EXISTS private boolean NOT NULL DEFAULT false;",
    "ALTER TABLE profile_surveys ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;",
    "ALTER TABLE profile_surveys ADD COLUMN IF NOT EXISTS pinned_at timestamptz;",
  ]);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|ALTER COLUMN|RENAME|TRUNCATE|DELETE FROM|UPDATE\s+\w+\s+SET/);
});

// --- Reconhecimento de quem cria (ICM 90, #382, decisão 0019) ---

// Um banco de mentira para as leituras do reconhecimento: responde ao que a
// atividade e os insights perguntam e anota cada consulta. O SQL de verdade
// é provado no smoke (`test:social`); aqui fica o que o store faz com as linhas.
const OWNER = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
function recognitionDb({ events = [], fresh = [], reached = [], survey = null, answers = [], taps = 0 } = {}) {
  const db = { statements: [], calls: [] };
  const client = {
    async query(sql, values = []) {
      db.statements.push(sql.trim().split(/\s+/)[0]);
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
      if (sql.includes("FROM player_identities WHERE provider = 'google'")) return { rows: [{ provider: "google", subject: `sub-${values[0]}` }] };
      const answer = (name, rows) => { db.calls.push({ name, sql, values }); return { rows }; };
      if (sql.includes("row_number() OVER")) return answer("reached", reached);
      if (sql.includes("FROM social_events e")) return answer("events", events);
      if (sql.includes("JOIN social_follows f ON f.followee_provider = c.provider")) return answer("fresh", fresh);
      if (sql.includes("FROM survey_suggestion_taps t")) return answer("taps", [{ total: taps }]);
      if (sql.includes("FROM photo_survey_responses r")) return answer("people", answers);
      if (sql.includes("FROM created_surveys c") && sql.includes("WHERE c.id = $1")) return answer("survey", survey ? [survey] : []);
      throw new Error(`consulta não esperada: ${sql}`);
    },
    release() {},
  };
  db.pool = { connect: async () => client };
  db.call = (name) => db.calls.find((entry) => entry.name === name);
  return db;
}
const recognitionStore = (db, { playerId = OWNER } = {}) => socialStore({ pool: db.pool, findPlayer: async () => ({ id: playerId }), clock: () => NOW });
const minutesAgo = (minutes) => new Date(NOW.getTime() - minutes * 60_000);
const answerEvent = (minutes, { survey = SURVEY, title = "Qual foto?", handle = "bruno", enabled = true } = {}) => ({ kind: "answer", created_at: minutesAgo(minutes), survey_id: survey, handle, enabled, avatar_url: null, title, status: "active" });
const onlyReads = (db) => assert.deepEqual([...new Set(db.statements)].sort(), ["BEGIN", "COMMIT", "SELECT"], "só leitura: nada é gravado");

test("marco na atividade: montado na leitura, entra pela hora, logo acima do aviso que completou o número, com a pesquisa e a contagem", async () => {
  const db = recognitionDb({
    events: [
      { kind: "follow", created_at: minutesAgo(1), survey_id: null, handle: "ana", enabled: true, avatar_url: null, title: null, status: null },
      answerEvent(5, { handle: "bruno" }),
      answerEvent(9, { handle: null, enabled: null }),
    ],
    fresh: [{ id: "22222222-2222-4333-8444-555555555555", title: "Capas", photo_ids: [PHOTO], status: "active", created_at: minutesAgo(7), handle: "ana", avatar_url: null }],
    reached: [{ survey_id: SURVEY, reached: "5", created_at: minutesAgo(5), title: "Qual foto?" }],
  });
  const result = await recognitionStore(db).activity("pms_sessao");
  assert.deepEqual(result.items.map((item) => item.kind), ["follow", "milestone", "answer", "new_survey", "answer"]);
  const [, milestone, completing] = result.items;
  assert.deepEqual(milestone, { kind: "milestone", actor: null, survey: { id: SURVEY, title: "Qual foto?" }, at: minutesAgo(5).toISOString(), count: 5 });
  assert.equal(milestone.at, completing.at, "a hora do marco é a do aviso que completou o número");
  // Os outros avisos seguem com os quatro campos de sempre.
  for (const item of result.items.filter((entry) => entry.kind !== "milestone")) assert.deepEqual(Object.keys(item), ["kind", "actor", "survey", "at"]);
  assert.equal(result.nextBefore, null);
  // A consulta do marco: os avisos de resposta da conta, os números da lista, só pesquisa dela no ar.
  const { sql, values } = db.call("reached");
  assert.deepEqual(values, ["google", `sub-${OWNER}`, new Date("9999-12-31T00:00:00.000Z"), [...MILESTONES]]);
  assert.match(sql, /e\.kind = 'answer'/);
  assert.match(sql, /PARTITION BY e\.survey_id ORDER BY e\.created_at, e\.id/);
  assert.match(sql, /c\.status = 'active' AND c\.provider = \$1 AND c\.subject = \$2/);
  onlyReads(db);
  // Com cursor, o marco segue o mesmo corte de tempo dos outros avisos.
  const before = minutesAgo(3).toISOString();
  const paged = recognitionDb();
  await recognitionStore(paged).activity("pms_sessao", { before });
  for (const name of ["events", "fresh", "reached"]) assert.deepEqual(paged.call(name).values[2], new Date(before), name);
  // A contagem (o número de ordem) é filtrada fora da janela: o corte de tempo não muda o número de ordem.
  assert.match(paged.call("reached").sql, /\) m\s+JOIN created_surveys c ON c\.id = m\.survey_id\s+WHERE m\.reached = ANY\(\$4::bigint\[\]\) AND m\.created_at < \$3/);
});

test("marco na atividade: a página não separa o marco do aviso da mesma hora, e o cursor segue de onde parou", async () => {
  // 50 avisos de resposta, um por minuto; o mais antigo da página (o 50º) completou 5 pessoas.
  const events = Array.from({ length: 50 }, (_, index) => answerEvent(index + 1));
  const last = events.at(-1).created_at;
  const db = recognitionDb({ events, reached: [{ survey_id: SURVEY, reached: "5", created_at: last, title: "Qual foto?" }] });
  const result = await recognitionStore(db).activity("pms_sessao");
  assert.equal(result.items.length, 51, "o marco e o aviso da mesma hora ficam na mesma página");
  assert.deepEqual(result.items.slice(-2).map((item) => item.kind), ["milestone", "answer"]);
  assert.equal(result.nextBefore, last.toISOString());
  // Sem empate no fim, a página fecha em 50 e o que sobra fica para a próxima.
  const older = recognitionDb({ events, reached: [{ survey_id: SURVEY, reached: "5", created_at: minutesAgo(90), title: "Qual foto?" }] });
  const page = await recognitionStore(older).activity("pms_sessao");
  assert.equal(page.items.length, 50);
  assert.equal(page.items.some((item) => item.kind === "milestone"), false);
  assert.equal(page.nextBefore, last.toISOString());
  // Página curta: sem cursor.
  const short = recognitionDb({ events: events.slice(0, 3), reached: [{ survey_id: SURVEY, reached: "5", created_at: events[2].created_at, title: "Qual foto?" }] });
  const few = await recognitionStore(short).activity("pms_sessao");
  assert.deepEqual([few.items.length, few.nextBefore], [4, null]);
});

test("insights de quem criou: as contagens novas saem da mesma leitura, sem nome nem escolha de ninguém, e nada é gravado", async () => {
  const photoIds = Array.from({ length: 8 }, (_, index) => `0000000${index}-7777-4888-8999-aaaaaaaaaaaa`);
  const survey = { id: SURVEY, title: "Qual foto?", photo_ids: photoIds, status: "active", created_at: minutesAgo(5000), provider: "google", subject: `sub-${OWNER}`, handle: "ana", enabled: true, private: false, avatar_url: null };
  const person = (index) => `${String(index).padStart(8, "0")}-bbbb-4ccc-8ddd-eeeeeeeeeeee`;
  // Seis pessoas: duas há mais de 24 horas, uma exatamente há 24 horas (fora), três depois.
  const hours = [50, 30, 24, 23, 2, 1];
  const answers = hours.map((ago, index) => ({ person: person(index + 1), round: 1, responded_at: new Date(NOW.getTime() - ago * 3_600_000), answer_id: `a${index}`, shown_ids: photoIds.slice(0, 4), pick_ids: [photoIds[0], photoIds[2]], champion_id: "", super_ids: index < 2 ? [photoIds[0]] : [] }));
  const db = recognitionDb({ survey, answers, taps: 4 });
  const result = await recognitionStore(db).surveyInsights("pms_sessao", SURVEY, { now: NOW });
  assert.deepEqual(Object.keys(result), ["surveyId", "status", "people", "rounds", "rankedPeople", "ranking", "last24h", "fromSuggestions", "nextMilestone"]);
  assert.deepEqual([result.people, result.rounds, result.rankedPeople, result.last24h, result.fromSuggestions, result.nextMilestone], [6, 6, 5, 3, 4, 10]);
  // O superlike de cada foto vem na ordem, das mesmas cinco pessoas.
  assert.deepEqual(result.ranking.map((row) => [row.cardId, row.superLikes]), [[photoIds[0], 2], [photoIds[2], 0]]);
  for (const row of result.ranking) assert.deepEqual(Object.keys(row), ["cardId", "points", "finalWins", "screenWins", "superLikes"]);
  // Nada do que sai tem pessoa: nem id de jogador, nem de resposta.
  const text = JSON.stringify(result);
  for (const secret of [...answers.map((answer) => answer.person), ...answers.map((answer) => answer.answer_id), OWNER]) assert.equal(text.includes(secret), false, secret);
  // Quem criou fica fora das pessoas e dos toques; os toques contam pessoas diferentes, pela identidade.
  assert.deepEqual(db.call("people").values, [SURVEY, null, OWNER]);
  assert.deepEqual(db.call("taps").values, [SURVEY, OWNER]);
  assert.match(db.call("taps").sql, /count\(DISTINCT COALESCE\(l\.player_id, t\.player_id\)\)/);
  assert.match(db.call("taps").sql, /WHERE t\.to_survey_id = \$1 AND COALESCE\(l\.player_id, t\.player_id\) <> \$2::uuid/);
  onlyReads(db);
  // Sem `now`, vale o relógio do store.
  const clocked = recognitionDb({ survey, answers });
  assert.equal((await recognitionStore(clocked).surveyInsights("pms_sessao", SURVEY)).last24h, 3);
  // Outra conta: 404 antes de ler as pessoas ou os toques.
  const other = recognitionDb({ survey: { ...survey, subject: "sub-outra-conta" }, answers, taps: 4 });
  await assert.rejects(recognitionStore(other).surveyInsights("pms_sessao", SURVEY, { now: NOW }), (error) => error.status === 404 && error.code === "SOCIAL_SURVEY_NOT_FOUND");
  assert.deepEqual(other.calls.map((entry) => entry.name), ["survey"]);
});

test("o reconhecimento não muda o banco: as mesmas tabelas e os mesmos índices de antes, e as leituras novas são só SELECT", async () => {
  const statements = [];
  await installSocialSchema({ query: async (sql) => { statements.push(sql); } });
  const sql = statements.join("\n");
  const names = (pattern) => [...sql.matchAll(pattern)].map((match) => match[1]);
  assert.deepEqual(names(/CREATE TABLE IF NOT EXISTS (\w+)/g), ["social_follows", "created_surveys", "social_photos", "social_reports", "social_events", "survey_suggestion_taps"]);
  assert.deepEqual(names(/CREATE (?:UNIQUE )?INDEX IF NOT EXISTS (\w+)/g), [
    "social_follows_followee_idx",
    "created_surveys_owner_idx",
    "created_surveys_active_idx",
    "social_photos_pending_idx",
    "social_photos_pending_age_idx",
    "social_photos_position_idx",
    "social_events_recipient_idx",
    "social_events_answer_once_idx",
    "survey_suggestion_taps_player_idx",
  ]);
  assert.equal((sql.match(/ALTER TABLE/g) || []).length, 3, "as três alterações do ICM 80, nenhuma a mais");
  // O marco não é um tipo de aviso gravado: a regra da coluna segue com os quatro de antes.
  assert.match(sql, /kind text NOT NULL CHECK \(kind IN \('follow', 'follow_request', 'follow_accepted', 'answer'\)\)/);
  assert.doesNotMatch(sql, /milestone/);
});

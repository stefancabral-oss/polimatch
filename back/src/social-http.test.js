import assert from "node:assert/strict";
import test from "node:test";
import { SOCIAL_PHOTO_MAX_BYTES } from "../../shared/social.js";
import { createHttpApp } from "./http-app.js";
import { checkPhotoUpload } from "./social-store.js";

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

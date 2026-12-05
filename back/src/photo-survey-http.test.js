import assert from "node:assert/strict";
import test from "node:test";
import { PHOTO_SURVEYS, publicPhotoSurvey } from "../../shared/photo-survey.js";
import { createHttpApp } from "./http-app.js";
import { photoSurveyStore } from "./photo-survey-store.js";

const NOW = new Date("2026-11-20T15:00:00.000Z");
const googleIdentity = { configured: false, verify: async () => ({ subject: "test" }) };
const SURVEY_VIEW = { id: "politica-2026-01", question: "Quem você prefere?", status: "open" };

function harness(overrides = {}, env = { PHOTO_SURVEYS_ENABLED: "true" }) {
  const calls = [];
  const store = {
    health: async () => {},
    photoSurvey: async (...args) => { calls.push(["photoSurvey", ...args]); return SURVEY_VIEW; },
    photoSurveyDraw: async (...args) => { calls.push(["photoSurveyDraw", ...args]); return { survey: SURVEY_VIEW, draw: { groups: [] }, response: null }; },
    photoSurveyRespond: async (...args) => { calls.push(["photoSurveyRespond", ...args]); return { status: "created" }; },
    ...overrides,
  };
  return { calls, app: createHttpApp({ store, googleIdentity, env, clock: () => NOW }) };
}

async function withServer(app, run) {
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

const post = (url, body, headers = {}) => fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body ?? {}),
});
const BEARER = { Authorization: "Bearer pm2_jogador" };

test("a definição da pesquisa é pública e não aceita cache", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/api/photo-surveys/politica-2026-01`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), SURVEY_VIEW);
  });
  assert.deepEqual(calls, [["photoSurvey", "politica-2026-01", { now: NOW }]]);
});

test("as sete pesquisas saem pela API como estão em shared; as de famosos, a de roupas e a de Política 2026 levam a observação; a de looks, não", async () => {
  // O store de verdade: a definição de uma pesquisa não lê o banco.
  const { photoSurvey } = photoSurveyStore({ pool: null, findPlayer: null });
  const { app } = harness({ photoSurvey });
  await withServer(app, async (base) => {
    const read = async (id) => {
      const response = await fetch(`${base}/api/photo-surveys/${id}`);
      return { status: response.status, body: await response.json() };
    };
    assert.deepEqual(PHOTO_SURVEYS.map((survey) => survey.id), ["politica-2026-01", "politica-2026-02", "famosos-01", "roupas-demo-01", "politica-2026-03", "famosos-02", "looks-01"]);
    for (const survey of PHOTO_SURVEYS) {
      assert.deepEqual(await read(survey.id), { status: 200, body: publicPhotoSurvey(survey, NOW) }, survey.id);
    }
    const { body: celebrities } = await read("famosos-01");
    assert.equal(celebrities.subject, "Famosos");
    assert.equal(celebrities.question, "De quem você é mais fã?");
    assert.equal(celebrities.note, "Fotos de licença livre.");
    assert.deepEqual([celebrities.cardIds.length, celebrities.drawSize, celebrities.groupSize, celebrities.screens, celebrities.status], [20, 16, 2, 8, "open"]);
    assert.deepEqual([celebrities.opensAt, celebrities.closesAt], [null, null], "sem data para abrir nem para fechar");
    assert.deepEqual(celebrities.cardIds, [...PHOTO_SURVEYS[2].cardIds]);
    const { body: clothes } = await read("roupas-demo-01");
    assert.equal(clothes.subject, "Roupas");
    assert.equal(clothes.question, "Qual você usaria?");
    assert.equal(clothes.note, "Peças de demonstração, desenhadas com IA pelo PoliMatch.");
    assert.deepEqual([clothes.cardIds.length, clothes.drawSize, clothes.groupSize, clothes.screens, clothes.status], [16, 16, 2, 8, "open"]);
    for (const id of ["politica-2026-01", "politica-2026-02"]) assert.equal((await read(id)).body.note, "", id);
    // As duas do ICM 78 (#357): 20 cartas de foto, sorteio de 16; desde o ICM 83 (#367), oito duelos de 2.
    for (const [id, subject, question] of [["politica-2026-03", "Política 2026", "De quem você gosta mais?"], ["famosos-02", "Famosos 2026", "Quem você mais curte?"]]) {
      const { body } = await read(id);
      assert.deepEqual([body.subject, body.question, body.note], [subject, question, "Fotos de licença livre."], id);
      assert.deepEqual([body.cardIds.length, body.drawSize, body.groupSize, body.screens, body.status], [20, 16, 2, 8, "open"], id);
    }
    // A de looks do ICM 91 (#378): 12 cartas, sorteio de 12, seis duelos de 2, com a observação das fotos feitas com IA.
    const { body: looks } = await read("looks-01");
    assert.deepEqual([looks.subject, looks.question, looks.note], ["Looks", "Qual look você prefere?", "Fotos feitas com IA."]);
    assert.deepEqual([looks.cardIds.length, looks.drawSize, looks.groupSize, looks.screens, looks.status], [12, 12, 2, 6, "open"]);
    assert.deepEqual([looks.opensAt, looks.closesAt], [null, null]);
    assert.deepEqual(looks.cardIds, [...PHOTO_SURVEYS[6].cardIds]);
    assert.ok(looks.cardIds.every((id) => id.startsWith("look-")));
    // `people` é da definição que a tela importa: não sai pela API em nenhuma pesquisa.
    for (const survey of PHOTO_SURVEYS) {
      const { body } = await read(survey.id);
      assert.ok(!("people" in body), survey.id);
      assert.deepEqual(Object.keys(body).sort(), [
        "cardIds", "closesAt", "drawSize", "groupSize", "id", "note", "opensAt", "question", "screens", "status", "subject",
      ], survey.id);
    }
    for (const id of ["roupas-demo-02", "famosos-03", "politica-2026-04", "famosos", "looks-02", "looks"]) {
      const missing = await read(id);
      assert.equal(missing.status, 404, id);
      assert.equal(missing.body.code, "PHOTO_SURVEY_NOT_FOUND", id);
    }
  });
});

test("sorteio e resposta exigem sessão de jogador antes de chegar ao store", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    for (const route of ["draw", "response"]) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/${route}`, {});
      assert.equal(response.status, 401, route);
      assert.equal((await response.json()).code, "PLAYER_SESSION_REQUIRED", route);
    }
  });
  assert.deepEqual(calls, []);
});

test("o sorteio repassa a chave, a pesquisa e o relógio", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/photo-surveys/politica-2026-01/draw`, { cardIds: ["ignorado"] }, BEARER);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { survey: SURVEY_VIEW, draw: { groups: [] }, response: null });
  });
  assert.deepEqual(calls, [["photoSurveyDraw", "pm2_jogador", "politica-2026-01", { now: NOW }]]);
});

test("a resposta repassa só o recibo, as escolhas e a escolhida", async () => {
  const { app, calls } = harness();
  const body = {
    answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11",
    pickIds: ["a", "b", "c", "d"],
    championId: "c",
    shownIds: ["forjado"],
    surveyId: "outra",
    now: "2000-01-01T00:00:00Z",
  };
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/photo-surveys/politica-2026-01/response`, body, BEARER);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { status: "created" });
  });
  assert.deepEqual(calls, [["photoSurveyRespond", {
    recoveryKey: "pm2_jogador",
    surveyId: "politica-2026-01",
    answerId: body.answerId,
    pickIds: body.pickIds,
    championId: "c",
    now: NOW,
  }]]);
});

// --- Rodadas (ICM 75, #350): `next` no sorteio e `round` na resposta ---

test("o sorteio repassa next só quando ele vem no corpo, e nada mais do corpo", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    for (const body of [{ next: true, shownIds: ["forjado"], round: 7 }, { next: false }, {}, { next: undefined }]) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/draw`, body, BEARER);
      assert.equal(response.status, 200, JSON.stringify(body));
    }
  });
  assert.deepEqual(calls, [
    ["photoSurveyDraw", "pm2_jogador", "politica-2026-01", { now: NOW, next: true }],
    ["photoSurveyDraw", "pm2_jogador", "politica-2026-01", { now: NOW, next: false }],
    ["photoSurveyDraw", "pm2_jogador", "politica-2026-01", { now: NOW }],
    ["photoSurveyDraw", "pm2_jogador", "politica-2026-01", { now: NOW }],
  ]);
});

test("next que não é verdadeiro nem falso é recusado antes do store", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    for (const next of ["true", "false", 1, 0, null, {}, []]) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/draw`, { next }, BEARER);
      assert.equal(response.status, 400, JSON.stringify(next));
      const { requestId, ...body } = await response.json();
      assert.ok(requestId);
      assert.deepEqual(body, { error: "pedido de sorteio inválido", code: "PHOTO_SURVEY_DRAW_INVALID", current: { reason: "next" } });
    }
    // A sessão é conferida primeiro: sem ela, a recusa é a de sempre.
    const anonymous = await post(`${base}/api/photo-surveys/politica-2026-01/draw`, { next: "true" });
    assert.equal(anonymous.status, 401);
    assert.equal((await anonymous.json()).code, "PLAYER_SESSION_REQUIRED");
  });
  assert.deepEqual(calls, []);
});

test("a resposta repassa round só quando ele vem no corpo", async () => {
  const { app, calls } = harness();
  const answer = { answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11", pickIds: ["a", "b", "c", "d"], championId: "c" };
  await withServer(app, async (base) => {
    for (const body of [{ ...answer, round: 2, next: true, shownIds: ["forjado"] }, { ...answer, round: 1 }, answer]) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/response`, body, BEARER);
      assert.equal(response.status, 200, JSON.stringify(body));
    }
  });
  const expected = { recoveryKey: "pm2_jogador", surveyId: "politica-2026-01", ...answer, now: NOW };
  assert.deepEqual(calls, [
    ["photoSurveyRespond", { ...expected, round: 2 }],
    ["photoSurveyRespond", { ...expected, round: 1 }],
    ["photoSurveyRespond", expected],
  ]);
});

// --- Duelo (ICM 83, #367): `superIds` na resposta ---

test("a resposta repassa superIds só quando ele vem no corpo, como veio", async () => {
  const { app, calls } = harness();
  const answer = { answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11", pickIds: ["a", "", "c", "d"] };
  await withServer(app, async (base) => {
    for (const body of [{ ...answer, superIds: ["c"], round: 3 }, { ...answer, superIds: [] }, { ...answer, superIds: "c" }, answer]) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/response`, body, BEARER);
      assert.equal(response.status, 200, JSON.stringify(body));
    }
  });
  const expected = { recoveryKey: "pm2_jogador", surveyId: "politica-2026-01", ...answer, championId: undefined, now: NOW };
  assert.deepEqual(calls, [
    ["photoSurveyRespond", { ...expected, superIds: ["c"], round: 3 }],
    ["photoSurveyRespond", { ...expected, superIds: [] }],
    // O formato é conferido pelo store, junto das escolhas.
    ["photoSurveyRespond", { ...expected, superIds: "c" }],
    ["photoSurveyRespond", expected],
  ]);
});

// --- Tempo de decisão (ICM 86, #373): `duelMs` na resposta ---

test("a resposta repassa duelMs só quando ele vem no corpo, como veio, e nunca recusa por causa dele", async () => {
  const { app, calls } = harness();
  const answer = { answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11", pickIds: ["a", "", "c", "d"] };
  const bodies = [
    { ...answer, superIds: ["c"], duelMs: [900, 1500.4, 0, 700000], round: 2 },
    { ...answer, duelMs: [] },
    // O formato é conferido pelo store: tempo torto vira tempo vazio lá.
    { ...answer, duelMs: "rápido" },
    { ...answer, duelMs: [900, -1, null, "2"] },
    { ...answer, duelMs: null },
    answer,
  ];
  await withServer(app, async (base) => {
    for (const body of bodies) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/response`, body, BEARER);
      assert.equal(response.status, 200, JSON.stringify(body));
    }
  });
  const expected = { recoveryKey: "pm2_jogador", surveyId: "politica-2026-01", championId: undefined, now: NOW };
  assert.deepEqual(calls, bodies.map((body) => ["photoSurveyRespond", { ...expected, ...body }]));
  assert.equal("duelMs" in calls.at(-1)[1], false, "sem duelMs no corpo, o store não recebe o campo");
});

test("round que não é um inteiro a partir de 1 é recusado antes do store", async () => {
  const { app, calls } = harness();
  const answer = { answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11", pickIds: ["a", "b", "c", "d"], championId: "c" };
  await withServer(app, async (base) => {
    for (const round of [0, -1, 1.5, "2", null, true, [2], {}, 1e21]) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/response`, { ...answer, round }, BEARER);
      assert.equal(response.status, 400, JSON.stringify(round));
      const { requestId, ...body } = await response.json();
      assert.ok(requestId);
      assert.deepEqual(body, { error: "resposta não corresponde ao sorteio", code: "PHOTO_SURVEY_RESPONSE_INVALID", current: { reason: "round" } });
    }
    const anonymous = await post(`${base}/api/photo-surveys/politica-2026-01/response`, { ...answer, round: 0 });
    assert.equal(anonymous.status, 401);
    assert.equal((await anonymous.json()).code, "PLAYER_SESSION_REQUIRED");
  });
  assert.deepEqual(calls, []);
});

test("o que o store devolve sobre a rodada, o progresso e a última resposta sai inteiro pela rota", async () => {
  const progress = { answeredRounds: 2, seenPairs: 58, totalPairs: 190, canContinue: true };
  const previous = { answerId: "w", pickIds: ["b"], championId: "b", respondedAt: NOW.toISOString() };
  const response = { answerId: "x", pickIds: ["a"], championId: "a", respondedAt: NOW.toISOString() };
  // Rodada 3 aberta: sem resposta, e a última respondida é a rodada 2.
  const drawn = {
    survey: SURVEY_VIEW, draw: { groups: [["a", "b", "c", "d"]] }, response: null, round: 3,
    progress: { ...progress, canContinue: false }, lastAnswered: { round: 2, response: previous },
  };
  const answered = { status: "created", survey: SURVEY_VIEW, draw: drawn.draw, response, round: 3, progress, lastAnswered: { round: 3, response } };
  const { app } = harness({ photoSurveyDraw: async () => drawn, photoSurveyRespond: async () => answered });
  await withServer(app, async (base) => {
    assert.deepEqual(await (await post(`${base}/api/photo-surveys/politica-2026-01/draw`, { next: true }, BEARER)).json(), drawn);
    assert.deepEqual(await (await post(`${base}/api/photo-surveys/politica-2026-01/response`, { round: 3 }, BEARER)).json(), answered);
  });
  // Sem rodada respondida o campo sai como null, não some do corpo.
  const empty = { survey: SURVEY_VIEW, draw: { groups: [] }, response: null, round: 1, progress: { answeredRounds: 0, seenPairs: 0, totalPairs: 190, canContinue: false }, lastAnswered: null };
  const { app: fresh } = harness({ photoSurveyDraw: async () => empty });
  await withServer(fresh, async (base) => {
    const body = await (await post(`${base}/api/photo-surveys/politica-2026-01/draw`, {}, BEARER)).json();
    assert.deepEqual(body, empty);
    assert.ok(Object.hasOwn(body, "lastAnswered"));
  });
});

test("erros da pesquisa chegam com status, código e a resposta já gravada", async () => {
  const current = { answerId: "x", pickIds: ["a", "b", "c", "d"], championId: "a", respondedAt: NOW.toISOString() };
  const { app } = harness({
    photoSurvey: async () => { throw Object.assign(new Error("pesquisa não encontrada"), { status: 404, code: "PHOTO_SURVEY_NOT_FOUND" }); },
    photoSurveyDraw: async () => { throw Object.assign(new Error("pesquisa fechada"), { status: 409, code: "PHOTO_SURVEY_CLOSED", current: { status: "closed" } }); },
    photoSurveyRespond: async () => { throw Object.assign(new Error("esta pesquisa já foi respondida"), { status: 409, code: "PHOTO_SURVEY_ALREADY_ANSWERED", current }); },
  });
  await withServer(app, async (base) => {
    const missing = await fetch(`${base}/api/photo-surveys/nao-existe`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).code, "PHOTO_SURVEY_NOT_FOUND");

    const closed = await post(`${base}/api/photo-surveys/politica-2026-01/draw`, {}, BEARER);
    assert.equal(closed.status, 409);
    assert.deepEqual((({ code, current: state }) => ({ code, state }))(await closed.json()), { code: "PHOTO_SURVEY_CLOSED", state: { status: "closed" } });

    const answered = await post(`${base}/api/photo-surveys/politica-2026-01/response`, {}, BEARER);
    assert.equal(answered.status, 409);
    const payload = await answered.json();
    assert.equal(payload.code, "PHOTO_SURVEY_ALREADY_ANSWERED");
    assert.deepEqual(payload.current, current);
    assert.ok(payload.requestId);
  });
});

test("sem cadastro com CPF, sorteio e resposta saem como 403 com o código da recusa", async () => {
  const refusal = () => { throw Object.assign(new Error("cadastro com CPF obrigatório para responder"), { status: 403, code: "CPF_REGISTRATION_REQUIRED" }); };
  const { app } = harness({ photoSurveyDraw: refusal, photoSurveyRespond: refusal });
  await withServer(app, async (base) => {
    for (const route of ["draw", "response"]) {
      const response = await post(`${base}/api/photo-surveys/politica-2026-01/${route}`, {}, BEARER);
      assert.equal(response.status, 403, route);
      const body = await response.json();
      assert.equal(body.code, "CPF_REGISTRATION_REQUIRED", route);
      assert.equal(Object.hasOwn(body, "current"), false, route);
    }
    // A definição da pesquisa continua pública.
    assert.equal((await fetch(`${base}/api/photo-surveys/politica-2026-01`)).status, 200);
  });
});

test("corpo malformado é recusado antes do store", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/api/photo-surveys/politica-2026-01/response`, {
      method: "POST", headers: { "Content-Type": "application/json", ...BEARER }, body: "{não é json",
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "INVALID_JSON");
  });
  assert.deepEqual(calls, []);
});

test("sem PHOTO_SURVEYS_ENABLED=true as três rotas ficam desligadas e não chegam ao store", async () => {
  for (const env of [{}, { PHOTO_SURVEYS_ENABLED: "false" }, { PHOTO_SURVEYS_ENABLED: "1" }, { PHOTO_SURVEYS_ENABLED: "TRUE" }]) {
    const { app, calls } = harness({}, env);
    await withServer(app, async (base) => {
      const responses = [
        await fetch(`${base}/api/photo-surveys/politica-2026-01`),
        await post(`${base}/api/photo-surveys/politica-2026-01/draw`, {}, BEARER),
        await post(`${base}/api/photo-surveys/politica-2026-01/response`, {}, BEARER),
      ];
      for (const response of responses) {
        assert.equal(response.status, 404, JSON.stringify(env));
        assert.equal((await response.json()).code, "PHOTO_SURVEYS_DISABLED");
        assert.equal(response.headers.get("cache-control"), "no-store");
      }
    });
    assert.deepEqual(calls, [], JSON.stringify(env));
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { PANEL_INVALID_TARGET, PANEL_ROUTES, panelAccessTargets, panelStore } from "./panel-store.js";

// Registro de acesso do painel (ICM 89, #381, decisão 0018): o alvo só é
// guardado quando tem o formato certo, e a linha é gravada antes da leitura.
// O SQL de verdade é provado em back/scripts/panel-smoke.mjs; aqui o banco é
// de mentira e responde vazio a tudo.

const NOW = new Date("2026-12-05T15:00:00.000Z");
const READER = "11111111-1111-4111-8111-111111111111";
const PERSON = "22222222-2222-4222-8222-222222222222";
const CREATED = "33333333-3333-4333-8333-333333333333";
const OTHER_CREATED = "44444444-4444-4444-8444-444444444444";
const WITH_LETTERS = "abcdef12-3456-4abc-8def-abcdef123456";
const SITE = [{ id: "pesquisa-a", question: "A", subject: "Teste", cardIds: [] }, { id: "pesquisa-b", question: "B", subject: "Teste", cardIds: [] }];
// O que alguém pode pôr no endereço no lugar de um identificador.
const FREE_TEXT = [
  "nao-existe",
  "Ana da Silva",
  "ana@example.test",
  "000.000.000-00",
  "pesquisa-a ",
  "PESQUISA-A",
  "pesquisa-a,pesquisa-b",
  WITH_LETTERS.toUpperCase(),
  `${CREATED}x`,
  CREATED.replaceAll("-", ""),
  "",
  undefined,
  null,
  42,
  ["pesquisa-a"],
  { id: "pesquisa-a" },
];

test("o alvo de uma pesquisa só é guardado para o código do site ou para um identificador em formato de UUID", () => {
  const targets = panelAccessTargets(SITE.map((survey) => survey.id));
  assert.equal(PANEL_INVALID_TARGET, "invalido");
  assert.equal(targets.survey("pesquisa-a"), "pesquisa-a");
  assert.equal(targets.survey("pesquisa-b"), "pesquisa-b");
  // Formato certo não quer dizer que existe: a tentativa fica com o identificador pedido.
  assert.equal(targets.survey(CREATED), CREATED);
  assert.equal(targets.survey(WITH_LETTERS), WITH_LETTERS);
  for (const text of FREE_TEXT) assert.equal(targets.survey(text), PANEL_INVALID_TARGET, String(text));
});

test("o alvo de uma pessoa só é guardado em formato de UUID", () => {
  const targets = panelAccessTargets(SITE.map((survey) => survey.id));
  assert.equal(targets.person(PERSON), PERSON);
  // O código de uma pesquisa não é identificador de pessoa.
  assert.equal(targets.person("pesquisa-a"), PANEL_INVALID_TARGET);
  for (const text of FREE_TEXT) assert.equal(targets.person(text), PANEL_INVALID_TARGET, String(text));
});

test("o alvo do cruzamento só é guardado quando os dois códigos têm o formato certo", () => {
  const targets = panelAccessTargets(SITE.map((survey) => survey.id));
  assert.equal(targets.crossing("pesquisa-a", "pesquisa-b"), "pesquisa-a,pesquisa-b");
  assert.equal(targets.crossing("pesquisa-a", CREATED), `pesquisa-a,${CREATED}`);
  assert.equal(targets.crossing(CREATED, OTHER_CREATED), `${CREATED},${OTHER_CREATED}`);
  // A mesma pesquisa dos dois lados tem formato certo; quem recusa é a leitura.
  assert.equal(targets.crossing("pesquisa-a", "pesquisa-a"), "pesquisa-a,pesquisa-a");
  for (const text of FREE_TEXT) {
    // Um lado errado basta: nem o lado certo é guardado pela metade.
    assert.equal(targets.crossing("pesquisa-a", text), PANEL_INVALID_TARGET, String(text));
    assert.equal(targets.crossing(text, "pesquisa-b"), PANEL_INVALID_TARGET, String(text));
    assert.equal(targets.crossing(text, text), PANEL_INVALID_TARGET, String(text));
  }
});

// Um banco de mentira que anota a ordem dos pedidos e responde vazio.
function fakePool() {
  const queries = [];
  const answer = { rows: [], rowCount: 0 };
  const note = (where) => async (text, values) => {
    queries.push({ where, text: String(text).trim().split(/\s+/).slice(0, 3).join(" "), values });
    return answer;
  };
  return {
    queries,
    pool: { query: note("pool"), connect: async () => ({ query: note("client"), release() {} }) },
  };
}

const refused = async (promise) => {
  try {
    await promise;
  } catch (error) {
    return { status: error.status, code: error.code };
  }
  return null;
};

test("a linha do registro é gravada antes da leitura, também quando a leitura responde 404, e nunca com texto livre", async () => {
  const cases = [
    ["panelSurvey", { surveyId: "Ana da Silva" }, PANEL_ROUTES.survey, PANEL_INVALID_TARGET, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelSurvey", { surveyId: "nao-existe" }, PANEL_ROUTES.survey, PANEL_INVALID_TARGET, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelSurvey", { surveyId: CREATED }, PANEL_ROUTES.survey, CREATED, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelGroups", { surveyId: "ana@example.test" }, PANEL_ROUTES.groups, PANEL_INVALID_TARGET, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelGroups", { surveyId: CREATED }, PANEL_ROUTES.groups, CREATED, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelCrossing", { a: "pesquisa-a", b: undefined }, PANEL_ROUTES.crossings, PANEL_INVALID_TARGET, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelCrossing", { a: "Ana da Silva", b: "pesquisa-b" }, PANEL_ROUTES.crossings, PANEL_INVALID_TARGET, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelCrossing", { a: "pesquisa-a", b: CREATED }, PANEL_ROUTES.crossings, `pesquisa-a,${CREATED}`, { status: 404, code: "PANEL_SURVEY_NOT_FOUND" }],
    ["panelCrossing", { a: "pesquisa-a", b: "pesquisa-a" }, PANEL_ROUTES.crossings, "pesquisa-a,pesquisa-a", { status: 400, code: "PANEL_CROSSING_INVALID" }],
    ["panelPerson", { personId: "Ana da Silva" }, PANEL_ROUTES.person, PANEL_INVALID_TARGET, { status: 404, code: "PANEL_PERSON_NOT_FOUND" }],
    ["panelPerson", { personId: "pesquisa-a" }, PANEL_ROUTES.person, PANEL_INVALID_TARGET, { status: 404, code: "PANEL_PERSON_NOT_FOUND" }],
    ["panelPerson", { personId: PERSON }, PANEL_ROUTES.person, PERSON, { status: 404, code: "PANEL_PERSON_NOT_FOUND" }],
  ];
  for (const [method, input, route, target, refusal] of cases) {
    const { pool, queries } = fakePool();
    const store = panelStore({ pool, clock: () => NOW, surveys: SITE, sessionHash: (token) => token });
    assert.deepEqual(await refused(store[method]({ readerId: READER, now: NOW, ...input })), refusal, `${method} ${JSON.stringify(input)}`);
    // O primeiro pedido ao banco é a linha do registro, fora da transação da leitura.
    assert.deepEqual(queries[0], { where: "pool", text: "INSERT INTO panel_access_events", values: [READER, route, target, NOW] }, `${method} ${JSON.stringify(input)}`);
    assert.equal(queries.filter((query) => query.text.startsWith("INSERT")).length, 1);
    // Nada do que foi digitado sobra em algum pedido de gravação.
    assert.doesNotMatch(JSON.stringify(queries[0]), /Ana|example\.test|nao-existe/);
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { SMALL_CUT_MIN as SHARED_SMALL_CUT_MIN } from "../../shared/panel-analysis.js";
import {
  CUT_CARDS_SHOWN,
  CUT_ROWS_SHOWN,
  INVALID_TARGET,
  PANEL_CUTS,
  PANEL_TABS,
  SMALL_CUT_MIN,
  accessMarkup,
  ageLabel,
  backMarkup,
  cardLabeler,
  count,
  crossingMarkup,
  cutLabel,
  dayLabel,
  expiredMarkup,
  failureMarkup,
  failureText,
  genderLabel,
  groupsMarkup,
  heldText,
  openableSurveys,
  overviewMarkup,
  panelIsMissing,
  peopleMarkup,
  percent,
  personMarkup,
  personName,
  plural,
  profileHeldText,
  seconds,
  surveyKind,
  surveyMarkup,
  surveyPickerMarkup,
  tabsMarkup,
  whenLabel,
} from "./panel-view.js";

// A marcação do painel interno (ICM 89, #381, decisão 0018). Os dados são
// inventados: nomes genéricos, nenhuma pessoa de verdade.
const ANA = "11111111-1111-4111-8111-111111111111";
const BRUNO = "22222222-2222-4222-8222-222222222222";
const SITE = { id: "roupas-demo-01", name: "Qual você usaria?", kind: "site", theme: "Roupas", status: null, cardIds: ["camiseta-onda", "camiseta-sol", "camiseta-lua"] };
const CREATED = { id: "33333333-3333-4333-8333-333333333333", name: "Qual destas?", kind: "created", theme: null, status: "active", cardIds: ["f1", "f2", "f3"] };
const NAMES = { "camiseta-onda": "Camiseta Onda", "camiseta-sol": "Camiseta Sol", "camiseta-lua": "Camiseta Lua" };
const siteLabel = cardLabeler(SITE, (id) => NAMES[id] || "");
const HOSTILE = '<img src=x onerror="alert(1)">';

const texts = (markup, pattern) => [...markup.matchAll(pattern)].map((match) => match[1]);

test("as abas são quatro, nesta ordem, e só a aba à vista fica marcada", () => {
  assert.deepEqual(PANEL_TABS.map((tab) => tab.label), ["Resumo", "Pesquisas", "Grupos", "Pessoas"]);
  const markup = tabsMarkup("grupos");
  assert.deepEqual(texts(markup, /role="tab"[^>]*>([^<]+)<\/button>/g), ["Resumo", "Pesquisas", "Grupos", "Pessoas"]);
  assert.deepEqual(texts(markup, /data-tab="([a-z]+)" aria-selected="true"/g), ["grupos"]);
  assert.equal(markup.match(/aria-selected="false"/g).length, 3);
  // Só a aba à vista entra na ordem do teclado; as setas levam às outras.
  assert.equal(markup.match(/tabindex="-1"/g).length, 3);
  assert.deepEqual(texts(tabsMarkup(), /data-tab="([a-z]+)" aria-selected="true"/g), ["resumo"]);
});

test("os recortes são estado, cidade, idade e gênero", () => {
  assert.deepEqual(PANEL_CUTS.map((cut) => [cut.id, cut.label]), [["state", "Estado"], ["city", "Cidade"], ["ageRange", "Idade"], ["gender", "Gênero"]]);
});

test("os números saem como se escreve aqui", () => {
  assert.equal(count(1234567), "1.234.567");
  assert.equal(count(undefined), "0");
  assert.equal(count("abc"), "0");
  assert.equal(plural(1, "pessoa", "pessoas"), "1 pessoa");
  assert.equal(plural(0, "pessoa", "pessoas"), "0 pessoas");
  assert.equal(plural(2500, "duelo", "duelos"), "2.500 duelos");
  assert.equal(percent(1, 3), 33);
  assert.equal(percent(2, 3), 67);
  assert.equal(percent(5, 0), 0);
  assert.equal(percent(undefined, 10), 0);
  assert.equal(seconds(1234), "1,2 s");
  assert.equal(seconds(0), "0,0 s");
  assert.equal(seconds(60000), "60,0 s");
  assert.equal(seconds(null), "sem tempo");
  assert.equal(seconds(undefined), "sem tempo");
  assert.equal(seconds("x"), "sem tempo");
});

test("os dias e as horas saem no horário de São Paulo", () => {
  assert.equal(dayLabel("2026-12-05"), "05/12");
  assert.equal(dayLabel("ontem"), "");
  assert.equal(dayLabel(undefined), "");
  assert.equal(whenLabel("2026-12-05T17:30:00.000Z"), "05/12/2026 14:30");
  // Meia-noite e pouco em São Paulo ainda é o dia anterior em UTC… e o contrário.
  assert.equal(whenLabel("2026-12-06T02:59:00.000Z"), "05/12/2026 23:59");
  assert.equal(whenLabel("2026-12-06T03:00:00.000Z"), "06/12/2026 00:00");
  assert.equal(whenLabel(null), "");
  assert.equal(whenLabel("nada"), "");
});

test("idade, gênero e recorte saem com o texto do cadastro; a chave vazia tem nome", () => {
  assert.equal(ageLabel("25-34"), "25 a 34");
  assert.equal(ageLabel("60+"), "60 ou mais");
  assert.equal(ageLabel(null), "Sem cadastro");
  assert.equal(genderLabel("nao-informado"), "Prefiro não dizer");
  assert.equal(genderLabel(""), "Sem cadastro");
  assert.equal(cutLabel("state", { key: "SP" }), "SP");
  assert.equal(cutLabel("state", { key: "" }), "Sem cadastro");
  assert.equal(cutLabel("ageRange", { key: "16-24" }), "16 a 24");
  assert.equal(cutLabel("gender", { key: "mulher" }), "Mulher");
  assert.equal(cutLabel("city", { key: "3509502", name: "Campinas", state: "SP" }), "Campinas (SP)");
  assert.equal(cutLabel("city", { key: "", name: null, state: null }), "Sem cidade");
  assert.equal(cutLabel("city", { key: "9999999", name: null, state: null }), "Município 9999999");
});

test("a carta do site sai com o nome dela; a foto de uma pesquisa criada, com a posição", () => {
  assert.equal(siteLabel("camiseta-sol"), "Camiseta Sol");
  assert.equal(siteLabel("sem-nome"), "sem-nome");
  const created = cardLabeler(CREATED, () => "Não vale para criada");
  assert.deepEqual(CREATED.cardIds.map(created), ["Foto 1", "Foto 2", "Foto 3"]);
  assert.equal(created("outra"), "outra");
  assert.equal(cardLabeler(null)("x"), "x");
  assert.equal(cardLabeler({ kind: "other", cardIds: [] })(undefined), "");
});

test("de onde é a pesquisa: o assunto da do site, ou criada; nenhum rótulo além disso", () => {
  assert.equal(surveyKind(SITE), "Roupas");
  assert.equal(surveyKind({ kind: "site", theme: null }), "Do site");
  assert.equal(surveyKind(CREATED), "Criada");
  assert.equal(surveyKind({ ...CREATED, status: "removed" }), "Criada, fora do ar");
  assert.equal(surveyKind({ kind: "other" }), "Fora da lista");
  assert.deepEqual(openableSurveys([SITE, CREATED, { id: "antiga", kind: "other" }]).map((survey) => survey.id), [SITE.id, CREATED.id]);
  assert.deepEqual(openableSurveys(undefined), []);
});

test("o nome da pessoa é o primeiro nome da conta e, quando há, o nome do perfil", () => {
  assert.equal(personName({ name: "Ana", handle: null }), "Ana");
  assert.equal(personName({ name: "Ana", handle: "ana_fotos" }), "Ana (@ana_fotos)");
  assert.equal(personName({ name: "  ", handle: null }), "Sem nome");
  assert.equal(personName(), "Sem nome");
});

test("sem permissão é a resposta de rota que não existe; as recusas do painel têm código próprio", () => {
  assert.equal(panelIsMissing({ status: 404, code: "" }), true);
  assert.equal(panelIsMissing({ status: 404 }), true);
  assert.equal(panelIsMissing({ status: 404, code: "NOT_FOUND" }), true);
  assert.equal(panelIsMissing({ status: 401, code: "INVALID_SESSION" }), true);
  assert.equal(panelIsMissing({ status: 403, code: "PHOTO_SURVEYS_DISABLED" }), true);
  for (const code of ["PANEL_SURVEY_NOT_FOUND", "PANEL_PERSON_NOT_FOUND"]) assert.equal(panelIsMissing({ status: 404, code }), false, code);
  for (const status of [0, 400, 429, 500, 503]) assert.equal(panelIsMissing({ status, code: "" }), false, String(status));
  assert.equal(panelIsMissing(null), false);
});

test("a falha tem texto simples e botão de tentar de novo", () => {
  assert.match(failureText({ status: 429 }), /Espere um minuto/);
  assert.match(failureText({ status: 0 }), /falar com o servidor/);
  assert.match(failureText({ status: 500 }), /Não deu para carregar/);
  const markup = failureMarkup(HOSTILE, "people-retry");
  assert.match(markup, /<p role="alert">&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;<\/p>/);
  assert.match(markup, /<button class="ps-btn ps-btn--ghost" type="button" data-panel="people-retry">Tentar de novo<\/button>/);
});

const OVERVIEW = {
  generatedAt: "2026-12-05T15:00:00.000Z",
  totals: { accounts: 1200, registrations: 900, currentRegistrations: 700, oldConsentRegistrations: 200, respondents: 650, lots: 3100, duels: 15500, suggestionTaps: 42 },
  surveys: [
    { ...SITE, cardIds: undefined, people: 300, lots: 900, duels: 4500 },
    { ...CREATED, cardIds: undefined, name: `Qual ${HOSTILE}?`, people: 1, lots: 1, duels: 2 },
    { id: "antiga-01", name: "antiga-01", kind: "other", theme: null, status: null, people: 3, lots: 3, duels: 9 },
  ],
  days: Array.from({ length: 14 }, (_, index) => ({ day: `2026-12-${String(5 - index > 0 ? 5 - index : 30 + 5 - index).padStart(2, "0")}`, registrations: index, people: index * 2, lots: index * 3 })),
};

test("o resumo mostra os oito totais, as pesquisas e os 14 dias", () => {
  const markup = overviewMarkup(OVERVIEW);
  assert.deepEqual(texts(markup, /<dt>([^<]+)<\/dt>/g), ["Contas", "Cadastros", "Cadastros em dia", "No aceite antigo", "Pessoas que responderam", "Lotes respondidos", "Duelos", "Toques em sugestão"]);
  assert.deepEqual(texts(markup, /<dd>([^<]+)<\/dd>/g), ["1.200", "900", "700", "200", "650", "3.100", "15.500", "42"]);
  // As do site e as criadas abrem na aba Pesquisas; a que saiu da lista só conta.
  assert.deepEqual(texts(markup, /data-panel="open-survey" data-id="([^"]+)"/g), [SITE.id, CREATED.id]);
  assert.match(markup, /<li class="pn-line"><span class="pn-line-main"><b>antiga-01<\/b><small>Fora da lista<\/small>/);
  assert.match(markup, /300 pessoas<small>900 lotes · 4\.500 duelos<\/small>/);
  assert.match(markup, /1 pessoa<small>1 lote · 2 duelos<\/small>/);
  assert.equal(markup.match(/<tr><th scope="row">/g).length, 14);
  assert.match(markup, /<tr><th scope="row">05\/12<\/th><td>0<\/td><td>0<\/td><td>0<\/td><\/tr>/);
  assert.match(markup, /<tr><th scope="row">04\/12<\/th><td>1<\/td><td>2<\/td><td>3<\/td><\/tr>/);
  // O título da pesquisa criada vem de quem criou: entra como texto.
  assert.doesNotMatch(markup, /<img/);
  assert.match(markup, /Qual &lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;\?/);
});

test("o registro de acesso só é lido quando pedido, e mostra quem leu o quê", () => {
  assert.match(overviewMarkup(OVERVIEW), /<button class="ps-btn ps-btn--ghost" type="button" data-panel="load-access">Ver quem leu o painel<\/button>/);
  assert.match(overviewMarkup(OVERVIEW, { access: { loading: true } }), /<p class="pn-wait" role="status">Carregando…<\/p>/);
  assert.match(overviewMarkup(OVERVIEW, { access: { error: "Não deu." } }), /<p role="alert">Não deu\.<\/p><button[^>]*data-panel="load-access">Tentar de novo/);
  const access = { events: [
    { at: "2026-12-05T17:30:00.000Z", route: "/api/panel/people/:id", target: ANA, reader: "Paula" },
    { at: "2026-12-05T17:29:00.000Z", route: "/api/panel/overview", target: "", reader: null },
    { at: "2026-12-05T17:28:00.000Z", route: "/api/panel/nova", target: HOSTILE, reader: HOSTILE },
    // Alvo fora do formato: o servidor não guarda o que foi digitado.
    { at: "2026-12-05T17:27:00.000Z", route: "/api/panel/surveys/:surveyId", target: "invalido", reader: "Paula" },
  ] };
  const markup = accessMarkup(access);
  assert.deepEqual(texts(markup, /<b>([^<]+)<\/b>/g), ["Pessoa", "Resumo", "/api/panel/nova", "Pesquisa"]);
  assert.match(markup, /<b>Pesquisa<\/b><small>Paula · alvo inválido<\/small>/);
  assert.doesNotMatch(markup, /invalido/);
  assert.equal(INVALID_TARGET, "invalido");
  // O mesmo texto que o servidor grava.
  assert.match(readFileSync(new URL("../../back/src/panel-store.js", import.meta.url), "utf8"), /export const PANEL_INVALID_TARGET = "invalido";/);
  assert.match(markup, new RegExp(`<small>Paula · ${ANA}</small></span><span class="pn-line-side">05/12/2026 14:30</span>`));
  assert.match(markup, /<small>Sem nome<\/small>/);
  assert.doesNotMatch(markup, /<img/);
  assert.match(accessMarkup({ events: [] }), /Nenhuma leitura registrada\./);
  assert.match(overviewMarkup(OVERVIEW, { access }), /05\/12\/2026 14:30/);
});

test("o campo de escolher a pesquisa lista as do site e as criadas e marca a escolhida", () => {
  const markup = surveyPickerMarkup(OVERVIEW.surveys, CREATED.id);
  assert.deepEqual(texts(markup, /<option value="([^"]*)"/g), [SITE.id, CREATED.id]);
  assert.deepEqual(texts(markup, /<option value="([^"]*)" selected>/g), [CREATED.id]);
  assert.match(markup, /<label class="ps-flabel" for="pn-survey">Pesquisa<\/label>/);
  assert.match(markup, /<select class="ps-input pn-select" id="pn-survey" data-panel="pick-survey">/);
  assert.match(markup, />Qual você usaria\? · Roupas<\/option>/);
  assert.doesNotMatch(markup, /<img/);
  const blank = surveyPickerMarkup(OVERVIEW.surveys, "", { id: "pn-cross-a", label: "Primeira pesquisa", action: "cross-a", placeholder: "Escolha" });
  assert.match(blank, /<option value="" selected>Escolha<\/option>/);
  assert.match(blank, /id="pn-cross-a" data-panel="cross-a"/);
});

const READING = {
  survey: SITE,
  people: 10,
  withChoice: 8,
  lots: 12,
  duels: 36,
  cards: [
    { cardId: "camiseta-onda", inDuels: 20, chosen: 14, firstChoices: 6 },
    { cardId: "camiseta-sol", inDuels: 18, chosen: 8, firstChoices: 2 },
    { cardId: "camiseta-lua", inDuels: 16, chosen: 2, firstChoices: 0 },
  ],
  // Sete pessoas em dia e uma do cadastro antigo: sozinha em cada valor, ela
  // fica fora das linhas de todos os recortes e vira só um número.
  cuts: {
    state: [
      { key: "SP", people: 5, cards: [{ cardId: "camiseta-onda", people: 4 }, { cardId: "camiseta-sol", people: 1 }] },
      { key: "RJ", people: 2, cards: [{ cardId: "camiseta-onda", people: 2 }] },
    ],
    city: [
      { key: "3550308", people: 4, cards: [{ cardId: "camiseta-onda", people: 4 }], name: "São Paulo", state: "SP" },
      { key: "3304557", people: 2, cards: [{ cardId: "camiseta-onda", people: 2 }], name: "Rio de Janeiro", state: "RJ" },
      { key: "3509502", people: 1, cards: [{ cardId: "camiseta-sol", people: 1 }], name: "Campinas", state: "SP" },
    ],
    ageRange: [{ key: "25-34", people: 7, cards: [{ cardId: "camiseta-onda", people: 6 }, { cardId: "camiseta-sol", people: 1 }] }],
    gender: [{ key: "mulher", people: 5, cards: [{ cardId: "camiseta-onda", people: 5 }] }, { key: "homem", people: 2, cards: [{ cardId: "camiseta-onda", people: 1 }, { cardId: "camiseta-sol", people: 1 }] }],
  },
  cutsWithheld: { state: 1, city: 1, ageRange: 1, gender: 1 },
  pairs: [],
  slowestPairs: [
    { cardIds: ["camiseta-onda", "camiseta-sol"], seen: 9, timed: 7, medianMs: 3200 },
    { cardIds: ["camiseta-lua", "camiseta-sol"], seen: 4, timed: 3, medianMs: 1500 },
  ],
};

test("a pesquisa mostra as cartas por primeira escolha, com barra e a parte de quem escolheu", () => {
  const markup = surveyMarkup(READING, { labelOf: siteLabel });
  assert.match(markup, /<p class="pn-summary">10 pessoas · 12 lotes · 36 duelos<\/p>/);
  const bars = markup.slice(markup.indexOf('<ol class="pn-bars">'), markup.indexOf("</ol>"));
  assert.deepEqual(texts(bars, /<b>([^<]+)<\/b>/g), ["Camiseta Onda", "Camiseta Sol", "Camiseta Lua"]);
  // A parte é de quem tem primeira escolha (8); a barra, da carta mais escolhida (6).
  assert.deepEqual(texts(bars, /<span>(\d+ · \d+%)<\/span>/g), ["6 · 75%", "2 · 25%", "0 · 0%"]);
  assert.deepEqual(texts(bars, /<i style="width:(\d+)%"><\/i>/g), ["100", "33", "0"]);
  assert.match(bars, /<small>Em 20 duelos, escolhida em 14<\/small>/);
  assert.match(markup, /A primeira escolha de cada pessoa é o primeiro lugar do resultado dela\./);
});

test("o recorte da primeira escolha troca entre estado, cidade, idade e gênero", () => {
  const pressed = (markup) => texts(markup, /data-cut="([A-Za-z]+)" aria-pressed="true"/g);
  const heads = (markup) => texts(markup, /<span class="pn-cut-head"><b>([^<]+)<\/b>/g);
  const byState = surveyMarkup(READING, { labelOf: siteLabel, dimension: "state" });
  assert.deepEqual(pressed(byState), ["state"]);
  assert.deepEqual(texts(byState, /data-panel="cut" data-cut="([A-Za-z]+)"/g), ["state", "city", "ageRange", "gender"]);
  assert.deepEqual(heads(byState), ["SP", "RJ"]);
  assert.match(byState, /<b>SP<\/b><span>5 pessoas<\/span><\/span>\s*<ul class="pn-mini"><li><span class="pn-mini-name">Camiseta Onda<\/span><span class="pn-bar" aria-hidden="true"><i style="width:80%"><\/i><\/span><span class="pn-mini-count">4<\/span><\/li><li><span class="pn-mini-name">Camiseta Sol<\/span>/);
  assert.match(byState, /data-cut-rows="state"/);
  const byCity = surveyMarkup(READING, { labelOf: siteLabel, dimension: "city" });
  assert.deepEqual(pressed(byCity), ["city"]);
  assert.deepEqual(heads(byCity), ["São Paulo (SP)", "Rio de Janeiro (RJ)", "Campinas (SP)"]);
  assert.deepEqual(heads(surveyMarkup(READING, { labelOf: siteLabel, dimension: "ageRange" })), ["25 a 34"]);
  assert.deepEqual(heads(surveyMarkup(READING, { labelOf: siteLabel, dimension: "gender" })), ["Mulher", "Homem"]);
  // Recorte que não existe cai no de estado.
  assert.deepEqual(pressed(surveyMarkup(READING, { labelOf: siteLabel, dimension: "renda" })), ["state"]);
});

test("o recorte pequeno usa o mesmo número do servidor", () => {
  assert.equal(SMALL_CUT_MIN, SHARED_SMALL_CUT_MIN);
  assert.equal(SMALL_CUT_MIN, 5);
});

test("quem ficou fora de um recorte pequeno aparece só como número, embaixo do recorte", () => {
  assert.equal(heldText(1), "1 sem o aceite novo fica fora: menos de 5 no mesmo recorte.");
  assert.equal(heldText(2), "2 sem o aceite novo ficam fora: menos de 5 no mesmo recorte.");
  assert.equal(heldText(1234), "1.234 sem o aceite novo ficam fora: menos de 5 no mesmo recorte.");
  for (const none of [0, -1, undefined, null, "", "x", NaN]) assert.equal(heldText(none), "", String(none));
  const note = (markup) => texts(markup, /<p class="pn-note pn-held" data-cut-held="[A-Za-z]+">([^<]+)<\/p>/g);
  for (const cut of PANEL_CUTS) {
    const markup = surveyMarkup(READING, { labelOf: siteLabel, dimension: cut.id });
    assert.deepEqual(note(markup), ["1 sem o aceite novo fica fora: menos de 5 no mesmo recorte."], cut.id);
    assert.match(markup, new RegExp(`data-cut-held="${cut.id}"`));
    // O aviso vem depois das linhas do recorte e antes das duplas.
    assert.ok(markup.indexOf("pn-held") > markup.lastIndexOf('class="pn-cut"'), cut.id);
    assert.ok(markup.indexOf("pn-held") < markup.indexOf('id="pn-h-slow"'), cut.id);
  }
  // O número é o do recorte à vista, não a soma dos quatro.
  const mixed = { ...READING, cutsWithheld: { state: 3, city: 4, ageRange: 0, gender: 2 } };
  assert.deepEqual(note(surveyMarkup(mixed, { dimension: "state" })), ["3 sem o aceite novo ficam fora: menos de 5 no mesmo recorte."]);
  assert.deepEqual(note(surveyMarkup(mixed, { dimension: "city" })), ["4 sem o aceite novo ficam fora: menos de 5 no mesmo recorte."]);
  assert.deepEqual(note(surveyMarkup(mixed, { dimension: "ageRange" })), []);
  assert.deepEqual(note(surveyMarkup(mixed, { dimension: "gender" })), ["2 sem o aceite novo ficam fora: menos de 5 no mesmo recorte."]);
  // Ninguém fora, ou resposta sem o campo: nenhum aviso.
  assert.deepEqual(note(surveyMarkup({ ...READING, cutsWithheld: { state: 0, city: 0, ageRange: 0, gender: 0 } })), []);
  const { cutsWithheld, ...before } = READING;
  assert.equal(cutsWithheld.state, 1);
  assert.doesNotMatch(surveyMarkup(before), /pn-held|aceite novo/);
  // O aviso não leva carta nem valor do recorte: só o número.
  assert.doesNotMatch(note(surveyMarkup(READING, { labelOf: siteLabel })).join(""), /Camiseta|SP|RJ/);
});

test("recorte só com gente fora mostra o aviso no lugar de \"Ainda sem primeira escolha\"", () => {
  const only = { ...READING, cuts: { state: [], city: [], ageRange: [], gender: [] }, cutsWithheld: { state: 2, city: 2, ageRange: 2, gender: 2 } };
  const markup = surveyMarkup(only, { labelOf: siteLabel, dimension: "state" });
  assert.match(markup, /<p class="pn-note pn-held" data-cut-held="state">2 sem o aceite novo ficam fora: menos de 5 no mesmo recorte\.<\/p>/);
  assert.doesNotMatch(markup, /Ainda sem primeira escolha\./);
  assert.doesNotMatch(markup, /class="pn-cut"/);
});

test("recorte comprido mostra as primeiras linhas e o botão de mostrar todas", () => {
  const many = Array.from({ length: CUT_ROWS_SHOWN + 4 }, (_, index) => ({ key: String(3500000 + index), name: `Cidade ${index + 1}`, state: "SP", people: 20 - index, cards: Array.from({ length: CUT_CARDS_SHOWN + 2 }, (__, card) => ({ cardId: `c${card}`, people: 5 - card })) }));
  const reading = { ...READING, cuts: { ...READING.cuts, city: many } };
  const short = surveyMarkup(reading, { dimension: "city" });
  assert.equal(short.match(/class="pn-cut"/g).length, CUT_ROWS_SHOWN);
  assert.match(short, new RegExp(`<button class="ps-link" type="button" data-panel="all-rows">Mostrar todas \\(${CUT_ROWS_SHOWN + 4}\\)</button>`));
  // Cada linha mostra as três cartas mais escolhidas e diz quantas ficaram de fora.
  assert.equal(short.match(/class="pn-mini-name"/g).length, CUT_ROWS_SHOWN * CUT_CARDS_SHOWN);
  assert.match(short, /<small>e mais 2 cartas<\/small>/);
  const full = surveyMarkup(reading, { dimension: "city", allRows: true });
  assert.equal(full.match(/class="pn-cut"/g).length, CUT_ROWS_SHOWN + 4);
  assert.doesNotMatch(full, /data-panel="all-rows"/);
});

test("as duplas mais demoradas saem com a mediana; sem dupla com 3 tempos, o aviso", () => {
  const markup = surveyMarkup(READING, { labelOf: siteLabel });
  assert.match(markup, /<b>Camiseta Onda × Camiseta Sol<\/b><small>Apareceu 9 vezes, 7 com tempo<\/small><\/span><span class="pn-line-side">3,2 s<\/span>/);
  assert.match(markup, /<b>Camiseta Lua × Camiseta Sol<\/b><small>Apareceu 4 vezes, 3 com tempo<\/small><\/span><span class="pn-line-side">1,5 s<\/span>/);
  const none = surveyMarkup({ ...READING, slowestPairs: [] }, { labelOf: siteLabel });
  assert.match(none, /Ainda não há dupla com 3 respostas com tempo\./);
});

test("pesquisa sem resposta mostra os avisos, sem quebrar", () => {
  const markup = surveyMarkup({ survey: SITE, people: 0, withChoice: 0, lots: 0, duels: 0, cards: [], cuts: { state: [], city: [], ageRange: [], gender: [] }, pairs: [], slowestPairs: [] });
  assert.match(markup, /0 pessoas · 0 lotes · 0 duelos/);
  assert.match(markup, /Ainda sem respostas\./);
  assert.match(markup, /Ainda sem primeira escolha\./);
  assert.doesNotThrow(() => surveyMarkup(undefined));
  assert.doesNotThrow(() => surveyMarkup({}));
});

const GROUPS = {
  survey: SITE,
  people: 10,
  groups: [
    {
      cardId: "camiseta-onda", size: 6,
      next: [{ cardId: "camiseta-sol", people: 4 }, { cardId: "camiseta-lua", people: 2 }],
      // Três em dia e três do cadastro antigo, que ficam fora do perfil somado.
      profile: { state: [{ key: "SP", people: 3 }], ageRange: [{ key: "25-34", people: 3 }], gender: [{ key: "mulher", people: 2 }, { key: "homem", people: 1 }] },
      profileWithheld: { state: 3, ageRange: 3, gender: 3 },
      names: [{ id: ANA, name: "Ana", handle: "ana_fotos" }, { id: BRUNO, name: `Bruno ${HOSTILE}`, handle: null }], named: 3, unnamed: 3,
    },
    // Duas pessoas do cadastro antigo: no estado ficam fora; na idade e no gênero há 5 ou mais com o mesmo valor na pesquisa.
    { cardId: "camiseta-sol", size: 2, next: [], profile: { state: [], ageRange: [{ key: "35-44", people: 2 }], gender: [{ key: "homem", people: 1 }] }, profileWithheld: { state: 2, ageRange: 0, gender: 1 }, names: [], named: 0, unnamed: 2 },
    // Grupo só com gente em dia: nenhum aviso.
    { cardId: "camiseta-lua", size: 2, next: [], profile: { state: [{ key: "RJ", people: 2 }], ageRange: [{ key: "35-44", people: 2 }], gender: [{ key: "homem", people: 2 }] }, profileWithheld: { state: 0, ageRange: 0, gender: 0 }, names: [], named: 2, unnamed: 0 },
  ],
  againstCurrent: {
    rows: [{ id: BRUNO, name: "Bruno", handle: null, compared: 8, withMajority: 2, share: 0.25 }, { id: ANA, name: "Ana", handle: "ana_fotos", compared: 6, withMajority: 6, share: 1 }],
    named: 2,
    unnamed: 4,
  },
};

test("os grupos mostram o tamanho, o que vem logo depois, o perfil somado e só os nomes que o servidor mandou", () => {
  const markup = groupsMarkup(GROUPS, { labelOf: siteLabel });
  const groups = markup.slice(0, markup.indexOf('id="pn-h-against"'));
  assert.deepEqual(texts(groups, /<li class="pn-group"><span class="pn-bars-head"><b>([^<]+)<\/b>/g), ["Camiseta Onda", "Camiseta Sol", "Camiseta Lua"]);
  assert.match(groups, /<span>6 pessoas · 60%<\/span>/);
  assert.match(groups, /<p class="pn-profile"><b>Logo depois<\/b> Camiseta Sol \(4\) · Camiseta Lua \(2\)<\/p>/);
  assert.match(groups, /<p class="pn-profile"><b>Estado<\/b> SP \(3\)<\/p>/);
  assert.match(groups, /<p class="pn-profile"><b>Idade<\/b> 25 a 34 \(3\)<\/p>/);
  assert.match(groups, /<p class="pn-profile"><b>Gênero<\/b> Mulher \(2\) · Homem \(1\)<\/p>/);
  // O perfil somado não tem cidade.
  assert.doesNotMatch(groups, /<b>Cidade<\/b>/);
  // Os nomes abrem a pessoa; quem não veio com nome só conta.
  assert.deepEqual(texts(groups, /data-panel="open-person" data-id="([^"]+)"/g), [ANA, BRUNO]);
  assert.match(groups, />Ana \(@ana_fotos\)<\/button>/);
  assert.match(groups, /<small>mais 1 pessoa com nome · 3 pessoas só contam<\/small>/);
  assert.match(groups, /<small>2 pessoas só contam<\/small>/);
  assert.doesNotMatch(markup, /<img/);
  assert.match(markup, /Só aparece com nome quem aceitou o texto novo do cadastro/);
});

test("o perfil somado de um grupo diz quantas pessoas do cadastro antigo ficaram fora, sem dizer mais nada delas", () => {
  assert.equal(profileHeldText({ state: 3, ageRange: 3, gender: 3 }), "3 sem o aceite novo ficam fora: menos de 5 no mesmo recorte.");
  assert.equal(profileHeldText({ state: 1, ageRange: 1, gender: 1 }), "1 sem o aceite novo fica fora: menos de 5 no mesmo recorte.");
  // Números diferentes por recorte: diz quantas em cada um.
  assert.equal(profileHeldText({ state: 2, ageRange: 0, gender: 1 }), "Sem o aceite novo ficam fora: 2 em estado, 1 em gênero. Menos de 5 no mesmo recorte.");
  assert.equal(profileHeldText({ state: 0, ageRange: 4, gender: 0 }), "Sem o aceite novo ficam fora: 4 em idade. Menos de 5 no mesmo recorte.");
  assert.equal(profileHeldText({ state: 2, ageRange: 2, gender: 0 }), "Sem o aceite novo ficam fora: 2 em estado, 2 em idade. Menos de 5 no mesmo recorte.");
  for (const none of [{ state: 0, ageRange: 0, gender: 0 }, {}, undefined, null]) assert.equal(profileHeldText(none), "", JSON.stringify(none));
  // A cidade não entra no perfil somado, nem no aviso dele.
  assert.equal(profileHeldText({ city: 3 }), "");
  const markup = groupsMarkup(GROUPS, { labelOf: siteLabel });
  const items = markup.slice(0, markup.indexOf('id="pn-h-against"')).split('<li class="pn-group">').slice(1);
  assert.equal(items.length, 3);
  const held = (item) => texts(item, /<p class="pn-profile pn-held">([^<]+)<\/p>/g);
  assert.deepEqual(held(items[0]), ["3 sem o aceite novo ficam fora: menos de 5 no mesmo recorte."]);
  assert.deepEqual(held(items[1]), ["Sem o aceite novo ficam fora: 2 em estado, 1 em gênero. Menos de 5 no mesmo recorte."]);
  assert.deepEqual(held(items[2]), []);
  // Quando todos de um recorte ficam fora, a linha daquele recorte nem aparece.
  assert.doesNotMatch(items[1], /<b>Estado<\/b>/);
  assert.match(items[1], /<p class="pn-profile"><b>Idade<\/b> 35 a 44 \(2\)<\/p><p class="pn-profile"><b>Gênero<\/b> Homem \(1\)<\/p>\s*<p class="pn-profile pn-held">/);
  // O aviso vem logo depois do perfil e antes dos nomes.
  assert.ok(items[0].indexOf("pn-held") > items[0].indexOf("<b>Gênero</b>"));
  assert.ok(items[0].indexOf("pn-held") < items[0].indexOf('class="pn-names"'));
  // Resposta sem o campo (servidor de antes da regra): nenhum aviso.
  const before = { ...GROUPS, groups: GROUPS.groups.map(({ profileWithheld, ...group }) => group) };
  assert.doesNotMatch(groupsMarkup(before, { labelOf: siteLabel }), /pn-held|aceite novo/);
});

test("com a permissão vencida, o aviso diz como voltar e leva ao início", () => {
  const markup = expiredMarkup();
  // O aviso tem a mesma forma do de página que não existe: título, uma linha e o link.
  assert.match(markup, /^<h1 class="ps-title" id="ps-title" tabindex="-1">A permissão do painel dura 12 horas\.<\/h1>/);
  assert.match(markup, /<p class="ps-hint">Saia da conta e entre com Google de novo\.<\/p>/);
  assert.match(markup, /<a class="ps-btn" href="\.\/">Ir para o início<\/a>/);
  assert.equal(markup.match(/<a /g).length, 1);
  assert.doesNotMatch(markup, /<button|data-panel/);
});

test("contra a corrente vem na ordem do servidor, com a conta de cada pessoa", () => {
  const markup = groupsMarkup(GROUPS, { labelOf: siteLabel });
  const against = markup.slice(markup.indexOf('id="pn-h-against"'));
  assert.deepEqual(texts(against, /data-panel="open-person" data-id="([^"]+)"/g), [BRUNO, ANA]);
  assert.deepEqual(texts(against, /<span>(\d+ de \d+ · \d+%)<\/span>/g), ["2 de 8 · 25%", "6 de 6 · 100%"]);
  assert.match(against, /<small class="pn-note">4 pessoas só contam<\/small>/);
  const none = groupsMarkup({ survey: SITE, people: 0, groups: [], againstCurrent: { rows: [], named: 0, unnamed: 0 } });
  assert.match(none, /Ainda sem primeira escolha\./);
  assert.match(none, /Ainda não há duplas vistas por três pessoas ou mais\./);
  assert.doesNotThrow(() => groupsMarkup(undefined));
});

test("o cruzamento só libera o botão com duas pesquisas diferentes e mostra a contagem de pessoas", () => {
  const surveys = OVERVIEW.surveys;
  const disabled = (markup) => /data-panel="cross" disabled>/.test(markup);
  assert.equal(disabled(crossingMarkup(surveys, { a: "", b: "" })), true);
  assert.equal(disabled(crossingMarkup(surveys, { a: SITE.id, b: "" })), true);
  const same = crossingMarkup(surveys, { a: SITE.id, b: SITE.id });
  assert.equal(disabled(same), true);
  assert.match(same, /Escolha duas pesquisas diferentes\./);
  assert.equal(disabled(crossingMarkup(surveys, { a: SITE.id, b: CREATED.id })), false);
  assert.equal(disabled(crossingMarkup(surveys, { a: SITE.id, b: CREATED.id, loading: true })), true);
  const data = { a: SITE, b: CREATED, answeredBoth: 5, people: 4, cells: [{ a: "camiseta-onda", b: "f2", people: 3 }, { a: "camiseta-sol", b: "f1", people: 1 }] };
  const markup = crossingMarkup(surveys, { a: SITE.id, b: CREATED.id, data }, { labelA: siteLabel, labelB: cardLabeler(CREATED) });
  assert.match(markup, /5 pessoas responderam as duas; 4 com primeira escolha nas duas\./);
  assert.match(markup, /<th scope="col">Qual você usaria\?<\/th><th scope="col">Qual destas\?<\/th><th scope="col">Pessoas<\/th>/);
  assert.match(markup, /<tr><td>Camiseta Onda<\/td><td>Foto 2<\/td><td>3<\/td><\/tr><tr><td>Camiseta Sol<\/td><td>Foto 1<\/td><td>1<\/td><\/tr>/);
  assert.match(crossingMarkup(surveys, { a: SITE.id, b: CREATED.id, data: { ...data, answeredBoth: 1, people: 1, cells: [] } }), /1 pessoa respondeu as duas\./);
  assert.match(crossingMarkup(surveys, { a: SITE.id, b: CREATED.id, data: { ...data, cells: [] } }), /Ninguém com primeira escolha nas duas\./);
  assert.match(crossingMarkup(surveys, { a: SITE.id, b: CREATED.id, error: "Não deu." }), /<p role="alert">Não deu\.<\/p><button[^>]*data-panel="cross">/);
});

const PEOPLE = {
  q: "",
  total: 2,
  nextCursor: null,
  rows: [
    { id: ANA, name: "Ana", handle: "ana_fotos", ageRange: "25-34", gender: "mulher", state: "SP", city: "São Paulo", surveys: 3, duels: 21, medianMs: 1800, lastResponseAt: "2026-12-05T17:30:00.000Z" },
    { id: BRUNO, name: "Bruno", handle: null, ageRange: "45-59", gender: "homem", state: "RJ", city: "Rio de Janeiro", surveys: 0, duels: 0, medianMs: null, lastResponseAt: null },
  ],
};

test("a lista de pessoas tem a busca, o total e uma linha que abre cada pessoa", () => {
  const markup = peopleMarkup(PEOPLE);
  assert.match(markup, /<form class="pn-search" data-panel="search" role="search">/);
  assert.match(markup, /<label class="ps-flabel" for="pn-q">Buscar por nome ou cidade<\/label>/);
  assert.match(markup, /<input class="ps-input" id="pn-q" name="q" type="search" autocomplete="off" enterkeyhint="search" maxlength="60" value="">/);
  assert.match(markup, /<p class="pn-summary" role="status">2 pessoas em dia<\/p>/);
  assert.deepEqual(texts(markup, /data-panel="open-person" data-id="([^"]+)"/g), [ANA, BRUNO]);
  assert.match(markup, /<b>Ana \(@ana_fotos\)<\/b><small>25 a 34 · Mulher · São Paulo \(SP\)<\/small>/);
  assert.match(markup, /3 pesquisas<small>21 duelos · 05\/12\/2026<\/small>/);
  assert.match(markup, /<b>Bruno<\/b><small>45 a 59 · Homem · Rio de Janeiro \(RJ\)<\/small>/);
  assert.match(markup, /0 pesquisas<small>0 duelos<\/small>/);
  assert.doesNotMatch(markup, /data-panel="people-more"/);
});

test("a lista de pessoas: mais páginas, busca, vazio, espera e falha", () => {
  assert.match(peopleMarkup({ ...PEOPLE, nextCursor: "1.2.3" }), /<button class="ps-btn ps-btn--ghost" type="button" data-panel="people-more">Mostrar mais<\/button>/);
  assert.match(peopleMarkup({ ...PEOPLE, nextCursor: "1.2.3", loading: true }), /data-panel="people-more" disabled>Carregando…<\/button>/);
  const searched = peopleMarkup({ ...PEOPLE, q: 'camp"inas', total: 1, rows: PEOPLE.rows.slice(0, 1) });
  assert.match(searched, /value="camp&quot;inas"/);
  assert.match(searched, /1 pessoa encontrada/);
  assert.match(peopleMarkup({ q: "zz", rows: [], total: 0 }), /Ninguém com esse nome ou cidade\./);
  assert.match(peopleMarkup({ q: "", rows: [], total: 0 }), /Ninguém em dia ainda\./);
  assert.match(peopleMarkup({ rows: [], loading: true }), /<p class="pn-wait" role="status">Carregando…<\/p>/);
  assert.match(peopleMarkup({ rows: [], error: "Não deu." }), /data-panel="people-retry">Tentar de novo/);
  // Falha ao pedir mais: a lista continua na tela, com o botão de tentar de novo embaixo.
  const failedMore = peopleMarkup({ ...PEOPLE, nextCursor: "1.2.3", error: "Não deu." });
  assert.deepEqual(texts(failedMore, /data-panel="open-person" data-id="([^"]+)"/g), [ANA, BRUNO]);
  assert.match(failedMore, /data-panel="people-more">Tentar de novo/);
  assert.doesNotThrow(() => peopleMarkup());
});

const PERSON = {
  person: { ...PEOPLE.rows[0], consentedAt: "2026-12-05T12:00:00.000Z", registeredAt: "2026-11-20T12:00:00.000Z", email: "nao-deve-aparecer", cpfHash: "nao-deve-aparecer" },
  surveys: [
    {
      survey: SITE,
      lastResponseAt: "2026-12-05T17:30:00.000Z",
      ranking: [{ cardId: "camiseta-onda", points: 3 }, { cardId: "camiseta-sol", points: 1 }],
      lots: [
        { round: 1, respondedAt: "2026-12-05T17:20:00.000Z", duels: [
          { cardIds: ["camiseta-onda", "camiseta-sol"], chosenId: "camiseta-onda", superLike: true, ms: 1234 },
          { cardIds: ["camiseta-lua", "camiseta-sol"], chosenId: "", superLike: false, ms: null },
        ] },
        { round: 2, respondedAt: "2026-12-05T17:30:00.000Z", duels: [{ cardIds: ["camiseta-lua", "camiseta-onda"], chosenId: "camiseta-onda", superLike: false, ms: 800 }] },
      ],
    },
    { survey: CREATED, lastResponseAt: "2026-12-01T12:00:00.000Z", ranking: [], lots: [{ round: 1, respondedAt: "2026-12-01T12:00:00.000Z", duels: [{ cardIds: ["f1", "f2", "f3", "f4"], chosenId: "f2", superLike: false, ms: null, final: true }] }] },
  ],
  taps: [{ from: { ...SITE, cardIds: undefined }, to: { ...CREATED, cardIds: undefined }, at: "2026-12-05T17:31:00.000Z" }],
};

test("a pessoa mostra o cabeçalho, a hora do aceite, a ordem dela, os duelos de cada lote e os toques", () => {
  const markup = personMarkup(PERSON, { labelerOf: (survey) => cardLabeler(survey, (id) => NAMES[id] || "") });
  assert.ok(markup.startsWith(backMarkup()));
  assert.match(backMarkup(), /data-panel="back-to-people">‹ Voltar<\/button>/);
  assert.match(markup, /<h2 class="pn-person-name" id="pn-person" tabindex="-1">Ana \(@ana_fotos\)<\/h2>/);
  const facts = Object.fromEntries([...markup.matchAll(/<div><dt>([^<]+)<\/dt><dd>([^<]*)<\/dd><\/div>/g)].map((match) => [match[1], match[2]]));
  assert.deepEqual(facts, {
    Idade: "25 a 34", "Gênero": "Mulher", Estado: "SP", Cidade: "São Paulo", Aceite: "05/12/2026 09:00", Cadastro: "20/11/2026 09:00",
    "Pesquisas respondidas": "3", Duelos: "21", "Mediana por duelo": "1,8 s", "Última resposta": "05/12/2026 14:30",
  });
  // A ordem da pessoa, com os pontos.
  assert.match(markup, /<ol class="pn-ranking"><li><span>Camiseta Onda<\/span><small>3 pontos<\/small><\/li><li><span>Camiseta Sol<\/span><small>1 ponto<\/small><\/li><\/ol>/);
  // Os duelos na ordem em que apareceram: a escolhida em negrito, o superlike, o tempo; quem pulou.
  assert.match(markup, /<h3 class="pn-h3">Lote 1 · 05\/12\/2026 14:20<\/h3>\s*<ol class="pn-duels"><li><span><b>Camiseta Onda<\/b> × Camiseta Sol<\/span><small>superlike · 1,2 s<\/small><\/li><li><span>Camiseta Lua × Camiseta Sol<\/span><small>pulou · sem tempo<\/small><\/li><\/ol>/);
  assert.match(markup, /<h3 class="pn-h3">Lote 2 · 05\/12\/2026 14:30<\/h3>\s*<ol class="pn-duels"><li><span>Camiseta Lua × <b>Camiseta Onda<\/b><\/span><small>0,8 s<\/small><\/li><\/ol>/);
  // A tela de quatro cartas de antes dos duelos também aparece, e a final é dita.
  assert.match(markup, /<li><span>Foto 1 × <b>Foto 2<\/b> × Foto 3 × f4<\/span><small>final · sem tempo<\/small><\/li>/);
  assert.match(markup, /Sem ordem: só pulou\./);
  assert.match(markup, /<b>Qual destas\?<\/b><small>saindo de Qual você usaria\?<\/small><\/span><span class="pn-line-side">05\/12\/2026 14:31<\/span>/);
  // Só o que a tela conhece aparece: um campo a mais na resposta não vira texto.
  assert.doesNotMatch(markup, /nao-deve-aparecer/);
});

test("pessoa que ainda não respondeu, e sem toques", () => {
  const markup = personMarkup({ person: { ...PEOPLE.rows[1], consentedAt: "2026-12-05T12:00:00.000Z", registeredAt: "2026-12-05T12:00:00.000Z" }, surveys: [], taps: [] });
  assert.match(markup, /Ainda não respondeu nenhuma pesquisa\./);
  assert.match(markup, /Nenhum toque em sugestão\./);
  assert.match(markup, /<dt>Última resposta<\/dt><dd>Ainda não respondeu<\/dd>/);
  assert.match(markup, /<dt>Mediana por duelo<\/dt><dd>sem tempo<\/dd>/);
  assert.doesNotThrow(() => personMarkup(undefined));
});

test("nome, cidade e título que vêm do servidor entram sempre como texto", () => {
  const hostile = { id: ANA, name: HOSTILE, handle: HOSTILE, ageRange: HOSTILE, gender: HOSTILE, state: HOSTILE, city: HOSTILE, surveys: 1, duels: 1, medianMs: 1, lastResponseAt: "2026-12-05T17:30:00.000Z" };
  const survey = { ...CREATED, name: HOSTILE, cardIds: [HOSTILE] };
  const all = [
    peopleMarkup({ q: HOSTILE, rows: [hostile], total: 1 }),
    personMarkup({ person: { ...hostile, consentedAt: HOSTILE, registeredAt: HOSTILE }, surveys: [{ survey, lastResponseAt: HOSTILE, ranking: [{ cardId: "x", points: 1 }], lots: [{ round: 1, respondedAt: HOSTILE, duels: [{ cardIds: [HOSTILE, "y"], chosenId: HOSTILE, superLike: false, ms: 1 }] }] }], taps: [{ from: survey, to: survey, at: HOSTILE }] }, { labelerOf: () => (id) => id }),
    groupsMarkup({ people: 1, groups: [{ cardId: HOSTILE, size: 1, next: [{ cardId: HOSTILE, people: 1 }], profile: { state: [{ key: HOSTILE, people: 1 }], ageRange: [{ key: HOSTILE, people: 1 }], gender: [{ key: HOSTILE, people: 1 }] }, names: [hostile], named: 1, unnamed: 0 }], againstCurrent: { rows: [{ ...hostile, compared: 1, withMajority: 1, share: 1 }], named: 1, unnamed: 0 } }),
    surveyMarkup({ ...READING, cards: [{ cardId: HOSTILE, inDuels: 1, chosen: 1, firstChoices: 1 }], cuts: { state: [{ key: HOSTILE, people: 1, cards: [{ cardId: HOSTILE, people: 1 }] }] }, slowestPairs: [{ cardIds: [HOSTILE, HOSTILE], seen: 3, timed: 3, medianMs: 1 }] }),
    crossingMarkup([survey], { a: survey.id, b: "x", data: { a: survey, b: survey, answeredBoth: 1, people: 1, cells: [{ a: HOSTILE, b: HOSTILE, people: 1 }] } }),
    surveyPickerMarkup([survey], survey.id, { id: HOSTILE, label: HOSTILE, action: HOSTILE, placeholder: HOSTILE }),
  ].join("\n");
  assert.doesNotMatch(all, /<img/);
  assert.doesNotMatch(all, /onerror="/);
  assert.ok(all.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
});

test("a tela do painel não guarda nada no aparelho e não põe a pessoa no endereço", () => {
  const strip = (source) => source.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const view = strip(readFileSync(new URL("./panel-view.js", import.meta.url), "utf8"));
  const page = strip(readFileSync(new URL("./panel-page.js", import.meta.url), "utf8"));
  for (const [name, source] of [["panel-view.js", view], ["panel-page.js", page]]) {
    assert.doesNotMatch(source, /localStorage|sessionStorage|safeStorage|indexedDB|document\.cookie|caches\.|serviceWorker/, name);
    // A página só lê a marca do aparelho (para escolher o aviso): não grava nem apaga.
    assert.doesNotMatch(source, /setPanelMark|clearPanelMark/, name);
  }
  assert.match(page, /^import \{ hasPanelMark \} from "\.\/panel-signal\.js";$/m);
  // Sem permissão: com conta Google e a marca, o aviso das 12 horas; senão, o de página que não existe.
  assert.match(page, /const closedPhase = \(\) => \(accountKind\(session\) === "google" && hasPanelMark\(\) \? "expired" : "missing"\);/);
  // Sem conta Google no aparelho o aviso é sempre o de página que não existe, e nada é pedido.
  assert.match(page, /if \(accountKind\(session\) !== "google"\) \{\s*state\.phase = "missing";/);
  // O histórico só ganha uma marca sem dado nenhum, e o endereço não muda.
  assert.deepEqual([...page.matchAll(/pushState\(([^)]*)\)/g)].map((match) => match[1]), ['{ panelPerson: true }, ""']);
  assert.doesNotMatch(page, /replaceState|location\.(?:href|search|hash|assign|replace)/);
  // A página só lê: nenhum pedido que grave.
  assert.doesNotMatch(page, /method:|gameRequest|requestJson\(/);
  assert.match(page, /const read = \(path\) => loadPanel\(path, session\);/);
});

test("a página do painel pede para não ser indexada e começa sem dizer o que é", () => {
  const html = readFileSync(new URL("../painel.html", import.meta.url), "utf8");
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /<title>PoliMatch<\/title>/);
  assert.doesNotMatch(html, /[Pp]ainel(?!\.html)(?!-page)/, "o HTML inicial não fala em painel");
  assert.match(html, /<h1 class="ps-title" id="ps-title" tabindex="-1">Carregando…<\/h1>/);
  const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  assert.doesNotMatch(sitemap, /painel/);
});

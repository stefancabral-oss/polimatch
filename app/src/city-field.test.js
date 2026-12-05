import test from "node:test";
import assert from "node:assert/strict";
import { citiesOfState, isCityOfState } from "../../shared/municipios.js";
import {
  CITY_HINTS,
  cityFieldMarkup,
  cityFieldStatus,
  cityOptionsMarkup,
  loadCityLists,
  mountCityField,
  nextActive,
  settleCity,
} from "./city-field.js";

// O campo da cidade (ICM 88, #377). Aqui ficam a marcação e as regras que não
// dependem da tela; o toque, o teclado e a lista aberta são conferidos nas
// suítes E2E.

const SP = citiesOfState("SP");
const inputOf = (markup) => markup.match(/<input [^>]*>/)[0];

test("o campo fica parado sem estado, avisa enquanto a lista chega e libera quando ela chega", () => {
  assert.equal(cityFieldStatus(), "idle");
  assert.equal(cityFieldStatus({ state: "", loaded: true }), "idle");
  assert.equal(cityFieldStatus({ state: "SP" }), "loading");
  assert.equal(cityFieldStatus({ state: "SP", loaded: true }), "ready");
  assert.equal(cityFieldStatus({ state: "SP", failed: true }), "failed");
  // Uma lista que chegou vale mais que uma falha antiga.
  assert.equal(cityFieldStatus({ state: "SP", loaded: true, failed: true }), "ready");
});

test("a marcação é a de uma caixa de combinação com a lista embaixo", () => {
  const markup = cityFieldMarkup({ status: "ready", cityText: "São Paulo" });
  assert.match(markup, /^<div class="ps-field ps-city" data-city-field data-status="ready">/);
  assert.match(markup, /<label class="ps-flabel" for="ps-city">Cidade<\/label>/);
  const input = inputOf(markup);
  for (const piece of [
    'class="ps-input"', 'id="ps-city"', 'name="city"', 'type="text"', 'role="combobox"', 'aria-autocomplete="list"',
    'aria-expanded="false"', 'aria-controls="ps-city-list"', 'aria-required="true"', 'autocomplete="off"',
    'placeholder="Digite o começo do nome"', 'value="São Paulo"',
  ]) assert.ok(input.includes(piece), piece);
  assert.doesNotMatch(input, /disabled|aria-busy|aria-invalid|aria-describedby/);
  // A lista vem depois da caixa, dentro do mesmo bloco, e nasce fechada.
  assert.match(markup, /<div class="ps-combo">\s*<input [^>]*>\s*<ul class="ps-city-list" id="ps-city-list" role="listbox" aria-label="Cidades" hidden><\/ul>\s*<\/div>/);
  // A linha de aviso fica sempre na tela, vazia: quando o aviso aparece, nada embaixo dele muda de lugar.
  assert.match(markup, /<p class="ps-city-hint" id="ps-city-hint" role="status"><\/p>/);
  assert.doesNotMatch(markup, /ps-city-hint[^>]*hidden/);
});

test("parado, o campo diz por quê e não mostra o que estava escrito", () => {
  const idle = inputOf(cityFieldMarkup({ status: "idle", cityText: "São Paulo" }));
  assert.match(idle, / placeholder="Escolha o estado primeiro" disabled value="">$/);
  const loading = inputOf(cityFieldMarkup({ status: "loading", cityText: "São Paulo" }));
  assert.match(loading, / placeholder="Carregando cidades…" aria-busy="true" disabled value="">$/);
  const failed = cityFieldMarkup({ status: "failed" });
  assert.match(inputOf(failed), / placeholder="Lista de cidades indisponível" disabled value="">$/);
  assert.ok(failed.includes(`<p class="ps-city-hint" id="ps-city-hint" role="status">${CITY_HINTS.failed} <button class="ps-link" data-action="city-retry" type="button">Tentar de novo</button></p>`));
  // Um estado que a marcação não conhece vale como parado.
  assert.match(inputOf(cityFieldMarkup({ status: "outro" })), / placeholder="Escolha o estado primeiro" disabled value="">$/);
});

test("o campo citado pela recusa aponta para o aviso da tela", () => {
  assert.match(inputOf(cityFieldMarkup({ status: "ready", invalid: true })), / aria-invalid="true" aria-describedby="ps-notice" value="">$/);
});

test("o que a pessoa digitou nunca entra como marcação", () => {
  const markup = cityFieldMarkup({ status: "ready", cityText: '"><img src=x onerror=alert(1)>' });
  assert.doesNotMatch(markup, /<img/);
  assert.ok(markup.includes('value="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"'));
  assert.doesNotMatch(cityFieldMarkup({ status: '"><b>' }), /<b>/);
  assert.doesNotMatch(cityOptionsMarkup([{ code: '"><b>', name: "<i>x</i>" }]), /<b>|<i>/);
});

test("as sugestões levam o código do município, e só a ativa fica marcada", () => {
  const options = [{ code: 3550308, name: "São Paulo" }, { code: 3548500, name: "Santos" }];
  assert.equal(
    cityOptionsMarkup(options, 1),
    '<li class="ps-city-option" id="ps-city-list-0" role="option" data-city="3550308" aria-selected="false">São Paulo</li>'
    + '<li class="ps-city-option" id="ps-city-list-1" role="option" data-city="3548500" aria-selected="true">Santos</li>',
  );
  assert.equal((cityOptionsMarkup(options).match(/aria-selected="true"/g) || []).length, 0);
  assert.equal(cityOptionsMarkup([]), "");
});

test("as setas andam pela lista e dão a volta; Home e End vão às pontas", () => {
  assert.equal(nextActive(0, 3, "ArrowDown"), 1);
  assert.equal(nextActive(2, 3, "ArrowDown"), 0);
  assert.equal(nextActive(-1, 3, "ArrowDown"), 0);
  assert.equal(nextActive(1, 3, "ArrowUp"), 0);
  assert.equal(nextActive(0, 3, "ArrowUp"), 2);
  assert.equal(nextActive(-1, 3, "ArrowUp"), 2);
  assert.equal(nextActive(1, 3, "Home"), 0);
  assert.equal(nextActive(1, 3, "End"), 2);
  assert.equal(nextActive(1, 3, "Tab"), 1, "outra tecla não mexe");
  assert.equal(nextActive(0, 1, "ArrowDown"), 0);
  for (const count of [0, -1, 1.5, undefined]) assert.equal(nextActive(0, count, "ArrowDown"), -1);
});

test("sair do campo: a cidade escolhida fica; o nome escrito por inteiro vale; outro texto não vira cidade", () => {
  assert.deepEqual(settleCity(SP, { city: 3550308, cityText: "São Paulo" }), { city: 3550308, cityText: "São Paulo", hint: "" });
  // Escrito por inteiro, com ou sem acento e em qualquer caixa: vale, e o nome fica como na lista.
  for (const typed of ["São Paulo", "sao paulo", "SAO PAULO", "  são   paulo "]) {
    assert.deepEqual(settleCity(SP, { city: null, cityText: typed }), { city: 3550308, cityText: "São Paulo", hint: "" }, typed);
  }
  // Só o começo do nome, ou um nome que não é do estado: fica o texto, sem cidade, com o aviso.
  for (const typed of ["sao pau", "Rio de Janeiro", "xyz"]) {
    assert.deepEqual(settleCity(SP, { city: null, cityText: typed }), { city: null, cityText: typed, hint: CITY_HINTS.pick }, typed);
  }
  // Campo vazio, ou só com espaços: nada escolhido e nenhum aviso.
  assert.deepEqual(settleCity(SP, { city: null, cityText: "" }), { city: null, cityText: "", hint: "" });
  assert.deepEqual(settleCity(SP, { city: null, cityText: "   " }), { city: null, cityText: "", hint: "" });
  assert.deepEqual(settleCity(SP, {}), { city: null, cityText: "", hint: "" });
  // Sem lista, nenhum texto vira cidade.
  assert.deepEqual(settleCity([], { city: null, cityText: "São Paulo" }), { city: null, cityText: "São Paulo", hint: CITY_HINTS.pick });
});

// O campo ligado a uma página de mentira, sem tela: a chegada da lista, a
// falha, a nova tentativa e o acerto do que ficou escrito.
function harness({ form = { state: "SP", city: null, cityText: "" }, load } = {}) {
  const handlers = {};
  const state = { form: { ...form }, loads: 0 };
  const field = mountCityField({
    root: { addEventListener: (type, handler) => { (handlers[type] ||= []).push(handler); }, querySelector: () => null },
    enabled: () => true,
    read: () => state.form,
    write: (patch) => { state.form = { ...state.form, ...patch }; },
    load: () => {
      state.loads += 1;
      return load(state.loads);
    },
  });
  return { field, state, handlers };
}
const MODULE = Object.freeze({ citiesOfState, isCityOfState });

test("a lista só é pedida quando há estado, uma vez, e o campo passa de carregando a pronto", async () => {
  const { field, state } = harness({ form: { state: "", city: null, cityText: "" }, load: async () => MODULE });
  assert.equal(field.status(), "idle");
  await field.ensure();
  assert.equal(state.loads, 0, "sem estado, nada é baixado");
  assert.equal(field.isCityOfState("SP", 3550308), false, "antes da lista, nenhuma cidade vale");
  state.form = { ...state.form, state: "SP" };
  assert.equal(field.status(), "loading");
  const first = field.ensure();
  const second = field.ensure();
  await Promise.all([first, second]);
  assert.equal(state.loads, 1, "dois pedidos ao mesmo tempo baixam uma vez só");
  assert.equal(field.status(), "ready");
  assert.equal(field.status("RJ"), "ready");
  assert.equal(field.status(""), "idle");
  assert.equal(field.isCityOfState("SP", 3550308), true);
  assert.equal(field.isCityOfState("SP", 3304557), false);
  await field.ensure();
  assert.equal(state.loads, 1, "com a lista na memória, não baixa de novo");
});

test("a lista que não chega fica como falha no campo, e a nova tentativa baixa de novo", async () => {
  const { field, state } = harness({
    load: async (attempt) => {
      if (attempt === 1) throw new Error("rede");
      return MODULE;
    },
  });
  await field.ensure();
  assert.equal(field.status(), "failed");
  assert.equal(field.isCityOfState("SP", 3550308), false);
  // Redesenhar o formulário com a falha na tela não pede a lista outra vez.
  await field.ensure();
  await field.ensure({});
  await field.ensure({ again: false });
  assert.equal(state.loads, 1);
  assert.equal(field.status(), "failed");
  // Quem tenta de novo é a pessoa: a falha não fica gravada para sempre.
  await field.ensure({ again: true });
  assert.equal(state.loads, 2);
  assert.equal(field.status(), "ready");
  assert.equal(field.isCityOfState("SP", 3550308), true);
});

test("uma lista sem as duas perguntas conta como falha", async () => {
  for (const broken of [null, {}, { citiesOfState }, { isCityOfState }]) {
    const { field } = harness({ load: async () => broken });
    await field.ensure();
    assert.equal(field.status(), "failed", JSON.stringify(Object.keys(broken || {})));
  }
});

test("antes do envio, o nome escrito por inteiro vira a cidade; o resto fica sem cidade", async () => {
  const typed = harness({ form: { state: "SP", city: null, cityText: "sao paulo" }, load: async () => MODULE });
  // Sem a lista, nada muda.
  assert.deepEqual(typed.field.settle(), { state: "SP", city: null, cityText: "sao paulo" });
  await typed.field.ensure();
  assert.deepEqual(typed.field.settle(), { state: "SP", city: 3550308, cityText: "São Paulo" });
  const partial = harness({ form: { state: "SP", city: null, cityText: "sao pau" }, load: async () => MODULE });
  await partial.field.ensure();
  assert.deepEqual(partial.field.settle(), { state: "SP", city: null, cityText: "sao pau" });
  // O nome é conferido contra o estado do formulário: o de outro estado não vale.
  const other = harness({ form: { state: "RJ", city: null, cityText: "sao paulo" }, load: async () => MODULE });
  await other.field.ensure();
  assert.equal(other.field.settle().city, null);
});

// O arquivo de municípios baixado com `fetch` ------------------------------------

const SMALL = { total: 3, states: { AA: [[1000001, "Alfa"], [1000002, "Beta"]], BB: [[2000001, "Gama"]] } };
const answer = (body, { ok = true, status = 200 } = {}) => ({ ok, status, json: async () => body });

test("o arquivo de municípios é pedido pelo endereço recebido e vira as duas perguntas da lista", async () => {
  const calls = [];
  const lists = await loadCityLists("./assets/municipios-data-abc.json", async (...args) => {
    calls.push(args);
    return answer(SMALL);
  });
  assert.deepEqual(calls, [["./assets/municipios-data-abc.json"]], "um pedido só, sem nada além do endereço");
  assert.deepEqual(lists.citiesOfState("AA"), [{ code: 1000001, name: "Alfa" }, { code: 1000002, name: "Beta" }]);
  assert.equal(lists.isCityOfState("BB", 2000001), true);
  assert.equal(lists.isCityOfState("AA", 2000001), false);
});

test("resposta de erro, outra página no lugar do arquivo ou lista pela metade contam como falha", async () => {
  // O servidor respondeu erro: o corpo nem é lido.
  for (const status of [404, 500, 503]) {
    await assert.rejects(loadCityLists("x", async () => ({ ok: false, status, json: async () => { throw new Error("não devia ler"); } })), /resposta/);
  }
  // A rede caiu.
  await assert.rejects(loadCityLists("x", async () => { throw new TypeError("Failed to fetch"); }), /Failed to fetch/);
  await assert.rejects(loadCityLists("x", async () => undefined), /resposta/);
  // Veio uma página no lugar do arquivo: o corpo não é JSON.
  await assert.rejects(loadCityLists("x", async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected token <"); } })), SyntaxError);
  // Veio JSON, mas não é a lista, ou ela não está inteira.
  for (const body of [null, {}, [], { states: {} }, { total: 5, states: SMALL.states }, { total: 1, states: { AA: [[1000001]] } }]) {
    await assert.rejects(loadCityLists("x", async () => answer(body)), /lista de municípios/, JSON.stringify(body));
  }
});

test("o campo ligado ao arquivo baixado: a falha aparece no campo e a nova tentativa busca de novo", async () => {
  const requests = [];
  const { field } = harness({
    form: { state: "AA", city: null, cityText: "beta" },
    load: () => loadCityLists("./assets/municipios-data-abc.json", async (url) => {
      requests.push(url);
      return requests.length === 1 ? answer(null, { ok: false, status: 503 }) : answer(SMALL);
    }),
  });
  await field.ensure();
  assert.equal(field.status(), "failed");
  await field.ensure({ again: true });
  assert.equal(requests.length, 2, "cada tentativa é um pedido novo à rede");
  assert.equal(field.status(), "ready");
  assert.deepEqual(field.settle(), { state: "AA", city: 1000002, cityText: "Beta" });
});

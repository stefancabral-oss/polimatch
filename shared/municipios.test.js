import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CITY_SUGGESTIONS_MAX, cityByName, cityKey, searchCities } from "./city-search.js";
import { municipiosIndex } from "./municipios-index.js";
import { MUNICIPIOS_READ_AT, MUNICIPIOS_SOURCE, citiesOfState, isCityOfState } from "./municipios.js";
import { STATES } from "./registration.js";
import { dataText, groupMunicipios } from "./scripts/build-municipios.mjs";

// Lista de municípios do IBGE e busca de cidade (ICM 88, #377). Os nomes
// daqui são nomes de lugar, públicos.

// O arquivo de dados como está no repositório: o texto, e o que ele diz.
const DATA_TEXT = readFileSync(new URL("./municipios-data.json", import.meta.url), "utf8");
const DATA = JSON.parse(DATA_TEXT);
const MUNICIPIOS = DATA.states;
const names = (list) => list.map((city) => city.name);

test("a lista tem os 27 estados e pelo menos 5.570 municípios, com a fonte e o dia da leitura", () => {
  assert.deepEqual(Object.keys(MUNICIPIOS).sort(), [...STATES].sort());
  const total = Object.values(MUNICIPIOS).reduce((sum, list) => sum + list.length, 0);
  assert.ok(total >= 5570, `${total} municípios`);
  // O número que a fonte deu no dia da leitura.
  assert.equal(total, 5571);
  assert.equal(MUNICIPIOS_SOURCE, "https://servicodados.ibge.gov.br/api/v1/localidades/municipios");
  assert.match(MUNICIPIOS_READ_AT, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(MUNICIPIOS_READ_AT, "2026-12-05");
  // O arquivo só tem o que o roteiro escreve, e o total que ele declara é o que ele traz.
  assert.deepEqual(Object.keys(DATA), ["about", "source", "readAt", "total", "states"]);
  assert.equal(DATA.total, total);
  assert.equal(DATA.source, MUNICIPIOS_SOURCE);
  assert.equal(DATA.readAt, MUNICIPIOS_READ_AT);
});

test("cada município tem código de 7 dígitos, único, e nome; cada estado vem por ordem de nome", () => {
  const seen = new Set();
  for (const [state, list] of Object.entries(MUNICIPIOS)) {
    assert.ok(list.length > 0, state);
    const keys = [];
    for (const entry of list) {
      assert.equal(entry.length, 2, state);
      const [code, name] = entry;
      assert.ok(Number.isInteger(code) && /^[1-5]\d{6}$/.test(String(code)), `${state} ${code}`);
      assert.ok(typeof name === "string" && name.trim() === name && name.length > 1, `${state} ${code}`);
      assert.ok(!seen.has(code), `código repetido: ${code}`);
      seen.add(code);
      keys.push(cityKey(name));
    }
    // Nenhum nome repetido no mesmo estado, nem só com acento diferente: a
    // pessoa escolhe pelo nome.
    assert.equal(new Set(keys).size, keys.length, state);
    assert.deepEqual(keys, [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), `${state} fora de ordem`);
    // Os dois primeiros dígitos do código são os do estado: iguais na lista inteira dele.
    assert.equal(new Set(list.map(([code]) => String(code).slice(0, 2))).size, 1, state);
  }
});

test("capitais e casos conhecidos estão no estado certo", () => {
  const cases = [
    ["SP", 3550308, "São Paulo"],
    ["RJ", 3304557, "Rio de Janeiro"],
    ["DF", 5300108, "Brasília"],
    ["AM", 1302603, "Manaus"],
    ["RS", 4314902, "Porto Alegre"],
    ["BA", 2927408, "Salvador"],
    ["RO", 1100015, "Alta Floresta D'Oeste"],
  ];
  for (const [state, code, name] of cases) {
    assert.deepEqual(citiesOfState(state).find((city) => city.code === code), { code, name }, name);
    assert.equal(isCityOfState(state, code), true, name);
  }
  assert.deepEqual(citiesOfState("DF"), [{ code: 5300108, name: "Brasília" }]);
});

test("citiesOfState devolve `{ code, name }` em ordem alfabética, sem deixar mudar a lista", () => {
  const sp = citiesOfState("SP");
  assert.equal(sp.length, MUNICIPIOS.SP.length);
  assert.deepEqual(Object.keys(sp[0]), ["code", "name"]);
  assert.equal(sp[0].name, "Adamantina");
  assert.equal(sp.at(-1).name, "Zacarias");
  assert.equal(citiesOfState("SP"), sp, "a mesma lista a cada chamada");
  assert.ok(Object.isFrozen(sp) && Object.isFrozen(sp[0]));
  // Acento não muda a ordem: "Águas…" fica entre os nomes com "Agu…".
  const aguas = names(sp).indexOf("Águas da Prata");
  assert.ok(aguas > names(sp).indexOf("Aguaí") && aguas < names(sp).indexOf("Agudos"));
  for (const state of [undefined, null, "", "sp", "XX", 35, ["SP"], "toString", "__proto__"]) {
    assert.deepEqual(citiesOfState(state), [], String(state));
  }
});

test("isCityOfState só aceita o código inteiro de um município daquele estado", () => {
  assert.equal(isCityOfState("SP", 3550308), true);
  assert.equal(isCityOfState("RJ", 3550308), false, "cidade de outro estado");
  assert.equal(isCityOfState("SP", 3304557), false);
  assert.equal(isCityOfState("SP", 3599999), false, "código que não existe");
  for (const code of ["3550308", 3550308.5, null, undefined, NaN, Infinity, [3550308], { code: 3550308 }, true, 0, -3550308]) {
    assert.equal(isCityOfState("SP", code), false, String(code));
  }
  for (const state of [undefined, null, "", "sp", "XX", 35, "toString"]) {
    assert.equal(isCityOfState(state, 3550308), false, String(state));
  }
  // Cada código vale em um estado só.
  for (const state of STATES) {
    for (const { code } of citiesOfState(state).slice(0, 3)) {
      assert.deepEqual(STATES.filter((other) => isCityOfState(other, code)), [state]);
    }
  }
});

test("a chave de busca tira acento, maiúscula, apóstrofo e hífen", () => {
  assert.equal(cityKey("São João d'Aliança"), "sao joao dalianca");
  assert.equal(cityKey("  SÃO   PAULO "), "sao paulo");
  assert.equal(cityKey("Ji-Paraná"), "ji parana");
  assert.equal(cityKey("Alta Floresta D’Oeste"), "alta floresta doeste");
  assert.equal(cityKey("Embu-Guaçu"), "embu guacu");
  for (const value of [undefined, null, 7, ["x"], {}]) assert.equal(cityKey(value), "");
});

test("a busca acha pelo começo de qualquer palavra, com e sem acento, com maiúscula ou minúscula", () => {
  const sp = citiesOfState("SP");
  assert.equal(names(searchCities(sp, "sao pau"))[0], "São Paulo");
  assert.deepEqual(names(searchCities(sp, "SÃO PAULO")), ["São Paulo"]);
  assert.deepEqual(names(searchCities(sp, "são paulo")), ["São Paulo"]);
  assert.deepEqual(names(searchCities(sp, "campinas")), ["Campinas"]);
  // Começo de outra palavra do nome.
  assert.ok(names(searchCities(sp, "preto")).includes("Ribeirão Preto"));
  assert.ok(names(searchCities(sp, "guacu")).includes("Embu-Guaçu"), "a palavra depois do hífen");
  // Meio de palavra não vale.
  assert.deepEqual(searchCities(sp, "ampinas"), []);
  assert.deepEqual(searchCities(sp, "zzz"), []);
  // Apóstrofo: digitado ou não.
  const ro = citiesOfState("RO");
  for (const typed of ["alta floresta d'o", "alta floresta do", "Alta Floresta D’Oeste", "doeste"]) {
    assert.ok(names(searchCities(ro, typed)).includes("Alta Floresta D'Oeste"), typed);
  }
});

test("\"d\" sozinho antes de outra palavra vale o apóstrofo: as três grafias acham Olho d'Água", () => {
  const al = citiesOfState("AL");
  const olhos = ["Olho d'Água das Flores", "Olho d'Água do Casado", "Olho d'Água Grande"];
  for (const typed of ["olho d agua", "olho dagua", "olho d'agua", "Olho d’Água", "OLHO D AGUA", "olho  d   agua"]) {
    assert.deepEqual(names(searchCities(al, typed)), olhos, typed);
  }
  // Enquanto a pessoa ainda digita, com e sem o espaço depois do "d".
  for (const typed of ["olho d", "olho d ", "olho d a", "olho da"]) assert.deepEqual(names(searchCities(al, typed)), olhos, typed);
  assert.deepEqual(names(searchCities(al, "olho d agua do")), ["Olho d'Água do Casado"]);
  // O nome inteiro escrito com o espaço vale como escolha.
  for (const typed of ["olho d agua grande", "olho dagua grande", "olho d'agua grande"]) {
    assert.equal(cityByName(al, typed)?.name, "Olho d'Água Grande", typed);
  }
  assert.equal(cityByName(al, "olho d agua"), null, "um pedaço do nome continua sem valer");
  // Em outros estados, com o "d" no meio e depois de hífen.
  assert.deepEqual(names(searchCities(citiesOfState("GO"), "sao joao d alianca")), ["São João d'Aliança"]);
  assert.deepEqual(names(searchCities(citiesOfState("MG"), "olhos d agua")), ["Olhos-d'Água"]);
  assert.deepEqual(names(searchCities(citiesOfState("RO"), "alta floresta d oeste")), ["Alta Floresta D'Oeste"]);
});

test("o acerto do \"d\" não muda o que as outras buscas acham, nem a ordem, nem o limite", () => {
  // A busca como era antes do acerto: a mesma chave dos dois lados.
  const plain = (cities, typed, limit = CITY_SUGGESTIONS_MAX) => {
    const wanted = cityKey(typed);
    if (!wanted) return cities.length <= limit ? [...cities] : [];
    const at = (key) => {
      for (let index = key.indexOf(wanted); index !== -1; index = key.indexOf(wanted, index + 1)) {
        if (index === 0 || key[index - 1] === " ") return index;
      }
      return -1;
    };
    const first = cities.filter((city) => at(cityKey(city.name)) === 0);
    const later = cities.filter((city) => at(cityKey(city.name)) > 0);
    return [...first, ...later].slice(0, limit);
  };
  const typedList = ["d", "d'", "da", "de", "do", "dagua", "olho", "olho d", "agua", "a", "s", "sao", "santa", "rio d", "nova d", "ji-parana", "d oeste x", "sant ana", "santana", "sant'ana", "e", "do d"];
  for (const uf of ["AL", "GO", "MG", "RO", "RS", "SP", "DF"]) {
    const cities = citiesOfState(uf);
    for (const typed of typedList) {
      const before = plain(cities, typed);
      const now = searchCities(cities, typed);
      // Só pode mudar o que antes não achava nada.
      if (before.length) assert.deepEqual(names(now), names(before), `${uf}: ${typed}`);
    }
    assert.deepEqual(names(searchCities(cities, "s", 50)), names(plain(cities, "s", 50)), uf);
  }
  // Nenhum nome tem a palavra "d" sozinha: é isso que garante o que está acima.
  for (const uf of STATES) {
    for (const city of citiesOfState(uf)) assert.ok(!cityKey(city.name).split(" ").includes("d"), city.name);
  }
});

test("a busca devolve no máximo oito, primeiro as que começam pelo que foi digitado", () => {
  const sp = citiesOfState("SP");
  assert.equal(CITY_SUGGESTIONS_MAX, 8);
  const found = searchCities(sp, "s");
  assert.equal(found.length, 8);
  assert.ok(names(found).every((name) => cityKey(name).startsWith("s")), "com tantas que começam por S, só elas entram");
  // "santo": as que começam por "Santo…" vêm antes de "Espírito Santo do Pinhal".
  const santo = names(searchCities(sp, "santo", 50));
  const starts = santo.map((name) => cityKey(name).startsWith("santo"));
  assert.ok(starts.includes(true) && starts.includes(false));
  assert.equal(starts.lastIndexOf(true) < starts.indexOf(false), true);
  assert.equal(searchCities(sp, "santo", 3).length, 3);
  // Em cada grupo, a ordem da lista (alfabética).
  const first = santo.filter((_, index) => starts[index]);
  assert.deepEqual(first, [...first].sort((a, b) => (cityKey(a) < cityKey(b) ? -1 : 1)));
});

test("sem nada digitado a lista só aparece se couber inteira", () => {
  assert.deepEqual(names(searchCities(citiesOfState("DF"), "")), ["Brasília"]);
  assert.deepEqual(searchCities(citiesOfState("SP"), ""), []);
  assert.deepEqual(searchCities(citiesOfState("SP"), "   "), []);
  assert.deepEqual(searchCities(citiesOfState("RR"), ""), [], "quinze cidades não cabem em oito");
  for (const list of [undefined, null, "SP", {}]) assert.deepEqual(searchCities(list, "sao"), []);
  assert.deepEqual(searchCities(citiesOfState("SP"), "sao", 0), []);
});

test("o nome inteiro, com ou sem acento, acha a cidade; um pedaço do nome, não", () => {
  const sp = citiesOfState("SP");
  assert.deepEqual(cityByName(sp, "sao paulo"), { code: 3550308, name: "São Paulo" });
  assert.deepEqual(cityByName(sp, "  SÃO PAULO "), { code: 3550308, name: "São Paulo" });
  assert.equal(cityByName(sp, "sao pau"), null);
  assert.equal(cityByName(sp, ""), null);
  assert.equal(cityByName(sp, "Rio de Janeiro"), null, "cidade de outro estado");
  assert.equal(cityByName(null, "sao paulo"), null);
});

// O roteiro que gera o arquivo de dados ---------------------------------------

const ibge = (id, nome, sigla, { novo = false } = {}) => (novo
  ? { id, nome, microrregiao: null, "regiao-imediata": { "regiao-intermediaria": { UF: { sigla } } } }
  : { id, nome, microrregiao: { mesorregiao: { UF: { sigla } } } });
// Um município por estado, com um código de mentira no formato certo.
const oneEach = () => STATES.map((uf, index) => ibge(1000000 + index, `Cidade ${uf}`, uf));

test("o roteiro agrupa por estado, ordena por nome e lê o estado pelos dois caminhos da resposta", () => {
  const raw = [
    ...oneEach().filter((item) => item.nome !== "Cidade SP"),
    ibge(3500002, "Zeta", "SP"),
    ibge(3500001, "Água Nova", "SP", { novo: true }),
    ibge(3500003, "Alfa", "SP"),
  ];
  const grouped = groupMunicipios(raw);
  assert.deepEqual(Object.keys(grouped), [...STATES].sort());
  assert.deepEqual(grouped.SP, [[3500001, "Água Nova"], [3500003, "Alfa"], [3500002, "Zeta"]]);
  const text = dataText(grouped, "2026-12-05");
  // Uma linha por estado: uma troca na lista muda uma linha só.
  assert.match(text, /^ {4}"SP": \[\[3500001,"Água Nova"\],\[3500003,"Alfa"\],\[3500002,"Zeta"\]\],$/m);
  assert.ok(text.endsWith("\n"));
  const data = JSON.parse(text);
  assert.deepEqual(Object.keys(data), ["about", "source", "readAt", "total", "states"]);
  assert.equal(data.source, "https://servicodados.ibge.gov.br/api/v1/localidades/municipios");
  assert.equal(data.readAt, "2026-12-05");
  assert.equal(data.total, 29);
  assert.deepEqual(data.states, grouped);
  // O que o roteiro escreve é o que as duas perguntas leem.
  const index = municipiosIndex(data);
  assert.deepEqual(index.citiesOfState("SP").map((city) => city.name), ["Água Nova", "Alfa", "Zeta"]);
  assert.equal(index.isCityOfState("SP", 3500001), true);
  assert.equal(index.isCityOfState("RJ", 3500001), false);
});

test("o roteiro para em lista vazia, estado faltando, código torto ou repetido e nome repetido", () => {
  assert.throws(() => groupMunicipios([]), /vazia/);
  assert.throws(() => groupMunicipios(null), /vazia/);
  assert.throws(() => groupMunicipios(oneEach().slice(1)), /estado sem município/);
  assert.throws(() => groupMunicipios([...oneEach(), ibge(123, "Curta", "SP")]), /fora do formato/);
  assert.throws(() => groupMunicipios([...oneEach(), ibge(1000000, "Outra", "SP")]), /repetido/);
  assert.throws(() => groupMunicipios([...oneEach(), ibge(3500009, "", "SP")]), /sem nome/);
  assert.throws(() => groupMunicipios([...oneEach(), ibge(3500009, "Perdida", "ZZ")]), /estado desconhecido/);
  assert.throws(() => groupMunicipios([...oneEach(), { id: 3500009, nome: "Sem Estado" }]), /estado desconhecido/);
  assert.throws(() => groupMunicipios([...oneEach(), ibge(3500009, "CIDADE SP", "SP")]), /mesmo nome/);
});

test("o arquivo de dados é o que o roteiro escreve a partir da própria lista", () => {
  // Refeito a partir do que está no arquivo: prova que ele saiu do roteiro,
  // na ordem do roteiro, e que não foi mexido à mão depois.
  const raw = Object.entries(MUNICIPIOS).flatMap(([uf, list]) => list.map(([id, nome]) => ibge(id, nome, uf)));
  const grouped = groupMunicipios(raw.reverse());
  assert.deepEqual(grouped, MUNICIPIOS);
  assert.equal(dataText(grouped, DATA.readAt), DATA_TEXT, "o arquivo, letra por letra");
});

// As duas perguntas montadas sobre um arquivo qualquer -------------------------

test("as duas perguntas valem para o arquivo que receberem, e não deixam mudar o que devolvem", () => {
  const index = municipiosIndex({ total: 3, states: { AA: [[1000001, "Alfa"], [1000002, "Beta"]], BB: [[2000001, "Gama"]] } });
  assert.ok(Object.isFrozen(index));
  assert.deepEqual(index.citiesOfState("AA"), [{ code: 1000001, name: "Alfa" }, { code: 1000002, name: "Beta" }]);
  assert.equal(index.citiesOfState("AA"), index.citiesOfState("AA"), "a mesma lista a cada chamada");
  assert.ok(Object.isFrozen(index.citiesOfState("AA")) && Object.isFrozen(index.citiesOfState("AA")[0]));
  assert.deepEqual(index.citiesOfState("CC"), []);
  assert.equal(index.isCityOfState("AA", 1000002), true);
  assert.equal(index.isCityOfState("BB", 1000002), false);
  assert.equal(index.isCityOfState("AA", "1000002"), false);
  // O arquivo inteiro do repositório dá as mesmas respostas do módulo do servidor.
  const full = municipiosIndex(DATA);
  for (const state of STATES) assert.deepEqual(full.citiesOfState(state), citiesOfState(state), state);
  assert.equal(full.isCityOfState("SP", 3550308), true);
});

test("um arquivo em outro formato, vazio ou com o total errado não vira lista", () => {
  const broken = [
    undefined, null, "texto", 7, [], {},
    { total: 0, states: {} },
    { total: 1, states: [] },
    { total: 1, states: "AA" },
    { total: 1, states: { AA: [] } },
    { total: 1, states: { AA: "Alfa" } },
    { total: 1, states: { AA: [[1000001]] } },
    { total: 1, states: { AA: [["1000001", "Alfa"]] } },
    { total: 1, states: { AA: [[1000001, ""]] } },
    { total: 1, states: { AA: [[1000001, 7]] } },
    { total: 1, states: { AA: [[1000001.5, "Alfa"]] } },
    { total: 1, states: { AA: [[1000001, "Alfa", "sobra"]] } },
    { total: 1, states: { AA: [{ code: 1000001, name: "Alfa" }] } },
    { total: 1, states: { AA: [[1000001, "Alfa"]], BB: null } },
    // O total declarado não bate com o que veio: lista pela metade.
    { total: 2, states: { AA: [[1000001, "Alfa"]] } },
    { states: { AA: [[1000001, "Alfa"]] } },
    { total: "1", states: { AA: [[1000001, "Alfa"]] } },
  ];
  for (const data of broken) assert.throws(() => municipiosIndex(data), /lista de municípios/, JSON.stringify(data));
});

import assert from "node:assert/strict";
import test from "node:test";
import { OVERALL_PEOPLE_BLOCK, definePhotoSurvey, personalRanking, roundPairKeys } from "./photo-survey.js";
import {
  SMALL_CUT_MIN,
  againstCurrent,
  firstChoice,
  firstChoiceCrossing,
  firstChoiceGroups,
  lotPairs,
  lotScreens,
  lotTotals,
  median,
  surveyReading,
} from "./panel-analysis.js";

// Pesquisas de teste, com cartas de uma letra. Nenhuma pessoa de verdade.
const DUELS = definePhotoSurvey({ id: "teste-duelos", subject: "Teste", question: "Qual?", cardIds: ["a", "b", "c", "d", "e", "f"], drawSize: 6, groupSize: 2 });
const OTHER = definePhotoSurvey({ id: "teste-outra", subject: "Teste", question: "E aqui?", cardIds: ["x", "y", "z", "w"], drawSize: 4, groupSize: 2 });
const LEGACY = definePhotoSurvey({ id: "teste-antiga", subject: "Teste", question: "Qual?", cardIds: ["a", "b", "c", "d", "e", "f", "g", "h"], drawSize: 8, groupSize: 4 });

// Um lote de duelos: as duplas na ordem, a escolhida de cada uma ("" pula).
const lot = (pairs, picks, { superIds = [], duelMs = [], round = 1, at = 0 } = {}) => ({
  round, respondedAt: at, shownIds: pairs.flat(), pickIds: picks, championId: "", superIds, duelMs,
});
const ABCDEF = [["a", "b"], ["c", "d"], ["e", "f"]];
const person = (id, ...lots) => ({ id, lots });

test("a mediana arredonda, ignora o que não é número e devolve null sem número", () => {
  assert.equal(median([]), null);
  assert.equal(median([900]), 900);
  assert.equal(median([3000, 1000, 2000]), 2000);
  assert.equal(median([1000, 2000]), 1500);
  assert.equal(median([1000, 1001]), 1001);
  assert.equal(median([1000, null, Number.NaN, 3000]), 2000);
  assert.equal(median(undefined), null);
});

test("as telas de um lote de duelos saem na ordem, com a escolhida, o superlike e o tempo", () => {
  const screens = lotScreens(DUELS, lot(ABCDEF, ["a", "", "f"], { superIds: ["a"], duelMs: [1200, 800, 4000] }));
  assert.deepEqual(screens, [
    { cardIds: ["a", "b"], chosenId: "a", superLike: true, ms: 1200 },
    { cardIds: ["c", "d"], chosenId: "", superLike: false, ms: 800 },
    { cardIds: ["e", "f"], chosenId: "f", superLike: false, ms: 4000 },
  ]);
  // Sem tempo gravado (aplicativo de antes), ou com lista de outro tamanho: sem tempo.
  assert.deepEqual(lotScreens(DUELS, lot(ABCDEF, ["a", "c", "e"])).map((screen) => screen.ms), [null, null, null]);
  assert.deepEqual(lotScreens(DUELS, lot(ABCDEF, ["a", "c", "e"], { duelMs: [100, 200] })).map((screen) => screen.ms), [null, null, null]);
  // Carta sem par no fim do sorteio não vira tela.
  assert.equal(lotScreens(DUELS, { shownIds: ["a", "b", "c"], pickIds: ["a"], championId: "", superIds: [], duelMs: [] }).length, 1);
  // Escolha que não é da dupla conta como duelo pulado.
  assert.equal(lotScreens(DUELS, lot([["a", "b"]], ["z"]))[0].chosenId, "");
});

test("o lote de antes do duelo tem telas de quatro e a final por último", () => {
  const legacy = { shownIds: ["a", "b", "c", "d", "e", "f", "g", "h"], pickIds: ["a", "e"], championId: "a", superIds: [], duelMs: [] };
  assert.deepEqual(lotScreens(LEGACY, legacy), [
    { cardIds: ["a", "b", "c", "d"], chosenId: "a", superLike: false, ms: null },
    { cardIds: ["e", "f", "g", "h"], chosenId: "e", superLike: false, ms: null },
    { cardIds: ["a", "e"], chosenId: "a", superLike: false, ms: null, final: true },
  ]);
  const pairs = lotPairs(LEGACY, legacy);
  assert.deepEqual(new Set(pairs.map((pair) => pair.key)), roundPairKeys(LEGACY, legacy.shownIds, legacy.pickIds, legacy.championId));
  assert.equal(pairs.length, 13);
  const chosen = Object.fromEntries(pairs.map((pair) => [pair.key, pair.chosenId]));
  assert.deepEqual([chosen["a|b"], chosen["a|d"], chosen["b|c"], chosen["e|h"], chosen["f|g"], chosen["a|e"]], ["a", "a", "", "e", "", "a"]);
  // Tempo só existe em tela de duas cartas, e a final não tem tempo gravado.
  assert.ok(pairs.every((pair) => pair.ms === null));
});

test("as duplas de um lote são as de roundPairKeys, com quem ganhou e o tempo", () => {
  const answered = lot(ABCDEF, ["b", "", "e"], { duelMs: [500, 700, 900] });
  const pairs = lotPairs(DUELS, answered);
  assert.deepEqual(new Set(pairs.map((pair) => pair.key)), roundPairKeys(DUELS, answered.shownIds, answered.pickIds, ""));
  assert.deepEqual(pairs, [
    { key: "a|b", chosenId: "b", ms: 500 },
    { key: "c|d", chosenId: "", ms: 700 },
    { key: "e|f", chosenId: "e", ms: 900 },
  ]);
  // Carta que saiu da pesquisa: a dupla não entra, como em roundPairKeys.
  assert.deepEqual(lotPairs(DUELS, lot([["a", "saiu"], ["c", "d"]], ["a", "c"])).map((pair) => pair.key), ["c|d"]);
});

test("a primeira escolha é o primeiro lugar do resultado da pessoa; quem só pulou não tem", () => {
  const ana = person("ana", lot(ABCDEF, ["a", "c", "e"], { superIds: ["c"] }));
  assert.equal(firstChoice(DUELS, ana), personalRanking(DUELS, ana.lots)[0].cardId);
  assert.equal(firstChoice(DUELS, ana), "c");
  assert.equal(firstChoice(DUELS, person("so-pulou", lot(ABCDEF, ["", "", ""]))), null);
  assert.equal(firstChoice(DUELS, person("sem-lote")), null);
});

// Cinco pessoas inventadas. A primeira escolha de cada uma sai do superlike.
const PEOPLE = [
  person("p1", lot(ABCDEF, ["a", "c", "e"], { superIds: ["a"], duelMs: [1000, 2000, 3000] })),
  person("p2", lot(ABCDEF, ["a", "c", "f"], { superIds: ["a"], duelMs: [3000, 2000, 5000] })),
  person("p3", lot(ABCDEF, ["a", "d", "f"], { superIds: ["d"], duelMs: [2000, 4000, 7000] })),
  person("p4", lot(ABCDEF, ["b", "c", "e"], { superIds: ["b"] })),
  person("p5", lot(ABCDEF, ["", "", ""], { duelMs: [100, 100, 100] })),
];
const PROFILES = new Map([
  ["p1", { current: true, state: "SP", cityCode: 3550308, ageRange: "25-34", gender: "mulher" }],
  ["p2", { current: true, state: "SP", cityCode: 3509502, ageRange: "35-44", gender: "homem" }],
  // Aceite antigo: tem estado, idade e gênero, e não tem cidade.
  ["p3", { current: false, state: "RJ", cityCode: null, ageRange: "25-34", gender: "mulher" }],
  // p4 e p5 não têm cadastro.
]);
const profileOf = (id) => PROFILES.get(id);

test("a leitura da pesquisa conta cartas, primeiras escolhas e os recortes somados", () => {
  const read = surveyReading(DUELS, PEOPLE, profileOf);
  assert.deepEqual([read.people, read.withChoice, read.lots, read.duels], [5, 4, 5, 15]);
  const cards = Object.fromEntries(read.cards.map((card) => [card.cardId, card]));
  assert.deepEqual(cards.a, { cardId: "a", inDuels: 5, chosen: 3, firstChoices: 2 });
  assert.deepEqual(cards.b, { cardId: "b", inDuels: 5, chosen: 1, firstChoices: 1 });
  assert.deepEqual(cards.d, { cardId: "d", inDuels: 5, chosen: 1, firstChoices: 1 });
  assert.deepEqual(cards.e, { cardId: "e", inDuels: 5, chosen: 2, firstChoices: 0 });
  // Na ordem das primeiras escolhas; todas as cartas da pesquisa aparecem.
  assert.deepEqual(read.cards.map((card) => card.cardId), ["a", "b", "d", "c", "e", "f"]);
  assert.equal(read.cards.reduce((sum, card) => sum + card.firstChoices, 0), read.withChoice);

  // p3 (aceite antigo, RJ) e p4 (sem cadastro) estão sozinhos no valor deles:
  // ficam fora das linhas e viram só um número.
  assert.deepEqual(read.cuts.state, [{ key: "SP", people: 2, cards: [{ cardId: "a", people: 2 }] }]);
  assert.deepEqual(read.cuts.ageRange.map((row) => [row.key, row.people]), [["25-34", 1], ["35-44", 1]]);
  assert.deepEqual(read.cuts.gender.find((row) => row.key === "mulher").cards, [{ cardId: "a", people: 1 }]);
  assert.deepEqual(read.cuts.city, [
    { key: "3509502", people: 1, cards: [{ cardId: "a", people: 1 }] },
    { key: "3550308", people: 1, cards: [{ cardId: "a", people: 1 }] },
  ]);
  assert.deepEqual(read.cutsWithheld, { state: 2, city: 2, ageRange: 2, gender: 2 });
  // Em cada recorte, as linhas mais os retidos somam as pessoas com primeira escolha.
  for (const [dimension, rows] of Object.entries(read.cuts)) {
    assert.equal(rows.reduce((sum, row) => sum + row.people, 0) + read.cutsWithheld[dimension], read.withChoice, dimension);
  }
});

// --- O recorte pequeno ---

// Uma pessoa com um duelo só: a carta escolhida é a primeira escolha dela.
const chose = (id, cardId) => person(id, lot([[cardId, cardId === "a" ? "b" : "a"]], [cardId]));
const upToDate = (state, extra = {}) => ({ current: true, state, cityCode: 3550308, ageRange: "25-34", gender: "mulher", ...extra });
const oldConsent = (state, extra = {}) => ({ current: false, state, cityCode: null, ageRange: "25-34", gender: "mulher", ...extra });
const from = (profiles) => (id) => profiles[id];
const rowsOf = (rows) => Object.fromEntries(rows.map((row) => [row.key, row]));

test("o recorte pequeno usa o mesmo bloco do resultado público", () => {
  assert.equal(SMALL_CUT_MIN, OVERALL_PEOPLE_BLOCK);
  assert.equal(SMALL_CUT_MIN, 5);
});

test("uma pessoa do aceite antigo sozinha num valor fica fora do recorte e vira só um número", () => {
  const people = [chose("n1", "a"), chose("n2", "a"), chose("n3", "b"), chose("o1", "c")];
  const read = surveyReading(DUELS, people, from({ n1: upToDate("SP"), n2: upToDate("SP"), n3: upToDate("SP"), o1: oldConsent("MG") }));
  // Os totais por carta contam todo mundo.
  assert.equal(read.withChoice, 4);
  assert.deepEqual(read.cards.filter((card) => card.firstChoices).map((card) => [card.cardId, card.firstChoices]), [["a", 2], ["b", 1], ["c", 1]]);
  // MG só tinha a pessoa do aceite antigo: a linha não existe e a carta dela não aparece em recorte nenhum.
  assert.deepEqual(read.cuts.state, [{ key: "SP", people: 3, cards: [{ cardId: "a", people: 2 }, { cardId: "b", people: 1 }] }]);
  // Na idade e no gênero ela tem o mesmo valor de três pessoas em dia, e mesmo assim fica fora.
  assert.deepEqual(read.cuts.ageRange, [{ key: "25-34", people: 3, cards: [{ cardId: "a", people: 2 }, { cardId: "b", people: 1 }] }]);
  assert.deepEqual(read.cuts.gender.map((row) => [row.key, row.people]), [["mulher", 3]]);
  assert.deepEqual(read.cuts.city.map((row) => [row.key, row.people]), [["3550308", 3]]);
  assert.deepEqual(read.cutsWithheld, { state: 1, city: 1, ageRange: 1, gender: 1 });
  for (const rows of Object.values(read.cuts)) assert.ok(rows.every((row) => row.cards.every((card) => card.cardId !== "c")));
  // Quem não tem cadastro segue a mesma regra, na chave vazia.
  const lone = surveyReading(DUELS, [chose("n1", "a"), chose("x1", "d")], from({ n1: upToDate("SP") }));
  assert.deepEqual(lone.cuts.state.map((row) => row.key), ["SP"]);
  assert.deepEqual(lone.cutsWithheld, { state: 1, city: 1, ageRange: 1, gender: 1 });
});

test("quatro do aceite antigo no mesmo valor ficam fora; cinco entram", () => {
  const old = (total, state) => Array.from({ length: total }, (_unused, index) => chose(`${state}-${index}`, index % 2 ? "c" : "d"));
  const profilesOf = (people, state) => Object.fromEntries(people.map((entry) => [entry.id, oldConsent(state, { ageRange: `faixa-${state}`, gender: `genero-${state}` })]));
  const four = old(4, "MG");
  const five = old(5, "GO");
  const read = surveyReading(DUELS, [chose("n1", "a"), ...four, ...five], from({ n1: upToDate("SP"), ...profilesOf(four, "MG"), ...profilesOf(five, "GO") }));
  assert.deepEqual(rowsOf(read.cuts.state).GO, { key: "GO", people: 5, cards: [{ cardId: "d", people: 3 }, { cardId: "c", people: 2 }] });
  assert.deepEqual(read.cuts.state.map((row) => row.key), ["GO", "SP"]);
  assert.deepEqual(read.cuts.ageRange.map((row) => [row.key, row.people]), [["faixa-GO", 5], ["25-34", 1]]);
  assert.deepEqual(read.cuts.gender.map((row) => [row.key, row.people]), [["genero-GO", 5], ["mulher", 1]]);
  // Na cidade as nove do aceite antigo caem juntas na chave vazia: são cinco ou mais, entram.
  assert.deepEqual(read.cuts.city.map((row) => [row.key, row.people]), [["", 9], ["3550308", 1]]);
  assert.deepEqual(read.cutsWithheld, { state: 4, city: 0, ageRange: 4, gender: 4 });
  assert.equal(read.withChoice, 10);
});

test("quatro em dia e uma do aceite antigo no mesmo valor dão linha com quatro", () => {
  const people = [chose("n1", "a"), chose("n2", "a"), chose("n3", "b"), chose("n4", "b"), chose("o1", "c")];
  const profiles = { n1: upToDate("SP"), n2: upToDate("SP"), n3: upToDate("SP"), n4: upToDate("SP"), o1: oldConsent("SP") };
  const read = surveyReading(DUELS, people, from(profiles));
  // A quinta pessoa não entra na linha: não dá para achar a escolha dela por subtração.
  assert.deepEqual(read.cuts.state, [{ key: "SP", people: 4, cards: [{ cardId: "a", people: 2 }, { cardId: "b", people: 2 }] }]);
  assert.equal(read.cutsWithheld.state, 1);
  // Quem está em dia sempre entra, mesmo sozinho no valor.
  const alone = surveyReading(DUELS, [chose("n1", "a")], from({ n1: upToDate("AC") }));
  assert.deepEqual(alone.cuts.state, [{ key: "AC", people: 1, cards: [{ cardId: "a", people: 1 }] }]);
  assert.deepEqual(alone.cutsWithheld, { state: 0, city: 0, ageRange: 0, gender: 0 });
});

test("o perfil somado dos grupos segue a mesma decisão dos recortes da pesquisa", () => {
  // Cinco do aceite antigo em GO, espalhadas por dois grupos, e uma sozinha em MG.
  const people = [
    chose("n1", "c"), chose("go1", "c"), chose("go2", "c"), chose("go3", "c"), chose("mg1", "c"),
    chose("go4", "d"), chose("go5", "d"),
  ];
  const profiles = {
    n1: upToDate("SP"),
    ...Object.fromEntries(["go1", "go2", "go3", "go4", "go5"].map((id) => [id, oldConsent("GO", { ageRange: "45-59", gender: "homem" })])),
    mg1: oldConsent("MG", { ageRange: "60+", gender: "outro" }),
  };
  const groups = firstChoiceGroups(DUELS, people, from(profiles));
  const read = surveyReading(DUELS, people, from(profiles));
  // O tamanho conta todo mundo.
  assert.deepEqual(groups.map((group) => [group.cardId, group.size]), [["c", 5], ["d", 2]]);
  // A decisão é da pesquisa, não do grupo: as duas de GO do segundo grupo
  // entram, porque na pesquisa são cinco. A de MG fica fora.
  assert.deepEqual(groups[0].profile, {
    state: [{ key: "GO", people: 3 }, { key: "SP", people: 1 }],
    ageRange: [{ key: "45-59", people: 3 }, { key: "25-34", people: 1 }],
    gender: [{ key: "homem", people: 3 }, { key: "mulher", people: 1 }],
  });
  assert.deepEqual(groups[0].profileWithheld, { state: 1, ageRange: 1, gender: 1 });
  assert.deepEqual(groups[1].profile.state, [{ key: "GO", people: 2 }]);
  assert.deepEqual(groups[1].profileWithheld, { state: 0, ageRange: 0, gender: 0 });
  // Os retidos dos grupos somam os retidos do recorte, dimensão por dimensão.
  for (const dimension of ["state", "ageRange", "gender"]) {
    assert.equal(groups.reduce((sum, group) => sum + group.profileWithheld[dimension], 0), read.cutsWithheld[dimension], dimension);
    assert.deepEqual(read.cuts[dimension].map((row) => row.key).sort(), [...new Set(groups.flatMap((group) => group.profile[dimension].map((row) => row.key)))].sort(), dimension);
  }
  assert.deepEqual(groups[0].memberIds, ["n1", "go1", "go2", "go3", "mg1"]);
});

test("a cidade de quem não está em dia é ignorada, mesmo que venha no perfil", () => {
  const withCity = (id) => [id, oldConsent("SP", { cityCode: 3509502 })];
  const one = surveyReading(DUELS, [chose("n1", "a"), chose("o1", "b")], from({ n1: upToDate("SP"), ...Object.fromEntries([withCity("o1")]) }));
  assert.deepEqual(one.cuts.city.map((row) => row.key), ["3550308"]);
  assert.equal(one.cutsWithheld.city, 1);
  // Com cinco, entram na chave vazia, nunca na cidade.
  const ids = ["o1", "o2", "o3", "o4", "o5"];
  const five = surveyReading(DUELS, ids.map((id) => chose(id, "b")), from(Object.fromEntries(ids.map(withCity))));
  assert.deepEqual(five.cuts.city, [{ key: "", people: 5, cards: [{ cardId: "b", people: 5 }] }]);
  // Perfil sem `current` vale como não em dia.
  const unknown = surveyReading(DUELS, [chose("u1", "a")], from({ u1: { state: "SP", cityCode: 3550308, ageRange: "25-34", gender: "mulher" } }));
  assert.deepEqual(unknown.cuts.city, []);
  assert.deepEqual(unknown.cutsWithheld, { state: 1, city: 1, ageRange: 1, gender: 1 });
});

test("o tempo por dupla traz quantas vezes apareceu e a mediana; as mais demoradas pedem 3 respostas com tempo", () => {
  const read = surveyReading(DUELS, PEOPLE, profileOf);
  const pairs = Object.fromEntries(read.pairs.map((pair) => [pair.cardIds.join("|"), pair]));
  // p4 respondeu sem tempo: a dupla apareceu 5 vezes, 4 com tempo.
  assert.deepEqual(pairs["a|b"], { cardIds: ["a", "b"], seen: 5, timed: 4, medianMs: 1500 });
  assert.deepEqual(pairs["e|f"], { cardIds: ["e", "f"], seen: 5, timed: 4, medianMs: 4000 });
  assert.deepEqual(read.slowestPairs.map((pair) => [pair.cardIds.join("|"), pair.medianMs]), [["e|f", 4000], ["c|d", 2000], ["a|b", 1500]]);
  // Com menos de 3 respostas com tempo, a dupla não entra nas mais demoradas.
  const few = surveyReading(DUELS, PEOPLE.slice(0, 2), profileOf);
  assert.equal(few.pairs.length, 3);
  assert.deepEqual(few.slowestPairs, []);
});

test("um grupo por carta posta em primeiro, com as cartas que vêm logo depois e o perfil somado", () => {
  const groups = firstChoiceGroups(DUELS, PEOPLE, profileOf);
  assert.deepEqual(groups.map((group) => [group.cardId, group.size]), [["a", 2], ["b", 1], ["d", 1]]);
  const first = groups[0];
  assert.deepEqual(first.memberIds, ["p1", "p2"]);
  // O segundo lugar de p1 e de p2 é a carta c.
  assert.deepEqual(first.next, [{ cardId: "c", people: 2 }]);
  assert.deepEqual(first.profile, {
    state: [{ key: "SP", people: 2 }],
    ageRange: [{ key: "25-34", people: 1 }, { key: "35-44", people: 1 }],
    gender: [{ key: "homem", people: 1 }, { key: "mulher", people: 1 }],
  });
  assert.deepEqual(first.profileWithheld, { state: 0, ageRange: 0, gender: 0 });
  // O perfil somado não tem cidade: o aceite antigo não cobria.
  assert.equal(Object.hasOwn(first.profile, "city"), false);
  // Quem não tem cadastro entra no tamanho; sozinho na chave vazia, fica fora do perfil.
  assert.deepEqual(groups[1].profile.state, []);
  assert.deepEqual(groups[1].profileWithheld, { state: 1, ageRange: 1, gender: 1 });
  // Quem só pulou não entra em grupo nenhum.
  assert.equal(groups.reduce((sum, group) => sum + group.size, 0), 4);
});

test("contra a corrente compara cada pessoa com a maioria das outras na mesma dupla", () => {
  const rows = againstCurrent(DUELS, PEOPLE);
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  // a|b: p1, p2, p3 escolheram a; p4 escolheu b. c|d: p1, p2, p4 c; p3 d.
  // e|f: p1, p4 e; p2, p3 f. Para p1 em e|f as outras são e, f, f: maioria f.
  assert.deepEqual(byId.p1, { id: "p1", compared: 3, withMajority: 2, share: 2 / 3 });
  // Para p4 em a|b as outras escolheram a, a, a.
  assert.deepEqual(byId.p4, { id: "p4", compared: 3, withMajority: 1, share: 1 / 3 });
  assert.deepEqual(byId.p3, { id: "p3", compared: 3, withMajority: 1, share: 1 / 3 });
  // Quem só pulou não tem duelo comparável e não entra.
  assert.equal(Object.hasOwn(byId, "p5"), false);
  // De quem menos acompanha a maioria para quem mais acompanha.
  assert.deepEqual(rows.map((row) => row.id), ["p3", "p4", "p1", "p2"]);
  assert.ok(rows.every((row, index) => index === 0 || rows[index - 1].share <= row.share));
});

test("dupla vista por menos de duas outras pessoas, ou empatada entre as outras, não conta", () => {
  const two = [person("p1", lot([["a", "b"]], ["a"])), person("p2", lot([["a", "b"]], ["a"]))];
  assert.deepEqual(againstCurrent(DUELS, two), []);
  const tie = [
    person("p1", lot([["a", "b"]], ["a"])),
    person("p2", lot([["a", "b"]], ["a"])),
    person("p3", lot([["a", "b"]], ["b"])),
  ];
  // Para p3 as outras são a, a: maioria a. Para p1 e p2 as outras são a, b: empate.
  assert.deepEqual(againstCurrent(DUELS, tie), [{ id: "p3", compared: 1, withMajority: 0, share: 0 }]);
  // De cada pessoa vale a primeira escolha na dupla: a segunda rodada não muda a conta.
  const again = [...tie.slice(0, 2), person("p3", lot([["a", "b"]], ["b"]), lot([["a", "b"]], ["a"], { round: 2 }))];
  assert.deepEqual(againstCurrent(DUELS, again), [{ id: "p3", compared: 1, withMajority: 0, share: 0 }]);
});

test("o cruzamento conta quem tem primeira escolha nas duas pesquisas", () => {
  const XYZW = [["x", "y"], ["z", "w"]];
  const otherPeople = [
    person("p1", lot(XYZW, ["x", "z"], { superIds: ["x"] })),
    person("p2", lot(XYZW, ["x", "w"], { superIds: ["x"] })),
    person("p3", lot(XYZW, ["y", "z"], { superIds: ["z"] })),
    // p5 só pulou na primeira pesquisa: respondeu as duas, mas não cruza.
    person("p5", lot(XYZW, ["x", "z"], { superIds: ["x"] })),
    // p9 só respondeu esta.
    person("p9", lot(XYZW, ["y", "w"], { superIds: ["y"] })),
  ];
  const crossing = firstChoiceCrossing(DUELS, PEOPLE, OTHER, otherPeople);
  assert.deepEqual(crossing, {
    answeredBoth: 4,
    people: 3,
    cells: [{ a: "a", b: "x", people: 2 }, { a: "d", b: "z", people: 1 }],
  });
  assert.deepEqual(firstChoiceCrossing(DUELS, [], OTHER, otherPeople), { answeredBoth: 0, people: 0, cells: [] });
});

test("os totais de um lote: telas e tempos; pesquisa que saiu da lista conta uma tela por escolha", () => {
  const answered = lot(ABCDEF, ["a", "", "f"], { duelMs: [1200, 800, 4000] });
  assert.deepEqual(lotTotals(DUELS, answered), { duels: 3, times: [1200, 800, 4000] });
  assert.deepEqual(lotTotals(null, answered), { duels: 3, times: [1200, 800, 4000] });
  assert.deepEqual(lotTotals(null, lot(ABCDEF, ["a", "c", "e"])), { duels: 3, times: [] });
  assert.deepEqual(lotTotals(null, {}), { duels: 0, times: [] });
});

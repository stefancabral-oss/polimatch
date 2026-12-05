import assert from "node:assert/strict";
import test from "node:test";
import CLOTHES from "./clothes-cards.json" with { type: "json" };
import ARTS from "./political-chromas.json" with { type: "json" };
import { PHOTO_SURVEYS, photoSurveyById } from "../../shared/photo-survey.js";
import {
  ENTRY_CARD_IDS,
  NO_ROUNDS,
  PHOTO_SURVEY_STORAGE_KEY,
  afterConfirm,
  answeredElsewhere,
  answeredSurveyIds,
  chooseChampion,
  coverFeature,
  entryCardIdsFor,
  featuredSurveyId,
  finalTitleFor,
  freshProgress,
  goBack,
  identityTag,
  inProgressSurveyId,
  inProgressSurveyIds,
  nextRoundNumber,
  nextSurveyId,
  pickCard,
  progressView,
  readSavedProgress,
  registeredCopy,
  responseBody,
  restoreProgress,
  resultOnOpen,
  resultSummary,
  roundState,
  sameGroups,
  sampleCards,
  savedProgressText,
  surveyIdFromSearch,
  resultRequested,
  inPageSearch,
  finalTabOnOpen,
  isFinalResult,
  overallSummary,
  pointsText,
  votesText,
} from "./photo-survey-flow.js";

const PHOTO_SURVEY_ID = "politica-2026-01";
const SECOND_SURVEY_ID = "politica-2026-02";
const CELEBRITY_SURVEY_ID = "famosos-01";
const CLOTHES_SURVEY_ID = "roupas-demo-01";
const LOOKS_SURVEY_ID = "looks-01";

const GROUPS = [
  ["a1", "a2", "a3", "a4"],
  ["b1", "b2", "b3", "b4"],
  ["c1", "c2", "c3", "c4"],
  ["d1", "d2", "d3", "d4"],
];
const UUID = "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11";
const uuid = () => UUID;
const fresh = () => freshProgress(GROUPS, uuid);
const play = (progress, ...cardIds) => cardIds.reduce((current, id) => pickCard(current, id), progress);
const atFinal = () => play(fresh(), "a1", "b2", "c3", "d4");

test("as cartas da entrada são uma lista fixa, dentro da pesquisa e com arte", () => {
  const survey = photoSurveyById(PHOTO_SURVEY_ID);
  assert.ok(Object.isFrozen(ENTRY_CARD_IDS));
  assert.ok(ENTRY_CARD_IDS.length > 3, "sobra carta para o sorteio variar");
  assert.equal(new Set(ENTRY_CARD_IDS).size, ENTRY_CARD_IDS.length, "sem carta repetida");
  for (const id of ENTRY_CARD_IDS) {
    assert.ok(survey.cardIds.includes(id), `${id} está na pesquisa`);
    assert.ok(ARTS.some((art) => art.id === id), `${id} tem arte`);
  }
});

test("as pesquisas de política ilustram a entrada só com a lista fixa; a de outro assunto, com as próprias cartas", () => {
  for (const id of [PHOTO_SURVEY_ID, SECOND_SURVEY_ID]) {
    assert.equal(entryCardIdsFor(photoSurveyById(id)), ENTRY_CARD_IDS, id);
  }
  // Política com outro conjunto de cartas continua na lista: mudar isso é rever a lista.
  assert.equal(entryCardIdsFor({ subject: "Política", cardIds: ["x", "y", "z"] }), ENTRY_CARD_IDS);

  const clothes = photoSurveyById(CLOTHES_SURVEY_ID);
  const entry = entryCardIdsFor(clothes);
  assert.deepEqual(entry, clothes.cardIds);
  assert.ok(entry.length > 3, "sobra carta para o sorteio variar");
  for (const id of entry) {
    assert.ok(!ENTRY_CARD_IDS.includes(id), `${id} não é da lista de política`);
    assert.ok(CLOTHES.some((art) => art.id === id), `${id} tem arte`);
    assert.ok(!ARTS.some((art) => art.id === id), `${id} não é carta de política`);
  }
  // Devolve uma cópia: quem recebe não altera a definição.
  assert.notEqual(entry, clothes.cardIds);
  assert.deepEqual(entryCardIdsFor({ subject: "Outro assunto", cardIds: ["x", "y", "z", "w"] }), ["x", "y", "z", "w"]);
  assert.deepEqual(entryCardIdsFor({ subject: "Outro assunto" }), []);
  assert.deepEqual(entryCardIdsFor(null), []);
});

test("a pesquisa de famosos ilustra a entrada com as próprias cartas, não com a lista de política", () => {
  const celebrities = photoSurveyById(CELEBRITY_SURVEY_ID);
  const entry = entryCardIdsFor(celebrities);
  // A lista fixa vale pelo assunto "Política", não por as cartas serem pessoas.
  assert.equal(celebrities.people, true);
  assert.notEqual(entry, ENTRY_CARD_IDS);
  assert.deepEqual(entry, celebrities.cardIds);
  assert.notEqual(entry, celebrities.cardIds, "devolve uma cópia");
  assert.ok(entry.length > 3, "sobra carta para o sorteio variar");
  for (const id of entry) {
    assert.ok(!ENTRY_CARD_IDS.includes(id), `${id} não é da lista de política`);
    assert.ok(!ARTS.some((art) => art.id === id), `${id} não é carta de política`);
    assert.ok(!CLOTHES.some((art) => art.id === id), `${id} não é carta de roupa`);
  }
  assert.deepEqual(entryCardIdsFor({ subject: "Famosos", people: true, cardIds: ["x", "y", "z", "w"] }), ["x", "y", "z", "w"]);
});

test("a pesquisa de looks ilustra a entrada com as próprias cartas, que têm arte e nome no catálogo", () => {
  const looks = photoSurveyById(LOOKS_SURVEY_ID);
  const entry = entryCardIdsFor(looks);
  assert.equal(looks.people, false);
  assert.deepEqual(entry, looks.cardIds);
  assert.notEqual(entry, looks.cardIds, "devolve uma cópia");
  assert.ok(entry.length > 3, "sobra carta para o sorteio variar");
  for (const id of entry) {
    assert.ok(!ENTRY_CARD_IDS.includes(id), `${id} não é da lista de política`);
    const art = CLOTHES.find((item) => item.id === id);
    assert.ok(art, `${id} tem arte`);
    // A carta não traz nome desenhado: o nome que a tela escreve vem do catálogo.
    assert.ok(art.name.length > 0, `${id} tem nome`);
    assert.equal(art.edition, "looks-v1", id);
    assert.ok(!ARTS.some((item) => item.id === id), `${id} não é carta de política`);
  }
  // Nenhuma carta de looks é da pesquisa de roupas, nem o contrário.
  assert.ok(photoSurveyById(CLOTHES_SURVEY_ID).cardIds.every((id) => !looks.cardIds.includes(id)));
  assert.equal(finalTitleFor(looks), "Entre elas, qual fica?");
});

test("a final pergunta \"quem fica\" quando as cartas são pessoas e \"qual fica\" nas outras", () => {
  // Os três tipos de pesquisa: política e famosos, com pessoas; roupas, com peças.
  for (const id of [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CELEBRITY_SURVEY_ID]) {
    assert.equal(finalTitleFor(photoSurveyById(id)), "Entre elas, quem fica?", id);
  }
  assert.equal(finalTitleFor(photoSurveyById(CLOTHES_SURVEY_ID)), "Entre elas, qual fica?");
  for (const survey of PHOTO_SURVEYS) {
    assert.equal(finalTitleFor(survey), survey.people ? "Entre elas, quem fica?" : "Entre elas, qual fica?", survey.id);
  }
  // Quem decide é `people`, não o assunto.
  assert.equal(finalTitleFor({ subject: "Outro assunto", people: true }), "Entre elas, quem fica?");
  assert.equal(finalTitleFor({ subject: "Política", people: false }), "Entre elas, qual fica?");
  assert.equal(finalTitleFor({ subject: "Política" }), "Entre elas, qual fica?", "sem `people`, as cartas não são pessoas");
  assert.equal(finalTitleFor({ subject: "Outro assunto" }), "Entre elas, qual fica?");
  // Só o valor verdadeiro conta: um texto não vira "pessoas" por engano.
  for (const value of ["true", 1, "sim", {}]) assert.equal(finalTitleFor({ people: value }), "Entre elas, qual fica?", JSON.stringify(value));
  for (const empty of [null, undefined, {}]) assert.equal(finalTitleFor(empty), "Entre elas, qual fica?");
});

test("a chave de armazenamento é fixa", () => {
  assert.equal(PHOTO_SURVEY_STORAGE_KEY, "polimatch:photo-survey:v1");
});

test("o endereço diz qual pesquisa abrir, e um código desconhecido cai na capa", () => {
  assert.equal(surveyIdFromSearch("?p=politica-2026-02"), SECOND_SURVEY_ID);
  assert.equal(surveyIdFromSearch("?x=1&p=politica-2026-01"), PHOTO_SURVEY_ID);
  assert.equal(surveyIdFromSearch("?p=roupas-demo-01"), CLOTHES_SURVEY_ID);
  assert.equal(surveyIdFromSearch("?p=famosos-01"), CELEBRITY_SURVEY_ID);
  for (const search of ["", "?", "?p=", "?p=nao-existe", "?p=politica-2026-02%20", "?q=politica-2026-01", "?p=__proto__"]) {
    assert.equal(surveyIdFromSearch(search), "", search);
  }
  assert.equal(surveyIdFromSearch("?p=so-esta", [{ id: "so-esta" }]), "so-esta");
});

test("o aparelho sabe quais pesquisas esta identidade respondeu e qual está em andamento", () => {
  const tag = identityTag("pm2_ana");
  const other = identityTag("pm2_bia");
  let text = savedProgressText(null, PHOTO_SURVEY_ID, { identity: tag, answered: true });
  assert.deepEqual(answeredSurveyIds(text, tag), [PHOTO_SURVEY_ID]);
  assert.deepEqual(answeredSurveyIds(text, other), [], "o que outra identidade respondeu não conta");
  assert.deepEqual(answeredSurveyIds(text, ""), []);
  assert.equal(inProgressSurveyId(text, tag), "", "respondida não é em andamento");

  text = savedProgressText(text, SECOND_SURVEY_ID, { identity: tag, progress: play(fresh(), "a1") });
  assert.equal(inProgressSurveyId(text, tag), SECOND_SURVEY_ID);
  assert.equal(inProgressSurveyId(text, other), "");
  assert.equal(inProgressSurveyId(text, ""), "");
  // Respondida, mesmo com escolhas ainda guardadas: não é "em andamento".
  const leftover = savedProgressText(null, SECOND_SURVEY_ID, { identity: tag, progress: play(fresh(), "a1"), answered: true });
  assert.equal(inProgressSurveyId(leftover, tag), "");
  // Sorteio emitido sem nenhuma escolha ainda: a capa não puxa a pessoa de volta.
  const untouched = savedProgressText(null, SECOND_SURVEY_ID, { identity: tag, progress: fresh() });
  assert.equal(inProgressSurveyId(untouched, tag), "");
  for (const broken of [null, "", "{não é json", "[]"]) {
    assert.deepEqual(answeredSurveyIds(broken, tag), []);
    assert.equal(inProgressSurveyId(broken, tag), "");
  }
  text = savedProgressText(text, SECOND_SURVEY_ID, { identity: tag, answered: true });
  assert.deepEqual(answeredSurveyIds(text, tag), [PHOTO_SURVEY_ID, SECOND_SURVEY_ID]);
  // A de roupas respondida antes da de famosos: a lista sai na ordem da capa, não na de resposta.
  text = savedProgressText(text, CLOTHES_SURVEY_ID, { identity: tag, answered: true });
  assert.deepEqual(answeredSurveyIds(text, tag), [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CLOTHES_SURVEY_ID]);
  text = savedProgressText(text, CELEBRITY_SURVEY_ID, { identity: tag, answered: true });
  assert.deepEqual(answeredSurveyIds(text, tag), [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CELEBRITY_SURVEY_ID, CLOTHES_SURVEY_ID]);
  // As duas do ICM 78 (#357) vêm no fim da ordem da capa; depois delas, a de looks do ICM 91 (#378).
  text = savedProgressText(text, LOOKS_SURVEY_ID, { identity: tag, answered: true });
  text = savedProgressText(text, "famosos-02", { identity: tag, answered: true });
  assert.deepEqual(answeredSurveyIds(text, tag), [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CELEBRITY_SURVEY_ID, CLOTHES_SURVEY_ID, "famosos-02", LOOKS_SURVEY_ID]);
  text = savedProgressText(text, "politica-2026-03", { identity: tag, answered: true });
  assert.deepEqual(answeredSurveyIds(text, tag), PHOTO_SURVEYS.map((survey) => survey.id), "todas, na ordem da capa");
  assert.equal(PHOTO_SURVEYS.length, 7);
});

test("o destaque da capa é a primeira pesquisa aberta que a pessoa ainda não respondeu", () => {
  // Com as quatro pesquisas abertas: política, política, famosos e roupas, nessa ordem.
  const open = PHOTO_SURVEYS.map((survey) => ({ id: survey.id, status: "open" }));
  assert.equal(featuredSurveyId(open, []), PHOTO_SURVEY_ID);
  assert.equal(featuredSurveyId(open, [PHOTO_SURVEY_ID]), SECOND_SURVEY_ID);
  assert.equal(featuredSurveyId(open, [PHOTO_SURVEY_ID, SECOND_SURVEY_ID]), CELEBRITY_SURVEY_ID, "respondidas as de política, a de famosos");
  assert.equal(featuredSurveyId(open, [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CLOTHES_SURVEY_ID]), CELEBRITY_SURVEY_ID, "quem já respondeu a de roupas ainda vê a de famosos");
  assert.equal(featuredSurveyId(open, [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CELEBRITY_SURVEY_ID]), CLOTHES_SURVEY_ID, "depois da de famosos, a de roupas");
  assert.equal(featuredSurveyId(open, PHOTO_SURVEYS.map((survey) => survey.id)), "");
  const views = [{ id: "a", status: "open" }, { id: "b", status: "open" }, { id: "c", status: "closed" }];
  assert.equal(featuredSurveyId(views, []), "a");
  assert.equal(featuredSurveyId(views, ["a"]), "b");
  assert.equal(featuredSurveyId(views, ["a", "b"]), "", "respondidas todas as abertas, não há destaque");
  assert.equal(featuredSurveyId([{ id: "a", status: "scheduled" }, { id: "b", status: "closed" }], []), "");
  assert.equal(featuredSurveyId([{ id: "a", status: "closed" }, { id: "b", status: "open" }], []), "b");
  assert.equal(featuredSurveyId([], []), "");
});

test("depois de responder, a próxima é a primeira pesquisa sem resposta, fora a atual", () => {
  assert.equal(nextSurveyId(PHOTO_SURVEY_ID, []), SECOND_SURVEY_ID);
  assert.equal(nextSurveyId(PHOTO_SURVEY_ID, [PHOTO_SURVEY_ID]), SECOND_SURVEY_ID);
  assert.equal(nextSurveyId(SECOND_SURVEY_ID, [SECOND_SURVEY_ID]), PHOTO_SURVEY_ID);
  // Respondidas as duas de política, a próxima é a de famosos; depois, a de roupas;
  // respondidas as quatro, não há próxima.
  assert.equal(nextSurveyId(SECOND_SURVEY_ID, [PHOTO_SURVEY_ID, SECOND_SURVEY_ID]), CELEBRITY_SURVEY_ID);
  assert.equal(nextSurveyId(CELEBRITY_SURVEY_ID, [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CELEBRITY_SURVEY_ID]), CLOTHES_SURVEY_ID);
  assert.equal(nextSurveyId(CELEBRITY_SURVEY_ID, [CELEBRITY_SURVEY_ID]), PHOTO_SURVEY_ID);
  assert.equal(nextSurveyId(CLOTHES_SURVEY_ID, [CLOTHES_SURVEY_ID]), PHOTO_SURVEY_ID);
  // Quem já tinha respondido as de política e a de roupas ainda tem a de famosos para responder.
  assert.equal(nextSurveyId(CLOTHES_SURVEY_ID, [PHOTO_SURVEY_ID, SECOND_SURVEY_ID, CLOTHES_SURVEY_ID]), CELEBRITY_SURVEY_ID);
  assert.equal(nextSurveyId(CLOTHES_SURVEY_ID, PHOTO_SURVEYS.map((survey) => survey.id)), "");
  assert.equal(nextSurveyId(CELEBRITY_SURVEY_ID, PHOTO_SURVEYS.map((survey) => survey.id)), "");
  assert.equal(nextSurveyId("a", [], [{ id: "a" }]), "");
});

test("as cartas da entrada são distintas, saem do conjunto e mudam com o sorteio", () => {
  const ids = ["a", "b", "c", "d", "e", "f"];
  assert.deepEqual(sampleCards(ids, 3, () => 0), ["a", "b", "c"]);
  assert.deepEqual(sampleCards(ids, 3, (limit) => limit - 1), ["f", "a", "b"]);
  assert.deepEqual(sampleCards(ids, 9, () => 0), ids, "nunca devolve mais do que existe");
  assert.deepEqual(ids, ["a", "b", "c", "d", "e", "f"], "não altera a lista recebida");

  // mulberry32 com semente: o teste de frequência precisa ser reproduzível.
  let state = 20261113;
  const randomInt = (limit) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return Math.floor((((value ^ (value >>> 14)) >>> 0) / 4294967296) * limit);
  };
  const first = new Map(ids.map((id) => [id, 0]));
  for (let round = 0; round < 6000; round += 1) {
    const sample = sampleCards(ids, 3, randomInt);
    assert.equal(new Set(sample).size, 3);
    first.set(sample[0], first.get(sample[0]) + 1);
  }
  for (const [id, count] of first) assert.ok(count > 800 && count < 1200, `${id} abriu a entrada ${count} vezes`);
});

test("um progresso novo começa na primeira tela, sem escolha e com recibo próprio", () => {
  const progress = fresh();
  assert.deepEqual(progress, { groups: GROUPS, picks: [null, null, null, null], championId: null, answerId: UUID, step: 0 });
  assert.notEqual(progress.groups, GROUPS, "os grupos são copiados");
  assert.deepEqual(progressView(progress), { kind: "vote", screen: 0, screens: 4, cards: GROUPS[0], selectedId: null });
  assert.equal(responseBody(progress), null);
});

test("um toque escolhe e avança; depois da quarta tela vem a final", () => {
  let progress = pickCard(fresh(), "a3");
  assert.deepEqual(progress.picks, ["a3", null, null, null]);
  assert.deepEqual(progressView(progress), { kind: "vote", screen: 1, screens: 4, cards: GROUPS[1], selectedId: null });
  progress = play(progress, "b1", "c1", "d1");
  assert.deepEqual(progressView(progress), { kind: "final", cards: ["a3", "b1", "c1", "d1"], selectedId: null });
});

test("carta de outra tela ou de fora do sorteio não é aceita", () => {
  const progress = fresh();
  assert.equal(pickCard(progress, "b1"), progress);
  assert.equal(pickCard(progress, "zz"), progress);
  assert.equal(pickCard(progress, undefined), progress);
  const final = atFinal();
  assert.equal(pickCard(final, "a2"), final, "na final não se escolhe carta de tela");
  assert.equal(chooseChampion(final, "a2"), final, "a escolhida tem de ser uma das quatro");
  assert.equal(chooseChampion(progress, "a1"), progress, "fora da final não há escolhida");
});

test("a final escolhe entre as quatro e leva à confirmação", () => {
  const confirmed = chooseChampion(atFinal(), "c3");
  assert.equal(confirmed.championId, "c3");
  assert.deepEqual(progressView(confirmed), { kind: "confirm", championId: "c3", otherIds: ["a1", "b2", "d4"] });
  assert.deepEqual(responseBody(confirmed), { answerId: UUID, pickIds: ["a1", "b2", "c3", "d4"], championId: "c3" });
});

test("voltar anda uma tela por vez e para na primeira", () => {
  let progress = chooseChampion(atFinal(), "c3");
  progress = goBack(progress);
  assert.deepEqual(progressView(progress), { kind: "final", cards: ["a1", "b2", "c3", "d4"], selectedId: "c3" });
  progress = goBack(progress);
  assert.deepEqual(progressView(progress), { kind: "vote", screen: 3, screens: 4, cards: GROUPS[3], selectedId: "d4" });
  progress = goBack(goBack(goBack(progress)));
  assert.equal(progressView(progress).screen, 0);
  assert.equal(goBack(progress), progress, "na primeira tela não há para onde voltar");
});

test("trocar uma escolha volta direto para a final e mantém as outras", () => {
  let progress = goBack(goBack(atFinal()));
  assert.equal(progressView(progress).screen, 2);
  progress = pickCard(progress, "c1");
  assert.deepEqual(progress.picks, ["a1", "b2", "c1", "d4"]);
  assert.equal(progressView(progress).kind, "final");
});

test("tocar de novo na mesma carta só segue adiante", () => {
  const before = chooseChampion(atFinal(), "b2");
  const again = pickCard(goBack(goBack(before)), "d4");
  assert.deepEqual(again.picks, before.picks);
  assert.equal(again.championId, "b2", "a escolhida continua valendo");
  assert.equal(progressView(again).kind, "final");
});

test("trocar a carta que era a escolhida apaga a escolhida", () => {
  const before = chooseChampion(atFinal(), "d4");
  const changed = pickCard(goBack(goBack(before)), "d1");
  assert.deepEqual(changed.picks, ["a1", "b2", "c3", "d1"]);
  assert.equal(changed.championId, null);
  assert.equal(responseBody(changed), null);
});

test("trocar uma tela do começo antes de terminar segue para a primeira tela sem escolha", () => {
  let progress = play(fresh(), "a1", "b1");
  progress = pickCard(goBack(goBack(progress)), "a4");
  assert.deepEqual(progress.picks, ["a4", "b1", null, null]);
  assert.equal(progressView(progress).screen, 2);
});

test("as funções não alteram o progresso recebido", () => {
  const progress = Object.freeze({ ...fresh(), picks: Object.freeze([null, null, null, null]) });
  pickCard(progress, "a1");
  goBack(progress);
  assert.deepEqual(progress.picks, [null, null, null, null]);
});

test("grupos iguais são os mesmos ids na mesma ordem", () => {
  assert.equal(sameGroups(GROUPS, GROUPS.map((group) => [...group])), true);
  assert.equal(sameGroups(GROUPS, [GROUPS[1], GROUPS[0], GROUPS[2], GROUPS[3]]), false);
  assert.equal(sameGroups(GROUPS, GROUPS.slice(0, 3)), false);
  assert.equal(sameGroups(GROUPS, [["a2", "a1", "a3", "a4"], ...GROUPS.slice(1)]), false);
  assert.equal(sameGroups(GROUPS, null), false);
  assert.equal(sameGroups(GROUPS, "abcd"), false);
});

test("o progresso salvo volta quando o sorteio é o mesmo", () => {
  const saved = goBack(chooseChampion(atFinal(), "a1"));
  const restored = restoreProgress(JSON.parse(JSON.stringify(saved)), GROUPS, () => "outro");
  assert.deepEqual(restored, saved);
});

test("quem recarrega na confirmação volta para a confirmação", () => {
  const saved = chooseChampion(atFinal(), "b2");
  const restored = restoreProgress(JSON.parse(JSON.stringify(saved)), GROUPS, () => "outro");
  assert.deepEqual(restored, saved);
  assert.deepEqual(progressView(restored), { kind: "confirm", championId: "b2", otherIds: ["a1", "c3", "d4"] });
  // Sem escolhida válida não há confirmação para onde voltar.
  assert.equal(progressView(restoreProgress({ ...saved, championId: "a2" }, GROUPS, () => "outro")).kind, "final");
  assert.equal(progressView(restoreProgress({ ...saved, championId: null }, GROUPS, () => "outro")).kind, "final");
});

test("sorteio diferente, ou nada salvo, começa do zero com recibo novo", () => {
  const other = [GROUPS[3], GROUPS[2], GROUPS[1], GROUPS[0]];
  const next = "0b0f6f0a-1111-4222-8333-444455556666";
  assert.deepEqual(restoreProgress(atFinal(), other, () => next), freshProgress(other, () => next));
  for (const saved of [null, undefined, "x", 7, [], {}]) {
    assert.deepEqual(restoreProgress(saved, GROUPS, () => next), freshProgress(GROUPS, () => next));
  }
});

test("progresso salvo adulterado é consertado antes de valer", () => {
  const next = "0b0f6f0a-1111-4222-8333-444455556666";
  const base = { groups: GROUPS, answerId: UUID };
  // Escolha que não pertence à tela some, e a tela volta a ser a primeira sem escolha.
  const holed = restoreProgress({ ...base, picks: ["a1", "c1", "c2", "d1"], championId: "c2", step: 5 }, GROUPS, () => next);
  assert.deepEqual(holed, { groups: GROUPS, picks: ["a1", null, "c2", "d1"], championId: "c2", answerId: UUID, step: 1 });
  assert.equal(responseBody(holed), null, "com tela sem escolha não há resposta para enviar");
  // Escolhida que não está entre as quatro some, e a confirmação volta para a final.
  assert.deepEqual(
    restoreProgress({ ...base, picks: ["a1", "b1", "c1", "d1"], championId: "a2", step: 5 }, GROUPS, () => next),
    { groups: GROUPS, picks: ["a1", "b1", "c1", "d1"], championId: null, answerId: UUID, step: 4 },
  );
  // Tela fora do intervalo, lista de escolhas torta e recibo inválido.
  assert.deepEqual(
    restoreProgress({ groups: GROUPS, picks: ["a1"], championId: 3, step: 99, answerId: "não é uuid" }, GROUPS, () => next),
    { groups: GROUPS, picks: ["a1", null, null, null], championId: null, answerId: next, step: 1 },
  );
  assert.deepEqual(
    restoreProgress({ ...base, picks: ["a1", "b1", null, null], championId: null, step: -3 }, GROUPS, () => next),
    { groups: GROUPS, picks: ["a1", "b1", null, null], championId: null, answerId: UUID, step: 0 },
  );
  // Quem salvou numa tela de voto anterior continua nela.
  assert.equal(restoreProgress({ ...base, picks: ["a1", "b1", "c1", null], championId: null, step: 1 }, GROUPS, () => next).step, 1);
});

test("a marca da identidade não guarda a chave e muda quando a chave muda", () => {
  const key = `pm2_${"k".repeat(43)}`;
  const tag = identityTag(key);
  assert.match(tag, /^[0-9a-f]{8}$/);
  assert.equal(identityTag(key), tag);
  assert.notEqual(identityTag(`pm2_${"j".repeat(43)}`), tag);
  assert.equal(identityTag(""), "");
  assert.equal(identityTag(null), "");
});

test("o que vai para o armazenamento volta igual, por pesquisa", () => {
  const progress = chooseChampion(atFinal(), "a1");
  const text = savedProgressText(null, PHOTO_SURVEY_ID, { identity: "abc12345", progress });
  assert.deepEqual(readSavedProgress(text, PHOTO_SURVEY_ID), { identity: "abc12345", progress, answered: false });
  assert.equal(readSavedProgress(text, "outra-pesquisa"), null);

  const both = savedProgressText(text, "outra-pesquisa", { identity: "ffff0000", answered: true });
  assert.equal(readSavedProgress(both, PHOTO_SURVEY_ID).identity, "abc12345", "gravar uma pesquisa não apaga a outra");
  assert.deepEqual(readSavedProgress(both, "outra-pesquisa"), { identity: "ffff0000", progress: null, answered: true });

  for (const broken of [null, "", "{não é json", "[]", "7", JSON.stringify({ [PHOTO_SURVEY_ID]: "x" })]) {
    assert.equal(readSavedProgress(broken, PHOTO_SURVEY_ID), null);
  }
  assert.doesNotThrow(() => savedProgressText("{não é json", PHOTO_SURVEY_ID, { identity: "", progress: fresh() }));
});

test("depois de registrada, o aparelho guarda que respondeu, não em quem", () => {
  const text = savedProgressText(null, PHOTO_SURVEY_ID, { identity: "abc12345", answered: true });
  assert.deepEqual(JSON.parse(text), { [PHOTO_SURVEY_ID]: { identity: "abc12345", progress: null, answered: true } });
  // Um registro antigo com a resposta inteira conta como respondido e não devolve a escolha.
  const legacy = JSON.stringify({ [PHOTO_SURVEY_ID]: { identity: "abc12345", progress: null, response: { championId: "a1" } } });
  assert.deepEqual(readSavedProgress(legacy, PHOTO_SURVEY_ID), { identity: "abc12345", progress: null, answered: false });
  for (const value of ["true", 1, {}, null]) {
    const forged = JSON.stringify({ [PHOTO_SURVEY_ID]: { identity: "x", progress: null, answered: value } });
    assert.equal(readSavedProgress(forged, PHOTO_SURVEY_ID).answered, false);
  }
});

// Rodadas (ICM 75, #350) ----------------------------------------------------

const ANSWER = { answerId: UUID, pickIds: ["a1", "b2", "c3", "d4"], championId: "c3", respondedAt: "2026-11-26T12:00:00.000Z" };
const EARLIER = { ...ANSWER, championId: "a1" };
// O que o servidor devolve depois de a pessoa responder a primeira rodada, com confronto por ver.
const afterFirst = (changes = {}) => ({
  survey: { id: PHOTO_SURVEY_ID, status: "open" },
  draw: { groups: GROUPS },
  response: ANSWER,
  round: 1,
  progress: { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: true },
  lastAnswered: { round: 1, response: ANSWER },
  ...changes,
});
// Uma rodada nova emitida e ainda sem resposta: a última respondida é a anterior.
const openSecond = (changes = {}) => afterFirst({
  response: null,
  round: 2,
  progress: { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: false },
  lastAnswered: { round: 1, response: EARLIER },
  ...changes,
});
const LEGACY_HINT = "Obrigado por participar. Sua resposta está registrada e não pode ser trocada nesta pesquisa.";
const ROUND_HINT = "A escolha desta rodada está registrada e não pode ser trocada.";

test("o que o servidor diz das rodadas é conferido campo a campo", () => {
  assert.deepEqual(roundState(afterFirst()), {
    round: 1,
    progress: { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: true },
    lastAnswered: { round: 1, response: ANSWER },
    open: false,
  });
  assert.deepEqual(roundState(openSecond()), {
    round: 2,
    progress: { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: false },
    lastAnswered: { round: 1, response: EARLIER },
    open: true,
  });
  // Ninguém respondeu ainda: rodada 1 aberta, sem última respondida.
  assert.deepEqual(roundState(openSecond({ round: 1, lastAnswered: null, progress: { answeredRounds: 0, seenPairs: 0, totalPairs: 190, canContinue: false } })), {
    round: 1,
    progress: { answeredRounds: 0, seenPairs: 0, totalPairs: 190, canContinue: false },
    lastAnswered: null,
    open: true,
  });
  // Só o valor verdadeiro libera outra rodada.
  for (const value of ["true", 1, {}, null, undefined]) {
    assert.equal(roundState(afterFirst({ progress: { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: value } })).progress.canContinue, false, JSON.stringify(value));
  }
  // Progresso torto vale como não dito; a rodada continua valendo.
  for (const progress of [null, undefined, "x", 7, {}, { answeredRounds: 1, seenPairs: 30 }, { answeredRounds: -1, seenPairs: 30, totalPairs: 190 }, { answeredRounds: 1, seenPairs: 1.5, totalPairs: 190 }, { answeredRounds: 1, seenPairs: 30, totalPairs: 0 }, { answeredRounds: "1", seenPairs: 30, totalPairs: 190 }]) {
    const state = roundState(afterFirst({ progress }));
    assert.equal(state.progress, null, JSON.stringify(progress));
    assert.equal(state.round, 1);
  }
  // Mais confrontos vistos do que existem não passa do total.
  assert.equal(roundState(afterFirst({ progress: { answeredRounds: 9, seenPairs: 500, totalPairs: 190, canContinue: false } })).progress.seenPairs, 190);
  for (const lastAnswered of [null, undefined, "x", {}, { round: 0, response: ANSWER }, { round: 1 }, { round: 1, response: "x" }, { round: "1", response: ANSWER }]) {
    assert.equal(roundState(afterFirst({ lastAnswered })).lastAnswered, null, JSON.stringify(lastAnswered));
  }
});

test("um servidor de antes das rodadas não diz nada delas, e a tela fica como era", () => {
  const legacy = { survey: { id: PHOTO_SURVEY_ID, status: "open" }, draw: { groups: GROUPS }, response: ANSWER };
  assert.equal(roundState(legacy), NO_ROUNDS);
  assert.deepEqual(NO_ROUNDS, { round: 0, progress: null, lastAnswered: null, open: false });
  assert.ok(Object.isFrozen(NO_ROUNDS));
  // Sem número de rodada, o resto não vale: progresso solto não liga o botão.
  for (const round of [undefined, null, 0, -1, 1.5, "1", "2", true]) {
    assert.equal(roundState(afterFirst({ round })), NO_ROUNDS, JSON.stringify(round));
  }
  for (const empty of [null, undefined, {}, "x", 7]) assert.equal(roundState(empty), NO_ROUNDS);
  assert.equal(nextRoundNumber(NO_ROUNDS, "open"), 0);
  assert.deepEqual(registeredCopy(NO_ROUNDS, "open"), { hint: LEGACY_HINT, line: "", next: 0 });
  assert.deepEqual(registeredCopy(roundState(legacy), "open"), { hint: LEGACY_HINT, line: "", next: 0 });
  // E a resposta vai com o corpo de sempre, sem `round`.
  const confirmed = chooseChampion(atFinal(), "c3");
  assert.deepEqual(responseBody(confirmed, roundState(legacy).round), { answerId: UUID, pickIds: ["a1", "b2", "c3", "d4"], championId: "c3" });
});

test("\"Mais uma rodada\" só aparece com a pesquisa aberta e rodada por jogar", () => {
  // Respondida a última rodada, com confronto por ver: a próxima é a seguinte.
  assert.equal(nextRoundNumber(roundState(afterFirst()), "open"), 2);
  assert.equal(nextRoundNumber(roundState(afterFirst({ round: 4, progress: { answeredRounds: 4, seenPairs: 110, totalPairs: 190, canContinue: true } })), "open"), 5);
  // Fora da janela não há rodada nova, diga o servidor o que disser.
  for (const status of ["closed", "scheduled", "", undefined, null, "constructor"]) {
    assert.equal(nextRoundNumber(roundState(afterFirst()), status), 0, String(status));
  }
  // O servidor disse que não cabe outra.
  assert.equal(nextRoundNumber(roundState(afterFirst({ progress: { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: false } })), "open"), 0);
  // Vistos todos os confrontos, não cabe outra, mesmo com `canContinue` verdadeiro por engano.
  assert.equal(nextRoundNumber(roundState(afterFirst({ round: 10, progress: { answeredRounds: 10, seenPairs: 190, totalPairs: 190, canContinue: false } })), "open"), 0);
  assert.equal(nextRoundNumber(roundState(afterFirst({ round: 10, progress: { answeredRounds: 10, seenPairs: 190, totalPairs: 190, canContinue: true } })), "open"), 0);
  // Uma rodada nova já emitida e ainda sem resposta é a que continua.
  assert.equal(nextRoundNumber(roundState(openSecond()), "open"), 2);
  assert.equal(nextRoundNumber(roundState(openSecond({ round: 7 })), "open"), 7);
  assert.equal(nextRoundNumber(roundState(openSecond()), "closed"), 0);
  // A primeira rodada emitida e sem resposta não é "mais uma": a pessoa ainda não respondeu nenhuma.
  assert.equal(nextRoundNumber(roundState(openSecond({ round: 1, lastAnswered: null })), "open"), 0);
  // Sem progresso (a recusa de resposta repetida não o traz), sem botão.
  assert.equal(nextRoundNumber({ ...NO_ROUNDS, round: 2 }, "open"), 0);
  for (const empty of [null, undefined, {}]) assert.equal(nextRoundNumber(empty, "open"), 0);
});

test("a resposta registrada conta os confrontos com os números do servidor", () => {
  assert.deepEqual(registeredCopy(roundState(afterFirst()), "open"), {
    hint: ROUND_HINT,
    line: "Você já viu 30 de 190 confrontos.",
    next: 2,
  });
  // Os números são os que o servidor mandou: outra pesquisa, outro total.
  assert.equal(
    registeredCopy(roundState(afterFirst({ round: 3, progress: { answeredRounds: 3, seenPairs: 83, totalPairs: 120, canContinue: true } })), "open").line,
    "Você já viu 83 de 120 confrontos.",
  );
  // Vistos todos: a tela diz isso, sem botão.
  assert.deepEqual(registeredCopy(roundState(afterFirst({ round: 10, progress: { answeredRounds: 10, seenPairs: 190, totalPairs: 190, canContinue: false } })), "open"), {
    hint: ROUND_HINT,
    line: "Você viu todos os confrontos desta pesquisa.",
    next: 0,
  });
  // Pesquisa fora da janela: o texto de antes das rodadas, sem contagem e sem botão,
  // tenha a pessoa visto tudo ou não.
  for (const status of ["closed", "scheduled", undefined]) {
    assert.deepEqual(registeredCopy(roundState(afterFirst()), status), { hint: LEGACY_HINT, line: "", next: 0 }, String(status));
    assert.deepEqual(registeredCopy(roundState(afterFirst({ progress: { answeredRounds: 10, seenPairs: 190, totalPairs: 190, canContinue: false } })), status), { hint: LEGACY_HINT, line: "", next: 0 });
  }
  // Aberta, sem rodada por jogar e sem ter visto tudo (o servidor não deixou continuar): o texto de sempre.
  assert.deepEqual(registeredCopy(roundState(afterFirst({ progress: { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: false } })), "open"), { hint: LEGACY_HINT, line: "", next: 0 });
  // Sem progresso, o texto de sempre.
  assert.deepEqual(registeredCopy({ ...NO_ROUNDS, round: 2 }, "open"), { hint: LEGACY_HINT, line: "", next: 0 });
});

test("o destaque da capa: pela metade, depois sem resposta, depois com rodada por jogar", () => {
  const open = PHOTO_SURVEYS.map((survey) => ({ id: survey.id, status: "open" }));
  const all = PHOTO_SURVEYS.map((survey) => survey.id);
  const more = roundState(afterFirst());
  const done = roundState(afterFirst({ round: 10, progress: { answeredRounds: 10, seenPairs: 190, totalPairs: 190, canContinue: false } }));
  const NONE = { id: "", mode: "", round: 0 };
  // Sem nada respondido, a primeira aberta; não importa o que o servidor diga das outras.
  assert.deepEqual(coverFeature(open), { id: PHOTO_SURVEY_ID, mode: "start", round: 0 });
  assert.deepEqual(coverFeature(open, { answeredIds: [PHOTO_SURVEY_ID], rounds: new Map([[PHOTO_SURVEY_ID, more]]) }), { id: SECOND_SURVEY_ID, mode: "start", round: 0 }, "uma pesquisa por responder vem antes de outra rodada da já respondida");
  // A que ficou pela metade vem antes de todas, inclusive de uma ainda sem resposta.
  assert.deepEqual(coverFeature(open, { pendingId: CLOTHES_SURVEY_ID, answeredIds: [PHOTO_SURVEY_ID] }), { id: CLOTHES_SURVEY_ID, mode: "resume", round: 0 });
  // Uma rodada nova pela metade numa pesquisa já respondida também.
  assert.deepEqual(coverFeature(open, { pendingId: PHOTO_SURVEY_ID, answeredIds: all, rounds: new Map([[SECOND_SURVEY_ID, more]]) }), { id: PHOTO_SURVEY_ID, mode: "resume", round: 0 });
  // Pela metade e fechada não prende a capa.
  const secondClosed = open.map((view) => (view.id === SECOND_SURVEY_ID ? { ...view, status: "closed" } : view));
  assert.deepEqual(coverFeature(secondClosed, { pendingId: SECOND_SURVEY_ID }), { id: PHOTO_SURVEY_ID, mode: "start", round: 0 });
  // Respondidas todas: a primeira, na ordem da capa, em que ainda há rodada por jogar.
  assert.deepEqual(coverFeature(open, { answeredIds: all, rounds: new Map(all.map((id) => [id, more])) }), { id: PHOTO_SURVEY_ID, mode: "more", round: 2 });
  assert.deepEqual(
    coverFeature(open, { answeredIds: all, rounds: new Map([[PHOTO_SURVEY_ID, done], [SECOND_SURVEY_ID, done], [CELEBRITY_SURVEY_ID, roundState(afterFirst({ round: 3, progress: { answeredRounds: 3, seenPairs: 80, totalPairs: 190, canContinue: true } }))], [CLOTHES_SURVEY_ID, more]]) }),
    { id: CELEBRITY_SURVEY_ID, mode: "more", round: 4 },
  );
  // Uma rodada emitida e não tocada conta como rodada por jogar, com o número dela.
  assert.deepEqual(coverFeature(open, { answeredIds: all, rounds: new Map([[SECOND_SURVEY_ID, roundState(openSecond({ round: 5 }))]]) }), { id: SECOND_SURVEY_ID, mode: "more", round: 5 });
  // Fechada não entra, mesmo com confronto por ver.
  assert.deepEqual(coverFeature(secondClosed, { answeredIds: all, rounds: new Map([[SECOND_SURVEY_ID, more], [CLOTHES_SURVEY_ID, more]]) }), { id: CLOTHES_SURVEY_ID, mode: "more", round: 2 });
  // Vistos todos os confrontos de todas, ou sem notícia do servidor (servidor antigo, pedido que falhou): nenhuma.
  assert.deepEqual(coverFeature(open, { answeredIds: all, rounds: new Map(all.map((id) => [id, done])) }), NONE);
  assert.deepEqual(coverFeature(open, { answeredIds: all, rounds: new Map(all.map((id) => [id, NO_ROUNDS])) }), NONE);
  assert.deepEqual(coverFeature(open, { answeredIds: all }), NONE);
  assert.deepEqual(coverFeature([], {}), NONE);
  assert.deepEqual(coverFeature([{ id: "a", status: "closed" }]), NONE);
});

test("a resposta leva a rodada que o servidor numerou no sorteio", () => {
  const confirmed = chooseChampion(atFinal(), "c3");
  const base = { answerId: UUID, pickIds: ["a1", "b2", "c3", "d4"], championId: "c3" };
  assert.deepEqual(responseBody(confirmed, 1), { ...base, round: 1 }, "a primeira rodada também vai numerada");
  assert.deepEqual(responseBody(confirmed, 2), { ...base, round: 2 });
  assert.deepEqual(responseBody(confirmed, 11), { ...base, round: 11 });
  // Sem número do servidor, o corpo de sempre.
  assert.deepEqual(responseBody(confirmed), base);
  for (const round of [0, -1, 1.5, "2", null, undefined, Number.NaN]) assert.deepEqual(responseBody(confirmed, round), base, String(round));
  // Faltando escolha não há corpo, com rodada ou sem.
  assert.equal(responseBody(fresh(), 2), null);
  assert.equal(responseBody(atFinal(), 2), null);
});

test("o que se guarda de uma rodada não passa para outra", () => {
  const next = "0b0f6f0a-1111-4222-8333-444455556666";
  // A primeira rodada é guardada como antes das rodadas: sem número.
  assert.deepEqual(freshProgress(GROUPS, uuid, 1), fresh());
  assert.equal(Object.hasOwn(freshProgress(GROUPS, uuid, 1), "round"), false);
  for (const round of [0, undefined, null, "2", 1.5, -3]) assert.equal(Object.hasOwn(freshProgress(GROUPS, uuid, round), "round"), false, String(round));
  // Da segunda em diante o número vai junto, e as escolhas o mantêm.
  const second = freshProgress(GROUPS, uuid, 2);
  assert.deepEqual(second, { ...fresh(), round: 2 });
  const played = chooseChampion(play(second, "a1", "b2", "c3", "d4"), "c3");
  assert.equal(played.round, 2);
  assert.equal(goBack(played).round, 2);
  const saved = JSON.parse(JSON.stringify(played));
  // O mesmo sorteio, na mesma rodada: volta tudo, com o mesmo recibo.
  assert.deepEqual(restoreProgress(saved, GROUPS, () => next, 2), played);
  // Os mesmos grupos em outra rodada não trazem as escolhas nem o recibo.
  assert.deepEqual(restoreProgress(saved, GROUPS, () => next, 3), { ...freshProgress(GROUPS, () => next), round: 3 });
  assert.deepEqual(restoreProgress(saved, GROUPS, () => next, 1), freshProgress(GROUPS, () => next));
  assert.deepEqual(restoreProgress(saved, GROUPS, () => next), freshProgress(GROUPS, () => next), "sem rodada dita, vale a primeira");
  // O que ficou da primeira rodada não entra na segunda.
  const first = JSON.parse(JSON.stringify(chooseChampion(atFinal(), "c3")));
  assert.deepEqual(restoreProgress(first, GROUPS, () => next, 2), { ...freshProgress(GROUPS, () => next), round: 2 });
  assert.deepEqual(restoreProgress(first, GROUPS, () => next, 1), chooseChampion(atFinal(), "c3"), "e continua voltando na primeira");
  // Outro sorteio, na mesma rodada, começa do zero, como sempre.
  const other = [GROUPS[3], GROUPS[2], GROUPS[1], GROUPS[0]];
  assert.deepEqual(restoreProgress(saved, other, () => next, 2), { ...freshProgress(other, () => next), round: 2 });
  // Número de rodada adulterado no que foi guardado não vale como a rodada pedida.
  for (const round of ["2", 2.5, null, 0]) {
    assert.deepEqual(restoreProgress({ ...saved, round }, GROUPS, () => next, 2), { ...freshProgress(GROUPS, () => next), round: 2 }, String(round));
  }
});

test("uma rodada nova pela metade conta como pesquisa em andamento, e outra aba só confirma quando não sobra escolha guardada", () => {
  const tag = identityTag("pms_ana");
  const second = play(freshProgress(GROUPS, uuid, 2), "a1");
  // Respondida a primeira rodada e com escolhas da segunda: está em andamento, e continua contando como respondida.
  let text = savedProgressText(null, PHOTO_SURVEY_ID, { identity: tag, progress: second, answered: true });
  assert.equal(inProgressSurveyId(text, tag), PHOTO_SURVEY_ID);
  assert.deepEqual(answeredSurveyIds(text, tag), [PHOTO_SURVEY_ID]);
  assert.equal(inProgressSurveyId(text, identityTag("pms_bia")), "", "de outra identidade, não");
  // A segunda rodada emitida e não tocada não puxa a pessoa de volta.
  text = savedProgressText(null, PHOTO_SURVEY_ID, { identity: tag, progress: freshProgress(GROUPS, uuid, 2), answered: true });
  assert.equal(inProgressSurveyId(text, tag), "");
  // Escolhas sem número de rodada num registro respondido são resto da primeira rodada: não contam.
  text = savedProgressText(null, PHOTO_SURVEY_ID, { identity: tag, progress: play(fresh(), "a1"), answered: true });
  assert.equal(inProgressSurveyId(text, tag), "");

  // Outra aba confirmou: o registro diz que respondeu e não guarda mais escolha.
  assert.equal(answeredElsewhere({ identity: tag, progress: null, answered: true }), true);
  // Rodada nova em andamento: já respondeu antes, mas as escolhas estão lá. Ninguém confirmou nada.
  assert.equal(answeredElsewhere({ identity: tag, progress: second, answered: true }, 2), false);
  // A outra aba confirmou a rodada desta e já está na seguinte: esta precisa buscar a resposta.
  assert.equal(answeredElsewhere({ identity: tag, progress: second, answered: true }, 1), true);
  assert.equal(answeredElsewhere({ identity: tag, progress: { ...second, round: 3 }, answered: true }, 2), true);
  // Um servidor de antes das rodadas não diz a rodada: vale como a primeira.
  assert.equal(answeredElsewhere({ identity: tag, progress: play(fresh(), "a1"), answered: true }, 0), false);
  assert.equal(answeredElsewhere({ identity: tag, progress: play(fresh(), "a1"), answered: false }), false);
  assert.equal(answeredElsewhere({ identity: tag, progress: null, answered: false }), false);
  for (const empty of [null, undefined, {}]) assert.equal(answeredElsewhere(empty), false);
});

// Rodada contínua e resultado (ICM 76, #354) ---------------------------------

const roundsAfter = ({ answeredRounds = 1, seenPairs = 30, totalPairs = 190, canContinue = true, open = false, round = 1 } = {}) => roundState({
  round,
  progress: { answeredRounds, seenPairs, totalPairs, canContinue },
  lastAnswered: { round: answeredRounds, response: { championId: "x" } },
  response: open ? null : { championId: "x" },
});

test("depois de confirmar: a rodada seguinte abre sozinha enquanto houver confronto e a pesquisa estiver aberta", () => {
  assert.equal(afterConfirm(roundsAfter(), "open"), "next");
  assert.equal(afterConfirm(roundsAfter({ answeredRounds: 7, seenPairs: 189 }), "open"), "next");
});

test("depois de confirmar: vistos todos os confrontos, ou fora da janela, a tela vai ao resultado", () => {
  assert.equal(afterConfirm(roundsAfter({ seenPairs: 190, canContinue: false }), "open"), "result");
  assert.equal(afterConfirm(roundsAfter({ seenPairs: 190, canContinue: true }), "open"), "result");
  assert.equal(afterConfirm(roundsAfter({ canContinue: false }), "open"), "result");
  assert.equal(afterConfirm(roundsAfter(), "closed"), "result");
  assert.equal(afterConfirm(roundsAfter(), "scheduled"), "result");
});

test("depois de confirmar: um servidor de antes das rodadas fica na resposta registrada de sempre", () => {
  assert.equal(afterConfirm(NO_ROUNDS, "open"), "done");
  assert.equal(afterConfirm(roundState({ response: { championId: "x" } }), "open"), "done");
  assert.equal(afterConfirm(undefined, "open"), "done");
});

test("abrir uma pesquisa respondida sem toque mostra o resultado, mesmo com rodada emitida e não tocada", () => {
  const emitted = roundsAfter({ open: true, round: 2 });
  assert.equal(resultOnOpen(emitted, { auto: true, hasPicks: false }), true);
  // Quem já escolheu carta nesta rodada neste aparelho volta para o voto.
  assert.equal(resultOnOpen(emitted, { auto: true, hasPicks: true }), false);
  // O toque (Começar, Continuar votando) leva à rodada.
  assert.equal(resultOnOpen(emitted, { auto: false, hasPicks: false }), false);
  // Sem rodada respondida não há resultado: a primeira rodada abre.
  assert.equal(resultOnOpen(roundState({ round: 1, progress: null, lastAnswered: null, response: null }), { auto: true }), false);
  assert.equal(resultOnOpen(NO_ROUNDS, { auto: true }), false);
});

test("o resultado: a primeira colocada, até mais quatro, e as linhas de rodadas e confrontos", () => {
  const ranking = ["a", "b", "c", "d", "e", "f", "g"].map((cardId, index) => ({ cardId, points: 10 - index, finalWins: 0, screenWins: 0 }));
  const summary = resultSummary({ answeredRounds: 3, ranking }, roundsAfter({ answeredRounds: 3, seenPairs: 85 }));
  assert.equal(summary.first, "a");
  assert.deepEqual(summary.rest, ["b", "c", "d", "e"]);
  assert.equal(summary.roundsLine, "3 rodadas respondidas.");
  assert.equal(summary.seenLine, "Você viu 85 de 190 confrontos.");
  const one = resultSummary({ answeredRounds: 1, ranking: ranking.slice(0, 2) }, roundsAfter({ seenPairs: 190, canContinue: false }));
  assert.equal(one.roundsLine, "1 rodada respondida.");
  assert.equal(one.seenLine, "Você viu todos os confrontos desta pesquisa.");
  assert.deepEqual(one.rest, ["b"]);
});

test("o resultado só mostra cartas do catálogo do app, sem repetir, e o que vem torto vale como vazio", () => {
  const known = (id) => id !== "retirada";
  const summary = resultSummary({ answeredRounds: 2, ranking: [{ cardId: "retirada" }, { cardId: "a" }, { cardId: "a" }, { cardId: 7 }, null, { cardId: "b" }] }, NO_ROUNDS, known);
  assert.equal(summary.first, "a");
  assert.deepEqual(summary.rest, ["b"]);
  assert.equal(summary.seenLine, "");
  for (const raw of [null, undefined, {}, { ranking: "x" }, { answeredRounds: 0, ranking: [] }]) {
    const empty = resultSummary(raw, NO_ROUNDS);
    assert.equal(empty.first, "");
    assert.deepEqual(empty.rest, []);
    assert.equal(empty.roundsLine, "");
  }
});

test("todas as pesquisas pela metade neste aparelho, na ordem da capa", () => {
  const tag = identityTag("pms_conta");
  const groups = [["a", "b"], ["c", "d"]];
  let text = "";
  text = savedProgressText(text, PHOTO_SURVEYS[3].id, { identity: tag, progress: { ...freshProgress(groups), picks: ["a", null] } });
  text = savedProgressText(text, PHOTO_SURVEYS[0].id, { identity: tag, progress: { ...freshProgress(groups), picks: ["b", null] } });
  text = savedProgressText(text, PHOTO_SURVEYS[1].id, { identity: tag, progress: freshProgress(groups) });
  text = savedProgressText(text, PHOTO_SURVEYS[2].id, { identity: identityTag("pms_outra"), progress: { ...freshProgress(groups), picks: ["a", null] } });
  assert.deepEqual(inProgressSurveyIds(text, tag), [PHOTO_SURVEYS[0].id, PHOTO_SURVEYS[3].id]);
  assert.equal(inProgressSurveyId(text, tag), PHOTO_SURVEYS[0].id);
  assert.deepEqual(inProgressSurveyIds(text, ""), []);
});

test("o pedido do resultado vindo do feed: só `ver=resultado` vale", () => {
  assert.equal(resultRequested("?p=politica-2026-01&ver=resultado"), true);
  assert.equal(resultRequested("?ver=resultado&p=politica-2026-01"), true);
  for (const search of ["", "?p=politica-2026-01", "?p=politica-2026-01&ver=Resultado", "?ver=", "?ver=voto", undefined, null]) {
    assert.equal(resultRequested(search), false, String(search));
  }
});

test("links da própria página viram troca de visão; outras páginas e outros endereços, não (ICM 77)", () => {
  const base = "https://polimatch.com.br/?p=politica-2026-01";
  const [first, second] = PHOTO_SURVEYS;
  assert.equal(inPageSearch("./", base), "", "a capa");
  assert.equal(inPageSearch("/index.html", base), "", "index.html é a capa");
  assert.equal(inPageSearch(`./?p=${second.id}`, base), `?p=${second.id}`);
  assert.equal(inPageSearch(`./?p=${first.id}&ver=resultado`, base), `?p=${first.id}&ver=resultado`, "o resultado pedido pelo feed");
  assert.equal(inPageSearch(`./?ver=resultado&p=${first.id}&x=1`, base), `?p=${first.id}&ver=resultado`, "o endereço sai normalizado");
  assert.equal(inPageSearch("./?p=nao-existe", base), "", "código desconhecido cai na capa, como na abertura");
  for (const other of ["./meu-perfil.html", "./como-funciona.html", "./creditos.html", "./perfil.html?u=bia", "https://outro.site/?p=politica-2026-01", "mailto:a@b.c"]) {
    assert.equal(inPageSearch(other, base), null, other);
  }
  assert.equal(inPageSearch("http://[", base), null, "endereço que não se lê");
  assert.equal(inPageSearch("./", "nada"), null, "base que não se lê");
});

test("o resultado prévio conta os votos da pessoa: por carta e no total, incluindo cartas fora das cinco primeiras", () => {
  const ranking = [
    { cardId: "a", points: 7, finalWins: 1, screenWins: 4 },
    { cardId: "b", points: 3, finalWins: 0, screenWins: 3 },
    { cardId: "c", points: 1, finalWins: 0, screenWins: 1 },
    { cardId: "d", points: 1, finalWins: 0, screenWins: 1 },
    { cardId: "e", points: 1, finalWins: 0, screenWins: 1 },
    { cardId: "f", points: 0, finalWins: 0, screenWins: 0 },
  ];
  const summary = resultSummary({ answeredRounds: 2, ranking }, NO_ROUNDS);
  assert.equal(summary.votes.a, 5);
  assert.equal(summary.votes.b, 3);
  assert.equal(summary.totalVotes, 11);
  assert.equal(summary.votesLine, "11 votos seus até agora.");
  const one = resultSummary({ answeredRounds: 1, ranking: [{ cardId: "a", finalWins: 0, screenWins: 1 }] }, NO_ROUNDS);
  assert.equal(one.votesLine, "1 voto seu até agora.");
  assert.equal(resultSummary({ ranking: [{ cardId: "a", screenWins: -2, finalWins: "x" }] }, NO_ROUNDS).totalVotes, 0);
});

// Resultado final (ICM 82, #362).

test("resultado final: a tela é a final quando o servidor diz fechada; sem dizer, vale a pesquisa", () => {
  assert.equal(isFinalResult({ status: "closed" }, "open"), true);
  assert.equal(isFinalResult({ status: "open" }, "closed"), false, "vale o que o resultado diz");
  assert.equal(isFinalResult({}, "closed"), true, "servidor de antes: vale a pesquisa lida");
  assert.equal(isFinalResult(null, "closed"), true);
  assert.equal(isFinalResult(null, "open"), false);
  assert.equal(isFinalResult({ status: "scheduled" }, "closed"), false);
});

test("resultado final: votos e pontos por extenso, com vírgula e uma casa só quando precisa", () => {
  assert.equal(votesText(1), "1 voto");
  assert.equal(votesText(12), "12 votos");
  assert.equal(pointsText(1), "1 ponto");
  assert.equal(pointsText(4), "4 pontos");
  assert.equal(pointsText(12.4), "12,4 pontos");
  assert.equal(pointsText(2.25), "2,3 pontos");
  assert.equal(pointsText(0.96), "1 ponto");
  assert.equal(pointsText(-3), "0 pontos");
  assert.equal(pointsText(Number.NaN), "0 pontos");
});

test("resultado final: o geral com até cinco cartas conhecidas, votos, pontos e as linhas de pessoas", () => {
  const ranking = ["a", "retirada", "b", "a", "c", "d", "e", "f"].map((cardId, index) => ({ cardId, points: 20 - index, votes: 30 - index }));
  const summary = overallSummary({ overall: { people: 7, rankedPeople: 5, votes: 75, ranking } }, (id) => id !== "retirada");
  assert.equal(summary.first, "a");
  assert.deepEqual(summary.ranking.map((entry) => entry.cardId), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(summary.ranking[1], { cardId: "b", points: 18, votes: 28 });
  assert.equal(summary.votesLine, "75 votos no total.");
  assert.equal(summary.peopleLine, "Somado de 5 das 7 pessoas que responderam: o geral conta pessoas em blocos de 5.");
  const exact = overallSummary({ overall: { people: 10, rankedPeople: 10, votes: 1, ranking: [{ cardId: "a", points: 7, votes: 1 }] } });
  assert.equal(exact.peopleLine, "Somado de 10 pessoas.");
  assert.equal(exact.votesLine, "1 voto no total.");
  assert.equal(finalTabOnOpen(exact), "geral");
});

test("resultado final: geral vazio, ausente ou torto", () => {
  const empty = overallSummary({ overall: { people: 3, rankedPeople: 0, votes: 0, ranking: [] } });
  assert.deepEqual(empty, { first: "", ranking: [], people: 3, rankedPeople: 0, votes: 0, votesLine: "", peopleLine: "" });
  assert.equal(finalTabOnOpen(empty), "voce", "sem geral para mostrar, abre o da pessoa");
  assert.equal(overallSummary({}), null);
  assert.equal(overallSummary(null), null);
  assert.equal(overallSummary({ overall: { ranking: "x" } }), null);
  assert.equal(finalTabOnOpen(null), "voce");
  const crooked = overallSummary({ overall: { people: -1, rankedPeople: 9, votes: 1.5, ranking: [{ cardId: "a", points: "7", votes: -2 }, { cardId: 3 }] } });
  assert.deepEqual(crooked.ranking, [{ cardId: "a", points: 0, votes: 0 }]);
  assert.deepEqual([crooked.people, crooked.rankedPeople, crooked.votes, crooked.peopleLine], [0, 0, 0, ""]);
});

// --- Duelo de duas fotos (ICM 83, #367) ---

const DUELS = [["a1", "a2"], ["b1", "b2"], ["c1", "c2"]];
const freshDuel = () => freshProgress(DUELS, uuid);

test("duelo: o sorteio é de duelos quando toda tela tem duas cartas", async () => {
  const { isDuelGroups, isDuelProgress } = await import("./photo-survey-flow.js");
  assert.equal(isDuelGroups(DUELS), true);
  for (const groups of [GROUPS, [], null, [["a1", "a2"], ["b1"]], [["a1", "a2", "a3"]], "ab"]) assert.equal(isDuelGroups(groups), false);
  assert.equal(isDuelProgress(freshDuel()), true);
  assert.equal(isDuelProgress(fresh()), false);
  assert.equal(isDuelProgress(null), false);
  assert.deepEqual(freshDuel(), { groups: DUELS, picks: [null, null, null], championId: null, supers: [], answerId: UUID, step: 0 });
  assert.equal("supers" in fresh(), false, "o sorteio de quatro fotos fica como era");
  assert.deepEqual(freshProgress(DUELS, uuid, 3).round, 3);
});

test("duelo: escolher, pular e dar superlike andam de duelo em duelo", async () => {
  const { duelPick, duelSkip, duelView } = await import("./photo-survey-flow.js");
  let progress = freshDuel();
  assert.deepEqual(duelView(progress), { index: 0, total: 3, complete: false, cards: ["a1", "a2"], pickId: "", superlike: false, canUndo: false });
  assert.equal(duelPick(progress, "b1"), progress, "carta de outro duelo não vale");
  assert.equal(duelPick(progress, null), progress);
  progress = duelPick(progress, "a2");
  assert.deepEqual([progress.picks, progress.supers, progress.step], [["a2", null, null], [], 1]);
  assert.deepEqual(duelView(progress), { index: 1, total: 3, complete: false, cards: ["b1", "b2"], pickId: "", superlike: false, canUndo: true });
  progress = duelSkip(progress);
  assert.deepEqual([progress.picks, progress.step], [["a2", "", null], 2]);
  progress = duelPick(progress, "c1", { superlike: true });
  assert.deepEqual([progress.picks, progress.supers, progress.step], [["a2", "", "c1"], ["c1"], 3]);
  // Decididos todos, fica o último duelo na tela, com a escolha dele.
  assert.deepEqual(duelView(progress), { index: 2, total: 3, complete: true, cards: ["c1", "c2"], pickId: "c1", superlike: true, canUndo: true });
  assert.equal(duelPick(progress, "c2"), progress, "sem duelo aberto, o toque não muda nada");
  assert.equal(duelSkip(progress), progress);
});

test("duelo: voltar reabre o duelo anterior sem escolha e tira o superlike dele", async () => {
  const { duelPick, duelSkip, duelUndo } = await import("./photo-survey-flow.js");
  let progress = duelPick(freshDuel(), "a1", { superlike: true });
  progress = duelPick(progress, "b2");
  assert.equal(duelUndo(freshDuel()).step, 0, "no primeiro duelo não há para onde voltar");
  progress = duelUndo(progress);
  assert.deepEqual([progress.picks, progress.supers, progress.step], [["a1", null, null], ["a1"], 1]);
  progress = duelUndo(progress);
  assert.deepEqual([progress.picks, progress.supers, progress.step], [[null, null, null], [], 0]);
  // Escolher de novo sem superlike: a escolha troca e o superlike não volta.
  progress = duelPick(progress, "a2");
  assert.deepEqual([progress.picks, progress.supers], [["a2", null, null], []]);
  // Do fim (todos decididos) o voltar reabre o último.
  progress = duelSkip(duelSkip(progress));
  assert.equal(progress.step, 3);
  progress = duelUndo(progress);
  assert.deepEqual([progress.picks, progress.step], [["a2", "", null], 2]);
});

test("duelo: o corpo só sai com todos os duelos decididos, com o pulo vazio e os superlikes na ordem dos duelos", async () => {
  const { duelBody, duelPick, duelSkip } = await import("./photo-survey-flow.js");
  let progress = duelPick(freshDuel(), "a1");
  assert.equal(responseBody(progress), null);
  assert.equal(duelBody(fresh()), null, "o sorteio de quatro fotos não tem corpo de duelo");
  progress = duelPick(duelSkip(progress), "c2", { superlike: true });
  assert.deepEqual(responseBody(progress), { answerId: UUID, pickIds: ["a1", "", "c2"], superIds: ["c2"] });
  assert.deepEqual(responseBody(progress, 4), { answerId: UUID, pickIds: ["a1", "", "c2"], superIds: ["c2"], round: 4 });
  assert.deepEqual(duelBody({ ...progress, supers: ["c2", "a1", "zz", ""] }).superIds, ["a1", "c2"]);
  // Pular tudo é uma resposta: nada escolhido, tudo visto.
  const skipped = duelSkip(duelSkip(duelSkip(freshDuel())));
  assert.deepEqual(responseBody(skipped), { answerId: UUID, pickIds: ["", "", ""], superIds: [] });
  // O sorteio de quatro fotos segue com a campeã.
  let legacy = fresh();
  for (const id of ["a1", "b1", "c1", "d1"]) legacy = pickCard(legacy, id);
  assert.deepEqual(responseBody(chooseChampion(legacy, "c1")), { answerId: UUID, pickIds: ["a1", "b1", "c1", "d1"], championId: "c1" });
});

test("duelo: retoma o que estava salvo até o primeiro duelo sem decisão válida", async () => {
  const { duelPick, duelSkip } = await import("./photo-survey-flow.js");
  const saved = duelPick(duelSkip(duelPick(freshDuel(), "a2", { superlike: true })), "c1");
  assert.deepEqual(restoreProgress(JSON.parse(JSON.stringify(saved)), DUELS, uuid), saved);
  // Outro sorteio, ou outra rodada: começa do zero.
  assert.deepEqual(restoreProgress(saved, [["a1", "a2"], ["b1", "b2"], ["c1", "x9"]], uuid), freshProgress([["a1", "a2"], ["b1", "b2"], ["c1", "x9"]], uuid));
  assert.deepEqual(restoreProgress(saved, DUELS, uuid, 2), freshProgress(DUELS, uuid, 2));
  // Texto mexido: escolha de fora do duelo corta dali em diante, e o superlike sem escolha some.
  const forged = restoreProgress({ ...saved, picks: ["a2", "zz", "c1"], supers: ["a2", "c1", "c1", 7], step: 9 }, DUELS, uuid);
  assert.deepEqual([forged.picks, forged.supers, forged.step], [["a2", null, null], ["a2"], 1]);
  // `step` menor que o decidido vale: o resto volta a ficar por decidir.
  const rewound = restoreProgress({ ...saved, step: 1 }, DUELS, uuid);
  assert.deepEqual([rewound.picks, rewound.supers, rewound.step], [["a2", null, null], ["a2"], 1]);
  const noStep = restoreProgress({ groups: DUELS, picks: ["", "b1"], answerId: "torto" }, DUELS, uuid);
  assert.deepEqual([noStep.picks, noStep.supers, noStep.step, noStep.answerId], [["", "b1", null], [], 2, UUID]);
});

test("duelo: o resultado diz os superlikes e os pontos de cada carta", () => {
  const summary = resultSummary({
    answeredRounds: 1,
    ranking: [
      { cardId: "a", points: 3, finalWins: 0, screenWins: 1, superLikes: 1 },
      { cardId: "b", points: 2, finalWins: 0, screenWins: 2, superLikes: 0 },
      { cardId: "c", points: 1, finalWins: 0, screenWins: 1 },
    ],
  }, NO_ROUNDS);
  assert.deepEqual([summary.first, summary.rest], ["a", ["b", "c"]]);
  assert.deepEqual(summary.votes, { a: 1, b: 2, c: 1 });
  assert.deepEqual(summary.superLikes, { a: 1, b: 0, c: 0 });
  assert.deepEqual(summary.points, { a: 3, b: 2, c: 1 });
  assert.equal(summary.totalVotes, 4);
  // Pontos tortos do servidor valem zero: a tela não mostra o número.
  const odd = resultSummary({ ranking: [{ cardId: "a", points: -1, screenWins: 1 }, { cardId: "b", points: "9", screenWins: 1 }, { cardId: "c", screenWins: 1 }] }, NO_ROUNDS);
  assert.deepEqual(odd.points, { a: 0, b: 0, c: 0 });
});

test("lote só com duelos pulados conta como começado; o registro de um lote mais novo é reconhecido (ICM 83)", async () => {
  const { duelSkip, hasStartedPicks, savedLaterRound } = await import("./photo-survey-flow.js");
  const tag = identityTag("pms_ana");
  assert.equal(hasStartedPicks(freshDuel()), false, "duelo por decidir é null");
  assert.equal(hasStartedPicks(duelSkip(freshDuel())), true, "o pulo é uma decisão");
  assert.equal(hasStartedPicks(play(fresh(), "a1")), true);
  for (const empty of [null, undefined, {}, { picks: "abc" }]) assert.equal(hasStartedPicks(empty), false);
  // No lote 2, três pulos e nenhuma escolha: a pesquisa está em andamento.
  const skippedTwo = duelSkip(duelSkip(duelSkip(freshProgress(DUELS, uuid, 2))));
  const text = savedProgressText(null, PHOTO_SURVEY_ID, { identity: tag, progress: skippedTwo, answered: true });
  assert.equal(inProgressSurveyId(text, tag), PHOTO_SURVEY_ID);
  // O registro guarda um lote mais novo que o da resposta que chegou atrasada.
  assert.equal(savedLaterRound({ progress: skippedTwo }, 1), true);
  assert.equal(savedLaterRound({ progress: skippedTwo }, 2), false);
  assert.equal(savedLaterRound({ progress: freshDuel() }, 1), false, "sem número de rodada é a primeira");
  assert.equal(savedLaterRound({ progress: skippedTwo }, 0), true, "servidor que não diz a rodada vale como a primeira");
  for (const empty of [null, undefined, {}, { progress: null }]) assert.equal(savedLaterRound(empty, 1), false);
});

// Duelo esperto (ICM 85, #371) ----------------------------------------------

test("duelo esperto: os números da barra só entram quando o servidor manda os dois, inteiros", () => {
  const base = { answeredRounds: 2, seenPairs: 40, totalPairs: 190, canContinue: true };
  const state = (extra) => roundState({ round: 3, progress: { ...base, ...extra } }).progress;
  assert.deepEqual(state({ answeredDuels: 16, remainingDuels: 55 }), { ...base, answeredDuels: 16, remainingDuels: 55 });
  // Servidor de antes, ou número torto: o progresso é o de sempre, sem barra.
  for (const extra of [{}, { answeredDuels: 16 }, { remainingDuels: 55 }, { answeredDuels: -1, remainingDuels: 55 }, { answeredDuels: 16, remainingDuels: "55" }, { answeredDuels: 1.5, remainingDuels: 2 }]) {
    assert.deepEqual(state(extra), base, JSON.stringify(extra));
  }
});

test("duelo esperto: a barra anda em todo duelo, não volta de um lote para o outro e não enche antes do fim", async () => {
  const { DUEL_BAR_CEILING, duelBar } = await import("./photo-survey-flow.js");
  const progress = (answeredDuels, remainingDuels) => ({ answeredRounds: 1, seenPairs: 0, totalPairs: 190, canContinue: true, answeredDuels, remainingDuels });
  const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-12, `${message || ""} ${actual} para ${expected}`);
  // Sem os números do servidor não há barra.
  assert.equal(duelBar(null, 8, 0), null);
  assert.equal(duelBar({ answeredRounds: 1, seenPairs: 8, totalPairs: 190, canContinue: true }, 8, 0), null);
  assert.equal(duelBar(progress(0, 0), 0, 0), null, "nada feito e nada por fazer");
  // Primeiro lote: 8 duelos de uns 72. Cada duelo decidido anda o mesmo tanto,
  // e a conta guarda um duelo a mais: a barra não enche antes do fim.
  const first = progress(0, 72);
  assert.deepEqual(duelBar(first, 8, 0), { value: 0, left: 72 });
  near(duelBar(first, 8, 4).value, 4 / 73);
  near(duelBar(first, 8, 8).value, 8 / 73);
  assert.equal(duelBar(first, 8, 8).left, 64);
  assert.deepEqual(duelBar(first, 8, 99), duelBar(first, 8, 8), "mais decididos do que o lote tem: vale o lote");
  assert.deepEqual(duelBar(first, 8, -1), duelBar(first, 8, 0));
  // Com a estimativa certa, o lote seguinte começa onde este acabou.
  near(duelBar(progress(8, 64), 8, 0).value, duelBar(first, 8, 8).value);
  // A estimativa cresceu (a pessoa se contradisse): o lote parte de onde a
  // barra estava e segue andando em todo duelo, em passos menores.
  const grown = progress(40, 60);
  assert.equal(duelBar(grown, 8, 0, 0.5).value, 0.5);
  near(duelBar(grown, 8, 1, 0.5).value, 0.5 + 0.5 / 61);
  near(duelBar(grown, 8, 8, 0.5).value, 0.5 + (0.5 * 8) / 61);
  near(duelBar(grown, 8, 0).value, 40 / 101, "sem piso, é a conta do servidor");
  // Perto do fim: a barra não chega ao fim enquanto há duelo, e falta ao menos o que o lote tem.
  const last = progress(70, 1);
  assert.deepEqual(duelBar(last, 3, 0), { value: 70 / 74, left: 3 });
  near(duelBar(last, 3, 3).value, 73 / 74);
  assert.equal(duelBar(last, 3, 3).left, 0);
  assert.equal(duelBar(last, 3, 0, 5).value, DUEL_BAR_CEILING, "piso torto fica no teto");
  assert.equal(duelBar(last, 3, 0, Number.NaN).value, 70 / 74);
  // Dentro do lote a barra cresce a cada duelo, de qualquer piso, e não passa do teto.
  for (const [done, left, lot] of [[0, 77, 8], [8, 63, 8], [62, 6, 5], [130, 2, 2], [150, 1, 1]]) {
    for (const floor of [0, 0.3, 0.9, 0.98]) {
      let before = -1;
      for (let answered = 0; answered <= lot; answered += 1) {
        const { value } = duelBar(progress(done, left), lot, answered, floor);
        assert.ok(value > before && value < 1 && value <= DUEL_BAR_CEILING, `${done}+${left}, piso ${floor}, duelo ${answered}: ${before} -> ${value}`);
        before = value;
      }
    }
  }
  // Quem se contradiz lote após lote: a barra segue andando, sem chegar ao fim.
  let shown = 0;
  for (let lot = 0; lot < 12; lot += 1) {
    const end = duelBar(progress(8 * lot, 20), 8, 8, shown).value;
    assert.ok(end > shown && end < 1);
    shown = end;
  }
});

test("duelo esperto: os textos dizem quantos duelos faltam, e não quantos confrontos a pessoa viu", () => {
  const progress = (remainingDuels, seenPairs = 40) => ({ answeredRounds: 2, seenPairs, totalPairs: 190, canContinue: remainingDuels > 0, answeredDuels: 16, remainingDuels });
  const state = (value) => roundState({ round: 2, response: { answerId: "x" }, lastAnswered: { round: 2, response: { answerId: "x" } }, progress: value });
  assert.equal(registeredCopy(state(progress(55)), "open").line, "Faltam cerca de 55 duelos.");
  assert.equal(registeredCopy(state(progress(55)), "open").next, 3);
  assert.equal(registeredCopy(state(progress(1)), "open").line, "Falta cerca de 1 duelo.");
  assert.deepEqual(registeredCopy(state(progress(0, 190)), "open"), {
    hint: "A escolha desta rodada está registrada e não pode ser trocada.", line: "Você concluiu esta pesquisa.", next: 0,
  });
  const result = { ranking: [{ cardId: "a", points: 3, screenWins: 3, finalWins: 0 }], answeredRounds: 2 };
  assert.equal(resultSummary(result, state(progress(55))).seenLine, "Faltam cerca de 55 duelos.");
  assert.equal(resultSummary(result, state(progress(0, 190))).seenLine, "", "concluída: a tela já diz isso");
  // Servidor de antes do duelo esperto: os textos de sempre.
  const old = state({ answeredRounds: 2, seenPairs: 40, totalPairs: 190, canContinue: true });
  assert.equal(registeredCopy(old, "open").line, "Você já viu 40 de 190 confrontos.");
  assert.equal(resultSummary(result, old).seenLine, "Você viu 40 de 190 confrontos.");
});

// Tempo de decisão e aviso do duelo (ICM 86, #373, decisão 0015) ------------

// Um relógio com o tempo na mão do teste: `tick` anda os milissegundos.
async function testClock({ visible = true, times = [0, 0, 0] } = {}) {
  const { duelClock } = await import("./photo-survey-flow.js");
  let at = 5000;
  const clock = duelClock({ now: () => at, visible });
  clock.load(times);
  return { clock, tick: (ms) => { at += ms; } };
}

test("relógio do duelo: conta só o duelo que está na tela, e para na decisão", async () => {
  const { clock, tick } = await testClock();
  assert.deepEqual(clock.times(), [0, 0, 0]);
  tick(900);
  assert.deepEqual(clock.times(), [0, 0, 0], "sem duelo na tela nada conta");
  clock.show(0);
  tick(1200);
  assert.deepEqual(clock.times(), [1200, 0, 0], "a leitura já traz o trecho que está correndo");
  clock.stop();
  tick(240);
  assert.deepEqual(clock.times(), [1200, 0, 0], "decidido, o intervalo até o próximo duelo não conta");
  clock.show(1);
  tick(2500.4);
  clock.stop();
  clock.show(2);
  tick(700.6);
  clock.stop();
  assert.deepEqual(clock.times(), [1200, 2500, 701], "um inteiro por duelo");
  // Parar de novo, ou mostrar um duelo que não existe, não muda nada.
  clock.stop();
  for (const index of [-1, 3, 1.5, "0", null, undefined]) {
    clock.show(index);
    tick(400);
    clock.stop();
  }
  assert.deepEqual(clock.times(), [1200, 2500, 701]);
});

test("relógio do duelo: soma as vezes em que a pessoa voltou ao duelo com Voltar", async () => {
  const { clock, tick } = await testClock();
  clock.show(0);
  tick(1000);
  clock.stop();
  // O segundo duelo fica na tela um tempo, sem decisão, e a pessoa volta.
  clock.show(1);
  tick(300);
  clock.stop();
  clock.show(0);
  tick(2000);
  clock.stop();
  assert.deepEqual(clock.times(), [3000, 300, 0], "o primeiro soma as duas vezes; o segundo guarda o que ficou na tela");
  clock.show(1);
  tick(450);
  clock.stop();
  assert.deepEqual(clock.times(), [3000, 750, 0]);
  // A mesma tela redesenhada (um aviso, as fotos de novo) segue a mesma conta.
  clock.show(2);
  tick(100);
  clock.show(2);
  tick(100);
  clock.stop();
  assert.deepEqual(clock.times(), [3000, 750, 200]);
});

test("relógio do duelo: só corre com a página visível", async () => {
  const { clock, tick } = await testClock();
  clock.show(0);
  tick(800);
  clock.setVisible(false);
  tick(60000);
  assert.deepEqual(clock.times(), [800, 0, 0], "em segundo plano o tempo não conta");
  clock.setVisible(false);
  tick(60000);
  clock.setVisible(true);
  tick(500);
  assert.deepEqual(clock.times(), [1300, 0, 0], "de volta à tela, segue de onde parou");
  clock.setVisible(true);
  tick(200);
  clock.stop();
  assert.deepEqual(clock.times(), [1500, 0, 0], "avisar duas vezes que está visível não perde nem dobra tempo");
  // O duelo entra com a página escondida: só conta quando ela aparece.
  clock.setVisible(false);
  clock.show(1);
  tick(9000);
  clock.setVisible(true);
  tick(400);
  clock.stop();
  assert.deepEqual(clock.times(), [1500, 400, 0]);
  // Página que já abre escondida.
  const hidden = await testClock({ visible: false });
  hidden.clock.show(0);
  hidden.tick(5000);
  assert.deepEqual(hidden.clock.times(), [0, 0, 0]);
  hidden.clock.setVisible(true);
  hidden.tick(250);
  assert.deepEqual(hidden.clock.times(), [250, 0, 0]);
  // Só `true` é visível.
  for (const value of ["visible", 1, null, undefined]) {
    hidden.clock.setVisible(value);
    hidden.tick(1000);
  }
  assert.deepEqual(hidden.clock.times(), [250, 0, 0]);
});

test("relógio do duelo: corta em 10 minutos, não desconta tempo e não conta lote de tempo desconhecido", async () => {
  const { duelClock } = await import("./photo-survey-flow.js");
  const { clock, tick } = await testClock();
  clock.show(0);
  tick(86400000);
  assert.deepEqual(clock.times(), [600000, 0, 0]);
  clock.stop();
  clock.show(0);
  tick(5000);
  clock.stop();
  assert.deepEqual(clock.times(), [600000, 0, 0], "no teto, não passa");
  // Um relógio que anda para trás não desconta.
  clock.show(1);
  tick(1000);
  tick(-5000);
  clock.stop();
  assert.deepEqual(clock.times(), [600000, 0, 0]);
  // Retoma um lote com tempos guardados e soma neles.
  clock.load([1500, 700, 0]);
  tick(3000);
  clock.show(1);
  tick(300);
  clock.stop();
  assert.deepEqual(clock.times(), [1500, 1000, 0]);
  // `load` no meio de um duelo descarta o trecho que corria: vale o que chegou.
  clock.show(2);
  tick(999);
  clock.load([10, 20, 30]);
  tick(999);
  assert.deepEqual(clock.times(), [10, 20, 30]);
  // A leitura é uma cópia.
  clock.times()[0] = 77;
  assert.deepEqual(clock.times(), [10, 20, 30]);
  // Tempo desconhecido (lote começado no aplicativo de antes) ou lista torta: nada é contado.
  for (const list of [null, undefined, "123", [1, -1], [1, Number.NaN], [1, "2"], [1, null]]) {
    clock.load(list);
    clock.show(0);
    tick(1000);
    clock.stop();
    assert.equal(clock.times(), null, String(list));
  }
  // Sem `load`, o relógio não tem lote.
  const bare = duelClock();
  bare.show(0);
  bare.stop();
  assert.equal(bare.times(), null);
  // Valores quebrados ou acima do teto entram arredondados e cortados.
  clock.load([0.4, 1499.5, 700000]);
  assert.deepEqual(clock.times(), [0, 1500, 600000]);
});

test("relógio do duelo: a espera pelas fotos não conta, a não ser que a decisão chegue antes delas", async () => {
  const { clock, tick } = await testClock();
  // O caminho de sempre: o duelo é desenhado, as fotos chegam, a pessoa decide.
  clock.enter(0);
  tick(700);
  assert.deepEqual(clock.times(), [0, 0, 0], "esperando as fotos, a leitura não traz tempo");
  clock.show(0);
  tick(1200);
  assert.deepEqual(clock.times(), [1200, 0, 0]);
  clock.decide();
  assert.deepEqual(clock.times(), [1200, 0, 0], "com as fotos prontas, a espera fica de fora");
  // "Pular" antes de as fotos chegarem: vale o tempo desde que o duelo foi desenhado.
  tick(240);
  clock.enter(1);
  tick(650);
  clock.decide();
  assert.deepEqual(clock.times(), [1200, 650, 0], "a decisão não fica com zero por falta de medida");
  // Só o tempo com a página visível entra nessa espera.
  clock.enter(2);
  tick(300);
  clock.setVisible(false);
  tick(60000);
  clock.setVisible(true);
  tick(150);
  clock.decide();
  assert.deepEqual(clock.times(), [1200, 650, 450]);
  // Decidir de novo, sem duelo na tela, não soma nada.
  clock.decide();
  tick(500);
  clock.decide();
  assert.deepEqual(clock.times(), [1200, 650, 450]);

  // A tela redesenhada, ou o "Voltar", antes de as fotos chegarem: a espera é descartada.
  const other = await testClock();
  other.clock.enter(0);
  other.tick(900);
  other.clock.stop();
  other.clock.enter(0);
  other.tick(100);
  other.clock.enter(1);
  other.tick(100);
  other.clock.stop();
  assert.deepEqual(other.clock.times(), [0, 0, 0]);
  // Desenhado de novo, o duelo soma ao que já tinha contado com as fotos prontas.
  other.clock.enter(0);
  other.clock.show(0);
  other.tick(800);
  other.clock.stop();
  other.clock.enter(0);
  other.tick(5000);
  other.clock.show(0);
  other.tick(400);
  other.clock.decide();
  assert.deepEqual(other.clock.times(), [1200, 0, 0], "os dois trechos com as fotos na tela somam; a espera entre eles, não");
  // A espera somada à conta que o duelo já tinha (voltou a ele e pulou antes das fotos).
  other.clock.enter(0);
  other.tick(300);
  other.clock.decide();
  assert.deepEqual(other.clock.times(), [1500, 0, 0]);
  // As fotos prontas de um duelo que não é o desenhado: vale o duelo das fotos.
  other.clock.enter(1);
  other.tick(200);
  other.clock.show(2);
  other.tick(350);
  other.clock.decide();
  assert.deepEqual(other.clock.times(), [1500, 0, 350]);
  // A espera também para no teto, e lote de tempo desconhecido segue sem conta.
  other.clock.enter(1);
  other.tick(86400000);
  other.clock.decide();
  assert.deepEqual(other.clock.times(), [1500, 600000, 350]);
  other.clock.load(null);
  other.clock.enter(0);
  other.tick(1000);
  other.clock.decide();
  assert.equal(other.clock.times(), null);
  // Duelo que não existe: nada conta.
  const none = await testClock();
  for (const index of [-1, 3, 1.5, "0", null, undefined]) {
    none.clock.enter(index);
    none.tick(400);
    none.clock.decide();
  }
  assert.deepEqual(none.clock.times(), [0, 0, 0]);
  // Página escondida desde o desenho: a decisão que chega assim não tem espera para contar.
  const hidden = await testClock({ visible: false });
  hidden.clock.enter(0);
  hidden.tick(4000);
  hidden.clock.decide();
  assert.deepEqual(hidden.clock.times(), [0, 0, 0]);
});

test("relógio do duelo: os tempos que outra aba guardou entram sem tirar o duelo da tela", async () => {
  const { clock, tick } = await testClock();
  clock.enter(1);
  clock.show(1);
  tick(2000);
  // A outra aba guardou mais tempo neste duelo e no anterior: vale o guardado, e a conta segue dele.
  clock.adopt([900, 7000, 0]);
  assert.deepEqual(clock.times(), [900, 7000, 0], "o trecho que corria aqui não soma ao que a outra aba já contou");
  tick(1000);
  assert.deepEqual(clock.times(), [900, 8000, 0]);
  clock.decide();
  assert.deepEqual(clock.times(), [900, 8000, 0]);
  // Com a página escondida, o guardado entra e nada corre até ela aparecer.
  clock.enter(2);
  clock.show(2);
  tick(300);
  clock.setVisible(false);
  clock.adopt([900, 8000, 5000]);
  tick(60000);
  clock.setVisible(true);
  tick(200);
  clock.decide();
  assert.deepEqual(clock.times(), [900, 8000, 5200]);
  // Ainda esperando as fotos: os tempos trocam e a espera segue valendo para a decisão.
  clock.load([0, 0, 0]);
  clock.enter(0);
  tick(400);
  clock.adopt([100, 0, 0]);
  tick(250);
  clock.decide();
  assert.deepEqual(clock.times(), [750, 0, 0]);
  // Sem duelo na tela, só troca os tempos; tempo desconhecido para a conta.
  clock.adopt([1, 2, 3]);
  tick(999);
  assert.deepEqual(clock.times(), [1, 2, 3]);
  clock.enter(0);
  clock.show(0);
  clock.adopt(null);
  tick(999);
  clock.decide();
  assert.equal(clock.times(), null);
});

test("tempo do duelo: o lote retoma com os tempos guardados, zera no lote não tocado e fica sem tempo no lote de antes", async () => {
  const { duelPick, duelSkip, duelTimes, withDuelTimes } = await import("./photo-survey-flow.js");
  assert.deepEqual(duelTimes(freshDuel()), [0, 0, 0], "lote novo: zero em cada duelo");
  const picked = duelPick(freshDuel(), "a1");
  assert.equal(duelTimes(picked), null, "já começado e sem tempo guardado: desconhecido");
  assert.equal(duelTimes(duelSkip(freshDuel())), null, "o pulo também é decisão");
  assert.equal(duelTimes({ ...freshDuel(), step: 1 }), null);
  assert.deepEqual(duelTimes({ ...picked, ms: [1200.4, 0, 0] }), [1200, 0, 0]);
  assert.deepEqual(duelTimes({ ...freshDuel(), ms: [5, 6, 700000] }), [5, 6, 600000]);
  for (const ms of [[1, 2], [1, 2, 3, 4], [1, -2, 3], [1, "2", 3], [1, null, 3], "123", null, { length: 3 }]) {
    assert.equal(duelTimes({ ...picked, ms }), null, String(ms));
    assert.deepEqual(duelTimes({ ...freshDuel(), ms }), [0, 0, 0], String(ms));
  }
  assert.equal(duelTimes(fresh()), null, "o sorteio de quatro fotos não tem tempo");
  assert.equal(duelTimes(null), null);

  // As escolhas com os tempos do relógio: `ms` vai no fim, e some sem tempo conhecido.
  const timed = withDuelTimes(picked, [1200, 0, 0]);
  assert.deepEqual(timed, { ...picked, ms: [1200, 0, 0] });
  assert.equal(Object.keys(timed).at(-1), "ms");
  assert.equal("ms" in picked, false, "o progresso de quem chamou não muda");
  assert.deepEqual(withDuelTimes(timed, [1200.6, 300, 0]).ms, [1201, 300, 0]);
  for (const times of [null, undefined, [1, 2], [1, -2, 3], "123"]) {
    assert.deepEqual(withDuelTimes(timed, times), picked, String(times));
  }
  assert.deepEqual(withDuelTimes(fresh(), [1, 2, 3, 4]), fresh(), "o sorteio de quatro fotos fica como era");
  assert.deepEqual(freshDuel(), { groups: DUELS, picks: [null, null, null], championId: null, supers: [], answerId: UUID, step: 0 }, "o lote novo nasce sem `ms`");
});

test("tempo do duelo: guardado com as escolhas, volta ao retomar e vai no corpo como duelMs", async () => {
  const { duelBody, duelPick, duelSkip, duelUndo, withDuelTimes } = await import("./photo-survey-flow.js");
  let progress = withDuelTimes(duelPick(freshDuel(), "a2", { superlike: true }), [1200, 0, 0]);
  progress = withDuelTimes(duelSkip(progress), [1200, 800, 0]);
  // Escolher, pular e voltar carregam o tempo guardado sem mexer nele.
  assert.deepEqual(duelUndo(progress).ms, [1200, 800, 0]);
  assert.equal(responseBody(progress), null, "falta um duelo");
  const done = withDuelTimes(duelPick(progress, "c1"), [1200, 800, 4100]);
  assert.deepEqual(responseBody(done), { answerId: UUID, pickIds: ["a2", "", "c1"], superIds: ["a2"], duelMs: [1200, 800, 4100] });
  assert.deepEqual(responseBody(done, 2), { answerId: UUID, pickIds: ["a2", "", "c1"], superIds: ["a2"], duelMs: [1200, 800, 4100], round: 2 });
  assert.deepEqual(duelBody(done).duelMs, [1200, 800, 4100]);
  assert.notEqual(duelBody(done).duelMs, done.ms, "o corpo leva uma cópia");
  // Um tempo por duelo, inteiro e não negativo, até 10 minutos.
  assert.deepEqual(duelBody({ ...done, ms: [0.4, 1499.5, 86400000] }).duelMs, [0, 1500, 600000]);
  // Sem tempo, ou com tempo torto, o corpo é o de antes: a resposta vale do mesmo jeito.
  const plain = { answerId: UUID, pickIds: ["a2", "", "c1"], superIds: ["a2"] };
  assert.deepEqual(responseBody(withDuelTimes(done, null)), plain);
  for (const ms of [[1, 2], [1, 2, 3, 4], [1, -2, 3], [1, Number.NaN, 3], [1, "2", 3], "123", null]) {
    assert.deepEqual(responseBody({ ...done, ms }), plain, String(ms));
  }

  // Retomar: o que foi salvo volta igual, tempo incluído, na mesma ordem de campos.
  const saved = JSON.parse(JSON.stringify(progress));
  const restored = restoreProgress(saved, DUELS, uuid);
  assert.deepEqual(restored, progress);
  assert.equal(JSON.stringify(restored), JSON.stringify(progress), "a aba que compara o salvo com o que tem na tela não vê diferença");
  const later = withDuelTimes(duelPick(freshProgress(DUELS, uuid, 3), "a1"), [900, 0, 0]);
  assert.equal(JSON.stringify(restoreProgress(JSON.parse(JSON.stringify(later)), DUELS, uuid, 3)), JSON.stringify(later));
  // `step` menor que o decidido: os duelos voltam a ficar por decidir e seguem somando ao tempo que tinham.
  assert.deepEqual(restoreProgress({ ...saved, step: 1 }, DUELS, uuid).ms, [1200, 800, 0]);
  // Texto mexido: tempo torto some, e as escolhas ficam.
  for (const ms of [[1, 2], [1, -2, 3], [1, "2", 3], "123", { 0: 1 }]) {
    const forged = restoreProgress({ ...saved, ms }, DUELS, uuid);
    assert.equal("ms" in forged, false, String(ms));
    assert.deepEqual(forged.picks, ["a2", "", null]);
  }
  assert.deepEqual(restoreProgress({ ...saved, ms: [1.6, 2, 700000] }, DUELS, uuid).ms, [2, 2, 600000]);
  // Outro sorteio ou outra rodada: começa do zero, sem o tempo de antes.
  assert.equal("ms" in restoreProgress(saved, [["a1", "a2"], ["b1", "b2"], ["c1", "x9"]], uuid), false);
  assert.equal("ms" in restoreProgress(saved, DUELS, uuid, 2), false);
  // O sorteio de quatro fotos nunca guarda tempo.
  assert.equal("ms" in restoreProgress({ ...fresh(), ms: [1, 2, 3, 4] }, GROUPS, uuid), false);
});

test("tempo do duelo: o relógio e as escolhas de um lote inteiro, com Voltar e página escondida", async () => {
  const { duelPick, duelSkip, duelTimes, duelUndo, withDuelTimes } = await import("./photo-survey-flow.js");
  let progress = freshDuel();
  const { clock, tick } = await testClock({ times: duelTimes(progress) });
  // Como a página faz: o duelo é desenhado, as fotos chegam 80 ms depois, a
  // pessoa pensa e decide; "Voltar" tira o duelo da tela sem decisão.
  const decide = (change, ms, { leave = false } = {}) => {
    clock.enter(progress.step);
    tick(80);
    clock.show(progress.step);
    tick(ms);
    if (leave) clock.stop();
    else clock.decide();
    progress = withDuelTimes(change(progress), clock.times());
    tick(240);
  };
  decide((value) => duelPick(value, "a1"), 1500);
  decide((value) => duelPick(value, "b2"), 700);
  // Na terceira, a pessoa olha um pouco e volta à segunda.
  decide(duelUndo, 400, { leave: true });
  assert.deepEqual([progress.step, progress.ms], [1, [1500, 700, 400]]);
  decide((value) => duelPick(value, "b1", { superlike: true }), 2000);
  // Sai da página no meio da terceira e volta. Escondida, a página guarda o
  // que o relógio já contou: recarregada ali, o duelo retoma dos 700 ms.
  clock.enter(progress.step);
  clock.show(progress.step);
  tick(300);
  clock.setVisible(false);
  const kept = withDuelTimes(progress, clock.times());
  assert.deepEqual([kept.step, kept.picks, kept.ms], [2, ["a1", "b1", null], [1500, 2700, 700]]);
  assert.deepEqual(duelTimes(restoreProgress(JSON.parse(JSON.stringify(kept)), DUELS, uuid)), [1500, 2700, 700]);
  tick(120000);
  clock.setVisible(true);
  tick(200);
  clock.decide();
  progress = withDuelTimes(duelSkip(progress), clock.times());
  assert.deepEqual(responseBody(progress, 1), {
    answerId: UUID, pickIds: ["a1", "b1", ""], superIds: ["b1"], duelMs: [1500, 2700, 900], round: 1,
  });
});

test("aviso do duelo: tira-teima e confirmando; sem motivo, ou com motivo desconhecido, fica a linha de ajuda", async () => {
  const { duelNotice, duelNoticeText } = await import("./photo-survey-flow.js");
  assert.deepEqual(duelNotice("tiebreak"), { label: "Tira-teima", text: "suas respostas se cruzaram" });
  assert.deepEqual(duelNotice("proof"), { label: "Confirmando", text: "só para ter certeza" });
  assert.equal(duelNoticeText(duelNotice("tiebreak")), "Tira-teima · suas respostas se cruzaram");
  assert.equal(duelNoticeText(duelNotice("proof")), "Confirmando · só para ter certeza");
  for (const reason of ["", "outro", "Tiebreak", "PROOF", " proof", "toString", "constructor", "__proto__", null, undefined, 0, 1, true, {}, ["proof"]]) {
    assert.equal(duelNotice(reason), null, String(reason));
  }
  assert.ok(Object.isFrozen(duelNotice("proof")));
});

test("aviso do duelo: os motivos do lote vêm do sorteio, um por duelo; a API de antes não manda nenhum", async () => {
  const { lotReasons } = await import("./photo-survey-flow.js");
  assert.deepEqual(lotReasons({ groups: DUELS, reasons: ["tiebreak", "", "proof"] }, DUELS), ["tiebreak", "", "proof"]);
  assert.deepEqual(lotReasons({ groups: DUELS, reasons: ["", "", ""] }, DUELS), ["", "", ""]);
  // Motivo que este aplicativo não conhece vale como sem motivo; os outros ficam.
  assert.deepEqual(lotReasons({ reasons: ["proof", "novo", 7] }, DUELS), ["proof", "", ""]);
  assert.deepEqual(lotReasons({ reasons: ["proof", null, { reason: "proof" }] }, DUELS), ["proof", "", ""]);
  // A API de antes (sem `reasons`), ou lista que não se alinha aos duelos: nenhum aviso.
  for (const draw of [{ groups: DUELS }, {}, null, undefined, { reasons: null }, { reasons: "proof" }, { reasons: ["proof"] }, { reasons: ["proof", "", "", ""] }, { reasons: { length: 3 } }]) {
    assert.deepEqual(lotReasons(draw, DUELS), ["", "", ""], JSON.stringify(draw));
  }
  assert.deepEqual(lotReasons({ reasons: [] }, []), []);
  assert.deepEqual(lotReasons({ reasons: ["proof"] }, null), []);
  // A lista devolvida é nova: a do sorteio não é alterada nem compartilhada.
  const draw = { reasons: ["tiebreak", "", "proof"] };
  const reasons = lotReasons(draw, DUELS);
  reasons[0] = "";
  assert.deepEqual(draw.reasons, ["tiebreak", "", "proof"]);
});

test("faixa A seguir (ICM 87): primeiro o feed da pessoa na ordem do servidor, depois as abertas do site, as do mesmo assunto primeiro", async () => {
  const { DUEL_SUGGESTIONS_MAX, duelSuggestions, subjectFamily } = await import("./photo-survey-flow.js");
  assert.equal(DUEL_SUGGESTIONS_MAX, 6);
  const created = (index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  const photo = (index) => `11111111-0000-4000-8000-${String(index).padStart(12, "0")}`;
  const following = (index, title = `Criada ${index}`) => ({ kind: "following", survey: { id: created(index), title, coverPhotoId: photo(index), photoCount: 4, owner: { handle: "perfil_teste" } } });
  const suggested = (index) => ({ ...following(index), kind: "suggested" });
  const sponsored = (survey) => ({ kind: "sponsored", survey: { surveyId: survey.id, subject: survey.subject, question: survey.question, note: "" } });
  const site = (survey) => ({ kind: "site", id: survey.id, title: survey.question });
  const [first, second, celebrity, clothes, politics26, celebrity26, looks] = PHOTO_SURVEYS;
  const family = subjectFamily(first.subject);
  assert.equal(family, "política");
  assert.equal(subjectFamily("Política 2026"), family, "o ano não muda a família");
  assert.equal(subjectFamily(""), "");

  // Sem feed: só as do site, as do mesmo assunto primeiro, sem a da tela. É a ordem da folha "Trocar".
  const others = PHOTO_SURVEYS.filter((survey) => survey.id !== first.id);
  const sheet = [...others.filter((survey) => subjectFamily(survey.subject) === family), ...others.filter((survey) => subjectFamily(survey.subject) !== family)];
  assert.deepEqual(sheet.map((survey) => survey.id), [second.id, politics26.id, celebrity.id, clothes.id, celebrity26.id, looks.id]);
  // Com sete pesquisas no site (ICM 91, #378), as outras seis enchem a faixa.
  assert.equal(sheet.length, DUEL_SUGGESTIONS_MAX);
  assert.deepEqual(duelSuggestions({ feedItems: [], currentId: first.id, siteSurveys: PHOTO_SURVEYS, family }), sheet.map(site));
  // Numa pesquisa criada não há assunto: as do site ficam na ordem da capa. São
  // sete e a faixa leva seis: a última da ordem, a de looks, fica de fora.
  assert.deepEqual(duelSuggestions({ currentId: created(9), siteSurveys: PHOTO_SURVEYS, family: "" }).map((item) => item.id), PHOTO_SURVEYS.slice(0, DUEL_SUGGESTIONS_MAX).map((survey) => survey.id));
  assert.equal(PHOTO_SURVEYS[DUEL_SUGGESTIONS_MAX], looks);
  // Dentro da pesquisa de looks, as outras seis aparecem, na ordem da capa.
  assert.deepEqual(duelSuggestions({ feedItems: [], currentId: looks.id, siteSurveys: PHOTO_SURVEYS, family: subjectFamily(looks.subject) }).map((item) => item.id), PHOTO_SURVEYS.slice(0, 6).map((survey) => survey.id));

  // Com feed: a ordem do servidor; "Você está em dia" sai; a da tela sai; nada repete.
  const feedItems = [following(1), following(2), { kind: "caughtUp" }, suggested(3), sponsored(celebrity), sponsored(first), following(1)];
  const list = duelSuggestions({ feedItems, currentId: first.id, siteSurveys: PHOTO_SURVEYS, family });
  assert.deepEqual(list, [
    { kind: "created", id: created(1), title: "Criada 1", coverPhotoId: photo(1) },
    { kind: "created", id: created(2), title: "Criada 2", coverPhotoId: photo(2) },
    { kind: "created", id: created(3), title: "Criada 3", coverPhotoId: photo(3) },
    site(celebrity),
    // Sobrou lugar: as do site que o feed não trouxe, as de Política primeiro.
    site(second),
    site(politics26),
  ]);
  assert.equal(list.length, DUEL_SUGGESTIONS_MAX);
  // A pesquisa da tela é uma criada: ela sai mesmo vindo no feed.
  assert.deepEqual(duelSuggestions({ feedItems, currentId: created(2), siteSurveys: [], family: "" }).map((item) => item.id), [created(1), created(3), celebrity.id, first.id]);

  // O corte: por padrão 6; `limit` muda.
  const many = Array.from({ length: 9 }, (_, index) => following(index + 1));
  assert.deepEqual(duelSuggestions({ feedItems: many, currentId: first.id, siteSurveys: PHOTO_SURVEYS, family }).map((item) => item.id), many.slice(0, 6).map((item) => item.survey.id));
  assert.equal(duelSuggestions({ feedItems: many, limit: 2 }).length, 2);
  assert.equal(duelSuggestions({ feedItems: many, limit: 12 }).length, 9);
  for (const limit of [0, -1, 1.5, "3", null, Number.NaN]) assert.deepEqual(duelSuggestions({ feedItems: many, limit }), [], String(limit));

  // O título vai sem as pontas; o que é devolvido é só o contrato.
  assert.deepEqual(duelSuggestions({ feedItems: [following(1, "  Qual look?  ")] }), [{ kind: "created", id: created(1), title: "Qual look?", coverPhotoId: photo(1) }]);
  assert.deepEqual(duelSuggestions({ feedItems: [{ kind: "suggested", survey: { id: created(4), title: "Sem capa" } }] }), [{ kind: "created", id: created(4), title: "Sem capa", coverPhotoId: "" }]);
});

test("faixa A seguir: entrada que não é lista e item sem id ou sem título são ignorados, sem erro", async () => {
  const { duelSuggestions } = await import("./photo-survey-flow.js");
  assert.deepEqual(duelSuggestions(), []);
  assert.deepEqual(duelSuggestions({}), []);
  for (const bad of [undefined, null, "feed", 7, {}, { items: [] }]) {
    assert.deepEqual(duelSuggestions({ feedItems: bad, siteSurveys: bad, currentId: bad, family: "" }), [], JSON.stringify(bad));
  }
  const good = { kind: "following", survey: { id: "00000000-0000-4000-8000-000000000001", title: "Vale", coverPhotoId: "11111111-0000-4000-8000-000000000001" } };
  const feedItems = [
    null,
    "texto",
    { kind: "following" },
    { kind: "following", survey: null },
    { kind: "following", survey: { title: "sem id" } },
    { kind: "following", survey: { id: "", title: "id vazio" } },
    { kind: "following", survey: { id: 7, title: "id que não é texto" } },
    { kind: "following", survey: { id: "00000000-0000-4000-8000-000000000002" } },
    { kind: "following", survey: { id: "00000000-0000-4000-8000-000000000003", title: "   " } },
    { kind: "suggested", survey: { id: "00000000-0000-4000-8000-000000000004", title: 9 } },
    { kind: "sponsored", survey: { surveyId: "famosos-01" } },
    { kind: "sponsored", survey: { question: "sem id" } },
    { kind: "caughtUp" },
    { kind: "tipo-novo", survey: { id: "00000000-0000-4000-8000-000000000005", title: "tipo que este aplicativo não conhece" } },
    good,
  ];
  const siteSurveys = [null, 3, { id: "sem-pergunta", subject: "Roupas" }, { subject: "Roupas", question: "sem id" }, { id: "vale-01", subject: "Roupas", question: "Vale?" }];
  assert.deepEqual(duelSuggestions({ feedItems, siteSurveys, currentId: "x", family: "roupas" }), [
    { kind: "created", id: good.survey.id, title: "Vale", coverPhotoId: good.survey.coverPhotoId },
    { kind: "site", id: "vale-01", title: "Vale?" },
  ]);
  // As listas de entrada não são alteradas.
  assert.equal(feedItems.length, 15);
  assert.equal(siteSurveys.length, 5);
});

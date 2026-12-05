import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { PROFILE_CONSENT_VERSION } from "../../shared/profile.js";
import {
  HANDLE_CHOOSE_NOTE,
  HANDLE_LOCKED_NOTE,
  MARKS_NEED_REGISTRATION_NOTE,
  enableBody,
  enableProblem,
  feedEntries,
  feedHref,
  handleFromSearch,
  handleLockedOutcome,
  ownProfileCards,
  profileGridMarkup,
  profileLink,
  profileRefusal,
  profileState,
  publicProfileCards,
} from "./profile-view.js";

const [FIRST, SECOND, THIRD, FOURTH] = PHOTO_SURVEYS.map((survey) => survey.id);
const views = (statuses) => PHOTO_SURVEYS.map((survey, index) => ({ id: survey.id, status: statuses[index] }));

test("o link do perfil é o endereço público com o nome normalizado", () => {
  assert.equal(profileLink("Bia_23"), "https://polimatch.com.br/perfil.html?u=bia_23");
  assert.equal(profileLink(" bia "), "https://polimatch.com.br/perfil.html?u=bia");
});

test("o nome do perfil vem do endereço, normalizado; nome inválido ou reservado vale como nenhum", () => {
  assert.equal(handleFromSearch("?u=Bia_23"), "bia_23");
  assert.equal(handleFromSearch("?u=%20bia%20"), "bia");
  for (const search of ["", "?u=", "?u=ab", "?u=a-b-c", "?u=" + "a".repeat(21), "?u=admin", "?u=POLIMATCH", "?u=jo%C3%A3o", "?x=bia", null]) {
    assert.equal(handleFromSearch(search), "", String(search));
  }
});

test("o perfil da conta é conferido campo a campo", () => {
  const state = profileState({
    enabled: true,
    handle: "Bia",
    consentVersion: PROFILE_CONSENT_VERSION,
    surveys: [FIRST, "inventada", FIRST, 3],
    firstPlaces: [{ surveyId: FIRST, cardId: "a" }, { surveyId: "inventada", cardId: "a" }, { surveyId: SECOND, cardId: "retirada" }, { surveyId: FIRST, cardId: "b" }],
    canEnable: true,
  }, (id) => id !== "retirada");
  assert.equal(state.enabled, true);
  assert.equal(state.handle, "bia");
  assert.deepEqual(state.surveys, [FIRST]);
  assert.deepEqual([...state.firstPlaces], [[FIRST, "a"]]);
  assert.equal(state.canEnable, true);
  const empty = profileState(null);
  assert.equal(empty.enabled, false);
  assert.equal(empty.canEnable, false);
  assert.equal(empty.handle, "");
  assert.deepEqual(empty.surveys, []);
  assert.equal(empty.firstPlaces.size, 0);
  assert.equal(profileState({ enabled: "true", canEnable: 1 }).enabled, false);
});

test("o feed: abertas, respondidas e encerradas, na ordem das pesquisas, com o rótulo de cada estado", () => {
  const entries = feedEntries(views(["open", "open", "closed", "scheduled"]), {
    firstPlaces: new Map([[SECOND, "carta-2"], [THIRD, "carta-3"]]),
    answeredIds: [],
    pendingIds: [FIRST],
  });
  assert.deepEqual(entries, [
    { id: FIRST, status: "open", label: "Continuar", firstCardId: "" },
    { id: SECOND, status: "open", label: "Ver meu resultado", firstCardId: "carta-2" },
    // Encerrada (ICM 82): o resultado final, com o geral.
    { id: THIRD, status: "closed", label: "Ver resultado final", firstCardId: "carta-3" },
  ]);
});

test("o feed: sem resposta, Começar; o que o aparelho sabe respondido também vale, sem a carta", () => {
  const entries = feedEntries(views(["open", "open", "open", "closed"]), { answeredIds: [SECOND, FOURTH] });
  assert.deepEqual(entries.map((entry) => [entry.id, entry.label, entry.firstCardId]), [
    [FIRST, "Começar", ""],
    [SECOND, "Ver meu resultado", ""],
    [THIRD, "Começar", ""],
    [FOURTH, "Ver resultado final", ""],
  ]);
  // Rodada pela metade numa pesquisa respondida: Continuar, com a primeira
  // colocada. Encerrada, mesmo sem resposta e com escolha pela metade neste
  // aparelho: o resultado final (ICM 82).
  const pending = feedEntries(views(["open", "closed", "closed", "scheduled"]), { firstPlaces: new Map([[FIRST, "x"]]), pendingIds: [FIRST, SECOND] });
  assert.deepEqual(pending, [
    { id: FIRST, status: "open", label: "Continuar", firstCardId: "x" },
    { id: SECOND, status: "closed", label: "Ver resultado final", firstCardId: "" },
    { id: THIRD, status: "closed", label: "Ver resultado final", firstCardId: "" },
  ]);
  assert.deepEqual(feedEntries(null), []);
});

test("ligar: o nome precisa valer e o aceite precisa estar marcado; o aceite só vai marcado", () => {
  assert.equal(enableProblem({ handle: "ab", consent: true }).field, "handle");
  assert.equal(enableProblem({ handle: "admin", consent: true }).field, "handle");
  assert.equal(enableProblem({ handle: "bia_23", consent: false }).field, "consent");
  assert.equal(enableProblem({ handle: "Bia_23", consent: true }), null);
  assert.deepEqual(enableBody({ handle: " Bia ", surveys: [FIRST], consent: true, consentVersion: PROFILE_CONSENT_VERSION }), {
    enabled: true, handle: "bia", surveys: [FIRST], consentVersion: PROFILE_CONSENT_VERSION,
  });
  assert.deepEqual(enableBody({ handle: "bia", surveys: [], consent: false, consentVersion: PROFILE_CONSENT_VERSION }), { enabled: true, handle: "bia", surveys: [] });
});

test("cada recusa do servidor tem o seu texto e o seu campo", () => {
  const refusal = (status, code, reason) => profileRefusal({ status, code, body: { code, current: reason ? { reason } : undefined } });
  assert.deepEqual(refusal(409, "PROFILE_HANDLE_TAKEN"), { field: "handle", text: "Esse nome de perfil já está em uso. Escolha outro.", next: "" });
  assert.equal(refusal(400, "PROFILE_INVALID", "handle").field, "handle");
  assert.equal(refusal(400, "PROFILE_INVALID", "surveys").field, "");
  // O nome gravado não muda: a tela explica e busca o perfil de novo.
  assert.deepEqual(refusal(400, "PROFILE_INVALID", "handle-locked"), {
    field: "",
    text: "Este perfil já tem um nome, e o nome de perfil não muda depois de escolhido. Confira o nome no campo e tente de novo.",
    next: "reload",
  });
  assert.equal(refusal(400, "PROFILE_CONSENT_REQUIRED").field, "consent");
  assert.equal(refusal(403, "CPF_REGISTRATION_REQUIRED").next, "register");
  assert.equal(refusal(401, "PLAYER_SESSION_REQUIRED").next, "signin");
  assert.match(refusal(0, "NETWORK").text, /conexão/);
  assert.match(refusal(429, "RATE_LIMITED").text, /Muitas tentativas/);
  assert.match(refusal(500, "INTERNAL_ERROR").text, /Tente de novo/);
});

test("o perfil público: uma carta por pesquisa, só cartas do catálogo, e o texto do servidor como texto", () => {
  const cards = publicProfileCards({
    handle: "bia",
    surveys: [
      { surveyId: FIRST, subject: "Política", question: "Quem?", cardId: "a" },
      { surveyId: FIRST, subject: "Política", question: "Quem?", cardId: "b" },
      { surveyId: SECOND, subject: "<b>x</b>", question: 7, cardId: "c" },
      { surveyId: THIRD, subject: "Famosos", cardId: "retirada" },
      null,
    ],
  }, (id) => id !== "retirada");
  assert.deepEqual(cards, [
    { surveyId: FIRST, cardId: "a", subject: "Política", question: "Quem?" },
    { surveyId: SECOND, cardId: "c", subject: "<b>x</b>", question: "" },
  ]);
  assert.deepEqual(publicProfileCards({}), []);
});

test("depois de handle-locked: ligado em outra aba vale o servidor, sem falar de campo; desligado mantém o preenchido", () => {
  const enabled = profileState({ enabled: true, handle: "da_outra_aba", surveys: [FIRST], canEnable: true });
  assert.deepEqual(handleLockedOutcome(enabled), {
    keepForm: false,
    text: "Este perfil foi ligado em outra aba com o nome @da_outra_aba. Confira as marcações abaixo.",
  });
  assert.doesNotMatch(handleLockedOutcome(enabled).text, /campo/);
  const disabled = profileState({ enabled: false, handle: "da_outra_aba", surveys: [], canEnable: true });
  assert.deepEqual(handleLockedOutcome(disabled), {
    keepForm: true,
    text: "Este perfil já tem um nome, e o nome de perfil não muda depois de escolhido. Confira o nome no campo e tente de novo.",
  });
  assert.equal(handleLockedOutcome(null).keepForm, true);
});

test("perfil ligado sem cadastro: o aviso das marcações travadas", () => {
  assert.equal(MARKS_NEED_REGISTRATION_NOTE, "Para mudar as marcações, falta o cadastro com CPF.");
});

test("os avisos do nome de perfil: travado depois de gravado, e o cuidado antes de ligar", () => {
  assert.equal(HANDLE_LOCKED_NOTE, "O nome de perfil não muda depois de escolhido.");
  assert.equal(HANDLE_CHOOSE_NOTE, "Escolha com cuidado: o nome não muda depois.");
});

test("o endereço do cartão do feed: Ver meu resultado pede o resultado; os outros, a página da pesquisa", () => {
  const entries = feedEntries(views(["open", "open", "open", "closed"]), {
    firstPlaces: new Map([[FIRST, "a"], [FOURTH, "b"]]),
    answeredIds: [THIRD],
    pendingIds: [SECOND],
  });
  assert.deepEqual(entries.map((entry) => [entry.label, feedHref(entry)]), [
    ["Ver meu resultado", `./?p=${FIRST}&ver=resultado`],
    ["Continuar", `./?p=${SECOND}`],
    // Só este aparelho sabe que respondeu: a página de sempre, que retoma e mostra o resultado.
    ["Ver meu resultado", `./?p=${THIRD}`],
    // Encerrada: sempre o resultado final, com ou sem a primeira colocada da pessoa.
    ["Ver resultado final", `./?p=${FOURTH}&ver=resultado`],
  ]);
  assert.equal(feedHref({ id: FIRST, label: "Ver resultado final", firstCardId: "" }), `./?p=${FIRST}&ver=resultado`);
  assert.equal(feedHref({ id: FIRST, label: "Começar", firstCardId: "" }), `./?p=${FIRST}`);
});

test("Meu perfil mostra as pesquisas marcadas e respondidas, na ordem do site (ICM 77)", () => {
  const profile = profileState({ firstPlaces: [{ surveyId: THIRD, cardId: "c3" }, { surveyId: FIRST, cardId: "c1" }] });
  assert.deepEqual(ownProfileCards(profile, [THIRD, SECOND, FIRST]).map((card) => [card.surveyId, card.cardId]), [[FIRST, "c1"], [THIRD, "c3"]], "a marcada sem resposta não aparece");
  assert.deepEqual(ownProfileCards(profile, [FOURTH]), [], "a respondida sem marca não aparece");
  assert.deepEqual(ownProfileCards(profile, new Set([FIRST])).map((card) => card.subject), [PHOTO_SURVEYS[0].subject]);
  assert.deepEqual(ownProfileCards(null, [FIRST]), []);
});

test("a grade do perfil é a mesma marcação no perfil público e em Meu perfil, com o texto escapado (ICM 77)", () => {
  const art = () => ({ name: "A <b>", src: "/a.webp", srcset: "/a.webp 1x", width: 530, height: 742 });
  assert.equal(profileGridMarkup([], art), "");
  const markup = profileGridMarkup([{ surveyId: FIRST, cardId: "x", subject: "Política & <i>" }], art);
  assert.match(markup, /^<ul class="ps-profile-grid"><li><span class="ps-card" role="img" aria-label="A &lt;b&gt;"><img src="\/a\.webp"/);
  assert.match(markup, /<small>Política &amp; &lt;i&gt;<\/small><\/li><\/ul>$/);
  const publicPage = readFileSync(new URL("./public-profile-page.js", import.meta.url), "utf8");
  const myPage = readFileSync(new URL("./my-profile-page.js", import.meta.url), "utf8");
  assert.match(publicPage, /profileGridMarkup\(/);
  assert.match(myPage, /profileGridMarkup\(/);
  assert.doesNotMatch(myPage, /Ver como os outros veem/, "sai o botão de ver como os outros veem");
});

test("Como funciona fala do duelo de duas fotos, do pular e do superlike (ICM 83)", () => {
  const page = readFileSync(new URL("../como-funciona.html", import.meta.url), "utf8");
  assert.match(page, /<li><b>2<\/b><span>Duas fotos por vez: toque na que prefere\.<\/span><\/li>/);
  assert.match(page, /<li><b>3<\/b><span>Pule, dê superlike \(vale mais\) ou volte ao duelo anterior\.<\/span><\/li>/);
  assert.match(page, /<li><b>4<\/b><span>Troque de pesquisa quando quiser\.<\/span><\/li>/);
  assert.doesNotMatch(page, /quatro telas|final/);
  assert.doesNotMatch(page, /confirma/);
});

// O aceite de 05/12/2026 (ICM 88, #377) diz que a equipe pode analisar as
// respostas por pessoa. Os textos que falam de quem vê as escolhas passam a
// falar do que aparece em público.
test("Como funciona e Meu perfil falam do que aparece em público, sem prometer que ninguém vê as escolhas (ICM 88)", () => {
  const page = readFileSync(new URL("../como-funciona.html", import.meta.url), "utf8");
  assert.ok(page.includes('<p class="pm-note">Em público só aparece o resultado somado. A sua escolha só aparece no perfil que você ligar, e só nas pesquisas que marcar. A equipe do PoliMatch pode analisar as respostas por pessoa. Do CPF guardamos só um código, nunca o número.</p>'));
  assert.doesNotMatch(page, /só sai o resultado somado/);
  const myPage = readFileSync(new URL("./my-profile-page.js", import.meta.url), "utf8");
  assert.ok(myPage.includes('"Em público, ninguém vê as suas escolhas. Se você ligar, quem tiver o link vê a sua primeira colocada nas pesquisas que você marcar."'));
  assert.doesNotMatch(myPage, /"Ninguém vê as suas escolhas/);
});

test("pesquisa concluída pela pessoa: no feed fica Concluída e só leva ao resultado", async () => {
  const { feedEntries, profileState, feedHref } = await import("./profile-view.js");
  const { PHOTO_SURVEYS } = await import("../../shared/photo-survey.js");
  const [a, b] = PHOTO_SURVEYS;
  const profile = profileState({ firstPlaces: [{ surveyId: a.id, cardId: a.cardIds[0], done: true }, { surveyId: b.id, cardId: b.cardIds[0], done: false }] });
  assert.deepEqual([...profile.done], [a.id]);
  const entries = feedEntries([{ id: a.id, status: "open" }, { id: b.id, status: "open" }], { firstPlaces: profile.firstPlaces, doneIds: profile.done, pendingIds: [a.id] });
  assert.equal(entries[0].status, "done");
  assert.equal(entries[0].label, "Ver meu resultado");
  assert.match(feedHref(entries[0]), /ver=resultado/);
  assert.equal(entries[1].status, "open");
});

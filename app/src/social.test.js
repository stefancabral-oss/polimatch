// Telas sociais (ICM 81, #360, e ICM 79, #359): endereços, redução de foto,
// fotos pelo Blob, estado do perfil, ordem do feed na tela, atividade e
// insights. Só regras puras; o navegador é coberto por app/e2e/social.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { pageSearch, routeFromSearch, searchFor, socialHref, tabForRoute } from "./social-routes.js";
import { PhotoReduceError, REDUCE_STEPS, createProblem, drawNote, reducePhoto, reducedDimensions, roomForPhotos } from "./social-photo.js";
import { createPhotoCache } from "./social-photo-cache.js";
import {
  activityAvatar,
  activityLine,
  avatarMarkup,
  canPinMore,
  feedLayout,
  feedPostMarkup,
  followButton,
  insightsCopy,
  pointsText,
  profileHeaderMarkup,
  profileResponses,
  profileTiles,
  relativeTime,
  showShareInvite,
  socialRefusal,
  superLikesText,
  tileMarkup,
} from "./social-view.js";

const UUID = "0d3c6e7a-1b2c-4d5e-8f90-a1b2c3d4e5f6";
const SITE = PHOTO_SURVEYS[0].id;

test("endereços: cada tela social tem o seu, e o que não vale cai na capa", () => {
  assert.deepEqual(routeFromSearch(""), { kind: "home" });
  assert.deepEqual(routeFromSearch(`?p=${SITE}`), { kind: "survey", id: SITE, result: false });
  assert.deepEqual(routeFromSearch(`?p=${SITE}&ver=resultado`), { kind: "survey", id: SITE, result: true });
  assert.deepEqual(routeFromSearch(`?c=${UUID.toUpperCase()}`), { kind: "created", id: UUID });
  assert.deepEqual(routeFromSearch("?c=nao-e-uuid"), { kind: "home" });
  // Quem criou pede o duelo da própria pesquisa (ICM 84, #369).
  assert.deepEqual(routeFromSearch(`?c=${UUID}&ver=responder`), { kind: "created", id: UUID, answer: true });
  assert.deepEqual(routeFromSearch(`?c=${UUID}&ver=outra`), { kind: "created", id: UUID });
  for (const view of ["buscar", "criar", "atividade", "perfil"]) assert.deepEqual(routeFromSearch(`?v=${view}`), { kind: "view", view });
  assert.deepEqual(routeFromSearch("?v=outra"), { kind: "home" });
  assert.deepEqual(routeFromSearch("?u=Ana_01"), { kind: "user", handle: "ana_01" });
  assert.deepEqual(routeFromSearch("?u=a"), { kind: "home" }, "nome curto demais");
  assert.deepEqual(routeFromSearch("?p=desconhecida"), { kind: "home" });
  for (const search of ["", `?p=${SITE}`, `?c=${UUID}`, `?c=${UUID}&ver=responder`, "?v=criar", "?u=ana_01"]) assert.equal(searchFor(routeFromSearch(search)), search);
  assert.equal(socialHref.answerCreated(UUID), `./?c=${UUID}&ver=responder`);
});

test("links dentro da página: os sociais trocam de visão; outras páginas, não", () => {
  const base = "https://polimatch.com.br/?v=perfil";
  assert.equal(pageSearch("./?v=buscar", base), "?v=buscar");
  assert.equal(pageSearch(`./?c=${UUID}`, base), `?c=${UUID}`);
  assert.equal(pageSearch(socialHref.answerCreated(UUID), base), `?c=${UUID}&ver=responder`);
  assert.equal(pageSearch("./?u=Ana_01", base), "?u=ana_01");
  assert.equal(pageSearch("./", base), "");
  assert.equal(pageSearch("./index.html?v=criar", base), "?v=criar");
  assert.equal(pageSearch("./meu-perfil.html", base), null);
  assert.equal(pageSearch("https://exemplo.com/?v=criar", base), null);
});

test("rodapé: a rota diz qual botão acende", () => {
  assert.equal(tabForRoute({ kind: "home" }), "home");
  assert.equal(tabForRoute({ kind: "view", view: "buscar" }), "search");
  assert.equal(tabForRoute({ kind: "view", view: "criar" }), "create");
  assert.equal(tabForRoute({ kind: "view", view: "atividade" }), "activity");
  assert.equal(tabForRoute({ kind: "view", view: "perfil" }), "profile");
  assert.equal(tabForRoute({ kind: "user", handle: "ana_01" }), "");
  assert.equal(tabForRoute({ kind: "created", id: UUID }), "");
});

test("redução de foto: nunca aumenta, mantém a proporção e para no primeiro passo que cabe em 2 MB", async () => {
  assert.deepEqual(reducedDimensions(4032, 3024, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(reducedDimensions(3024, 4032, 1600), { width: 1200, height: 1600 });
  assert.deepEqual(reducedDimensions(800, 600, 1600), { width: 800, height: 600 }, "não aumenta");
  assert.deepEqual(reducedDimensions(10000, 1, 1600), { width: 1600, height: 1 }, "não chega a zero");
  const tries = [];
  let closed = false;
  const result = await reducePhoto({}, {
    decode: async () => ({ width: 4000, height: 3000, source: "imagem", close: () => { closed = true; } }),
    encode: async (source, size, quality) => {
      tries.push([size.width, quality]);
      return { size: tries.length < 3 ? 3 * 1024 * 1024 : 900 * 1024, type: "image/jpeg" };
    },
  });
  assert.deepEqual(tries, [[1600, 0.85], [1600, 0.72], [1280, 0.72]]);
  assert.deepEqual([result.width, result.height, result.blob.size], [1280, 960, 900 * 1024]);
  assert.equal(closed, true, "a imagem decodificada é solta");
  await assert.rejects(reducePhoto({}, { decode: async () => { throw new Error("x"); } }), (error) => error instanceof PhotoReduceError && error.code === "decode");
  await assert.rejects(
    reducePhoto({}, { decode: async () => ({ width: 10, height: 10, source: null }), encode: async () => ({ size: 3 * 1024 * 1024 }) }),
    (error) => error.code === "too-large",
  );
  assert.equal(REDUCE_STEPS[0].maxSide, 1600);
});

test("criar: título e de 4 a 20 fotos, e o aviso das fotos que ficam fora de cada rodada", () => {
  assert.equal(createProblem({ title: "  ", photos: 8 }).field, "title");
  assert.equal(createProblem({ title: "x".repeat(81), photos: 8 }).field, "title");
  assert.deepEqual(createProblem({ title: "Qual?", photos: 3 }), { field: "photos", text: "Escolha pelo menos 4 fotos (faltam 1)." });
  assert.equal(createProblem({ title: "Qual?", photos: 21 }).field, "photos");
  assert.equal(createProblem({ title: "Qual?", photos: 4 }), null);
  assert.equal(roomForPhotos(18, 5), 2);
  assert.equal(roomForPhotos(20, 1), 0);
  assert.equal(drawNote(3), "");
  assert.equal(drawNote(8), "Cada rodada mostra as 8 fotos, 4 por tela.");
  assert.match(drawNote(10), /^Cada rodada mostra 8 das 10 fotos/);
});

test("fotos pelo Blob: uma busca por foto, o endereço vai no img, e sair revoga tudo", async () => {
  const fetched = [];
  const revoked = [];
  let made = 0;
  const cache = createPhotoCache({
    fetchBlob: async (id) => { fetched.push(id); return { id }; },
    createUrl: (blob) => `blob:${blob.id}:${++made}`,
    revokeUrl: (url) => revoked.push(url),
  });
  const [first, again] = await Promise.all([cache.url("a"), cache.url("a")]);
  assert.equal(first, again);
  assert.deepEqual(fetched, ["a"]);
  const images = ["a", "b"].map((id) => ({ dataset: { photo: id }, isConnected: true, src: "" }));
  const container = { querySelectorAll: () => images };
  await cache.hydrate(container);
  assert.deepEqual(images.map((image) => image.src), ["blob:a:1", "blob:b:2"]);
  assert.equal(cache.size, 2);
  cache.releaseAll();
  assert.deepEqual(revoked.sort(), ["blob:a:1", "blob:b:2"]);
  assert.equal(cache.size, 0);
  const failing = createPhotoCache({ fetchBlob: async () => { throw new Error("404"); }, createUrl: () => "x", revokeUrl: () => {} });
  const broken = { dataset: { photo: "z" }, isConnected: true };
  await failing.hydrate({ querySelectorAll: () => [broken] });
  assert.equal(broken.dataset.failed, "true", "foto que falha fica marcada, sem quebrar a tela");
});

test("seguir: o botão diz Seguir, Solicitado (privado) ou Seguindo, e nada no próprio perfil", () => {
  assert.deepEqual(followButton({ relation: "none" }), { label: "Seguir", action: "follow", ghost: false });
  assert.deepEqual(followButton({ relation: "none", followsYou: true }), { label: "Seguir de volta", action: "follow", ghost: false });
  assert.deepEqual(followButton({ relation: "requested" }), { label: "Solicitado", action: "unfollow", ghost: true });
  assert.deepEqual(followButton({ relation: "following" }), { label: "Seguindo", action: "unfollow", ghost: true });
  assert.equal(followButton({ relation: "self" }), null);
});

test("perfil: a grade traz as fixadas no topo, depois as criadas e as do site; a aba Criadas só as criadas", () => {
  const profile = {
    pinned: [SITE, "c2"],
    answered: [{ surveyId: SITE, subject: "Política", question: "Quem?", cardId: "x", pinned: true }, { surveyId: "s2", subject: "Roupas", question: "Qual?", cardId: "y" }],
    created: [
      { id: "c1", title: "Nova", coverPhotoId: "p1", status: "active" },
      { id: "c2", title: "Velha", coverPhotoId: "p2", status: "removed" },
    ],
  };
  assert.deepEqual(profileTiles(profile).map((tile) => [tile.id, tile.pinned]), [[SITE, true], ["c2", true], ["c1", false], ["s2", false]]);
  assert.deepEqual(profileTiles(profile, "criadas").map((tile) => tile.id), ["c2", "c1"]);
  const tiles = profileTiles(profile);
  assert.equal(tiles.find((tile) => tile.id === "c2").removed, true);
  assert.equal(tiles.find((tile) => tile.id === "c1").href, "./?c=c1");
  assert.equal(tiles.find((tile) => tile.id === SITE).href, `./?p=${SITE}`);
  const created = tileMarkup(tiles.find((tile) => tile.id === "c1"));
  assert.match(created, /<img data-photo="p1" alt=""/);
  assert.doesNotMatch(created, / src=/, "a foto criada não leva src: vem pelo Blob");
  assert.doesNotMatch(created, /sp-tile-title/, "a peça é só a imagem, como no Instagram");
  assert.match(created, /aria-label="Nova"/, "o título fica no rótulo do link");
  assert.match(tileMarkup({ ...tiles.find((tile) => tile.id === "c1"), coverPhotoId: "" }), /<span class="sp-tile-title">Nova<\/span>/, "sem imagem, o título aparece");
  assert.match(tileMarkup(tiles[0], { pinMode: true }), /<button class="sp-tile" type="button" data-social="pin-toggle" data-id="[^"]+" aria-pressed="true" aria-label="Desafixar/);
  assert.equal(canPinMore({ pinned: ["a", "b"] }), true);
  assert.equal(canPinMore({ pinned: ["a", "b", "c"] }), false);
  assert.deepEqual(profileTiles({}), []);
});

test("perfil: a pesquisa do site encerrada aparece marcada e leva ao resultado final (ICM 82)", () => {
  const profile = {
    answered: [
      { surveyId: SITE, subject: "Política", question: "Quem?", cardId: "x", status: "closed" },
      { surveyId: "s2", subject: "Roupas", question: "Qual?", cardId: "y", status: "open" },
    ],
  };
  const [closed, open] = profileTiles(profile);
  assert.deepEqual([closed.closed, closed.href], [true, `./?p=${SITE}&ver=resultado`]);
  assert.deepEqual([open.closed, open.href], [false, "./?p=s2"]);
  const markup = tileMarkup(closed, { art: () => ({ src: "/x.webp" }) });
  assert.match(markup, /<span class="sp-tile-flag">Encerrada<\/span>/);
  assert.match(markup, /aria-label="Quem\? \(Política\), encerrada"/);
  assert.match(markup, /href="\.\/\?p=[^"]+&amp;ver=resultado"/);
  assert.doesNotMatch(tileMarkup(open, { art: () => ({ src: "/x.webp" }) }), /Encerrada/);
});

test("o selo Encerrada fica embaixo da imagem, longe do logo da carta, e em cima sem imagem (ICM 97)", () => {
  const closed = { kind: "site", id: "a", title: "Quem?", subject: "Política", cardId: "x", closed: true, href: "./?p=a" };
  // Com imagem, o selo vem depois da imagem: é ela que o CSS usa para descer o selo.
  assert.match(tileMarkup(closed, { art: () => ({ src: "/x.webp" }) }), /<img [^>]+><span class="sp-tile-flag">Encerrada<\/span>/);
  assert.match(tileMarkup(closed), /^<a [^>]+><span class="sp-tile-flag">Encerrada<\/span><span class="sp-tile-title">/);
  const css = readFileSync(new URL("./social.css", import.meta.url), "utf8");
  assert.match(css, /\.sp-tile-flag \{\s*position: absolute;\s*top: 6px;\s*left: 6px;/);
  assert.match(css, /\.sp-tile img ~ \.sp-tile-flag \{\s*top: auto;\s*bottom: 6px;\s*\}/);
  // A regra geral dos links (.sp-main a) herda a cor escura; a peça volta ao branco.
  assert.match(css, /\.sp-main a \{[^}]*color: inherit;/);
  const tileRule = css.indexOf(".sp-main a.sp-tile {");
  assert.ok(tileRule > css.indexOf(".sp-main a {"), "a regra da peça vem depois e é mais específica");
  assert.match(css.slice(tileRule), /^\.sp-main a\.sp-tile \{\s*color: #fff;\s*\}/);
});

test("feed na tela: Você está em dia só depois de pesquisa de quem a pessoa segue, e as sobras vão embaixo", () => {
  const following = { kind: "following", survey: { id: "f1" } };
  const suggested = { kind: "suggested", survey: { id: "s1" } };
  const sponsored = { kind: "sponsored", survey: { surveyId: SITE } };
  const full = feedLayout([following, suggested, { kind: "caughtUp" }, { ...suggested, survey: { id: "s2" } }, sponsored]);
  assert.deepEqual(full.head.map((item) => item.kind), ["following", "suggested"]);
  assert.equal(full.caughtUp, true);
  assert.deepEqual(full.tail.map((item) => item.kind), ["suggested", "sponsored"]);
  const fresh = feedLayout([{ kind: "caughtUp" }, suggested, sponsored]);
  assert.deepEqual([fresh.head.length, fresh.caughtUp, fresh.tail.length], [0, false, 2], "sem ninguém seguido, a frase não aparece");
  assert.deepEqual(feedLayout(null), { head: [], caughtUp: false, tail: [] });
});

test("cartões do feed: quem criou, a foto pelo Blob e Responder; patrocinado é do PoliMatch e diz Patrocinado", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  const post = feedPostMarkup({ kind: "suggested", survey: { id: UUID, title: "Qual <b>?", owner: { handle: "ana_01", avatarUrl: "https://lh3.example/a.jpg" }, photoCount: 8, coverPhotoId: "p1", createdAt: "2026-12-03T10:00:00Z" } }, { now });
  assert.match(post, /Sugerido para você/);
  assert.match(post, /@ana_01/);
  assert.match(post, /href="\.\/\?c=0d3c6e7a/);
  assert.match(post, /Qual &lt;b&gt;\?/, "o título vem escapado");
  assert.match(post, /<img data-photo="p1"/);
  const own = feedPostMarkup({ kind: "following", survey: { id: UUID, title: "T", owner: { handle: "ana_01" }, photoCount: 4, coverPhotoId: "p1", createdAt: "2026-12-03T10:00:00Z" } }, { now });
  assert.match(own, /<small>2 h<\/small>/);
  const ad = feedPostMarkup({ kind: "sponsored", survey: { surveyId: SITE, subject: "Política", question: "Quem você prefere?" } }, { fan: "<span>cartas</span>" });
  assert.match(ad, /PoliMatch/);
  assert.match(ad, /Patrocinado/);
  assert.match(ad, new RegExp(`href="\\./\\?p=${SITE}"`));
});

test("foto de perfil: só https, sem referência de origem; sem foto, a inicial", () => {
  assert.match(avatarMarkup({ handle: "ana", avatarUrl: "https://lh3.example/a.jpg" }), /<img src="https:\/\/lh3\.example\/a\.jpg" alt="" referrerpolicy="no-referrer"/);
  assert.match(avatarMarkup({ handle: "ana", avatarUrl: "http://inseguro/a.jpg" }), /<span>A<\/span>/);
  assert.match(avatarMarkup({ handle: "ana", avatarUrl: "javascript:alert(1)" }), /<span>A<\/span>/);
});

test("atividade: cada aviso com o texto e o destino; quem respondeu sem perfil ligado fica sem nome", () => {
  const actor = { handle: "bia_02" };
  assert.deepEqual(activityLine({ kind: "follow", actor }), { html: "<b>@bia_02</b> começou a seguir você.", href: "./?u=bia_02" });
  assert.equal(activityLine({ kind: "follow_request", actor }).html, "<b>@bia_02</b> pediu para seguir você.");
  assert.equal(activityLine({ kind: "follow_accepted", actor }).html, "<b>@bia_02</b> aceitou o seu pedido para seguir.");
  assert.deepEqual(activityLine({ kind: "answer", actor: null, survey: { id: UUID, title: "Qual <i>" } }), { html: "Uma pessoa respondeu a “Qual &lt;i&gt;”.", href: `./?c=${UUID}` });
  assert.equal(activityLine({ kind: "new_survey", actor, survey: { id: UUID, title: "T" } }).html, "<b>@bia_02</b> criou “T”.");
  assert.equal(activityLine({ kind: "desconhecido" }), null);
  const now = new Date("2026-12-03T12:00:00Z");
  assert.equal(relativeTime("2026-12-03T11:59:40Z", now), "agora");
  assert.equal(relativeTime("2026-12-03T11:55:00Z", now), "5 min");
  assert.equal(relativeTime("2026-12-03T09:00:00Z", now), "3 h");
  assert.equal(relativeTime("2026-12-01T12:00:00Z", now), "2 d");
  assert.equal(relativeTime("2026-11-05T12:00:00Z", now), "4 sem");
  assert.equal(relativeTime("lixo", now), "");
});

test("insights: com menos de 5 pessoas, só os números e o aviso; depois, o ranking com de quantas pessoas é", () => {
  const few = insightsCopy({ people: 3, rounds: 7, rankedPeople: 0, ranking: [] });
  assert.deepEqual([few.people, few.rounds, few.ranking], [3, 7, []]);
  assert.match(few.notice, /quando 5 pessoas responderem \(faltam 2\)/);
  assert.match(insightsCopy({ people: 0, rounds: 0, rankedPeople: 0, ranking: [] }).notice, /quando 5 pessoas responderem\. /);
  // Cinco ou mais responderam e não há bloco: parte só pulou (ICM 83).
  assert.match(insightsCopy({ people: 6, rounds: 6, rankedPeople: 0, ranking: [] }).notice, /quando 5 pessoas escolherem ao menos uma foto\. /);
  const many = insightsCopy({ people: 7, rounds: 20, rankedPeople: 5, ranking: [{ cardId: "p1", points: 9 }, { cardId: "p2", points: 4 }] });
  assert.equal(many.notice, "");
  assert.equal(many.ranking.length, 2);
  assert.match(many.rankedNote, /primeiras 5 pessoas/);
  assert.equal(insightsCopy({ people: 2, rankedPeople: 0, ranking: [{ cardId: "p1" }] }).ranking.length, 0, "sem bloco de 5, nenhum ranking aparece");
  assert.deepEqual([0, 1, 2, 1500].map(pointsText), ["0 pontos", "1 ponto", "2 pontos", "1.500 pontos"]);
});

test("recusas do servidor viram texto para a pessoa", () => {
  assert.match(socialRefusal({ status: 403, code: "CPF_REGISTRATION_REQUIRED" }), /cadastro com CPF/);
  assert.match(socialRefusal({ status: 403, code: "SOCIAL_PROFILE_REQUIRED" }), /Ligue o seu perfil/);
  assert.match(socialRefusal({ status: 409, code: "SOCIAL_PIN_LIMIT" }), /até 3/);
  assert.match(socialRefusal({ status: 429, code: "SOCIAL_UPLOAD_DAILY_LIMIT" }), /limite de fotos/);
  assert.match(socialRefusal({ status: 404, code: "x" }), /Não encontramos/);
  assert.equal(socialRefusal({ status: 500 }, "padrão"), "padrão");
});

test("as fotos das rotas sociais vêm por fetch com a sessão e Blob, nunca por img src direto", () => {
  const api = readFileSync(new URL("./social-api.js", import.meta.url), "utf8");
  assert.match(api, /fetchPhoto[^]*Authorization|auth\(key\)/);
  assert.match(api, /response\.blob\(\)/);
  for (const file of ["./social-page.js", "./social-view.js", "./photo-survey-page.js"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /src="[^"]*\/api\/social\/photos/, `${file}: img com a rota da foto`);
  }
  const page = readFileSync(new URL("./social-page.js", import.meta.url), "utf8");
  assert.match(page, /photos\.releaseAll\(\)/, "sair revoga as fotos");
  assert.match(page, /URL\.revokeObjectURL\(pick\.url\)/, "as prévias de Criar também");
});

test("toque em sugestão (ICM 87): manda os quatro campos com a sessão, e falha de envio não vira erro", async () => {
  const { sendSuggestionTap } = await import("./social-api.js");
  const tap = { fromSurveyId: SITE, toSurveyId: UUID, shownIds: [UUID, PHOTO_SURVEYS[1].id], position: 0 };
  const originalFetch = globalThis.fetch;
  const requests = [];
  try {
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };
    assert.equal(await sendSuggestionTap("pms_sessao", { ...tap, extra: "fica de fora" }), true);
    const [{ url, options }] = requests;
    assert.equal(url, "/api/social/suggestion-taps");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer pms_sessao");
    assert.equal(options.headers["Content-Type"], "application/json");
    assert.equal(options.keepalive, true, "o pedido termina mesmo se a página sair");
    assert.deepEqual(JSON.parse(options.body), tap);
    // O servidor de antes (sem a rota), a recusa e a rede caída: a promessa resolve, sem erro.
    for (const failure of [
      async () => ({ ok: false, status: 404, json: async () => ({ code: "NOT_FOUND" }) }),
      async () => ({ ok: false, status: 400, json: async () => ({ code: "SOCIAL_SUGGESTION_INVALID" }) }),
      async () => ({ ok: false, status: 500, json: async () => { throw new Error("sem corpo"); } }),
      async () => { throw new TypeError("rede caiu"); },
    ]) {
      globalThis.fetch = failure;
      assert.equal(await sendSuggestionTap("pms_sessao", tap), false);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// --- Reconhecimento de quem cria (ICM 90, #382, decisão 0019) ---

const statLabels = (markup) => [...markup.matchAll(/<span class="sp-stat"><b>([^<]*)<\/b><small>([^<]*)<\/small><\/span>/g)].map((match) => `${match[1]} ${match[2]}`);

test("perfil (ICM 90): quatro números, com respostas, só para quem tem pesquisa criada no ar; os outros ficam com três", () => {
  const counts = { surveys: 4, responses: 12, followers: 3, following: 2 };
  const onAir = { id: UUID, status: "active" };
  const creator = { handle: "ana", counts, created: [onAir] };
  assert.equal(profileResponses(creator), 12);
  const four = profileHeaderMarkup(creator);
  assert.deepEqual(statLabels(four), ["4 pesquisas", "12 respostas", "3 seguidores", "2 seguindo"]);
  assert.match(four, /class="sp-profile-head sp-profile-head--four"/);
  assert.match(four, /class="sp-stats sp-stats--four"/);
  // Zero respostas com pesquisa no ar ainda mostra o número; milhar com ponto.
  assert.deepEqual(statLabels(profileHeaderMarkup({ ...creator, counts: { ...counts, responses: 0 } }))[1], "0 respostas");
  assert.deepEqual(statLabels(profileHeaderMarkup({ ...creator, counts: { ...counts, responses: 1500 } }))[1], "1.500 respostas");

  const three = ["4 pesquisas", "3 seguidores", "2 seguindo"];
  for (const [label, profile] of [
    ["quem nunca criou", { handle: "bia", counts: { ...counts, responses: 0 }, created: [] }],
    ["só pesquisa removida (o dono ainda a vê na lista)", { handle: "bia", counts, created: [{ id: UUID, status: "removed" }] }],
    ["o servidor de antes, sem o campo", { handle: "bia", counts: { surveys: 4, followers: 3, following: 2 }, created: [onAir] }],
    ["número torto", { handle: "bia", counts: { ...counts, responses: "12" }, created: [onAir] }],
    ["número negativo", { handle: "bia", counts: { ...counts, responses: -1 }, created: [onAir] }],
    ["sem a lista das criadas", { handle: "bia", counts }],
  ]) {
    assert.equal(profileResponses(profile), null, label);
    const markup = profileHeaderMarkup(profile);
    assert.deepEqual(statLabels(markup), three, label);
    assert.doesNotMatch(markup, /--four|respostas/, label);
  }
  // O perfil fechado: o servidor manda nulo e a lista vazia. Três números, o primeiro com traço.
  const closed = profileHeaderMarkup({ handle: "caio", counts: { surveys: null, responses: null, followers: 3, following: 2 }, created: [] });
  assert.deepEqual(statLabels(closed), ["– pesquisas", "3 seguidores", "2 seguindo"]);
  assert.equal(profileResponses(null), null);
  assert.equal(profileResponses({}), null);
});

test("atividade (ICM 90): o marco diz a pesquisa e o número, leva à pesquisa e tem o sinal dele no lugar da foto", () => {
  const survey = { id: UUID, title: "Qual <i>" };
  assert.deepEqual(activityLine({ kind: "milestone", actor: null, survey, count: 5 }), { html: "Sua pesquisa “Qual &lt;i&gt;” chegou a 5 respostas.", href: `./?c=${UUID}` });
  assert.equal(activityLine({ kind: "milestone", actor: null, survey: { id: UUID, title: "T" }, count: 1000 }).html, "Sua pesquisa “T” chegou a 1.000 respostas.");
  assert.equal(activityLine({ kind: "milestone", actor: null, survey: { id: UUID, title: "" }, count: 25 }).html, "Sua pesquisa chegou a 25 respostas.");
  // Número fora da lista de marcos, ou torto, não vira linha.
  for (const count of [0, 1, 7, 26, 2000, "5", null, undefined, 5.5]) assert.equal(activityLine({ kind: "milestone", survey, count }), null, String(count));
  // Sem a pesquisa não há para onde levar.
  assert.equal(activityLine({ kind: "milestone", actor: null, survey: null, count: 5 }).href, "");
  // À esquerda: o sinal do marco; a foto de quem fez; ou o círculo vazio.
  const mark = activityAvatar({ kind: "milestone", actor: null, survey, count: 5 });
  assert.match(mark, /class="sp-avatar sp-avatar--mark"/);
  assert.match(mark, /<svg[^>]*aria-hidden="true"/);
  assert.match(activityAvatar({ kind: "follow", actor: { handle: "bia_02" } }), /<span>B<\/span>/);
  assert.match(activityAvatar({ kind: "answer", actor: null }), /sp-avatar--empty/);
  assert.match(activityAvatar({ kind: "milestone", actor: { handle: "bia_02" } }), /sp-avatar--mark/, "o marco não é de ninguém");
});

test("insights (ICM 90): as linhas novas só quando há o que dizer, e os superlikes de cada foto", () => {
  const base = { people: 7, rounds: 20, rankedPeople: 5, ranking: [{ cardId: "p1", points: 9, superLikes: 2 }, { cardId: "p2", points: 4, superLikes: 0 }, { cardId: "p3", points: 1 }] };
  const texts = (insights) => insightsCopy(insights).facts.map((fact) => fact.text);
  const full = insightsCopy({ ...base, last24h: 3, fromSuggestions: 2, nextMilestone: 10 });
  assert.deepEqual(full.facts, [
    { id: "last24h", text: "+3 nas últimas 24 horas" },
    { id: "fromSuggestions", text: "2 vieram pela faixa A seguir" },
    { id: "nextMilestone", text: "Faltam 3 para 10 respostas." },
  ]);
  assert.deepEqual(full.ranking.map((row) => row.superLikes), [2, 0, 0]);
  assert.deepEqual(full.ranking.map((row) => [row.cardId, row.points]), [["p1", 9], ["p2", 4], ["p3", 1]]);
  // Zero não vira linha: sobra só o que falta para o marco.
  assert.deepEqual(texts({ ...base, last24h: 0, fromSuggestions: 0, nextMilestone: 10 }), ["Faltam 3 para 10 respostas."]);
  // Singular e milhar.
  assert.deepEqual(texts({ ...base, people: 9, last24h: 1, fromSuggestions: 1, nextMilestone: 10 }), ["+1 nas últimas 24 horas", "1 veio pela faixa A seguir", "Falta 1 para 10 respostas."]);
  assert.deepEqual(texts({ ...base, people: 600, last24h: 1200, fromSuggestions: 0, nextMilestone: 1000 }), ["+1.200 nas últimas 24 horas", "Faltam 400 para 1.000 respostas."]);
  // Depois de 1.000 não há próximo marco.
  assert.deepEqual(texts({ ...base, people: 1200, last24h: 0, fromSuggestions: 0, nextMilestone: null }), []);
  // Marco que não é da lista, ou que já passou: nenhuma linha.
  for (const next of [7, 5, 0, "10", undefined]) assert.deepEqual(texts({ ...base, last24h: 0, fromSuggestions: 0, nextMilestone: next }), [], String(next));
  // Com menos de 5 pessoas: as linhas aparecem, a ordem e os superlikes não.
  const few = insightsCopy({ people: 3, rounds: 4, rankedPeople: 0, ranking: [{ cardId: "p1", points: 9, superLikes: 2 }], last24h: 3, fromSuggestions: 0, nextMilestone: 5 });
  assert.deepEqual(few.facts.map((fact) => fact.text), ["+3 nas últimas 24 horas", "Faltam 2 para 5 respostas."]);
  assert.deepEqual(few.ranking, []);
  // Com zero pessoas a linha do marco não aparece (o aviso do ranking já diz que são 5); a partir de 1, aparece.
  const none = { people: 0, rounds: 0, rankedPeople: 0, ranking: [], last24h: 0, fromSuggestions: 0, nextMilestone: 5 };
  assert.deepEqual(texts(none), []);
  assert.match(insightsCopy(none).notice, /quando 5 pessoas responderem\./);
  assert.deepEqual(texts({ ...none, fromSuggestions: 2 }), ["2 vieram pela faixa A seguir"], "quem tocou e ainda não respondeu");
  assert.deepEqual(texts({ ...none, people: 1, rounds: 1, last24h: 1 }), ["+1 nas últimas 24 horas", "Faltam 4 para 5 respostas."]);
  assert.deepEqual(texts({ ...none, people: 4, rounds: 4 }), ["Falta 1 para 5 respostas."]);
  assert.deepEqual([1, 2, 1500].map(superLikesText), ["1 superlike", "2 superlikes", "1.500 superlikes"]);
});

test("insights com o servidor de antes (ICM 90): sem os campos novos a tela fica como era, sem linha nova e sem superlike", () => {
  // O servidor de antes já mandava `superLikes` em cada foto, e não mandava
  // `last24h`: é por esse campo que o aplicativo sabe que pode mostrar.
  const old = insightsCopy({ people: 7, rounds: 20, rankedPeople: 5, ranking: [{ cardId: "p1", points: 9, superLikes: 2 }, { cardId: "p2", points: 4, superLikes: 1 }] });
  assert.deepEqual(old.facts, []);
  assert.deepEqual(old.ranking.map((row) => row.superLikes), [0, 0]);
  assert.equal(old.notice, "");
  assert.match(old.rankedNote, /primeiras 5 pessoas/);
  // Resposta vazia, nula ou torta: não quebra.
  for (const bad of [undefined, null, {}, { last24h: "3", fromSuggestions: 2, nextMilestone: 10 }, { last24h: 3.5 }]) {
    const copy = insightsCopy(bad);
    assert.deepEqual([copy.people, copy.rounds, copy.facts, copy.ranking], [0, 0, [], []], JSON.stringify(bad));
  }
  // Campos novos com valor torto ao lado de um `last24h` bom: só o bom vira linha.
  assert.deepEqual(insightsCopy({ people: 2, rounds: 2, rankedPeople: 0, ranking: [], last24h: 2, fromSuggestions: -4, nextMilestone: "5" }).facts, [{ id: "last24h", text: "+2 nas últimas 24 horas" }]);
});

test("a página de quem criou (ICM 90): o convite para compartilhar aparece logo depois de publicar e enquanto ninguém respondeu", () => {
  // Logo depois de publicar, com a contagem ainda por chegar, já lida ou com falha na leitura.
  for (const answered of [null, 0, 3]) assert.equal(showShareInvite({ justCreated: true, answered }), true, String(answered));
  // Nas outras visitas: só enquanto ninguém respondeu, e só quando a contagem veio do servidor.
  assert.equal(showShareInvite({ answered: 0 }), true);
  assert.equal(showShareInvite({ answered: 1 }), false);
  assert.equal(showShareInvite({ answered: 250 }), false);
  assert.equal(showShareInvite({ answered: null }), false, "sem saber quantas responderam, não há convite");
  assert.equal(showShareInvite(), false);
  // Pesquisa tirada do ar ou perfil desligado: ninguém abre o link, não há convite.
  for (const off of [{ removed: true }, { profileOff: true }]) {
    assert.equal(showShareInvite({ justCreated: true, answered: 0, ...off }), false, JSON.stringify(off));
    assert.equal(showShareInvite({ answered: 0, ...off }), false, JSON.stringify(off));
  }
  const page = readFileSync(new URL("./social-page.js", import.meta.url), "utf8");
  assert.match(page, /Mande para quem você quer que responda\./);
  // A página só conta zero respostas quando a contagem veio do servidor: numa falha ela mostra zeros.
  assert.match(page, /insightsRead = Boolean\(data\.value\);/);
  assert.match(page, /answered: insightsRead && myProfile \? copy\.people : null,/);
  // O aviso de publicada segue só logo depois de publicar.
  assert.match(page, /\$\{created \? '<p class="ps-done-note" role="status">Pesquisa publicada\./);
  // Um só "Compartilhar" por vez: o de cima no convite, o de baixo nas outras visitas.
  assert.match(page, /invite \? "" : '<button class="sp-btn" type="button" data-social="share-created">Compartilhar<\/button>'/);
  assert.match(page, /class="sp-btn sp-btn--primary" type="button" data-social="share-created"/);
  // O que é compartilhado segue sendo o link da pesquisa.
  assert.match(page, /const link = `https:\/\/polimatch\.com\.br\/\?c=\$\{encodeURIComponent\(id\)\}`/);
});

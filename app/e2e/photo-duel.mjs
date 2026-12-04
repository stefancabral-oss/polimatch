/**
 * Duelo de duas fotos (ICM 83, #367, decisão 0012): o percurso de uma
 * pesquisa do site no formato de duelos, no endereço dela.
 *
 * O servidor aqui é simulado, com as mesmas regras de shared/photo-survey.js
 * que a API usa: lotes de duelos entre cartas, resposta única por lote, duelo
 * pulado ("" em `pickIds`) e superlike (`superIds`). Ele guarda cada pedido,
 * para provar o que a página manda e quando. Os roteiros photo-survey.mjs e
 * site-shell.mjs seguem com o formato de antes (telas de quatro cartas e
 * final), que a página ainda sabe mostrar.
 *
 * Cenários:
 *   1. Caminho direto: duas fotos por vez, um toque por duelo, uma gravação
 *      por lote, sem final e sem aviso entre um lote e o seguinte.
 *   2. Pular, superlike e voltar: o que vai para o servidor.
 *   3. As duas fotos e a barra cabem na tela, em vários tamanhos.
 *   4. Recarregar no meio retoma o mesmo duelo, com as mesmas escolhas.
 *   5. Falha no envio do lote: as escolhas ficam, "Tentar de novo" não
 *      duplica; sem saber se chegou, não dá para voltar.
 *   6. Trocar de pesquisa: a folha, as do mesmo assunto primeiro, a troca sem
 *      recarregar e a volta ao mesmo duelo.
 *   7. Resultado: o superlike põe a foto na frente e aparece ao lado dos
 *      pontos; a linha diz quantos duelos faltam.
 *   8. Votação misturada: desligada por padrão; ligada, o lote seguinte vem
 *      de outra pesquisa.
 *   9. Sem duelo por fazer: o último lote leva ao resultado, com bem menos
 *      duelos que as 190 duplas (duelo esperto, ICM 85, #371).
 *  10. Segunda aba acompanha as escolhas do mesmo lote.
 *  11. Barra de andamento (ICM 85): uma linha no topo, sem número, que anda a
 *      cada duelo, volta com "Voltar" e segue de um lote para o outro.
 *
 * `POLIMATCH_E2E_SHOTS=<pasta>` grava capturas das telas principais.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium, webkit } from "playwright";
import {
  PHOTO_SURVEYS,
  drawCards,
  drawDuels,
  duelGroups,
  personalRanking,
  photoSurveyById,
  publicPhotoSurvey,
  seenPairKeys,
  surveyFinished,
  surveyProgress,
  totalPairCount,
  validateBracket,
} from "../../shared/photo-survey.js";
import ARTS from "../src/political-chromas.json" with { type: "json" };

const browserName = process.env.POLIMATCH_E2E_BROWSER || "chromium";
const appUrl = process.env.POLIMATCH_E2E_URL || "http://127.0.0.1:4173/";
const browserType = { chromium, webkit }[browserName];
if (!browserType) throw new Error(`Navegador não suportado: ${browserName}`);
const shotsDir = process.env.POLIMATCH_E2E_SHOTS || "";
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const SURVEY = PHOTO_SURVEYS[0];
const SECOND = PHOTO_SURVEYS[1];
const urlOf = (survey) => new URL(`?p=${survey.id}`, appUrl).href;
const IDENTITY_KEY = "polimatch:v3:recovery-key";
const MIX_KEY = "polimatch:votacao-misturada";
const KEY = `pms_${"duelo".padEnd(43, "x")}`;
const nameOf = new Map(ARTS.map((art) => [art.id, art.name]));
const DUELS = SURVEY.drawSize / 2;
const TOTAL_PAIRS = totalPairCount(SURVEY);

/** API simulada das pesquisas do site, no formato de duelos. */
function createServer() {
  const server = {
    requests: [],
    // As rodadas de cada identidade em cada pesquisa: `${pesquisa}:${chave}`.
    rounds: new Map(),
    // Falhas programadas: cada entrada é o status HTTP da próxima chamada.
    failResponse: [],
    // A resposta é gravada e a rede cai antes de a página saber.
    dropAfterApply: 0,
    // Um sorteio pedido sem `next` que o servidor atende antes do lote
    // seguinte e só chega à aba depois: { promise }. Vale para um pedido.
    staleDraw: null,
    calls(method, pattern) {
      return server.requests.filter((request) => request.method === method && pattern.test(request.pathname));
    },
    bodies(survey = SURVEY) {
      return server.calls("POST", new RegExp(`^/api/photo-surveys/${survey.id}/response$`)).map((request) => request.body);
    },
    draws(survey = SURVEY) {
      return server.calls("POST", new RegExp(`^/api/photo-surveys/${survey.id}/draw$`)).map((request) => request.body);
    },
    roundsOf(key = KEY, survey = SURVEY) {
      return server.rounds.get(`${survey.id}:${key}`) || [];
    },
    /**
     * Deixa a identidade a um lote do fim: joga no servidor, sem tela, os
     * lotes que faltam e deixa o último aberto.
     */
    playUntilLastRound(key = KEY, survey = SURVEY) {
      const slot = `${survey.id}:${key}`;
      for (;;) {
        const rounds = server.rounds.get(slot) || [];
        const shownIds = rounds.length ? drawDuels(survey, answered(rounds), (limit) => randomInt(limit)) : drawCards(survey, (limit) => randomInt(limit));
        const entry = { round: rounds.length + 1, shownIds, response: null };
        server.rounds.set(slot, [...rounds, entry]);
        const pickIds = duelGroups(shownIds).map((group) => group[0]);
        // O lote que, respondido, fecha a ordem inteira fica aberto.
        if (surveyFinished(survey, [...answered(rounds), { shownIds, pickIds, championId: "", superIds: [] }])) return entry;
        entry.response = { answerId: crypto.randomUUID(), pickIds, championId: "", superIds: [], respondedAt: new Date().toISOString() };
      }
    },
  };
  const answered = (rounds) => rounds.filter((entry) => entry.response)
    .map((entry) => ({ shownIds: entry.shownIds, pickIds: entry.response.pickIds, championId: entry.response.championId, superIds: entry.response.superIds }));
  const roundView = (survey, rounds, entry) => {
    const progress = surveyProgress(survey, answered(rounds), "open");
    const last = rounds.findLast((item) => item.response);
    return {
      survey: publicPhotoSurvey(survey, new Date()),
      draw: { groups: duelGroups(entry.shownIds) },
      response: entry.response,
      round: entry.round,
      progress: { ...progress, canContinue: progress.canContinue && rounds.every((item) => item.response) },
      lastAnswered: last ? { round: last.round, response: last.response } : null,
    };
  };
  server.handler = async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    const key = (request.headers().authorization || "").replace(/^Bearer /, "");
    let body = null;
    try {
      body = request.postDataJSON();
    } catch {
      body = null;
    }
    server.requests.push({ method, pathname, key, body });
    const send = (status, json) => route.fulfill({ status, json, headers: status === 429 ? { "Retry-After": "30" } : {} });
    if (pathname === "/api/me/profile" && method === "GET") {
      const firstPlaces = PHOTO_SURVEYS
        .map((survey) => ({ surveyId: survey.id, cardId: personalRanking(survey, answered(server.roundsOf(key, survey)))[0]?.cardId }))
        .filter((entry) => entry.cardId);
      return send(200, { enabled: false, handle: null, consentVersion: null, consentedAt: null, surveys: [], firstPlaces, canEnable: true });
    }
    const [, surveyId, action = ""] = pathname.match(/^\/api\/photo-surveys\/([^/]+)(?:\/(draw|response|result))?$/) || [];
    const survey = photoSurveyById(surveyId || "");
    if (!survey) return send(404, { error: "rota não simulada", code: "NOT_FOUND" });
    if (!action && method === "GET") return send(200, publicPhotoSurvey(survey, new Date()));
    if (!key.startsWith("pms_")) return send(401, { error: "sessão de jogador obrigatória", code: "PLAYER_SESSION_REQUIRED" });
    const slot = `${survey.id}:${key}`;
    const rounds = server.rounds.get(slot) || [];
    if (action === "result" && method === "GET") {
      const done = answered(rounds);
      return send(200, {
        surveyId: survey.id,
        status: "open",
        answeredRounds: done.length,
        seenAll: surveyFinished(survey, done),
        ranking: personalRanking(survey, done),
      });
    }
    if (action === "draw" && method === "POST") {
      const last = rounds.at(-1);
      const answeredLast = rounds.findLast((entry) => entry.response);
      if (server.staleDraw && body?.next !== true && answeredLast) {
        // O que o servidor diria antes de emitir o lote seguinte; a resposta atrasa.
        const view = roundView(survey, rounds.slice(0, rounds.indexOf(answeredLast) + 1), answeredLast);
        const hold = server.staleDraw;
        server.staleDraw = null;
        await hold.promise;
        return send(200, view);
      }
      if (!last) {
        server.rounds.set(slot, [{ round: 1, shownIds: drawCards(survey, (limit) => randomInt(limit)), response: null }]);
      } else if (body?.next === true && last.response) {
        // Como no servidor (ICM 85): só o que as respostas ainda não ordenam; sem duelo por fazer, não há lote.
        const shownIds = drawDuels(survey, answered(rounds), (limit) => randomInt(limit));
        if (shownIds.length) server.rounds.set(slot, [...rounds, { round: last.round + 1, shownIds, response: null }]);
      }
      const current = server.rounds.get(slot);
      return send(200, roundView(survey, current, current.at(-1)));
    }
    if (action === "response" && method === "POST") {
      if (server.failResponse.length) {
        const status = server.failResponse.shift();
        return send(status, status === 429 ? { error: "muitas requisições", code: "RATE_LIMITED", retryAfterSeconds: 30 } : { error: "erro interno", code: "INTERNAL_ERROR" });
      }
      const invalid = (reason) => send(400, { error: "resposta não corresponde ao sorteio", code: "PHOTO_SURVEY_RESPONSE_INVALID", current: { reason } });
      const target = rounds.find((entry) => entry.round === body?.round);
      if (!target) return invalid("round");
      if (target.response) {
        const same = target.response.answerId === body?.answerId && JSON.stringify(target.response.pickIds) === JSON.stringify(body?.pickIds);
        if (same) return send(200, { status: "alreadyProcessed", ...roundView(survey, rounds, target) });
        return send(409, { error: "esta rodada já foi respondida", code: "PHOTO_SURVEY_ALREADY_ANSWERED", current: target.response });
      }
      const checked = validateBracket(survey, target.shownIds, { pickIds: body?.pickIds, championId: body?.championId, superIds: body?.superIds });
      if (!checked.ok) return invalid(checked.reason);
      target.response = { answerId: body.answerId, pickIds: checked.pickIds, championId: checked.championId, superIds: checked.superIds, respondedAt: new Date().toISOString() };
      if (server.dropAfterApply > 0) {
        server.dropAfterApply -= 1;
        return route.abort("connectionreset");
      }
      return send(200, { status: "created", ...roundView(survey, rounds, target) });
    }
    return send(404, { error: "rota não simulada", code: "NOT_FOUND" });
  };
  return server;
}

const browser = await browserType.launch();
const contexts = [];
const pageErrors = [];

async function newContext(server, { width = 390, height = 844, mix = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
  contexts.push(context);
  await context.addInitScript(([name, key, mixName, mixValue]) => {
    if (!localStorage.getItem(name)) localStorage.setItem(name, key);
    if (mixValue !== null && localStorage.getItem(mixName) === null) localStorage.setItem(mixName, mixValue);
  }, [IDENTITY_KEY, KEY, MIX_KEY, mix]);
  await context.route("https://accounts.google.com/gsi/client", (route) => route.fulfill({ contentType: "application/javascript", body: "" }));
  await context.route(/\/api(?:\/|$)/, server.handler);
  return context;
}

async function open(context, survey = SURVEY) {
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(urlOf(survey), { waitUntil: "domcontentloaded" });
  return page;
}

const step = (page, text) => page.waitForFunction((expected) => document.querySelector("#ps-step")?.textContent === expected, text, { timeout: 15000 });
const duelStep = (number, { total = DUELS, round = 1 } = {}) => `${round >= 2 ? `Rodada ${round} · ` : ""}Duelo ${number} de ${total}`;
const begin = (page) => page.locator("#ps-action:not([disabled])", { hasText: "Começar" }).click();
const ready = (page) => page.locator('.ps-grid--duel[data-ready="true"]').waitFor({ timeout: 20000 });
const cardIds = (page) => page.locator(".ps-grid--duel button[data-card]").evaluateAll((buttons) => buttons.map((button) => button.dataset.card));
const act = (page, action) => page.locator(`.ps-actions [data-action="${action}"]`);
const hint = (page) => page.locator(".ps-hint").first().innerText();
const fits = (page) => page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth);
const shot = async (page, name) => {
  if (!shotsDir || browserName !== "chromium") return;
  // As fotos aparecem com uma transição curta: a captura espera ela acabar.
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${shotsDir}/${name}.png` });
};

/** Toca numa das duas fotos do duelo na tela e devolve o código dela. */
async function tap(page, position = 0) {
  await ready(page);
  const button = page.locator(".ps-grid--duel button[data-card]:not([disabled])").nth(position);
  const id = await button.getAttribute("data-card");
  await button.click();
  return id;
}

/** Abre a pesquisa e para no primeiro duelo. */
async function start(server, options) {
  const page = await open(await newContext(server, options));
  await begin(page);
  await step(page, duelStep(1));
  await ready(page);
  return page;
}

/** Decide os duelos de `from` até `to` (por padrão, o último do lote), tocando na foto da esquerda. */
async function finishBatch(page, { from = 1, total = DUELS, to = total, round = 1 } = {}) {
  const picks = [];
  for (let duel = from; duel <= to; duel += 1) {
    await step(page, duelStep(duel, { total, round }));
    picks.push(await tap(page, 0));
  }
  return picks;
}

let currentScenario = "";
let failures = 0;
async function scenario(name, run) {
  currentScenario = name;
  const before = pageErrors.length;
  try {
    await run();
    assert.deepEqual(pageErrors.slice(before), [], "sem erro de página");
    console.log(`ok - ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`not ok - ${name}\n${error.stack || error}`);
    // Onde cada aba parou: ajuda a ler a falha no registro do CI.
    for (const context of contexts) {
      for (const page of context.pages()) {
        const where = await page.evaluate(() => `${document.querySelector("#ps-step")?.textContent} | ${document.querySelector("#ps-title")?.textContent} | ${document.querySelector("#ps-notice:not([hidden])")?.textContent || ""}`).catch(() => "(fechada)");
        console.error(`  aba em ${page.url()}: ${where}`);
      }
    }
  } finally {
    for (const context of contexts.splice(0)) await context.close().catch(() => {});
  }
}

try {
  await scenario("caminho direto: duas fotos por vez, um toque por duelo, uma gravação por lote, sem final e sem aviso entre os lotes", async () => {
    const server = createServer();
    const page = await open(await newContext(server));
    await page.locator("#ps-action:not([disabled])").waitFor();
    assert.match(await page.locator(".ps-cta-note").innerText(), /Duas fotos por vez/);
    assert.equal(server.draws().length, 0, "abrir a página não emite sorteio");
    await shot(page, "01-entrada");
    await begin(page);
    await step(page, duelStep(1));
    await ready(page);
    assert.equal(await page.locator("#ps-title").innerText(), SURVEY.question);
    assert.equal(await hint(page), "Toque na foto que você prefere.");
    const first = await cardIds(page);
    assert.equal(first.length, 2, "duas fotos na tela");
    assert.deepEqual(first, duelGroups(server.roundsOf()[0].shownIds)[0], "o primeiro duelo do sorteio");
    assert.deepEqual(await page.locator(".ps-grid--duel button[data-card]").evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label"))), first.map((id) => `Escolher ${nameOf.get(id)}`));
    assert.deepEqual(await page.locator(".ps-actions button").evaluateAll((buttons) => buttons.map((button) => [button.textContent.trim(), button.getAttribute("aria-label"), button.disabled])), [
      ["Voltar", "Voltar ao duelo anterior", true],
      ["Pular", "Pular este duelo", false],
      ["Superlike", "Superlike", false],
      ["Trocar", "Trocar de pesquisa", false],
    ]);
    assert.equal(await page.locator('[data-action="back"], .ps-result-link, [data-action="menu"]').count(), 0, "sem voltar de antes, sem resultado e sem menu na tela do duelo");
    assert.equal(await fits(page), true, "o duelo cabe em 390×844");
    await shot(page, "02-duelo");
    const picks = await finishBatch(page);
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    assert.equal(await page.locator("#ps-title").innerText(), SURVEY.question, "o lote seguinte entra sem aviso de rodada registrada");
    const bodies = server.bodies();
    assert.equal(bodies.length, 1, "uma gravação por lote");
    assert.deepEqual(Object.keys(bodies[0]).sort(), ["answerId", "pickIds", "round", "superIds"]);
    assert.deepEqual(bodies[0].pickIds, picks);
    assert.deepEqual(bodies[0].superIds, []);
    assert.equal(bodies[0].round, 1);
    assert.deepEqual(server.draws(), [{}, { next: true }], "um sorteio para abrir e um para o lote seguinte");
    assert.deepEqual(server.roundsOf().map((entry) => Boolean(entry.response)), [true, false]);
    // O lote seguinte só traz duelos que a pessoa ainda não viu.
    const seen = seenPairKeys(SURVEY, [{ shownIds: server.roundsOf()[0].shownIds, pickIds: picks, championId: "" }]);
    assert.equal(seen.size, DUELS);
    for (const [a, b] of duelGroups(server.roundsOf()[1].shownIds)) assert.equal(seen.has([a, b].sort().join("|")), false, "duelo repetido");
    assert.equal(await page.url(), urlOf(SURVEY), "segue na mesma pesquisa");
  });

  await scenario("barra de andamento: uma linha no topo, sem número, que anda a cada duelo e segue de um lote para o outro", async () => {
    const server = createServer();
    const page = await start(server);
    const bar = page.locator(".ps-top .ps-progress");
    // O quanto a barra está cheia, de 0 a 100, pela largura que a página pediu.
    const filled = () => bar.evaluate((node) => Number.parseFloat(node.firstElementChild.style.width));
    await bar.waitFor();
    assert.equal(await bar.getAttribute("role"), "progressbar");
    assert.equal(await filled(), 0, "no primeiro duelo a barra está vazia");
    assert.match(await bar.getAttribute("aria-valuetext"), /^Faltam cerca de \d+ duelos$/);
    assert.equal((await bar.innerText()).trim(), "", "sem número à vista");
    assert.equal(await page.locator(".ps-step").evaluate((node) => node.getBoundingClientRect().width <= 1), true, "a contagem do lote segue só para o leitor de tela");
    const box = await bar.boundingBox();
    assert.ok(box.height <= 5 && box.width > 150, `uma linha fina e larga (${box.width} x ${box.height})`);
    assert.ok(await fits(page), "a barra não tira espaço das fotos");
    // Cada duelo decidido anda a barra; "Voltar" devolve o que andou.
    await tap(page, 0);
    await step(page, duelStep(2));
    const second = await filled();
    assert.ok(second > 0 && second < 5, `um duelo de uns 70 (${second}%)`);
    await act(page, "duel-undo").click();
    await step(page, duelStep(1));
    assert.equal(await filled(), 0);
    await shot(page, "12-barra-inicio");
    let before = -1;
    for (let duel = 1; duel <= DUELS; duel += 1) {
      await step(page, duelStep(duel));
      const now = await filled();
      assert.ok(now > before, `duelo ${duel}: ${before}% -> ${now}%`);
      before = now;
      await tap(page, 0);
    }
    // O lote seguinte parte de onde a barra ficou, sem voltar.
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    const next = await filled();
    assert.ok(next >= before && next < 30, `lote 2 em ${next}% (o lote 1 acabou em ${before}%)`);
    const { answeredDuels, remainingDuels } = surveyProgress(SURVEY, [{ shownIds: server.roundsOf()[0].shownIds, pickIds: server.bodies()[0].pickIds, championId: "", superIds: [] }], "open");
    assert.equal(answeredDuels, DUELS);
    assert.ok(remainingDuels >= 40 && remainingDuels <= 90, `faltam ${remainingDuels}`);
    await shot(page, "13-barra-lote-2");
    // Recarregar no meio do lote: a barra volta pelo que o servidor diz, mais o duelo já decidido.
    await tap(page, 0);
    await step(page, duelStep(2, { round: 2 }));
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, duelStep(2, { round: 2 }));
    await bar.waitFor();
    const expected = (100 * (answeredDuels + 1)) / (answeredDuels + remainingDuels + 1);
    assert.ok(Math.abs((await filled()) - expected) < 0.2, `${await filled()}% para ${expected}%`);
  });

  await scenario("pular, superlike e voltar: o que vai para o servidor", async () => {
    const server = createServer();
    const page = await start(server);
    const groups = duelGroups(server.roundsOf()[0].shownIds);
    // Pular o primeiro duelo.
    await act(page, "duel-skip").click();
    await step(page, duelStep(2));
    await ready(page);
    assert.deepEqual(await cardIds(page), groups[1]);
    assert.equal(await act(page, "duel-undo").isDisabled(), false, "do segundo duelo em diante dá para voltar");
    // Armar o superlike: a tela não é redesenhada, só muda o texto e o botão.
    await act(page, "duel-super").click();
    assert.equal(await act(page, "duel-super").getAttribute("aria-pressed"), "true");
    assert.equal(await hint(page), "Superlike ligado: toque na sua favorita.");
    assert.equal(await page.locator(".ps-grid--duel.is-super").count(), 1);
    await shot(page, "03-superlike-armado");
    // Desarmar e armar de novo.
    await act(page, "duel-super").click();
    assert.equal(await act(page, "duel-super").getAttribute("aria-pressed"), "false");
    assert.equal(await hint(page), "Toque na foto que você prefere.");
    await act(page, "duel-super").click();
    const starred = await tap(page, 1);
    await page.locator(".ps-grid--duel button.ps-card--super[aria-pressed='true']").waitFor();
    await shot(page, "04-superlike-dado");
    await step(page, duelStep(3));
    await ready(page);
    assert.equal(await act(page, "duel-super").getAttribute("aria-pressed"), "false", "o superlike vale para um toque só");
    // Escolher no terceiro, voltar e trocar a escolha.
    await tap(page, 0);
    await step(page, duelStep(4));
    await act(page, "duel-undo").click();
    await step(page, duelStep(3));
    await ready(page);
    assert.deepEqual(await cardIds(page), groups[2]);
    assert.equal(await page.locator(".ps-grid--duel button[aria-pressed='true']").count(), 0, "o duelo volta sem escolha");
    const third = await tap(page, 1);
    // Voltar duas vezes desfaz também o superlike do segundo.
    await step(page, duelStep(4));
    await act(page, "duel-undo").click();
    await step(page, duelStep(3));
    await act(page, "duel-undo").click();
    await step(page, duelStep(2));
    await ready(page);
    const second = await tap(page, 1);
    assert.equal(second, starred);
    await step(page, duelStep(3));
    assert.equal(await tap(page, 1), third);
    // Do quarto ao sétimo, a foto da esquerda; o último é pulado.
    const rest = await finishBatch(page, { from: 4, to: DUELS - 1 });
    await step(page, duelStep(DUELS));
    await ready(page);
    await act(page, "duel-skip").click();
    await step(page, duelStep(1, { round: 2 }));
    const [body] = server.bodies();
    assert.equal(server.bodies().length, 1);
    assert.deepEqual(body.pickIds, ["", second, third, ...rest, ""], "pulado vai vazio");
    assert.deepEqual(body.superIds, [], "o superlike desfeito pelo voltar não vai");
    assert.equal(server.roundsOf()[0].response.championId, "");
    // No lote seguinte, um superlike que fica.
    await ready(page);
    await act(page, "duel-super").click();
    const kept = await tap(page, 0);
    await finishBatch(page, { from: 2, round: 2 });
    await step(page, duelStep(1, { round: 3 }));
    assert.deepEqual(server.bodies()[1].superIds, [kept]);
    assert.equal(server.bodies()[1].pickIds[0], kept);
    assert.equal(server.bodies()[1].round, 2);
  });

  await scenario("as duas fotos e a barra cabem na tela, em vários tamanhos", async () => {
    for (const [width, height] of [[390, 844], [360, 640], [320, 568], [414, 896], [844, 390], [768, 1024]]) {
      const server = createServer();
      const page = await start(server, { width, height });
      const layout = await page.evaluate(() => {
        const box = (element) => {
          const rect = element.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        };
        // Em janela muito baixa o rodapé sai da tela (fica sem altura).
        const barTop = document.querySelector("nav.pm-tabbar")?.getBoundingClientRect();
        const bar = barTop && barTop.height > 0 ? barTop : null;
        return {
          cards: [...document.querySelectorAll(".ps-grid--duel button[data-card]")].map(box),
          acts: [...document.querySelectorAll(".ps-actions button i")].map(box),
          hint: box(document.querySelector(".ps-hint")),
          floor: bar ? bar.top : window.innerHeight,
          scrollH: document.documentElement.scrollHeight,
          scrollW: document.documentElement.scrollWidth,
          viewW: window.innerWidth,
          viewH: window.innerHeight,
        };
      });
      const label = `${width}×${height}`;
      assert.equal(layout.cards.length, 2, label);
      const [left, right] = layout.cards;
      assert.ok(Math.abs(left.width - right.width) < 1 && Math.abs(left.height - right.height) < 1, `${label}: as duas fotos têm o mesmo tamanho`);
      assert.ok(Math.abs(left.top - right.top) < 1 && left.right < right.left, `${label}: lado a lado`);
      assert.ok(left.width >= 72, `${label}: foto com ${Math.round(left.width)} px de largura`);
      assert.ok(left.top >= layout.hint.bottom - 1, `${label}: as fotos ficam abaixo do texto`);
      assert.equal(layout.acts.length, 4, label);
      for (const circle of layout.acts) {
        assert.ok(circle.top >= left.bottom - 1, `${label}: a barra fica abaixo das fotos`);
        assert.ok(circle.bottom <= layout.floor + 1, `${label}: nenhum botão fica atrás do rodapé`);
        assert.ok(circle.width >= 40 && circle.height >= 40, `${label}: botão com área de toque`);
      }
      assert.ok(layout.scrollW <= layout.viewW, `${label}: sem rolagem lateral`);
      assert.ok(layout.scrollH <= layout.viewH + 1, `${label}: sem rolagem vertical`);
      if (width === 360) await shot(page, "05-duelo-360x640");
      if (width === 844) await shot(page, "06-duelo-deitado");
      for (const context of contexts.splice(0)) await context.close();
    }
  });

  await scenario("recarregar no meio retoma o mesmo duelo, com as mesmas escolhas", async () => {
    const server = createServer();
    const page = await start(server);
    const picks = [await tap(page, 0)];
    await step(page, duelStep(2));
    await act(page, "duel-skip").click();
    await step(page, duelStep(3));
    await act(page, "duel-super").click();
    picks.push(await tap(page, 1));
    await step(page, duelStep(4));
    await ready(page);
    const before = await cardIds(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, duelStep(4));
    await ready(page);
    assert.deepEqual(await cardIds(page), before, "o mesmo duelo");
    assert.equal(server.roundsOf().length, 1, "recarregar não emite outro lote");
    assert.equal(await act(page, "duel-super").getAttribute("aria-pressed"), "false");
    const rest = await finishBatch(page, { from: 4 });
    await step(page, duelStep(1, { round: 2 }));
    assert.deepEqual(server.bodies()[0].pickIds, [picks[0], "", picks[1], ...rest]);
    assert.deepEqual(server.bodies()[0].superIds, [picks[1]], "o superlike de antes da recarga vai junto");
  });

  await scenario("lote seguinte só com duelos pulados: recarregar volta ao duelo, não ao resultado", async () => {
    const server = createServer();
    const page = await start(server);
    await finishBatch(page);
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    for (let duel = 1; duel <= 3; duel += 1) {
      await step(page, duelStep(duel, { round: 2 }));
      await act(page, "duel-skip").click();
    }
    await step(page, duelStep(4, { round: 2 }));
    await ready(page);
    const before = await cardIds(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, duelStep(4, { round: 2 }));
    await ready(page);
    assert.deepEqual(await cardIds(page), before, "os três pulos contam como lote começado");
    const rest = await finishBatch(page, { from: 4, round: 2 });
    await step(page, duelStep(1, { round: 3 }));
    assert.deepEqual(server.bodies()[1].pickIds, ["", "", "", ...rest]);
  });

  await scenario("falha no envio do lote: as escolhas ficam, Tentar de novo não duplica, e sem saber se chegou não dá para voltar", async () => {
    const server = createServer();
    const page = await start(server);
    // Uma recusa que não gravou (limite de pedidos): dá para voltar e trocar.
    server.failResponse.push(429);
    const picks = await finishBatch(page);
    await page.locator("#ps-notice:not([hidden])", { hasText: "Muitas tentativas" }).waitFor();
    assert.equal(await hint(page), "As suas escolhas continuam aqui.");
    assert.equal(await page.locator(".ps-actions").count(), 0, "a barra dá lugar ao Tentar de novo");
    assert.equal(await page.locator(`.ps-grid--duel button[data-card="${picks.at(-1)}"]`).getAttribute("aria-pressed"), "true", "a última escolha segue marcada");
    assert.equal(await page.locator(".ps-grid--duel button[data-card]:not([disabled])").count(), 0, "as fotos ficam travadas");
    assert.equal(await fits(page), true, "o aviso e o Tentar de novo cabem na tela");
    await shot(page, "07-falha-no-envio");
    assert.equal(await page.locator('[data-action="duel-undo"]').isDisabled(), false);
    await page.locator('[data-action="duel-undo"]').click();
    await step(page, duelStep(DUELS));
    await ready(page);
    assert.equal(await page.locator("#ps-notice:not([hidden])").count(), 0, "voltar tira o aviso");
    const last = await tap(page, 1);
    assert.notEqual(last, picks.at(-1));
    await step(page, duelStep(1, { round: 2 }));
    assert.deepEqual(server.bodies().at(-1).pickIds, [...picks.slice(0, -1), last]);
    assert.equal(server.roundsOf()[0].response.pickIds.at(-1), last);
    // Sem resposta do servidor depois de gravar: não dá para saber se chegou.
    server.dropAfterApply = 1;
    await ready(page);
    const second = await finishBatch(page, { round: 2 });
    await page.locator("#ps-notice:not([hidden])", { hasText: "Não deu para saber" }).waitFor();
    assert.equal(await page.locator('[data-action="duel-undo"]').isDisabled(), true, "sem saber se chegou, não dá para voltar");
    await page.locator('[data-action="confirm"]', { hasText: "Tentar de novo" }).click();
    await step(page, duelStep(1, { round: 3 }));
    assert.deepEqual(server.roundsOf().map((entry) => Boolean(entry.response)), [true, true, false]);
    assert.deepEqual(server.roundsOf()[1].response.pickIds, second, "a segunda tentativa é a mesma resposta: nada duplica");
    const answers = server.bodies().filter((body) => body.round === 2);
    assert.equal(answers.length, 2);
    assert.equal(answers[0].answerId, answers[1].answerId, "o mesmo recibo nas duas tentativas");
  });

  await scenario("trocar de pesquisa: a folha, as do mesmo assunto primeiro, a troca sem recarregar e a volta ao mesmo duelo", async () => {
    const server = createServer();
    const page = await start(server);
    await page.evaluate(() => { window.__mesmaPagina = true; });
    const first = await tap(page, 0);
    await step(page, duelStep(2));
    await ready(page);
    const second = await cardIds(page);
    await act(page, "switch").click();
    const sheet = page.locator("dialog.ps-switch[open]");
    await sheet.waitFor();
    assert.equal(await sheet.locator("#ps-switch-title").innerText(), "Trocar de pesquisa");
    const others = PHOTO_SURVEYS.filter((survey) => survey.id !== SURVEY.id);
    const family = (survey) => survey.subject.split(" ")[0];
    const expected = [...others.filter((survey) => family(survey) === family(SURVEY)), ...others.filter((survey) => family(survey) !== family(SURVEY))];
    assert.deepEqual(await sheet.locator("a.ps-survey").evaluateAll((links) => links.map((link) => link.getAttribute("href"))), expected.map((survey) => `./?p=${survey.id}`), "as do mesmo assunto primeiro");
    assert.equal(await sheet.locator('[data-switch="result"]').count(), 0, "sem lote respondido, a folha não oferece o resultado");
    await shot(page, "08-trocar-de-pesquisa");
    // "Continuar nesta" fecha e nada muda.
    await sheet.locator('[data-switch="close"]').click();
    await page.locator("dialog.ps-switch[open]").waitFor({ state: "detached" }).catch(() => {});
    assert.equal(await page.locator("dialog.ps-switch[open]").count(), 0);
    assert.deepEqual(await cardIds(page), second);
    // Trocar para a segunda pesquisa: sem recarregar a página.
    await act(page, "switch").click();
    await sheet.locator(`a.ps-survey[href="./?p=${SECOND.id}"]`).click();
    await page.waitForURL(urlOf(SECOND));
    await page.locator("#ps-action:not([disabled])").waitFor();
    assert.equal(await page.locator("dialog.ps-switch[open]").count(), 0, "a folha sai da frente");
    assert.equal(await page.locator("#ps-title").innerText(), SECOND.question);
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true, "a troca é na mesma página");
    assert.equal(server.bodies().length, 0, "trocar não grava resposta");
    await begin(page);
    await step(page, duelStep(1));
    await ready(page);
    assert.deepEqual(await cardIds(page), duelGroups(server.roundsOf(KEY, SECOND)[0].shownIds)[0]);
    // De volta à primeira: o mesmo duelo, com a escolha de antes guardada.
    await act(page, "switch").click();
    await sheet.locator(`a.ps-survey[href="./?p=${SURVEY.id}"]`).click();
    await page.waitForURL(urlOf(SURVEY));
    await step(page, duelStep(2));
    await ready(page);
    assert.deepEqual(await cardIds(page), second, "a pesquisa de antes volta no mesmo duelo");
    assert.equal(server.roundsOf().length, 1);
    const rest = await finishBatch(page, { from: 2 });
    await step(page, duelStep(1, { round: 2 }));
    assert.deepEqual(server.bodies()[0].pickIds, [first, ...rest]);
    // Com um lote respondido, a folha leva ao resultado.
    await ready(page);
    await act(page, "switch").click();
    await sheet.locator('[data-switch="result"]').click();
    await step(page, "Resultado");
    assert.equal(await page.locator("dialog.ps-switch[open]").count(), 0);
    await page.locator('[data-action="continue"]').click();
    await step(page, duelStep(1, { round: 2 }));
    // O toque fora da folha fecha.
    await ready(page);
    await act(page, "switch").click();
    await sheet.waitFor();
    await page.mouse.click(10, 10);
    await page.waitForFunction(() => !document.querySelector("dialog.ps-switch[open]"));
  });

  await scenario("resultado: o superlike põe a foto na frente e aparece ao lado dos pontos; a linha diz quantos duelos faltam", async () => {
    const server = createServer();
    const page = await start(server);
    // Superlike na foto da direita do primeiro duelo; nos outros, a da esquerda.
    await act(page, "duel-super").click();
    const starred = await tap(page, 1);
    await finishBatch(page, { from: 2 });
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    await act(page, "switch").click();
    await page.locator('dialog.ps-switch[open] [data-switch="result"]').click();
    await step(page, "Resultado");
    await page.locator("#ps-title", { hasText: nameOf.get(starred) }).waitFor();
    const text = await page.locator(".ps-hint").first().innerText();
    // Um duelo vencido (1 ponto) com superlike (mais 2). Ao lado de cada foto vão os pontos, que são a ordem.
    assert.match(text, /Sua primeira colocada até agora · 3 pontos · 1 superlike\./);
    assert.deepEqual([...new Set((await page.locator(".ps-rank small").allInnerTexts()).map((line) => line.replace(/^\dº lugar/, "")))], [" · 1 ponto"]);
    assert.match(text, new RegExp(`${DUELS} votos seus até agora\\.`));
    assert.match(text, /Faltam cerca de \d+ duelos\./);
    assert.doesNotMatch(text, /confrontos/);
    assert.doesNotMatch(text, /rodada/, "no duelo a pessoa não conta rodadas");
    assert.equal(server.calls("GET", /\/result$/).length, 1);
    await shot(page, "09-resultado");
    assert.equal(await page.locator('[data-action="continue"]').count(), 1);
  });

  await scenario("votação misturada: desligada por padrão; ligada, o lote seguinte vem de outra pesquisa", async () => {
    const quiet = createServer();
    const page = await start(quiet);
    assert.equal(await page.evaluate((name) => localStorage.getItem(name), MIX_KEY), null, "nada guardado: vale o padrão");
    await finishBatch(page);
    await step(page, duelStep(1, { round: 2 }));
    assert.equal(page.url(), urlOf(SURVEY), "desligada, a pessoa segue no mesmo tema");
    assert.equal(quiet.draws(SECOND).length, 0);
    for (const context of contexts.splice(0)) await context.close();
    const mixed = createServer();
    const other = await start(mixed, { mix: "1" });
    await finishBatch(other);
    await other.waitForURL(urlOf(SECOND));
    await step(other, duelStep(1));
    await ready(other);
    assert.equal(await other.locator("#ps-title").innerText(), SECOND.question);
    assert.deepEqual(mixed.draws(SECOND), [{ next: true }]);
  });

  await scenario("sem duelo por fazer: o último lote leva ao resultado, sem Continuar votando, com bem menos duelos que os 190", async () => {
    const server = createServer();
    const last = server.playUntilLastRound();
    const total = duelGroups(last.shownIds).length;
    assert.ok(total >= 1 && total <= DUELS);
    const page = await open(await newContext(server));
    // Respondeu antes em outro aparelho: aqui a entrada é a de sempre, e o
    // toque em "Começar" abre o lote que estava emitido e sem resposta.
    await begin(page);
    await step(page, duelStep(1, { total, round: last.round }));
    // No último lote a barra está perto do fim, e não cheia.
    const filled = await page.locator(".ps-top .ps-progress i").evaluate((node) => Number.parseFloat(node.style.width));
    assert.ok(filled >= 70 && filled < 100, `barra em ${filled}%`);
    await shot(page, "14-barra-fim");
    await finishBatch(page, { total, round: last.round });
    await step(page, "Resultado");
    await page.locator(".ps-hint", { hasText: "Você concluiu esta pesquisa" }).waitFor();
    assert.doesNotMatch(await page.locator(".ps-hint").first().innerText(), /confrontos|Faltam/);
    assert.equal(await page.locator('[data-action="continue"]').count(), 0);
    // A ordem inteira fechou sem a pessoa ver as 190 duplas.
    const played = server.roundsOf().map((entry) => ({ shownIds: entry.shownIds, pickIds: entry.response.pickIds, championId: "", superIds: [] }));
    assert.equal(surveyFinished(SURVEY, played), true);
    const duels = seenPairKeys(SURVEY, played).size;
    assert.ok(duels < 130, `${duels} duelos, e não ${TOTAL_PAIRS}`);
    assert.deepEqual(surveyProgress(SURVEY, played, "open").seenPairs, TOTAL_PAIRS);
    assert.equal(server.bodies().length, 1);
    assert.equal(server.bodies()[0].pickIds.length, total);
  });

  await scenario("segunda aba acompanha as escolhas do mesmo lote", async () => {
    const server = createServer();
    const context = await newContext(server);
    const one = await open(context);
    await begin(one);
    await step(one, duelStep(1));
    await ready(one);
    const two = await open(context);
    await step(two, duelStep(1));
    await ready(two);
    assert.deepEqual(await cardIds(two), await cardIds(one));
    assert.equal(server.roundsOf().length, 1, "a segunda aba não emite outro lote");
    const first = await tap(one, 1);
    await step(one, duelStep(2));
    await step(two, duelStep(2));
    await ready(two);
    const rest = await finishBatch(two, { from: 2 });
    await step(two, duelStep(1, { round: 2 }));
    assert.deepEqual(server.bodies()[0].pickIds, [first, ...rest]);
    // A primeira aba vê que o lote foi respondido e mostra o resultado.
    await step(one, "Resultado");
    assert.equal(server.bodies().length, 1);
  });

  await scenario("segunda aba atrasada: a resposta antiga do sorteio não apaga o lote seguinte da outra aba", async () => {
    const server = createServer();
    const context = await newContext(server);
    const one = await open(context);
    await begin(one);
    await step(one, duelStep(1));
    await ready(one);
    const two = await open(context);
    await step(two, duelStep(1));
    await ready(two);
    // O pedido de sorteio da primeira aba é atendido antes do lote 2 existir e só chega depois.
    let release;
    server.staleDraw = { promise: new Promise((resolve) => { release = resolve; }) };
    await finishBatch(two);
    await step(two, duelStep(1, { round: 2 }));
    const kept = await tap(two, 0);
    await step(two, duelStep(2, { round: 2 }));
    await ready(two);
    assert.equal(server.staleDraw, null, "a primeira aba pediu o sorteio ao ver o lote respondido");
    release();
    await step(one, "Resultado");
    // A segunda aba segue no lote 2, com a escolha que já tinha feito.
    await two.waitForTimeout(400);
    assert.equal(await two.locator("#ps-step").textContent(), duelStep(2, { round: 2 }));
    const rest = await finishBatch(two, { from: 2, round: 2 });
    await step(two, duelStep(1, { round: 3 }));
    assert.deepEqual(server.bodies()[1].pickIds, [kept, ...rest]);
  });
} finally {
  await browser.close();
}

if (failures) {
  console.error(`${failures} cenário(s) falharam em ${browserName}`);
  process.exit(1);
}
console.log(`Duelo de duas fotos: todos os cenários passaram em ${browserName}.`);

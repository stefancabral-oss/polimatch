/**
 * Duelo de duas fotos (ICM 83, #367, decisão 0012): o percurso de uma
 * pesquisa do site no formato de duelos, no endereço dela.
 *
 * O servidor aqui é simulado, com as mesmas regras de shared/photo-survey.js
 * que a API usa: lotes de duelos entre cartas, resposta única por lote, duelo
 * pulado ("" em `pickIds`), superlike (`superIds`), o tempo de cada duelo
 * (`duelMs`, só guardado) e o motivo de cada duelo do lote por responder
 * (`draw.reasons`). Ele guarda cada pedido, para provar o que a página manda
 * e quando. Os roteiros photo-survey.mjs e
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
 *  12. Tempo de decisão (ICM 86, #373): cada lote manda `duelMs`, um inteiro
 *      por duelo; o tempo soma o "Voltar", não conta a página escondida e
 *      sobrevive à recarga, também o do duelo que estava na tela, ainda por
 *      decidir. Lote começado no aplicativo de antes vai sem tempo. "Pular"
 *      antes de as fotos chegarem conta desde que o duelo foi desenhado. A
 *      segunda tentativa de um envio leva o mesmo tempo da primeira.
 *  13. Aviso do duelo (ICM 86): "Tira-teima" e "Confirmando" no lugar da
 *      linha de ajuda, na mesma altura, e lidos junto do título pelo leitor
 *      de tela; sem motivo, ou com a API de antes, fica a linha de ajuda.
 *
 * `POLIMATCH_E2E_SHOTS=<pasta>` grava capturas das telas principais.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium, webkit } from "playwright";
import {
  DUEL_MS_MAX,
  PHOTO_SURVEYS,
  drawCards,
  drawDuels,
  duelGroups,
  duelReasons,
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
const STORAGE_KEY = "polimatch:photo-survey:v1";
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
    // A API de antes da ICM 86: o lote vem sem `reasons` e `duelMs` é ignorado.
    legacy: false,
    // Os motivos que todo lote por responder leva, no lugar dos que as
    // respostas dariam: um por duelo, na ordem (o que faltar fica sem motivo).
    forcedReasons: null,
    /** O tempo guardado de cada lote respondido, como a API guardaria. */
    timesOf(key = KEY, survey = SURVEY) {
      return server.roundsOf(key, survey).filter((entry) => entry.response).map((entry) => entry.duelMs);
    },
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
  // Como no servidor (ICM 86): só o lote por responder leva os motivos, que
  // saem das rodadas respondidas antes dele e não são guardados.
  const drawView = (survey, rounds, entry) => {
    const groups = duelGroups(entry.shownIds);
    if (entry.response || server.legacy) return { groups };
    const reasons = server.forcedReasons
      ? groups.map((_group, index) => server.forcedReasons[index] ?? "")
      : duelReasons(survey, answered(rounds.filter((item) => item.round < entry.round)), entry.shownIds);
    return { groups, reasons };
  };
  const roundView = (survey, rounds, entry) => {
    const progress = surveyProgress(survey, answered(rounds), "open");
    const last = rounds.findLast((item) => item.response);
    return {
      survey: publicPhotoSurvey(survey, new Date()),
      draw: drawView(survey, rounds, entry),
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
      const checked = validateBracket(survey, target.shownIds, { pickIds: body?.pickIds, championId: body?.championId, superIds: body?.superIds, duelMs: server.legacy ? undefined : body?.duelMs });
      if (!checked.ok) return invalid(checked.reason);
      target.response = { answerId: body.answerId, pickIds: checked.pickIds, championId: checked.championId, superIds: checked.superIds, respondedAt: new Date().toISOString() };
      // O tempo é só guardado: não volta em resposta nenhuma.
      target.duelMs = checked.duelMs;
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

/** O que o aparelho guarda do lote em andamento de uma pesquisa (as escolhas e o tempo), ou null. */
const savedLot = (page, survey = SURVEY) => page.evaluate(([storageKey, id]) => {
  const all = JSON.parse(localStorage.getItem(storageKey) || "{}");
  return all?.[id]?.progress || null;
}, [STORAGE_KEY, survey.id]);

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
    assert.deepEqual(Object.keys(bodies[0]).sort(), ["answerId", "duelMs", "pickIds", "round", "superIds"]);
    assert.equal(bodies[0].duelMs.length, DUELS, "um tempo por duelo");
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
    // O tempo de cada duelo também é o mesmo (ICM 86): a espera pelo servidor não entra na conta.
    assert.equal(answers[0].duelMs.length, second.length);
    assert.deepEqual(answers[1].duelMs, answers[0].duelMs, "o mesmo tempo nas duas tentativas");
    assert.deepEqual(answers[1], answers[0], "a segunda tentativa é o mesmo pedido");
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
    // A outra aba guarda só tempo (o que contou do duelo que está nela, ao sair
    // da frente): as escolhas são as mesmas, então esta não redesenha a tela, e
    // o relógio dela segue do tempo guardado (ICM 86).
    await two.locator(".ps-grid--duel").evaluate((grid) => { grid.dataset.mark = "antes"; });
    const kept = await one.evaluate(([storageKey, id]) => {
      const all = JSON.parse(localStorage.getItem(storageKey));
      all[id].progress.ms[1] = 50000;
      localStorage.setItem(storageKey, JSON.stringify(all));
      return all[id].progress.ms;
    }, [STORAGE_KEY, SURVEY.id]);
    assert.equal(kept.length, DUELS);
    await two.waitForTimeout(400);
    assert.equal(await two.locator(".ps-grid--duel").getAttribute("data-mark"), "antes", "só o tempo mudou: a tela não é redesenhada");
    assert.equal(await two.locator("#ps-step").textContent(), duelStep(2));
    const rest = await finishBatch(two, { from: 2 });
    await step(two, duelStep(1, { round: 2 }));
    assert.deepEqual(server.bodies()[0].pickIds, [first, ...rest]);
    assert.ok(server.bodies()[0].duelMs[1] >= 50000 && server.bodies()[0].duelMs[1] < 60000, `o duelo segue do tempo que a outra aba guardou (${server.bodies()[0].duelMs[1]} ms)`);
    assert.equal(server.bodies()[0].duelMs[0], kept[0], "o tempo do duelo decidido na outra aba vai junto");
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
  await scenario("tempo de decisão: cada lote manda duelMs, um inteiro por duelo; soma o Voltar, não conta a página escondida e sobrevive à recarga", async () => {
    const server = createServer();
    const page = await start(server);
    const wholeTimes = (list, duels, label) => {
      assert.ok(Array.isArray(list), `${label}: duelMs é uma lista`);
      assert.equal(list.length, duels, `${label}: um tempo por duelo`);
      for (const value of list) assert.ok(Number.isInteger(value) && value >= 0 && value <= DUEL_MS_MAX, `${label}: ${value} é inteiro de 0 a ${DUEL_MS_MAX}`);
    };
    // Tira a página da tela (ou devolve), como o navegador faz ao trocar de aba.
    const setVisibility = (state) => page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);

    // Duelo 1: a pessoa pensa, decide, e volta a ele do duelo 2. As duas vezes somam.
    await page.waitForTimeout(600);
    await tap(page, 0);
    await step(page, duelStep(2));
    await ready(page);
    await page.waitForTimeout(300);
    await act(page, "duel-undo").click();
    await step(page, duelStep(1));
    await ready(page);
    await page.waitForTimeout(500);
    const first = await tap(page, 1);
    // Duelo 2: decide na hora. Duelo 3: a página fica escondida por 3 segundos.
    await step(page, duelStep(2));
    const second = await tap(page, 0);
    await step(page, duelStep(3));
    await ready(page);
    await page.waitForTimeout(500);
    await setVisibility("hidden");
    // Escondida, a página pode ser descartada sem aviso: o que o relógio já
    // contou do duelo na tela, ainda por decidir, fica guardado com as escolhas.
    const hiddenLot = await savedLot(page);
    assert.deepEqual([hiddenLot.step, hiddenLot.picks[2]], [2, null], "o duelo 3 segue por decidir");
    assert.ok(hiddenLot.ms[2] >= 450 && hiddenLot.ms[2] < 2500, `escondida, a página guarda o tempo do duelo na tela (${hiddenLot.ms[2]} ms)`);
    assert.deepEqual(hiddenLot.ms.slice(3), [0, 0, 0, 0, 0]);
    await page.waitForTimeout(3000);
    assert.deepEqual((await savedLot(page)).ms, hiddenLot.ms, "escondida, nada mais é contado");
    await setVisibility("visible");
    assert.equal(await page.locator("#ps-step").textContent(), duelStep(3), "voltar à página não troca o duelo");
    const third = await tap(page, 0);
    // Duelo 4: pulado depois de pensar. O pulo também é decisão, com tempo.
    await step(page, duelStep(4));
    await ready(page);
    await page.waitForTimeout(400);
    await act(page, "duel-skip").click();
    const rest = await finishBatch(page, { from: 5 });
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);

    const [body] = server.bodies();
    assert.deepEqual(Object.keys(body).sort(), ["answerId", "duelMs", "pickIds", "round", "superIds"]);
    assert.deepEqual(body.pickIds, [first, second, third, "", ...rest]);
    wholeTimes(body.duelMs, DUELS, "lote 1");
    const [one, two, three, four] = body.duelMs;
    assert.ok(one >= 1000, `duelo 1: as duas vezes na tela somam (${one} ms)`);
    assert.ok(two >= 250, `duelo 2: o tempo de antes do Voltar fica (${two} ms)`);
    assert.ok(three >= hiddenLot.ms[2] && three < 2500, `duelo 3: os 3 segundos com a página escondida não contam (${three} ms)`);
    assert.ok(four >= 350, `duelo 4: o pulo tem tempo (${four} ms)`);
    assert.ok(body.duelMs.every((value) => value < 60000), `tempos de uma pessoa que só toca: ${body.duelMs}`);
    assert.deepEqual(server.timesOf(), [body.duelMs], "o servidor guarda o que chegou");
    // O tempo não aparece em tela nenhuma, nem volta do servidor.
    assert.equal(await hint(page), "Toque na foto que você prefere.");
    assert.doesNotMatch(await page.locator("#photo-survey").innerText(), /\d\s?ms\b|segundos?\b/i);

    // Lote 2: recarregar no meio guarda o tempo dos duelos já decididos e o
    // do duelo que estava na tela, ainda por decidir: a pessoa olha o duelo 2
    // por 1,5 segundo, recarrega e decide na hora.
    const total = duelGroups(server.roundsOf()[1].shownIds).length;
    await page.waitForTimeout(500);
    await tap(page, 0);
    await step(page, duelStep(2, { total, round: 2 }));
    await ready(page);
    await page.waitForTimeout(1500);
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, duelStep(2, { total, round: 2 }));
    const reloaded = await savedLot(page);
    assert.deepEqual([reloaded.step, reloaded.picks[1]], [1, null], "o duelo 2 volta por decidir");
    assert.ok(reloaded.ms[1] >= 1400, `a recarga não perde o tempo do duelo que estava na tela (${reloaded.ms[1]} ms guardados)`);
    await finishBatch(page, { from: 2, total, round: 2 });
    await step(page, duelStep(1, { round: 3 }));
    await ready(page);
    const again = server.bodies()[1];
    wholeTimes(again.duelMs, total, "lote 2");
    assert.ok(again.duelMs[0] >= 450, `o tempo do duelo decidido antes da recarga foi junto (${again.duelMs[0]} ms)`);
    assert.ok(again.duelMs[1] >= 1400 && again.duelMs[1] < 30000, `o duelo olhado por 1,5 s antes da recarga leva esse tempo (${again.duelMs[1]} ms)`);
    assert.equal(again.round, 2);

    // Lote 3: começado no aplicativo de antes, que não guardava tempo. O que
    // ele guardou segue valendo, e o lote vai sem duelMs: nada é inventado.
    // O que estava guardado perde o tempo na abertura seguinte da página,
    // antes de ela ler: ao sair, a página de agora ainda guarda o que contou.
    const third3 = duelGroups(server.roundsOf()[2].shownIds).length;
    await tap(page, 0);
    await step(page, duelStep(2, { total: third3, round: 3 }));
    const OLD_APP = "e2e:lote-do-aplicativo-de-antes";
    await page.addInitScript(([storageKey, flag]) => {
      if (!localStorage.getItem(flag)) return;
      localStorage.removeItem(flag);
      const all = JSON.parse(localStorage.getItem(storageKey) || "{}");
      for (const record of Object.values(all)) if (record?.progress) delete record.progress.ms;
      localStorage.setItem(storageKey, JSON.stringify(all));
    }, [STORAGE_KEY, OLD_APP]);
    await page.evaluate((flag) => localStorage.setItem(flag, "1"), OLD_APP);
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, duelStep(2, { total: third3, round: 3 }));
    const oldLot = await savedLot(page);
    assert.deepEqual(["ms" in oldLot, oldLot.step], [false, 1], "o lote reabre com a escolha feita e sem tempo guardado");
    await finishBatch(page, { from: 2, total: third3, round: 3 });
    await page.waitForFunction(() => /Rodada 4 · Duelo 1 de|Resultado/.test(document.querySelector("#ps-step")?.textContent || ""), null, { timeout: 15000 });
    const old = server.bodies()[2];
    assert.deepEqual(Object.keys(old).sort(), ["answerId", "pickIds", "round", "superIds"], "sem tempo conhecido, o corpo é o de antes");
    assert.deepEqual(server.timesOf()[2], [], "a resposta sem duelMs é aceita, com o tempo vazio");
    for (const context of contexts.splice(0)) await context.close();

    // "Pular" não espera as fotos. Com uma foto do primeiro duelo presa na
    // rede, a pessoa pula depois de 0,7 segundo: o tempo conta desde que o
    // duelo foi desenhado, e a decisão não fica com zero.
    const slow = createServer();
    const shownIds = drawCards(SURVEY, (limit) => randomInt(limit));
    slow.rounds.set(`${SURVEY.id}:${KEY}`, [{ round: 1, shownIds, response: null }]);
    const slowContext = await newContext(slow);
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await slowContext.route(new RegExp(`/chromas/politicos/${shownIds[0]}-`), async (route) => {
      await held;
      await route.continue().catch(() => {});
    });
    const waiting = await open(slowContext);
    await begin(waiting);
    await step(waiting, duelStep(1));
    assert.deepEqual(await cardIds(waiting), shownIds.slice(0, 2));
    await waiting.waitForTimeout(700);
    assert.equal(await waiting.locator(".ps-grid--duel").getAttribute("data-ready"), "false", "as fotos do duelo ainda não chegaram");
    assert.equal(await waiting.locator(".ps-grid--duel button[data-card]:not([disabled])").count(), 0, "sem as fotos, não dá para escolher");
    await act(waiting, "duel-skip").click();
    await step(waiting, duelStep(2));
    release();
    const afterSkip = await finishBatch(waiting, { from: 2 });
    await step(waiting, duelStep(1, { round: 2 }));
    const [skipped] = slow.bodies();
    assert.deepEqual(skipped.pickIds, ["", ...afterSkip]);
    wholeTimes(skipped.duelMs, DUELS, "lote com pulo antes das fotos");
    assert.ok(skipped.duelMs[0] >= 600 && skipped.duelMs[0] < 30000, `o pulo antes das fotos conta desde que o duelo apareceu (${skipped.duelMs[0]} ms)`);
  });

  await scenario("aviso do duelo: Tira-teima e Confirmando no lugar da linha de ajuda, na mesma altura; sem motivo, ou com a API de antes, fica a linha de ajuda", async () => {
    const HELP = "Toque na foto que você prefere.";
    const TIEBREAK = "Tira-teima · suas respostas se cruzaram";
    const PROOF = "Confirmando · só para ter certeza";
    const server = createServer();
    // O lote traz os motivos na ordem dos duelos; o quarto é um motivo que
    // este aplicativo não conhece.
    server.forcedReasons = ["tiebreak", "proof", "", "motivo-novo", "tiebreak", "proof", "", ""];
    const page = await start(server, { width: 360, height: 640 });
    // Onde ficam a linha de cima do duelo e as fotos, e como o aviso é escrito.
    const measure = () => page.evaluate(() => {
      const line = document.querySelector(".ps-main--duel .ps-hint");
      const strong = line.querySelector("b");
      const rect = line.getBoundingClientRect();
      const cards = [...document.querySelectorAll(".ps-grid--duel button[data-card]")].map((card) => card.getBoundingClientRect());
      const actions = document.querySelector(".ps-actions").getBoundingClientRect();
      return {
        text: line.innerText,
        why: line.classList.contains("ps-why"),
        // O que o leitor de tela diz junto do título, que é onde o foco cai.
        describedBy: document.querySelector("#ps-title").getAttribute("aria-describedby"),
        described: (document.querySelector("#ps-title").getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? null),
        focus: document.activeElement?.id || "",
        whyIds: document.querySelectorAll("#ps-why").length,
        top: rect.top,
        height: rect.height,
        whole: line.scrollWidth <= line.clientWidth,
        strong: strong ? { text: strong.textContent, weight: Number(getComputedStyle(strong).fontWeight), color: getComputedStyle(strong).color } : null,
        color: getComputedStyle(line).color,
        cardTop: cards[0].top,
        cardHeight: cards[0].height,
        actionsTop: actions.top,
        fits: document.documentElement.scrollHeight <= window.innerHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth,
      };
    });
    const sameAs = (now, base, label) => {
      assert.ok(Math.abs(now.top - base.top) < 0.5 && Math.abs(now.height - base.height) < 0.5, `${label}: a linha fica na mesma altura (${now.top}+${now.height} e ${base.top}+${base.height})`);
      assert.ok(Math.abs(now.cardTop - base.cardTop) < 0.5 && Math.abs(now.cardHeight - base.cardHeight) < 0.5, `${label}: as fotos não pulam`);
      assert.ok(Math.abs(now.actionsTop - base.actionsTop) < 0.5, `${label}: a barra de botões não pula`);
      assert.equal(now.fits, true, `${label}: cabe em 360×640`);
    };

    // Duelo 1: tira-teima.
    const tie = await measure();
    assert.equal(tie.text, TIEBREAK);
    assert.equal(tie.why, true);
    assert.equal(tie.whole, true, "a frase inteira aparece, sem corte, em 360 px");
    assert.equal(tie.strong.text, "Tira-teima");
    assert.ok(tie.strong.weight >= 600 && tie.strong.color !== tie.color, "a primeira palavra vai mais forte");
    assert.equal(tie.fits, true);
    // O título, que recebe o foco a cada duelo, leva o aviso como descrição, depois da etapa.
    assert.equal(tie.describedBy, "ps-step ps-why");
    assert.deepEqual(tie.described, [duelStep(1), TIEBREAK]);
    assert.equal(tie.whyIds, 1);
    assert.equal(await page.locator("#ps-notice").isHidden(), true, "o aviso do duelo não é um alerta de erro");
    await shot(page, "15-aviso-tira-teima");
    // Com o superlike armado vale o texto dele; desarmado, o aviso volta. A tela não pula.
    await act(page, "duel-super").click();
    const armed = await measure();
    assert.equal(armed.text, "Superlike ligado: toque na sua favorita.");
    assert.equal(armed.why, false);
    assert.deepEqual([armed.describedBy, armed.whyIds], ["ps-step", 0], "sem o aviso na tela, o título volta a ter só a etapa");
    await act(page, "duel-super").click();
    const disarmed = await measure();
    assert.equal(disarmed.text, TIEBREAK);
    assert.equal(disarmed.strong.text, "Tira-teima");
    assert.deepEqual([disarmed.describedBy, disarmed.described], ["ps-step ps-why", [duelStep(1), TIEBREAK]]);
    sameAs(disarmed, tie, "superlike desarmado");
    await tap(page, 0);

    // Duelo 2: confirmando.
    await step(page, duelStep(2));
    await ready(page);
    const proof = await measure();
    assert.equal(proof.text, PROOF);
    assert.equal(proof.strong.text, "Confirmando");
    assert.equal(proof.whole, true);
    assert.deepEqual([proof.describedBy, proof.described, proof.focus], ["ps-step ps-why", [duelStep(2), PROOF], "ps-title"], "o foco cai no título, que leva o aviso");
    sameAs(proof, tie, "confirmando");
    await shot(page, "16-aviso-confirmando");
    await tap(page, 0);

    // Duelo 3: sem motivo, a linha de ajuda de sempre, na mesma altura.
    await step(page, duelStep(3));
    await ready(page);
    const plain = await measure();
    assert.equal(plain.text, HELP);
    assert.equal(plain.why, false);
    assert.equal(plain.strong, null);
    assert.deepEqual([plain.describedBy, plain.described, plain.whyIds, plain.focus], ["ps-step", [duelStep(3)], 0, "ps-title"], "a linha de ajuda segue fora da descrição do título, como era");
    sameAs(plain, tie, "sem motivo");
    await shot(page, "17-sem-aviso");
    await tap(page, 0);

    // Duelo 4: motivo que este aplicativo não conhece vale como sem motivo.
    await step(page, duelStep(4));
    await ready(page);
    assert.equal(await hint(page), HELP);
    // "Voltar" devolve o duelo anterior com o aviso dele.
    await act(page, "duel-undo").click();
    await step(page, duelStep(3));
    await act(page, "duel-undo").click();
    await step(page, duelStep(2));
    await ready(page);
    assert.equal(await hint(page), PROOF);
    // Recarregar: o lote reaberto traz os mesmos motivos.
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, duelStep(2));
    await ready(page);
    sameAs(await measure(), tie, "depois de recarregar");
    assert.equal(await hint(page), PROOF);
    // O resto do lote: cada duelo com o aviso do motivo dele.
    const expected = [PROOF, HELP, HELP, TIEBREAK, PROOF, HELP, HELP];
    for (let duel = 2; duel <= DUELS; duel += 1) {
      await step(page, duelStep(duel));
      await ready(page);
      assert.equal(await hint(page), expected[duel - 2], `duelo ${duel}`);
      await tap(page, 0);
    }
    // Enquanto as escolhas viajam e no lote seguinte, a tela segue inteira.
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    assert.equal(await hint(page), TIEBREAK, "o lote seguinte traz os motivos dele");
    assert.equal(server.bodies().length, 1);
    for (const context of contexts.splice(0)) await context.close();

    // Os motivos de verdade, pelas regras que a API usa: no último lote de
    // uma pesquisa quase toda respondida, cada duelo leva o aviso do motivo
    // que as respostas de antes dão a ele.
    const real = createServer();
    const last = real.playUntilLastRound();
    const total = duelGroups(last.shownIds).length;
    const before = real.roundsOf().filter((entry) => entry.response)
      .map((entry) => ({ shownIds: entry.shownIds, pickIds: entry.response.pickIds, championId: "", superIds: [] }));
    const reasons = duelReasons(SURVEY, before, last.shownIds);
    assert.equal(reasons.length, total);
    const textOf = { tiebreak: TIEBREAK, proof: PROOF, "": HELP };
    const finishing = await open(await newContext(real, { width: 360, height: 640 }));
    await begin(finishing);
    for (let duel = 1; duel <= total; duel += 1) {
      await step(finishing, duelStep(duel, { total, round: last.round }));
      await ready(finishing);
      assert.equal(await hint(finishing), textOf[reasons[duel - 1]], `último lote, duelo ${duel} (${reasons[duel - 1] || "sem motivo"})`);
      await tap(finishing, 0);
    }
    await step(finishing, "Resultado");
    for (const context of contexts.splice(0)) await context.close();

    // A API de antes: o lote vem sem `reasons`, e a linha de ajuda fica em todo duelo.
    const old = createServer();
    old.legacy = true;
    const legacy = await start(old, { width: 360, height: 640 });
    for (let duel = 1; duel <= DUELS; duel += 1) {
      await step(legacy, duelStep(duel));
      await ready(legacy);
      assert.equal(await hint(legacy), HELP, `API de antes, duelo ${duel}`);
      assert.equal(await legacy.locator(".ps-why").count(), 0);
      await tap(legacy, 0);
    }
    // O tempo que a página manda a mais não atrapalha a API de antes.
    await step(legacy, duelStep(1, { round: 2 }));
    assert.equal(old.bodies().length, 1);
    assert.deepEqual(old.timesOf(), [[]]);
  });
} finally {
  await browser.close();
}

if (failures) {
  console.error(`${failures} cenário(s) falharam em ${browserName}`);
  process.exit(1);
}
console.log(`Duelo de duas fotos: todos os cenários passaram em ${browserName}.`);

/**
 * Duelo de duas fotos (ICM 83, #367, decisão 0012): o percurso de uma
 * pesquisa do site no formato de duelos, no endereço dela.
 *
 * O servidor aqui é simulado, com as mesmas regras de shared/photo-survey.js
 * que a API usa: lotes de duelos entre cartas, resposta única por lote, duelo
 * pulado ("" em `pickIds`), superlike (`superIds`), o tempo de cada duelo
 * (`duelMs`, só guardado) e o motivo de cada duelo do lote por responder
 * (`draw.reasons`). Da parte social ele só tem o que a faixa "A seguir" usa
 * (ICM 87, #375): o feed (`GET /api/feed`), a foto de capa de uma pesquisa
 * criada e o toque em sugestão (`POST /api/social/suggestion-taps`), conferido
 * pela mesma regra de shared/social.js. Ele guarda cada pedido, para provar o
 * que a página manda e quando. Os roteiros photo-survey.mjs e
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
 *  14. Faixa "A seguir" (ICM 87, #375): embaixo da barra, as outras pesquisas
 *      abertas na ordem da folha "Trocar"; com o feed, primeiro o que ele
 *      traz. A mesma de um duelo ao outro. Ela nunca muda o tamanho das
 *      fotos, com ou sem aviso na tela: só aparece onde cabe no espaço que
 *      sobra (em 414×601 e 430×620 não cabe), e em tela com menos de 600 px
 *      de altura não aparece.
 *  15. Toque na faixa: troca de pesquisa sem recarregar, manda o corpo certo,
 *      e a volta acha o lote e o tempo guardados.
 *  16. Toque com o envio falhando: a troca acontece igual, sem aviso.
 *  17. Lista vazia: sem faixa e sem espaço reservado. Nessa visita a faixa
 *      nunca existiu: o tamanho das fotos dela é a medida de sempre, igual
 *      à medida com a faixa em cada tela.
 *  18. Faixa parada: durante "Registrando…" e com o lote travado depois de
 *      uma falha de envio, o toque não leva a lugar nenhum.
 *  19. A faixa que chega depois do duelo entra sem redesenhar: o foco, as
 *      fotos, a barra de botões e o relógio ficam como estavam. Vazia, o
 *      lugar guardado só sai no duelo seguinte.
 *  20. Leitura do feed a caminho: a abertura seguinte espera por ela e sai
 *      com o feed na frente; a mesma pesquisa reaberta enche a faixa uma vez
 *      só; a leitura que a capa pede por cima também serve.
 *  21. Foto de capa que falha: pedida uma vez só, e não a cada duelo.
 *  22. Toque com tecla de abrir em outra aba, ou com o botão do meio: o link
 *      segue sozinho e nada é mandado.
 *  23. A faixa que sai e volta (janela em que não cabe, janela baixa, aviso
 *      na tela) acha a fila onde a pessoa deixou.
 *  24. Um erro no código da faixa não para o duelo.
 *
 * Cidade no cadastro e aceite novo (ICM 88, #377, decisão 0017). O servidor
 * simulado tem o cadastro (`POST /api/registration`), a atualização
 * (`POST /api/registration/update`) e `registration` na resposta do sorteio;
 * os dois corpos são conferidos pelas regras de shared/registration.js, com
 * a lista de municípios de shared/municipios.js. `before88` o faz responder
 * como a API de antes.
 *  25. Cadastro novo com a cidade: o campo fica parado sem estado e a lista
 *      de municípios só é baixada quando o estado é escolhido; digitar sem
 *      acento e escolher; texto fora da lista não vale; o nome inteiro
 *      escrito sem tocar na lista vale; trocar o estado limpa a cidade; setas,
 *      Enter e Esc; o corpo leva o código do município e a versão nova.
 *  26. O campo da cidade em 360×640 e 390×844: a lista abre embaixo do campo,
 *      à vista, sem a tela rolar para o lado; o toque numa sugestão escolhe.
 *  27. A lista de municípios que não chega: aviso curto com "Tentar de novo",
 *      o resto do formulário segue funcionando, e a nova tentativa traz a
 *      lista.
 *  28. Cadastro por atualizar: no lugar do duelo, a tela de atualização, uma
 *      vez só; gravada, o duelo do lote que já estava sorteado, sem novo
 *      sorteio. Cabe em 360×640 e 390×844.
 *  29. Retomada: recarregar no meio do lote com o cadastro por atualizar
 *      mostra a atualização e, gravada, volta ao mesmo duelo, com as escolhas.
 *  30. Ver o resultado e navegar seguem livres: a atualização só aparece no
 *      toque em "Continuar votando", e depois dela vem o lote novo.
 *  31. Servidor de antes (sorteio sem `registration`): sem tela de
 *      atualização. Servidor que pede a atualização e não tem a rota: a
 *      pessoa segue para o duelo.
 *  32. Recusas da atualização: sem rede, erro do servidor, limite, cidade
 *      recusada e conta sem cadastro, cada uma com o seu texto; o que estava
 *      preenchido fica.
 *
 * Pesquisa de looks (ICM 91, #378).
 *  33. A entrada com a observação "Fotos feitas com IA." e sem link de
 *      créditos, o duelo com duas fotos inteiras (sem moldura), seis duelos
 *      por lote, e o resultado com o nome da roupa em texto, em 360×640 e
 *      390×844.
 *
 * `POLIMATCH_E2E_SHOTS=<pasta>` grava capturas das telas principais.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, webkit } from "playwright";
import {
  DUEL_MS_MAX,
  PHOTO_SURVEYS,
  drawCards,
  drawDuels,
  duelGroups,
  photoSurveyStatus,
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
import { searchCities } from "../../shared/city-search.js";
import { citiesOfState, isCityOfState } from "../../shared/municipios.js";
import { CONSENT_TEXT, CONSENT_VERSION, validateRegistration, validateRegistrationUpdate } from "../../shared/registration.js";
import { validateSuggestionTap } from "../../shared/social.js";
import CLOTHES_CARDS from "../src/clothes-cards.json" with { type: "json" };
import ARTS from "../src/political-chromas.json" with { type: "json" };

const browserName = process.env.POLIMATCH_E2E_BROWSER || "chromium";
const appUrl = process.env.POLIMATCH_E2E_URL || "http://127.0.0.1:4173/";
const browserType = { chromium, webkit }[browserName];
if (!browserType) throw new Error(`Navegador não suportado: ${browserName}`);
const shotsDir = process.env.POLIMATCH_E2E_SHOTS || "";
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

// Só as pesquisas abertas entram na folha "Trocar", na faixa "A seguir" e na
// mistura; uma pesquisa do site com data de fim passada sai delas (ICM 82).
const OPEN_SURVEYS = PHOTO_SURVEYS.filter((survey) => photoSurveyStatus(survey, new Date()) === "open");
const SURVEY = OPEN_SURVEYS[0];
const SECOND = OPEN_SURVEYS[1];
const urlOf = (survey) => new URL(`?p=${survey.id}`, appUrl).href;
const IDENTITY_KEY = "polimatch:v3:recovery-key";
const MIX_KEY = "polimatch:votacao-misturada";
const STORAGE_KEY = "polimatch:photo-survey:v1";
const KEY = `pms_${"duelo".padEnd(43, "x")}`;
const nameOf = new Map(ARTS.map((art) => [art.id, art.name]));
const DUELS = SURVEY.drawSize / 2;
const TOTAL_PAIRS = totalPairCount(SURVEY);
// A foto de capa das pesquisas criadas do feed simulado: um PNG de 10×14.
const COVER_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAOCAIAAACZwRr8AAAAGklEQVR4nGM4vNQcD2KgqbRN1Ak8aFQaKwIA7HrJka282x0AAAAASUVORK5CYII=", "base64");
// A ordem da folha "Trocar" (e da faixa "A seguir" sem feed): as outras
// pesquisas, as do mesmo assunto primeiro.
const familyOf = (survey) => survey.subject.split(" ")[0].toLowerCase();
const othersOf = (current) => {
  const others = OPEN_SURVEYS.filter((survey) => survey.id !== current.id);
  return [...others.filter((survey) => familyOf(survey) === familyOf(current)), ...others.filter((survey) => familyOf(survey) !== familyOf(current))];
};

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
    // A resposta de um lote que o servidor segura antes de gravar: { promise }.
    // Vale para um pedido.
    responseHold: null,
    // A faixa "A seguir" (ICM 87). O feed social: os itens que `GET /api/feed`
    // devolve, ou null para a rota não existir (a API de antes, ou a leitura
    // que falha). `feedHold` segura a resposta do feed: { promise }.
    feed: null,
    feedHold: null,
    // Quantas leituras do feed o servidor já respondeu.
    feedDone: 0,
    // Fotos de capa que o servidor não acha (ids): a rota responde 404.
    missingPhotos: new Set(),
    // As pesquisas do site que o servidor diz que estão encerradas (ids).
    closed: new Set(),
    // O toque em sugestão: null grava; um número é o status da recusa;
    // "abort" derruba a rede; { promise } segura a resposta.
    tapFailure: null,
    // Os toques gravados, como a API guardaria: { key, fromSurveyId, … }.
    storedTaps: [],
    // Cadastro (ICM 88, #377). Contas sem cadastro: o sorteio recusa.
    unregistered: new Set(),
    // Contas com o cadastro por atualizar: a chave e o estado que informaram.
    outdated: new Map(),
    // A API de antes da ICM 88: o sorteio vem sem `registration` e a rota de
    // atualização não existe.
    before88: false,
    // A rota de atualização não existe, mas o sorteio pede a atualização.
    updateMissing: false,
    // O servidor segue dizendo que falta atualizar, mesmo depois de gravar.
    stuckOutdated: false,
    // Recusas programadas da atualização: "abort" derruba a rede; um objeto
    // é { status, code, field }.
    failUpdate: [],
    // A atualização que o servidor segura antes de responder: { promise }.
    updateHold: null,
    registrations() {
      return server.calls("POST", /^\/api\/registration$/).map((request) => request.body);
    },
    updates() {
      return server.calls("POST", /^\/api\/registration\/update$/).map((request) => request.body);
    },
    taps() {
      return server.calls("POST", /^\/api\/social\/suggestion-taps$/);
    },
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
  // Como no servidor (ICM 88): só o sorteio diz se o cadastro está em dia e,
  // quando não está, o estado informado. Nada da cidade e nada do CPF.
  const registrationView = (key) => {
    if (server.before88) return {};
    return { registration: server.outdated.has(key) ? { current: false, state: server.outdated.get(key) } : { current: true } };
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
    // Cadastro e atualização (ICM 88): os corpos conferidos pelas regras
    // compartilhadas, como no servidor.
    const refuse = (checked) => send(400, { error: "cadastro inválido", code: checked.code, current: { field: checked.field } });
    if (pathname === "/api/registration" && method === "POST") {
      if (!key.startsWith("pms_")) return send(401, { error: "sessão de jogador obrigatória", code: "PLAYER_SESSION_REQUIRED" });
      const checked = validateRegistration(body, { isCityOfState });
      if (!checked.ok) return refuse(checked);
      server.unregistered.delete(key);
      return send(200, { registered: true, status: "created", registeredAt: new Date().toISOString() });
    }
    if (pathname === "/api/registration/update" && method === "POST") {
      // O servidor de antes não tem a rota. Responde como o Express responde
      // quando nenhuma rota casa: 404 com uma página, sem código.
      if (server.before88 || server.updateMissing) {
        return route.fulfill({ status: 404, contentType: "text/html; charset=utf-8", body: "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<title>Error</title>\n</head>\n<body>\n<pre>Cannot POST /api/registration/update</pre>\n</body>\n</html>\n" });
      }
      if (server.updateHold) {
        const hold = server.updateHold;
        server.updateHold = null;
        await hold.promise;
      }
      if (server.failUpdate.length) {
        const failure = server.failUpdate.shift();
        if (failure === "abort") return route.abort("connectionreset");
        return send(failure.status, { error: "recusa simulada", code: failure.code, ...(failure.field ? { current: { field: failure.field } } : {}), ...(failure.status === 429 ? { retryAfterSeconds: 30 } : {}) });
      }
      if (!key.startsWith("pms_")) return send(401, { error: "sessão de jogador obrigatória", code: "PLAYER_SESSION_REQUIRED" });
      if (server.unregistered.has(key)) return send(403, { error: "cadastro com CPF obrigatório para responder", code: "CPF_REGISTRATION_REQUIRED" });
      const checked = validateRegistrationUpdate(body, { isCityOfState });
      if (!checked.ok) return refuse(checked);
      if (!server.stuckOutdated) server.outdated.delete(key);
      return send(200, { updated: true });
    }
    if (pathname === "/api/me/profile" && method === "GET") {
      const firstPlaces = PHOTO_SURVEYS
        .map((survey) => ({ surveyId: survey.id, cardId: personalRanking(survey, answered(server.roundsOf(key, survey)))[0]?.cardId }))
        .filter((entry) => entry.cardId);
      return send(200, { enabled: false, handle: null, consentVersion: null, consentedAt: null, surveys: [], firstPlaces, canEnable: true });
    }
    if (pathname === "/api/feed" && method === "GET") {
      if (server.feedHold) await server.feedHold.promise;
      server.feedDone += 1;
      if (!server.feed) return send(404, { error: "rota não simulada", code: "NOT_FOUND" });
      return send(200, { items: server.feed, nextCursor: null });
    }
    if (/^\/api\/social\/photos\/[^/]+$/.test(pathname) && method === "GET") {
      if (server.missingPhotos.has(pathname.split("/").at(-1))) return send(404, { error: "foto não encontrada", code: "SOCIAL_PHOTO_NOT_FOUND" });
      return route.fulfill({ status: 200, contentType: "image/png", body: COVER_PNG, headers: { "Cache-Control": "no-store" } });
    }
    if (pathname === "/api/social/suggestion-taps" && method === "POST") {
      const failure = server.tapFailure;
      if (failure === "abort") return route.abort("connectionreset");
      // A página pode já ter ido embora quando a resposta sai: tudo bem.
      if (failure?.promise) await failure.promise;
      if (typeof failure === "number") return send(failure, { error: "erro simulado", code: failure === 404 ? "NOT_FOUND" : "INTERNAL_ERROR" }).catch(() => {});
      if (!key.startsWith("pms_")) return send(401, { error: "sessão de jogador obrigatória", code: "PLAYER_SESSION_REQUIRED" });
      const checked = validateSuggestionTap(body);
      if (!checked.ok) return send(400, { error: "toque em sugestão inválido", code: "SOCIAL_SUGGESTION_INVALID", reason: checked.reason });
      server.storedTaps.push({ key, ...checked.value });
      return send(200, { ok: true }).catch(() => {});
    }
    const [, surveyId, action = ""] = pathname.match(/^\/api\/photo-surveys\/([^/]+)(?:\/(draw|response|result))?$/) || [];
    const survey = photoSurveyById(surveyId || "");
    if (!survey) return send(404, { error: "rota não simulada", code: "NOT_FOUND" });
    if (!action && method === "GET") return send(200, { ...publicPhotoSurvey(survey, new Date()), ...(server.closed.has(survey.id) ? { status: "closed" } : {}) });
    if (!key.startsWith("pms_")) return send(401, { error: "sessão de jogador obrigatória", code: "PLAYER_SESSION_REQUIRED" });
    if (server.unregistered.has(key)) return send(403, { error: "cadastro com CPF obrigatório para responder", code: "CPF_REGISTRATION_REQUIRED" });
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
        return send(200, { ...view, ...registrationView(key) });
      }
      if (!last) {
        server.rounds.set(slot, [{ round: 1, shownIds: drawCards(survey, (limit) => randomInt(limit)), response: null }]);
      } else if (body?.next === true && last.response) {
        // Como no servidor (ICM 85): só o que as respostas ainda não ordenam; sem duelo por fazer, não há lote.
        const shownIds = drawDuels(survey, answered(rounds), (limit) => randomInt(limit));
        if (shownIds.length) server.rounds.set(slot, [...rounds, { round: last.round + 1, shownIds, response: null }]);
      }
      const current = server.rounds.get(slot);
      return send(200, { ...roundView(survey, current, current.at(-1)), ...registrationView(key) });
    }
    if (action === "response" && method === "POST") {
      if (server.responseHold) {
        const hold = server.responseHold;
        server.responseHold = null;
        await hold.promise;
      }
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

async function newContext(server, { width = 390, height = 844, mix = null, touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", hasTouch: touch });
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
const shot = async (page, name, { full = false } = {}) => {
  if (!shotsDir || browserName !== "chromium") return;
  // As fotos aparecem com uma transição curta: a captura espera ela acabar.
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${shotsDir}/${name}.png`, fullPage: full });
};

// Cadastro e atualização (ICM 88, #377). O CPF é o número de teste de sempre
// dos roteiros: só fecha os dígitos, não é de ninguém.
const VALID_CPF = "529.982.247-25";
const FORM_NOTE = "Não guardamos o número do CPF, só um código gerado a partir dele, para reconhecer um CPF repetido. Em público só aparece o resultado somado; a sua escolha só aparece no perfil que você ligar.";
const formNotice = (page) => page.locator("#ps-notice:not([hidden])");
const cityInput = (page) => page.locator("#ps-city");
const cityStatus = (page, status) => page.locator(`[data-city-field][data-status="${status}"]`).waitFor({ timeout: 15000 });
/** Espera a lista de municípios chegar: o campo da cidade deixa de estar parado. */
const cityReady = async (page) => {
  await cityStatus(page, "ready");
  await page.locator("#ps-city:not([disabled])").waitFor();
};
/** Os nomes na lista aberta de sugestões, na ordem; lista fechada, nenhum. */
const cityOptions = (page) => page.locator("#ps-city-list:not([hidden]) [role=option]").allInnerTexts();
const cityOption = (page, name) => page.locator("#ps-city-list").getByRole("option", { name, exact: true });
// A linha de aviso do campo: fica sempre na tela, vazia quando não há o que dizer.
// Sem os espaços das pontas: o WebKit devolve uma quebra de linha depois do botão.
const cityHint = async (page) => (await page.locator("#ps-city-hint").innerText()).trim();
/** O que a busca compartilhada sugere para o que foi digitado: os nomes, na ordem. */
const suggested = (state, typed) => searchCities(citiesOfState(state), typed).map((city) => city.name);
const codeOf = (state, name) => citiesOfState(state).find((city) => city.name === name).code;
const focusedId = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.dataset?.action || "");
const sideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
/** Digita o começo do nome e escolhe a cidade na lista, com o toque. */
async function pickCity(page, typed, name) {
  await cityReady(page);
  await cityInput(page).fill(typed);
  await cityOption(page, name).click();
  assert.equal(await cityInput(page).inputValue(), name);
}
/** O endereço do arquivo da lista de municípios, como o pacote o publica. */
const CITY_LIST_FILE = /\/assets\/municipios-data-[^/]+\.json$/;
/** Os pedidos do arquivo da lista de municípios feitos pelas páginas do contexto. */
function watchCityList(context) {
  const urls = [];
  context.on("request", (request) => {
    if (CITY_LIST_FILE.test(new URL(request.url()).pathname)) urls.push(request.url());
  });
  return urls;
}
/** Abre a pesquisa com uma conta sem cadastro e para no formulário. */
async function openForm(server, options) {
  server.unregistered.add(KEY);
  const page = await open(await newContext(server, options));
  await begin(page);
  await step(page, "Cadastro");
  return page;
}
/** Preenche o CPF, a idade e o gênero do formulário de cadastro. */
async function fillPerson(page) {
  await page.locator("#ps-cpf").fill(VALID_CPF);
  await page.getByRole("button", { name: "25 a 34" }).click();
  await page.getByRole("button", { name: "Prefiro não dizer" }).click();
}
/** Abre a pesquisa com o cadastro por atualizar e para na tela de atualização. */
async function openUpdate(server, state, options) {
  server.outdated.set(KEY, state);
  const page = await open(await newContext(server, options));
  await begin(page);
  await step(page, "Atualização do cadastro");
  return page;
}
const updateButton = (page) => page.locator('#ps-update button[type="submit"]');

// A faixa "A seguir" (ICM 87): os ids na ordem, e a espera até ela ter itens.
const stripIds = (page) => page.locator("nav.ps-next a[data-next]").evaluateAll((links) => links.map((link) => link.dataset.next));
const stripReady = (page) => page.locator("nav.ps-next:not([data-pending]) a[data-next]").first().waitFor({ state: "attached", timeout: 15000 });
const feedReads = (server) => server.calls("GET", /^\/api\/feed$/).length;
/** Onde ficam, na tela do duelo, as duas fotos, a barra, a faixa e o rodapé de abas. */
const duelLayout = (page) => page.evaluate(() => {
  const box = (element) => {
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, height: rect.height };
  };
  const tabbar = document.querySelector("nav.pm-tabbar")?.getBoundingClientRect();
  return {
    cards: [...document.querySelectorAll(".ps-grid--duel button[data-card]")].map(box),
    actions: box(document.querySelector(".ps-actions")),
    acts: [...document.querySelectorAll(".ps-actions button")].map(box),
    strip: box(document.querySelector("nav.ps-next")),
    links: [...document.querySelectorAll("nav.ps-next a[data-next]")].map(box),
    floor: tabbar && tabbar.height > 0 ? tabbar.top : window.innerHeight,
    fits: document.documentElement.scrollHeight <= window.innerHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth,
  };
});
/** Espera, sem tela, uma condição do servidor simulado (um pedido que chega depois da troca de visão). */
async function eventually(check, label) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(label);
}
// As telas em que o tamanho das fotos é medido: largura, altura, se o aviso
// de sem conexão está na tela, e se a faixa aparece. A faixa só usa espaço
// que sobra, e precisa de 64 px. Onde a sobra passa longe disso para um lado
// ou para o outro, o teste diz o que espera: aparece (true) ou não (false).
// Onde a conta fica a poucos pixels dos 64 (360×601, e qualquer tela com o
// aviso, cuja altura muda com a letra do aparelho), fica `null`: o teste só
// confere que a página decidiu pela conta, e anota o que viu.
const STRIP_VIEWS = [
  [360, 640, false, true],
  [390, 844, false, true],
  [390, 844, true, true],
  [360, 640, true, null],
  [360, 601, false, null],
  [375, 630, false, true],
  [360, 600, false, true],
  [414, 601, false, false],
  [430, 620, false, false],
];
const viewLabel = (width, height, offline) => `${width}×${height}${offline ? " com aviso" : ""}`;
// O tamanho de cada foto do duelo em cada uma dessas telas: `com` é com a
// lógica da faixa ligada; `semNo`, a mesma tela com o nó da faixa tirado;
// `semFaixa`, uma visita em que a faixa nunca existiu (a medida de sempre).
// `faixa` diz se ela estava à vista, e `sobra`, quantos pixels a tela do
// duelo deixava livres sem ela.
const photoSizes = {};
/**
 * A conta de caber da faixa, refeita na página: a altura da moldura (`room`),
 * a da tela do duelo sem a faixa (`bare`) e com ela (`full`), se ela cabe e
 * se está à vista.
 */
const stripFit = (page) => page.evaluate(() => {
  const frame = document.querySelector(".ps-shell");
  const node = document.querySelector("nav.ps-next");
  const room = Number.parseFloat(getComputedStyle(frame).minHeight);
  const hidden = node.hidden;
  const visible = node.getBoundingClientRect().height > 0;
  frame.style.minHeight = "0";
  node.hidden = true;
  const bare = frame.getBoundingClientRect().height;
  node.hidden = false;
  const full = frame.getBoundingClientRect().height;
  node.hidden = hidden;
  frame.style.minHeight = "";
  return { room, bare, full, hidden, visible, fits: full <= room + 0.5 };
});
const sizeOf = (card) => ({ width: card.width, height: card.height });
const sameSize = (a, b) => Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;
const sizeText = (size) => `${size.width}×${size.height}`;
/** Tira a conexão e espera o aviso de sem conexão entrar na tela. */
async function goOffline(page) {
  await page.context().setOffline(true);
  await page.locator("#ps-offline:not([hidden])").waitFor();
}
/** Devolve a conexão e espera o aviso sair. */
async function goOnline(page) {
  await page.context().setOffline(false);
  await page.locator("#ps-offline").waitFor({ state: "hidden" });
}
// Um item de pesquisa criada, como o feed o manda.
const feedCreated = (kind, id, title, coverPhotoId) => ({ kind, survey: { id, title, owner: { handle: "ana_fotos", avatarUrl: null }, photoCount: 8, coverPhotoId, createdAt: new Date().toISOString() } });
/** Conta, daqui em diante, quantas vezes a faixa que está na tela recebe a lista. */
const watchFills = (page) => page.evaluate(() => {
  window.__enchimentos = 0;
  new MutationObserver((records) => {
    for (const record of records) for (const node of record.addedNodes) if (node.classList?.contains("ps-next-row")) window.__enchimentos += 1;
  }).observe(document.querySelector("nav.ps-next"), { childList: true });
});
const fillsOf = (page) => page.evaluate(() => window.__enchimentos);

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
// Fora do CI, `POLIMATCH_E2E_ONLY` roda só os cenários com esse trecho no nome.
const only = process.env.CI ? "" : process.env.POLIMATCH_E2E_ONLY || "";
async function scenario(name, run) {
  if (only && !name.includes(only)) return;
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
    const others = OPEN_SURVEYS.filter((survey) => survey.id !== SURVEY.id);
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

  // A faixa "A seguir" (ICM 87, #375, decisão 0016) --------------------------

  await scenario("faixa A seguir: embaixo da barra, na ordem da folha Trocar; com o feed, primeiro o que ele traz; a mesma de um duelo ao outro; nunca muda o tamanho das fotos e só aparece onde cabe", async () => {
    // Sem feed (a leitura falha, ou a API é a de antes): só as pesquisas do site.
    const expected = othersOf(SURVEY).slice(0, 6);
    const shots = { "360×640": "18-faixa-360x640", "390×844": "19-faixa-390x844", "360×640 com aviso": "24-faixa-360x640-com-aviso", "414×601": "25-sem-faixa-414x601" };
    for (const [width, height, offline, wanted] of STRIP_VIEWS) {
      const label = viewLabel(width, height, offline);
      const server = createServer();
      const page = await start(server, { width, height });
      await stripReady(page);
      // As miniaturas chegam antes de a conexão cair.
      await page.waitForFunction(() => [...document.querySelectorAll(".ps-next-thumb img")].every((image) => image.complete && image.naturalWidth > 0), null, { timeout: 15000 });
      if (offline) await goOffline(page);
      const nav = page.locator("nav.ps-next");
      assert.equal(await nav.count(), 1, label);
      assert.deepEqual(await stripIds(page), expected.map((survey) => survey.id), `${label}: as outras pesquisas abertas, as do mesmo assunto primeiro`);
      const layout = await duelLayout(page);
      // A faixa só usa espaço que sobra: onde não cabe, sai, e a tela nunca rola.
      const fit = await stripFit(page);
      const visible = layout.strip.height > 0;
      const spare = Math.round((fit.room - fit.bare) * 100) / 100;
      assert.equal(visible, fit.fits, `${label}: a faixa aparece se, e só se, cabe (sobram ${spare} px, ela pede 64)`);
      if (wanted !== null) assert.equal(visible, wanted, `${label}: faixa ${wanted ? "na tela" : "fora da tela"} (sobram ${spare} px)`);
      assert.equal(layout.fits, true, `${label}: a tela não rola`);
      if (visible) {
        assert.ok(layout.strip.height > 40 && layout.strip.height <= 64.5, `${label}: a faixa é pequena (${layout.strip.height} px)`);
        assert.ok(layout.strip.top >= layout.actions.bottom - 0.5, `${label}: a faixa fica embaixo da barra de botões`);
        for (const button of layout.acts) assert.ok(button.bottom <= layout.strip.top + 0.5, `${label}: a faixa não cobre os botões do duelo`);
        assert.ok(layout.strip.bottom <= layout.floor + 0.5, `${label}: a faixa aparece inteira, acima da barra de abas`);
        for (const link of layout.links) assert.ok(link.top >= layout.strip.top - 0.5 && link.bottom <= layout.floor + 0.5, `${label}: nenhum item fica atrás da barra de abas`);
      } else {
        assert.equal(await nav.evaluate((node) => node.hidden), true, `${label}: sem lugar, a página tira a faixa`);
      }
      if (visible && !offline && shots[label]) {
        assert.equal(await nav.getAttribute("aria-label"), "Próximas pesquisas");
        assert.equal(await nav.locator(".ps-next-label").textContent(), "A seguir");
        assert.equal(await page.locator(".ps-main--duel > *").last().evaluate((node) => node.matches("nav.ps-next")), true, "a faixa é o último bloco da tela do duelo");
        assert.deepEqual(await nav.locator("a[data-next]").evaluateAll((links) => links.map((link) => link.getAttribute("href"))), expected.map((survey) => `./?p=${survey.id}`), "cada item é um link de sempre");
        assert.deepEqual(await nav.locator(".ps-next-title").allTextContents(), expected.map((survey) => survey.question));
        // O nome acessível do link é o título inteiro; a miniatura fica fora dele.
        for (const survey of expected) assert.equal(await nav.getByRole("link", { name: survey.question, exact: true }).count(), 1, `link "${survey.question}"`);
        // A miniatura é uma carta da pesquisa.
        await page.waitForFunction(() => [...document.querySelectorAll(".ps-next-thumb img")].every((image) => image.complete && image.naturalWidth > 0), null, { timeout: 15000 });
        assert.equal(await nav.locator(".ps-next-thumb img").count(), expected.length);
        // A fila desliza para o lado, e não a página.
        const row = await nav.locator(".ps-next-row").evaluate((node) => ({ scroll: node.scrollWidth, client: node.clientWidth, overflow: getComputedStyle(node).overflowX }));
        assert.ok(row.scroll > row.client && row.overflow === "auto", `${label}: a fila desliza (${row.scroll} em ${row.client})`);
        // Letra pequena, título em até duas linhas.
        const type = await nav.locator(".ps-next-title").evaluateAll((nodes) => nodes.map((node) => ({ size: Number.parseFloat(getComputedStyle(node).fontSize), line: Number.parseFloat(getComputedStyle(node).lineHeight), height: node.getBoundingClientRect().height })));
        for (const text of type) assert.ok(text.size <= 12 && text.height <= 2 * text.line + 0.5, `${label}: título com ${text.size} px em ${text.height} px de altura`);
      }
      if (shots[label]) await shot(page, shots[label]);
      // Tirado o nó da faixa, as fotos têm o mesmo tamanho: ela não toma lugar delas.
      await page.evaluate(() => document.querySelector("nav.ps-next").remove());
      const bare = await duelLayout(page);
      assert.ok(sameSize(bare.cards[0], layout.cards[0]) && sameSize(bare.cards[1], layout.cards[1]), `${label}: fotos de ${sizeText(layout.cards[0])} com a faixa e ${sizeText(bare.cards[0])} sem`);
      assert.equal(bare.fits, true, `${label}: sem a faixa, a tela não rola`);
      photoSizes[label] = { faixa: visible ? "na tela" : "fora da tela", sobra: spare, com: sizeOf(layout.cards[0]), semNo: sizeOf(bare.cards[0]) };
      for (const context of contexts.splice(0)) await context.close();
    }

    // Em tela com menos de 600 px de altura a faixa não aparece.
    for (const [width, height] of [[360, 599], [320, 568], [844, 390]]) {
      const server = createServer();
      const page = await start(server, { width, height });
      await stripReady(page);
      const layout = await duelLayout(page);
      assert.equal(layout.strip.height, 0, `${width}×${height}: faixa fora da tela`);
      if (height >= 500) assert.equal(layout.fits, true, `${width}×${height}: a tela não rola`);
      for (const context of contexts.splice(0)) await context.close();
    }

    // Com o feed: primeiro o que ele traz, na ordem do servidor; depois as
    // abertas do site que faltam. A pesquisa da tela, a repetida, a que este
    // aplicativo não conhece e "Você está em dia" ficam de fora.
    const server = createServer();
    const [createdA, createdB, coverA, coverB] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const promoted = othersOf(SURVEY).at(-1);
    const longTitle = "Qual destas oito capas de caderno você escolheria para usar o ano inteiro?";
    const createdItem = feedCreated;
    const sponsoredItem = (survey) => ({ kind: "sponsored", survey: { surveyId: survey.id, subject: survey.subject, question: survey.question, note: "" } });
    server.feed = [
      createdItem("following", createdA, "Qual capa você prefere?", coverA),
      sponsoredItem(promoted),
      { kind: "caughtUp" },
      sponsoredItem(SURVEY),
      { kind: "sponsored", survey: { surveyId: "pesquisa-de-outra-versao", subject: "Novo", question: "Uma pesquisa que este aplicativo não conhece", note: "" } },
      createdItem("suggested", createdB, longTitle, coverB),
      createdItem("following", createdA, "Qual capa você prefere?", coverA),
    ];
    const withFeed = [createdA, promoted.id, createdB, ...othersOf(SURVEY).filter((survey) => survey.id !== promoted.id).map((survey) => survey.id)].slice(0, 6);
    assert.equal(withFeed.length, 6, "a lista corta em seis");
    const page = await start(server);
    await stripReady(page);
    const nav = page.locator("nav.ps-next");
    assert.deepEqual(await stripIds(page), withFeed, "o feed na frente, na ordem do servidor");
    assert.deepEqual(await nav.locator("a[data-next]").evaluateAll((links) => links.map((link) => link.getAttribute("href"))), withFeed.map((id) => ([createdA, createdB].includes(id) ? `./?c=${id}` : `./?p=${id}`)), "a pesquisa criada leva ao endereço dela");
    // A miniatura da pesquisa criada é a foto de capa, pelo endereço do Blob.
    await page.waitForFunction(() => [...document.querySelectorAll(".ps-next-thumb img")].every((image) => image.complete && image.naturalWidth > 0), null, { timeout: 15000 });
    assert.deepEqual(await nav.locator("img[data-photo]").evaluateAll((images) => images.map((image) => [image.dataset.photo, image.getAttribute("src").startsWith("blob:")])), [[coverA, true], [coverB, true]]);
    // O título comprido aparece em duas linhas, e o link diz o título inteiro.
    assert.equal(await nav.getByRole("link", { name: longTitle, exact: true }).count(), 1);
    const long = await nav.locator(`a[data-next="${createdB}"] .ps-next-title`).evaluate((node) => ({ line: Number.parseFloat(getComputedStyle(node).lineHeight), height: node.getBoundingClientRect().height, cut: node.scrollHeight > node.clientHeight }));
    assert.ok(long.height <= 2 * long.line + 0.5 && long.cut, `o título comprido fica em duas linhas (${long.height} px)`);
    assert.equal(await fits(page), true);
    assert.equal(feedReads(server), 1, "a página lê o feed uma vez");
    await shot(page, "20-faixa-com-feed");
    // A mesma de um duelo ao outro: o mesmo nó, as mesmas imagens, a fila onde a pessoa deixou.
    await page.evaluate(() => {
      const strip = document.querySelector("nav.ps-next");
      strip.__mesma = true;
      for (const image of strip.querySelectorAll("img")) image.__mesma = true;
      strip.querySelector(".ps-next-row").scrollLeft = 120;
    });
    const same = () => page.evaluate(() => {
      const strip = document.querySelector("nav.ps-next");
      return { node: strip?.__mesma === true, images: [...strip.querySelectorAll("img")].every((image) => image.__mesma === true && image.complete && image.naturalWidth > 0), left: strip.querySelector(".ps-next-row").scrollLeft, last: document.querySelector(".ps-main--duel").lastElementChild === strip };
    });
    await page.waitForTimeout(100);
    await tap(page, 0);
    await step(page, duelStep(2));
    await ready(page);
    assert.deepEqual(await same(), { node: true, images: true, left: 120, last: true }, "do duelo 1 ao 2 a faixa é a mesma");
    assert.deepEqual(await stripIds(page), withFeed);
    await act(page, "duel-undo").click();
    await step(page, duelStep(1));
    await ready(page);
    assert.deepEqual(await same(), { node: true, images: true, left: 120, last: true }, "depois do Voltar também");
    await finishBatch(page);
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    assert.deepEqual(await same(), { node: true, images: true, left: 120, last: true }, "e de um lote ao seguinte");
    assert.deepEqual(await stripIds(page), withFeed);
    assert.equal(feedReads(server), 1, "nenhuma leitura a mais do feed");
    assert.equal(server.taps().length, 0, "sem toque na faixa, nada é mandado");
  });

  await scenario("toque na faixa: troca de pesquisa sem recarregar, manda o corpo certo, e a volta acha o lote e o tempo guardados", async () => {
    const server = createServer();
    const page = await start(server);
    await page.evaluate(() => { window.__mesmaPagina = true; });
    await stripReady(page);
    const shown = await stripIds(page);
    assert.deepEqual(shown, othersOf(SURVEY).map((survey) => survey.id));
    // Decide o duelo 1 depois de pensar e olha o duelo 2 por um tempo.
    await page.waitForTimeout(500);
    const first = await tap(page, 0);
    await step(page, duelStep(2));
    await ready(page);
    const second = await cardIds(page);
    await page.waitForTimeout(600);
    // Toca na terceira sugestão.
    const target = photoSurveyById(shown[2]);
    await page.locator(`nav.ps-next a[data-next="${target.id}"]`).click();
    await page.waitForURL(urlOf(target));
    await page.locator("#ps-action:not([disabled])").waitFor();
    assert.equal(await page.locator("#ps-title").innerText(), target.question);
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true, "a troca é na mesma página");
    assert.equal(await page.locator("nav.ps-next").count(), 0, "fora do duelo não há faixa");
    await eventually(() => server.taps().length === 1, "o toque foi mandado");
    const [sent] = server.taps();
    assert.deepEqual(sent.body, { fromSurveyId: SURVEY.id, toSurveyId: target.id, shownIds: shown, position: 2 }, "de onde saiu, para onde foi, o que havia na faixa e a posição tocada");
    assert.equal(sent.key, KEY, "com a sessão da pessoa");
    await eventually(() => server.storedTaps.length === 1, "o toque foi aceito");
    assert.equal(server.bodies().length, 0, "o toque não grava resposta");
    // O que foi decidido e o tempo dos duelos ficam guardados, também o do duelo que estava na tela.
    const kept = await savedLot(page, SURVEY);
    assert.deepEqual([kept.step, kept.picks[0], kept.picks[1]], [1, first, null]);
    assert.ok(kept.ms[0] >= 450 && kept.ms[1] >= 550, `o tempo dos duelos fica guardado (${kept.ms[0]} e ${kept.ms[1]} ms)`);
    // Na outra pesquisa a faixa é a dela; o toque na primeira pesquisa volta ao mesmo duelo.
    await begin(page);
    await step(page, duelStep(1));
    await ready(page);
    await stripReady(page);
    const there = await stripIds(page);
    assert.deepEqual(there, othersOf(target).map((survey) => survey.id), "a lista é da pesquisa que está na tela");
    const back = there.indexOf(SURVEY.id);
    assert.ok(back >= 0);
    await page.locator(`nav.ps-next a[data-next="${SURVEY.id}"]`).click();
    await page.waitForURL(urlOf(SURVEY));
    await step(page, duelStep(2));
    await ready(page);
    assert.deepEqual(await cardIds(page), second, "a pesquisa de antes volta no mesmo duelo");
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true);
    await eventually(() => server.taps().length === 2, "o segundo toque foi mandado");
    assert.deepEqual(server.taps()[1].body, { fromSurveyId: target.id, toSurveyId: SURVEY.id, shownIds: there, position: back });
    assert.equal(server.roundsOf().length, 1, "voltar não emite outro lote");
    await stripReady(page);
    assert.deepEqual(await stripIds(page), shown);
    const rest = await finishBatch(page, { from: 2 });
    await step(page, duelStep(1, { round: 2 }));
    const [body] = server.bodies();
    assert.deepEqual(body.pickIds, [first, ...rest], "as escolhas de antes da troca valem");
    assert.ok(body.duelMs[0] === kept.ms[0] && body.duelMs[1] >= kept.ms[1], `o tempo de antes da troca vai junto (${body.duelMs[0]} e ${body.duelMs[1]} ms)`);
    assert.equal(feedReads(server), 1, "o feed que falhou não é pedido de novo a cada pesquisa");
    assert.equal(await page.locator("#ps-notice:not([hidden])").count(), 0);
  });

  await scenario("toque com o envio falhando: a troca de pesquisa acontece igual, sem aviso", async () => {
    const target = othersOf(SURVEY)[0];
    for (const [label, failure] of [["o servidor recusa", 500], ["a API de antes, sem a rota", 404], ["a rede cai", "abort"], ["o servidor não responde", "hold"]]) {
      const server = createServer();
      let release = () => {};
      server.tapFailure = failure === "hold" ? { promise: new Promise((resolve) => { release = resolve; }) } : failure;
      const page = await start(server);
      await page.evaluate(() => { window.__mesmaPagina = true; });
      await stripReady(page);
      await page.locator(`nav.ps-next a[data-next="${target.id}"]`).click();
      await page.waitForURL(urlOf(target), { timeout: 5000 });
      await page.locator("#ps-action:not([disabled])").waitFor();
      assert.equal(await page.locator("#ps-title").innerText(), target.question, label);
      assert.equal(await page.evaluate(() => window.__mesmaPagina), true, `${label}: a troca é na mesma página`);
      assert.equal(await page.locator("#ps-notice:not([hidden])").count(), 0, `${label}: sem aviso`);
      await eventually(() => server.taps().length === 1, `${label}: a página tentou mandar o toque`);
      assert.equal(server.storedTaps.length, 0, `${label}: nada gravado`);
      // A pesquisa tocada joga como sempre.
      await begin(page);
      await step(page, duelStep(1));
      await ready(page);
      await tap(page, 0);
      await step(page, duelStep(2));
      assert.equal(await page.locator("#ps-notice:not([hidden])").count(), 0, `${label}: sem aviso depois`);
      release();
      for (const context of contexts.splice(0)) await context.close();
    }
  });

  await scenario("lista vazia: sem faixa e sem espaço reservado; nessa visita, sem faixa nenhuma, as fotos têm o tamanho medido com a faixa em cada tela", async () => {
    for (const [width, height, offline] of STRIP_VIEWS) {
      const label = viewLabel(width, height, offline);
      // O servidor diz, na capa, que as outras pesquisas estão encerradas, e o feed não traz nada.
      const server = createServer();
      server.feed = [];
      for (const survey of othersOf(SURVEY)) server.closed.add(survey.id);
      const context = await newContext(server, { width, height });
      const page = await context.newPage();
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.goto(appUrl, { waitUntil: "domcontentloaded" });
      await page.locator(`a.ps-feed-card[data-survey="${SURVEY.id}"]`).click();
      await page.waitForURL(urlOf(SURVEY));
      await begin(page);
      await step(page, duelStep(1));
      await ready(page);
      await page.waitForTimeout(300);
      assert.equal(await page.locator(".ps-next").count(), 0, `${label}: sem o que sugerir, não há faixa`);
      assert.equal(feedReads(server), 1, "o feed lido na capa serve: o duelo não pede de novo");
      if (offline) await goOffline(page);
      const layout = await duelLayout(page);
      assert.equal(layout.fits, true, label);
      assert.ok(Math.abs(layout.actions.bottom - layout.floor) < 1, `${label}: a barra de botões fica no pé da tela, sem espaço reservado (${layout.actions.bottom} e ${layout.floor})`);
      // A medida de sempre: nesta visita o nó da faixa nunca entrou na tela.
      const measured = photoSizes[label];
      assert.ok(measured, `${label}: o tamanho com a faixa foi medido no cenário da faixa`);
      measured.semFaixa = sizeOf(layout.cards[0]);
      assert.ok(sameSize(measured.com, measured.semFaixa), `${label}: fotos de ${sizeText(measured.com)} com a faixa e ${sizeText(measured.semFaixa)} sem`);
      // Do duelo 1 ao 2 segue sem faixa.
      if (offline) await goOnline(page);
      await tap(page, 0);
      await step(page, duelStep(2));
      await ready(page);
      assert.equal(await page.locator(".ps-next").count(), 0);
      for (const open of contexts.splice(0)) await open.close();
    }
    if (shotsDir && browserName === "chromium") writeFileSync(`${shotsDir}/faixa-medidas.json`, `${JSON.stringify(photoSizes, null, 2)}\n`);
  });

  await scenario("faixa parada: durante Registrando… e com o lote travado depois de uma falha de envio, o toque não leva a lugar nenhum", async () => {
    const server = createServer();
    const page = await start(server);
    await stripReady(page);
    const shown = await stripIds(page);
    const stripState = () => page.locator("nav.ps-next").evaluate((node) => ({ inert: node.hasAttribute("inert"), hidden: node.hidden, opacity: Number(getComputedStyle(node).opacity), height: node.getBoundingClientRect().height }));
    assert.deepEqual(await stripState(), { inert: false, hidden: false, opacity: 1, height: 64 });
    // Nem o toque de verdade nem o toque por script (leitor de tela, teclado) trocam de pesquisa.
    const tryTaps = async (label) => {
      await page.locator("nav.ps-next a[data-next]").first().click({ force: true, timeout: 3000 }).catch(() => {});
      await page.locator("nav.ps-next a[data-next]").first().evaluate((link) => link.click());
      await page.waitForTimeout(300);
      assert.equal(page.url(), urlOf(SURVEY), `${label}: a pesquisa não troca`);
      assert.equal(server.taps().length, 0, `${label}: nenhum toque mandado`);
    };
    // O servidor segura a resposta do lote: a tela fica em "Registrando…".
    let release;
    server.responseHold = { promise: new Promise((resolve) => { release = resolve; }) };
    await finishBatch(page);
    await page.waitForFunction(() => document.querySelector(".ps-main--duel .ps-hint")?.textContent === "Registrando as suas escolhas…", null, { timeout: 15000 });
    const sending = await stripState();
    assert.deepEqual([sending.inert, sending.hidden, sending.height], [true, false, 64], "a faixa fica na tela, parada");
    assert.ok(sending.opacity < 1, "e mais clara");
    assert.deepEqual(await stripIds(page), shown);
    await tryTaps("Registrando");
    await shot(page, "21-faixa-parada");
    release();
    // O lote seguinte chega: a faixa volta a aceitar toque, com a mesma lista.
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    assert.deepEqual(await stripState(), { inert: false, hidden: false, opacity: 1, height: 64 });
    assert.deepEqual(await stripIds(page), shown, "a mesma lista de um lote ao outro");
    // Sem saber se o envio chegou, o lote fica travado: a faixa também.
    server.dropAfterApply = 1;
    await finishBatch(page, { round: 2 });
    await page.locator("#ps-notice:not([hidden])", { hasText: "Não deu para saber" }).waitFor();
    const locked = await stripState();
    assert.deepEqual([locked.inert, locked.hidden], [true, false], "travado depois da falha, a faixa fica parada");
    assert.equal(await fits(page), true, "o aviso, o Tentar de novo e a faixa cabem na tela");
    await tryTaps("lote travado");
    await page.locator('[data-action="confirm"]', { hasText: "Tentar de novo" }).click();
    await step(page, duelStep(1, { round: 3 }));
    await ready(page);
    assert.equal((await stripState()).inert, false);
    // Destravada, o toque troca de pesquisa e é mandado.
    await page.locator("nav.ps-next a[data-next]").first().click();
    await page.waitForURL(urlOf(photoSurveyById(shown[0])));
    await eventually(() => server.taps().length === 1, "o toque foi mandado");
    assert.equal(server.taps()[0].body.position, 0);
  });

  await scenario("a faixa que chega depois do duelo entra sem redesenhar: o foco, as fotos, a barra de botões e o relógio ficam como estavam; vazia, o lugar guardado só sai no duelo seguinte", async () => {
    const createdId = crypto.randomUUID();
    const markDuel = (page) => page.evaluate(() => {
      const grid = document.querySelector(".ps-grid--duel");
      grid.__antes = true;
      for (const image of grid.querySelectorAll("img")) image.__antes = true;
    });
    const sameDuel = (page) => page.evaluate(() => {
      const grid = document.querySelector(".ps-grid--duel");
      return grid.__antes === true && grid.dataset.ready === "true" && [...grid.querySelectorAll("img")].every((image) => image.__antes === true);
    });
    const focusOf = (page) => page.evaluate(() => document.activeElement?.id || "");
    // Nada na tela do duelo mudou de lugar nem de tamanho: as fotos e a barra de botões.
    const assertStill = (before, after, label) => {
      for (const index of [0, 1]) {
        assert.ok(Math.abs(after.cards[index].top - before.cards[index].top) < 0.5 && sameSize(after.cards[index], before.cards[index]), `${label}: as fotos não pulam nem mudam de tamanho`);
      }
      assert.ok(Math.abs(after.actions.top - before.actions.top) < 0.5, `${label}: a barra de botões fica onde estava (${before.actions.top} e ${after.actions.top})`);
      for (const index of [0, 1, 2, 3]) assert.ok(Math.abs(after.acts[index].top - before.acts[index].top) < 0.5, `${label}: cada botão fica onde estava`);
      assert.equal(after.fits, true, label);
    };

    // A lista chega com itens (do feed, ou só do site quando a leitura falha),
    // numa tela em que a faixa cabe e numa em que não cabe.
    for (const [late, width, height, roomy] of [["feed", 360, 640, true], ["falha", 360, 640, true], ["feed sem lugar", 414, 601, false]]) {
      const server = createServer();
      if (late !== "falha") server.feed = [feedCreated("following", createdId, "Qual capa você prefere?", crypto.randomUUID())];
      let release;
      server.feedHold = { promise: new Promise((resolve) => { release = resolve; }) };
      // O feed está preso e o duelo abre do mesmo jeito: a leitura não trava o duelo.
      const page = await start(server, { width, height });
      await eventually(() => feedReads(server) === 1, "o feed foi pedido");
      // Enquanto a lista não chega, a faixa só guarda o lugar: nada à vista, nada para tocar.
      const pending = page.locator("nav.ps-next[data-pending]");
      assert.equal(await pending.count(), 1, late);
      assert.equal(await page.locator("nav.ps-next a").count(), 0);
      assert.equal(await fits(page), true);
      await markDuel(page);
      const before = await duelLayout(page);
      if (roomy) {
        assert.equal(await pending.evaluate((node) => getComputedStyle(node).visibility), "hidden");
        assert.ok(Math.abs(before.strip.height - 64) < 0.5 && Math.abs(before.floor - before.actions.bottom - 64) < 1, `${late}: o lugar da faixa já está guardado embaixo da barra (${before.floor - before.actions.bottom} px)`);
      } else {
        // O lugar guardado segue a mesma regra da faixa: onde não cabe, não ocupa nada.
        assert.equal(await pending.evaluate((node) => node.hidden), true, `${late}: sem lugar, nem o lugar guardado entra`);
        assert.ok(before.strip.height === 0 && Math.abs(before.floor - before.actions.bottom) < 1, `${late}: a barra fica no pé da tela`);
      }
      assert.equal(await focusOf(page), "ps-title", "o foco está no título do duelo");
      // A pessoa olha o duelo por um tempo; aí a lista chega.
      await page.waitForTimeout(700);
      release();
      await stripReady(page);
      const after = await duelLayout(page);
      assert.equal(await focusOf(page), "ps-title", `${late}: o foco fica onde estava`);
      assert.equal(await sameDuel(page), true, `${late}: o duelo não é redesenhado, as fotos são as mesmas`);
      assert.equal(await page.locator(".ps-grid--duel button[data-card]:not([disabled])").count(), 2, "as fotos seguem liberadas");
      assert.equal(await page.locator("#ps-step").textContent(), duelStep(1));
      assertStill(before, after, late);
      assert.equal(after.strip.height > 0, roomy, `${late}: a faixa ${roomy ? "entra no lugar guardado" : "segue fora da tela"}`);
      const ids = await stripIds(page);
      if (late === "falha") assert.deepEqual(ids, othersOf(SURVEY).map((survey) => survey.id), "sem o feed, ficam as pesquisas do site");
      // Com sete pesquisas no site (ICM 91, #378), o item do feed na frente
      // empurra a última para fora: a faixa corta em seis.
      else assert.deepEqual(ids, [createdId, ...othersOf(SURVEY).map((survey) => survey.id)].slice(0, 6), "o que o feed trouxe vem na frente, e a lista corta em seis");
      assert.equal(feedReads(server), 1);
      // O relógio do duelo não foi tocado: o tempo do duelo 1 conta a espera inteira.
      await tap(page, 0);
      await finishBatch(page, { from: 2 });
      await step(page, duelStep(1, { round: 2 }));
      const [body] = server.bodies();
      assert.ok(body.duelMs[0] >= 650 && body.duelMs[0] < 30000, `${late}: o duelo 1 levou ${body.duelMs[0]} ms`);
      for (const context of contexts.splice(0)) await context.close();
    }

    // A lista chega vazia: na capa a leitura do feed falhou e o servidor disse
    // que as outras pesquisas estão encerradas; no duelo a página pede o feed
    // de novo, e ele vem sem nada.
    const server = createServer();
    for (const survey of othersOf(SURVEY)) server.closed.add(survey.id);
    const context = await newContext(server, { width: 360, height: 640 });
    const page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(appUrl, { waitUntil: "domcontentloaded" });
    const card = page.locator(`a.ps-feed-card[data-survey="${SURVEY.id}"]`);
    await card.waitFor();
    assert.equal(feedReads(server), 1, "a capa pediu o feed, e a leitura falhou");
    let release;
    server.feed = [];
    server.feedHold = { promise: new Promise((resolve) => { release = resolve; }) };
    await card.click();
    await page.waitForURL(urlOf(SURVEY));
    await begin(page);
    await step(page, duelStep(1));
    await ready(page);
    await eventually(() => feedReads(server) === 2, "o duelo pediu o feed");
    const pending = page.locator("nav.ps-next[data-pending]");
    assert.equal(await pending.count(), 1, "sem nada do site para sugerir, o lugar fica guardado do mesmo jeito");
    await markDuel(page);
    const before = await duelLayout(page);
    assert.ok(Math.abs(before.floor - before.actions.bottom - 64) < 1, "o lugar da faixa está guardado embaixo da barra");
    await page.waitForTimeout(300);
    release();
    await eventually(() => server.feedDone === 2, "o feed respondeu");
    await page.waitForTimeout(300);
    // Nada para sugerir: o lugar guardado fica como está até o duelo seguinte.
    assert.equal(await pending.count(), 1, "vazia: o lugar guardado não sai no meio do duelo");
    assert.equal(await pending.evaluate((node) => getComputedStyle(node).visibility), "hidden");
    assert.equal(await page.locator("nav.ps-next a").count(), 0);
    assert.equal(await sameDuel(page), true, "vazia: o duelo não é redesenhado");
    assert.equal(await focusOf(page), "ps-title");
    assertStill(before, await duelLayout(page), "vazia");
    // No duelo seguinte o lugar sai, e a barra volta ao pé da tela.
    await tap(page, 0);
    await step(page, duelStep(2));
    await ready(page);
    assert.equal(await page.locator(".ps-next").count(), 0, "vazia: no duelo seguinte não há faixa nem lugar guardado");
    const next = await duelLayout(page);
    assert.ok(Math.abs(next.floor - next.actions.bottom) < 1 && next.fits, "a barra de botões fica no pé da tela");
    assert.ok(sameSize(next.cards[0], before.cards[0]), "as fotos seguem do mesmo tamanho");
    assert.equal(feedReads(server), 2, "a faixa pediu o feed uma vez só");
  });

  await scenario("leitura do feed a caminho: a abertura seguinte espera por ela e sai com o feed na frente; a mesma pesquisa reaberta enche a faixa uma vez só; a leitura que a capa pede por cima também serve", async () => {
    const createdId = crypto.randomUUID();
    const feedFirst = (survey) => [createdId, ...othersOf(survey).map((item) => item.id)].slice(0, 6);
    // Um servidor com o feed preso até `release()`.
    const held = () => {
      const server = createServer();
      server.feed = [feedCreated("following", createdId, "Qual capa você prefere?", crypto.randomUUID())];
      let release;
      server.feedHold = { promise: new Promise((resolve) => { release = resolve; }) };
      return { server, release: () => release() };
    };
    const switchTo = async (page, survey) => {
      await act(page, "switch").click();
      await page.locator(`dialog.ps-switch[open] a.ps-survey[href="./?p=${survey.id}"]`).click();
      await page.waitForURL(urlOf(survey));
      await page.locator("#ps-action:not([disabled])").waitFor();
    };
    const waiting = async (page, label) => {
      assert.equal(await page.locator("nav.ps-next[data-pending]").count(), 1, `${label}: a faixa guarda o lugar e espera`);
      assert.equal(await page.locator("nav.ps-next a").count(), 0, `${label}: sem lista por enquanto`);
    };
    // A lista chega: a faixa na tela foi preenchida uma vez, com o feed na frente.
    const arrived = async (page, survey, label) => {
      await stripReady(page);
      await page.waitForTimeout(250);
      assert.deepEqual(await stripIds(page), feedFirst(survey), `${label}: o que o feed trouxe vem na frente`);
      assert.equal(await fillsOf(page), 1, `${label}: a faixa é preenchida uma vez só`);
    };

    // 1. Abre uma pesquisa, troca para outra antes de o feed chegar.
    {
      const { server, release } = held();
      const page = await start(server);
      await eventually(() => feedReads(server) === 1, "o feed foi pedido");
      await waiting(page, "primeira pesquisa");
      await switchTo(page, SECOND);
      await begin(page);
      await step(page, duelStep(1));
      await ready(page);
      await waiting(page, "segunda pesquisa");
      assert.equal(feedReads(server), 1, "a segunda abertura espera a leitura que já estava a caminho");
      await watchFills(page);
      release();
      await arrived(page, SECOND, "segunda pesquisa");
      assert.equal(feedReads(server), 1);
      for (const context of contexts.splice(0)) await context.close();
    }

    // 2. A mesma pesquisa, reaberta antes de o feed chegar.
    {
      const { server, release } = held();
      const page = await start(server);
      await tap(page, 0);
      await step(page, duelStep(2));
      await ready(page);
      await switchTo(page, SECOND);
      await page.goBack();
      await page.waitForURL(urlOf(SURVEY));
      await step(page, duelStep(2));
      await ready(page);
      await waiting(page, "pesquisa reaberta");
      assert.equal(feedReads(server), 1, "reabrir não pede o feed de novo");
      await watchFills(page);
      release();
      await arrived(page, SURVEY, "pesquisa reaberta");
      assert.equal(feedReads(server), 1);
      for (const context of contexts.splice(0)) await context.close();
    }

    // 3. A pessoa passa pela capa, que pede o feed por cima do pedido da
    //    faixa; a primeira leitura é descartada e vale a da capa.
    {
      const { server, release } = held();
      const page = await start(server);
      await tap(page, 0);
      await step(page, duelStep(2));
      await ready(page);
      await eventually(() => feedReads(server) === 1, "a faixa pediu o feed");
      await page.locator('.pm-tabbar a[href="./"]').click();
      await page.waitForURL(appUrl);
      await eventually(() => feedReads(server) === 2, "a capa pediu o feed por cima");
      await page.goBack();
      await page.waitForURL(urlOf(SURVEY));
      await step(page, duelStep(2));
      await ready(page);
      await waiting(page, "depois da capa");
      await watchFills(page);
      release();
      await arrived(page, SURVEY, "depois da capa");
      assert.equal(feedReads(server), 2, "a faixa não pede uma terceira leitura");
    }
  });

  await scenario("foto de capa que falha: pedida uma vez só, e não a cada duelo", async () => {
    const server = createServer();
    const [createdA, createdB, coverOk, coverBad] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    server.feed = [feedCreated("following", createdA, "Qual capa você prefere?", coverOk), feedCreated("suggested", createdB, "Qual destes cadernos?", coverBad)];
    server.missingPhotos.add(coverBad);
    const photoReads = (id) => server.calls("GET", new RegExp(`^/api/social/photos/${id}$`)).length;
    const covers = () => page.locator("nav.ps-next img[data-photo]").evaluateAll((images) => images.map((image) => [image.dataset.photo, (image.getAttribute("src") || "").startsWith("blob:"), image.dataset.failed === "true"]));
    const page = await start(server);
    await stripReady(page);
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll("nav.ps-next img[data-photo]")];
      return images.length === 2 && images.every((image) => image.getAttribute("src") || image.dataset.failed);
    }, null, { timeout: 15000 });
    assert.deepEqual(await covers(), [[coverOk, true, false], [coverBad, false, true]], "uma capa chegou, a outra falhou");
    assert.deepEqual([photoReads(coverOk), photoReads(coverBad)], [1, 1]);
    // Três duelos, um Voltar e a virada de lote: a faixa volta para a tela a cada um.
    await tap(page, 0);
    await step(page, duelStep(2));
    await ready(page);
    await tap(page, 0);
    await step(page, duelStep(3));
    await ready(page);
    await act(page, "duel-undo").click();
    await step(page, duelStep(2));
    await ready(page);
    await finishBatch(page, { from: 2 });
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    await page.waitForTimeout(300);
    assert.deepEqual([photoReads(coverOk), photoReads(coverBad)], [1, 1], "nenhum pedido a mais, nem da foto que falhou");
    assert.deepEqual(await covers(), [[coverOk, true, false], [coverBad, false, true]]);
    // A miniatura que falhou fica só com o fundo claro; a faixa segue inteira.
    assert.equal(await page.locator(`nav.ps-next img[data-photo="${coverBad}"]`).evaluate((image) => getComputedStyle(image).visibility), "hidden");
    assert.deepEqual((await stripIds(page)).slice(0, 2), [createdA, createdB]);
    assert.equal(await page.locator("#ps-notice:not([hidden])").count(), 0, "sem aviso");
  });

  await scenario("toque com tecla de abrir em outra aba, ou com o botão do meio: o link segue sozinho e nada é mandado", async () => {
    const server = createServer();
    const page = await start(server);
    await page.evaluate(() => { window.__mesmaPagina = true; });
    await stripReady(page);
    const target = othersOf(SURVEY)[0];
    const link = page.locator(`nav.ps-next a[data-next="${target.id}"]`);
    // Um clique de script com a tecla (ou o botão) marcada. O último ouvinte do
    // documento anota se a página segurou o clique e segura ele mesmo a
    // navegação do navegador, para a aba do teste ficar onde está.
    const modified = (init) => link.evaluate((node, options) => {
      let heldByPage = null;
      const last = (event) => {
        heldByPage = event.defaultPrevented;
        event.preventDefault();
      };
      document.addEventListener("click", last, { once: true });
      node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window, ...options }));
      document.removeEventListener("click", last);
      return heldByPage;
    }, init);
    for (const [label, init] of [["Ctrl", { ctrlKey: true }], ["Cmd", { metaKey: true }], ["Shift", { shiftKey: true }], ["Alt", { altKey: true }], ["botão do meio", { button: 1 }]]) {
      assert.equal(await modified(init), false, `${label}: a página deixa o link seguir sozinho`);
      await page.waitForTimeout(150);
      assert.equal(page.url(), urlOf(SURVEY), `${label}: esta aba fica na pesquisa`);
      assert.equal(server.taps().length, 0, `${label}: nenhum toque mandado`);
    }
    assert.equal(await page.locator("#ps-step").textContent(), duelStep(1), "o duelo segue na tela");
    // O toque simples segue trocando de pesquisa nesta aba e mandando o toque.
    await link.click();
    await page.waitForURL(urlOf(target));
    await eventually(() => server.taps().length === 1, "o toque simples foi mandado");
    assert.equal(server.taps()[0].body.toSurveyId, target.id);
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true);
  });

  await scenario("a faixa que sai e volta (janela em que não cabe, janela baixa, aviso na tela) acha a fila onde a pessoa deixou", async () => {
    const server = createServer();
    const page = await start(server, { width: 360, height: 640 });
    await stripReady(page);
    const strip = () => page.locator("nav.ps-next").evaluate((node) => ({ height: node.getBoundingClientRect().height, left: node.querySelector(".ps-next-row").scrollLeft }));
    const shown = (visible) => page.waitForFunction((expected) => (document.querySelector("nav.ps-next").getBoundingClientRect().height > 0) === expected, visible, { timeout: 5000 });
    // A pessoa desliza a fila.
    const far = await page.locator("nav.ps-next .ps-next-row").evaluate((node) => node.scrollWidth - node.clientWidth);
    assert.ok(far >= 60, `a fila desliza (${far} px)`);
    const left = Math.min(120, far);
    await page.locator("nav.ps-next .ps-next-row").evaluate((node, to) => { node.scrollLeft = to; }, left);
    await page.waitForFunction((to) => document.querySelector("nav.ps-next .ps-next-row").scrollLeft === to, left);
    await page.waitForTimeout(150);
    const back = async (label) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await shown(true);
      await page.waitForFunction((to) => document.querySelector("nav.ps-next .ps-next-row").scrollLeft === to, left, { timeout: 5000 }).catch(() => {});
      assert.deepEqual(await strip(), { height: 64, left }, label);
    };
    // Janela em que a faixa não cabe: a página tira a faixa. De volta, ela está onde estava.
    await page.setViewportSize({ width: 414, height: 601 });
    await shown(false);
    assert.equal(await page.locator("nav.ps-next").evaluate((node) => node.hidden), true, "sem lugar, a página tira a faixa");
    assert.equal(await fits(page), true, "a tela não rola");
    await back("de volta da janela em que não cabia, a fila está onde estava");
    // Janela com menos de 600 px de altura: a faixa não aparece. De volta, também está.
    await page.setViewportSize({ width: 360, height: 590 });
    await shown(false);
    await back("de volta da janela baixa, também");
    // O aviso de sem conexão entra e sai: a página refaz a conta nas duas
    // vezes. Em 360×600 o aviso deixa a sobra a poucos pixels dos 64 da
    // faixa; com ela ou sem ela, a tela não rola, e no fim a fila está onde
    // estava.
    await page.setViewportSize({ width: 360, height: 600 });
    await shown(true);
    await goOffline(page);
    await page.waitForTimeout(250);
    const offline = await stripFit(page);
    assert.equal(offline.visible, offline.fits, `com o aviso, a faixa aparece se, e só se, cabe (${offline.full} px em ${offline.room})`);
    assert.equal(await fits(page), true, "com o aviso, a tela não rola");
    await goOnline(page);
    await shown(true);
    await page.waitForFunction((to) => document.querySelector("nav.ps-next .ps-next-row").scrollLeft === to, left, { timeout: 5000 }).catch(() => {});
    assert.deepEqual(await strip(), { height: 64, left }, "de volta do aviso, também");
    // E de um duelo ao outro, como antes.
    await tap(page, 0);
    await step(page, duelStep(2));
    await ready(page);
    assert.deepEqual(await strip(), { height: 64, left });
  });

  await scenario("um erro no código da faixa não para o duelo: as fotos, o relógio e a barra de andamento seguem, sem faixa e sem aviso", async () => {
    const server = createServer();
    const page = await open(await newContext(server));
    await page.locator("#ps-action:not([disabled])", { hasText: "Começar" }).waitFor();
    // Daqui em diante o navegador falha ao criar o nó da faixa.
    await page.evaluate(() => {
      const create = document.createElement.bind(document);
      window.__errosDaFaixa = 0;
      document.createElement = (name, ...rest) => {
        if (String(name).toLowerCase() === "nav") {
          window.__errosDaFaixa += 1;
          throw new Error("erro simulado na faixa");
        }
        return create(name, ...rest);
      };
    });
    await begin(page);
    await step(page, duelStep(1));
    await ready(page);
    assert.equal(await page.evaluate(() => window.__errosDaFaixa), 1, "a faixa tentou entrar e falhou");
    assert.equal(await page.locator(".ps-next").count(), 0, "sem faixa");
    assert.equal(await page.locator(".ps-grid--duel button[data-card]:not([disabled])").count(), 2, "as fotos ficam prontas e liberadas");
    assert.ok(await page.locator(".ps-progress").getAttribute("aria-valuenow") !== null, "a barra de andamento foi pintada");
    assert.equal(await page.locator("#ps-notice:not([hidden])").count(), 0, "sem aviso");
    await page.waitForTimeout(400);
    const picks = await finishBatch(page);
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    const [body] = server.bodies();
    assert.deepEqual(body.pickIds, picks, "as escolhas vão como sempre");
    assert.ok(body.duelMs.length === DUELS && body.duelMs[0] >= 350, `o relógio do duelo correu (${body.duelMs[0]} ms)`);
    assert.equal(await page.evaluate(() => window.__errosDaFaixa), 1, "a faixa fica fora até a próxima abertura da pesquisa, sem tentar de novo a cada duelo");
    assert.equal(await page.locator(".ps-next").count(), 0);
    assert.equal(await page.locator("#ps-notice:not([hidden])").count(), 0);
  });

  // Cidade no cadastro e aceite novo (ICM 88, #377) ---------------------------

  await scenario("cadastro novo com a cidade: parada sem estado, digitar sem acento e escolher, texto fora da lista não vale, trocar o estado limpa a cidade, e o corpo leva o código do município e a versão nova do aceite", async () => {
    const server = createServer();
    server.unregistered.add(KEY);
    const context = await newContext(server);
    const listRequests = watchCityList(context);
    const page = await open(context);
    await begin(page);
    await step(page, "Cadastro");
    const submit = page.locator('#ps-register button[type="submit"]');
    // O texto do aceite é o da versão nova, e a nota embaixo dele é a nova.
    assert.equal(await page.locator(".ps-consent span").innerText(), CONSENT_TEXT);
    assert.match(CONSENT_TEXT, /meu estado e minha cidade\. O resultado das pesquisas mostra esses dados somados\. A equipe do PoliMatch pode analisá-los por pessoa, com o meu nome\.$/);
    assert.equal(await page.locator(".ps-form-note").innerText(), FORM_NOTE);
    // A cidade vem depois do estado e antes do aceite.
    assert.deepEqual(await page.locator("#ps-register :is(#ps-cpf, #ps-state, #ps-city, #ps-consent)").evaluateAll((nodes) => nodes.map((node) => node.id)), ["ps-cpf", "ps-state", "ps-city", "ps-consent"]);
    // Sem estado, o campo da cidade fica parado e a lista de municípios não é baixada.
    assert.equal(await cityInput(page).isDisabled(), true);
    assert.equal(await cityInput(page).getAttribute("placeholder"), "Escolha o estado primeiro");
    await fillPerson(page);
    await page.locator("#ps-consent").check();
    await page.waitForTimeout(300);
    assert.deepEqual(listRequests, [], "sem estado escolhido, a lista de municípios não é baixada");
    await submit.click();
    assert.equal(await formNotice(page).innerText(), "Escolha o estado.");

    await page.locator("#ps-state").selectOption("SP");
    await cityReady(page);
    assert.equal(listRequests.length, 1, "a lista chega quando o estado é escolhido");
    assert.equal(await cityInput(page).getAttribute("placeholder"), "Digite o começo do nome");
    assert.equal(await formNotice(page).count(), 0, "mexer no formulário tira o aviso da tentativa anterior");
    assert.equal(await page.locator("#ps-cpf").inputValue(), VALID_CPF, "a chegada da lista não redesenha o resto do formulário");
    assert.equal(await page.locator("#ps-consent").isChecked(), true);

    // Digitar sem acento: as sugestões são as da busca compartilhada, no máximo oito, com a primeira marcada.
    await cityInput(page).click();
    await cityInput(page).pressSequentially("sao jo");
    const found = suggested("SP", "sao jo");
    assert.equal(found.length, 8);
    assert.ok(found.every((name) => /^São Jo/.test(name)), "com acento na lista, sem acento na digitação");
    assert.deepEqual(await cityOptions(page), found);
    assert.equal(await cityInput(page).getAttribute("aria-expanded"), "true");
    assert.equal(await cityInput(page).getAttribute("aria-activedescendant"), "ps-city-list-0");
    assert.deepEqual(await page.locator('#ps-city-list [role=option][aria-selected="true"]').allInnerTexts(), [found[0]]);
    // As setas andam pela lista e dão a volta; Esc fecha sem apagar o texto e sem sair da tela.
    await page.keyboard.press("ArrowDown");
    assert.equal(await cityInput(page).getAttribute("aria-activedescendant"), "ps-city-list-1");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    assert.equal(await cityInput(page).getAttribute("aria-activedescendant"), "ps-city-list-7");
    assert.deepEqual(await page.locator('#ps-city-list [role=option][aria-selected="true"]').allInnerTexts(), [found[7]]);
    await page.keyboard.press("Escape");
    assert.deepEqual(await cityOptions(page), []);
    assert.equal(await cityInput(page).getAttribute("aria-expanded"), "false");
    assert.equal(await cityInput(page).getAttribute("aria-activedescendant"), null);
    assert.equal(await cityInput(page).inputValue(), "sao jo");
    assert.equal(await page.locator("#ps-step").evaluate((node) => node.textContent), "Cadastro");

    // Só o começo do nome não é cidade: sair do campo deixa o aviso nele, e o envio é recusado no aparelho.
    await cityInput(page).fill("sao pau");
    assert.ok((await cityOptions(page)).includes("São Paulo"));
    const buttonTop = async () => Math.round((await submit.evaluate((node) => node.getBoundingClientRect().top + window.scrollY)) * 10) / 10;
    const topBefore = await buttonTop();
    await page.keyboard.press("Tab");
    assert.deepEqual(await cityOptions(page), [], "sair do campo fecha a lista");
    assert.equal(await cityHint(page), "Escolha a cidade na lista.");
    assert.equal(await cityInput(page).inputValue(), "sao pau");
    // O aviso do campo não empurra o botão: o toque em "Concluir" com o campo em foco acha o botão no lugar.
    assert.equal(await buttonTop(), topBefore, "o aviso do campo não muda o botão de lugar");
    await submit.click();
    assert.equal(await formNotice(page).innerText(), "Escolha a sua cidade na lista.");
    assert.equal(await focusedId(page), "ps-city", "o foco vai para o campo citado");
    assert.equal(await cityInput(page).getAttribute("aria-invalid"), "true");
    assert.equal(await cityInput(page).getAttribute("aria-describedby"), "ps-notice");
    assert.deepEqual(server.registrations(), [], "texto que não é da lista não vai ao servidor");
    // Um nome que não existe no estado: o campo diz, e digitar tira o aviso da tela.
    await cityInput(page).fill("xyzw");
    assert.deepEqual(await cityOptions(page), []);
    assert.equal(await cityHint(page), "Nenhuma cidade com esse nome neste estado.");
    assert.equal(await formNotice(page).count(), 0);
    assert.equal(await cityInput(page).getAttribute("aria-invalid"), null);

    // Escolher com o teclado: Enter escolhe a cidade marcada e não envia o formulário.
    await cityInput(page).fill("sao paulo");
    assert.deepEqual(await cityOptions(page), ["São Paulo"]);
    await page.keyboard.press("Enter");
    assert.equal(await cityInput(page).inputValue(), "São Paulo");
    assert.deepEqual(await cityOptions(page), []);
    assert.equal(await cityInput(page).getAttribute("aria-expanded"), "false");
    assert.equal(await cityHint(page), "");
    await page.waitForTimeout(200);
    assert.deepEqual(server.registrations(), [], "Enter na lista escolhe a cidade, não envia o formulário");
    assert.equal(await page.locator("#ps-step").evaluate((node) => node.textContent), "Cadastro");

    // Trocar o estado limpa a cidade, sem baixar a lista de novo: a de antes não segue com o estado novo.
    await page.locator("#ps-state").selectOption("RJ");
    assert.equal(await cityInput(page).inputValue(), "");
    assert.equal(await cityInput(page).isEnabled(), true);
    assert.equal(listRequests.length, 1, "a lista de municípios é baixada uma vez só");
    await submit.click();
    assert.equal(await formNotice(page).innerText(), "Escolha a sua cidade na lista.");
    assert.deepEqual(server.registrations(), []);
    // A cidade de antes não é deste estado.
    await cityInput(page).fill("sao paulo");
    assert.deepEqual(await cityOptions(page), []);
    assert.equal(await cityHint(page), "Nenhuma cidade com esse nome neste estado.");
    // O nome inteiro escrito sem tocar na lista vale como escolha, em qualquer caixa.
    await cityInput(page).fill("RIO DE JANEIRO");
    assert.deepEqual(await cityOptions(page), ["Rio de Janeiro"]);
    await submit.click();
    await step(page, duelStep(1));
    await ready(page);
    assert.deepEqual(server.registrations(), [{
      cpf: VALID_CPF, ageRange: "25-34", gender: "nao-informado", state: "RJ", city: 3304557, consent: true, consentVersion: "2026-12-05",
    }]);
    assert.equal(CONSENT_VERSION, "2026-12-05");
    assert.deepEqual(server.updates(), [], "quem acabou de se cadastrar não passa pela atualização");
    // Nem o CPF nem a cidade ficam no aparelho ou no endereço.
    const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.cookie]));
    assert.doesNotMatch(kept, /52998224725|529\.982\.247|3304557|Rio de Janeiro/);
    assert.ok(server.requests.every((request) => !/3304557/.test(request.pathname)), "a cidade só viaja no corpo do pedido de cadastro");
  });

  await scenario("o campo da cidade em 360×640 e 390×844: a lista abre embaixo do campo, à vista, sem a tela rolar para o lado, e o toque numa sugestão escolhe", async () => {
    for (const [width, height] of [[360, 640], [390, 844]]) {
      const label = `${width}×${height}`;
      const server = createServer();
      const page = await openForm(server, { width, height, touch: true });
      assert.equal(await sideScroll(page), false, `${label}: o formulário rola para o lado`);
      await fillPerson(page);
      await page.locator("#ps-state").selectOption("MG");
      await cityReady(page);
      // Campo com letra de 16 px ou mais: menor que isso, o iPhone aproxima a tela ao focar.
      assert.ok(await cityInput(page).evaluate((node) => parseFloat(getComputedStyle(node).fontSize)) >= 16, `${label}: letra do campo da cidade`);
      await cityInput(page).tap();
      await cityInput(page).pressSequentially("sao jo");
      const found = suggested("MG", "sao jo");
      assert.deepEqual(await cityOptions(page), found);
      assert.equal(found.length, 8);
      const boxes = await page.evaluate(() => {
        const rect = (selector) => {
          const box = document.querySelector(selector).getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, height: box.height };
        };
        const tabbar = document.querySelector("nav.pm-tabbar")?.getBoundingClientRect();
        return {
          label: rect('label[for="ps-city"]'),
          input: rect("#ps-city"),
          list: rect("#ps-city-list"),
          options: [...document.querySelectorAll("#ps-city-list [role=option]")].map((node) => node.getBoundingClientRect().height),
          floor: tabbar && tabbar.height > 0 ? tabbar.top : window.innerHeight,
        };
      });
      assert.ok(boxes.list.top >= boxes.input.bottom - 1 && boxes.list.top <= boxes.input.bottom + 8, `${label}: a lista abre logo embaixo do campo (${boxes.input.bottom} → ${boxes.list.top})`);
      assert.ok(boxes.label.top >= 0 && boxes.input.top >= 0, `${label}: o campo fica à vista com a lista aberta`);
      assert.ok(boxes.list.bottom <= boxes.floor + 1, `${label}: a lista inteira fica à vista, acima do rodapé (${boxes.list.bottom} > ${boxes.floor})`);
      assert.ok(boxes.list.left >= 0 && boxes.list.right <= width, `${label}: a lista cabe na largura`);
      assert.ok(Math.abs(boxes.list.left - boxes.input.left) <= 1 && Math.abs(boxes.list.right - boxes.input.right) <= 1, `${label}: a lista tem a largura do campo`);
      assert.ok(boxes.options.every((tall) => tall >= 44), `${label}: sugestão com menos de 44 px de altura`);
      assert.equal(await sideScroll(page), false, `${label}: a lista aberta faz a tela rolar para o lado`);
      await shot(page, `88-cadastro-lista-${width}x${height}`);
      // O toque numa sugestão escolhe a cidade e fecha a lista.
      await cityOption(page, found[3]).tap();
      assert.equal(await cityInput(page).inputValue(), found[3]);
      assert.deepEqual(await cityOptions(page), []);
      assert.equal(await focusedId(page), "ps-city", "o toque na lista não tira o foco do campo");
      await page.locator("#ps-consent").check();
      assert.equal(await sideScroll(page), false);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, `88-cadastro-preenchido-${width}x${height}`, { full: true });
      // O botão de concluir fica inteiro na tela ao chegar ao fim do formulário.
      const submit = page.locator('#ps-register button[type="submit"]');
      await submit.scrollIntoViewIfNeeded();
      const button = await submit.boundingBox();
      assert.ok(button.y >= 0 && button.y + button.height <= height + 1, `${label}: o botão de concluir cabe na tela`);
      await submit.click();
      await step(page, duelStep(1));
      assert.equal(server.registrations()[0].city, codeOf("MG", found[3]));
      assert.equal(server.registrations()[0].state, "MG");
    }
  });

  await scenario("a lista de municípios que não chega: aviso curto com Tentar de novo, o resto do formulário segue funcionando, e a nova tentativa traz a lista", async () => {
    const server = createServer();
    server.unregistered.add(KEY);
    const context = await newContext(server);
    // Três jeitos de a lista não chegar: a rede cai, o servidor responde erro,
    // ou vem uma página no lugar do arquivo. Depois, a rede volta.
    const attempts = [];
    let failing = "rede";
    await context.route(CITY_LIST_FILE, (route) => {
      attempts.push(failing);
      if (failing === "rede") return route.abort("connectionfailed");
      if (failing === "erro") return route.fulfill({ status: 503, contentType: "text/plain", body: "indisponível" });
      if (failing === "pagina") return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Outra página</title>" });
      return route.continue();
    });
    const page = await open(context);
    await begin(page);
    await step(page, "Cadastro");
    const submit = page.locator('#ps-register button[type="submit"]');
    await page.locator("#ps-state").selectOption("PE");
    await cityStatus(page, "failed");
    assert.equal(await cityInput(page).isDisabled(), true);
    assert.equal(await cityInput(page).getAttribute("placeholder"), "Lista de cidades indisponível");
    assert.match(await cityHint(page), /^Não foi possível carregar a lista de cidades\.\s+Tentar de novo$/);
    assert.equal(await formNotice(page).count(), 0, "a falha fica no campo, sem aviso no topo da tela");
    // O resto do formulário segue funcionando.
    await fillPerson(page);
    assert.equal(await page.locator("#ps-cpf").inputValue(), VALID_CPF);
    assert.equal(await page.getByRole("button", { name: "25 a 34" }).getAttribute("aria-pressed"), "true");
    await page.locator("#ps-consent").check();
    // Trocar o estado pede a lista outra vez, e ela falha de novo (agora com erro do servidor).
    failing = "erro";
    await page.locator("#ps-state").selectOption("BA");
    assert.equal(await page.locator("#ps-state").inputValue(), "BA");
    await eventually(() => attempts.length === 2, "a troca de estado pede a lista outra vez");
    await cityStatus(page, "failed");
    // Sem a lista, o envio é recusado no aparelho e o foco vai para "Tentar de novo".
    await submit.click();
    assert.equal(await formNotice(page).innerText(), "Escolha a sua cidade na lista.");
    assert.equal(await focusedId(page), "city-retry");
    assert.deepEqual(server.registrations(), []);
    assert.equal(await page.locator("#ps-cpf").inputValue(), VALID_CPF, "o que foi preenchido continua na tela");
    assert.equal(attempts.length, 2, "o aviso redesenhado não pede a lista por conta própria");
    // A nova tentativa que falha de novo (uma página no lugar do arquivo) deixa o mesmo aviso.
    failing = "pagina";
    await page.locator('[data-action="city-retry"]').click();
    await eventually(() => attempts.length === 3, "Tentar de novo pede a lista outra vez");
    await cityStatus(page, "failed");
    assert.match(await cityHint(page), /^Não foi possível carregar a lista de cidades\.\s+Tentar de novo$/);
    assert.equal(await focusedId(page), "city-retry", "o foco fica no botão de tentar de novo");
    // A rede volta: a lista chega, o campo libera e recebe o foco.
    failing = "";
    await page.locator('[data-action="city-retry"]').click();
    await cityReady(page);
    assert.deepEqual(attempts, ["rede", "erro", "pagina", ""], "cada tentativa foi um pedido novo à rede");
    assert.equal(await cityHint(page), "");
    await page.waitForFunction(() => document.activeElement?.id === "ps-city");
    await pickCity(page, "salv", "Salvador");
    await submit.click();
    await step(page, duelStep(1));
    assert.equal(server.registrations().length, 1);
    assert.equal(server.registrations()[0].city, codeOf("BA", "Salvador"));
  });

  await scenario("cadastro por atualizar: no lugar do duelo, a tela de atualização, uma vez só; gravada, o duelo do lote já sorteado, sem novo sorteio; cabe em 360×640 e 390×844", async () => {
    for (const [width, height] of [[360, 640], [390, 844]]) {
      const label = `${width}×${height}`;
      const server = createServer();
      // O servidor segue dizendo que falta atualizar: nem assim a tela volta.
      server.stuckOutdated = true;
      const context = await newContext(server, { width, height });
      const listRequests = watchCityList(context);
      server.outdated.set(KEY, "SP");
      const page = await open(context);
      await page.locator("#ps-action:not([disabled])", { hasText: "Começar" }).waitFor();
      assert.deepEqual(server.draws(), [], "abrir a página não sorteia nem pergunta pelo cadastro");
      await begin(page);
      await step(page, "Atualização do cadastro");
      assert.equal(await page.locator("#ps-title").innerText(), "Atualize seu cadastro");
      assert.equal(await hint(page), "O PoliMatch passou a pedir a cidade e atualizou o texto de autorização.");
      assert.equal(await page.locator(".ps-grid--duel, .ps-actions, #ps-cpf, .ps-chip, #ps-register").count(), 0, "sem duelo, e sem pedir de novo o CPF, a idade ou o gênero");
      assert.equal(await page.locator("#ps-state").inputValue(), "SP", "o estado já vem com o que a pessoa informou");
      assert.equal(await page.locator(".ps-consent span").innerText(), CONSENT_TEXT);
      assert.equal(await page.locator("#ps-consent").isChecked(), false);
      assert.equal(await updateButton(page).innerText(), "Continuar");
      assert.equal(await page.getByRole("link", { name: "Voltar" }).getAttribute("href"), "./");
      assert.equal(await page.getByRole("button", { name: /agora não/i }).count(), 0);
      assert.equal(server.draws().length, 1);
      assert.equal(server.roundsOf().length, 1, "o lote foi sorteado e espera a atualização");
      const drawn = duelGroups(server.roundsOf()[0].shownIds);
      // Com o estado já preenchido, a lista de municípios chega sem toque.
      await cityReady(page);
      assert.equal(listRequests.length, 1);
      assert.equal(await sideScroll(page), false, `${label}: a atualização rola para o lado`);
      const inside = await page.locator("#ps-title, #ps-state, #ps-city, .ps-consent, #ps-update .ps-btn").evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).every((box) => box.left >= -0.5 && box.right <= window.innerWidth + 0.5));
      assert.equal(inside, true, `${label}: tudo cabe na largura`);
      await shot(page, `88-atualizacao-${width}x${height}`, { full: true });
      // "Continuar" e "Voltar" ficam inteiros na tela ao chegar ao fim, acima do rodapé.
      await page.getByRole("link", { name: "Voltar" }).scrollIntoViewIfNeeded();
      const reach = await page.evaluate(() => {
        const bottom = (selector) => document.querySelector(selector).getBoundingClientRect().bottom;
        const tabbar = document.querySelector("nav.pm-tabbar")?.getBoundingClientRect();
        return { submit: bottom('#ps-update button[type="submit"]'), back: bottom("#ps-update a.ps-btn"), floor: tabbar && tabbar.height > 0 ? tabbar.top : window.innerHeight };
      });
      assert.ok(reach.submit <= reach.back && reach.back <= reach.floor + 1, `${label}: Continuar e Voltar à vista no fim da tela (${JSON.stringify(reach)})`);

      // Sem cidade e sem aceite, a recusa é no aparelho.
      await updateButton(page).click();
      assert.equal(await formNotice(page).innerText(), "Escolha a sua cidade na lista.");
      assert.equal(await focusedId(page), "ps-city");
      await pickCity(page, "campin", "Campinas");
      await updateButton(page).click();
      assert.equal(await formNotice(page).innerText(), "Marque a autorização para continuar.");
      assert.equal(await focusedId(page), "ps-consent");
      assert.equal(await cityInput(page).inputValue(), "Campinas", "o que foi preenchido continua na tela");
      assert.deepEqual(server.updates(), [], "nada incompleto vai ao servidor");
      await page.locator("#ps-consent").check();
      assert.equal(await formNotice(page).count(), 0);
      await updateButton(page).click();

      // Gravada, o duelo do lote que já estava sorteado, sem novo sorteio.
      await step(page, duelStep(1));
      await ready(page);
      assert.deepEqual(server.updates(), [{ state: "SP", city: codeOf("SP", "Campinas"), consent: true, consentVersion: "2026-12-05" }]);
      assert.equal(server.calls("POST", /^\/api\/registration\/update$/)[0].key, KEY);
      assert.deepEqual(server.registrations(), [], "o CPF não é pedido de novo");
      assert.equal(server.draws().length, 1, "depois de gravar, nenhum sorteio novo");
      assert.equal(server.roundsOf().length, 1);
      assert.deepEqual(await cardIds(page), drawn[0], "o duelo é o do lote que já estava sorteado");
      assert.equal(await fits(page), true, `${label}: o duelo cabe na tela depois da atualização`);
      // Uma vez só: o lote seguinte abre o duelo, mesmo com o servidor ainda dizendo que falta.
      const picks = await finishBatch(page);
      await step(page, duelStep(1, { round: 2 }));
      await ready(page);
      assert.deepEqual(server.bodies()[0].pickIds, picks);
      assert.equal(server.updates().length, 1, "a atualização é pedida uma vez só");
      assert.equal(await page.locator("#ps-update").count(), 0);
      // A cidade não fica no aparelho nem no endereço.
      const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.cookie]));
      assert.doesNotMatch(kept, new RegExp(`${codeOf("SP", "Campinas")}|Campinas`));
    }
  });

  await scenario("retomada com o cadastro por atualizar: recarregar no meio do lote mostra a atualização e, gravada, volta ao mesmo duelo, com as escolhas", async () => {
    const server = createServer();
    const page = await start(server);
    const picks = [await tap(page, 0)];
    await step(page, duelStep(2));
    picks.push(await tap(page, 1));
    await step(page, duelStep(3));
    await ready(page);
    const before = await cardIds(page);
    assert.deepEqual(server.updates(), [], "com o cadastro em dia, nenhuma tela de atualização");
    // O servidor passa a dizer que o cadastro é de antes da cidade.
    server.outdated.set(KEY, "BA");
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, "Atualização do cadastro");
    assert.equal(await page.locator("#ps-state").inputValue(), "BA");
    assert.equal(await page.locator(".ps-grid--duel").count(), 0);
    assert.equal(server.draws().length, 2);
    // A pessoa corrige o estado: a cidade é do estado novo.
    await page.locator("#ps-state").selectOption("CE");
    await pickCity(page, "fortal", "Fortaleza");
    await page.locator("#ps-consent").check();
    await updateButton(page).click();
    await step(page, duelStep(3));
    await ready(page);
    assert.deepEqual(await cardIds(page), before, "o mesmo duelo de antes da recarga");
    assert.deepEqual(server.updates(), [{ state: "CE", city: codeOf("CE", "Fortaleza"), consent: true, consentVersion: "2026-12-05" }]);
    assert.equal(server.draws().length, 2, "a volta ao duelo não pede sorteio");
    assert.equal(server.roundsOf().length, 1);
    // "Voltar" continua desfazendo a escolha de antes da recarga.
    await act(page, "duel-undo").click();
    await step(page, duelStep(2));
    picks[1] = await tap(page, 0);
    const rest = await finishBatch(page, { from: 3 });
    await step(page, duelStep(1, { round: 2 }));
    assert.deepEqual(server.bodies()[0].pickIds, [...picks, ...rest], "as escolhas de antes da atualização vão com o lote");
    assert.equal(server.outdated.has(KEY), false);
  });

  await scenario("ver o resultado e navegar seguem livres com o cadastro por atualizar: a atualização só aparece em Continuar votando, e depois dela vem o lote novo", async () => {
    const server = createServer();
    const page = await start(server);
    await finishBatch(page);
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    server.outdated.set(KEY, "MG");
    // Abrir de novo, com um lote emitido e ainda não tocado, mostra o resultado.
    await page.reload({ waitUntil: "domcontentloaded" });
    await step(page, "Resultado");
    assert.equal(await page.locator("#ps-update").count(), 0, "ver o resultado não pede a atualização");
    assert.deepEqual(server.updates(), []);
    // A capa também abre sem a tela.
    await page.goto(appUrl, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelector("#ps-step")?.textContent === "Pesquisas");
    assert.equal(await page.locator("#ps-update").count(), 0, "navegar não pede a atualização");
    await page.goto(urlOf(SURVEY), { waitUntil: "domcontentloaded" });
    await step(page, "Resultado");
    const drawsBefore = server.draws().length;
    await page.locator('[data-action="continue"]').click();
    await step(page, "Atualização do cadastro");
    assert.equal(server.draws().length, drawsBefore + 1);
    assert.equal(server.roundsOf().length, 2, "o pedido de continuar não emite outro lote além do que já esperava");
    await pickCity(page, "uberl", "Uberlândia");
    await page.locator("#ps-consent").check();
    await updateButton(page).click();
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    assert.deepEqual(await cardIds(page), duelGroups(server.roundsOf()[1].shownIds)[0]);
    assert.equal(server.draws().length, drawsBefore + 1);
    assert.equal(server.updates().length, 1);
  });

  await scenario("servidor de antes (sorteio sem registration): sem tela de atualização; servidor que pede a atualização e não tem a rota: a pessoa segue para o duelo", async () => {
    const old = createServer();
    old.before88 = true;
    old.outdated.set(KEY, "SP");
    const page = await start(old);
    assert.equal(await page.locator("#ps-update").count(), 0);
    await finishBatch(page);
    await step(page, duelStep(1, { round: 2 }));
    await ready(page);
    assert.deepEqual(old.updates(), [], "sem `registration` no sorteio, a página trata o cadastro como em dia");
    assert.equal(old.bodies().length, 1);

    const odd = createServer();
    odd.updateMissing = true;
    const second = await openUpdate(odd, "PR");
    await pickCity(second, "curit", "Curitiba");
    await second.locator("#ps-consent").check();
    await updateButton(second).click();
    await step(second, duelStep(1));
    await ready(second);
    assert.equal(odd.updates().length, 1);
    assert.equal(odd.draws().length, 1, "o lote já sorteado abre sem novo sorteio");
    assert.equal(await formNotice(second).count(), 0);
  });

  await scenario("recusas da atualização: sem rede, erro do servidor, 404 com código, limite, cidade recusada e conta sem cadastro, cada uma com o seu texto, e o que estava preenchido fica", async () => {
    const server = createServer();
    const page = await openUpdate(server, "RS");
    await pickCity(page, "porto a", "Porto Alegre");
    await page.locator("#ps-consent").check();
    const refusals = [
      ["abort", "Não conseguimos falar com o servidor. Confira a conexão e tente de novo.", ""],
      [{ status: 500, code: "INTERNAL_ERROR" }, "Não foi possível atualizar o cadastro agora. Tente de novo.", ""],
      // Um 404 com código é uma recusa, não um servidor de antes: a pessoa
      // fica na tela, com o aviso, e não segue para o duelo.
      [{ status: 404, code: "PHOTO_SURVEYS_DISABLED" }, "Não foi possível atualizar o cadastro agora. Tente de novo.", ""],
      [{ status: 429, code: "RATE_LIMITED" }, "Muitas tentativas agora. Espere um pouco e tente de novo.", ""],
      [{ status: 400, code: "REGISTRATION_INVALID", field: "city" }, "Escolha a sua cidade na lista.", "ps-city"],
      [{ status: 400, code: "REGISTRATION_INVALID", field: "state" }, "Confira o estado e a cidade.", "ps-state"],
      [{ status: 400, code: "CONSENT_REQUIRED", field: "consent" }, "Marque a autorização para continuar.", "ps-consent"],
      [{ status: 400, code: "CONSENT_VERSION_MISMATCH", field: "consentVersion" }, "Atualize a página para continuar.", ""],
    ];
    for (const [failure, text, focus] of refusals) {
      server.failUpdate.push(failure);
      await updateButton(page).click();
      await formNotice(page).waitFor();
      const shown = await formNotice(page).innerText();
      assert.equal(shown, text);
      assert.doesNotMatch(shown, /recusa simulada/, "o aviso é da página, não o texto do servidor");
      if (focus) assert.equal(await focusedId(page), focus, `${text}: o foco vai para o campo citado`);
      // O que a pessoa preencheu continua na tela, e o botão volta.
      assert.equal(await page.locator("#ps-state").inputValue(), "RS");
      assert.equal(await cityInput(page).inputValue(), "Porto Alegre");
      assert.equal(await page.locator("#ps-consent").isChecked(), true);
      assert.equal(await updateButton(page).isEnabled(), true);
      assert.equal(await updateButton(page).innerText(), "Continuar");
      assert.equal(await page.locator("#ps-step").evaluate((node) => node.textContent), "Atualização do cadastro");
      // A lista que abriu com o foco no campo sai do caminho do botão.
      await page.keyboard.press("Escape");
    }
    assert.equal(server.updates().length, refusals.length);
    assert.equal(server.draws().length, 1, "a tela não pede sorteio a cada recusa");
    // Enquanto o pedido vai, o botão espera, e dois envios seguidos viram um pedido só.
    let release;
    server.updateHold = { promise: new Promise((resolve) => { release = resolve; }) };
    await page.evaluate(() => {
      document.querySelector("#ps-update").requestSubmit();
      document.querySelector("#ps-update").requestSubmit();
    });
    await page.locator('#ps-update button[type="submit"][disabled]', { hasText: "Atualizando…" }).waitFor();
    release();
    await step(page, duelStep(1));
    await ready(page);
    assert.equal(server.updates().length, refusals.length + 1);
    assert.equal(server.draws().length, 1);

    // A conta deixou de ter cadastro: abre o formulário de cadastro, vazio, com o motivo.
    const gone = createServer();
    const second = await openUpdate(gone, "SC");
    await pickCity(second, "floria", "Florianópolis");
    await second.locator("#ps-consent").check();
    gone.unregistered.add(KEY);
    await updateButton(second).click();
    await step(second, "Cadastro");
    assert.equal(await formNotice(second).innerText(), "Esta conta ainda não tem cadastro. Faça o cadastro para responder.");
    assert.equal(await second.locator("#ps-cpf").inputValue(), "");
    assert.equal(await second.locator("#ps-state").inputValue(), "", "o formulário de cadastro abre vazio");
    assert.equal(await second.locator("#ps-consent").isChecked(), false);
    assert.equal(await cityInput(second).isDisabled(), true);
    // Feito o cadastro, a pesquisa abre com um sorteio da conta.
    gone.outdated.delete(KEY);
    await fillPerson(second);
    await second.locator("#ps-state").selectOption("SC");
    await pickCity(second, "floria", "Florianópolis");
    await second.locator("#ps-consent").check();
    await second.locator('#ps-register button[type="submit"]').click();
    await step(second, duelStep(1));
    assert.equal(gone.registrations().length, 1);
    assert.equal(gone.updates().length, 1);
  });

  // Pesquisa de looks (ICM 91, #378) ------------------------------------------

  await scenario("pesquisa de looks: a entrada com a observação das fotos feitas com IA, o duelo com duas fotos inteiras, seis duelos por lote e o resultado com o nome da roupa", async () => {
    const LOOKS = photoSurveyById("looks-01");
    const lookById = new Map(CLOTHES_CARDS.filter((card) => card.edition === "looks-v1").map((card) => [card.id, card]));
    assert.deepEqual([...lookById.keys()].sort(), [...LOOKS.cardIds], "o catálogo tem as 12 cartas da pesquisa");
    const lookDuels = LOOKS.drawSize / 2;
    assert.equal(lookDuels, 6);
    // Cada foto na tela: a carta de que ela é, se carregou, e se enche a carta sem sobra nem faixa.
    const photos = (page, selector) => page.locator(selector).evaluateAll((images) => images.map((image) => {
      const box = image.getBoundingClientRect();
      const card = image.closest(".ps-card").getBoundingClientRect();
      return {
        src: image.getAttribute("src"),
        loaded: image.complete && image.naturalWidth > 0,
        natural: image.naturalWidth / image.naturalHeight,
        fills: Math.abs(box.width - card.width) < 0.5 && Math.abs(box.height - card.height) < 0.5,
        shape: card.width / card.height,
        fit: getComputedStyle(image).objectFit,
      };
    }));
    for (const [width, height] of [[360, 640], [390, 844]]) {
      const size = `${width}x${height}`;
      const server = createServer();
      const page = await open(await newContext(server, { width, height }), LOOKS);
      await page.locator("#ps-action:not([disabled])").waitFor();
      assert.equal(await page.locator(".ps-kicker").first().innerText(), "LOOKS · 12 CARTAS", size);
      assert.equal(await page.locator("#ps-title").innerText(), "Qual look você prefere?", size);
      // A entrada diz que as fotos são feitas com IA, e a observação cabe na
      // tela, antes do botão. Sem caminho para créditos: a página de créditos
      // é das fotografias licenciadas.
      assert.equal(await page.locator(".ps-note").innerText(), "Fotos feitas com IA.", size);
      assert.equal(await page.locator(".ps-note a").count(), 0, `${size}: sem link de créditos`);
      const [noteBox, actionBox] = [await page.locator(".ps-note").boundingBox(), await page.locator("#ps-action").boundingBox()];
      assert.ok(noteBox.y >= 0 && noteBox.y + noteBox.height <= actionBox.y && actionBox.y + actionBox.height <= height + 0.5, `${size}: a observação aparece sem rolar, acima do botão (${JSON.stringify([noteBox, actionBox])})`);
      assert.doesNotMatch(await page.locator(".ps-main").innerText(), /demonstração|crédito|licença/i, size);
      await page.waitForFunction(() => [...document.querySelectorAll(".ps-fan img")].every((image) => image.complete && image.naturalWidth > 0));
      for (const photo of await photos(page, ".ps-fan img")) assert.ok(photo.src.startsWith("/chromas/looks/") && photo.loaded, `${size}: a entrada mostra cartas de look (${photo.src})`);
      assert.equal(await fits(page), true, `${size}: a entrada cabe na tela`);
      await shot(page, `26-looks-entrada-${size}`);
      await begin(page);
      await step(page, duelStep(1, { total: lookDuels }));
      await ready(page);
      assert.equal(await page.locator("#ps-title").innerText(), "Qual look você prefere?", size);
      const first = await cardIds(page);
      assert.deepEqual(first, duelGroups(server.roundsOf(KEY, LOOKS)[0].shownIds)[0], `${size}: o primeiro duelo do sorteio`);
      // O nome da roupa não está desenhado na foto: vai no texto do botão.
      assert.deepEqual(await page.locator(".ps-grid--duel button[data-card]").evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label"))), first.map((id) => `Escolher ${lookById.get(id).name}`), size);
      const duel = await photos(page, ".ps-grid--duel button[data-card] img");
      assert.equal(duel.length, 2, `${size}: duas fotos na tela`);
      duel.forEach((photo, index) => {
        assert.equal(photo.src, lookById.get(first[index]).src, `${size}: cada carta mostra a própria foto`);
        assert.ok(photo.loaded, `${size}: a foto carregou`);
        // A foto publicada já tem a proporção da carta (5 por 7): entra inteira, sem corte e sem sobra.
        // (O navegador arredonda o tamanho da imagem escolhida no srcset: daí a folga de 1%.)
        assert.ok(Math.abs(photo.natural - 5 / 7) < 0.01 && Math.abs(photo.shape - 5 / 7) < 0.01 && photo.fills && photo.fit === "cover", `${size}: a foto ocupa a carta inteira (${JSON.stringify(photo)})`);
      });
      // A observação é da entrada, como nas outras pesquisas: o duelo não a repete.
      assert.equal(await page.locator(".ps-note").count(), 0, `${size}: a observação não aparece no duelo`);
      assert.equal(await fits(page), true, `${size}: o duelo cabe na tela`);
      await shot(page, `27-looks-duelo-${size}`);
      // Seis duelos fecham o lote: uma gravação, e o lote seguinte entra.
      const picks = await finishBatch(page, { total: lookDuels });
      assert.equal(picks.length, lookDuels);
      await page.waitForFunction(() => /^Rodada 2 · Duelo 1 de \d+$/.test(document.querySelector("#ps-step")?.textContent || ""), null, { timeout: 15000 });
      await ready(page);
      assert.equal(await page.locator("#ps-step").textContent(), duelStep(1, { total: duelGroups(server.roundsOf(KEY, LOOKS)[1].shownIds).length, round: 2 }), `${size}: o lote seguinte é o que o servidor emitiu`);
      const bodies = server.bodies(LOOKS);
      assert.equal(bodies.length, 1, `${size}: uma gravação por lote`);
      assert.deepEqual(bodies[0].pickIds, picks);
      assert.equal(bodies[0].duelMs.length, lookDuels, `${size}: um tempo por duelo`);
      // O resultado: a primeira colocada no título e as outras na lista, todas pelo nome da roupa.
      await act(page, "switch").click();
      await page.locator('dialog.ps-switch[open] [data-switch="result"]').click();
      await step(page, "Resultado");
      const ranking = personalRanking(LOOKS, [{ shownIds: server.roundsOf(KEY, LOOKS)[0].shownIds, pickIds: picks, championId: "", superIds: [] }]);
      assert.equal(ranking.length, lookDuels, "as seis fotos escolhidas, com um ponto cada");
      await page.locator("#ps-title", { hasText: lookById.get(ranking[0].cardId).name }).waitFor();
      assert.equal(await page.locator("#ps-title").innerText(), lookById.get(ranking[0].cardId).name, size);
      // A tela mostra as cinco primeiras: a do título e as quatro seguintes.
      assert.deepEqual(await page.locator(".ps-rank b").allInnerTexts(), ranking.slice(1, 5).map((entry) => lookById.get(entry.cardId).name), `${size}: a lista leva o nome de cada roupa`);
      const [hero] = await photos(page, ".ps-hero img");
      assert.equal(hero.src, lookById.get(ranking[0].cardId).src, `${size}: a foto do resultado é a da primeira colocada`);
      await page.waitForFunction(() => [...document.querySelectorAll(".ps-hero img, .ps-rank img")].every((image) => image.complete && image.naturalWidth > 0));
      assert.doesNotMatch(await page.locator(".ps-main").innerText(), /demonstração|crédito|licença/i, size);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${size}: o resultado não rola para o lado`);
      await shot(page, `28-looks-resultado-${size}`);
      for (const context of contexts.splice(0)) await context.close();
    }
  });
} finally {
  await browser.close();
}

if (failures) {
  console.error(`${failures} cenário(s) falharam em ${browserName}`);
  process.exit(1);
}
console.log(`Duelo de duas fotos: todos os cenários passaram em ${browserName}.`);

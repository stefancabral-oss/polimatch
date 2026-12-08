// Telas sociais (ICM 81, #360, e ICM 79, #359, decisão 0010, desenhos 8 a 10),
// com a API simulada no navegador: perfil como o do Instagram (cabeçalho,
// grade de 3 colunas, abas, fixadas), seguir e o perfil privado fechado,
// o rodapé de 5 botões, o feed com as pesquisas de quem a pessoa segue,
// "Você está em dia" e as pesquisas do site, Buscar, Criar (fotos da galeria
// reduzidas no aparelho e enviadas uma a uma), a pesquisa criada jogada pelo
// mesmo fluxo de voto com as fotos pelo Blob, os insights de quem criou (com o
// aviso de menos de 5 pessoas), Atividade com os pedidos, denunciar e apagar.
// Tudo cabe em 360×640 sem rolar para o lado. No duelo de uma pesquisa criada,
// a faixa "A seguir" (ICM 87, #375) com o feed da pessoa e o toque que ela
// manda. Com o cadastro por atualizar (ICM 88, #377), a pesquisa criada
// também mostra a tela de atualização no lugar do duelo, e depois o duelo do
// lote já sorteado. O reconhecimento de quem cria (ICM 90, #382, decisão
// 0019): o perfil com "respostas", o marco na Atividade, a página de quem
// criou com as linhas novas e os superlikes, e o convite para compartilhar
// (logo depois de publicar e enquanto ninguém respondeu), em 360×640 e
// 390×844; e o aplicativo com o servidor de antes. A simulação segue as regras de back/src/social-store.js e usa as
// regras compartilhadas de shared/.
// `POLIMATCH_E2E_SHOTS=<pasta>` grava as capturas da faixa "A seguir" e as do
// reconhecimento (`90-…`).
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { chromium, webkit } from "playwright";
import {
  PHOTO_SURVEYS,
  drawCards,
  drawGroups,
  drawDuels,
  personalRanking,
  photoSurveyStatus,
  publicPhotoSurvey,
  surveyProgress,
  validateBracket,
} from "../../shared/photo-survey.js";
// O servidor só patrocina e só sugere pesquisa do site aberta; uma com data
// de fim passada sai do feed e da faixa "A seguir" (ICM 82).
const OPEN_SURVEYS = PHOTO_SURVEYS.filter((survey) => photoSurveyStatus(survey, new Date()) === "open");
import { citiesOfState, isCityOfState } from "../../shared/municipios.js";
import { CONSENT_VERSION, validateRegistrationUpdate } from "../../shared/registration.js";
import {
  PIN_LIMIT,
  REPORT_REASONS,
  SOCIAL_PHOTO_MAX_BYTES,
  SOCIAL_PHOTO_TYPES,
  buildFeed,
  createdPhotoSurvey,
  createdSurveyDrawSize,
  creatorInsights,
  insightsSummary,
  normalizeSearch,
  reachedMilestones,
  validateCreatedSurvey,
  validateSuggestionTap,
} from "../../shared/social.js";

const browserName = process.env.POLIMATCH_E2E_BROWSER || "chromium";
const appUrl = process.env.POLIMATCH_E2E_URL || "http://127.0.0.1:4173/";
const browserType = { chromium, webkit }[browserName];
if (!browserType) throw new Error(`Navegador não suportado: ${browserName}`);
const shotsDir = process.env.POLIMATCH_E2E_SHOTS || "";
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const IDENTITY_KEY = "polimatch:v3:recovery-key";
const sessionKey = (letter) => `pms_${letter.repeat(43)}`;
const BIA = "bia_cria";
const ANA = "ana_fotos";
const CAIO = "caio_priv";
const DUDA = "duda_segue";
const at = (path) => new URL(path, appUrl).href;

// --- Fotos de teste ----------------------------------------------------------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
/** Um PNG de uma cor só, com uma faixa de outra cor (para cada foto ser diferente). */
function png(width, height, [r, g, b]) {
  const row = Buffer.alloc(1 + width * 3);
  const raw = Buffer.alloc(row.length * height);
  for (let y = 0; y < height; y += 1) {
    const offset = y * row.length;
    raw[offset] = 0;
    for (let x = 0; x < width; x += 1) {
      const stripe = y < height / 5;
      raw[offset + 1 + x * 3] = stripe ? 255 - r : r;
      raw[offset + 2 + x * 3] = stripe ? 255 - g : g;
      raw[offset + 3 + x * 3] = stripe ? 255 - b : b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
/** Largura e altura de um JPEG, pelo marcador SOF. */
function jpegSize(buffer) {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}
const COLORS = [[200, 60, 60], [60, 160, 90], [60, 90, 200], [220, 170, 40], [150, 60, 180], [40, 170, 190], [230, 120, 40], [90, 90, 90]];
const SMALL_PHOTO = png(60, 80, COLORS[0]);

// --- API simulada ------------------------------------------------------------

/**
 * O servidor social em memória. `accounts` são as contas (sessão → nome do
 * perfil). Cada perfil: ligado, privado, foto. Segue as regras do store: o
 * perfil privado só mostra o cabeçalho a quem não segue, seguir privado vira
 * pedido, quem criou responde a própria pesquisa sem entrar nos insights
 * dela (ICM 84, #369) e o ranking dos insights só sai com 5 pessoas.
 */
function createServer() {
  const server = {
    sessions: new Map(),
    profiles: new Map(),
    follows: new Map(),
    pins: new Map(),
    marks: new Map(),
    photos: new Map(),
    surveys: new Map(),
    rounds: new Map(),
    activity: new Map(),
    reports: [],
    requests: [],
    // Pessoas que responderam a cada pesquisa criada, fora as da tela.
    extraPeople: new Map(),
    // Segura os envios de foto até `release()`.
    holdUpload: null,
    // Os toques em sugestão da faixa "A seguir" gravados (ICM 87): { by, fromSurveyId, … }.
    taps: [],
    // Sessões com o cadastro por atualizar (ICM 88, #377): a chave e o estado
    // do cadastro. O sorteio delas pede a atualização.
    outdated: new Map(),
    // O servidor de antes do reconhecimento (ICM 90, #382): sem `responses` no
    // perfil, sem os campos novos dos insights e sem marco na atividade.
    legacy: false,
    // A leitura dos insights falha, como um erro interno da API.
    insightsDown: false,
    calls(method, pattern) {
      return server.requests.filter((request) => request.method === method && pattern.test(request.pathname));
    },
  };
  // `named: false` é a conta que nunca escolheu nome de perfil: o servidor manda `handle: null`.
  server.account = (letter, handle, { enabled = true, isPrivate = false, named = true } = {}) => {
    const key = sessionKey(letter);
    server.sessions.set(key, handle);
    server.profiles.set(handle, { handle, key, enabled, private: isPrivate, avatarUrl: null, named });
    return key;
  };
  const relation = (viewer, target) => {
    if (viewer === target) return "self";
    const state = server.follows.get(`${viewer}>${target}`);
    return state === "accepted" ? "following" : state === "requested" ? "requested" : "none";
  };
  server.follow = (follower, followee, state = "accepted") => server.follows.set(`${follower}>${followee}`, state);
  const counts = (handle) => ({
    followers: [...server.follows].filter(([pair, state]) => state === "accepted" && pair.endsWith(`>${handle}`) && server.profiles.get(pair.split(">")[0])?.enabled).length,
    following: [...server.follows].filter(([pair, state]) => state === "accepted" && pair.startsWith(`${handle}>`) && server.profiles.get(pair.split(">")[1])?.enabled).length,
  });
  const summary = (survey) => ({
    id: survey.id,
    title: survey.title,
    owner: { handle: server.profiles.get(survey.owner)?.named === false ? null : survey.owner, avatarUrl: null },
    photoCount: survey.photoIds.length,
    coverPhotoId: survey.photoIds[0],
    createdAt: survey.createdAt,
  });
  const surveyView = (survey, mine) => ({
    ...summary(survey),
    photoIds: [...survey.photoIds],
    drawSize: createdSurveyDrawSize(survey.photoIds.length),
    groupSize: 2,
    status: survey.status,
    mine,
  });
  const canSee = (viewer, target) => {
    const profile = server.profiles.get(target);
    const rel = relation(viewer, target);
    return rel === "self" || (profile.enabled && (!profile.private || rel === "following"));
  };
  /**
   * As pessoas que responderam uma pesquisa criada, na ordem da primeira
   * resposta, fora quem criou (como `surveyPeople` no store): as de
   * `extraPeople` e as que jogaram pela tela.
   */
  const peopleOf = (survey) => {
    const ownerSlot = `${survey.id}:${server.profiles.get(survey.owner)?.key}`;
    const played = [...server.rounds].filter(([slot]) => slot.startsWith(`${survey.id}:`) && slot !== ownerSlot).map(([, rounds]) => rounds.filter((entry) => entry.response))
      .filter((rounds) => rounds.length)
      .map((rounds) => ({ first: Date.parse(rounds[0].response.respondedAt), rounds: rounds.map((entry) => ({ respondedAt: Date.parse(entry.response.respondedAt), pickIds: entry.response.pickIds, championId: entry.response.championId, superIds: entry.response.superIds })) }));
    return [...(server.extraPeople.get(survey.id) || []), ...played].sort((left, right) => left.first - right.first);
  };
  const profileView = (viewer, handle) => {
    const profile = server.profiles.get(handle);
    const rel = relation(viewer, handle);
    const visible = canSee(viewer, handle);
    const self = rel === "self";
    const marks = server.marks.get(handle) || [];
    const answered = marks.map((mark) => {
      const survey = PHOTO_SURVEYS.find((item) => item.id === mark.surveyId);
      return { surveyId: survey.id, subject: survey.subject, question: survey.question, cardId: mark.cardId, pinned: (server.pins.get(handle) || []).includes(survey.id) };
    });
    const created = [...server.surveys.values()]
      .filter((survey) => survey.owner === handle && (self ? ["active", "removed"] : ["active"]).includes(survey.status))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((survey) => ({ ...summary(survey), status: survey.status, pinned: (server.pins.get(handle) || []).includes(survey.id) }));
    const pinned = (server.pins.get(handle) || []).filter((id) => answered.some((entry) => entry.surveyId === id) || created.some((entry) => entry.id === id));
    return {
      handle: profile.handle,
      avatarUrl: profile.avatarUrl,
      enabled: profile.enabled,
      private: profile.private,
      relation: rel,
      followsYou: !self && relation(handle, viewer) === "following",
      counts: {
        surveys: visible ? answered.length + created.length : null,
        // "respostas" (ICM 90): as pessoas que responderam as criadas no ar; fechado, nulo.
        ...(server.legacy ? {} : { responses: visible ? created.filter((entry) => entry.status === "active").reduce((sum, entry) => sum + peopleOf(server.surveys.get(entry.id)).length, 0) : null }),
        ...counts(handle),
      },
      visible,
      pinned: visible ? pinned : [],
      answered: visible ? answered : [],
      created: visible ? created : [],
    };
  };
  const definitionOf = (survey) => createdPhotoSurvey({ id: survey.id, title: survey.title, photoIds: survey.photoIds });
  const roundsOf = (id, key) => server.rounds.get(`${id}:${key}`) || [];
  const answeredRounds = (rounds) => rounds.filter((entry) => entry.response).map((entry) => ({ shownIds: entry.shownIds, pickIds: entry.response.pickIds }));
  const roundView = (definition, rounds, entry) => {
    const progress = surveyProgress(definition, answeredRounds(rounds), "open");
    const last = rounds.findLast((item) => item.response);
    return {
      survey: publicPhotoSurvey(definition, new Date()),
      draw: { groups: drawGroups(entry.shownIds, definition.groupSize) },
      response: entry.response,
      round: entry.round,
      progress: { ...progress, canContinue: progress.canContinue && rounds.every((item) => item.response) },
      lastAnswered: last ? { round: last.round, response: last.response } : null,
    };
  };
  /** Cria uma pesquisa de quem `owner` é, com `count` fotos geradas. */
  server.seedSurvey = (owner, title, count = 8, { minutesAgo = 30 } = {}) => {
    const photoIds = Array.from({ length: count }, (_, index) => {
      const id = randomUUID();
      server.photos.set(id, { owner, type: "image/png", bytes: png(53, 74, COLORS[index % COLORS.length]) });
      return id;
    });
    const survey = { id: randomUUID(), owner, title, photoIds, status: "active", createdAt: new Date(Date.now() - minutesAgo * 60000).toISOString() };
    server.surveys.set(survey.id, survey);
    return survey;
  };

  server.handler = async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const { pathname } = url;
    const method = request.method();
    const key = (request.headers().authorization || "").replace(/^Bearer /, "");
    let body = null;
    const raw = request.postDataBuffer();
    const type = request.headers()["content-type"] || "";
    if (raw && type.startsWith("application/json")) body = JSON.parse(raw.toString("utf8"));
    server.requests.push({ method, pathname, search: url.search, key, body, bytes: raw?.length || 0, type });
    const send = (status, json) => route.fulfill({ status, json });
    const me = server.sessions.get(key);

    // As pesquisas do site, só a leitura (o feed as mostra).
    const site = pathname.match(/^\/api\/photo-surveys\/([^/]+)$/);
    if (site && method === "GET") {
      const survey = PHOTO_SURVEYS.find((item) => item.id === site[1]);
      return survey ? send(200, publicPhotoSurvey(survey, new Date())) : send(404, { error: "pesquisa não encontrada", code: "PHOTO_SURVEY_NOT_FOUND" });
    }
    if (!me) return send(401, { error: "sessão de jogador obrigatória", code: "PLAYER_SESSION_REQUIRED" });
    const mine = server.profiles.get(me);
    if (pathname === "/api/me/profile" && method === "GET") {
      return send(200, { enabled: mine.enabled, handle: mine.handle, consentVersion: null, consentedAt: null, surveys: (server.marks.get(me) || []).map((mark) => mark.surveyId), firstPlaces: [], canEnable: true });
    }
    if (pathname === "/api/social/me" && method === "GET") return send(200, profileView(me, me));
    const profileMatch = pathname.match(/^\/api\/social\/profiles\/([^/]+)$/);
    if (profileMatch && method === "GET") {
      const handle = decodeURIComponent(profileMatch[1]);
      if (!server.profiles.get(handle)?.enabled) return send(404, { error: "perfil não encontrado", code: "PROFILE_NOT_FOUND" });
      return send(200, profileView(me, handle));
    }
    if (pathname === "/api/social/search" && method === "GET") {
      const text = normalizeSearch(url.searchParams.get("q") || "");
      const profiles = [...server.profiles.values()].filter((profile) => profile.enabled && text && profile.handle.startsWith(text) && profile.handle !== me);
      return send(200, { profiles: profiles.map((profile) => ({ handle: profile.handle, avatarUrl: null, private: profile.private })) });
    }
    if (pathname === "/api/social/suggestions" && method === "GET") {
      const profiles = [...server.profiles.values()].filter((profile) => profile.enabled && !profile.private && profile.handle !== me && relation(me, profile.handle) === "none");
      return send(200, { profiles: profiles.map((profile) => ({ handle: profile.handle, avatarUrl: null, mutual: 0, followers: counts(profile.handle).followers, surveys: profileView(profile.handle, profile.handle).counts.surveys })) });
    }
    const followMatch = pathname.match(/^\/api\/social\/follows\/([^/]+)$/);
    if (followMatch) {
      const handle = decodeURIComponent(followMatch[1]);
      const target = server.profiles.get(handle);
      if (!target?.enabled) return send(404, { error: "perfil não encontrado", code: "PROFILE_NOT_FOUND" });
      if (method === "POST") {
        if (!mine.enabled) return send(403, { error: "ligue o seu perfil", code: "SOCIAL_PROFILE_REQUIRED" });
        const existing = server.follows.get(`${me}>${handle}`);
        if (!existing) server.follow(me, handle, target.private ? "requested" : "accepted");
        const state = server.follows.get(`${me}>${handle}`);
        return send(200, { handle, status: state === "accepted" ? "following" : "requested" });
      }
      if (method === "DELETE") {
        server.follows.delete(`${me}>${handle}`);
        return send(200, { handle, status: "none" });
      }
    }
    if (pathname === "/api/social/requests" && method === "GET") {
      const waiting = [...server.follows].filter(([pair, state]) => state === "requested" && pair.endsWith(`>${me}`)).map(([pair]) => pair.split(">")[0]);
      return send(200, { requests: waiting.map((handle) => ({ handle, avatarUrl: null, requestedAt: new Date(Date.now() - 3600000).toISOString() })) });
    }
    const answer = pathname.match(/^\/api\/social\/requests\/([^/]+)\/(accept|decline)$/);
    if (answer && method === "POST") {
      const handle = decodeURIComponent(answer[1]);
      if (server.follows.get(`${handle}>${me}`) !== "requested") return send(404, { error: "pedido não encontrado", code: "SOCIAL_REQUEST_NOT_FOUND" });
      if (answer[2] === "accept") server.follow(handle, me, "accepted");
      else server.follows.delete(`${handle}>${me}`);
      return send(200, { handle, status: answer[2] === "accept" ? "accepted" : "declined" });
    }
    if (pathname === "/api/social/privacy" && method === "PUT") {
      mine.private = body?.private === true;
      return send(200, { private: mine.private, accepted: 0 });
    }
    const pin = pathname.match(/^\/api\/social\/pins\/([^/]+)$/);
    if (pin) {
      const id = decodeURIComponent(pin[1]);
      const list = server.pins.get(me) || [];
      if (method === "PUT") {
        if (!mine.enabled) return send(403, { error: "ligue o seu perfil", code: "SOCIAL_PROFILE_REQUIRED" });
        if (!list.includes(id)) {
          if (list.length >= PIN_LIMIT) return send(409, { error: "até 3 fixadas", code: "SOCIAL_PIN_LIMIT" });
          list.push(id);
        }
        server.pins.set(me, list);
      } else if (method === "DELETE") {
        server.pins.set(me, list.filter((item) => item !== id));
      }
      return send(200, { pinned: server.pins.get(me) || [] });
    }
    if (pathname === "/api/social/photos" && method === "POST") {
      if (server.holdUpload) await server.holdUpload.promise;
      if (!SOCIAL_PHOTO_TYPES.includes(type)) return send(415, { error: "tipo de foto", code: "SOCIAL_PHOTO_TYPE_INVALID" });
      if (!raw?.length) return send(400, { error: "foto vazia", code: "SOCIAL_PHOTO_EMPTY" });
      if (raw.length > SOCIAL_PHOTO_MAX_BYTES) return send(413, { error: "foto grande", code: "SOCIAL_PHOTO_TOO_LARGE" });
      const photoId = randomUUID();
      server.photos.set(photoId, { owner: me, type, bytes: Buffer.from(raw) });
      return send(201, { photoId, type, bytes: raw.length });
    }
    const photo = pathname.match(/^\/api\/social\/photos\/([^/]+)$/);
    if (photo && method === "GET") {
      const stored = server.photos.get(photo[1]);
      if (!stored) return send(404, { error: "foto não encontrada", code: "SOCIAL_PHOTO_NOT_FOUND" });
      return route.fulfill({ status: 200, contentType: stored.type, body: stored.bytes, headers: { "Cache-Control": "no-store" } });
    }
    if (pathname === "/api/social/surveys" && method === "POST") {
      const checked = validateCreatedSurvey(body || {});
      if (!checked.ok) return send(400, { error: "pesquisa inválida", code: "SOCIAL_SURVEY_INVALID", current: { reason: checked.reason } });
      if (!checked.value.photoIds.every((id) => server.photos.get(id)?.owner === me)) return send(400, { error: "pesquisa inválida", code: "SOCIAL_SURVEY_INVALID", current: { reason: "photos" } });
      const survey = { id: randomUUID(), owner: me, title: checked.value.title, photoIds: checked.value.photoIds, status: "active", createdAt: new Date().toISOString() };
      server.surveys.set(survey.id, survey);
      return send(201, surveyView(survey, true));
    }
    const created = pathname.match(/^\/api\/social\/surveys\/([^/]+)(?:\/(report|insights|draw|response|result))?$/);
    if (created) {
      const survey = server.surveys.get(created[1]);
      const own = survey?.owner === me;
      if (!survey || survey.status === "deleted" || (survey.status === "removed" && !own)) return send(404, { error: "pesquisa não encontrada", code: "SOCIAL_SURVEY_NOT_FOUND" });
      if (!own && !canSee(me, survey.owner)) return send(403, { error: "perfil privado", code: "SOCIAL_PROFILE_PRIVATE" });
      const action = created[2] || "";
      if (!action && method === "GET") return send(200, surveyView(survey, own));
      if (!action && method === "DELETE") {
        if (!own) return send(404, { error: "pesquisa não encontrada", code: "SOCIAL_SURVEY_NOT_FOUND" });
        survey.status = "deleted";
        return send(200, { id: survey.id, status: "deleted" });
      }
      if (action === "report" && method === "POST") {
        if (!REPORT_REASONS.includes(body?.reason)) return send(400, { error: "motivo inválido", code: "SOCIAL_REPORT_INVALID" });
        server.reports.push({ id: survey.id, by: me, reason: body.reason });
        return send(200, { id: survey.id, reported: true });
      }
      const definition = definitionOf(survey);
      if (action === "insights" && method === "GET") {
        if (!own) return send(404, { error: "pesquisa não encontrada", code: "SOCIAL_SURVEY_NOT_FOUND" });
        if (server.insightsDown) return send(500, { error: "erro interno", code: "INTERNAL_ERROR" });
        // Só quem criou lê os insights, e as rodadas dela ficam de fora.
        const all = peopleOf(survey);
        if (server.legacy) return send(200, { surveyId: survey.id, status: survey.status, ...insightsSummary(definition, all) });
        // Com o reconhecimento (ICM 90): as últimas 24 horas, as pessoas diferentes
        // que tocaram numa sugestão que levava a esta pesquisa (fora quem criou) e o próximo marco.
        const fromSuggestions = new Set(server.taps.filter((tap) => tap.toSurveyId === survey.id && tap.by !== me).map((tap) => tap.by)).size;
        return send(200, { surveyId: survey.id, status: survey.status, ...creatorInsights(definition, all, { now: Date.now(), fromSuggestions }) });
      }
      const slot = `${survey.id}:${key}`;
      const rounds = roundsOf(survey.id, key);
      if (action === "result" && method === "GET") {
        return send(200, { surveyId: survey.id, answeredRounds: rounds.filter((entry) => entry.response).length, ranking: personalRanking(definition, rounds.filter((entry) => entry.response).map((entry) => ({ shownIds: entry.shownIds, pickIds: entry.response.pickIds, championId: entry.response.championId, superIds: entry.response.superIds }))) });
      }
      if (action === "draw" && method === "POST") {
        const last = rounds.at(-1);
        if (!last) server.rounds.set(slot, [{ round: 1, shownIds: drawCards(definition, (limit) => randomInt(limit)), response: null }]);
        else if (body?.next === true && last.response) {
          // Como no servidor (ICM 85): só o que as respostas ainda não ordenam; sem duelo por fazer, não há lote.
          const shownIds = drawDuels(definition, answeredRounds(rounds), (limit) => randomInt(limit));
          if (shownIds.length) rounds.push({ round: last.round + 1, shownIds, response: null });
        }
        const current = roundsOf(survey.id, key);
        // O estado do cadastro vai na resposta do sorteio, como nas pesquisas do site (ICM 88).
        const registration = server.outdated.has(key) ? { current: false, state: server.outdated.get(key) } : { current: true };
        return send(200, { ...roundView(definition, current, current.at(-1)), registration });
      }
      if (action === "response" && method === "POST") {
        const target = body?.round === undefined ? rounds.find((entry) => !entry.response) || rounds[0] : rounds.find((entry) => entry.round === body.round);
        if (!target) return send(400, { error: "resposta não corresponde ao sorteio", code: "PHOTO_SURVEY_RESPONSE_INVALID", current: { reason: "round" } });
        if (target.response) return send(409, { error: "já respondida", code: "PHOTO_SURVEY_ALREADY_ANSWERED", current: target.response });
        const bracket = validateBracket(definition, target.shownIds, { pickIds: body?.pickIds, championId: body?.championId, superIds: body?.superIds });
        if (!bracket.ok) return send(400, { error: "resposta não corresponde ao sorteio", code: "PHOTO_SURVEY_RESPONSE_INVALID", current: { reason: "bracket" } });
        target.response = { answerId: body.answerId, pickIds: bracket.pickIds, championId: bracket.championId, superIds: bracket.superIds, respondedAt: new Date().toISOString() };
        const current = roundsOf(survey.id, key);
        return send(200, { status: "created", ...roundView(definition, current, target) });
      }
    }
    // Atualização do cadastro (ICM 88, #377), com as regras e a lista de municípios compartilhadas.
    if (pathname === "/api/registration/update" && method === "POST") {
      const checked = validateRegistrationUpdate(body, { isCityOfState });
      if (!checked.ok) return send(400, { error: "atualização recusada", code: checked.code, current: { field: checked.field } });
      server.outdated.delete(key);
      return send(200, { updated: true });
    }
    if (pathname === "/api/feed" && method === "GET") {
      const answeredByMe = (survey) => roundsOf(survey.id, key).some((entry) => entry.response);
      const active = [...server.surveys.values()].filter((survey) => survey.status === "active" && survey.owner !== me && server.profiles.get(survey.owner).enabled && !answeredByMe(survey));
      const following = active.filter((survey) => relation(me, survey.owner) === "following").map((survey) => ({ ...summary(survey), responses24h: 0 }));
      const suggested = active.filter((survey) => relation(me, survey.owner) !== "following" && !server.profiles.get(survey.owner).private).map(summary);
      const sponsored = OPEN_SURVEYS.map((survey) => ({ surveyId: survey.id, subject: survey.subject, question: survey.question, note: survey.note ?? "" }));
      const items = buildFeed({ following, suggested, sponsored, now: new Date() })
        .map((item) => (item.kind === "following" ? { kind: item.kind, survey: (({ responses24h: _ignored, ...rest }) => rest)(item.survey) } : item));
      return send(200, { items, nextCursor: null });
    }
    if (pathname === "/api/social/suggestion-taps" && method === "POST") {
      // Como no servidor: o corpo conferido pela regra compartilhada, e as duas
      // pontas existem (pesquisa do site ou criada, em qualquer estado). Só grava.
      const invalid = (reason) => send(400, { error: "toque em sugestão inválido", code: "SOCIAL_SUGGESTION_INVALID", reason });
      const checked = validateSuggestionTap(body);
      if (!checked.ok) return invalid(checked.reason);
      const exists = (id) => PHOTO_SURVEYS.some((survey) => survey.id === id) || server.surveys.has(id);
      if (!exists(checked.value.fromSurveyId)) return invalid("from");
      if (!exists(checked.value.toSurveyId)) return invalid("to");
      server.taps.push({ by: me, ...checked.value });
      return send(200, { ok: true });
    }
    if (pathname === "/api/social/activity" && method === "GET") {
      const stored = server.activity.get(me) || [];
      // O marco (ICM 90) é montado na leitura, como no store: dos avisos de
      // resposta de cada pesquisa criada pela pessoa que está no ar, com a hora
      // do aviso que completou o número. Ele fica logo acima desse aviso.
      const marks = server.legacy ? [] : [...server.surveys.values()].filter((survey) => survey.owner === me && survey.status === "active").flatMap((survey) => {
        const times = stored.filter((item) => item.kind === "answer" && item.survey?.id === survey.id).map((item) => item.at).sort();
        return reachedMilestones(times).map((reached) => ({ kind: "milestone", actor: null, survey: { id: survey.id, title: survey.title }, at: reached.at, count: reached.count }));
      });
      const items = [...marks, ...stored].map((item, index) => ({ item, index }))
        .sort((left, right) => right.item.at.localeCompare(left.item.at) || left.index - right.index)
        .map((entry) => entry.item);
      const before = url.searchParams.get("before");
      const page = before ? items.filter((item) => item.at < before) : items;
      // A página tem 3 itens e não separa itens da mesma hora (o marco e o aviso dele).
      let size = Math.min(page.length, 3);
      while (size < page.length && page[size].at === page[size - 1].at) size += 1;
      return send(200, { items: page.slice(0, size), nextBefore: page.length > size ? page[size - 1].at : null });
    }
    return send(404, { error: `rota não simulada ${method} ${pathname}` });
  };
  return server;
}

// --- Navegador ---------------------------------------------------------------

const browser = await browserType.launch();
const contexts = [];
const pageErrors = [];
// Pedidos que saíram para o site de verdade: tem de ficar vazio.
const productionRequests = [];

async function newContext(server, { key, width = 390, height = 844 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
  contexts.push(context);
  await context.addInitScript(([name, value]) => {
    if (!sessionStorage.getItem("e2e-semeado")) {
      localStorage.setItem(name, value);
      localStorage.setItem("polimatch:votacao-misturada", "0");
      sessionStorage.setItem("e2e-semeado", "1");
    }
  }, [IDENTITY_KEY, key]);
  await context.route("https://accounts.google.com/gsi/client", (route) => route.fulfill({ contentType: "application/javascript", body: "" }));
  await context.route("**/api/**", server.handler);
  context.on("request", (request) => {
    if (/(^|\.)polimatch\.com\.br$/.test(new URL(request.url()).hostname)) productionRequests.push(request.url());
  });
  return context;
}

async function open(context, path = "./") {
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(`${currentScenario} (${page.url()}): ${error.message}`));
  await page.goto(at(path), { waitUntil: "domcontentloaded" });
  return page;
}

/**
 * Vai para outra página depois de as fotos da tela chegarem: no WebKit, um
 * pedido de foto cancelado pela troca de página vira erro da página.
 */
async function go(page, path) {
  await page.waitForFunction(() => [...document.querySelectorAll("img[data-photo]")].every((image) => image.getAttribute("src") || image.dataset.failed), null, { timeout: 15000 });
  await page.goto(at(path), { waitUntil: "domcontentloaded" });
}

const step = (page) => page.locator("#ps-step").evaluate((element) => element.textContent);
const waitStep = (page, text) => page.waitForFunction((expected) => document.querySelector("#ps-step")?.textContent === expected, text, { timeout: 15000 });
const waitStepEnd = (page, text) => page.waitForFunction((expected) => {
  const value = document.querySelector("#ps-step")?.textContent || "";
  return value === expected || value.endsWith(` · ${expected}`);
}, text, { timeout: 15000 });
const tapCard = (page, position = 0) => page.locator('.ps-grid[data-ready="true"] button[data-card]:not([disabled])').nth(position).click();
const tabs = (page) => page.locator("nav.pm-tabbar a").evaluateAll((links) => links.map((link) => ({ text: link.textContent.trim(), current: link.getAttribute("aria-current") })));
const currentTab = async (page) => (await tabs(page)).find((tab) => tab.current === "page")?.text || "";
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const profileReady = (page) => page.locator(".sp-profile-head").waitFor();
/** Grava uma captura da tela, quando pedida (só no Chromium). */
const shot = async (page, name) => {
  if (!shotsDir || browserName !== "chromium") return;
  // As fotos aparecem com uma transição curta: a captura espera ela acabar.
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${shotsDir}/${name}.png` });
};
/** As imagens das fotos sociais na tela, já com o endereço do Blob. */
const blobImages = (page, selector = "img[data-photo]") => page.locator(selector).evaluateAll((images) => images.map((image) => image.getAttribute("src") || ""));
async function photosLoaded(page, selector = "img[data-photo]") {
  await page.waitForFunction((css) => {
    const images = [...document.querySelectorAll(css)];
    return images.length > 0 && images.every((image) => (image.getAttribute("src") || "").startsWith("blob:") && image.complete && image.naturalWidth > 0);
  }, selector, { timeout: 15000 });
}
/** Rola até o fim e confere que nada do seletor fica atrás do rodapé. */
async function clearOfTabBar(page, selector, label) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(80);
  const top = await page.evaluate(() => document.querySelector(".pm-tabbar").getBoundingClientRect().top);
  const boxes = await page.locator(selector).evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
  assert.ok(boxes.length > 0, `${label}: ${selector} na tela`);
  for (const box of boxes) assert.ok(box.bottom <= top + 0.5, `${label}: ${selector} atrás do rodapé (${box.bottom} > ${top})`);
}

const results = [];
const only = process.env.CI ? "" : process.env.POLIMATCH_E2E_ONLY || "";
// O cenário em curso, para o erro de página dizer onde aconteceu.
let currentScenario = "";
async function scenario(name, run) {
  currentScenario = name;
  if (only && !name.includes(only)) return;
  const opened = contexts.length;
  try {
    await run();
  } finally {
    // Fecha os contextos do cenário, como nos outros roteiros.
    const done = contexts.splice(opened);
    await Promise.all(done.map((context) => context.close().catch(() => {})));
  }
  results.push(name);
  console.log(`ok - ${name}`);
}

/**
 * Pessoas que responderam uma pesquisa criada, para `extraPeople`: cada uma
 * com um lote de duelos na ordem das fotos, uma escolha por duelo e um
 * superlike na primeira escolha. `hoursAgo(index)` diz há quantas horas foi a
 * primeira resposta de cada uma.
 */
function crowd(survey, count, hoursAgo = (index) => 30 + index) {
  const groups = drawGroups(survey.photoIds.slice(0, createdSurveyDrawSize(survey.photoIds.length)), 2);
  return Array.from({ length: count }, (_, index) => {
    const at = Date.now() - hoursAgo(index) * 3600000;
    const pickIds = groups.map((group, duel) => group[(index + duel) % 2]);
    return { first: at, rounds: [{ respondedAt: at, shownIds: groups.flat(), pickIds, championId: "", superIds: [pickIds[0]] }] };
  });
}

// As duas telas do reconhecimento (ICM 90, #382, regra 5).
const RECOGNITION_VIEWPORTS = [[360, 640], [390, 844]];
const statsOf = (page) => page.locator(".sp-stat").evaluateAll((stats) => stats.map((stat) => stat.innerText.replace(/\s+/g, " ").trim()));
/** Os quatro números do perfil: dentro da tela, na mesma linha, sem um invadir o outro. */
async function fourStatsFit(page, label, width) {
  const boxes = await page.locator(".sp-stats--four .sp-stat").evaluateAll((stats) => stats.map((stat) => stat.getBoundingClientRect().toJSON()));
  assert.equal(boxes.length, 4, `${label}: quatro números`);
  boxes.forEach((box, index) => {
    assert.ok(box.left >= 0 && box.right <= width + 0.5, `${label}: o número ${index + 1} dentro da tela`);
    assert.ok(Math.abs(box.top - boxes[0].top) <= 0.5, `${label}: os números na mesma linha`);
    if (index) assert.ok(box.left >= boxes[index - 1].right - 0.5, `${label}: o número ${index + 1} não invade o anterior`);
  });
  assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);
}

/** O mundo de sempre: Bia (a conta do aparelho), Ana (pública, com pesquisa), Caio (privado) e Duda. */
function world() {
  const server = createServer();
  const bia = server.account("b", BIA);
  const ana = server.account("a", ANA);
  const caio = server.account("c", CAIO, { isPrivate: true });
  const duda = server.account("d", DUDA);
  const anaSurvey = server.seedSurvey(ANA, "Qual destas capas?", 8, { minutesAgo: 90 });
  return { server, bia, ana, caio, duda, anaSurvey };
}

try {
  await scenario("rodapé com Início, Buscar, Criar, Atividade e Perfil; cada um abre a sua tela sem recarregar e marca o botão", async () => {
    const { server, bia } = world();
    const page = await open(await newContext(server, { key: bia }));
    await waitStep(page, "Pesquisas");
    assert.deepEqual((await tabs(page)).map((tab) => tab.text), ["Início", "Buscar", "Criar", "Atividade", "Perfil"]);
    assert.equal(await currentTab(page), "Início");
    await page.evaluate(() => { window.__mesmaPagina = true; });
    for (const [label, path, ready, stepText] of [
      ["Buscar", "?v=buscar", "#sp-search", "Buscar"],
      ["Criar", "?v=criar", "#sp-create", "Criar"],
      ["Atividade", "?v=atividade", ".sp-main--activity #ps-title", "Atividade"],
      ["Perfil", "?v=perfil", ".sp-profile-head", "Perfil"],
      ["Início", "", ".ps-feed", "Pesquisas"],
    ]) {
      await page.locator("nav.pm-tabbar a", { hasText: label }).click();
      await page.waitForURL(at(`./${path}`));
      await page.locator(ready).first().waitFor();
      assert.equal(await step(page), stepText);
      assert.equal(await currentTab(page), label, `${label} marcado`);
    }
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true, "trocar de tela não recarrega");
    // Voltar do navegador volta à tela anterior.
    await page.goBack();
    await page.locator(".sp-profile-head").waitFor();
    assert.equal(await currentTab(page), "Perfil");
  });

  await scenario("feed: a pesquisa de quem a pessoa segue, Você está em dia, as do PoliMatch e as sugestões; a foto vem pelo Blob", async () => {
    const { server, bia, anaSurvey } = world();
    server.follow(BIA, ANA);
    server.seedSurvey(DUDA, "Melhor praia?", 4, { minutesAgo: 10 });
    const page = await open(await newContext(server, { key: bia }));
    await waitStep(page, "Pesquisas");
    await page.locator(".sp-post").first().waitFor();
    const order = await page.locator(".sp-post, .sp-caughtup, .ps-feed, .sp-feed-label").evaluateAll((nodes) => nodes.map((node) => node.dataset.kind || node.className.split(" ")[0]));
    assert.deepEqual(order.slice(0, 3), ["following", "sp-caughtup", "ps-feed"], `ordem: ${order.join(", ")}`);
    // Com posts, o feed começa neles; "Suas pesquisas" vira o cabeçalho das pesquisas do PoliMatch.
    assert.equal(await page.locator("#ps-title").innerText(), "Início");
    const titleBox = await page.locator("#ps-title").boundingBox();
    assert.ok(!titleBox || (titleBox.width <= 1 && titleBox.height <= 1), "o título da página fica para o leitor de tela");
    const firstPost = await page.locator(".sp-post").first().boundingBox();
    const siteTitle = await page.locator(".sp-site-feed h2").boundingBox();
    assert.equal(await page.locator(".sp-site-feed h2").innerText(), "Suas pesquisas");
    assert.equal(await page.locator(".sp-site-feed .ps-kicker").textContent(), "Pesquisas do PoliMatch");
    assert.ok(siteTitle.y > firstPost.y + firstPost.height, "o cabeçalho das pesquisas do site vem depois do post");
    // Os links do post não ficam com o azul do navegador.
    const colors = await page.locator(".sp-post").first().evaluate((post) => [getComputedStyle(post.querySelector(".sp-post-who b")).color, getComputedStyle(post.querySelector(".sp-post-go")).color]);
    for (const color of colors) assert.notEqual(color, "rgb(0, 0, 238)", "link azul do navegador");
    assert.ok(order.indexOf("ps-feed") > order.indexOf("sp-caughtup"), "as pesquisas do site vêm depois de Você está em dia");
    assert.ok(order.lastIndexOf("suggested") > order.indexOf("ps-feed"), "as sugestões que sobram vêm depois");
    const post = page.locator(`.sp-post[data-created="${anaSurvey.id}"]`);
    assert.match(await post.locator(".sp-post-who b").innerText(), /@ana_fotos/);
    assert.equal(await post.locator(".sp-post-count").innerText(), "8 fotos");
    await photosLoaded(page, ".sp-post img[data-photo]");
    for (const src of await blobImages(page, ".sp-post img[data-photo]")) assert.match(src, /^blob:/);
    // A foto foi pedida com a sessão no cabeçalho, nunca como img direto.
    const photoCalls = server.calls("GET", /^\/api\/social\/photos\//);
    assert.ok(photoCalls.length >= 2 && photoCalls.every((call) => call.key === bia));
    assert.equal(await page.locator(".sp-post[data-kind=suggested] small", { hasText: "Sugerido para você" }).count(), 1);
    assert.equal(await page.locator(".sp-caughtup", { hasText: "Você está em dia" }).count(), 1);
    assert.equal(await noSideScroll(page), true);

    // Sem ninguém seguido: a frase não aparece.
    const { server: fresh, bia: key } = world();
    const other = await open(await newContext(fresh, { key }));
    await waitStep(other, "Pesquisas");
    await other.locator(".sp-post").first().waitFor();
    assert.equal(await other.locator(".sp-caughtup").count(), 0);
    // Sem post social no topo (só o patrocinado no fim), o feed é o de antes, com "Suas pesquisas" no topo.
    const { server: quiet, bia: quietKey } = world();
    quiet.surveys.clear();
    const plain = await open(await newContext(quiet, { key: quietKey }));
    await waitStep(plain, "Pesquisas");
    await plain.locator(".ps-feed").waitFor();
    assert.equal(await plain.locator("#ps-title").innerText(), "Suas pesquisas");
    assert.equal(await plain.locator(".sp-site-feed").count(), 0);
  });

  await scenario("pesquisa criada de outra pessoa: abre do feed sem recarregar, joga pelo mesmo voto com as fotos pelo Blob, mostra o resultado e solta as fotos ao sair", async () => {
    const { server, bia, anaSurvey } = world();
    server.follow(BIA, ANA);
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }));
    await waitStep(page, "Pesquisas");
    await page.evaluate(() => { window.__mesmaPagina = true; });
    await page.locator(`.sp-post[data-created="${anaSurvey.id}"] .sp-post-go`).click();
    await page.waitForURL(at(`./?c=${anaSurvey.id}`));
    await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
    assert.equal(await page.locator("#ps-title").innerText(), "Qual destas capas?");
    assert.match(await page.locator("main").innerText(), /@ana_fotos/);
    assert.equal(await page.locator('[data-social="report"]').count(), 1, "Denunciar na tela da pesquisa de outra pessoa");
    await page.locator("#ps-action").click();
    // Oito fotos: quatro duelos de duas fotos, registrados juntos no último.
    for (let duel = 1; duel <= 4; duel += 1) {
      await waitStepEnd(page, `Duelo ${duel} de 4`);
      await page.locator('.ps-grid[data-ready="true"]').waitFor();
      const sources = await page.locator(".ps-grid button[data-card] img").evaluateAll((images) => images.map((image) => image.currentSrc || image.src));
      assert.equal(sources.length, 2);
      for (const src of sources) assert.match(src, /^blob:/, "a carta é a foto pelo Blob");
      assert.equal(await page.locator(".ps-actions .ps-act").count(), 4, "voltar, pular, superlike e trocar");
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1), true, "o duelo cabe em 360×640");
      // O segundo duelo é pulado; o terceiro leva superlike.
      if (duel === 2) await page.locator('[data-action="duel-skip"]').click();
      else {
        if (duel === 3) await page.locator('[data-action="duel-super"]').click();
        await tapCard(page, 0);
      }
    }
    await page.waitForFunction(() => /Resultado|Rodada 2/.test(document.querySelector("#ps-step")?.textContent || ""), null, { timeout: 15000 });
    const responses = server.calls("POST", new RegExp(`^/api/social/surveys/${anaSurvey.id}/response$`));
    assert.equal(responses.length, 1);
    assert.equal(responses[0].body.pickIds.length, 4);
    assert.equal(responses[0].body.pickIds[1], "", "o duelo pulado vai vazio");
    assert.deepEqual(responses[0].body.superIds, [responses[0].body.pickIds[2]]);
    assert.equal(responses[0].body.championId, undefined, "o duelo não tem final");
    for (const id of responses[0].body.pickIds.filter(Boolean)) assert.ok(anaSurvey.photoIds.includes(id));
    assert.equal(server.calls("POST", /^\/api\/photo-surveys\//).length, 0, "nada vai para as rotas do site");
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true);
    const blobs = await page.locator(".ps-grid img, .ps-result img, main img").evaluateAll((images) => images.map((image) => image.src).filter((src) => src.startsWith("blob:")));
    assert.ok(blobs.length > 0);
    // Sair para o início revoga os endereços das fotos.
    await page.locator("nav.pm-tabbar a", { hasText: "Início" }).click();
    await waitStep(page, "Pesquisas");
    const stillThere = await page.evaluate(async (list) => {
      const alive = [];
      for (const url of list) {
        try {
          await (await fetch(url)).blob();
          alive.push(url);
        } catch {
          // revogado
        }
      }
      return alive;
    }, [...new Set(blobs)]);
    assert.deepEqual(stillThere, [], "as fotos da pesquisa foram soltas ao sair");
    // Respondida, ela sai do feed.
    assert.equal(await page.locator(`.sp-post[data-created="${anaSurvey.id}"]`).count(), 0);
  });

  await scenario("pesquisa criada com o cadastro por atualizar: no lugar do duelo, a tela de atualização; gravada, o duelo do lote já sorteado, com as fotos pelo Blob, e a resposta vai para as rotas sociais", async () => {
    const { server, bia, anaSurvey } = world();
    server.outdated.set(bia, "SP");
    const drawPath = new RegExp(`^/api/social/surveys/${anaSurvey.id}/draw$`);
    // Abre numa tela sem fotos, como no cenário de sair da conta.
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), "./?v=buscar");
    await page.locator("#sp-search").waitFor();
    await page.goto(at(`./?c=${anaSurvey.id}`), { waitUntil: "domcontentloaded" });
    await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
    await page.locator("#ps-action").click();
    await waitStep(page, "Atualização do cadastro");
    assert.equal(await page.locator("#ps-title").innerText(), "Atualize seu cadastro");
    assert.equal(await page.locator("#ps-state").inputValue(), "SP", "o estado do cadastro vem preenchido");
    assert.equal(await page.locator(".ps-grid").count(), 0, "o duelo espera a atualização");
    assert.equal(server.calls("POST", drawPath).length, 1);
    assert.equal(await noSideScroll(page), true);
    await page.locator('[data-city-field][data-status="ready"]').waitFor();
    await page.locator("#ps-city").fill("campin");
    await page.getByRole("option", { name: "Campinas", exact: true }).click();
    await page.locator("#ps-consent").check();
    await page.locator('#ps-update button[type="submit"]').click();
    // O duelo do lote que já estava sorteado: as fotos pelo Blob, sem novo sorteio.
    await waitStepEnd(page, "Duelo 1 de 4");
    await page.locator('.ps-grid[data-ready="true"]').waitFor();
    const sources = await page.locator(".ps-grid button[data-card] img").evaluateAll((images) => images.map((image) => image.currentSrc || image.src));
    assert.equal(sources.length, 2);
    for (const src of sources) assert.match(src, /^blob:/, "a carta é a foto pelo Blob");
    assert.equal(server.calls("POST", drawPath).length, 1, "depois da atualização não há novo sorteio");
    const updates = server.calls("POST", /^\/api\/registration\/update$/);
    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0].body, { state: "SP", city: citiesOfState("SP").find((city) => city.name === "Campinas").code, consent: true, consentVersion: CONSENT_VERSION });
    assert.equal(updates[0].key, bia);
    assert.equal(updates[0].search, "", "nada vai no endereço");
    // O lote segue pelo voto de sempre, nas rotas sociais.
    for (let duel = 1; duel <= 4; duel += 1) {
      await waitStepEnd(page, `Duelo ${duel} de 4`);
      await tapCard(page, 0);
    }
    await page.waitForFunction(() => /Resultado|Rodada 2/.test(document.querySelector("#ps-step")?.textContent || ""), null, { timeout: 15000 });
    assert.equal(server.calls("POST", new RegExp(`^/api/social/surveys/${anaSurvey.id}/response$`)).length, 1);
    assert.equal(server.calls("POST", /^\/api\/photo-surveys\//).length, 0, "nada vai para as rotas do site");
    assert.equal(server.calls("POST", /^\/api\/registration\/update$/).length, 1, "a atualização aparece uma vez só");
  });

  await scenario("pesquisa criada: a conta sai noutra aba, antes do primeiro toque e no meio do voto; as fotos saem da tela e são soltas", async () => {
    const { server, bia, anaSurvey } = world();
    // Abre numa tela sem fotos: trocar de página com fotos a caminho faz o
    // WebKit registrar o pedido cancelado como erro da página.
    const page = await open(await newContext(server, { key: bia }), "./?v=buscar");
    await page.locator("#sp-search").waitFor();
    for (const midVote of [false, true]) {
      // Entra de novo antes de abrir a pesquisa (sem recarregar com fotos a caminho).
      await page.evaluate(([name, value]) => localStorage.setItem(name, value), [IDENTITY_KEY, bia]);
      await page.goto(at(`./?c=${anaSurvey.id}`), { waitUntil: "domcontentloaded" });
      await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
      if (midVote) {
        await page.locator("#ps-action").click();
        await waitStepEnd(page, "Duelo 1 de 4");
        await page.locator('.ps-grid[data-ready="true"]').waitFor();
      }
      const blobs = await page.locator("main img").evaluateAll((images) => images.map((image) => image.src).filter((src) => src.startsWith("blob:")));
      assert.ok(blobs.length > 0, "as fotos estão na tela");
      // Outra aba sai da conta.
      await page.evaluate((name) => {
        localStorage.removeItem(name);
        window.dispatchEvent(new StorageEvent("storage", { key: name }));
      }, IDENTITY_KEY);
      await page.locator("#ps-title", { hasText: "Entre para continuar" }).waitFor();
      assert.equal(await page.locator("main img[src^='blob:']").count(), 0, "nenhuma foto da pesquisa fica na tela");
      const alive = await page.evaluate(async (list) => {
        const kept = [];
        for (const url of list) {
          try {
            await (await fetch(url)).blob();
            kept.push(url);
          } catch {
            // revogado
          }
        }
        return kept;
      }, [...new Set(blobs)]);
      assert.deepEqual(alive, [], `${midVote ? "no voto" : "na entrada"}: as fotos foram soltas`);
    }
  });

  await scenario("faixa A seguir numa pesquisa criada: o feed da pessoa embaixo do duelo, sem a pesquisa da tela; o toque troca de pesquisa sem recarregar e manda os ids; título comprido não faz a tela rolar", async () => {
    // Um título no limite de 80 letras, todo em maiúsculas: quatro linhas ou mais em 360 px.
    const LONG_TITLE = "QUAL DESTAS OITO CAPAS DE CADERNO VOCÊ LEVARIA PARA A ESCOLA DURANTE O ANO TODO?";
    assert.equal([...LONG_TITLE].length, 80);
    const feedReads = (server) => server.calls("GET", /^\/api\/feed$/).length;
    const tapCalls = (server) => server.calls("POST", /^\/api\/social\/suggestion-taps$/);
    // Onde ficam as fotos do duelo, a barra, a faixa e o rodapé de abas.
    const layoutOf = (page) => page.evaluate(() => {
      const box = (element) => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      };
      const strip = document.querySelector("nav.ps-next");
      return {
        cards: [...document.querySelectorAll(".ps-grid--duel button[data-card]")].map(box),
        actions: box(document.querySelector(".ps-actions")),
        strip: strip ? { ...box(strip), hidden: strip.hidden } : null,
        floor: document.querySelector("nav.pm-tabbar").getBoundingClientRect().top,
        fits: document.documentElement.scrollHeight <= window.innerHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth,
      };
    });
    const startDuel = async (page) => {
      await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
      assert.equal(await page.locator("nav.ps-next").count(), 0, "na entrada da pesquisa não há faixa");
      await page.locator("#ps-action").click();
      await waitStepEnd(page, "Duelo 1 de 4");
      await page.locator('.ps-grid[data-ready="true"]').waitFor();
      await page.locator("nav.ps-next a[data-next]").first().waitFor({ state: "attached", timeout: 15000 });
      // A faixa que não coube fica fora da tela, e a página não pede as capas dela.
      if (await page.locator("nav.ps-next").evaluate((node) => node.hidden)) {
        await page.waitForTimeout(300);
        assert.deepEqual(await blobImages(page, "nav.ps-next img[data-photo]"), ["", ""], "fora da tela, as capas não são pedidas");
        return;
      }
      // As miniaturas: a foto de capa das criadas, pelo Blob, e uma carta das do site.
      await photosLoaded(page, "nav.ps-next img[data-photo]");
      await page.waitForFunction(() => [...document.querySelectorAll("nav.ps-next img")].every((image) => image.complete && image.naturalWidth > 0), null, { timeout: 15000 });
    };
    for (const [width, height, name] of [[360, 640, "22-faixa-pesquisa-criada-360x640"], [390, 844, "23-faixa-pesquisa-criada-390x844"]]) {
      const label = `${width}×${height}`;
      const { server, bia, anaSurvey } = world();
      server.follow(BIA, ANA);
      const longSurvey = server.seedSurvey(ANA, LONG_TITLE, 8, { minutesAgo: 20 });
      const dudaSurvey = server.seedSurvey(DUDA, "Qual destes cadernos?", 8, { minutesAgo: 10 });
      const page = await open(await newContext(server, { key: bia, width, height }));
      await waitStep(page, "Pesquisas");
      await page.evaluate(() => { window.__mesmaPagina = true; });
      const atHome = feedReads(server);
      assert.equal(atHome, 1, "a capa lê o feed uma vez");
      // O que o feed traz, na ordem do servidor, sem a pesquisa que vai para a
      // tela; depois, as pesquisas abertas do site que o feed não trouxe.
      const feed = await page.evaluate(async (key) => (await fetch("/api/feed", { headers: { Authorization: `Bearer ${key}` } })).json(), bia);
      const expected = [];
      for (const item of feed.items) {
        const id = item.kind === "sponsored" ? item.survey.surveyId : item.survey?.id;
        if (id && id !== anaSurvey.id && !expected.includes(id)) expected.push(id);
      }
      assert.equal(expected.length, 3, "o feed traz duas pesquisas criadas e uma do site");
      for (const survey of OPEN_SURVEYS) if (!expected.includes(survey.id)) expected.push(survey.id);
      expected.length = 6;
      assert.ok(expected.includes(longSurvey.id) && expected.includes(dudaSurvey.id), "o feed traz as outras pesquisas criadas");
      const createdIds = [longSurvey.id, dudaSurvey.id];
      await page.locator(`.sp-post[data-created="${anaSurvey.id}"] .sp-post-go`).click();
      await page.waitForURL(at(`./?c=${anaSurvey.id}`));
      await startDuel(page);
      const nav = page.locator("nav.ps-next");
      assert.equal(await nav.getAttribute("aria-label"), "Próximas pesquisas");
      const ids = await nav.locator("a[data-next]").evaluateAll((links) => links.map((link) => link.dataset.next));
      assert.deepEqual(ids, expected, `${label}: o feed da pessoa, na ordem do servidor, sem a pesquisa da tela, e depois as do site`);
      assert.deepEqual(await nav.locator("a[data-next]").evaluateAll((links) => links.map((link) => link.getAttribute("href"))), expected.map((id) => (createdIds.includes(id) ? `./?c=${id}` : `./?p=${id}`)));
      assert.deepEqual(await nav.locator("img[data-photo]").evaluateAll((images) => images.map((image) => image.dataset.photo).sort()), [longSurvey.photoIds[0], dudaSurvey.photoIds[0]].sort(), "a miniatura da criada é a foto de capa");
      assert.equal(await nav.getByRole("link", { name: LONG_TITLE, exact: true }).count(), 1, "o link diz o título inteiro");
      assert.equal(feedReads(server), atHome + 1, "o duelo usa o feed lido na capa (a leitura a mais é a deste roteiro)");
      const layout = await layoutOf(page);
      assert.equal(layout.fits, true, `${label}: o duelo com a faixa não rola`);
      assert.equal(layout.strip.hidden, false);
      assert.ok(layout.strip.top >= layout.actions.bottom - 0.5 && layout.strip.bottom <= layout.floor + 0.5, `${label}: a faixa inteira, entre a barra de botões e a barra de abas`);
      await shot(page, name);
      // Sem a faixa, as fotos têm o mesmo tamanho.
      await nav.evaluate((node) => { node.hidden = true; });
      const bare = await layoutOf(page);
      await nav.evaluate((node) => { node.hidden = false; });
      assert.ok(Math.abs(bare.cards[0].width - layout.cards[0].width) < 0.5 && Math.abs(bare.cards[0].height - layout.cards[0].height) < 0.5, `${label}: fotos de ${layout.cards[0].width}×${layout.cards[0].height} com a faixa e ${bare.cards[0].width}×${bare.cards[0].height} sem`);
      // O toque numa pesquisa criada: troca sem recarregar e manda o toque.
      const position = ids.indexOf(dudaSurvey.id);
      await nav.locator(`a[data-next="${dudaSurvey.id}"]`).click();
      await page.waitForURL(at(`./?c=${dudaSurvey.id}`));
      await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
      assert.equal(await page.locator("#ps-title").innerText(), "Qual destes cadernos?");
      assert.equal(await page.evaluate(() => window.__mesmaPagina), true, "a troca é na mesma página");
      for (let attempt = 0; attempt < 100 && server.taps.length < 1; attempt += 1) await page.waitForTimeout(50);
      assert.equal(tapCalls(server).length, 1, "um toque mandado");
      assert.deepEqual(tapCalls(server)[0].body, { fromSurveyId: anaSurvey.id, toSurveyId: dudaSurvey.id, shownIds: ids, position });
      assert.deepEqual(server.taps, [{ by: BIA, fromSurveyId: anaSurvey.id, toSurveyId: dudaSurvey.id, shownIds: ids, position }], "o servidor aceita os ids das pesquisas criadas");
      assert.equal(server.calls("POST", /\/response$/).length, 0, "o toque não grava resposta");
      // Título comprido: a tela do duelo não rola por causa da faixa, e as
      // fotos não encolhem. A faixa só usa o espaço que sobra: em 390×844
      // sobra, e ela fica; em 360×640 o título toma quase toda a sobra, e a
      // página decide pela conta (sai, e sai de novo se voltar sem caber).
      await go(page, `./?c=${longSurvey.id}`);
      await startDuel(page);
      const tall = await layoutOf(page);
      assert.equal(tall.fits, true, `${label}: com título comprido, a tela do duelo não rola`);
      // A conta da página, refeita aqui: a altura da moldura, e a da tela do duelo com a faixa.
      const fit = await page.evaluate(() => {
        const frame = document.querySelector(".ps-shell");
        const node = document.querySelector("nav.ps-next");
        const room = Number.parseFloat(getComputedStyle(frame).minHeight);
        const hidden = node.hidden;
        frame.style.minHeight = "0";
        node.hidden = false;
        const full = frame.getBoundingClientRect().height;
        node.hidden = hidden;
        frame.style.minHeight = "";
        return { room, full, fits: full <= room + 0.5 };
      });
      assert.equal(tall.strip.hidden, !fit.fits, `${label}: a faixa fica se, e só se, cabe (${fit.full} px em ${fit.room})`);
      if (height >= 800) assert.equal(tall.strip.hidden, false, `${label}: a faixa fica (${fit.full} px em ${fit.room})`);
      if (tall.strip.hidden) {
        assert.ok(Math.abs(tall.actions.bottom - tall.floor) < 1, `${label}: sem a faixa, a barra de botões fica no pé da tela`);
        await page.locator("nav.ps-next").evaluate((node) => { node.hidden = false; });
        assert.equal((await layoutOf(page)).fits, false, `${label}: a faixa não cabia mesmo`);
        await page.evaluate(() => window.dispatchEvent(new Event("resize")));
        const again = await layoutOf(page);
        assert.deepEqual([again.strip.hidden, again.fits], [true, true], `${label}: a página confere de novo quando a janela muda`);
      } else {
        assert.ok(tall.strip.bottom <= tall.floor + 0.5 && tall.strip.top >= tall.actions.bottom - 0.5, `${label}: a faixa inteira, embaixo da barra`);
      }
      console.log(`  ${label}, título comprido: faixa ${tall.strip.hidden ? "fora da tela" : "na tela"} (${fit.full} px em ${fit.room})`);
      assert.ok(Math.abs(tall.cards[0].width - layout.cards[0].width) < 0.5 && Math.abs(tall.cards[0].height - layout.cards[0].height) < 0.5, `${label}: as fotos seguem do mesmo tamanho`);
    }
  });

  await scenario("criar: título e fotos da galeria, reduzidas no aparelho, enviadas uma a uma; publica e abre os insights com o aviso de menos de 5 pessoas", async () => {
    const { server, bia } = world();
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), "./?v=criar");
    await page.locator("#sp-create").waitFor();
    assert.equal(await currentTab(page), "Criar");
    // Sem título e sem fotos: o aviso, sem chamar a API.
    await page.locator("#sp-publish").click();
    await page.locator("#sp-notice:not([hidden])").waitFor();
    assert.equal(server.calls("POST", /^\/api\/social\//).length, 0);
    await page.locator("#sp-title").fill("  Qual   foto fica melhor?  ");
    // Uma foto grande (3000×2000), três pequenas e um arquivo que não abre.
    await page.locator("#sp-files").setInputFiles([
      { name: "grande.png", mimeType: "image/png", buffer: png(3000, 2000, COLORS[1]) },
      ...[2, 3, 4].map((index) => ({ name: `foto-${index}.png`, mimeType: "image/png", buffer: png(120, 160, COLORS[index]) })),
      { name: "nao-abre.png", mimeType: "image/png", buffer: Buffer.from("isto não é uma foto") },
    ]);
    await page.waitForFunction(() => document.querySelectorAll('.sp-pick[data-status="reducing"]').length === 0 && document.querySelectorAll(".sp-pick:not(.sp-pick--add)").length === 5, null, { timeout: 20000 });
    assert.equal(await page.locator('.sp-pick[data-status="failed"]').count(), 1);
    assert.match(await page.locator("#sp-create-status").innerText(), /^4 de 20 fotos/);
    assert.equal(server.calls("POST", /^\/api\/social\/photos$/).length, 0, "nada sobe antes de publicar");
    // Tira a que não abriu e publica.
    await page.locator('.sp-pick[data-status="failed"] [data-social="pick-remove"]').click();
    assert.equal(await noSideScroll(page), true);
    await page.evaluate(() => { window.__mesmaPagina = true; });
    await page.locator("#sp-publish").click();
    await page.waitForURL(/\?c=[0-9a-f-]{36}$/, { timeout: 20000 });
    const uploads = server.calls("POST", /^\/api\/social\/photos$/);
    assert.equal(uploads.length, 4);
    for (const upload of uploads) {
      assert.equal(upload.type, "image/jpeg", "a foto vai reduzida em JPEG");
      assert.ok(upload.bytes > 0 && upload.bytes <= 2 * 1024 * 1024);
      assert.equal(upload.key, bia);
    }
    const sizes = uploads.map((upload) => jpegSize(server.photos.get([...server.photos].find(([, value]) => value.bytes.length === upload.bytes && value.owner === BIA)?.[0])?.bytes || Buffer.alloc(0)));
    assert.ok(sizes.some((size) => size && Math.max(size.width, size.height) === 1600), `a foto grande foi reduzida a 1600 px: ${JSON.stringify(sizes)}`);
    assert.ok(sizes.every((size) => size && Math.max(size.width, size.height) <= 1600));
    const [create] = server.calls("POST", /^\/api\/social\/surveys$/);
    assert.equal(create.body.title, "Qual foto fica melhor?");
    assert.equal(create.body.photoIds.length, 4);
    // Os insights de quem criou: sem voto, o aviso de menos de 5 pessoas.
    await waitStep(page, "Insights");
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true);
    await page.locator("#sp-insights-wait").waitFor();
    assert.match(await page.locator("#sp-insights-wait").innerText(), /5 pessoas/);
    assert.match(await page.locator(".ps-done-note").innerText(), /Pesquisa publicada/);
    // Logo depois de publicar, o "Compartilhar" fica junto do aviso (ICM 90, #382).
    assert.equal(await page.locator('.sp-invite [data-social="share-created"]').count(), 1);
    assert.equal(await page.locator('[data-social="share-created"]').count(), 1, "um só Compartilhar na página");
    assert.equal(await page.locator(".sp-facts").count(), 0, "com zero pessoas, nenhuma linha de quanto falta para o marco");
    await photosLoaded(page, ".sp-grid--photos img[data-photo]");
    assert.equal(await page.locator(".sp-grid--photos img").count(), 4);
    assert.equal(server.calls("POST", /\/draw$/).length, 0, "abrir os insights não sorteia nada");
    assert.equal(await page.locator("#sp-answer").count(), 1, "quem criou também pode responder");
    assert.equal(await noSideScroll(page), true);
    await clearOfTabBar(page, '[data-social="delete"]', "insights");
  });

  await scenario("quem criou responde a própria pesquisa: Responder nos insights abre o mesmo duelo, sem Denunciar, e a resposta dela não entra nos insights", async () => {
    const { server, bia } = world();
    const mine = server.seedSurvey(BIA, "Minha pesquisa", 4);
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), `./?c=${mine.id}`);
    await waitStep(page, "Insights");
    await page.evaluate(() => { window.__mesmaPagina = true; });
    assert.match(await page.locator("#sp-answer-note").innerText(), /não entra nos insights/);
    assert.equal(await noSideScroll(page), true);
    await photosLoaded(page, ".sp-grid--photos img[data-photo]");
    await page.locator("#sp-answer").click();
    await page.waitForURL(at(`./?c=${mine.id}&ver=responder`));
    await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
    assert.equal(await page.locator("#ps-title").innerText(), "Minha pesquisa");
    assert.equal(await page.locator('[data-social="report"]').count(), 0, "sem Denunciar na própria pesquisa");
    assert.equal(await page.locator("#ps-insights-link").getAttribute("href"), `./?c=${mine.id}`);
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true, "abre sem recarregar");
    await page.locator("#ps-action").click();
    // Quatro fotos: seis duelos, em lotes de até dois, um atrás do outro. Com
    // tão poucas fotos a prova pede todos os duelos; quantos lotes são (três
    // ou quatro) depende das escolhas (duelo esperto, ICM 85).
    const responseUrl = new RegExp(`^/api/social/surveys/${mine.id}/response$`);
    let stepText = "";
    let duels = 0;
    for (;;) {
      const handle = await page.waitForFunction((before) => {
        const text = document.querySelector("#ps-step")?.textContent || "";
        return text !== before && /(Duelo \d+ de [12]|Resultado)$/.test(text) ? text : false;
      }, stepText, { timeout: 15000 });
      stepText = await handle.jsonValue();
      if (stepText.endsWith("Resultado")) break;
      assert.ok(duels < 6, `duelo a mais: ${stepText}`);
      await page.locator('.ps-grid[data-ready="true"]').waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1), true, "o duelo cabe em 360×640");
      assert.equal(await page.locator(".ps-top .ps-progress").count(), 1, "com a barra de andamento");
      await tapCard(page, 0);
      duels += 1;
    }
    assert.equal(duels, 6);
    const responses = server.calls("POST", responseUrl);
    assert.ok(responses.length === 3 || responses.length === 4, `${responses.length} lotes`);
    assert.equal(responses[0].body.pickIds.length, 2);
    assert.equal(responses.flatMap((call) => call.body.pickIds).length, 6);
    for (const id of responses.flatMap((call) => call.body.pickIds)) assert.ok(mine.photoIds.includes(id));
    // Concluiu a pesquisa: o resultado dela, com o caminho de volta para os insights.
    await waitStepEnd(page, "Resultado");
    assert.equal(await page.locator('[data-social="report"]').count(), 0);
    await page.locator("#ps-insights-link").click();
    await page.waitForURL(at(`./?c=${mine.id}`));
    // Nos insights, ninguém mais respondeu, e a resposta dela não conta.
    await waitStep(page, "Insights");
    await page.locator("#sp-insights-wait").waitFor();
    assert.match(await page.locator(".sp-insights").innerText(), /0\s*pessoas responderam/);
    assert.match(await page.locator("#sp-insights-wait").innerText(), /5 pessoas/);
    // Como ninguém mais respondeu, o convite para compartilhar continua (ICM 90, #382).
    assert.equal(await page.locator('.sp-invite [data-social="share-created"].sp-btn--primary').count(), 1);
    assert.equal(await page.locator(".sp-facts").count(), 0);
    assert.equal(await page.evaluate(() => window.__mesmaPagina), true, "tudo na mesma página");
    assert.equal(server.reports.length, 0);
  });

  await scenario("quem criou sem nome de perfil: o duelo da própria pesquisa diz Sua pesquisa, sem arroba vazia nem link de perfil", async () => {
    const server = createServer();
    const eva = server.account("e", "eva_sem_nome", { enabled: false, named: false });
    const mine = server.seedSurvey("eva_sem_nome", "Sem perfil ainda", 4);
    const page = await open(await newContext(server, { key: eva, width: 360, height: 640 }), `./?c=${mine.id}&ver=responder`);
    await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
    assert.equal(await page.locator("#ps-title").innerText(), "Sem perfil ainda");
    assert.match(await page.locator(".sp-byline").innerText(), /Sua pesquisa/);
    assert.equal(await page.locator('.sp-byline a[href*="?u="]').count(), 0, "sem link para um perfil que não existe");
    assert.doesNotMatch(await page.locator("main").innerText(), /@/, "nenhuma arroba vazia");
    assert.equal(await page.locator("#ps-insights-link").count(), 1);
    assert.equal(await noSideScroll(page), true);
    await page.locator("#ps-action").click();
    await waitStepEnd(page, "Duelo 1 de 2");
    assert.doesNotMatch(await page.locator("main").innerText(), /@/);
  });

  await scenario("insights com 5 pessoas: o ranking somado; fixar no perfil; apagar pede dois toques e volta ao perfil", async () => {
    const { server, bia } = world();
    const mine = server.seedSurvey(BIA, "Minha pesquisa", 8);
    const definition = createdPhotoSurvey({ id: mine.id, title: mine.title, photoIds: mine.photoIds });
    const people = Array.from({ length: 5 }, (_, index) => {
      const shownIds = drawCards(definition, (limit) => randomInt(limit));
      const pickIds = drawGroups(shownIds, 2).map((group) => group[0]);
      return { first: Date.now() - (10 - index) * 60000, rounds: [{ respondedAt: Date.now() - (10 - index) * 60000, shownIds, pickIds, championId: "", superIds: [pickIds[0]] }] };
    });
    server.extraPeople.set(mine.id, people);
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), `./?c=${mine.id}`);
    await waitStep(page, "Insights");
    await page.locator(".sp-rank li").first().waitFor();
    assert.equal(await page.locator("#sp-insights-wait").count(), 0);
    assert.match(await page.locator(".sp-insights").innerText(), /5\s*pessoas responderam/);
    await photosLoaded(page, ".sp-rank img[data-photo]");
    // Fixar e desafixar no perfil.
    await page.locator('[data-social="pin-created"]', { hasText: "Fixar no perfil" }).click();
    await page.locator('[data-social="pin-created"][aria-pressed="true"]').waitFor();
    assert.deepEqual(server.pins.get(BIA), [mine.id]);
    // Apagar: o primeiro toque só pergunta.
    await page.locator('[data-social="delete"]').click();
    await page.locator(".sp-confirm").waitFor();
    assert.equal(server.calls("DELETE", /^\/api\/social\/surveys\//).length, 0);
    await page.locator('[data-social="delete-cancel"]').click();
    await page.locator('[data-social="delete"]').click();
    await page.locator('[data-social="delete-confirm"]').click();
    await page.waitForURL(at("./?v=perfil"));
    await profileReady(page);
    assert.equal(server.surveys.get(mine.id).status, "deleted");
    assert.equal(await page.locator(`a.sp-tile[href="./?c=${mine.id}"]`).count(), 0);
  });

  await scenario("perfil: cabeçalho com foto, nome e os números (quatro, com respostas, para quem criou pesquisa); grade de 3 colunas com as fixadas no topo; abas Pesquisas e Criadas; fixar até 3", async () => {
    const { server, bia } = world();
    server.follow(BIA, ANA);
    server.follow(DUDA, BIA);
    const older = server.seedSurvey(BIA, "Mais antiga", 4, { minutesAgo: 300 });
    const newer = server.seedSurvey(BIA, "Mais nova", 4, { minutesAgo: 5 });
    server.marks.set(BIA, PHOTO_SURVEYS.slice(0, 2).map((survey) => ({ surveyId: survey.id, cardId: survey.cardIds[0] })));
    server.pins.set(BIA, [PHOTO_SURVEYS[1].id]);
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), "./?v=perfil");
    await profileReady(page);
    assert.equal(await page.locator("#ps-title").innerText(), "@bia_cria");
    // Bia criou duas pesquisas que estão no ar: o perfil dela tem "respostas" (ICM 90, #382). Ninguém respondeu ainda.
    assert.deepEqual(await page.locator(".sp-stat").evaluateAll((stats) => stats.map((stat) => stat.innerText.replace(/\s+/g, " ").trim())), ["4 pesquisas", "0 respostas", "1 seguidores", "1 seguindo"]);
    assert.deepEqual(await page.locator(".sp-actions").first().locator("a, button").allInnerTexts(), ["Editar perfil", "Compartilhar"]);
    assert.equal(await page.locator('.sp-actions a[href="./meu-perfil.html"]').count(), 1);
    // A grade: a fixada primeiro, depois as criadas (da mais nova) e as do site.
    const order = await page.locator(".sp-grid a.sp-tile").evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute("href")));
    assert.deepEqual(order, [`./?p=${PHOTO_SURVEYS[1].id}`, `./?c=${newer.id}`, `./?c=${older.id}`, `./?p=${PHOTO_SURVEYS[0].id}`]);
    assert.equal(await page.locator(".sp-grid a.sp-tile").first().locator(".sp-pin").count(), 1);
    const columns = await page.locator(".sp-grid").evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    assert.equal(columns, 3, "grade de 3 colunas");
    const widths = await page.locator(".sp-grid .sp-tile").evaluateAll((tiles) => tiles.map((tile) => Math.round(tile.getBoundingClientRect().width - tile.getBoundingClientRect().height)));
    assert.ok(widths.every((delta) => Math.abs(delta) <= 1), "peças quadradas");
    await photosLoaded(page, ".sp-grid img[data-photo]");
    assert.equal(await page.locator(".sp-grid .sp-tile-title").count(), 0, "a grade é só a imagem, como no Instagram");
    assert.equal(await page.locator(`.sp-grid a.sp-tile[href="./?c=${newer.id}"]`).getAttribute("aria-label"), "Mais nova");
    // Aba Criadas: só as criadas.
    await page.locator('[data-social="tab"][data-tab="criadas"]').click();
    assert.equal(await page.locator('[data-social="tab"][data-tab="criadas"]').getAttribute("aria-selected"), "true");
    assert.deepEqual(await page.locator(".sp-grid a.sp-tile").evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute("href"))), [`./?c=${newer.id}`, `./?c=${older.id}`]);
    await page.locator('[data-social="tab"][data-tab="pesquisas"]').click();
    // Fixar: até 3; a quarta é recusada com o aviso.
    await page.locator('[data-social="pin-mode"]', { hasText: "Fixar pesquisas" }).click();
    await page.locator(`[data-social="pin-toggle"][data-id="${newer.id}"]`).click();
    await page.locator(`[data-social="pin-toggle"][data-id="${newer.id}"][aria-pressed="true"]`).waitFor();
    await page.locator(`[data-social="pin-toggle"][data-id="${older.id}"]`).click();
    await page.locator(`[data-social="pin-toggle"][data-id="${older.id}"][aria-pressed="true"]`).waitFor();
    assert.deepEqual(server.pins.get(BIA), [PHOTO_SURVEYS[1].id, newer.id, older.id]);
    await page.locator(`[data-social="pin-toggle"][data-id="${PHOTO_SURVEYS[0].id}"]`).click();
    await page.locator("#sp-notice:not([hidden])").waitFor();
    assert.match(await page.locator("#sp-notice").innerText(), /até 3/);
    assert.equal(server.pins.get(BIA).length, 3);
    await page.locator(`[data-social="pin-toggle"][data-id="${older.id}"]`).click();
    await page.locator(`[data-social="pin-toggle"][data-id="${older.id}"][aria-pressed="false"]`).waitFor();
    await page.locator('[data-social="pin-mode"]', { hasText: "Concluir" }).click();
    assert.equal(await page.locator(".sp-grid a.sp-tile .sp-pin").count(), 2);
    assert.equal(await noSideScroll(page), true);
    await clearOfTabBar(page, ".sp-grid .sp-tile", "perfil");
  });

  await scenario("perfil de outra pessoa: Seguir vira Seguindo; privado fechado mostra só o cabeçalho e Seguir vira Solicitado; perfil.html com conta vai para o perfil social", async () => {
    const { server, bia, anaSurvey } = world();
    server.seedSurvey(CAIO, "Privada", 4);
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), `./?u=${ANA}`);
    await profileReady(page);
    assert.equal(await currentTab(page), "", "o perfil de outra pessoa não marca botão");
    assert.equal(await page.locator(`.sp-grid a.sp-tile[href="./?c=${anaSurvey.id}"]`).count(), 1);
    await page.locator('[data-social="follow"]', { hasText: "Seguir" }).click();
    await page.locator('[data-social="unfollow"]', { hasText: "Seguindo" }).waitFor();
    assert.equal(server.follows.get(`${BIA}>${ANA}`), "accepted");
    assert.match(await page.locator(".sp-stats").innerText(), /1\s*seguidores/);
    await page.locator('[data-social="unfollow"]').click();
    await page.locator('[data-social="follow"]', { hasText: "Seguir" }).waitFor();
    assert.equal(server.follows.has(`${BIA}>${ANA}`), false);

    // O privado: só o cabeçalho, sem abas nem grade.
    await go(page, `./?u=${CAIO}`);
    await profileReady(page);
    assert.equal(await page.locator(".sp-locked").count(), 1);
    assert.equal(await page.locator(".sp-tabs, .sp-grid").count(), 0);
    assert.equal(await page.locator(".sp-lock").count(), 1);
    assert.match(await page.locator(".sp-stat").first().innerText(), /—|pesquisas/);
    await page.locator('[data-social="follow"]').click();
    await page.locator('[data-social="unfollow"]', { hasText: "Solicitado" }).waitFor();
    assert.equal(server.follows.get(`${BIA}>${CAIO}`), "requested");
    assert.equal(await page.locator(".sp-grid").count(), 0, "pedido não abre o perfil");
    assert.equal(await noSideScroll(page), true);

    // A pesquisa do privado, sem seguir: a tela diz que a conta é privada.
    const caioSurvey = [...server.surveys.values()].find((survey) => survey.owner === CAIO);
    await go(page, `./?c=${caioSurvey.id}`);
    await page.locator("#ps-title", { hasText: "Esta conta é privada." }).waitFor();

    // perfil.html com conta: o perfil social.
    await go(page, `./perfil.html?u=${ANA}`);
    await page.waitForURL(at(`./?u=${ANA}`));
    await profileReady(page);
  });

  await scenario("buscar: sugestões com Seguir, a busca por nome mostra os perfis; atividade: aceitar e recusar pedidos, os avisos e Ver mais", async () => {
    const { server, bia } = world();
    server.profiles.get(BIA).private = true;
    server.follow(DUDA, BIA, "requested");
    server.follow(CAIO, BIA, "requested");
    const now = Date.now();
    server.activity.set(BIA, [
      { kind: "follow", actor: { handle: ANA, avatarUrl: null }, survey: null, at: new Date(now - 60000).toISOString() },
      { kind: "answer", actor: null, survey: { id: randomUUID(), title: "Minha pesquisa" }, at: new Date(now - 120000).toISOString() },
      { kind: "new_survey", actor: { handle: ANA, avatarUrl: null }, survey: { id: randomUUID(), title: "Capas" }, at: new Date(now - 180000).toISOString() },
      { kind: "follow_accepted", actor: { handle: CAIO, avatarUrl: null }, survey: null, at: new Date(now - 240000).toISOString() },
    ]);
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), "./?v=buscar");
    await page.locator("#sp-search").waitFor();
    await page.locator(".sp-people .sp-person").first().waitFor();
    const suggested = await page.locator(".sp-people .sp-person b").allInnerTexts();
    assert.deepEqual(suggested.sort(), [`@${ANA}`, `@${DUDA}`].sort(), "sugestões: os públicos que ela não segue");
    await page.locator(`[data-social="follow"][data-handle="${ANA}"]`).click();
    await page.locator(`[data-social="unfollow"][data-handle="${ANA}"]`).waitFor();
    assert.equal(server.follows.get(`${BIA}>${ANA}`), "accepted");
    await page.locator("#sp-search").fill("ca");
    await page.locator(".sp-people .sp-person b", { hasText: `@${CAIO}` }).waitFor();
    assert.equal(await page.locator(".sp-people .sp-person").count(), 1);
    assert.equal(await page.locator(".sp-people .sp-person .sp-lock").count(), 1);
    await page.locator("#sp-search").fill("zz");
    await page.locator(".sp-empty", { hasText: "Nenhum perfil" }).waitFor();
    await page.locator("#sp-search").fill("Ana");
    await page.locator(".sp-people .sp-person b", { hasText: `@${ANA}` }).waitFor();
    await page.locator(".sp-people .sp-person a").first().click();
    await page.waitForURL(at(`./?u=${ANA}`));
    await profileReady(page);
    assert.equal(await noSideScroll(page), true);

    // Atividade.
    await page.locator("nav.pm-tabbar a", { hasText: "Atividade" }).click();
    await page.locator("#sp-requests").waitFor();
    assert.equal(await page.locator('[data-social="accept"]').count(), 2);
    await page.locator(`[data-social="accept"][data-handle="${DUDA}"]`).click();
    await page.waitForFunction((handle) => !document.querySelector(`[data-social="accept"][data-handle="${handle}"]`), DUDA);
    assert.equal(server.follows.get(`${DUDA}>${BIA}`), "accepted");
    await page.locator(`[data-social="decline"][data-handle="${CAIO}"]`).click();
    await page.waitForFunction(() => !document.querySelector("#sp-requests"));
    assert.equal(server.follows.has(`${CAIO}>${BIA}`), false);
    const lines = await page.locator(".sp-activity").allInnerTexts();
    assert.equal(lines.length, 3);
    assert.match(lines[0], /@ana_fotos começou a seguir você/);
    assert.match(lines[1], /Uma pessoa respondeu a “Minha pesquisa”/);
    assert.match(lines[2], /@ana_fotos criou “Capas”/);
    await page.locator('[data-social="activity-more"]').click();
    await page.locator(".sp-activity", { hasText: "aceitou o seu pedido" }).waitFor();
    assert.equal(await page.locator(".sp-activity").count(), 4);
    assert.equal(await page.locator('[data-social="activity-more"]').count(), 0);
    assert.equal(await noSideScroll(page), true);
    await clearOfTabBar(page, ".sp-activity", "atividade");
  });

  await scenario("denunciar: o motivo é escolhido numa lista; a denúncia vai com o motivo e a tela agradece", async () => {
    const { server, bia, anaSurvey } = world();
    const page = await open(await newContext(server, { key: bia, width: 360, height: 640 }), `./?c=${anaSurvey.id}`);
    await page.locator("#ps-action:not([disabled])").waitFor({ timeout: 15000 });
    await page.locator('[data-social="report"]').click();
    await page.locator("dialog.sp-sheet[open]").waitFor();
    assert.deepEqual(await page.locator("dialog.sp-sheet [data-report]:not([data-report=close])").evaluateAll((buttons) => buttons.map((button) => button.dataset.report)), [...REPORT_REASONS]);
    await page.locator('dialog.sp-sheet [data-report="close"]').click();
    assert.equal(server.reports.length, 0, "cancelar não denuncia");
    await page.locator('[data-social="report"]').click();
    await page.locator('dialog.sp-sheet [data-report="spam"]').click();
    await page.locator("dialog.sp-sheet", { hasText: "Denúncia enviada" }).waitFor();
    assert.deepEqual(server.reports, [{ id: anaSurvey.id, by: BIA, reason: "spam" }]);
    const sheet = await page.locator("dialog.sp-sheet").boundingBox();
    assert.ok(sheet.x >= 0 && sheet.x + sheet.width <= 360.5, "a folha cabe na largura");
    await page.locator('dialog.sp-sheet [data-report="close"]').click();
    assert.equal(await page.locator("dialog.sp-sheet[open]").count(), 0);
  });

  // --- Reconhecimento de quem cria (ICM 90, #382, decisão 0019) ---

  await scenario("perfil com respostas (ICM 90): quatro números para quem tem pesquisa criada no ar, no próprio perfil e no público; três para quem não criou, no perfil fechado e com o servidor de antes; cabe em 360×640 e 390×844", async () => {
    for (const [width, height] of RECOGNITION_VIEWPORTS) {
      const label = `${width}×${height}`;
      const { server, bia, anaSurvey } = world();
      server.follow(BIA, ANA);
      server.follow(DUDA, BIA);
      const older = server.seedSurvey(BIA, "Mais antiga", 4, { minutesAgo: 300 });
      const newer = server.seedSurvey(BIA, "Mais nova", 4, { minutesAgo: 5 });
      const removed = server.seedSurvey(BIA, "Fora do ar", 4, { minutesAgo: 900 });
      removed.status = "removed";
      const closed = server.seedSurvey(CAIO, "Privada", 4);
      server.extraPeople.set(older.id, crowd(older, 1200));
      server.extraPeople.set(newer.id, crowd(newer, 34));
      // A tirada do ar não conta, e a resposta da própria Bia também não.
      server.extraPeople.set(removed.id, crowd(removed, 50));
      server.rounds.set(`${newer.id}:${bia}`, [{ round: 1, shownIds: newer.photoIds, response: { answerId: randomUUID(), pickIds: [newer.photoIds[0], newer.photoIds[2]], championId: "", superIds: [], respondedAt: new Date().toISOString() } }]);
      server.extraPeople.set(anaSurvey.id, crowd(anaSurvey, 7));
      server.extraPeople.set(closed.id, crowd(closed, 9));
      const page = await open(await newContext(server, { key: bia, width, height }), "./?v=perfil");
      await profileReady(page);
      // 3 criadas (a dona vê a tirada do ar); 1.200 + 34 respostas nas duas que estão no ar.
      assert.deepEqual(await statsOf(page), ["3 pesquisas", "1.234 respostas", "1 seguidores", "1 seguindo"], label);
      await fourStatsFit(page, `${label}, o próprio perfil`, width);
      await photosLoaded(page, ".sp-grid img[data-photo]");
      await shot(page, `90-perfil-${width}x${height}`);
      // Com uma fonte mais larga (a do Linux é mais larga que a do macOS), os
      // quatro números seguem dentro da tela: o rótulo que não couber corta
      // com reticências em vez de empurrar a tela para o lado.
      const cutLabels = async () => {
        const cut = await page.locator(".sp-stats--four .sp-stat small").evaluateAll((labels) => labels.filter((node) => node.scrollWidth > node.clientWidth).map((node) => node.textContent));
        return cut.length ? `cortados (${cut.join(", ")})` : "inteiros";
      };
      const plain = await cutLabels();
      const wide = await page.addStyleTag({ content: '.ps-shell, .ps-shell * { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
      await fourStatsFit(page, `${label}, o próprio perfil com fonte larga`, width);
      console.log(`  ${label}: rótulos dos quatro números ${plain}; com fonte larga, ${await cutLabels()}`);
      await wide.evaluate((node) => node.remove());
      // O perfil público de quem criou também mostra "respostas".
      await go(page, `./?u=${ANA}`);
      await profileReady(page);
      assert.deepEqual(await statsOf(page), ["1 pesquisas", "7 respostas", "1 seguidores", "0 seguindo"], label);
      await fourStatsFit(page, `${label}, o perfil de outra pessoa`, width);
      // Quem não criou pesquisa fica com os três números de sempre.
      await go(page, `./?u=${DUDA}`);
      await profileReady(page);
      assert.deepEqual(await statsOf(page), ["0 pesquisas", "0 seguidores", "1 seguindo"], label);
      assert.equal(await page.locator(".sp-stats--four, .sp-profile-head--four").count(), 0);
      assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);
      // O perfil privado fechado: só o cabeçalho, sem o número de respostas.
      await go(page, `./?u=${CAIO}`);
      await profileReady(page);
      assert.deepEqual(await statsOf(page), ["– pesquisas", "0 seguidores", "0 seguindo"], label);
      // O aplicativo novo com o servidor de antes (sem `responses`): três números, sem quebrar.
      server.legacy = true;
      await go(page, "./?v=perfil");
      await profileReady(page);
      assert.deepEqual(await statsOf(page), ["3 pesquisas", "1 seguidores", "1 seguindo"], `${label}, servidor de antes`);
      assert.equal(await page.locator(".sp-stats--four").count(), 0);
      await page.locator(".sp-grid").waitFor();
    }
  });

  await scenario("marco na atividade (ICM 90): a pesquisa chega a 5 respostas e a linha do marco aparece acima do aviso que completou o número, com a ligação para a pesquisa; com 4 não há marco; cabe em 360×640 e 390×844", async () => {
    for (const [width, height] of RECOGNITION_VIEWPORTS) {
      const label = `${width}×${height}`;
      const { server, bia } = world();
      const mine = server.seedSurvey(BIA, "Qual foto vai para a capa do álbum?", 4, { minutesAgo: 600 });
      const now = Date.now();
      const minutes = (count) => new Date(now - count * 60000).toISOString();
      const answerOf = (count, handle) => ({ kind: "answer", actor: handle ? { handle, avatarUrl: null } : null, survey: { id: mine.id, title: mine.title }, at: minutes(count) });
      // Dois avisos mais novos, depois os cinco avisos de resposta: o quinto chegou há 4 minutos.
      server.activity.set(BIA, [
        { kind: "follow", actor: { handle: DUDA, avatarUrl: null }, survey: null, at: minutes(1) },
        { kind: "follow_accepted", actor: { handle: CAIO, avatarUrl: null }, survey: null, at: minutes(2) },
        answerOf(4, ANA),
        answerOf(30, null),
        answerOf(60, DUDA),
        answerOf(90, null),
        answerOf(120, CAIO),
      ]);
      const page = await open(await newContext(server, { key: bia, width, height }), "./?v=atividade");
      await page.locator(".sp-activity").first().waitFor();
      await page.evaluate(() => { window.__mesmaPagina = true; });
      // A página de 3 itens não separa o marco do aviso da mesma hora: vêm os quatro.
      const lines = (await page.locator(".sp-activity").allInnerTexts()).map((line) => line.trim());
      assert.equal(lines.length, 4, label);
      assert.match(lines[0], /@duda_segue começou a seguir você/);
      assert.match(lines[2], /^Sua pesquisa “Qual foto vai para a capa do álbum\?” chegou a 5 respostas\.\s+4 min$/);
      assert.match(lines[3], /@ana_fotos respondeu a “Qual foto vai para a capa do álbum\?”/);
      const marks = page.locator('.sp-activity[data-kind="milestone"]');
      assert.equal(await marks.count(), 1);
      assert.equal(await marks.locator("a").getAttribute("href"), `./?c=${mine.id}`);
      assert.equal(await marks.locator(".sp-avatar--mark svg").count(), 1, "o marco tem o sinal dele no lugar da foto");
      assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);
      await shot(page, `90-atividade-${width}x${height}`);
      // Ver mais: os avisos mais antigos, sem repetir o marco.
      await page.locator('[data-social="activity-more"]').click();
      await page.waitForFunction(() => document.querySelectorAll(".sp-activity").length === 7);
      await page.locator('[data-social="activity-more"]').click();
      await page.waitForFunction(() => document.querySelectorAll(".sp-activity").length === 8);
      assert.equal(await page.locator('[data-social="activity-more"]').count(), 0);
      assert.equal(await marks.count(), 1);
      assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);
      await clearOfTabBar(page, ".sp-activity", `${label} atividade`);
      // O toque no marco abre a página da pesquisa, sem recarregar.
      await marks.locator("a").click();
      await page.waitForURL(at(`./?c=${mine.id}`));
      await waitStep(page, "Insights");
      assert.equal(await page.evaluate(() => window.__mesmaPagina), true);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
      // Com quatro avisos de resposta ainda não há marco; e o servidor de antes nunca manda um.
      server.activity.set(BIA, server.activity.get(BIA).slice(0, -1));
      await go(page, "./?v=atividade");
      await page.locator(".sp-activity").first().waitFor();
      assert.equal(await page.locator('.sp-activity[data-kind="milestone"]').count(), 0, "com 4 respostas não há marco");
      assert.equal(await page.locator(".sp-activity").count(), 3);
    }
  });

  await scenario("página de quem criou (ICM 90): +N nas últimas 24 horas, quantas vieram pela faixa A seguir, quanto falta para o próximo marco e os superlikes ao lado dos pontos; o Compartilhar segue no fim; com o servidor de antes a página fica como era; cabe em 360×640 e 390×844", async () => {
    for (const [width, height] of RECOGNITION_VIEWPORTS) {
      const label = `${width}×${height}`;
      const { server, bia } = world();
      const mine = server.seedSurvey(BIA, "Qual capa fica melhor?", 8, { minutesAgo: 3000 });
      const definition = createdPhotoSurvey({ id: mine.id, title: mine.title, photoIds: mine.photoIds });
      // Sete pessoas, da mais antiga para a mais nova: quatro há mais de 24 horas, três hoje.
      const hours = [40, 36, 30, 26, 5, 3, 1];
      const people = crowd(mine, hours.length, (index) => hours[index]);
      server.extraPeople.set(mine.id, people);
      // Ana tocou duas vezes e Duda uma, na faixa "A seguir"; o toque da própria Bia não conta.
      for (const by of [ANA, ANA, DUDA, BIA]) server.taps.push({ by, fromSurveyId: PHOTO_SURVEYS[0].id, toSurveyId: mine.id, shownIds: [mine.id], position: 0 });
      const expected = creatorInsights(definition, people, { now: Date.now(), fromSuggestions: 2 });
      assert.deepEqual([expected.people, expected.rankedPeople, expected.last24h, expected.nextMilestone], [7, 5, 3, 10]);
      // Nas cinco primeiras pessoas, a primeira foto levou 3 superlikes e a segunda 2.
      assert.deepEqual(expected.ranking.filter((row) => row.superLikes).map((row) => [row.cardId, row.superLikes]).sort(), [[mine.photoIds[0], 3], [mine.photoIds[1], 2]].sort());
      const page = await open(await newContext(server, { key: bia, width, height }), `./?c=${mine.id}`);
      await waitStep(page, "Insights");
      await page.locator(".sp-rank li").first().waitFor();
      assert.match(await page.locator(".sp-insights").innerText(), /7\s*pessoas responderam/);
      assert.deepEqual(await page.locator(".sp-facts li").allInnerTexts(), ["+3 nas últimas 24 horas", "2 vieram pela faixa A seguir", "Faltam 3 para 10 respostas."], label);
      // A ordem: em cada foto os pontos e, quando há, os superlikes ao lado.
      const rows = () => page.locator(".sp-rank li").evaluateAll((items) => items.map((item) => ({
        cardId: item.querySelector("img").dataset.photo,
        points: item.querySelector(".sp-rank-score b").textContent,
        supers: item.querySelector(".sp-rank-super")?.textContent || "",
      })));
      const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;
      assert.deepEqual(await rows(), expected.ranking.map((row) => ({ cardId: row.cardId, points: plural(row.points, "ponto", "pontos"), supers: row.superLikes ? plural(row.superLikes, "superlike", "superlikes") : "" })), label);
      assert.equal(await page.locator(".sp-rank-super").count(), 2);
      const beside = await page.locator(".sp-rank-super").first().evaluate((node) => {
        const points = node.parentElement.querySelector("b").getBoundingClientRect();
        const box = node.getBoundingClientRect();
        return box.left >= points.right && box.top < points.bottom && box.bottom > points.top;
      });
      assert.equal(beside, true, `${label}: o superlike fica ao lado dos pontos`);
      // Numa visita comum não há aviso de publicada nem convite: o "Compartilhar" segue no fim, e "Responder" é o botão principal.
      assert.equal(await page.locator(".ps-done-note, .sp-invite").count(), 0);
      assert.equal(await page.locator('[data-social="share-created"]').count(), 1);
      assert.equal(await page.locator('[data-social="share-created"].sp-btn--primary').count(), 0);
      assert.deepEqual(await page.locator(".sp-actions").nth(1).locator("a, button").allInnerTexts(), ["Fixar no perfil", "Compartilhar"]);
      assert.equal(await page.locator("#sp-answer.sp-btn--primary").count(), 1);
      await photosLoaded(page, ".sp-rank img[data-photo]");
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
      assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);
      await shot(page, `90-pesquisa-${width}x${height}`);
      await clearOfTabBar(page, '[data-social="delete"]', `${label} insights`);

      // A pesquisa tirada do ar: as contagens ficam, sem o que falta para o marco (ninguém mais responde).
      mine.status = "removed";
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator(".sp-rank li").first().waitFor();
      assert.deepEqual(await page.locator(".sp-facts li").allInnerTexts(), ["+3 nas últimas 24 horas", "2 vieram pela faixa A seguir"]);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
      mine.status = "active";

      // O aplicativo novo com o servidor de antes: sem linha nova e sem superlike, e a ordem como era.
      server.legacy = true;
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator(".sp-rank li").first().waitFor();
      assert.equal(await page.locator(".sp-facts, .sp-rank-super").count(), 0, `${label}, servidor de antes`);
      assert.deepEqual((await rows()).map((row) => [row.cardId, row.points]), expected.ranking.map((row) => [row.cardId, plural(row.points, "ponto", "pontos")]));
      assert.match(await page.locator(".sp-insights").innerText(), /7\s*pessoas responderam/);
      assert.equal(await noSideScroll(page), true);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
    }
  });

  await scenario("convite para compartilhar (ICM 90): logo depois de publicar o Compartilhar fica junto do aviso, como ação principal, e compartilha o link; noutra visita, enquanto ninguém respondeu, o convite continua, sem o aviso; com uma resposta a página volta ao de sempre; sem convite com o perfil desligado, com a pesquisa fora do ar e quando a contagem não chega; cabe em 360×640 e 390×844", async () => {
    /** Cria uma pesquisa pela tela, com quatro fotos pequenas, e espera a página de quem criou. */
    const publish = async (page, title) => {
      await page.locator("#sp-create").waitFor();
      await page.locator("#sp-title").fill(title);
      await page.locator("#sp-files").setInputFiles([0, 1, 2, 3].map((index) => ({ name: `foto-${index}.png`, mimeType: "image/png", buffer: png(120, 160, COLORS[index]) })));
      await page.waitForFunction(() => document.querySelectorAll('.sp-pick[data-status="reducing"]').length === 0 && document.querySelectorAll(".sp-pick:not(.sp-pick--add)").length === 4, null, { timeout: 20000 });
      await page.locator("#sp-publish").click();
      await page.waitForURL(/\?c=[0-9a-f-]{36}$/, { timeout: 20000 });
      await waitStep(page, "Insights");
      await page.locator("#sp-insights-wait").waitFor();
      return new URL(page.url()).searchParams.get("c");
    };
    /** Anota na página o que o aparelho compartilha (o navegador de teste não abre a folha de compartilhar). */
    const spyShare = (context) => context.addInitScript(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: async (data) => { window.__compartilhado = [...(window.__compartilhado || []), data]; } });
    });
    const shared = (page) => page.evaluate(() => window.__compartilhado || []);
    /** A página de quem criou depois de recarregar, já com a contagem e o perfil lidos. */
    const revisit = async (page) => {
      await page.reload({ waitUntil: "domcontentloaded" });
      await waitStep(page, "Insights");
      await page.locator(".sp-insights").waitFor();
      await page.locator('[data-social="pin-created"]').waitFor();
    };
    /** Os botões do fim da página, na linha do "Fixar no perfil". */
    const endButtons = (page) => page.locator('[data-social="pin-created"]').locator("..").locator("a, button").allInnerTexts();
    const primary = (page) => page.locator(".sp-main .sp-btn--primary").allInnerTexts();

    for (const [width, height] of RECOGNITION_VIEWPORTS) {
      const label = `${width}×${height}`;
      const { server, bia } = world();
      const context = await newContext(server, { key: bia, width, height });
      await spyShare(context);
      const page = await open(context, "./?v=criar");
      const id = await publish(page, "Qual capa fica melhor?");
      const link = { title: "PoliMatch", text: "Qual capa fica melhor?", url: `https://polimatch.com.br/?c=${id}` };
      // O aviso, e logo abaixo dele o convite com o "Compartilhar" principal.
      assert.match(await page.locator(".ps-done-note").innerText(), /Pesquisa publicada/);
      assert.equal(await page.locator(".ps-done-note").evaluate((note) => note.nextElementSibling?.className), "sp-invite", `${label}: o convite fica junto do aviso`);
      assert.equal(await page.locator(".sp-invite-text").innerText(), "Mande para quem você quer que responda.");
      const share = page.locator('[data-social="share-created"]');
      assert.equal(await share.count(), 1, "um só Compartilhar na página");
      assert.equal(await page.locator('.sp-invite [data-social="share-created"].sp-btn--primary').count(), 1);
      assert.equal(await share.innerText(), "Compartilhar");
      // É a ação principal: o único botão escuro da página, e vem antes de "Responder".
      assert.deepEqual(await primary(page), ["Compartilhar"]);
      assert.equal(await page.locator("#sp-answer").count(), 1);
      const order = await page.evaluate(() => {
        const note = document.querySelector(".ps-done-note").getBoundingClientRect();
        const button = document.querySelector('[data-social="share-created"]').getBoundingClientRect();
        const answer = document.querySelector("#sp-answer").getBoundingClientRect();
        return note.bottom <= button.top && button.bottom <= answer.top;
      });
      assert.equal(order, true, `${label}: aviso, Compartilhar, Responder`);
      // Com zero pessoas não há a linha de quanto falta para o marco: o aviso do ranking já diz que são 5.
      assert.equal(await page.locator(".sp-facts").count(), 0, `${label}: sem "Faltam 5 para 5 respostas."`);
      assert.match(await page.locator("#sp-insights-wait").innerText(), /quando 5 pessoas responderem\./);
      // Depois que o perfil carrega: "Fixar no perfil" fica no fim, sem um segundo "Compartilhar".
      await page.locator('[data-social="pin-created"]').waitFor();
      assert.equal(await share.count(), 1);
      assert.deepEqual(await endButtons(page), ["Fixar no perfil"]);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
      assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);
      await shot(page, `90-publicada-${width}x${height}`);
      // O que é compartilhado é o link da pesquisa.
      await share.click();
      await page.waitForFunction(() => (window.__compartilhado || []).length === 1);
      assert.deepEqual(await shared(page), [link]);
      await clearOfTabBar(page, '[data-social="delete"]', `${label} publicada`);

      // Outra visita (a página recarregada), e ninguém respondeu ainda: o aviso de
      // publicada some e o convite continua, no alto, com o "Compartilhar" principal.
      await revisit(page);
      await page.locator(".sp-invite").waitFor();
      assert.equal(await page.locator(".ps-done-note").count(), 0, `${label}: o aviso é só logo depois de publicar`);
      assert.equal(await page.locator("#ps-title").evaluate((title) => title.nextElementSibling?.className), "sp-invite", `${label}: o convite vem logo depois do título`);
      assert.equal(await page.locator(".sp-invite-text").innerText(), "Mande para quem você quer que responda.");
      assert.equal(await share.count(), 1, "um só Compartilhar na página");
      assert.deepEqual(await primary(page), ["Compartilhar"]);
      assert.equal(await page.locator("#sp-answer").count(), 1);
      assert.deepEqual(await endButtons(page), ["Fixar no perfil"]);
      assert.match(await page.locator(".sp-insights").innerText(), /0\s*pessoas responderam/);
      assert.equal(await page.locator(".sp-facts").count(), 0);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
      assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);
      await shot(page, `90-sem-respostas-${width}x${height}`);
      await share.click();
      await page.waitForFunction(() => (window.__compartilhado || []).length === 1);
      assert.deepEqual(await shared(page), [link]);
      await clearOfTabBar(page, '[data-social="delete"]', `${label} sem respostas`);

      // A leitura dos insights falha: a tela mostra zeros, mas não se sabe se alguém respondeu. Sem convite.
      server.insightsDown = true;
      await revisit(page);
      assert.match(await page.locator("#sp-notice").innerText(), /insights/);
      assert.equal(await page.locator(".ps-done-note, .sp-invite").count(), 0, `${label}: sem a contagem, não há convite`);
      assert.deepEqual(await primary(page), ["Responder"]);
      assert.deepEqual(await endButtons(page), ["Fixar no perfil", "Compartilhar"]);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
      server.insightsDown = false;

      // Uma pessoa respondeu: a página volta ao de sempre, com "Responder" principal e o
      // "Compartilhar" no fim; e a linha de quanto falta para o marco aparece.
      const survey = server.surveys.get(id);
      server.extraPeople.set(id, crowd(survey, 1, () => 1));
      await revisit(page);
      assert.match(await page.locator(".sp-insights").innerText(), /1\s*pessoa respondeu/);
      assert.equal(await page.locator(".ps-done-note, .sp-invite").count(), 0);
      assert.equal(await share.count(), 1);
      assert.equal(await page.locator('[data-social="share-created"].sp-btn--primary').count(), 0);
      assert.deepEqual(await primary(page), ["Responder"]);
      assert.deepEqual(await endButtons(page), ["Fixar no perfil", "Compartilhar"]);
      assert.deepEqual(await page.locator(".sp-facts li").allInnerTexts(), ["+1 nas últimas 24 horas", "Faltam 4 para 5 respostas."], label);
      await share.click();
      await page.waitForFunction(() => (window.__compartilhado || []).length === 1);
      assert.deepEqual(await shared(page), [link]);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
      assert.equal(await noSideScroll(page), true, `${label}: rola para o lado`);

      // A equipe tira a pesquisa do ar, e ela volta a não ter resposta: sem convite (ninguém abre o link).
      server.extraPeople.delete(id);
      survey.status = "removed";
      await page.reload({ waitUntil: "domcontentloaded" });
      await waitStep(page, "Insights");
      await page.locator(".sp-insights").waitFor();
      await page.locator(".sp-callout", { hasText: "tirou esta pesquisa do ar" }).waitFor();
      assert.match(await page.locator(".sp-insights").innerText(), /0\s*pessoas responderam/);
      assert.equal(await page.locator(".sp-invite").count(), 0, `${label}: fora do ar, sem convite`);
      assert.equal(await share.count(), 0);
      await photosLoaded(page, ".sp-grid--photos img[data-photo]");
    }

    // Perfil desligado: ninguém abre o link, então o aviso de publicada vem sem o convite,
    // e ele também não aparece nas outras visitas, mesmo sem nenhuma resposta.
    const server = createServer();
    const eva = server.account("e", "eva_desligada", { enabled: false });
    const context = await newContext(server, { key: eva, width: 360, height: 640 });
    await spyShare(context);
    const page = await open(context, "./?v=criar");
    await publish(page, "Com o perfil desligado");
    await page.locator(".sp-callout", { hasText: "Seu perfil está desligado" }).waitFor();
    assert.match(await page.locator(".ps-done-note").innerText(), /Pesquisa publicada/);
    assert.equal(await page.locator(".sp-invite").count(), 0);
    assert.equal(await page.locator('[data-social="share-created"]').count(), 1);
    assert.equal(await page.locator('[data-social="share-created"].sp-btn--primary').count(), 0);
    assert.deepEqual(await primary(page), ["Responder"]);
    assert.equal(await noSideScroll(page), true);
    await photosLoaded(page, ".sp-grid--photos img[data-photo]");
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitStep(page, "Insights");
    await page.locator(".sp-insights").waitFor();
    await page.locator(".sp-callout", { hasText: "Seu perfil está desligado" }).waitFor();
    assert.match(await page.locator(".sp-insights").innerText(), /0\s*pessoas responderam/);
    assert.equal(await page.locator(".ps-done-note, .sp-invite").count(), 0);
    assert.deepEqual(await primary(page), ["Responder"]);
    assert.equal(await page.locator('[data-social="share-created"]').count(), 1);
    await photosLoaded(page, ".sp-grid--photos img[data-photo]");
  });

  await scenario("tudo cabe em 360×640 e 320×568: nenhuma tela social rola para o lado e o rodapé fica preso ao pé", async () => {
    for (const [width, height] of [[360, 640], [320, 568]]) {
      const { server, bia, anaSurvey } = world();
      server.follow(BIA, ANA);
      server.marks.set(BIA, PHOTO_SURVEYS.map((survey) => ({ surveyId: survey.id, cardId: survey.cardIds[0] })));
      // Bia e Ana criaram pesquisa: os dois perfis têm quatro números, com milhar (ICM 90, #382).
      const mine = server.seedSurvey(BIA, "Minha pesquisa", 8, { minutesAgo: 200 });
      server.extraPeople.set(mine.id, crowd(mine, 1234));
      server.extraPeople.set(anaSurvey.id, crowd(anaSurvey, 1000));
      const page = await open(await newContext(server, { key: bia, width, height }));
      await waitStep(page, "Pesquisas");
      for (const [path, ready] of [["", ".sp-post"], ["?v=buscar", ".sp-person"], ["?v=criar", "#sp-create"], ["?v=atividade", ".sp-main--activity #ps-title"], ["?v=perfil", ".sp-stats--four"], [`?u=${ANA}`, ".sp-stats--four"], [`?c=${mine.id}`, ".sp-rank li"], [`?c=${anaSurvey.id}`, "#ps-action:not([disabled])"]]) {
        await go(page, `./${path}`);
        await page.locator(ready).first().waitFor({ timeout: 15000 });
        assert.equal(await noSideScroll(page), true, `${width}×${height} ${path || "início"}: rola para o lado`);
        const bar = await page.locator("nav.pm-tabbar").boundingBox();
        assert.ok(Math.abs(bar.y + bar.height - height) <= 0.5 && bar.width >= width - 0.5, `${width}×${height} ${path}: o rodapé preso ao pé`);
        const narrow = await page.locator("nav.pm-tabbar a").evaluateAll((links) => links.every((link) => link.getBoundingClientRect().height >= 44));
        assert.equal(narrow, true, `${width}×${height}: botões do rodapé com 44 px`);
      }
    }
  });

  assert.deepEqual(pageErrors, [], `erros de página: ${pageErrors.join(" | ")}`);
  assert.deepEqual(productionRequests, [], "nenhum pedido ao site de verdade");
  if (only && results.length === 0) throw new Error(`POLIMATCH_E2E_ONLY="${only}" não casa com nenhum cenário.`);
  console.log(JSON.stringify({ suite: "social", browser: browserName, scenarios: results.length }));
} finally {
  await Promise.all(contexts.map((context) => context.close().catch(() => {})));
  await browser.close();
}

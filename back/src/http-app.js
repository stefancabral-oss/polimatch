import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import cors from "cors";
import express from "express";
import { AGGREGATE_PUBLIC_COPY_POLICY } from "../../shared/aggregate-publication-copy.js";
import {
  aggregatePublicationAuthorityFromEnvironment,
  isAggregatePublicationAuthority,
  projectVoteResponseV2,
} from "./aggregate-publication.js";
import { PRODUCTION_CANDIDATE_REGISTRY } from "./candidates.js";
import { candidatePublicPayload } from "./editorial-gate.js";
import { EMBEDDED_RELEASE_REVISION } from "./release-identity.js";
import { DAILY_SESSION_RULESET } from "./daily-session.js";
import { cpfPseudonym } from "./registration-store.js";
import { isPhotoSurveyNext, isPhotoSurveyRound } from "./photo-survey-store.js";
import { isCityOfState } from "../../shared/municipios.js";
import { validateRegistration, validateRegistrationUpdate } from "../../shared/registration.js";
import { SOCIAL_PHOTO_MAX_BYTES, SOCIAL_PHOTO_TYPES } from "../../shared/social.js";
import { isTransientDatabaseError } from "./database-resilience.js";
import { CLIENT_ERROR_MAX_BYTES, createClientErrorLimiter, normalizeClientErrorReport } from "./client-error-report.js";
import { createLogger } from "./logger.js";
import { PANEL_LIMITS, createPanelAccess } from "./panel-access.js";

const WITHHELD_COPY = AGGREGATE_PUBLIC_COPY_POLICY.withheld.copy;

const PRODUCTION_ORIGINS = ["https://polimatch.com.br"];
// Os apps de iPhone e Android ([ICM 92] #386, decisão 0020) abrem o site
// embutido nas origens padrão do Capacitor. Elas valem sempre, também em
// produção e com APP_ORIGINS definida, e só com o texto exato: outra porta,
// outro host ou http:// continuam recusados. A sessão vai no cabeçalho
// Authorization, não em cookie, então aceitar estas origens não dá a uma
// página nada que ela não tenha sem elas.
export const NATIVE_APP_ORIGINS = Object.freeze(["capacitor://localhost", "https://localhost"]);
const LOCAL_ORIGIN_PATTERN = /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/;

export function configuredAppOrigins(value) {
  return new Set(String(value || PRODUCTION_ORIGINS.join(","))
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean));
}

export function isAllowedBrowserOrigin(origin, origins, { production = false } = {}) {
  if (!origin) return true;
  return origins.has(origin) || NATIVE_APP_ORIGINS.includes(origin) || (!production && LOCAL_ORIGIN_PATTERN.test(origin));
}

function embeddedIpv4Hextets(value) {
  const bytes = value.split(".").map(Number);
  if (bytes.length !== 4 || bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)) return [];
  return [((bytes[0] << 8) | bytes[1]).toString(16), ((bytes[2] << 8) | bytes[3]).toString(16)];
}

export function normalizedNetworkIdentity(address) {
  let value = String(address || "").trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (value.startsWith("::ffff:") && isIP(value.slice(7)) === 4) value = value.slice(7);
  if (isIP(value) === 4) return `ipv4:${value}`;
  if (isIP(value) !== 6) return "unknown";

  const halves = value.split("::");
  const parseHalf = (half) => (half ? half.split(":").flatMap((part) => part.includes(".") ? embeddedIpv4Hextets(part) : [part]) : []);
  const left = parseHalf(halves[0]);
  const right = parseHalf(halves[1]);
  const missing = Math.max(0, 8 - left.length - right.length);
  const expanded = halves.length === 2 ? [...left, ...Array(missing).fill("0"), ...right] : left;
  if (expanded.length !== 8) return "unknown";
  const prefix = expanded.slice(0, 4).map((part) => part.padStart(4, "0")).join(":");
  return `ipv6:${prefix}::/64`;
}

export function networkPseudonym(address, secret) {
  if (!secret) throw new Error("VOTER_NETWORK_SECRET é obrigatório");
  return createHmac("sha256", secret).update(normalizedNetworkIdentity(address)).digest("hex");
}

function recoveryKeyFrom(req) {
  const match = /^Bearer\s+(.+)$/i.exec(String(req.get("authorization") || ""));
  return match?.[1] || "";
}

function requiredRecoveryKey(req) {
  const key = recoveryKeyFrom(req);
  if (key) return key;
  const error = new Error("sessão de jogador obrigatória");
  error.status = 401;
  error.code = "PLAYER_SESSION_REQUIRED";
  throw error;
}

function safeStatus(error) {
  const status = Number(error?.status);
  return Number.isInteger(status) && status >= 400 && status < 600 ? status : 500;
}

// Erros do body-parser chegam com `type`; o contrato público usa códigos
// estáveis e mensagens fixas, sem ecoar trechos do corpo recebido.
const BODY_PARSER_ERRORS = Object.freeze({
  "entity.parse.failed": { status: 400, code: "INVALID_JSON", message: "corpo JSON inválido" },
  "entity.too.large": { status: 413, code: "PAYLOAD_TOO_LARGE", message: "corpo da requisição grande demais" },
  "encoding.unsupported": { status: 415, code: "UNSUPPORTED_CONTENT_ENCODING", message: "codificação de corpo não suportada" },
  "charset.unsupported": { status: 415, code: "UNSUPPORTED_CHARSET", message: "charset não suportado" },
  "request.aborted": { status: 400, code: "REQUEST_ABORTED", message: "requisição interrompida" },
  "request.size.invalid": { status: 400, code: "INVALID_BODY_LENGTH", message: "tamanho do corpo inconsistente" },
});

function publicBodyParserError(error) {
  const mapped = BODY_PARSER_ERRORS[error?.type];
  if (!mapped || !Number.isInteger(Number(error?.status)) || Number(error.status) >= 500) return null;
  return Object.assign(new Error(mapped.message), { status: mapped.status, code: mapped.code });
}

// O cliente nunca comprime o corpo das requisições. Recusar qualquer
// Content-Encoding diferente de identity antes de ler o corpo evita
// descompressão de dados não autenticados.
function rejectsContentEncoding(req) {
  const encoding = req.get("content-encoding");
  if (encoding === undefined) return false;
  return String(encoding).trim().toLowerCase() !== "identity";
}

const DATABASE_RETRY_AFTER_SECONDS = 5;
const MAX_LOGGED_PATH_LENGTH = 120;
// Mantém o comportamento anterior quando nenhum logger é injetado: só avisos
// e falhas aparecem. O servidor injeta o logger completo, com uma linha por
// requisição.
const DEFAULT_LOGGER = createLogger({ level: "warn" });

function matchedRoute(req) {
  return req.route?.path ? `${req.baseUrl || ""}${req.route.path}` : null;
}

function requestLogEntry(req, res, startedAt, { aborted = false } = {}) {
  const route = matchedRoute(req);
  const entry = {
    event: "http_request",
    requestId: req.requestId,
    method: req.method,
    route,
    status: res.statusCode,
    ms: Math.round(Number(process.hrtime.bigint() - startedAt) / 1e5) / 10,
    code: res.locals.errorCode || null,
  };
  // Sem rota casada (404, corpo recusado antes do roteamento), o caminho
  // ajuda a diagnosticar clientes antigos. Nunca inclui query string.
  if (!route) entry.path = String(req.path || "").slice(0, MAX_LOGGED_PATH_LENGTH);
  if (aborted) entry.aborted = true;
  return entry;
}

export function createHttpApp({
  store,
  googleIdentity,
  candidateRegistry = PRODUCTION_CANDIDATE_REGISTRY,
  env = process.env,
  logger = DEFAULT_LOGGER,
  clock = () => new Date(),
  aggregatePublication,
  clientErrorLimiter = createClientErrorLimiter(),
  // Limite de pedidos do painel interno (ICM 89, #381): a mesma janela fixa
  // de um minuto dos relatos de erro, com a sessão que abre no lugar da rede.
  panelLimiter = createClientErrorLimiter({
    perNetworkPerMinute: PANEL_LIMITS.perReaderPerMinute,
    globalPerMinute: PANEL_LIMITS.globalPerMinute,
  }),
} = {}) {
  if (!store) throw new Error("store é obrigatório");
  if (!googleIdentity) throw new Error("googleIdentity é obrigatório");
  if (!candidateRegistry?.topics || !candidateRegistry?.candidates || typeof candidateRegistry.candidatesForTopic !== "function") {
    throw new Error("candidateRegistry é obrigatório");
  }

  const production = env.NODE_ENV === "production";
  const publicationAuthority = isAggregatePublicationAuthority(aggregatePublication)
    ? aggregatePublication
    : aggregatePublicationAuthorityFromEnvironment(env, { now: () => clock() });
  const voterNetworkSecret = String(env.VOTER_NETWORK_SECRET || (production ? "" : "polimatch-local-development-secret"));
  if (production && voterNetworkSecret.length < 32) {
    throw new Error("VOTER_NETWORK_SECRET de produção deve ter ao menos 32 caracteres");
  }
  const allowedOrigins = configuredAppOrigins(env.APP_ORIGINS);
  const proxyHopsValue = env.TRUST_PROXY_HOPS ?? (production ? undefined : "0");
  const configuredProxyHops = Number(proxyHopsValue);
  if (proxyHopsValue === undefined || !/^\d+$/.test(String(proxyHopsValue)) || !Number.isSafeInteger(configuredProxyHops)) {
    throw new Error("TRUST_PROXY_HOPS deve ser configurado explicitamente como inteiro não negativo");
  }

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", configuredProxyHops);
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.set("X-Request-Id", req.requestId);
    const startedAt = process.hrtime.bigint();
    // Guarda o `code` de qualquer resposta de erro em JSON para a linha de
    // log, inclusive as que não passam por sendError (origem, publicação).
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 400 && typeof body?.code === "string") res.locals.errorCode = body.code;
      return json(body);
    };
    // Uma linha JSON por requisição, só com campos explícitos: nada de IP,
    // cabeçalhos, query string ou corpo.
    let logged = false;
    const logRequest = (aborted) => {
      if (logged) return;
      logged = true;
      try {
        logger.info?.(requestLogEntry(req, res, startedAt, { aborted }));
      } catch {}
    };
    res.once("finish", () => logRequest(false));
    res.once("close", () => logRequest(!res.writableFinished));
    next();
  });
  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (isAllowedBrowserOrigin(origin, allowedOrigins, { production })) return next();
    return res.status(403).json({
      error: "origem não autorizada",
      code: "CORS_ORIGIN_DENIED",
      requestId: req.requestId,
    });
  });
  app.use(cors({
    origin(origin, callback) {
      callback(null, isAllowedBrowserOrigin(origin, allowedOrigins, { production }));
    },
  }));
  app.use((req, res, next) => {
    if (!rejectsContentEncoding(req)) return next();
    const error = new Error(BODY_PARSER_ERRORS["encoding.unsupported"].message);
    error.status = 415;
    error.code = "UNSUPPORTED_CONTENT_ENCODING";
    // O corpo não é lido; a conexão não deve ser reaproveitada com ele pendente.
    res.set("Connection", "close");
    return next(error);
  });
  // Relatos de erro do navegador chegam por sendBeacon como text/plain. A rota
  // fica antes do parser JSON geral para que o teto de 2 KB valha para
  // qualquer tipo de corpo.
  app.post("/api/client-errors", express.text({
    type: ["text/plain", "application/json"],
    limit: CLIENT_ERROR_MAX_BYTES,
    inflate: false,
  }), (req, res) => {
    try {
      if (!clientErrorLimiter.take(networkPseudonym(req.ip || req.socket?.remoteAddress, voterNetworkSecret))) {
        throw Object.assign(new Error("relatos de erro demais; tente mais tarde"), {
          status: 429,
          code: "CLIENT_ERROR_RATE_LIMITED",
          retryAfterSeconds: 60,
        });
      }
      logger.warn?.({ event: "client_error", requestId: req.requestId, ...normalizeClientErrorReport(req.body) });
      res.status(204).end();
    } catch (error) {
      sendError(req, res, error);
    }
  });
  app.use(express.json({ limit: "32kb", inflate: false }));

  function sendError(req, res, rawError) {
    const error = publicBodyParserError(rawError) || rawError;
    const transientDatabase = safeStatus(error) >= 500 && isTransientDatabaseError(error);
    const status = transientDatabase ? 503 : safeStatus(error);
    if (status >= 500) {
      logger.error?.({
        event: "request_failed",
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        status,
        errorCode: error?.code === undefined ? null : String(error.code),
        error: error?.stack || error?.message || String(error),
      });
      if (transientDatabase) {
        // Banco lento, travado ou reconectando: o cliente pode repetir.
        res.set("Retry-After", String(DATABASE_RETRY_AFTER_SECONDS));
        return res.status(503).json({
          error: "serviço temporariamente indisponível",
          code: "DATABASE_UNAVAILABLE",
          requestId: req.requestId,
        });
      }
      return res.status(status).json({ error: "erro interno", code: "INTERNAL_ERROR", requestId: req.requestId });
    }

    const body = { error: error?.message || "requisição inválida", requestId: req.requestId };
    if (error?.code) body.code = error.code;
    if (Object.hasOwn(error || {}, "current")) body.current = error.current;
    if (Number.isFinite(error?.retryAfterSeconds)) {
      body.retryAfterSeconds = error.retryAfterSeconds;
      res.set("Retry-After", String(error.retryAfterSeconds));
    }
    return res.status(status).json(body);
  }

  function noStore(res) {
    res.set("Cache-Control", "no-store");
    return res;
  }

  function requireAggregateScope(req, res, scope) {
    if (publicationAuthority.allows(scope)) return true;
    noStore(res).status(403).json({
      error: WITHHELD_COPY.apiError,
      code: "AGGREGATE_PUBLICATION_WITHHELD",
      scope,
      requestId: req.requestId,
    });
    return false;
  }

  app.get("/api/capabilities", (_req, res) => {
    noStore(res).json(publicationAuthority.capabilities());
  });

  app.get("/api/health", async (req, res) => {
    try {
      await store.health();
      noStore(res).json({
        ok: true,
        service: "polimatch-api",
        revision: EMBEDDED_RELEASE_REVISION || null,
        dailyRuleset: DAILY_SESSION_RULESET.id,
        photoRecovery: candidateRegistry.recovery || null,
        database: "postgresql",
        candidates: candidateRegistry.candidates.length,
        playableCandidates: candidateRegistry.topics.filter(({ active }) => active).reduce(
          (total, topic) => total + candidateRegistry.candidatesForTopic(topic.id).length,
          0,
        ),
        activeTopics: candidateRegistry.topics.filter(({ active }) => active).length,
        googleLogin: googleIdentity.configured,
      });
    } catch (error) {
      error.status = 503;
      sendError(req, res, error);
    }
  });

  app.get("/api/game-capabilities", (_req, res) => noStore(res).json({ version: 1, orderedChoices: true, pairs: true, discard: false, mirror: true, collection: env.COLLECTION_ENABLED !== "false" }));
  app.post("/api/pair-round", async (req, res) => {
    try { noStore(res).json(await store.pairRound(requiredRecoveryKey(req), String(req.body?.topicId || "eleicoes-2026"), req.body?.mode)); }
    catch (error) { sendError(req, res, error); }
  });
  app.post("/api/pair-vote", async (req, res) => {
    try { const result = await store.pairVote({ recoveryKey: requiredRecoveryKey(req), roundId: req.body?.roundId, winnerId: req.body?.winnerId, playerVersion: req.body?.playerVersion });
      noStore(res).json(projectVoteResponseV2(result, publicationAuthority)); }
    catch (error) { sendError(req, res, error); }
  });
  app.post("/api/round-discard", async (req, res) => {
    try { noStore(res).json(await store.discard({ recoveryKey: requiredRecoveryKey(req), roundId: req.body?.roundId, candidateId: req.body?.candidateId })); }
    catch (error) { sendError(req, res, error); }
  });
  app.post("/api/discard-offer", async (req, res) => {
    try { noStore(res).json(await store.offerDiscard(requiredRecoveryKey(req), req.body?.roundId)); }
    catch (error) { sendError(req, res, error); }
  });
  app.post("/api/collection", async (req, res) => {
    try { noStore(res).json(await store.collection(requiredRecoveryKey(req))); }
    catch (error) { sendError(req, res, error); }
  });
  app.post("/api/mirror-comparison", async (req, res) => {
    if (!requireAggregateScope(req, res, "mirror-comparison")) return;
    try {
      const result = await store.mirrorComparison(requiredRecoveryKey(req), { now: clock() });
      if (!requireAggregateScope(req, res, "mirror-comparison")) return;
      noStore(res).json(result);
    } catch (error) { sendError(req, res, error); }
  });
  app.get("/api/discard-metrics", async (req, res) => {
    try { noStore(res).json(await store.discardMetrics(requiredRecoveryKey(req), req.query.editionId ? String(req.query.editionId) : null)); }
    catch (error) { sendError(req, res, error); }
  });

  app.get("/api/topics", (_req, res) => res.json({ topics: candidateRegistry.topics }));

  app.get("/api/candidates", (req, res) => {
    const topicId = String(req.query.topic || "eleicoes-2026");
    const candidates = candidateRegistry.candidatesForTopic(topicId);
    res.json({
      topicId,
      candidates: candidates.map((candidate) => candidatePublicPayload(candidate, {
        ruleset: candidateRegistry.contentRuleset,
      })),
    });
  });

  app.get("/api/ranking", async (req, res) => {
    if (!requireAggregateScope(req, res, "global-ranking")) return;
    try {
      const result = await store.ranking(String(req.query.topic || "eleicoes-2026"));
      if (!requireAggregateScope(req, res, "global-ranking")) return;
      noStore(res).json(result);
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.post("/api/player", async (req, res) => {
    try {
      const networkHash = networkPseudonym(req.ip || req.socket?.remoteAddress, voterNetworkSecret);
      res.status(201).json(await store.createPlayer({ networkHash }));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.get("/api/player/state", async (req, res) => {
    try {
      res.json(await store.playerRanking(requiredRecoveryKey(req), String(req.query.topic || "eleicoes-2026")));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.get("/api/daily-session", async (req, res) => {
    try {
      res.json(await store.dailySession(
        requiredRecoveryKey(req),
        String(req.query.topic || "eleicoes-2026"),
        { now: clock() },
      ));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.get("/api/daily-cut", async (req, res) => {
    if (!requireAggregateScope(req, res, "daily-distribution")) return;
    try {
      const result = await store.dailyCut(
        String(req.query.topic || "eleicoes-2026"),
        String(req.query.date || ""),
        { now: clock() },
      );
      if (!requireAggregateScope(req, res, "daily-distribution")) return;
      noStore(res).json(result);
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.get("/api/daily-prediction-results", async (req, res) => {
    try {
      const recoveryKey = requiredRecoveryKey(req);
      if (!requireAggregateScope(req, res, "prediction-reveal")) return;
      const result = await store.dailyPredictionResults(
        recoveryKey,
        String(req.query.topic || "eleicoes-2026"),
        { now: clock() },
      );
      if (!requireAggregateScope(req, res, "prediction-reveal")) return;
      noStore(res).json(result);
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // Painel interno (ICM 89, #381, decisão 0018). A lista de contas que abrem
  // vem de POLIMATCH_PANEL_EMAILS e é lida a cada pedido: vazia, o painel
  // está desligado para todos, mesmo para sessão já marcada.
  const panelAccess = createPanelAccess(env);

  // A sessão do pedido abre o painel agora: `{ playerId }`, ou `null`.
  async function panelReader(req) {
    if (!panelAccess.enabled()) return null;
    const token = recoveryKeyFrom(req);
    if (!token) return null;
    return store.panelSession(token, clock());
  }

  app.post("/api/auth/google", async (req, res) => {
    try {
      // O e-mail só existe aqui, na memória, para ser comparado com a lista
      // do painel. Ele é tirado da identidade antes de o banco ser chamado:
      // não é gravado, não vai para log e não volta na resposta.
      const { email, emailVerified, ...identity } = await googleIdentity.verify(req.body?.credential);
      const panelUntil = panelAccess.allows({ email, emailVerified }) ? panelAccess.until(clock()) : null;
      const result = await store.signInWithGoogle({
        identity,
        currentToken: recoveryKeyFrom(req),
        topicId: String(req.body?.topicId || "eleicoes-2026"),
        ...(panelUntil ? { panelUntil } : {}),
      });
      // `panel: true` só quando a sessão que nasce aqui abre o painel; senão o
      // campo não vem. É o único sinal que o servidor dá ao aplicativo: com
      // ele o aplicativo grava a marca que mostra "Painel" no menu.
      res.json(panelUntil ? { ...result, panel: true } : result);
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    try {
      await store.signOut(requiredRecoveryKey(req));
      res.status(204).end();
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.post("/api/round-vote", async (req, res) => {
    const { roundId, winnerId, selectionIds, candidateIds, topicId, playerVersion } = req.body || {};
    try {
      const payload = await store.roundVote({
        roundId,
        ...(selectionIds !== undefined ? { selectionIds } : {}),
        winnerId: String(winnerId || ""),
        candidateIds,
        topicId: String(topicId || "eleicoes-2026"),
        recoveryKey: requiredRecoveryKey(req),
        playerVersion,
      });
      noStore(res).json(projectVoteResponseV2(payload, publicationAuthority));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.post("/api/daily-vote", async (req, res) => {
    // A ordem e as quatro cartas nunca vêm do cliente. `editionId + slot`
    // apontam para o baralho materializado; o store relê esse registro sob
    // trava antes de aplicar Elo e progresso na mesma transação.
    const {
      answerId,
      editionId,
      slot,
      winnerId,
      selectionIds,
      topicId,
      playerVersion,
      predictionContractVersion,
    } = req.body || {};
    try {
      const payload = await store.dailyVote({
        answerId,
        ...(selectionIds !== undefined ? { selectionIds } : {}),
        editionId: String(editionId || ""),
        slot,
        winnerId: String(winnerId || ""),
        topicId: String(topicId || "eleicoes-2026"),
        recoveryKey: requiredRecoveryKey(req),
        playerVersion,
        predictionContractVersion: publicationAuthority.allows("prediction-reveal")
          ? predictionContractVersion
          : undefined,
        now: clock(),
      });
      noStore(res).json(projectVoteResponseV2(payload, publicationAuthority));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  app.post("/api/daily-prediction", async (req, res) => {
    // A lista de cartas e o answerId são resolvidos no banco. O cliente envia
    // só a identidade idempotente, o slot e a decisão explícita de prever ou
    // pular; isso mantém a aposta separada da preferência e do Elo.
    const { predictionId, editionId, slot, decision, candidateId, topicId } = req.body || {};
    try {
      const recoveryKey = requiredRecoveryKey(req);
      if (!requireAggregateScope(req, res, "prediction-reveal")) return;
      noStore(res).json(await store.dailyPrediction({
        predictionId,
        editionId: String(editionId || ""),
        slot,
        decision: String(decision || ""),
        candidateId: candidateId === null || candidateId === undefined ? null : String(candidateId),
        topicId: String(topicId || "eleicoes-2026"),
        recoveryKey,
        now: clock(),
      }));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // Pesquisa por foto (ICM 68). A definição é pública; o sorteio e a resposta
  // pertencem a um jogador. As cartas mostradas nunca vêm do cliente: a
  // resposta é conferida contra o sorteio gravado no servidor.
  // O recurso nasce desligado: só PHOTO_SURVEYS_ENABLED=true liga as rotas,
  // para que um deploy da API não abra a pesquisa antes da publicação.
  const photoSurveysEnabled = env.PHOTO_SURVEYS_ENABLED === "true";
  function requirePhotoSurveys(req, res) {
    if (photoSurveysEnabled) return true;
    noStore(res).status(404).json({
      error: "pesquisa por foto indisponível",
      code: "PHOTO_SURVEYS_DISABLED",
      requestId: req.requestId,
    });
    return false;
  }

  app.get("/api/photo-surveys/:surveyId", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      noStore(res).json(await store.photoSurvey(String(req.params.surveyId), { now: clock() }));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // Rodadas (ICM 75, #350). As duas respostas ganham `round`, `progress` e
  // `lastAnswered` (a última rodada que a pessoa respondeu), sem mudar os
  // campos que já existiam. Os dois campos novos do pedido são opcionais: quem
  // não os manda tem o comportamento de antes das rodadas, e o store nem os
  // recebe.
  // `next` no sorteio pede a rodada seguinte e só pode ser verdadeiro ou
  // falso; `round` na resposta diz a que rodada ela pertence e só pode ser
  // um inteiro a partir de 1. Fora disso o pedido é recusado sem chegar ao
  // store.
  const photoSurveyRefusal = (message, code, reason) => Object.assign(new Error(message), {
    status: 400,
    code,
    current: { reason },
  });

  app.post("/api/photo-surveys/:surveyId/draw", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    const { next } = req.body || {};
    try {
      const recoveryKey = requiredRecoveryKey(req);
      if (!isPhotoSurveyNext(next)) throw photoSurveyRefusal("pedido de sorteio inválido", "PHOTO_SURVEY_DRAW_INVALID", "next");
      noStore(res).json(await store.photoSurveyDraw(
        recoveryKey,
        String(req.params.surveyId),
        { now: clock(), ...(next === undefined ? {} : { next }) },
      ));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // `duelMs` (ICM 86, #373) é o tempo de cada duelo, declarado pelo
  // aplicativo: segue para o store só quando vem no corpo, como veio. O
  // store confere o formato e nunca recusa a resposta por causa dele.
  app.post("/api/photo-surveys/:surveyId/response", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    const { answerId, pickIds, championId, superIds, duelMs, round } = req.body || {};
    try {
      const recoveryKey = requiredRecoveryKey(req);
      if (!isPhotoSurveyRound(round)) throw photoSurveyRefusal("resposta não corresponde ao sorteio", "PHOTO_SURVEY_RESPONSE_INVALID", "round");
      noStore(res).json(await store.photoSurveyRespond({
        recoveryKey,
        surveyId: String(req.params.surveyId),
        answerId,
        pickIds,
        championId,
        ...(superIds === undefined ? {} : { superIds }),
        ...(duelMs === undefined ? {} : { duelMs }),
        ...(round === undefined ? {} : { round }),
        now: clock(),
      }));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // Resultado da pessoa (ICM 76, #354): só leitura, com as mesmas recusas do
  // sorteio. Devolve as escolhas da própria pessoa e, só com a pesquisa
  // fechada, o resultado geral somado (ICM 82, #362), sem escolha de ninguém.
  app.get("/api/photo-surveys/:surveyId/result", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      const recoveryKey = requiredRecoveryKey(req);
      noStore(res).json(await store.photoSurveyResult(recoveryKey, String(req.params.surveyId), { now: clock() }));
    } catch (error) {
      // A recusa também não vai para cache: ela depende da sessão.
      noStore(res);
      sendError(req, res, error);
    }
  });

  // Perfil (ICM 76, #354, decisão 0008). As três rotas seguem o
  // PHOTO_SURVEYS_ENABLED das pesquisas. Do corpo do PUT só passam os quatro
  // campos do contrato; as recusas de forma saem do store antes do banco.
  app.get("/api/me/profile", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      noStore(res).json(await store.myProfile(requiredRecoveryKey(req)));
    } catch (error) {
      noStore(res);
      sendError(req, res, error);
    }
  });

  app.put("/api/me/profile", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    const { enabled, handle, surveys, consentVersion } = req.body || {};
    try {
      noStore(res).json(await store.updateProfile({
        recoveryKey: requiredRecoveryKey(req),
        enabled,
        handle,
        surveys,
        consentVersion,
        now: clock(),
      }));
    } catch (error) {
      noStore(res);
      sendError(req, res, error);
    }
  });

  // Pública, sem sessão. Perfil desligado e nome inexistente respondem igual.
  // `X-Robots-Tag: noindex` nas duas respostas: o perfil só se acha pelo link
  // (decisão 0008, escolha 5), e a resposta da API também não é indexada.
  app.get("/api/profiles/:handle", async (req, res) => {
    res.set("X-Robots-Tag", "noindex");
    if (!requirePhotoSurveys(req, res)) return;
    try {
      noStore(res).json(await store.publicProfile(String(req.params.handle)));
    } catch (error) {
      // Também a recusa: um 404 guardado em cache esconderia o perfil ligado depois.
      noStore(res);
      sendError(req, res, error);
    }
  });

  // Parte social (ICM 80, #358, decisão 0010). Todas as rotas pedem sessão,
  // seguem PHOTO_SURVEYS_ENABLED como o perfil e respondem sem cache, com a
  // recusa também sem cache. Do corpo só passam os campos do contrato.
  const social = (handler) => async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      const recoveryKey = requiredRecoveryKey(req);
      const { status = 200, body } = await handler(req, recoveryKey);
      noStore(res).status(status).json(body);
    } catch (error) {
      noStore(res);
      sendError(req, res, error);
    }
  };
  const ok = (body) => ({ body });
  const param = (req, name) => String(req.params[name]);
  const queryText = (value) => (typeof value === "string" ? value : undefined);

  app.post("/api/social/follows/:handle", social(async (req, recoveryKey) => ok(await store.follow({ recoveryKey, handle: param(req, "handle"), now: clock() }))));
  app.delete("/api/social/follows/:handle", social(async (req, recoveryKey) => ok(await store.unfollow({ recoveryKey, handle: param(req, "handle") }))));
  app.get("/api/social/requests", social(async (_req, recoveryKey) => ok(await store.followRequests(recoveryKey))));
  app.post("/api/social/requests/:handle/accept", social(async (req, recoveryKey) => ok(await store.answerFollowRequest({ recoveryKey, handle: param(req, "handle"), accept: true, now: clock() }))));
  app.post("/api/social/requests/:handle/decline", social(async (req, recoveryKey) => ok(await store.answerFollowRequest({ recoveryKey, handle: param(req, "handle"), accept: false, now: clock() }))));
  app.put("/api/social/privacy", social(async (req, recoveryKey) => ok(await store.setPrivacy({ recoveryKey, private: req.body?.private, now: clock() }))));

  app.get("/api/social/me", social(async (_req, recoveryKey) => ok(await store.mySocialProfile(recoveryKey))));
  app.get("/api/social/profiles/:handle", social(async (req, recoveryKey) => ok(await store.socialProfile(recoveryKey, param(req, "handle")))));
  app.get("/api/social/search", social(async (req, recoveryKey) => ok(await store.searchProfiles(recoveryKey, queryText(req.query.q)))));
  app.get("/api/social/suggestions", social(async (_req, recoveryKey) => ok(await store.followSuggestions(recoveryKey))));
  app.put("/api/social/pins/:surveyId", social(async (req, recoveryKey) => ok(await store.pinSurvey({ recoveryKey, surveyId: param(req, "surveyId"), now: clock() }))));
  app.delete("/api/social/pins/:surveyId", social(async (req, recoveryKey) => ok(await store.unpinSurvey({ recoveryKey, surveyId: param(req, "surveyId") }))));

  // A foto chega crua, com o tipo no Content-Type, até 2 MB. Acima disso o
  // leitor recusa com 413 sem ler o resto. O tipo também é conferido pelos
  // primeiros bytes no store.
  // Antes de ler o corpo: recurso ligado, sessão válida e cadastro com CPF.
  // Sem isso, nem a foto é lida.
  const beforePhotoBody = async (req, res, next) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      await store.checkUploader(requiredRecoveryKey(req));
      next();
    } catch (error) {
      noStore(res);
      res.set("Connection", "close");
      sendError(req, res, error);
    }
  };
  app.post("/api/social/photos", beforePhotoBody, express.raw({
    type: SOCIAL_PHOTO_TYPES,
    limit: SOCIAL_PHOTO_MAX_BYTES,
    inflate: false,
  }), social(async (req, recoveryKey) => ({
    status: 201,
    body: await store.uploadPhoto({
      recoveryKey,
      type: req.get("content-type"),
      bytes: Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0),
      now: clock(),
    }),
  })));
  app.post("/api/social/surveys", social(async (req, recoveryKey) => ({
    status: 201,
    body: await store.createSurvey({ recoveryKey, title: req.body?.title, photoIds: req.body?.photoIds, now: clock() }),
  })));
  app.get("/api/social/surveys/:surveyId", social(async (req, recoveryKey) => ok(await store.createdSurvey(recoveryKey, param(req, "surveyId")))));
  app.delete("/api/social/surveys/:surveyId", social(async (req, recoveryKey) => ok(await store.deleteSurvey({ recoveryKey, surveyId: param(req, "surveyId"), now: clock() }))));
  app.post("/api/social/surveys/:surveyId/report", social(async (req, recoveryKey) => ok(await store.reportSurvey({ recoveryKey, surveyId: param(req, "surveyId"), reason: req.body?.reason, now: clock() }))));
  app.get("/api/social/surveys/:surveyId/insights", social(async (req, recoveryKey) => ok(await store.surveyInsights(recoveryKey, param(req, "surveyId")))));
  app.post("/api/social/surveys/:surveyId/draw", social(async (req, recoveryKey) => {
    const { next } = req.body || {};
    if (!isPhotoSurveyNext(next)) throw photoSurveyRefusal("pedido de sorteio inválido", "PHOTO_SURVEY_DRAW_INVALID", "next");
    return ok(await store.createdSurveyDraw(recoveryKey, param(req, "surveyId"), { now: clock(), ...(next === undefined ? {} : { next }) }));
  }));
  // O resultado da pessoa na pesquisa criada (ICM 81, #360): só leitura.
  app.get("/api/social/surveys/:surveyId/result", social(async (req, recoveryKey) => ok(await store.createdSurveyResult(recoveryKey, param(req, "surveyId")))));
  app.post("/api/social/surveys/:surveyId/response", social(async (req, recoveryKey) => {
    const { answerId, pickIds, championId, superIds, duelMs, round } = req.body || {};
    if (!isPhotoSurveyRound(round)) throw photoSurveyRefusal("resposta não corresponde ao sorteio", "PHOTO_SURVEY_RESPONSE_INVALID", "round");
    return ok(await store.createdSurveyRespond({
      recoveryKey, surveyId: param(req, "surveyId"), answerId, pickIds, championId,
      ...(superIds === undefined ? {} : { superIds }), ...(duelMs === undefined ? {} : { duelMs }), ...(round === undefined ? {} : { round }), now: clock(),
    }));
  }));

  // A foto sai com o tipo gravado, sem o navegador adivinhar o tipo e sem
  // rodar nada.
  app.get("/api/social/photos/:photoId", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      const photo = await store.socialPhoto(requiredRecoveryKey(req), param(req, "photoId"));
      res.set({
        "Content-Type": photo.type,
        // Sem cache: quem vê a foto muda com seguir, deixar de seguir e tirar do ar.
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-site",
      });
      res.status(200).end(photo.bytes);
    } catch (error) {
      noStore(res);
      sendError(req, res, error);
    }
  });

  app.get("/api/feed", social(async (req, recoveryKey) => ok(await store.feed(recoveryKey, {
    cursor: queryText(req.query.cursor),
    limit: queryText(req.query.limit),
    now: clock(),
  }))));
  app.get("/api/social/activity", social(async (req, recoveryKey) => ok(await store.activity(recoveryKey, { before: queryText(req.query.before) }))));
  // Toque em sugestão da faixa "A seguir" (ICM 87, #375): só grava. A
  // resposta é sempre `{ ok: true }`, também quando o teto do dia já passou.
  app.post("/api/social/suggestion-taps", social(async (req, recoveryKey) => {
    const { fromSurveyId, toSurveyId, shownIds, position } = req.body || {};
    return ok(await store.suggestionTap({ recoveryKey, fromSurveyId, toSurveyId, shownIds, position, now: clock() }));
  }));

  // Cadastro com CPF (ICM 71, #336). O número do CPF não passa desta rota:
  // ela confere o pedido com as regras de shared/ e entrega ao store só o
  // código. As recusas dizem o campo, nunca o que foi digitado.
  //
  // Desde a ICM 88 (#377) o cadastro leva a cidade: o código do município no
  // IBGE, conferido contra a lista do estado informado. O pedido com o texto
  // de aceite de antes, sem cidade, continua aceito: é o do aplicativo que
  // ficou em cache.
  const REGISTRATION_REFUSALS = Object.freeze({
    CPF_INVALID: "CPF inválido",
    REGISTRATION_INVALID: "cadastro inválido",
    CONSENT_REQUIRED: "consentimento obrigatório",
    CONSENT_VERSION_MISMATCH: "texto de consentimento desatualizado",
  });
  const registrationRefusal = (checked) => Object.assign(new Error(REGISTRATION_REFUSALS[checked.code]), {
    status: 400,
    code: checked.code,
    current: { field: checked.field },
  });

  app.post("/api/registration", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      const recoveryKey = requiredRecoveryKey(req);
      const checked = validateRegistration(req.body, { isCityOfState });
      if (!checked.ok) throw registrationRefusal(checked);
      const { cpf, ageRange, gender, state, city, consentVersion } = checked.value;
      const result = await store.registerCpf({
        recoveryKey,
        cpfHash: cpfPseudonym(cpf, voterNetworkSecret),
        ageRange,
        gender,
        state,
        cityCode: city,
        consentVersion,
        now: clock(),
      });
      noStore(res).json({ registered: true, ...result });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // Atualização do cadastro (ICM 88, #377): quem já se cadastrou informa o
  // estado e a cidade e aceita o texto atual. O CPF não entra aqui, e a rota
  // ignora o que vier a mais no corpo. Com o cadastro já em dia, a resposta é
  // a mesma e nada muda.
  app.post("/api/registration/update", async (req, res) => {
    if (!requirePhotoSurveys(req, res)) return;
    try {
      const recoveryKey = requiredRecoveryKey(req);
      const checked = validateRegistrationUpdate(req.body, { isCityOfState });
      if (!checked.ok) throw registrationRefusal(checked);
      const { state, city, consentVersion } = checked.value;
      noStore(res).json(await store.updateRegistration({
        recoveryKey,
        state,
        cityCode: city,
        consentVersion,
        now: clock(),
      }));
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // Painel interno (ICM 89, #381, decisão 0018): só leitura, só para a sessão
  // marcada na entrada com Google de uma conta da lista. Sem permissão o
  // pedido segue adiante, sem ler dado nenhum e sem registro, e recebe a
  // resposta de uma rota que não existe (o 404 do próprio Express), para não
  // dizer que o painel existe. Vale para qualquer método e também quando não
  // dá para conferir a permissão. O limite de
  // pedidos só conta para quem abre: quem não abre nunca vê um 429 aqui.
  const panel = express.Router();
  const panelRoute = (read) => async (req, res) => {
    noStore(res);
    try {
      res.json(await read(req, { readerId: req.panelReaderId, now: clock() }));
    } catch (error) {
      sendError(req, res, error);
    }
  };
  panel.get("/overview", panelRoute((_req, reader) => store.panelOverview(reader)));
  panel.get("/surveys/:surveyId", panelRoute((req, reader) => store.panelSurvey({ ...reader, surveyId: param(req, "surveyId") })));
  panel.get("/surveys/:surveyId/groups", panelRoute((req, reader) => store.panelGroups({ ...reader, surveyId: param(req, "surveyId") })));
  panel.get("/crossings", panelRoute((req, reader) => store.panelCrossing({ ...reader, a: queryText(req.query.a), b: queryText(req.query.b) })));
  panel.get("/people", panelRoute((req, reader) => store.panelPeople({ ...reader, q: queryText(req.query.q), cursor: queryText(req.query.cursor) })));
  panel.get("/people/:id", panelRoute((req, reader) => store.panelPerson({ ...reader, personId: param(req, "id") })));
  panel.get("/access", panelRoute((_req, reader) => store.panelAccessLog(reader)));
  app.use("/api/panel", async (req, res, next) => {
    let reader = null;
    try {
      reader = await panelReader(req);
    } catch (error) {
      // Sem detalhe do pedido: só que a conferência falhou.
      logger.error?.({ event: "panel_gate_failed", requestId: req.requestId, error: error?.message || String(error) });
    }
    if (!reader) return next();
    if (!panelLimiter.take(reader.playerId)) {
      noStore(res);
      return sendError(req, res, Object.assign(new Error("pedidos demais ao painel; tente em um minuto"), {
        status: 429,
        code: "PANEL_RATE_LIMITED",
        retryAfterSeconds: 60,
      }));
    }
    req.panelReaderId = reader.playerId;
    return panel(req, res, next);
  });

  app.use((error, req, res, _next) => sendError(req, res, error));
  return app;
}

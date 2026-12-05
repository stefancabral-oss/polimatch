// Chamadas da parte social (ICM 81, #360; servidor da ICM 80, #358). Todas
// levam a sessão no cabeçalho `Authorization`. Ler não grava nada; só os
// toques (seguir, aceitar, fixar, enviar foto, criar, apagar, denunciar)
// chamam as rotas que gravam.

import { ApiError, apiUrl, requestJson } from "./api.js";

const auth = (key) => ({ Authorization: `Bearer ${key}` });
const json = (key, method, body) => ({
  method,
  headers: { "Content-Type": "application/json", ...auth(key) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const at = (value) => encodeURIComponent(String(value));

export const loadSocialMe = (key) => requestJson("/api/social/me", { headers: auth(key) });
export const loadSocialProfile = (key, handle) => requestJson(`/api/social/profiles/${at(handle)}`, { headers: auth(key) });
export const searchProfiles = (key, query) => requestJson(`/api/social/search?q=${at(query)}`, { headers: auth(key) });
export const loadSuggestions = (key) => requestJson("/api/social/suggestions", { headers: auth(key) });
export const follow = (key, handle) => requestJson(`/api/social/follows/${at(handle)}`, json(key, "POST"));
export const unfollow = (key, handle) => requestJson(`/api/social/follows/${at(handle)}`, json(key, "DELETE"));
export const loadRequests = (key) => requestJson("/api/social/requests", { headers: auth(key) });
export const answerRequest = (key, handle, accept) => requestJson(`/api/social/requests/${at(handle)}/${accept ? "accept" : "decline"}`, json(key, "POST"));
export const setPrivacy = (key, isPrivate) => requestJson("/api/social/privacy", json(key, "PUT", { private: isPrivate === true }));
export const pinSurvey = (key, surveyId) => requestJson(`/api/social/pins/${at(surveyId)}`, json(key, "PUT"));
export const unpinSurvey = (key, surveyId) => requestJson(`/api/social/pins/${at(surveyId)}`, json(key, "DELETE"));
export const createSurvey = (key, { title, photoIds }) => requestJson("/api/social/surveys", json(key, "POST", { title, photoIds }));
export const loadCreatedSurvey = (key, id) => requestJson(`/api/social/surveys/${at(id)}`, { headers: auth(key) });
export const deleteCreatedSurvey = (key, id) => requestJson(`/api/social/surveys/${at(id)}`, json(key, "DELETE"));
export const reportCreatedSurvey = (key, id, reason) => requestJson(`/api/social/surveys/${at(id)}/report`, json(key, "POST", reason ? { reason } : {}));
export const loadInsights = (key, id) => requestJson(`/api/social/surveys/${at(id)}/insights`, { headers: auth(key) });
export const loadFeed = (key, cursor = null) => requestJson(`/api/feed${cursor ? `?cursor=${at(cursor)}` : ""}`, { headers: auth(key) });
export const loadActivity = (key, before = null) => requestJson(`/api/social/activity${before ? `?before=${at(before)}` : ""}`, { headers: auth(key) });

/**
 * Manda o toque numa sugestão da faixa "A seguir" (ICM 87, #375): de qual
 * pesquisa a pessoa saiu, para qual foi, o que havia na faixa e a posição
 * tocada. Quem chama não espera: a promessa nunca falha. Envio que não chega
 * (rede, prazo, servidor de antes, sem a rota) só deixa de gravar o toque;
 * não atrasa nem impede a troca de pesquisa. `keepalive` deixa o pedido
 * terminar mesmo que a página saia antes da resposta.
 */
export function sendSuggestionTap(key, { fromSurveyId, toSurveyId, shownIds, position } = {}) {
  return requestJson("/api/social/suggestion-taps", { ...json(key, "POST", { fromSurveyId, toSurveyId, shownIds, position }), keepalive: true })
    .then(() => true, () => false);
}

// A pesquisa criada joga com o mesmo fluxo das pesquisas do site, pelas rotas
// sociais: o mesmo corpo de sorteio e de resposta, com o tempo de cada duelo
// (`duelMs`, ICM 86) quando ele foi medido.
export const drawCreatedSurvey = (key, id, { next = false } = {}) => requestJson(`/api/social/surveys/${at(id)}/draw`, json(key, "POST", next === true ? { next: true } : {}));
export function respondCreatedSurvey(key, id, { answerId, pickIds, championId, superIds, duelMs, round } = {}) {
  const body = { answerId, pickIds, ...(Array.isArray(superIds) ? { superIds } : { championId }), ...(Array.isArray(duelMs) ? { duelMs } : {}) };
  return requestJson(`/api/social/surveys/${at(id)}/response`, json(key, "POST", Number.isInteger(round) && round >= 1 ? { ...body, round } : body));
}
export const loadCreatedSurveyResult = (key, id) => requestJson(`/api/social/surveys/${at(id)}/result`, { headers: auth(key) });

// Fotos: o envio e a leitura passam bytes, não JSON, e podem demorar mais
// que o prazo dos outros pedidos numa rede de celular.
const PHOTO_TIMEOUT_MS = 60000;

async function rawRequest(path, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PHOTO_TIMEOUT_MS);
  try {
    const response = await fetch(apiUrl(path), { ...options, signal: controller.signal });
    if (!response.ok) {
      let body = null;
      try {
        body = await response.json();
      } catch {
        // Corpo sem JSON: vale o status.
      }
      throw new ApiError(body?.error || `Servidor respondeu ${response.status}`, { status: response.status, code: body?.code || "", body });
    }
    return response;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const aborted = controller.signal.aborted;
    throw new ApiError(aborted ? "O servidor demorou para responder" : "Sem conexão com o servidor", { status: 0, code: aborted ? "TIMEOUT" : "NETWORK", cause: error });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Envia uma foto já reduzida (um Blob JPEG, PNG ou WebP). Devolve `{ photoId, type, bytes }`.
 * O corpo vai como os bytes lidos (no máximo 2 MB): um Blob como corpo chega
 * vazio a quem intercepta o pedido no WebKit, e assim os testes do Safari
 * veem o mesmo envio do aparelho.
 */
export async function uploadPhoto(key, blob) {
  const bytes = await blob.arrayBuffer();
  const response = await rawRequest("/api/social/photos", {
    method: "POST",
    headers: { "Content-Type": blob.type || "image/jpeg", ...auth(key) },
    body: bytes,
  });
  return response.json();
}

/**
 * Lê os bytes de uma foto. A rota pede a sessão no cabeçalho: um `<img src>`
 * direto não a leva, então a tela mostra o Blob por `URL.createObjectURL`.
 */
export async function fetchPhoto(key, photoId) {
  const response = await rawRequest(`/api/social/photos/${at(photoId)}`, { headers: auth(key) });
  return response.blob();
}

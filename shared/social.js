// Parte social do protótipo (ICM 80, #358, decisão 0010). Regras puras,
// usadas pelo servidor e pela tela: tipo e tamanho das fotos, validação da
// pesquisa criada, definição de pesquisa a partir dela, ordem do feed e
// contagem dos insights. Nada aqui lê relógio, banco ou rede.

import { DUEL_GROUP_SIZE, definePhotoSurvey, personalRanking, roundHasChoice, sumRankings } from "./photo-survey.js";

// Escolha 2: de 4 a 20 fotos, até 2 MB cada, só JPEG, PNG ou WebP.
export const CREATED_SURVEY_MIN_PHOTOS = 4;
export const CREATED_SURVEY_MAX_PHOTOS = 20;
// Duas fotos por tela, como nas pesquisas do site (ICM 83, #367).
export const CREATED_SURVEY_GROUP_SIZE = DUEL_GROUP_SIZE;
export const SOCIAL_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const SOCIAL_PHOTO_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);
export const CREATED_SURVEY_TITLE_MAX = 80;
// O assunto que a pesquisa criada leva na definição: o título vira a pergunta.
export const CREATED_SURVEY_SUBJECT = "Criada";

// Desenho 8: até 3 pesquisas fixadas no topo do perfil.
export const PIN_LIMIT = 3;

// Escolha 4: o ranking somado só conta pessoas em blocos de 5, pela ordem da
// primeira resposta. Com 7 pessoas contam as 5 primeiras. Assim nenhum ranking
// mostrado reflete as escolhas de uma pessoa só, nem a diferença entre dois
// rankings seguidos.
export const INSIGHTS_PEOPLE_BLOCK = 5;

// Escolha 7: a cada 4 cartões, uma indicação; a cada 8, um patrocinado.
export const FEED_SUGGESTION_EVERY = 4;
export const FEED_SPONSORED_EVERY = 8;
// Peso das respostas das últimas 24 h: cada vez que elas dobram, a pesquisa
// sobe como se fosse 6 horas mais nova.
export const FEED_HOURS_PER_DOUBLING = 6;

export const REPORT_REASONS = Object.freeze(["spam", "ofensiva", "nudez", "falsa", "outro"]);

const HOUR_MS = 60 * 60 * 1000;

/**
 * O tipo da imagem pelos primeiros bytes, sem confiar no cabeçalho do pedido.
 * Devolve "image/jpeg", "image/png", "image/webp" ou null.
 */
export function sniffImageType(bytes) {
  if (!bytes || typeof bytes.length !== "number") return null;
  const at = (index) => bytes[index];
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((value, index) => at(index) === value)) return "image/png";
  const ascii = (start, text) => [...text].every((char, index) => at(start + index) === char.charCodeAt(0));
  if (bytes.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  return null;
}

/** O título como é guardado: espaços juntados, sem pontas. */
export function normalizeTitle(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isUuid = (value) => typeof value === "string" && UUID_PATTERN.test(value);

/**
 * Confere o pedido de criação: título de 1 a 80 caracteres e de 4 a 20 fotos
 * já enviadas, sem repetição. Devolve `{ ok, value }` ou `{ ok: false, reason }`.
 */
export function validateCreatedSurvey({ title, photoIds } = {}) {
  if (typeof title !== "string" || CONTROL_CHARS.test(title)) return { ok: false, reason: "title" };
  const clean = normalizeTitle(title);
  if (!clean || [...clean].length > CREATED_SURVEY_TITLE_MAX) return { ok: false, reason: "title" };
  if (!Array.isArray(photoIds)) return { ok: false, reason: "photos" };
  const ids = photoIds.map((id) => (typeof id === "string" ? id.toLowerCase() : id));
  if (ids.length < CREATED_SURVEY_MIN_PHOTOS || ids.length > CREATED_SURVEY_MAX_PHOTOS) return { ok: false, reason: "photo-count" };
  if (!ids.every(isUuid) || new Set(ids).size !== ids.length) return { ok: false, reason: "photos" };
  return { ok: true, value: { title: clean, photoIds: ids } };
}

/** O sorteio da pesquisa criada: o total de fotos arredondado para baixo a número par. */
export function createdSurveyDrawSize(photoCount) {
  return Math.floor(photoCount / CREATED_SURVEY_GROUP_SIZE) * CREATED_SURVEY_GROUP_SIZE;
}

/**
 * A pesquisa definida a partir da criada, no formato de shared/photo-survey.js:
 * as cartas são os ids das fotos, a pergunta é o título, 2 cartas por tela.
 * Sorteio, rodadas e validação da chave são os mesmos das pesquisas do site.
 */
export function createdPhotoSurvey({ id, title, photoIds }) {
  return definePhotoSurvey({
    id,
    subject: CREATED_SURVEY_SUBJECT,
    question: title,
    cardIds: photoIds,
    drawSize: createdSurveyDrawSize(photoIds.length),
    groupSize: CREATED_SURVEY_GROUP_SIZE,
  });
}

/**
 * A nota de uma pesquisa no feed: quanto menor, mais acima. A idade em horas,
 * menos 6 horas a cada vez que as respostas das últimas 24 h dobram.
 */
export function feedScore({ createdAt, responses24h = 0 }, now) {
  const age = Math.max(0, (now.getTime() - Date.parse(createdAt)) / HOUR_MS);
  return age - FEED_HOURS_PER_DOUBLING * Math.log2(1 + Math.max(0, responses24h));
}

/** As pesquisas de quem a pessoa segue, na ordem do feed. Empate: a mais nova, depois o id. */
export function orderFollowing(surveys, now) {
  return surveys
    .map((survey) => ({ survey, score: feedScore(survey, now) }))
    .sort((left, right) => left.score - right.score
      || Date.parse(right.survey.createdAt) - Date.parse(left.survey.createdAt)
      || (left.survey.id < right.survey.id ? -1 : left.survey.id > right.survey.id ? 1 : 0))
    .map(({ survey }) => survey);
}

/**
 * O feed inteiro, na ordem da escolha 7. `following` são as pesquisas ainda
 * não respondidas de quem a pessoa segue (com `createdAt` e `responses24h`);
 * `suggested`, as indicações já na ordem delas; `sponsored`, os espaços
 * patrocinados, também em ordem. Cada indicação e cada patrocinado aparece no
 * máximo uma vez.
 *
 * - Primeiro as de quem ela segue, pela nota de `feedScore`; depois de cada 4
 *   desses cartões, uma indicação; depois de cada 8, um patrocinado.
 * - Depois, `caughtUp` ("Você está em dia") e as indicações que sobraram, com
 *   um patrocinado a cada 8 delas.
 * - Se nenhum patrocinado coube, o primeiro vai no fim: o espaço existe mesmo
 *   num feed curto.
 */
export function buildFeed({ following = [], suggested = [], sponsored = [], now }) {
  const items = [];
  let nextSuggested = 0;
  let nextSponsored = 0;
  const sponsor = () => {
    if (nextSponsored < sponsored.length) items.push({ kind: "sponsored", survey: sponsored[nextSponsored++] });
  };
  orderFollowing(following, now).forEach((survey, index) => {
    items.push({ kind: "following", survey });
    const shown = index + 1;
    if (shown % FEED_SUGGESTION_EVERY === 0 && nextSuggested < suggested.length) {
      items.push({ kind: "suggested", survey: suggested[nextSuggested++] });
    }
    if (shown % FEED_SPONSORED_EVERY === 0) sponsor();
  });
  items.push({ kind: "caughtUp" });
  let tail = 0;
  while (nextSuggested < suggested.length) {
    items.push({ kind: "suggested", survey: suggested[nextSuggested++] });
    tail += 1;
    if (tail % FEED_SPONSORED_EVERY === 0) sponsor();
  }
  if (nextSponsored === 0) sponsor();
  return items;
}

/**
 * Os insights de quem criou. `people` é a lista de pessoas que responderam,
 * na ordem da primeira resposta de cada uma; cada pessoa tem `first` (o
 * instante da primeira resposta, em ms) e as rodadas respondidas
 * (`respondedAt` em ms, `pickIds`, `championId`). Devolve só contagens e o
 * ranking somado, nunca a escolha de uma pessoa:
 *
 * - `people`: quantas pessoas responderam;
 * - `rounds`: quantas rodadas, de todas as pessoas;
 * - `rankedPeople`: quantas pessoas entram no ranking (blocos de 5, só de
 *   quem escolheu ao menos uma foto);
 * - `ranking`: os pontos de personalRanking de cada uma dessas pessoas,
 *   sobre as rodadas respondidas até a primeira escolha da última pessoa do
 *   bloco, somados; vazio com menos de 5 pessoas.
 *
 * O bloco é congelado quando fecha: uma rodada nova de quem já está no
 * ranking não muda o ranking. Ele só muda quando chegam mais 5 pessoas, e
 * comparar duas leituras nunca isola as escolhas de uma pessoa só.
 *
 * Cada foto do ranking leva `superLikes` (ICM 90, #382): os superlikes
 * dessas mesmas pessoas, nessas mesmas rodadas. Ele sai da mesma soma dos
 * pontos, então segue os blocos de 5 e o corte: com menos de 5 pessoas não
 * há ranking nem superlike, e superlike dado depois do corte não aparece.
 */
export function insightsSummary(survey, people) {
  const list = Array.isArray(people) ? people : [];
  const rounds = list.reduce((sum, person) => sum + (Array.isArray(person?.rounds) ? person.rounds.length : 0), 0);
  // Os blocos de 5 são de quem escolheu ao menos uma foto, pela ordem da
  // primeira rodada com escolha (ICM 83, #367): contar quem só pulou deixaria
  // o ranking ser a escolha de menos de 5 pessoas.
  const choosers = list
    .map((person) => {
      const chosen = (Array.isArray(person?.rounds) ? person.rounds : []).filter((round) => roundHasChoice(survey, round));
      return { person, first: chosen.reduce((earliest, round) => Math.min(earliest, round.respondedAt), Infinity) };
    })
    .filter((entry) => Number.isFinite(entry.first))
    .sort((left, right) => left.first - right.first);
  const rankedPeople = Math.floor(choosers.length / INSIGHTS_PEOPLE_BLOCK) * INSIGHTS_PEOPLE_BLOCK;
  if (!rankedPeople) return { people: list.length, rounds, rankedPeople, ranking: [] };
  const cutoff = choosers[rankedPeople - 1].first;
  // O resultado de cada pessoa sai das rodadas dela (a dedução do ICM 85 é
  // de cada uma); o ranking é a soma desses resultados.
  const counted = choosers.slice(0, rankedPeople).map(({ person }) => personalRanking(survey, person.rounds.filter((round) => round.respondedAt <= cutoff)));
  return { people: list.length, rounds, rankedPeople, ranking: sumRankings(survey, counted) };
}

// --- Reconhecimento de quem cria (ICM 90, #382, decisão 0019) ---------------

// Os marcos de uma pesquisa criada, em pessoas que responderam.
export const MILESTONES = Object.freeze([5, 10, 25, 50, 100, 250, 500, 1000]);

const DAY_MS = 24 * HOUR_MS;

/** O próximo marco depois de `people` pessoas, ou null depois do último. */
export function nextMilestone(people) {
  const count = Number.isFinite(people) && people > 0 ? Math.floor(people) : 0;
  return MILESTONES.find((mark) => mark > count) ?? null;
}

/**
 * Os marcos que uma pesquisa já alcançou. `times` são os instantes dos avisos
 * de resposta dela (um por pessoa), do mais antigo para o mais novo. Cada
 * marco leva a hora do aviso que completou o número: `{ count, at }`.
 */
export function reachedMilestones(times) {
  const list = Array.isArray(times) ? times : [];
  return MILESTONES.filter((mark) => mark <= list.length).map((mark) => ({ count: mark, at: list[mark - 1] }));
}

/**
 * Os insights de quem criou, com os números do reconhecimento. É o resultado
 * de `insightsSummary`, sem mudar nada nele, mais três contagens de pessoas,
 * sem escolha de ninguém:
 *
 * - `last24h`: as pessoas cuja primeira resposta foi nas 24 horas antes de
 *   `now` (um Date ou um instante em ms);
 * - `fromSuggestions`: as pessoas que tocaram numa sugestão da faixa "A
 *   seguir" que levava a esta pesquisa; quem chama conta e passa o número;
 * - `nextMilestone`: o próximo marco, ou null depois do último.
 *
 * `people` é a mesma lista de `insightsSummary`, sem quem criou.
 */
export function creatorInsights(survey, people, { now, fromSuggestions = 0 } = {}) {
  const list = Array.isArray(people) ? people : [];
  const summary = insightsSummary(survey, list);
  const since = (now instanceof Date ? now.getTime() : Number(now)) - DAY_MS;
  const last24h = Number.isFinite(since) ? list.filter((person) => Number.isFinite(person?.first) && person.first > since).length : 0;
  return {
    ...summary,
    last24h,
    fromSuggestions: Number.isInteger(fromSuggestions) && fromSuggestions > 0 ? fromSuggestions : 0,
    nextMilestone: nextMilestone(summary.people),
  };
}

// Toque em sugestão da faixa "A seguir", embaixo do duelo (ICM 87, #375,
// decisão 0016). A faixa mostra até 6 pesquisas; o teto do que o servidor
// aceita em `shownIds` fica folgado para a faixa crescer sem mudar a rota.
export const SUGGESTION_SHOWN_MAX = 12;

// O id de uma pesquisa: o de uma do site ("politica-2026-01") ou o de uma
// criada (uuid).
const SITE_SURVEY_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SURVEY_ID_MAX = 64;
const isSurveyId = (value) => typeof value === "string" && value.length <= SURVEY_ID_MAX && (isUuid(value) || SITE_SURVEY_ID_PATTERN.test(value));

/**
 * Confere o corpo do toque em sugestão: de qual pesquisa a pessoa saiu
 * (`fromSurveyId`), para qual foi (`toSurveyId`), o que havia na faixa, na
 * ordem (`shownIds`), e a posição tocada (`position`, a partir de 0).
 *
 * - `fromSurveyId` e `toSurveyId` são ids de pesquisa e diferentes entre si;
 * - `shownIds` tem de 1 a `SUGGESTION_SHOWN_MAX` ids, sem repetição, e não
 *   contém a pesquisa de onde a pessoa saiu;
 * - `position` é inteiro e `shownIds[position]` é `toSurveyId`.
 *
 * Só confere o formato: se as pesquisas existem é com o servidor. Devolve
 * `{ ok, value }` ou `{ ok: false, reason }`.
 */
export function validateSuggestionTap(body) {
  const { fromSurveyId, toSurveyId, shownIds, position } = body && typeof body === "object" ? body : {};
  if (!isSurveyId(fromSurveyId)) return { ok: false, reason: "from" };
  if (!isSurveyId(toSurveyId) || toSurveyId === fromSurveyId) return { ok: false, reason: "to" };
  if (!Array.isArray(shownIds) || shownIds.length < 1 || shownIds.length > SUGGESTION_SHOWN_MAX) return { ok: false, reason: "shown" };
  if (!shownIds.every(isSurveyId) || new Set(shownIds).size !== shownIds.length || shownIds.includes(fromSurveyId)) return { ok: false, reason: "shown" };
  if (!Number.isInteger(position) || shownIds[position] !== toSurveyId) return { ok: false, reason: "position" };
  return { ok: true, value: { fromSurveyId, toSurveyId, shownIds: [...shownIds], position } };
}

const SEARCH_PATTERN = /^[a-z0-9_]{1,20}$/;

/** O texto da busca por nome de perfil: o que um nome de perfil aceita, de 1 a 20. */
export function normalizeSearch(value) {
  const text = typeof value === "string" ? value.trim().toLowerCase().replace(/^@/, "") : "";
  return SEARCH_PATTERN.test(text) ? text : null;
}

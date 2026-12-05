// Pesquisa por foto (ICM 68, #324): o caminho da pessoa dentro da pesquisa.
// Funções puras. A página (photo-survey-page.js) cuida da tela, da rede e do
// armazenamento; aqui ficam as regras de escolher, voltar, trocar e retomar,
// desde a ICM 70 (#334) as da capa com várias pesquisas e, desde a ICM 75
// (#350), as das rodadas.

import { DUEL_MS_MAX, PHOTO_SURVEYS } from "../../shared/photo-survey.js";

export const PHOTO_SURVEY_STORAGE_KEY = "polimatch:photo-survey:v1";

// Cartas que podem ilustrar a entrada da pesquisa de política, a pedido do
// dono do produto (14/11/2026). As outras dez seguem na pesquisa e no sorteio;
// isto só decide a ilustração. Ao trocar as cartas da pesquisa, ou ao abrir
// outra pesquisa, rever esta lista com ele.
export const ENTRY_CARD_IDS = Object.freeze([
  "bruno-zambelli", "cabo-gilberto-silva", "carlos-bolsonaro", "deltan-dallagnol", "guilherme-derrite",
  "gustavo-gayer", "jeffrey-chiquini", "lucas-pavanato", "nikolas-ferreira", "sergio-moro",
]);

// A lista acima vale para as pesquisas de política. Uma pesquisa de outro
// assunto (roupas na ICM 73, #345; famosos na ICM 74, #348) ilustra a entrada
// com as próprias cartas.
const isPolitics = (definition) => definition?.subject === "Política";

/** As cartas que podem ilustrar a entrada de uma pesquisa. */
export function entryCardIdsFor(definition) {
  return isPolitics(definition) ? ENTRY_CARD_IDS : [...(definition?.cardIds ?? [])];
}

/**
 * O título da final: "quem" nas pesquisas em que as cartas são pessoas
 * (`people` na definição: política e famosos); "qual" nas outras.
 */
export function finalTitleFor(definition) {
  return definition?.people === true ? "Entre elas, quem fica?" : "Entre elas, qual fica?";
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const newUuid = () => crypto.randomUUID();

/** Sorteia as cartas que ilustram a entrada: distintas, a cada visita. */
export function sampleCards(cardIds, count, randomInt = (limit) => Math.floor(Math.random() * limit)) {
  const pool = [...cardIds];
  const size = Math.min(count, pool.length);
  for (let index = 0; index < size; index += 1) {
    const chosen = index + randomInt(pool.length - index);
    [pool[index], pool[chosen]] = [pool[chosen], pool[index]];
  }
  return pool.slice(0, size);
}

export function sameGroups(left, right) {
  return Array.isArray(left) && Array.isArray(right)
    && left.length === right.length
    && left.every((group, index) => Array.isArray(group) && Array.isArray(right[index])
      && group.length === right[index].length
      && group.every((id, position) => id === right[index][position]));
}

// A rodada de um progresso: da segunda em diante o número vai guardado junto
// das escolhas; sem ele, é a primeira. Assim o que se guarda da primeira
// rodada é o mesmo de antes das rodadas (ICM 75, #350).
const laterRound = (round) => (Number.isInteger(round) && round >= 2 ? round : 1);
const roundMark = (round) => (laterRound(round) >= 2 ? { round: laterRound(round) } : {});

// Duelo de duas fotos (ICM 83, #367): o sorteio é de duelos quando toda tela
// tem duas cartas. Aí não há final: cada duelo é decidido (uma das duas, ou
// pulado) e, decidido o último, as escolhas vão para o servidor.
export const isDuelGroups = (groups) => Array.isArray(groups) && groups.length > 0
  && groups.every((group) => Array.isArray(group) && group.length === 2);
export const isDuelProgress = (progress) => Boolean(progress) && isDuelGroups(progress.groups);

// `step`: 0 até n-1 são as telas de voto, n é a final e n+1 a confirmação.
// `round` é a rodada a que o sorteio pertence. Num sorteio de duelos, `step`
// é o duelo na tela (n com todos decididos), `picks` leva "" no duelo pulado
// e `supers` guarda as escolhidas com superlike.
export function freshProgress(groups, uuid = newUuid, round = 1) {
  return {
    groups: groups.map((group) => [...group]),
    picks: groups.map(() => null),
    championId: null,
    ...(isDuelGroups(groups) ? { supers: [] } : {}),
    answerId: uuid(),
    step: 0,
    ...roundMark(round),
  };
}

// A primeira tela ainda sem escolha; com as quatro escolhidas, a final.
function firstOpenStep(picks) {
  const open = picks.indexOf(null);
  return open === -1 ? picks.length : open;
}

export function progressView(progress) {
  const screens = progress.groups.length;
  if (progress.step < screens) {
    return {
      kind: "vote",
      screen: progress.step,
      screens,
      cards: progress.groups[progress.step],
      selectedId: progress.picks[progress.step],
    };
  }
  if (progress.step === screens) return { kind: "final", cards: [...progress.picks], selectedId: progress.championId };
  return {
    kind: "confirm",
    championId: progress.championId,
    otherIds: progress.picks.filter((id) => id !== progress.championId),
  };
}

/** Um toque na tela de voto: guarda a escolha e segue para a próxima tela sem escolha. */
export function pickCard(progress, cardId) {
  const screen = progress.step;
  if (screen >= progress.groups.length || !progress.groups[screen].includes(cardId)) return progress;
  const previous = progress.picks[screen];
  const picks = progress.picks.map((id, index) => (index === screen ? cardId : id));
  return {
    ...progress,
    picks,
    championId: previous !== cardId && progress.championId === previous ? null : progress.championId,
    step: firstOpenStep(picks),
  };
}

/** Um toque na final: guarda a escolhida e segue para a confirmação. */
export function chooseChampion(progress, cardId) {
  const screens = progress.groups.length;
  if (progress.step !== screens || typeof cardId !== "string" || !progress.picks.includes(cardId)) return progress;
  return { ...progress, championId: cardId, step: screens + 1 };
}

export function goBack(progress) {
  return progress.step > 0 ? { ...progress, step: progress.step - 1 } : progress;
}

/**
 * O corpo da resposta, ou null enquanto faltar escolha. `round` é o número que
 * o servidor deu à rodada no sorteio: vai junto sempre que ele disse um. Um
 * servidor de antes das rodadas não diz, e recebe o corpo de sempre.
 */
export function responseBody(progress, round = 0) {
  if (isDuelProgress(progress)) return duelBody(progress, round);
  if (progress.picks.includes(null) || !progress.picks.includes(progress.championId)) return null;
  const body = { answerId: progress.answerId, pickIds: [...progress.picks], championId: progress.championId };
  return Number.isInteger(round) && round >= 1 ? { ...body, round } : body;
}

/**
 * Retoma o que estava salvo no aparelho quando o sorteio é o mesmo, da mesma
 * rodada. O que foi salvo é texto que qualquer um edita: cada campo é
 * conferido contra o sorteio. As escolhas de uma rodada não passam para outra,
 * nem o recibo.
 */
export function restoreProgress(saved, groups, uuid = newUuid, round = 1) {
  if (!saved || typeof saved !== "object" || !sameGroups(saved.groups, groups) || laterRound(saved.round) !== laterRound(round)) {
    return freshProgress(groups, uuid, round);
  }
  if (isDuelGroups(groups)) return restoreDuel(saved, groups, uuid, round);
  const screens = groups.length;
  const savedPicks = Array.isArray(saved.picks) ? saved.picks : [];
  const picks = groups.map((group, index) => (group.includes(savedPicks[index]) ? savedPicks[index] : null));
  const championId = picks.includes(saved.championId) && saved.championId !== null ? saved.championId : null;
  // O mais longe que o salvo pode levar: a primeira tela sem escolha; com as
  // quatro feitas, a final; com a escolhida válida, a confirmação.
  const open = firstOpenStep(picks);
  const furthest = open === screens && championId ? screens + 1 : open;
  const step = Number.isInteger(saved.step) ? Math.min(Math.max(0, saved.step), furthest) : open;
  return {
    groups: groups.map((group) => [...group]),
    picks,
    championId,
    answerId: typeof saved.answerId === "string" && UUID_PATTERN.test(saved.answerId) ? saved.answerId : uuid(),
    step,
    ...roundMark(round),
  };
}

// Duelo de duas fotos (ICM 83, #367) ----------------------------------------

const withoutDuel = (supers, duel) => (Array.isArray(supers) ? supers : []).filter((id) => !duel.includes(id));

/**
 * O duelo na tela: as duas cartas, a posição (`index` de `total`) e se dá
 * para voltar ao anterior. Com todos decididos (`complete`), fica o último,
 * com a escolha dele (`pickId`: a carta, ou "" se foi pulado) e se ela levou
 * superlike.
 */
export function duelView(progress) {
  const total = progress.groups.length;
  const complete = progress.step >= total;
  const index = complete ? total - 1 : Math.max(0, progress.step);
  const pickId = complete ? progress.picks[index] || "" : "";
  return {
    index,
    total,
    complete,
    cards: [...progress.groups[index]],
    pickId,
    superlike: Boolean(pickId) && (progress.supers || []).includes(pickId),
    canUndo: progress.step > 0,
  };
}

function decideDuel(progress, pick, superlike) {
  const duel = progress.groups[progress.step];
  const supers = withoutDuel(progress.supers, duel);
  return {
    ...progress,
    picks: progress.picks.map((id, index) => (index === progress.step ? pick : id)),
    supers: superlike ? [...supers, pick] : supers,
    step: progress.step + 1,
  };
}

/** Um toque numa das duas fotos: ela vence o duelo (com superlike, se pedido) e o próximo entra. */
export function duelPick(progress, cardId, { superlike = false } = {}) {
  const duel = progress.groups[progress.step];
  if (!duel || typeof cardId !== "string" || !duel.includes(cardId)) return progress;
  return decideDuel(progress, cardId, superlike === true);
}

/** Pular: o duelo fica sem escolha e o próximo entra. */
export function duelSkip(progress) {
  return progress.groups[progress.step] ? decideDuel(progress, "", false) : progress;
}

/** Voltar: o duelo anterior volta à tela sem escolha, para decidir de novo. */
export function duelUndo(progress) {
  if (progress.step <= 0) return progress;
  const step = Math.min(progress.step, progress.groups.length) - 1;
  return {
    ...progress,
    picks: progress.picks.map((id, index) => (index >= step ? null : id)),
    supers: withoutDuel(progress.supers, progress.groups[step]),
    step,
  };
}

/**
 * O corpo da resposta de uma rodada de duelos, ou null enquanto faltar duelo
 * por decidir: uma entrada por duelo ("" no pulado) e as escolhidas com
 * superlike, na ordem dos duelos. Com o tempo do lote medido (`ms`, ICM 86),
 * vai também `duelMs`, um tempo por duelo; sem ele, o corpo é o de antes.
 */
export function duelBody(progress, round = 0) {
  if (!isDuelProgress(progress) || progress.picks.some((pick) => typeof pick !== "string")) return null;
  const supers = new Set(Array.isArray(progress.supers) ? progress.supers : []);
  const duelMs = validTimes(progress.ms, progress.groups.length);
  const body = {
    answerId: progress.answerId,
    pickIds: [...progress.picks],
    superIds: progress.picks.filter((id) => id !== "" && supers.has(id)),
    ...(duelMs ? { duelMs } : {}),
  };
  return Number.isInteger(round) && round >= 1 ? { ...body, round } : body;
}

// O que estava salvo de uma rodada de duelos. Vale até o primeiro duelo sem
// decisão válida: dali em diante, tudo volta a ficar por decidir. O tempo
// medido (`ms`, ICM 86) volta inteiro quando está bem formado: o duelo que
// volta a ser decidido soma ao que já tinha.
function restoreDuel(saved, groups, uuid, round) {
  const savedPicks = Array.isArray(saved.picks) ? saved.picks : [];
  let decided = 0;
  while (decided < groups.length && (savedPicks[decided] === "" || groups[decided].includes(savedPicks[decided]))) decided += 1;
  const step = Number.isInteger(saved.step) ? Math.min(Math.max(0, saved.step), decided) : decided;
  const picks = groups.map((_group, index) => (index < step ? savedPicks[index] : null));
  const supers = [...new Set(Array.isArray(saved.supers) ? saved.supers : [])]
    .filter((id) => typeof id === "string" && id !== "" && picks.includes(id));
  const ms = validTimes(saved.ms, groups.length);
  return {
    groups: groups.map((group) => [...group]),
    picks,
    championId: null,
    supers,
    answerId: typeof saved.answerId === "string" && UUID_PATTERN.test(saved.answerId) ? saved.answerId : uuid(),
    step,
    ...roundMark(round),
    ...(ms ? { ms } : {}),
  };
}

// Tempo de decisão e aviso do duelo (ICM 86, #373, decisão 0015) ------------
//
// O aplicativo mede quanto a pessoa leva em cada duelo e manda junto das
// escolhas do lote (`duelMs`). O tempo fica guardado com as escolhas, em
// `ms`: um número por duelo, em milissegundos. É só dado: não muda escolha,
// ordem nem tela. Um lote sem `ms` (guardado pelo aplicativo de antes, já
// com escolhas) segue sem tempo: nada é inventado.

const isMs = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
const wholeMs = (value) => Math.max(0, Math.min(DUEL_MS_MAX, Math.round(value)));

// Os tempos de um lote, conferidos: um por duelo, inteiros de 0 ao teto. O
// que foi salvo é texto que qualquer um edita: lista torta vale como ausente.
function validTimes(times, duels) {
  return Array.isArray(times) && times.length === duels && times.every(isMs) ? times.map(wholeMs) : null;
}

/**
 * Os tempos com que o relógio retoma um lote: os guardados com as escolhas;
 * zero em cada duelo num lote ainda não tocado; null (tempo desconhecido)
 * num lote já começado sem tempo guardado.
 */
export function duelTimes(progress) {
  if (!isDuelProgress(progress)) return null;
  const saved = validTimes(progress.ms, progress.groups.length);
  if (saved) return saved;
  return progress.step === 0 && !hasStartedPicks(progress) ? progress.groups.map(() => 0) : null;
}

/** As escolhas do lote com os tempos do relógio; sem tempo conhecido, sem `ms`. */
export function withDuelTimes(progress, times) {
  const next = { ...progress };
  delete next.ms;
  const valid = isDuelProgress(progress) ? validTimes(times, progress.groups.length) : null;
  return valid ? { ...next, ms: valid } : next;
}

/**
 * O relógio dos duelos de um lote. Conta o tempo de decisão do duelo que
 * está na tela, só com a página visível (`setVisible`). Cada duelo soma tudo
 * o que passou na tela: voltar a ele com "Voltar" continua a conta. `now`
 * devolve o instante em milissegundos e vem de fora, para o teste andar o
 * tempo.
 *
 * - `load(list)`: os tempos com que o lote começa (ver duelTimes). Com null
 *   o tempo é desconhecido e nada é contado.
 * - `enter(index)`: o duelo foi desenhado, mas as fotos ainda não estão
 *   prontas. Esse trecho é só espera: não entra no tempo, a não ser que a
 *   decisão chegue antes das fotos.
 * - `show(index)`: as fotos ficaram prontas e o toque foi liberado. O tempo
 *   de decisão corre daqui; a espera é descartada.
 * - `decide()`: a pessoa decidiu (escolha, superlike ou pulo). Se as fotos
 *   não chegaram a ficar prontas (o "Pular" não espera por elas), vale a
 *   espera desde que o duelo foi desenhado: uma decisão nunca fica com zero
 *   por falta de medida.
 * - `stop()`: o duelo saiu da tela sem decisão (a tela foi redesenhada, ou a
 *   pessoa voltou ao anterior). Fica o que já contou; a espera é descartada.
 * - `adopt(list)`: troca os tempos pelos que outra aba guardou, sem tirar o
 *   duelo da tela: a conta dele segue daqui, a partir do que foi guardado.
 * - `times()`: um inteiro por duelo, até o teto de 10 minutos, com o trecho
 *   que está correndo; ou null.
 */
export function duelClock({ now = () => Date.now(), visible = true } = {}) {
  let times = null;
  // O duelo na tela, ou -1.
  let duel = -1;
  // As fotos dele já ficaram prontas: o trecho que corre é tempo de decisão.
  let ready = false;
  // Antes disso, quanto a página visível esperou com o duelo desenhado.
  let waited = 0;
  // Quando começou o trecho que está correndo, ou null com o relógio parado.
  let since = null;
  let shown = visible === true;
  const parse = (list) => (Array.isArray(list) && list.every(isMs) ? list.map(wholeMs) : null);
  const counting = () => times !== null && duel >= 0 && duel < times.length;
  const elapsed = () => {
    if (since === null || !counting()) return 0;
    const span = now() - since;
    // Um relógio que anda para trás não desconta tempo.
    return Number.isFinite(span) && span > 0 ? span : 0;
  };
  const add = (span) => {
    times[duel] = Math.min(DUEL_MS_MAX, times[duel] + span);
  };
  // Fecha o trecho que corre: tempo de decisão com as fotos prontas, espera antes disso.
  const settle = () => {
    const span = elapsed();
    if (counting()) {
      if (ready) add(span);
      else waited = Math.min(DUEL_MS_MAX, waited + span);
    }
    since = null;
  };
  const resume = () => {
    since = shown && counting() ? now() : null;
  };
  const leave = () => {
    duel = -1;
    ready = false;
    waited = 0;
  };
  return {
    load(list) {
      since = null;
      leave();
      times = parse(list);
    },
    enter(index) {
      settle();
      leave();
      duel = Number.isInteger(index) ? index : -1;
      resume();
    },
    show(index) {
      settle();
      if (index !== duel) {
        leave();
        duel = Number.isInteger(index) ? index : -1;
      }
      ready = true;
      waited = 0;
      resume();
    },
    decide() {
      settle();
      if (counting() && !ready) add(waited);
      leave();
    },
    stop() {
      settle();
      leave();
    },
    adopt(list) {
      settle();
      times = parse(list);
      resume();
    },
    setVisible(value) {
      settle();
      shown = value === true;
      resume();
    },
    times() {
      if (times === null) return null;
      const running = ready ? elapsed() : 0;
      return times.map((value, index) => wholeMs(index === duel ? value + running : value));
    },
  };
}

// O aviso em cima do duelo: por que aquela dupla apareceu. O motivo vem do
// servidor com o lote (`draw.reasons`, ver duelReason em shared/duel-order.js).
const DUEL_NOTICES = Object.freeze({
  tiebreak: Object.freeze({ label: "Tira-teima", text: "suas respostas se cruzaram" }),
  proof: Object.freeze({ label: "Confirmando", text: "só para ter certeza" }),
});

/**
 * O aviso de um motivo: a primeira palavra (`label`, mais forte na tela) e o
 * resto da frase (`text`). Sem motivo, ou com motivo que este aplicativo não
 * conhece, null: fica a linha de ajuda do duelo.
 */
export function duelNotice(reason) {
  return typeof reason === "string" && Object.hasOwn(DUEL_NOTICES, reason) ? DUEL_NOTICES[reason] : null;
}

/** A frase inteira do aviso, como a pessoa lê. */
export const duelNoticeText = (notice) => `${notice.label} · ${notice.text}`;

/**
 * Os motivos do lote, um por duelo de `groups`, lidos do sorteio. O servidor
 * de antes não manda `reasons`, e lista de outro tamanho não se alinha aos
 * duelos: nos dois casos, nenhum duelo leva aviso. Motivo desconhecido vale
 * como sem motivo.
 */
export function lotReasons(draw, groups) {
  const total = Array.isArray(groups) ? groups.length : 0;
  const reasons = draw?.reasons;
  if (!Array.isArray(reasons) || reasons.length !== total) return Array.from({ length: total }, () => "");
  return reasons.map((reason) => (duelNotice(reason) ? reason : ""));
}

// A faixa "A seguir", embaixo do duelo (ICM 87, #375, decisão 0016): no
// máximo 6 próximas pesquisas.
export const DUEL_SUGGESTIONS_MAX = 6;

/** A família do assunto: "Política 2026" e "Política" são da mesma. */
export const subjectFamily = (text) => String(text || "").trim().split(/\s+/)[0].toLowerCase();

/**
 * A lista da faixa "A seguir". Cada item é `{ kind, id, title }`, com `kind`
 * "created" (pesquisa criada, que leva também `coverPhotoId`) ou "site".
 *
 * - Primeiro os itens do feed da pessoa (`feedItems`, como `GET /api/feed`
 *   os manda), na ordem do servidor: de quem ela segue, indicações e
 *   pesquisas do PoliMatch. O marcador "Você está em dia" sai.
 * - Depois as pesquisas abertas do site (`siteSurveys`, na ordem da capa) que
 *   ainda não entraram: as do mesmo assunto (`family`) primeiro, como na
 *   folha "Trocar".
 * - Nunca a pesquisa da tela (`currentId`), nenhuma pesquisa duas vezes, e no
 *   máximo `limit` itens.
 *
 * Entrada que não é lista e item sem id ou sem título são ignorados.
 */
export function duelSuggestions({ feedItems, currentId = "", siteSurveys, family = "", limit = DUEL_SUGGESTIONS_MAX } = {}) {
  const max = Number.isInteger(limit) && limit > 0 ? limit : 0;
  const list = [];
  const taken = new Set([typeof currentId === "string" ? currentId : ""]);
  const add = (kind, id, text, more = {}) => {
    const title = typeof text === "string" ? text.trim() : "";
    if (list.length >= max || typeof id !== "string" || !id || !title || taken.has(id)) return;
    taken.add(id);
    list.push({ kind, id, title, ...more });
  };
  for (const item of Array.isArray(feedItems) ? feedItems : []) {
    const survey = item?.survey;
    if (!survey || typeof survey !== "object") continue;
    if (item.kind === "following" || item.kind === "suggested") {
      add("created", survey.id, survey.title, { coverPhotoId: typeof survey.coverPhotoId === "string" ? survey.coverPhotoId : "" });
    } else if (item.kind === "sponsored") {
      add("site", survey.surveyId, survey.question);
    }
  }
  const open = (Array.isArray(siteSurveys) ? siteSurveys : []).filter((survey) => survey && typeof survey === "object");
  const sameFamily = (survey) => subjectFamily(survey.subject) === family;
  for (const survey of [...open.filter(sameFamily), ...open.filter((survey) => !sameFamily(survey))]) {
    add("site", survey.id, survey.question);
  }
  return list;
}

/**
 * Marca curta da identidade (FNV-1a de 32 bits). Serve só para saber se o que
 * está salvo é de quem está com a chave agora; a chave em si não é copiada.
 */
export function identityTag(key) {
  if (typeof key !== "string" || key === "") return "";
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function parseSaved(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/**
 * O registro de uma pesquisa no armazenamento, ou null. Depois de registrada,
 * o aparelho guarda só que a pessoa respondeu (`answered`), nunca a escolha:
 * quem mostra a escolha é o servidor. Numa rodada nova em andamento o registro
 * tem as duas coisas: `answered`, das rodadas anteriores, e as escolhas da
 * rodada que ainda não foi confirmada.
 */
export function readSavedProgress(text, surveyId) {
  const record = parseSaved(text)[surveyId];
  if (!record || typeof record !== "object" || Array.isArray(record)) return null;
  return {
    identity: typeof record.identity === "string" ? record.identity : "",
    progress: record.progress && typeof record.progress === "object" ? record.progress : null,
    answered: record.answered === true,
  };
}

/** O texto a gravar, preservando o que estiver salvo de outras pesquisas. */
export function savedProgressText(text, surveyId, { identity = "", progress = null, answered = false }) {
  return JSON.stringify({ ...parseSaved(text), [surveyId]: { identity, progress, answered: answered === true } });
}

// Capa com várias pesquisas -------------------------------------------------

/** A pesquisa pedida no endereço (`?p=<código>`), ou "" quando não há uma válida. */
export function surveyIdFromSearch(search, surveys = PHOTO_SURVEYS) {
  const requested = new URLSearchParams(typeof search === "string" ? search : "").get("p") || "";
  return surveys.some((survey) => survey.id === requested) ? requested : "";
}

/**
 * O cartão "Ver meu resultado" do feed pede o resultado (`ver=resultado`,
 * ICM 76, #354): noutro aparelho, sem registro local, a página abriria a
 * entrada com "Começar". O pedido só lê; nunca emite rodada.
 */
export function resultRequested(search) {
  return new URLSearchParams(typeof search === "string" ? search : "").get("ver") === "resultado";
}

/**
 * O destino de um link dentro da página da pesquisa (ICM 77, #356): `""` para
 * a capa, `?p=<código>` para uma pesquisa (com `&ver=resultado` quando o link
 * pede o resultado), e `null` para tudo que não é esta página (outra página do
 * site, outro endereço). Um código que o app não conhece vale como a capa,
 * como na abertura da página.
 */
export function inPageSearch(href, base, surveys = PHOTO_SURVEYS) {
  let url;
  let here;
  try {
    here = new URL(base);
    url = new URL(href, here);
  } catch {
    return null;
  }
  const page = (path) => path.replace(/index\.html$/, "");
  if (url.origin !== here.origin || page(url.pathname) !== page(here.pathname)) return null;
  const id = surveyIdFromSearch(url.search, surveys);
  if (!id) return "";
  return `?p=${encodeURIComponent(id)}${resultRequested(url.search) ? "&ver=resultado" : ""}`;
}

function savedRecords(text, tag, surveys) {
  if (!tag) return [];
  return surveys
    .map((survey) => ({ id: survey.id, record: readSavedProgress(text, survey.id) }))
    .filter(({ record }) => record && record.identity === tag);
}

/** As pesquisas que este aparelho sabe respondidas pela identidade `tag`, na ordem da capa. */
export function answeredSurveyIds(text, tag, surveys = PHOTO_SURVEYS) {
  return savedRecords(text, tag, surveys).filter(({ record }) => record.answered).map(({ id }) => id);
}

/**
 * A pessoa já decidiu algo neste sorteio: escolheu uma carta ou pulou um
 * duelo ("" nas escolhas). Só `null` é duelo ainda por decidir.
 */
export function hasStartedPicks(progress) {
  return Array.isArray(progress?.picks) && progress.picks.some((pick) => typeof pick === "string");
}

/** O registro guarda as escolhas de uma rodada mais nova que `round`. */
export function savedLaterRound(record, round = 1) {
  return Boolean(record?.progress) && laterRound(record.progress.round) > laterRound(round);
}

/**
 * Outra aba registrou a resposta da rodada que esta aba tem na tela (`round`):
 * o registro diz que a pessoa respondeu e não guarda mais escolha pela metade,
 * ou já guarda as escolhas de uma rodada mais nova. Durante uma rodada nova
 * `answered` já é verdadeiro, e as escolhas dessa mesma rodada continuam lá.
 */
export function answeredElsewhere(record, round = 1) {
  if (!record?.answered) return false;
  return !record.progress || savedLaterRound(record, round);
}

/**
 * A pesquisa que esta identidade deixou pela metade neste aparelho, ou "".
 * Só conta quem já escolheu ao menos uma carta: um sorteio emitido e não
 * tocado não tira a pessoa da capa. Numa pesquisa já respondida, só contam as
 * escolhas de uma rodada nova (da segunda em diante).
 */
export function inProgressSurveyId(text, tag, surveys = PHOTO_SURVEYS) {
  return inProgressSurveyIds(text, tag, surveys)[0] || "";
}

/** Todas as pesquisas que esta identidade deixou pela metade neste aparelho, na ordem da capa (ICM 76, #354). */
export function inProgressSurveyIds(text, tag, surveys = PHOTO_SURVEYS) {
  return savedRecords(text, tag, surveys).filter(({ record }) => hasStartedPicks(record.progress)
    && (!record.answered || laterRound(record.progress.round) >= 2)).map(({ id }) => id);
}

/** A primeira pesquisa aberta que a pessoa ainda não respondeu, ou "". */
export function featuredSurveyId(views, answeredIds) {
  const featured = views.find((view) => view.status === "open" && !answeredIds.includes(view.id));
  return featured ? featured.id : "";
}

/** Depois de responder `currentId`: a primeira pesquisa sem resposta, fora ela. */
export function nextSurveyId(currentId, answeredIds, surveys = PHOTO_SURVEYS) {
  const next = surveys.find((survey) => survey.id !== currentId && !answeredIds.includes(survey.id));
  return next ? next.id : "";
}

// Rodadas (ICM 75, #350) ----------------------------------------------------

const isCount = (value) => Number.isInteger(value) && value >= 0;

/** O estado de quem não tem notícia de rodadas: é o de um servidor de antes delas. */
export const NO_ROUNDS = Object.freeze({ round: 0, progress: null, lastAnswered: null, open: false });

/**
 * O que o servidor disse sobre as rodadas, no sorteio ou na resposta: o número
 * da rodada devolvida (`round`), o progresso da pessoa (`progress`), a última
 * rodada que ela respondeu (`lastAnswered`) e se a rodada devolvida ainda está
 * sem resposta (`open`). Cada campo é conferido; o que vier torto vale como
 * não dito. Um servidor de antes das rodadas não manda nenhum deles: aí o
 * resultado é NO_ROUNDS e as telas ficam como eram.
 */
export function roundState(result) {
  const round = Number.isInteger(result?.round) && result.round >= 1 ? result.round : 0;
  if (!round) return NO_ROUNDS;
  const raw = result.progress;
  const progress = raw && typeof raw === "object" && isCount(raw.answeredRounds) && isCount(raw.seenPairs)
    && Number.isInteger(raw.totalPairs) && raw.totalPairs > 0
    ? {
      answeredRounds: raw.answeredRounds,
      seenPairs: Math.min(raw.seenPairs, raw.totalPairs),
      totalPairs: raw.totalPairs,
      canContinue: raw.canContinue === true,
      // Os números da barra do duelo (ICM 85, #371): só de um servidor que os manda.
      ...(isCount(raw.answeredDuels) && isCount(raw.remainingDuels) ? { answeredDuels: raw.answeredDuels, remainingDuels: raw.remainingDuels } : {}),
    }
    : null;
  const last = result.lastAnswered;
  const lastAnswered = last && typeof last === "object" && Number.isInteger(last.round) && last.round >= 1
    && last.response && typeof last.response === "object"
    ? { round: last.round, response: last.response }
    : null;
  return { round, progress, lastAnswered, open: !result.response };
}

/**
 * A rodada que a pessoa pode jogar agora nesta pesquisa, ou 0 quando não há
 * uma. Há quando a pesquisa está aberta (`status`) e o servidor disse que cabe
 * outra rodada, ou quando ele já emitiu uma rodada nova que ainda não tem
 * resposta. É o que decide se "Mais uma rodada" aparece, na resposta
 * registrada e na capa.
 */
export function nextRoundNumber(state, status) {
  const progress = state?.progress;
  if (status !== "open" || !progress) return 0;
  if (progress.canContinue && progress.seenPairs < progress.totalPairs) return progress.answeredRounds + 1;
  return state.open && state.lastAnswered ? state.round : 0;
}

// O andamento em palavras. Um servidor do duelo esperto (ICM 85, #371) manda a
// estimativa de quantos duelos faltam, e a linha diz isso; um de antes só
// sabe quantas duplas a pessoa viu.
const countsDuels = (progress) => isCount(progress?.answeredDuels) && isCount(progress?.remainingDuels);
const leftLine = (count) => (count === 1 ? "Falta cerca de 1 duelo." : `Faltam cerca de ${count} duelos.`);

/** O mais cheia que a barra fica enquanto ainda há duelo por fazer. */
export const DUEL_BAR_CEILING = 0.995;

/**
 * A barra do duelo (ICM 85, #371): quanto da pesquisa a pessoa já fez (`value`,
 * de 0 a DUEL_BAR_CEILING) e quantos duelos faltam, mais ou menos (`left`).
 * `progress` é o do sorteio do lote (roundState), com os duelos feitos antes
 * dele e a estimativa do servidor; `lot` é o tamanho do lote e `answered`
 * quantos duelos dele já estão decididos. `floor` é onde a barra estava no fim
 * do lote anterior.
 * Cada duelo decidido cobre a parte dele do que falta até o fim, contando um
 * duelo a mais do que a estimativa: assim a barra anda em todo duelo, não
 * chega ao fim enquanto há duelo e, se a estimativa cresce (a pessoa se
 * contradisse ou pulou), segue de onde estava, em passos menores, sem voltar
 * e sem parar. Com a estimativa certa, é a conta simples: feitos sobre
 * feitos mais os que faltam mais um. Sem os números do servidor, null: não há
 * barra.
 */
export function duelBar(progress, lot, answered, floor = 0) {
  if (!countsDuels(progress)) return null;
  const size = isCount(lot) ? lot : 0;
  const decided = Math.min(isCount(answered) ? answered : 0, size);
  const left = Math.max(progress.remainingDuels, size);
  if (!(progress.answeredDuels + left)) return null;
  const span = left + 1;
  const base = Number.isFinite(floor) ? Math.min(Math.max(floor, 0), DUEL_BAR_CEILING) : 0;
  const start = Math.max(base, progress.answeredDuels / (progress.answeredDuels + span));
  const value = start + (1 - start) * (decided / span);
  return { value: Math.min(value, DUEL_BAR_CEILING), left: left - decided };
}

const REGISTERED_HINT = "Obrigado por participar. Sua resposta está registrada e não pode ser trocada nesta pesquisa.";
const ROUND_REGISTERED_HINT = "A escolha desta rodada está registrada e não pode ser trocada.";

/**
 * Os textos da resposta registrada: o texto de apoio (`hint`), a linha dos
 * confrontos (`line`) e a rodada que "Mais uma rodada" abre (`next`, 0 sem o
 * botão). Com rodada por jogar, a linha diz quantos duelos faltam, pela
 * estimativa do servidor (de um servidor de antes do duelo esperto, quantos
 * confrontos a pessoa já viu); concluída a pesquisa, diz isso. Sem notícia de
 * rodadas, ou com a pesquisa fora da janela, o texto é o de antes das
 * rodadas, sem linha e sem botão.
 */
export function registeredCopy(state, status) {
  const progress = state?.progress;
  const next = nextRoundNumber(state, status);
  const allSeen = Boolean(progress) && progress.seenPairs >= progress.totalPairs;
  if (!progress || status !== "open" || (!next && !allSeen)) return { hint: REGISTERED_HINT, line: "", next: 0 };
  return {
    hint: ROUND_REGISTERED_HINT,
    line: countsDuels(progress)
      ? allSeen ? "Você concluiu esta pesquisa." : leftLine(progress.remainingDuels)
      : allSeen ? "Você viu todos os confrontos desta pesquisa." : `Você já viu ${progress.seenPairs} de ${progress.totalPairs} confrontos.`,
    next: allSeen ? 0 : next,
  };
}

/**
 * O destaque da capa, nesta ordem: a pesquisa que ficou pela metade neste
 * aparelho (`resume`); a primeira aberta que a pessoa ainda não respondeu
 * (`start`); a primeira em que ainda há rodada por jogar (`more`, com o número
 * da rodada); nenhuma. `rounds` é o que o servidor disse de cada pesquisa, por
 * código (um Map de roundState): a capa só o tem para as pesquisas que este
 * aparelho sabe respondidas.
 */
export function coverFeature(views, { pendingId = "", answeredIds = [], rounds = new Map() } = {}) {
  if (pendingId && views.some((view) => view.id === pendingId && view.status === "open")) return { id: pendingId, mode: "resume", round: 0 };
  const unanswered = featuredSurveyId(views, answeredIds);
  if (unanswered) return { id: unanswered, mode: "start", round: 0 };
  for (const view of views) {
    const round = nextRoundNumber(rounds.get(view.id), view.status);
    if (round) return { id: view.id, mode: "more", round };
  }
  return { id: "", mode: "", round: 0 };
}

// Rodada contínua e resultado da pessoa (ICM 76, #354) -----------------------

/**
 * O que vem depois de confirmar uma rodada. `next`: a rodada seguinte abre
 * sozinha, porque a pesquisa está aberta e ainda há confronto por ver.
 * `result`: o servidor conhece rodadas e não há outra para abrir, então a
 * tela vai para o resultado. `done`: servidor de antes das rodadas; a tela é
 * a resposta registrada de sempre.
 */
export function afterConfirm(state, status) {
  if (!state?.round) return "done";
  return nextRoundNumber(state, status) ? "next" : "result";
}

/**
 * Ao abrir uma pesquisa já respondida, sem toque, a tela é o resultado mesmo
 * que o servidor tenha uma rodada emitida e ainda sem resposta: só quem já
 * escolheu carta nela neste aparelho volta direto para o voto. Assim abrir a
 * página nunca leva a pessoa a uma rodada que ela não começou.
 */
export function resultOnOpen(state, { auto = false, hasPicks = false } = {}) {
  return auto && Boolean(state?.lastAnswered) && state.open === true && !hasPicks;
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const RANK_SIZE = 5;

/**
 * O resultado prévio na tela: a primeira colocada (`first`), as seguintes até
 * completar cinco (`rest`), e as linhas de rodadas e confrontos. `result` é o
 * que `GET …/result` devolveu; `state`, o roundState do último sorteio ou
 * resposta; `known` diz se a carta existe no catálogo do app. Carta que o app
 * não conhece não entra, e o que vier torto vale como resultado vazio.
 */
export function resultSummary(result, state, known = () => true) {
  const ranking = Array.isArray(result?.ranking) ? result.ranking : [];
  const ids = [];
  for (const entry of ranking) {
    const id = entry?.cardId;
    if (typeof id === "string" && known(id) && !ids.includes(id)) ids.push(id);
    if (ids.length === RANK_SIZE) break;
  }
  // Votos da pessoa (pedido de 02/12/2026): cada toque numa carta, nas telas
  // e na final, é um voto. Por carta, vitórias em tela mais vitórias na final;
  // o total soma o ranking inteiro, não só as cinco primeiras.
  const votesOf = (entry) => (isCount(entry?.screenWins) ? entry.screenWins : 0) + (isCount(entry?.finalWins) ? entry.finalWins : 0);
  const votes = {};
  // Superlikes da pessoa em cada carta (ICM 83, #367): explicam por que uma
  // carta com menos votos fica à frente.
  const superLikes = {};
  // Pontos de cada carta (ICM 85, #371): no duelo a ordem é por eles (as
  // cartas que a foto deixou para trás, mais o superlike), e não pelos votos.
  const points = {};
  let totalVotes = 0;
  for (const entry of ranking) {
    totalVotes += votesOf(entry);
    if (ids.includes(entry?.cardId) && !(entry.cardId in votes)) {
      votes[entry.cardId] = votesOf(entry);
      superLikes[entry.cardId] = isCount(entry.superLikes) ? entry.superLikes : 0;
      points[entry.cardId] = Number.isFinite(entry.points) && entry.points >= 0 ? entry.points : 0;
    }
  }
  const answered = isCount(result?.answeredRounds) ? result.answeredRounds : (state?.progress?.answeredRounds ?? 0);
  const progress = state?.progress;
  // No duelo esperto a linha diz quantos duelos faltam; concluída a pesquisa,
  // não diz nada (a tela já diz "Você concluiu esta pesquisa").
  const seen = !progress
    ? ""
    : countsDuels(progress)
      ? progress.seenPairs >= progress.totalPairs ? "" : leftLine(progress.remainingDuels)
      : progress.seenPairs >= progress.totalPairs
        ? "Você viu todos os confrontos desta pesquisa."
        : `Você viu ${progress.seenPairs} de ${progress.totalPairs} confrontos.`;
  return {
    first: ids[0] || "",
    rest: ids.slice(1),
    answeredRounds: answered,
    votes,
    superLikes,
    points,
    totalVotes,
    votesLine: totalVotes ? `${plural(totalVotes, "voto seu", "votos seus")} até agora.` : "",
    roundsLine: answered ? `${plural(answered, "rodada respondida", "rodadas respondidas")}.` : "",
    seenLine: seen,
  };
}

// Resultado final (ICM 82, #362) -------------------------------------------

/**
 * A tela de resultado é a final quando a pesquisa está fechada: vale o que o
 * servidor disse no resultado (`result.status`) e, sem isso (um servidor de
 * antes desta etapa), o estado da pesquisa lida pela página.
 */
export function isFinalResult(result, surveyStatus) {
  const status = typeof result?.status === "string" ? result.status : surveyStatus;
  return status === "closed";
}

/** "1 voto", "12 votos". */
export const votesText = (count) => plural(count, "voto", "votos");

/** "1 ponto", "4 pontos", "12,4 pontos": uma casa, com vírgula, só quando precisa. */
export function pointsText(points) {
  const value = Number.isFinite(points) && points >= 0 ? Math.round(points * 10) / 10 : 0;
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
  return `${text} ${value === 1 ? "ponto" : "pontos"}`;
}

/**
 * O resultado geral na tela, a partir de `overall` do servidor: até cinco
 * cartas, cada uma com votos e pontos, e as linhas de votos e de pessoas.
 * Carta que o app não conhece não entra. Sem `overall`, ou torto, devolve
 * null: a tela diz que o geral não está disponível. Com o ranking vazio
 * (menos de 5 pessoas), `first` é "" e `people` diz quantas responderam.
 */
export function overallSummary(result, known = () => true) {
  const overall = result?.overall;
  if (!overall || typeof overall !== "object" || !Array.isArray(overall.ranking)) return null;
  const ranking = [];
  for (const entry of overall.ranking) {
    const id = entry?.cardId;
    if (typeof id !== "string" || !known(id) || ranking.some((item) => item.cardId === id)) continue;
    ranking.push({
      cardId: id,
      votes: isCount(entry.votes) ? entry.votes : 0,
      points: Number.isFinite(entry.points) && entry.points >= 0 ? entry.points : 0,
    });
    if (ranking.length === RANK_SIZE) break;
  }
  const people = isCount(overall.people) ? overall.people : 0;
  const rankedPeople = isCount(overall.rankedPeople) ? Math.min(overall.rankedPeople, people) : 0;
  const votes = isCount(overall.votes) ? overall.votes : 0;
  const peopleLine = !rankedPeople
    ? ""
    : people > rankedPeople
      ? `Somado de ${rankedPeople} das ${people} pessoas que responderam: o geral conta pessoas em blocos de 5.`
      : `Somado de ${plural(rankedPeople, "pessoa", "pessoas")}.`;
  return {
    first: ranking[0]?.cardId || "",
    ranking,
    people,
    rankedPeople,
    votes,
    votesLine: votes ? `${votesText(votes)} no total.` : "",
    peopleLine,
  };
}

/** A aba que abre no resultado final: "geral" quando há geral para mostrar, senão "voce". */
export function finalTabOnOpen(overall) {
  return overall?.first ? "geral" : "voce";
}

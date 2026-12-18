import "./install-error-reporter.js";
import "./photo-survey.css";
import "./site-menu.css";
import "./social.css";
import "./photo-duel.css";
import CELEBRITIES from "./celebrity-cards.json" with { type: "json" };
import CLOTHES from "./clothes-cards.json" with { type: "json" };
import ARTS from "./political-chromas.json" with { type: "json" };
import { PHOTO_SURVEYS, photoSurveyById, photoSurveyStatus } from "../../shared/photo-survey.js";
import { mixEnabled, mixQueue } from "./mix-preference.js";
import { STATES, formatCpf } from "../../shared/registration.js";
import { signInWithGoogleCredential } from "./account-session.js";
import { drawPhotoSurvey, loadMyProfile, loadPhotoSurvey, loadPhotoSurveyResult, registerCpf, respondPhotoSurvey, updateRegistration } from "./api.js";
import { loadCityLists, mountCityField } from "./city-field.js";
// Só o endereço do arquivo de municípios entra aqui; o conteúdo é baixado à
// parte, quando um formulário precisa da lista (ICM 88).
import municipiosUrl from "../../shared/municipios-data.json?url";
import { googleLoginReady, mountGoogleButton } from "./google-login.js";
import { clearPanelMark } from "./panel-signal.js";
import { createdPhotoSurvey } from "../../shared/social.js";
import { drawCreatedSurvey, loadCreatedSurvey, loadCreatedSurveyResult, respondCreatedSurvey, sendSuggestionTap } from "./social-api.js";
import { createSocialPages } from "./social-page.js";
import { routeFromSearch, pageSearch, socialHref, tabForRoute } from "./social-routes.js";
import { avatarMarkup } from "./social-view.js";
import { safeStorage } from "./safe-storage.js";
import { announceFirstPaint } from "./app-launch.js";
import {
  NO_ROUNDS,
  PHOTO_SURVEY_STORAGE_KEY,
  afterConfirm,
  answeredElsewhere,
  answeredSurveyIds,
  chooseChampion,
  coverFeature,
  duelBar,
  duelClock,
  duelNotice,
  duelPick,
  duelSkip,
  duelSuggestions,
  duelTimes,
  duelUndo,
  duelView,
  entryCardIdsFor,
  finalTabOnOpen,
  finalTitleFor,
  goBack,
  hasStartedPicks,
  identityTag,
  inProgressSurveyIds,
  isDuelProgress,
  isFinalResult,
  lotReasons,
  nextRoundNumber,
  nextSurveyId,
  overallSummary,
  pickCard,
  pointsText,
  progressView,
  readSavedProgress,
  registeredCopy,
  responseBody,
  restoreProgress,
  resultOnOpen,
  resultRequested,
  resultSummary,
  roundState,
  sameGroups,
  sampleCards,
  savedLaterRound,
  savedProgressText,
  subjectFamily,
  votesText,
  withDuelTimes,
} from "./photo-survey-flow.js";
import {
  EMPTY_REGISTRATION_FORM,
  caretAfterDigits,
  registrationBody,
  registrationFormMarkup,
  registrationProblem,
  registrationRefusal,
  registrationUpdateBody,
  registrationUpdateMarkup,
  registrationUpdateProblem,
  registrationUpdateRefusal,
  signInMarkup,
} from "./registration-view.js";
import { feedEntries, feedHref, profileState } from "./profile-view.js";
import { CHOICE_LABELS, RESULT_LABELS, shareChoice, shareImage, sharePlan, sharePreviewMarkup } from "./share-choice.js";
import { accountKind, menuButtonMarkup, mountSiteMenu, upcomingSectionMarkup } from "./site-menu.js";

// Pesquisa por foto (ICM 68, #324), que desde a ICM 69 (#331) é a capa do
// site. Abrir esta página não grava nada: o sorteio nasce no toque em
// "Começar", e a resposta só vai para o servidor no toque da final. Até lá as
// escolhas ficam neste aparelho. Depois de registrada, o aparelho guarda só
// que a pessoa respondeu: a escolha vem sempre do servidor.
//
// Desde a ICM 71 (#336) só responde quem entrou com Google e tem cadastro com
// CPF. Esta página não cria mais jogador sem conta: sem a conta, "Começar"
// leva à entrada; com a conta e sem cadastro, ao formulário. Quem decide se
// falta o cadastro é o servidor, no pedido de sorteio.
//
// Desde a ICM 70 (#334) há mais de uma pesquisa. `/` é a capa: a entrada da
// pesquisa em destaque e, abaixo, as outras. `/?p=<código>` abre uma pesquisa.
// Tudo aqui vale para uma pesquisa por vez, a de `surveyId`; trocar de
// pesquisa sem recarregar (ICM 77) zera o estado dela (`resetSurveyState`).
//
// Desde a ICM 75 (#350) a pesquisa tem rodadas: depois de responder, a pessoa
// pode jogar outra, com outros grupos, enquanto houver confronto entre cartas
// que ela ainda não viu. Quem monta cada rodada e diz se cabe outra é o
// servidor. Um servidor de antes das rodadas não diz nada disso, e as telas
// ficam como eram.
//
// Desde a ICM 76 (#354, decisão 0008) as rodadas seguem sem perguntar: ao
// confirmar, a tela diz "Rodada registrada" e a seguinte abre sozinha
// (sorteio com `next: true`), enquanto houver confronto por ver e a pesquisa
// estiver aberta; senão, a tela vai para o resultado da pessoa. Abrir a página
// de uma pesquisa já respondida, sem toque, mostra o resultado com "Continuar
// votando": abrir a página nunca emite rodada. Quem entrou com Google vê na
// capa o feed das pesquisas, que só lê (as pesquisas e o perfil da conta).
//
// Desde a ICM 77 (#356, decisão 0009) não há tela de confirmar: o toque na
// carta da final manda a resposta (com trava contra o toque repetido), e uma
// falha de rede deixa a escolha marcada, com "Tentar de novo". Para quem
// entrou com Google, ir do feed a uma pesquisa e voltar é troca de visão nesta
// mesma página (`history.pushState`), e o feed volta onde estava; quem não
// entrou navega como antes, com recarga. O rodapé com "Início" e "Perfil" é
// montado pelo menu (site-menu.js).
//
// Desde a ICM 83 (#367, decisão 0012) a pesquisa é um duelo: duas fotos por
// vez e, embaixo, quatro botões (voltar ao duelo anterior, pular, superlike e
// trocar de pesquisa). Não há final: decidido o último duelo do lote, as
// escolhas vão para o servidor e o lote seguinte entra sem aviso. Quem diz
// que o sorteio é de duelos é o próprio sorteio (toda tela com duas cartas);
// um sorteio de telas de quatro cartas segue pelo caminho de antes.
//
// Desde a ICM 86 (#373, decisão 0015) a página mede quanto a pessoa leva em
// cada duelo e manda o tempo junto das escolhas do lote (`duelMs`); o tempo
// não aparece em tela nenhuma. E, quando o servidor diz por que a dupla
// apareceu (`draw.reasons`), a linha de ajuda do duelo dá lugar a um aviso
// curto: "Tira-teima" ou "Confirmando". Com a API de antes, nada muda.

const IDENTITY_KEY = "polimatch:v3:recovery-key";
const GRID_SIZES = "(max-width: 440px) 45vw, 198px";
const ADVANCE_MS = 220;
// No duelo a foto escolhida fica marcada um instante antes de o próximo
// entrar; com superlike, um pouco mais, para a estrela ser vista.
const DUEL_ADVANCE_MS = 240;
const SUPER_ADVANCE_MS = 520;
// Quanto tempo, no mínimo, o aviso "Rodada registrada" fica na tela.
const REGISTERED_MS = 900;
const GRID_TIMEOUT_MS = 12000;

const root = document.querySelector("#photo-survey");
// As cartas de todas as pesquisas: as de política, as de famosos (ICM 74, #348)
// e as de roupas (ICM 73, #345). Dos três catálogos a página só lê o que os
// três têm: `id`, `name`, `src`, `srcset`, `width` e `height`.
const artById = new Map([...ARTS, ...CELEBRITIES, ...CLOTHES].map((art) => [art.id, art]));

// A pesquisa na tela. Na capa é a pesquisa em destaque; "" quando não há uma.
let surveyId = "";
let definition = PHOTO_SURVEYS[0];
// A capa: o endereço sem `?p=`. Abaixo da entrada vêm as listas de pesquisas.
let atHome = false;
// O que a capa leu: as visões públicas das pesquisas.
let homeViews = [];
// A identidade com que a capa foi montada.
let homeKey = "";
// O destaque da capa de quem não entrou: "start", a primeira aberta; "" sem
// nenhuma. Desde a ICM 76 (#354) quem entrou vê o feed, e os destaques de
// quem tinha resposta ("resume", "more") saíram da capa.
let homeMode = "";
// O leque da entrada é sorteado uma vez por pesquisa e por visita.
const fans = new Map();

// A pesquisa criada na tela (ICM 81, #360): o que o servidor disse dela
// (`GET /api/social/surveys/:id`), ou null numa pesquisa do site. Ela joga com
// o mesmo fluxo das pesquisas do site, pelas rotas sociais, e as cartas são as
// fotos, mostradas pelo endereço do Blob.
let created = null;
// A barra do duelo (ICM 85, #371): onde ela está na tela e onde estava no fim
// do lote anterior da mesma pesquisa. De um lote para o outro ela não anda
// para trás, mesmo que a estimativa do servidor cresça.
let barShown = { key: "", round: 0, floor: 0, value: 0 };
// As fotos da pesquisa criada registradas em `artById`, para sair ao trocar.
let createdArtIds = [];

function useSurvey(id, createdView = null) {
  if (id !== surveyId) barShown = { key: "", round: 0, floor: 0, value: 0 };
  surveyId = id;
  created = createdView;
  definition = created
    ? { ...createdPhotoSurvey({ id, title: created.title, photoIds: created.photoIds }), people: false }
    : photoSurveyById(id) || PHOTO_SURVEYS[0];
}

/** Esquece as fotos da pesquisa criada que estavam nas cartas. */
function dropCreatedArt() {
  for (const id of createdArtIds) artById.delete(id);
  createdArtIds = [];
}

// As chamadas da pesquisa na tela: as do site ou as sociais, conforme ela.
const createdPublic = (view) => ({
  id: view.id,
  subject: "Criada",
  question: view.title,
  drawSize: view.drawSize,
  groupSize: view.groupSize,
  status: view.status === "active" ? "open" : "closed",
});
const surveyApi = {
  load: (id) => (created ? loadCreatedSurvey(readStored(IDENTITY_KEY), id).then(createdPublic) : loadPhotoSurvey(id)),
  draw: (id, key, options) => (created ? drawCreatedSurvey(key, id, options) : drawPhotoSurvey(id, key, options)),
  respond: (id, key, body) => (created ? respondCreatedSurvey(key, id, body) : respondPhotoSurvey(id, key, body)),
  result: (id, key) => (created ? loadCreatedSurveyResult(key, id) : loadPhotoSurveyResult(id, key)),
};

function entryCards() {
  if (!fans.has(surveyId)) fans.set(surveyId, sampleCards(entryCardIdsFor(definition).filter((id) => artById.has(id)), 3));
  return fans.get(surveyId);
}

let survey = null;
let identity = "";
let progress = null;
let response = null;
// O que o servidor disse das rodadas no último sorteio ou na última resposta:
// o número da rodada na tela, o progresso da pessoa e a última rodada que ela
// respondeu. NO_ROUNDS quando ele não disse nada.
let rounds = NO_ROUNDS;
// O resultado aberto pelo cartão "Ver meu resultado" do feed, sem sorteio
// (ICM 76, #354): a página não sabe das rodadas da pessoa até ela tocar em
// "Continuar votando", e por isso o botão aparece com a pesquisa aberta.
let resultFromFeed = false;
// O resultado da pessoa na tela (ICM 76, #354): o que `GET …/result` devolveu,
// ou null enquanto não chega; `resultFailed` quando a leitura falhou.
let resultData = null;
let resultFailed = false;
// A aba do resultado final (ICM 82, #362): "geral" ou "voce"; "" até o
// resultado chegar, quando a tela escolhe (finalTabOnOpen).
let finalTab = "";
let view = "loading";
let notice = "";
let busy = false;
// A confirmação foi enviada e não se sabe se chegou: até saber, não dá para trocar.
let uncertain = false;
// A entrada está mostrando o aviso de conta trocada, à espera do toque.
let switched = false;
let epoch = 0;
let gridToken = 0;
let advanceTimer = 0;
// Duelo (ICM 83, #367): o superlike está armado, e o próximo toque numa foto
// leva a estrela. Desarma a cada decisão e ao trocar de tela.
let superArmed = false;
// Tempo de decisão (ICM 86, #373): o relógio dos duelos do lote na tela. Conta
// só o duelo que está na tela, com as fotos prontas e a página visível, e
// para na decisão (se ela chega antes das fotos, conta desde que o duelo foi
// desenhado). Os tempos ficam guardados com as escolhas do lote, também o do
// duelo ainda por decidir (keepDuelTimes): recarregar não zera a conta dele.
const lotClock = duelClock({ now: () => performance.now(), visible: document.visibilityState === "visible" });
// O duelo cujo relógio corre quando as fotos da tela ficam prontas, ou -1.
let clockDuel = -1;
// Aviso do duelo (ICM 86, #373): por que cada duelo do lote apareceu, como o
// sorteio disse; um por duelo, "" sem motivo.
let duelWhy = [];
// A folha "Trocar de pesquisa", criada no primeiro toque.
let switchSheet = null;
// A faixa "A seguir" do duelo (ICM 87, #375), um objeto por abertura da
// pesquisa: o que chega atrasado de uma abertura anterior compara o objeto e
// não mexe na faixa de agora. `key` é a pesquisa e a conta da lista; `status`
// é "" (nada pedido), "loading" (o feed está sendo lido), "ready" ou "off"
// (um erro tirou a faixa desta abertura); `list` são os itens, na ordem da
// faixa; `node` é o `<nav>`, ou null sem faixa; `locked` diz que ela não
// aceita toque; `left` é onde a fila está.
const noNextStrip = () => ({ key: "", status: "", list: [], node: null, locked: false, left: 0 });
let nextStrip = noNextStrip();
// A conta cujo feed a faixa já pediu nesta visita: a leitura que falhou não é
// pedida de novo por ela.
let nextFeedAsked = "";
// Cresce a cada "Tentar de novo" das cartas: muda o endereço das imagens.
let imageRetry = 0;

const escapeText = (value = "") => String(value).replace(
  /[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
);
const cardName = (id) => artById.get(id)?.name || "";
// O que vem do servidor só vale como número pequeno; senão, vale a definição do app.
const count = (value, fallback) => (Number.isInteger(value) && value > 0 && value <= 64 ? value : fallback);
const drawSize = () => count(survey?.drawSize, definition.drawSize);
const groupSize = () => count(survey?.groupSize, definition.groupSize);
const screens = () => Math.max(1, Math.round(drawSize() / groupSize()));
// A pesquisa é de duelos (ICM 83, #367): duas fotos por tela.
const duelMode = () => groupSize() === 2;
// A grade de espera, com o mesmo tamanho da que vem: duas ou quatro cartas.
const placeholderGrid = () => `<div class="ps-grid${duelMode() ? " ps-grid--duel" : ""}" data-ready="false" aria-hidden="true">${Array.from({ length: groupSize() }, () => '<span class="ps-card"></span>').join("")}</div>`;
const WORDS = { 2: "duas", 3: "três", 4: "quatro", 5: "cinco", 6: "seis" };
const inWords = (number) => WORDS[number] || String(number);
// Quem criou sem nome de perfil (perfil nunca ligado) só chega aqui na própria
// pesquisa (ICM 84, #369): no lugar do "@" vazio, "Sua pesquisa".
const createdByline = (view) => (view?.owner?.handle ? `@${view.owner.handle}` : "Sua pesquisa");
const subject = () => (created ? createdByline(created) : (typeof survey?.subject === "string" && survey.subject) || definition.subject);
const kicker = () => `${subject()} · ${drawSize()} ${created ? "fotos" : "cartas"}`;
// Sem número de rodada na tela (pedido de 02/12/2026): a pessoa não conta
// rodadas, só segue. O número fica no rótulo do leitor de tela.
const roundKicker = () => subject();
const question = () => (created ? created.title : (typeof survey?.question === "string" && survey.question) || definition.question);
// A observação da pesquisa, quando ela tem uma. As de política não têm; as de
// famosos e de roupas têm.
const surveyNote = () => (typeof survey?.note === "string" && survey.note) || definition.note;
// As cartas desta pesquisa levam foto com crédito? Então a entrada aponta para a página de créditos.
const hasPhotoCredits = () => definition.cardIds.some((id) => Boolean(artById.get(id)?.photo));

/**
 * Lê direto do navegador. O safeStorage devolve primeiro o que esta aba
 * gravou, e aqui interessa o que vale agora, inclusive o que outra aba mudou.
 */
function readStored(key) {
  try {
    const value = window.localStorage.getItem(key);
    if (value) return value;
    return safeStorage.persistent ? "" : safeStorage.get(key) || "";
  } catch {
    return safeStorage.get(key) || "";
  }
}

const savedRecord = () => readSavedProgress(readStored(PHOTO_SURVEY_STORAGE_KEY), surveyId);

/** Há uma conta Google neste aparelho. Se ela tem cadastro, só o servidor sabe. */
const signedIn = () => accountKind(readStored(IDENTITY_KEY)) === "google";

/**
 * Esquece a sessão que o servidor não reconhece mais, se ela ainda é a que
 * está guardada. A marca do painel interno (ICM 89, #381) sai junto, como na
 * saída da conta.
 */
function forgetDeadSession(key) {
  if (!key || readStored(IDENTITY_KEY) !== key) return;
  clearPanelMark();
  safeStorage.remove(IDENTITY_KEY);
}

// Numa rodada nova em andamento o aparelho guarda as duas coisas: que a pessoa
// já respondeu esta pesquisa (as rodadas anteriores) e as escolhas da rodada
// que ainda não foi confirmada.
function persist() {
  const text = savedProgressText(readStored(PHOTO_SURVEY_STORAGE_KEY), surveyId, {
    identity: identityTag(identity),
    progress,
    answered: Boolean(response) || Boolean(rounds.lastAnswered),
  });
  safeStorage.set(PHOTO_SURVEY_STORAGE_KEY, text);
}

function forgetSaved() {
  safeStorage.set(PHOTO_SURVEY_STORAGE_KEY, savedProgressText(readStored(PHOTO_SURVEY_STORAGE_KEY), surveyId, {}));
}

/**
 * Guarda com as escolhas o que o relógio já contou do duelo que está na tela
 * (ICM 86, #373). Sem isso o tempo de um duelo ainda por decidir só existia
 * na memória: recarregada, ou descartada pelo navegador em segundo plano, a
 * página recomeçava a conta dele do zero. É chamada quando a página se
 * esconde ou sai, quando a tela do duelo é redesenhada e quando a pessoa vai
 * a outra visão. Só acrescenta tempo às mesmas escolhas: sem lote de duelos
 * na mão, sem tempo conhecido, sem mudança, ou com outras escolhas já
 * guardadas por outra aba, não grava nada.
 */
function keepDuelTimes() {
  if (!identity || !isDuelProgress(progress)) return;
  const times = lotClock.times();
  if (!times) return;
  const next = withDuelTimes(progress, times);
  if (JSON.stringify(next) === JSON.stringify(progress)) return;
  const saved = savedRecord();
  if (!saved || saved.identity !== identityTag(identity) || !saved.progress || !sameGroups(saved.progress.groups, progress.groups)) return;
  const stored = restoreProgress(saved.progress, progress.groups, undefined, rounds.round);
  if (JSON.stringify(withDuelTimes(stored, null)) !== JSON.stringify(withDuelTimes(progress, null))) return;
  progress = next;
  persist();
}

/** Há ao menos uma escolha desta identidade guardada neste aparelho. */
function hasSavedPicks() {
  const saved = savedRecord();
  return Boolean(saved && saved.identity === identityTag(identity) && hasStartedPicks(saved.progress));
}

/** Há escolha desta identidade guardada para este mesmo sorteio. */
function hasSavedPicksFor(groups) {
  const saved = savedRecord();
  return hasSavedPicks() && sameGroups(saved.progress.groups, groups);
}

/** Quem já começou nesta identidade tem sorteio emitido: retomar não grava nada novo. */
function resumable() {
  const key = readStored(IDENTITY_KEY);
  const saved = savedRecord();
  return Boolean(key && saved && saved.identity === identityTag(key) && (saved.progress || saved.answered));
}

// Marcação ------------------------------------------------------------------

/**
 * Endereços da arte de uma carta. Depois de uma falha, a nova tentativa pede
 * outro endereço: uma imagem com o mesmo endereço entraria na fila do pedido
 * que ficou pendurado e nunca chegaria.
 */
function artSources(id) {
  const art = artById.get(id);
  // A foto da pesquisa criada é um Blob: o endereço não leva parâmetro.
  if (!imageRetry || art.blob) return { src: art.src, srcset: art.srcset };
  const again = (url) => `${url}${url.includes("?") ? "&" : "?"}r=${imageRetry}`;
  const srcset = art.srcset.split(",").map((candidate) => {
    const [url, ...descriptor] = candidate.trim().split(/\s+/);
    return [again(url), ...descriptor].join(" ");
  }).join(", ");
  return { src: again(art.src), srcset };
}

function cardImage(id, sizes) {
  const art = artById.get(id);
  const { src, srcset } = artSources(id);
  return `<img src="${escapeText(src)}"${srcset ? ` srcset="${escapeText(srcset)}" sizes="${sizes}"` : ""} width="${art.width}" height="${art.height}" alt="" decoding="async" draggable="false">`;
}

const staticCard = (id, sizes, label = "") => `<span class="ps-card"${label ? ` role="img" aria-label="${escapeText(label)}"` : ' aria-hidden="true"'}>${cardImage(id, sizes)}</span>`;

const choiceCard = (id, selectedId) => `<button class="ps-card" type="button" data-card="${escapeText(id)}" aria-pressed="${id === selectedId}" aria-label="Escolher ${escapeText(cardName(id))}" disabled>${cardImage(id, GRID_SIZES)}</button>`;

// `locked`: as cartas aparecem, mas não liberam o toque (a escolha da final
// está indo para o servidor, ou não se sabe se chegou).
const choiceGrid = (cards, selectedId, locked = false) => `<div class="ps-grid${selectedId ? " has-choice" : ""}" data-ready="false"${locked ? ' data-locked="true"' : ""}>${cards.map((id) => choiceCard(id, selectedId)).join("")}</div>`;

// `notice` é HTML montado aqui: só recebe textos fixos e trechos já escapados.
const noticeMarkup = () => `<p class="ps-notice" id="ps-notice" role="alert"${notice ? "" : " hidden"}>${notice}</p>`;

const offlineMarkup = () => `<p class="ps-notice" id="ps-offline" role="status"${navigator.onLine === false ? "" : " hidden"}>Você está sem conexão. Suas escolhas continuam neste aparelho.</p>`;

const footHint = (text) => (safeStorage.persistent ? text : "Este navegador não salva o progresso: mantenha esta aba aberta até a final.");

// `fit`: a tela tem a altura exata da janela e a carta escolhida ocupa o que sobra.
function shell({ step, filled = null, mainClass = "", body, focus = false, fit = false, progress: progressMarkup = "" }) {
  gridToken += 1;
  // A tela anterior sai: o relógio do duelo que estava nela para, e o que
  // ele contou fica guardado com as escolhas. Quem desenha um duelo por
  // decidir diz, depois, qual volta a contar.
  const counted = clockDuel >= 0;
  lotClock.stop();
  clockDuel = -1;
  if (counted) keepDuelTimes();
  // Uma tela nova fecha a prévia da imagem, que é da tela anterior, e a
  // folha de trocar de pesquisa.
  closeSharePreview();
  closeSwitch();
  const segments = screens() + 1;
  // A barra de telas saiu do topo (pedido de 02/12/2026): sem contagem à
  // vista, a pessoa vota sem pensar em quanto falta. `filled` fica para a
  // assinatura de quem chama.
  void segments;
  void filled;
  const bar = "";
  // Fora do voto, o canto traz o menu e o rótulo de etapa fica só para o
  // leitor de tela. No voto e na final não há menu (o rodapé fica, ICM 77).
  const withMenu = view !== "play";
  root.innerHTML = `<div class="ps-shell${fit ? " ps-shell--fit" : ""}" data-view="${view}">
    <header class="ps-top"><a class="ps-brand" href="./" aria-label="PoliMatch, início">Poli<b>Match</b></a><span class="ps-step ps-step--quiet" id="ps-step">${escapeText(step)}</span>${progressMarkup}${withMenu ? menuButtonMarkup() : ""}</header>
    ${bar}
    <main class="ps-main ${mainClass}" aria-labelledby="ps-title">${body}</main>
  </div>`;
  armGrid();
  // O rodapé acompanha a visão (feed ou pesquisa) e a conta.
  siteMenu.refresh();
  if (focus) {
    window.scrollTo(0, 0);
    root.querySelector("#ps-title")?.focus({ preventScroll: true });
  }
}

// Os avisos ficam logo abaixo do título: aparecem sem rolar, em qualquer tela.
// O título leva a etapa como descrição, para o leitor de tela dizer "Tela 2 de 4".
// `note` é a observação da pesquisa, só na entrada: um texto discreto sob o texto de apoio.
// `credits` põe, ao lado da nota, o caminho para a página de créditos das fotos (ICM 74, #348).
// `hintMarkup` é o parágrafo de apoio já montado: só recebe texto escapado.
// `describedBy` são os ids que descrevem o título, que é onde o foco cai a cada tela.
const headingWith = (eyebrow, title, hintMarkup, note = "", credits = false, describedBy = "ps-step") => `<p class="ps-kicker">${escapeText(eyebrow)}</p><h1 class="ps-title" id="ps-title" tabindex="-1" aria-describedby="${describedBy}">${escapeText(title)}</h1>${hintMarkup}${note || credits ? `<p class="ps-note">${escapeText(note)}${credits ? `${note ? " " : ""}<a href="./creditos.html">Ver os créditos</a>` : ""}</p>` : ""}${noticeMarkup()}${offlineMarkup()}`;
const heading = (eyebrow, title, hint, note = "", credits = false) => headingWith(eyebrow, title, `<p class="ps-hint">${escapeText(hint)}</p>`, note, credits);

// O cabeçalho da resposta registrada: a frase dos confrontos segue o texto de
// apoio, no mesmo parágrafo, para não custar uma linha a mais em tela pequena.
const registeredHeading = (eyebrow, title, copy) => `<p class="ps-kicker">${escapeText(eyebrow)}</p><h1 class="ps-title" id="ps-title" tabindex="-1" aria-describedby="ps-step">${escapeText(title)}</h1><p class="ps-hint">${escapeText(copy.hint)}${copy.line ? ` <span id="ps-seen">${escapeText(copy.line)}</span>` : ""}</p>${noticeMarkup()}${offlineMarkup()}`;

const MENU_LINK = '<button class="ps-link" data-action="menu" type="button">Abrir o menu</button>';
const ALL_SURVEYS_LINK = '<a class="ps-btn ps-btn--ghost" href="./">Ver pesquisas</a>';

/**
 * Depois de responder. Havendo outra pesquisa que esta identidade ainda não
 * respondeu neste aparelho, o botão convida para a próxima. Os dois levam à
 * capa: é ela que sabe quais estão abertas e qual fica em destaque.
 */
function nextLink() {
  const answered = answeredSurveyIds(readStored(PHOTO_SURVEY_STORAGE_KEY), identityTag(readStored(IDENTITY_KEY)));
  return nextSurveyId(surveyId, answered) ? '<a class="ps-btn ps-btn--ghost" href="./">Próxima pesquisa</a>' : ALL_SURVEYS_LINK;
}
/** Na própria pesquisa criada, o caminho de volta para os insights. */
const insightsLink = (extra = "") => `<a class="ps-link${extra}" id="ps-insights-link" href="${socialHref.created(surveyId)}">Ver insights</a>`;
const retryButton = (action, label = "Tentar de novo") => `<button class="ps-link" data-action="${action}" type="button">${label}</button>`;

// Telas ---------------------------------------------------------------------

const STATUS_TAG = { open: ["Aberta", " pm-tag--open"], scheduled: ["Em breve", ""], closed: ["Encerrada", ""], done: ["Concluída", ""] };
const surveyHref = (id) => `./?p=${encodeURIComponent(id)}`;

// O que vem do servidor (pergunta, assunto) entra sempre escapado.
function surveyRow(view) {
  const base = photoSurveyById(view.id);
  const [tag, modifier] = Object.hasOwn(STATUS_TAG, view.status) ? STATUS_TAG[view.status] : STATUS_TAG.closed;
  const title = (typeof view.question === "string" && view.question) || base.question;
  const topic = (typeof view.subject === "string" && view.subject) || base.subject;
  return `<a class="ps-survey" href="${surveyHref(view.id)}"><span class="ps-survey-text"><b>${escapeText(title)}</b><small>${escapeText(topic)} · ${count(view.drawSize, base.drawSize)} cartas</small></span><em class="pm-tag${modifier}">${tag}</em></a>`;
}

/**
 * As listas da capa de quem não entrou: as outras pesquisas e, quando há
 * anúncio, as que vêm. Cada bloco só sai se tem o que mostrar; sem nenhum, o
 * texto é vazio e a área das listas some (`.ps-home:empty`).
 */
function homeSections() {
  const others = homeViews.filter((view) => view.id !== surveyId);
  return [
    others.length ? `<p class="ps-label ps-home-label">Mais pesquisas</p>${others.map(surveyRow).join("")}` : "",
    upcomingSectionMarkup(),
  ].join("");
}

// O botão e o texto de apoio da entrada, conforme o destaque da capa. Fora da
// capa, e na capa com uma pesquisa por responder, vale o convite de sempre.
const ENTRY_COPY = Object.freeze({
  resume: Object.freeze({ label: "Continuar", hint: "Você parou no meio. Continue de onde parou.", action: "start" }),
  start: Object.freeze({ label: "Começar", hint: "Leva menos de um minuto.", action: "start" }),
});

/**
 * A entrada de uma pesquisa. Na capa ela é a da pesquisa em destaque e leva
 * as listas embaixo; sem destaque (tudo respondido, ou nada aberto), só o
 * título e as listas.
 */
function renderEntry({ pending = "", action = "", label = "", focus = false } = {}) {
  const mode = atHome && Object.hasOwn(ENTRY_COPY, homeMode) ? homeMode : "start";
  const copy = ENTRY_COPY[mode];
  // Na própria pesquisa (ICM 84, #369) não há o que denunciar: no lugar, o
  // caminho de volta para os insights.
  const author = created?.owner?.handle
    ? `<a href="./?u=${encodeURIComponent(created.owner.handle)}">${avatarMarkup(created.owner, 24)}<b>@${escapeText(created.owner.handle)}</b></a>`
    : `<span class="sp-byline-self">${avatarMarkup(created?.owner || {}, 24)}<b>Sua pesquisa</b></span>`;
  const byline = created
    ? `<p class="sp-byline">${author}${created.mine ? insightsLink(" sp-report-link") : `<button class="ps-link sp-report-link" type="button" data-social="report" data-id="${escapeText(surveyId)}">Denunciar</button>`}</p>`
    : "";
  const featured = surveyId
    ? `${byline}${heading(kicker(), question(), copy.hint, surveyNote(), hasPhotoCredits())}
      <div class="ps-fan" aria-hidden="true">${entryCards().map((id) => staticCard(id, "176px")).join("")}</div>
      <div class="ps-cta"><button class="ps-btn" id="ps-action" data-action="${action || copy.action}" type="button"${pending ? " disabled" : ""}>${escapeText(pending || label || copy.label)}</button>
        <p class="ps-muted ps-cta-note">${signedIn() ? (duelMode() ? "Duas fotos por vez: toque na que você prefere." : "A escolha da final registra a rodada.") : "Para responder, entre com Google e cadastre o CPF."}</p></div>`
    : heading("Pesquisas", homeViews.some((view) => view.status === "open") ? "Você respondeu todas as pesquisas abertas." : "Nenhuma pesquisa aberta agora.", "Quando abrir outra, ela aparece aqui.");
  shell({
    step: "Pesquisa",
    mainClass: `ps-main--entry${atHome ? " ps-main--home" : ""}`,
    focus,
    body: `${featured}${atHome ? `<div class="ps-home">${homeSections()}</div>` : `<p class="ps-more"><a class="ps-link" href="./">${created ? "Voltar ao início" : "Todas as pesquisas"}</a></p>`}`,
  });
}

/** Quem retoma, ou pede outra rodada, não vê a entrada de novo: vê a tela de voto se formando. */
function renderOpening(hint = "Abrindo de onde você parou…") {
  shell({
    step: "Pesquisa",
    filled: 0,
    mainClass: "ps-main--play",
    body: `${heading(kicker(), question(), hint)}
      ${placeholderGrid()}${duelMode() ? '<div class="ps-actions" aria-hidden="true"></div>' : ""}`,
  });
}

// "Ver meu resultado" (ICM 76, #354): à mão durante o voto, na final e
// depois de cada rodada, assim que a pessoa tem ao menos uma rodada respondida.
// Enquanto a escolha da final está indo para o servidor, ou sem saber se ela
// chegou, o link sai: a final não oferece o resultado sem saber o que valeu (o rodapé e o voltar continuam: ao reabrir, o sorteio diz se a resposta valeu).
const RESULT_LINK = '<button class="ps-link ps-result-link" data-action="result" type="button">Ver meu resultado</button>';
const hasResult = () => Boolean(rounds.lastAnswered) || (rounds.progress?.answeredRounds ?? 0) > 0;

function renderPlay({ focus = false, sending = false } = {}) {
  // Sem sorteio na mão não há o que desenhar (um lote de duelos a caminho).
  if (!progress) return;
  if (isDuelProgress(progress)) {
    renderDuel({ focus, sending });
    return;
  }
  const current = progressView(progress);
  const total = screens();
  // Da segunda rodada em diante a etapa e o rótulo de cima dizem a rodada. A
  // primeira fica como sempre foi.
  const later = rounds.round >= 2;
  const stepLabel = (text) => (later ? `Rodada ${rounds.round} · ${text}` : text);
  if (current.kind === "vote") {
    shell({
      step: stepLabel(`Tela ${current.screen + 1} de ${current.screens}`),
      filled: current.screen + 1,
      mainClass: "ps-main--play",
      focus,
      body: `${heading(roundKicker(), question(), "Toque em uma carta.")}
        ${choiceGrid(current.cards, current.selectedId)}
        <div class="ps-foot">${current.screen > 0 ? '<button class="ps-link" data-action="back" type="button">← Voltar</button>' : ""}${hasResult() ? RESULT_LINK : `<span class="ps-muted">${footHint("Dá para voltar e trocar até a final.")}</span>`}</div>`,
    });
    preload(progress.groups[current.screen + 1]);
    return;
  }
  if (current.kind === "final") {
    shell({
      step: stepLabel("Final"),
      filled: total + 1,
      mainClass: "ps-main--play",
      focus,
      body: `${heading(`As suas ${inWords(total)} escolhas`, finalTitleFor(definition), "Um toque registra a rodada.")}
        ${choiceGrid(current.cards, current.selectedId)}
        <div class="ps-foot"><button class="ps-link" data-action="back" type="button">← Voltar</button>${hasResult() ? RESULT_LINK : ""}</div>`,
    });
    return;
  }
  // Desde a ICM 77 (#356, decisão 0009) não há tela de confirmar: o toque na
  // carta da final já manda a resposta. Esta é a final com a escolhida
  // marcada enquanto a resposta viaja ("Registrando…"), ou depois de uma
  // falha, com "Tentar de novo". Sem saber se a resposta chegou (`uncertain`),
  // nada se troca; numa falha que diz que não gravou (limite de pedidos, por
  // exemplo), dá para voltar ou tocar outra carta da final.
  const locked = sending || uncertain;
  const failed = !sending && Boolean(notice);
  const hint = sending
    ? "Registrando a rodada…"
    : failed ? "A sua escolha continua marcada." : "Toque na sua escolha para registrar a rodada.";
  shell({
    step: stepLabel(sending ? "Registrando" : "Final"),
    filled: total + 1,
    mainClass: "ps-main--play ps-main--sending",
    focus,
    body: `${heading(`As suas ${inWords(total)} escolhas`, finalTitleFor(definition), hint)}
      ${choiceGrid(progress.picks, current.championId, locked)}
      <div class="ps-foot"><button class="ps-link" data-action="back" type="button"${locked ? " disabled" : ""}>← Voltar</button>${failed ? '<button class="ps-link ps-retry" data-action="confirm" type="button">Tentar de novo</button>' : sending ? '<span class="ps-muted" role="status">Registrando…</span>' : hasResult() ? RESULT_LINK : ""}</div>`,
  });
}


// Duelo de duas fotos (ICM 83, #367) ----------------------------------------

const ACT_ICON = Object.freeze({
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  skip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  super: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.7l6-.8z"/></svg>',
  switch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="M17 20l4-4-4-4"/><path d="M21 16H7"/></svg>',
});

const DUEL_HINT = "Toque na foto que você prefere.";
const SUPER_HINT = "Superlike ligado: toque na sua favorita.";

// O aviso do duelo (ICM 86, #373): quando o servidor diz por que a dupla
// apareceu, a frase entra no lugar da linha de ajuda, no mesmo parágrafo e
// na mesma altura, com a primeira palavra mais forte. Com o superlike
// armado vale o texto dele; desarmado, o aviso volta.
// O foco de cada duelo cai no título: com aviso na tela, o título leva o
// aviso como descrição, junto da etapa, para o leitor de tela dizer por que
// a dupla apareceu. A linha de ajuda de sempre fica fora, como era.
const WHY_ID = "ps-why";
const titleDescribedBy = (why) => (why ? `ps-step ${WHY_ID}` : "ps-step");
const whyMarkup = (why) => `<b>${escapeText(why.label)}</b> · ${escapeText(why.text)}`;
const duelHintMarkup = (why, text) => (why ? `<p class="ps-hint ps-why" id="${WHY_ID}">${whyMarkup(why)}</p>` : `<p class="ps-hint">${escapeText(text)}</p>`);

/** Troca o texto de apoio do duelo sem redesenhar a tela. */
function paintDuelHint(node, why, text) {
  node.classList.toggle("ps-why", Boolean(why));
  if (why) {
    node.id = WHY_ID;
    node.innerHTML = whyMarkup(why);
  } else {
    node.removeAttribute("id");
    node.textContent = text;
  }
  root.querySelector("#ps-title")?.setAttribute("aria-describedby", titleDescribedBy(why));
  // O texto novo pode ocupar outra altura: a faixa "A seguir" confere se cabe.
  fitNextStrip();
}

// Um botão da barra do duelo: o desenho num círculo e o nome embaixo.
function actButton(kind, action, label, name, { disabled = false, pressed = null } = {}) {
  return `<button class="ps-act ps-act--${kind}" data-action="${action}" type="button" aria-label="${name}"${pressed === null ? "" : ` aria-pressed="${pressed}"`}${disabled ? " disabled" : ""}><i>${ACT_ICON[kind]}</i><span>${label}</span></button>`;
}

function duelCard(id, current) {
  const chosen = id === current.pickId;
  return `<button class="ps-card${chosen && current.superlike ? " ps-card--super" : ""}" type="button" data-card="${escapeText(id)}" aria-pressed="${chosen}" aria-label="Escolher ${escapeText(cardName(id))}" disabled>${cardImage(id, GRID_SIZES)}</button>`;
}

/**
 * O duelo na tela: as duas fotos e, embaixo, a barra com voltar, pular,
 * superlike e trocar de pesquisa. Decidido o último duelo do lote, as
 * escolhas vão para o servidor: a tela fica como está, com "Registrando…".
 * Se a resposta falha (ou a página reabre com o lote todo decidido), o último
 * duelo fica na tela, travado, com "Tentar de novo" e o voltar.
 */
function renderDuel({ focus = false, sending = false } = {}) {
  const current = duelView(progress);
  const done = current.complete;
  if (done) superArmed = false;
  const failed = done && !sending && Boolean(notice);
  const hint = !done
    ? superArmed ? SUPER_HINT : DUEL_HINT
    : sending ? "Registrando as suas escolhas…" : failed ? "As suas escolhas continuam aqui." : "Falta registrar as suas escolhas.";
  // O aviso do duelo só entra no duelo por decidir, sem superlike armado.
  const why = !done && !superArmed ? duelNotice(duelWhy[current.index]) : null;
  const position = sending ? "Registrando" : `Duelo ${current.index + 1} de ${current.total}`;
  const idle = sending || uncertain;
  const foot = done && !sending
    ? `<div class="ps-foot ps-foot--duel"><button class="ps-link" data-action="duel-undo" type="button"${uncertain ? " disabled" : ""}>← Voltar</button><button class="ps-link ps-retry" data-action="confirm" type="button">${failed ? "Tentar de novo" : "Registrar"}</button></div>`
    : `<div class="ps-actions" role="group" aria-label="Ações do duelo">
        ${actButton("undo", "duel-undo", "Voltar", "Voltar ao duelo anterior", { disabled: idle || !current.canUndo })}
        ${actButton("skip", "duel-skip", "Pular", "Pular este duelo", { disabled: idle })}
        ${actButton("super", "duel-super", "Superlike", "Superlike", { disabled: idle, pressed: superArmed })}
        ${actButton("switch", "switch", "Trocar", "Trocar de pesquisa", { disabled: sending })}
      </div>`;
  const bar = duelBarState(current);
  shell({
    step: rounds.round >= 2 ? `Rodada ${rounds.round} · ${position}` : position,
    mainClass: `ps-main--play ps-main--duel${sending ? " ps-main--sending" : ""}`,
    focus,
    progress: bar ? DUEL_BAR : "",
    body: `${headingWith(roundKicker(), question(), duelHintMarkup(why, hint), "", false, titleDescribedBy(why))}
      <div class="ps-grid ps-grid--duel${current.pickId ? " has-choice" : ""}${superArmed ? " is-super" : ""}" data-ready="false"${done ? ' data-locked="true"' : ""}>${current.cards.map((id) => duelCard(id, current)).join("")}</div>
      ${foot}`,
  });
  // A faixa "A seguir" (ICM 87, #375) entra embaixo da barra. Com o lote todo
  // decidido (indo para o servidor, ou travado depois de uma falha) ela fica
  // na tela, parada. Um erro nela não para o duelo: o relógio e a barra de
  // andamento vêm logo abaixo.
  nextStripSafely(() => mountNextStrip(sending || done));
  // O relógio deste duelo corre quando as fotos ficam prontas (armGrid). Até
  // lá é espera, que só conta se a decisão chegar antes das fotos.
  clockDuel = done ? -1 : current.index;
  if (clockDuel >= 0) lotClock.enter(clockDuel);
  paintDuelBar(bar);
  if (!done) preload(progress.groups[current.index + 1]);
}

// A barra do duelo (ICM 85, #371): uma linha fina no topo, sem número, que
// enche conforme a pessoa avança na pesquisa inteira, e não só no lote. O
// quanto falta fica para o leitor de tela.
const DUEL_BAR = '<div class="ps-progress" role="progressbar" aria-label="Andamento da pesquisa" aria-valuemin="0" aria-valuemax="100"><i></i></div>';

/** Onde a barra deve estar com este lote e este duelo na tela, ou null sem os números do servidor. */
function duelBarState(current) {
  const key = `${surveyId}:${identity}`;
  if (barShown.key !== key) barShown = { key, round: rounds.round, floor: 0, value: 0 };
  // Lote novo: a barra parte de onde ficou no fim do anterior.
  if (barShown.round !== rounds.round) barShown = { ...barShown, round: rounds.round, floor: barShown.value };
  return duelBar(rounds.progress, current.total, current.complete ? current.total : current.index, barShown.floor);
}

/** Leva a barra de onde estava até `bar.value`. A largura vai por script, e não no HTML. */
function paintDuelBar(bar) {
  const track = root.querySelector(".ps-progress");
  const fill = track?.firstElementChild;
  if (!bar || !fill) return;
  const percent = (value) => `${Math.round(value * 1000) / 10}%`;
  fill.style.width = percent(barShown.value);
  // Lê a largura para o navegador partir dela na transição.
  void fill.offsetWidth;
  fill.style.width = percent(bar.value);
  track.setAttribute("aria-valuenow", String(Math.round(bar.value * 100)));
  track.setAttribute("aria-valuetext", bar.left === 1 ? "Falta cerca de 1 duelo" : `Faltam cerca de ${bar.left} duelos`);
  barShown = { ...barShown, value: bar.value };
}

/**
 * As escolhas do lote estão a caminho do servidor e a tela do último duelo
 * continua como está: só o texto de apoio muda e a barra trava. Sem redesenhar,
 * as fotos não piscam entre um lote e o seguinte.
 */
function duelSendingInPlace() {
  const hint = root.querySelector(".ps-main--duel .ps-hint");
  const bar = root.querySelector(".ps-actions");
  if (!hint || !bar) return false;
  paintDuelHint(hint, null, "Registrando as suas escolhas…");
  root.querySelector(".ps-grid")?.setAttribute("data-locked", "true");
  for (const button of root.querySelectorAll(".ps-grid button, .ps-actions button")) button.disabled = true;
  lockNextStrip(true);
  const step = root.querySelector("#ps-step");
  if (step) step.textContent = "Registrando";
  paintDuelBar(duelBarState(duelView(progress)));
  return true;
}

/** Depois de decidir um duelo: o próximo entra; decidido o último, as escolhas vão. */
function afterDuel() {
  if (duelView(progress).complete) submit();
  else renderPlay({ focus: true });
}

/** O toque numa das duas fotos: ela vence o duelo, com estrela se o superlike estava armado. */
function chooseDuel(cardId, button) {
  if (duelView(progress).complete) return;
  const superlike = superArmed;
  const next = duelPick(progress, cardId, { superlike });
  if (next === progress) return;
  // O relógio para na decisão; o tempo vai guardado com a escolha.
  lotClock.decide();
  clockDuel = -1;
  busy = true;
  notice = "";
  superArmed = false;
  progress = withDuelTimes(next, lotClock.times());
  persist();
  const grid = button.closest(".ps-grid");
  grid.classList.add("has-choice");
  grid.classList.remove("is-super");
  for (const card of grid.querySelectorAll("button")) card.setAttribute("aria-pressed", String(card === button));
  if (superlike) button.classList.add("ps-card--super");
  root.querySelector('[data-action="duel-super"]')?.setAttribute("aria-pressed", "false");
  const run = epoch;
  advanceTimer = window.setTimeout(() => {
    if (run !== epoch) return;
    busy = false;
    afterDuel();
  }, superlike ? SUPER_ADVANCE_MS : DUEL_ADVANCE_MS);
}

/** "Pular": o duelo fica sem escolha e o próximo entra. */
function skipDuel() {
  if (busy || uncertain || view !== "play" || !isDuelProgress(progress) || duelView(progress).complete) return;
  // O pulo também é decisão. Ele não espera as fotos: se chegou antes delas,
  // o relógio conta desde que o duelo foi desenhado.
  lotClock.decide();
  clockDuel = -1;
  notice = "";
  superArmed = false;
  progress = withDuelTimes(duelSkip(progress), lotClock.times());
  persist();
  afterDuel();
}

/** "Voltar": o duelo anterior volta à tela, para decidir de novo. */
function undoDuel() {
  if (busy || uncertain || view !== "play" || !isDuelProgress(progress)) return;
  const previous = duelUndo(progress);
  if (previous === progress) return;
  // O duelo que sai da tela guarda o que já contou; o que volta segue somando.
  lotClock.stop();
  clockDuel = -1;
  notice = "";
  superArmed = false;
  progress = withDuelTimes(previous, lotClock.times());
  persist();
  renderPlay({ focus: true });
}

/** "Superlike": arma (ou desarma) a estrela para o próximo toque numa foto. A tela não é redesenhada. */
function toggleSuper(button) {
  if (busy || uncertain || view !== "play" || !isDuelProgress(progress) || duelView(progress).complete) return;
  superArmed = !superArmed;
  button.setAttribute("aria-pressed", String(superArmed));
  root.querySelector(".ps-grid")?.classList.toggle("is-super", superArmed);
  const hint = root.querySelector(".ps-main--duel .ps-hint");
  if (hint) paintDuelHint(hint, superArmed ? null : duelNotice(duelWhy[duelView(progress).index]), superArmed ? SUPER_HINT : DUEL_HINT);
}

// A faixa "A seguir" (ICM 87, #375, decisão 0016) ---------------------------
//
// Embaixo da barra do duelo, uma fila pequena de próximas pesquisas: primeiro
// o que o feed da pessoa traz, depois as outras pesquisas abertas do site
// (`duelSuggestions`). A lista é calculada uma vez por abertura da pesquisa e
// fica a mesma de um duelo ao outro. A faixa é um nó só, que volta para baixo
// da barra a cada duelo desenhado: as miniaturas não recarregam e a fila fica
// onde a pessoa a deixou. Cada item é um link de sempre; antes de sair, a
// página manda o toque ao servidor, sem esperar a resposta.
//
// A faixa só usa espaço que sobra: ela não entra na conta do tamanho das
// fotos. Onde a tela do duelo com ela passaria da altura da janela, ela sai
// (`fitNextStrip`). E o lugar que ela ocupa só muda quando um duelo é
// desenhado, ou quando a própria tela muda de altura: enquanto o feed é lido,
// um lugar invisível fica guardado, para a barra de botões não pular.

/** Esquece a faixa: a próxima pesquisa, ou a próxima conta, calcula a dela. */
function dropNextStrip() {
  nextStrip.node?.remove();
  nextStrip = noNextStrip();
}

/**
 * A faixa é um extra do duelo: um erro nela tira a faixa desta abertura da
 * pesquisa, sem aviso, e o duelo segue (as fotos, o relógio e a barra).
 */
function nextStripSafely(work) {
  try {
    work();
  } catch {
    const { key, node } = nextStrip;
    nextStrip = { ...noNextStrip(), key, status: "off" };
    try {
      node?.remove();
    } catch {
      // Sem nó para tirar.
    }
  }
}

/**
 * As pesquisas do site que a faixa pode sugerir: as abertas pelo relógio do
 * aparelho, como na folha "Trocar", menos as que o servidor disse nesta
 * visita (na capa) que não estão abertas.
 */
function nextSiteSurveys() {
  const now = new Date();
  const stopped = new Set(homeViews.filter((item) => item.status !== "open").map((item) => item.id));
  return PHOTO_SURVEYS.filter((item) => photoSurveyStatus(item, now) === "open" && !stopped.has(item.id));
}

/** A lista da faixa para a pesquisa na tela, com o que o feed trouxe. */
function nextList(feedItems) {
  return duelSuggestions({
    // Patrocinada que este aplicativo não conhece não tem tela para abrir.
    feedItems: feedItems.filter((item) => item?.kind !== "sponsored" || photoSurveyById(item.survey?.surveyId)),
    currentId: surveyId,
    siteSurveys: nextSiteSurveys(),
    family: created ? "" : subjectFamily(definition.subject),
  });
}

const nextHref = (item) => (item.kind === "created" ? socialHref.created(item.id) : surveyHref(item.id));

/** A miniatura: a foto de capa da pesquisa criada, ou uma carta da pesquisa do site. */
function nextThumb(item) {
  if (item.kind === "created") {
    return item.coverPhotoId ? `<img data-photo="${escapeText(item.coverPhotoId)}" alt="" width="29" height="40" decoding="async" draggable="false">` : "";
  }
  const base = photoSurveyById(item.id);
  if (!base) return "";
  // A mesma carta que ilustra a pesquisa no feed desta visita.
  if (!feedFans.has(item.id)) feedFans.set(item.id, sampleCards(entryCardIdsFor(base).filter((card) => artById.has(card)), 3));
  const card = feedFans.get(item.id).at(-1);
  return card ? cardImage(card, "29px") : "";
}

// O título entra escapado e inteiro: é ele o nome acessível do link, mesmo
// quando a tela mostra só duas linhas.
const nextMarkup = (list) => `<p class="ps-next-label">A seguir</p><div class="ps-next-row">${list.map((item) => `<a class="ps-next-item" href="${escapeText(nextHref(item))}" data-next="${escapeText(item.id)}"><span class="ps-next-thumb" aria-hidden="true">${nextThumb(item)}</span><span class="ps-next-title">${escapeText(item.title)}</span></a>`).join("")}</div>`;

function nextNode() {
  const node = document.createElement("nav");
  node.className = "ps-next";
  node.setAttribute("aria-label", "Próximas pesquisas");
  return node;
}

/** Trava ou solta a faixa: travada, ela fica na tela e não aceita toque. */
function lockNextStrip(locked) {
  nextStrip.locked = locked;
  nextStrip.node?.toggleAttribute("inert", locked);
}

/**
 * Pede a foto de capa de cada miniatura de pesquisa criada, uma vez por
 * miniatura. A que falhou fica marcada pelo cache (`data-failed`) e não é
 * pedida de novo a cada duelo. A que chegou com a faixa fora da tela ficou
 * sem endereço: essa volta a ser pedida, e sai do cache, sem ir ao servidor.
 */
function hydrateNextStrip(node) {
  for (const image of node.querySelectorAll("img[data-photo]:not([src]):not([data-failed]):not([data-asked])")) {
    image.dataset.asked = "true";
    social.hydrate(image.parentNode).then(() => {
      if (!image.getAttribute("src") && !image.dataset.failed) delete image.dataset.asked;
    });
  }
}

/**
 * A faixa só fica se couber no espaço que sobra: se a tela do duelo com ela
 * passa da altura da janela, a faixa sai, e as fotos ficam do tamanho de
 * sempre. Vale igual para o lugar guardado enquanto a lista não chega. É
 * conferido a cada duelo desenhado e sempre que a tela muda de altura (o
 * texto de apoio, um aviso, a conexão, o tamanho da janela, a lista que
 * chegou). De volta à tela, a fila retorna para onde a pessoa a deixou.
 */
function fitNextStrip() {
  nextStripSafely(() => {
    const node = nextStrip.node;
    const frame = node?.closest(".ps-shell");
    if (!frame) return;
    node.hidden = false;
    const room = Number.parseFloat(getComputedStyle(frame).minHeight);
    if (!Number.isFinite(room) || frame.getBoundingClientRect().height > room + 0.5) {
      node.hidden = true;
      return;
    }
    // Em tela baixa o CSS tira a faixa: não há fila para acertar nem foto para pedir.
    if (!node.offsetHeight) return;
    // Escondida, a fila volta ao começo: aqui ela retorna para onde estava.
    const row = node.querySelector(".ps-next-row");
    if (row && row.scrollLeft !== nextStrip.left) row.scrollLeft = nextStrip.left;
    hydrateNextStrip(node);
  });
}

/** Põe o nó da faixa no fim da tela do duelo, embaixo da barra, como estava. */
function placeNextStrip(main) {
  const node = nextStrip.node;
  if (!node) return;
  if (node.parentNode !== main) main.append(node);
  node.toggleAttribute("inert", nextStrip.locked);
  fitNextStrip();
}

/**
 * A lista está pronta: ela entra no nó da faixa sem redesenhar o duelo. As
 * fotos não piscam, o foco fica onde estava e o relógio do duelo não é
 * tocado. Com o lugar já guardado, a barra de botões não muda de altura. Sem
 * nada para sugerir, o lugar guardado fica como está, invisível, e só sai
 * quando o próximo duelo for desenhado (`mountNextStrip`).
 */
function fillNextStrip() {
  const state = nextStrip;
  if (!state.list.length) return;
  const node = state.node || nextNode();
  state.node = node;
  node.removeAttribute("data-pending");
  node.innerHTML = nextMarkup(state.list);
  const row = node.querySelector(".ps-next-row");
  row.addEventListener("scroll", () => {
    // Só conta a fila que está na tela: escondida, ela volta ao começo sozinha.
    if (nextStrip === state && state.node === node && row.clientWidth > 0) state.left = row.scrollLeft;
  }, { passive: true });
  const main = root.querySelector(".ps-main--duel");
  if (main) placeNextStrip(main);
}

/**
 * Espera a leitura do feed desta conta que está a caminho: a que a faixa
 * pediu, a que a capa já tinha pedido, ou a que a capa pediu por cima (a
 * leitura mais nova vale, e a anterior é descartada pela parte social). Volta
 * com o feed lido, ou sem leitura nenhuma a caminho. Nunca falha.
 */
async function settleHomeFeed(account) {
  for (;;) {
    if (social.homeFeed(account).loaded) return;
    const reading = social.homeFeedPending(account);
    if (!reading) return;
    try {
      await reading;
    } catch {
      return;
    }
  }
}

/**
 * Calcula a lista desta abertura da pesquisa (`state`). Com o feed desta
 * conta já lido nesta visita, na hora. Com uma leitura dele a caminho (de uma
 * abertura anterior, ou da capa), espera por ela, sem pedir outra. Sem
 * leitura nenhuma, a página pede uma vez, sem travar o duelo; a leitura que
 * falhou não é pedida de novo pela faixa, e ficam só as pesquisas do site.
 * Enquanto espera, a faixa só guarda o lugar.
 */
function startNextStrip(state) {
  const account = identity;
  const ready = () => nextStripSafely(() => {
    // Só a abertura que pediu enche a faixa: a volta atrasada de uma abertura
    // anterior (outra pesquisa, ou esta mesma, reaberta) não mexe na de agora.
    if (nextStrip !== state) return;
    state.status = "ready";
    state.list = nextList(social.homeFeed(account).items);
    fillNextStrip();
  });
  if (social.homeFeed(account).loaded) {
    ready();
    return;
  }
  if (!social.homeFeedPending(account)) {
    if (nextFeedAsked === account) {
      ready();
      return;
    }
    nextFeedAsked = account;
    social.loadHomeFeed(account);
  }
  state.status = "loading";
  state.node = nextNode();
  state.node.setAttribute("data-pending", "");
  settleHomeFeed(account).then(ready, ready);
}

/**
 * A faixa na tela do duelo que acabou de ser desenhado. Só para quem entrou
 * com Google; `locked` diz que ela não aceita toque neste duelo.
 */
function mountNextStrip(locked) {
  const main = root.querySelector(".ps-main--duel");
  if (!main || !identity || !signedIn()) return;
  const key = `${surveyId}:${identity}`;
  if (nextStrip.key !== key) {
    dropNextStrip();
    nextStrip = { ...noNextStrip(), key };
  }
  nextStrip.locked = locked;
  if (!nextStrip.status) startNextStrip(nextStrip);
  // A lista chegou vazia com o lugar guardado: o lugar sai agora, com o duelo
  // novo, e não no meio do anterior.
  if (nextStrip.status === "ready" && !nextStrip.list.length && nextStrip.node) {
    nextStrip.node.remove();
    nextStrip.node = null;
  }
  placeNextStrip(main);
}

/**
 * O toque numa sugestão. O link segue o caminho de sempre (a troca de visão,
 * que guarda no aparelho o que foi decidido neste lote e o tempo dos duelos,
 * como na folha "Trocar"). Aqui a página só manda o toque ao servidor, sem
 * esperar: o envio que falha ou demora não atrasa nem impede a troca, e não
 * mostra aviso. Com a faixa parada, ou com o lote já todo decidido e a
 * caminho do envio, o toque não leva a lugar nenhum. Só o toque simples, que
 * troca de pesquisa nesta aba, é mandado: com tecla de abrir em outra aba ou
 * janela, o link segue sozinho e nada é enviado.
 */
function tapNext(link, event) {
  if (nextStrip.locked || view !== "play" || !isDuelProgress(progress) || duelView(progress).complete) {
    event.preventDefault();
    return;
  }
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const shownIds = nextStrip.list.map((item) => item.id);
  const position = shownIds.indexOf(link.dataset.next);
  if (position < 0) return;
  try {
    sendSuggestionTap(identity, { fromSurveyId: surveyId, toSurveyId: shownIds[position], shownIds, position });
  } catch {
    // O toque não foi mandado; a troca de pesquisa segue.
  }
}

// Trocar de pesquisa (ICM 83, #367): uma folha com as outras pesquisas
// abertas do site, as do mesmo assunto primeiro. O toque numa delas é um
// link de sempre (`./?p=`); o que a pessoa já decidiu neste lote fica
// guardado no aparelho, como em qualquer saída da tela de voto. A família do
// assunto (`subjectFamily`) é a mesma regra que ordena a faixa "A seguir".

function switchMarkup() {
  const now = new Date();
  const family = created ? "" : subjectFamily(definition.subject);
  const open = PHOTO_SURVEYS.filter((item) => item.id !== surveyId && photoSurveyStatus(item, now) === "open");
  const ordered = [...open.filter((item) => subjectFamily(item.subject) === family), ...open.filter((item) => subjectFamily(item.subject) !== family)];
  const rows = ordered.map((item) => `<a class="ps-survey" href="${surveyHref(item.id)}"><span class="ps-survey-text"><b>${escapeText(item.question)}</b><small>${escapeText(item.subject)}</small></span><i aria-hidden="true">›</i></a>`).join("");
  return `<div class="ps-switch-body">
    <h2 class="ps-switch-title" id="ps-switch-title">Trocar de pesquisa</h2>
    ${rows ? `<nav class="ps-switch-list" aria-label="Pesquisas abertas">${rows}</nav>` : '<p class="ps-muted">Não há outra pesquisa aberta agora.</p>'}
    <div class="ps-switch-foot">${hasResult() ? '<button class="ps-link" data-switch="result" type="button">Ver meu resultado</button>' : ""}<a class="ps-link" href="./">Ir para o início</a></div>
    <button class="ps-btn ps-btn--ghost" data-switch="close" type="button">Continuar nesta</button>
  </div>`;
}

const switchOpen = () => Boolean(switchSheet?.hasAttribute("open"));

function closeSwitch() {
  if (!switchOpen()) return;
  if (typeof switchSheet.close === "function") switchSheet.close();
  else switchSheet.removeAttribute("open");
}

function openSwitch() {
  if (busy || view !== "play" || !progress || switchOpen()) return;
  if (!switchSheet) {
    switchSheet = document.createElement("dialog");
    switchSheet.className = "ps-switch";
    switchSheet.setAttribute("aria-labelledby", "ps-switch-title");
    document.body.append(switchSheet);
    switchSheet.addEventListener("click", (event) => {
      // O toque fora da folha (no fundo) fecha.
      if (event.target === switchSheet) {
        closeSwitch();
        return;
      }
      const action = event.target.closest("[data-switch]")?.dataset.switch;
      if (action === "result") {
        closeSwitch();
        showResult();
      } else if (action === "close" || event.target.closest("a[href]")) {
        // O link segue o caminho de sempre; a folha só sai da frente.
        closeSwitch();
      }
    });
    // Sem `showModal` o navegador não fecha no Esc: o Esc é ouvido no documento.
    if (typeof switchSheet.showModal !== "function") {
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeSwitch();
      });
    }
  }
  switchSheet.innerHTML = switchMarkup();
  if (typeof switchSheet.showModal === "function") switchSheet.showModal();
  else switchSheet.setAttribute("open", "");
}

/**
 * A resposta registrada, como era antes das rodadas contínuas: a escolha, as
 * finalistas, o compartilhar e o caminho para as outras pesquisas. Desde a
 * ICM 76 (#354) ela só aparece com um servidor de antes das rodadas, quando a
 * pessoa sai da conta com a resposta na tela, ou quando o servidor recusa uma
 * resposta repetida e devolve a que valeu. "Mais uma rodada" saiu daqui: quem
 * continua votando faz isso pelo resultado.
 */
function renderDone({ focus = false } = {}) {
  view = "done";
  const picks = Array.isArray(response?.pickIds) ? response.pickIds.filter((id) => artById.has(id)) : [];
  // A resposta de um lote de duelos (ICM 83, #367) não tem escolhida da
  // final: em destaque fica o primeiro superlike, se houve, e embaixo as
  // outras escolhidas (até seis).
  const duel = !response?.championId && Array.isArray(response?.superIds);
  const champion = artById.has(response?.championId)
    ? response.championId
    : duel ? response.superIds.find((id) => picks.includes(id)) || "" : "";
  const others = picks.filter((id) => id !== champion).slice(0, duel ? 6 : picks.length);
  const copy = registeredCopy(NO_ROUNDS, survey?.status);
  const shareButton = (ghost) => (champion
    ? `<button class="ps-btn${ghost ? " ps-btn--ghost" : ""}" data-action="share" type="button" aria-label="Compartilhar minha escolha" aria-busy="true" disabled>Compartilhar</button>`
    : "");
  const actions = `<div class="ps-stack ps-stack--pair">${shareButton(false)}${nextLink()}</div>`;
  shell({
    step: "Registrada",
    filled: screens() + 1,
    mainClass: "ps-main--summary",
    fit: true,
    focus,
    body: `${registeredHeading(duel ? "Escolhas registradas" : "Escolha registrada", champion ? cardName(champion) : "Sua resposta está registrada.", copy)}
      ${champion ? `<div class="ps-hero">${staticCard(champion, "176px")}</div>` : ""}
      ${others.length ? `<p class="ps-label">${duel ? (champion ? "Também escolhidas" : "Suas escolhas") : "Também na final"}</p><div class="ps-row">${others.map((id) => staticCard(id, "84px", cardName(id))).join("")}</div>` : ""}
      ${actions}`,
  });
  // No duelo a imagem leva só a foto do superlike: as outras não foram a uma final.
  prepareShare(champion, duel ? [] : others);
}

/**
 * O aviso curto depois de confirmar uma rodada (ICM 76, #354): a rodada ficou
 * registrada e a seguinte está abrindo, sem toque. "Ver meu resultado" fica à
 * mão enquanto isso.
 */
function renderRegistered({ mixing = false } = {}) {
  view = "registered";
  shell({
    step: "Registrada",
    filled: screens() + 1,
    mainClass: "ps-main--play ps-main--registered",
    focus: true,
    body: `${heading(roundKicker(), "Rodada registrada", "Abrindo a próxima rodada…")}
      ${placeholderGrid()}
      <div class="ps-foot">${mixing ? "" : RESULT_LINK}</div>`,
  });
}

/**
 * O número ao lado de uma carta no resultado da pessoa. No duelo são os
 * pontos: a ordem é por eles (as cartas que a foto deixou para trás, por
 * duelo ou por dedução), e os votos de uma foto mais abaixo podem ser mais.
 * Nas pesquisas de antes do duelo, os votos.
 */
const ownScore = (summary, id) => (duelMode()
  ? summary.points[id] ? pointsText(summary.points[id]) : ""
  : summary.votes[id] ? votesText(summary.votes[id]) : "");

/** Dá para seguir votando: a pesquisa está aberta e há rodada pela metade, emitida ou por emitir. */
const canKeepVoting = () => survey?.status === "open"
  && resultData?.seenAll !== true
  && (Boolean(progress) || Boolean(nextRoundNumber(rounds, survey.status)) || (resultFromFeed && !rounds.progress));

/**
 * O resultado prévio da pessoa nesta pesquisa (ICM 76, #354): a primeira
 * colocada grande, as seguintes em lista (até cinco ao todo), quantas rodadas
 * e quantos confrontos ela viu, "Continuar votando" quando cabe e
 * "Compartilhar", com a imagem de sempre: a primeira colocada e as seguintes.
 */
function renderResult({ focus = false } = {}) {
  view = "result";
  if (isFinalResult(resultData, survey?.status)) {
    renderFinal({ focus });
    return;
  }
  const summary = resultSummary(resultData, rounds, (id) => artById.has(id));
  const loading = !resultData && !resultFailed;
  const first = summary.first;
  const more = canKeepVoting();
  const title = loading ? "Seu resultado" : first ? cardName(first) : "Ainda sem resultado";
  // No duelo (ICM 83, #367) a pessoa não conta rodadas: a linha diz os votos
  // dela e quantos duelos faltam. Ao lado de cada foto vão os pontos, que são
  // a ordem (ICM 85, #371), e o superlike, que soma pontos.
  const lines = [summary.votesLine, duelMode() ? summary.seenLine : summary.roundsLine].filter(Boolean).join(" ");
  const superLabel = (id) => (summary.superLikes[id] ? ` · ${summary.superLikes[id] === 1 ? "1 superlike" : `${summary.superLikes[id]} superlikes`}` : "");
  const votesLabel = (id) => `${ownScore(summary, id) ? ` · ${ownScore(summary, id)}` : ""}${superLabel(id)}`;
  const hint = loading
    ? "Carregando…"
    : first
      ? `${resultData?.seenAll === true ? "Você concluiu esta pesquisa. Sua primeira colocada" : "Sua primeira colocada até agora"}${votesLabel(first)}.${lines ? ` ${lines}` : ""}`
      : resultFailed ? "Não deu para carregar o seu resultado." : "Responda uma rodada para ver a sua primeira colocada.";
  const shareButton = first
    ? `<button class="ps-btn${more ? " ps-btn--ghost" : ""}" data-action="share" type="button" aria-label="Compartilhar meu resultado" aria-busy="true" disabled>Compartilhar</button>`
    : "";
  // Na própria pesquisa criada (ICM 84, #369), o caminho de volta são os
  // insights: no lugar de "Próxima pesquisa" quando não há mais o que votar,
  // e como link quando ainda há.
  const own = Boolean(created?.mine);
  const actions = more
    ? `<div class="ps-stack ps-stack--pair"><button class="ps-btn" data-action="continue" type="button">Continuar votando</button>${shareButton}</div>`
    : `<div class="ps-stack ps-stack--pair">${shareButton}${own ? `<a class="ps-btn ps-btn--ghost" id="ps-insights-link" href="${socialHref.created(surveyId)}">Ver insights</a>` : nextLink()}</div>`;
  shell({
    step: "Resultado",
    mainClass: "ps-main--summary ps-main--result",
    focus,
    body: `${heading(`${subject()} · Seu resultado`, title, hint)}
      ${first ? `<div class="ps-hero">${staticCard(first, "176px")}</div>` : ""}
      ${summary.rest.length ? `<p class="ps-label">Depois dela</p><ol class="ps-rank">${summary.rest.map((id, index) => `<li>${staticCard(id, "44px")}<span class="ps-survey-text"><small>${index + 2}º lugar${votesLabel(id)}</small><b>${escapeText(cardName(id))}</b></span></li>`).join("")}</ol>` : ""}
      ${more ? `<p class="ps-more">${own ? insightsLink() : '<a class="ps-link" href="./">Outras pesquisas</a>'}</p>` : ""}
      ${actions}`,
  });
  prepareShare(first, summary.rest.slice(0, 3));
}


/**
 * O resultado final (ICM 82, #362): com a pesquisa encerrada, duas abas.
 * "Geral" é a soma de todas as pessoas que o servidor manda só com a pesquisa
 * fechada (uma pessoa, um peso, em blocos de 5): a primeira colocada e as
 * seguintes até cinco, cada uma com votos e pontos. "Você" é o resultado da
 * própria pessoa, com os votos dela. Nenhuma escolha de outra pessoa aparece.
 * O compartilhar é só o da pessoa, na aba dela.
 */
function renderFinal({ focus = false } = {}) {
  const known = (id) => artById.has(id);
  const mine = resultSummary(resultData, rounds, known);
  const overall = overallSummary(resultData, known);
  const loading = !resultData && !resultFailed;
  if (!finalTab && resultData) finalTab = finalTabOnOpen(overall);
  const tab = finalTab || "geral";
  const general = tab === "geral";
  const place = (index, extra) => `${index + 1}º lugar${extra ? ` · ${extra}` : ""}`;
  let title = "Resultado final";
  let hint = "Carregando…";
  let first = "";
  let rows = [];
  if (resultFailed && !resultData) {
    hint = "Não deu para carregar o resultado.";
  } else if (loading) {
    // Fica "Carregando…".
  } else if (general) {
    const head = overall?.ranking[0];
    // Com gente somada e nenhuma carta conhecida (servidor com cartas que
    // este app não tem), o geral também fica indisponível.
    if (!overall || (!head && overall.rankedPeople > 0)) {
      title = "Geral indisponível";
      hint = "O resultado geral desta pesquisa ainda não está disponível.";
    } else if (!head) {
      title = "Ainda sem resultado geral";
      // Com 5 ou mais respostas e nenhum bloco: parte delas só pulou.
      hint = overall.people >= 5
        ? `Responderam ${overall.people} pessoas. O geral só aparece quando 5 delas escolhem ao menos uma foto, para não revelar a escolha de ninguém.`
        : overall.people
        ? `Responderam ${overall.people === 1 ? "1 pessoa" : `${overall.people} pessoas`}. O geral só aparece com 5 pessoas ou mais, para não revelar a escolha de ninguém.`
        : "Ninguém respondeu esta pesquisa.";
    } else {
      first = head.cardId;
      title = cardName(first);
      hint = [`Primeira colocada no geral · ${votesText(head.votes)} · ${pointsText(head.points)}.`, overall.votesLine, overall.peopleLine, "Cada pessoa pesa igual, jogue quantas rodadas jogar."].filter(Boolean).join(" ");
      rows = overall.ranking.slice(1).map((entry, index) => ({ id: entry.cardId, small: place(index + 1, `${votesText(entry.votes)} · ${pointsText(entry.points)}`) }));
    }
  } else if (mine.first) {
    first = mine.first;
    title = cardName(first);
    const votes = ownScore(mine, first) ? ` · ${ownScore(mine, first)}` : "";
    const yours = mine.totalVotes ? `${mine.totalVotes === 1 ? "1 voto seu" : `${mine.totalVotes} votos seus`}.` : "";
    hint = [`Sua primeira colocada${votes}.`, yours, mine.roundsLine].filter(Boolean).join(" ");
    rows = mine.rest.map((id, index) => ({ id, small: place(index + 1, ownScore(mine, id)) }));
  } else {
    title = "Você não respondeu";
    hint = "Esta pesquisa encerrou sem uma rodada sua. O geral está na outra aba.";
  }
  const tabButton = (id, label) => `<button class="ps-tab" type="button" role="tab" id="ps-tab-${id}" aria-selected="${tab === id}" aria-controls="ps-final-panel" tabindex="${tab === id ? 0 : -1}" data-action="final-tab" data-tab="${id}">${label}</button>`;
  const shareButton = !general && mine.first
    ? '<button class="ps-btn" data-action="share" type="button" aria-label="Compartilhar meu resultado" aria-busy="true" disabled>Compartilhar</button>'
    : "";
  shell({
    step: "Resultado final",
    mainClass: "ps-main--summary ps-main--result ps-main--final",
    focus,
    body: `<div class="ps-tabs" role="tablist" aria-label="Resultado final">${tabButton("geral", "Geral")}${tabButton("voce", "Você")}</div>
      <div class="ps-final-panel" id="ps-final-panel" role="tabpanel" aria-labelledby="ps-tab-${tab}">
      ${heading(`${subject()} · ${general ? "Resultado geral" : "Seu resultado"}`, title, hint)}
      ${first ? `<div class="ps-hero">${staticCard(first, "176px")}</div>` : ""}
      ${rows.length ? `<p class="ps-label">Depois dela</p><ol class="ps-rank">${rows.map((row) => `<li>${staticCard(row.id, "44px")}<span class="ps-survey-text"><small>${escapeText(row.small)}</small><b>${escapeText(cardName(row.id))}</b></span></li>`).join("")}</ol>` : ""}
      </div>
      <div class="ps-stack ps-stack--pair">${shareButton}${nextLink()}</div>`,
  });
  if (!general) prepareShare(mine.first, mine.rest.slice(0, 3));
  else prepareShare("");
}

/** Troca a aba do resultado final, sem ler nada de novo. */
function chooseFinalTab(tab) {
  if (view !== "result" || !["geral", "voce"].includes(tab) || tab === finalTab) return;
  finalTab = tab;
  renderResult();
  root.querySelector(`#ps-tab-${tab}`)?.focus({ preventScroll: true });
}

/**
 * Abre o resultado e lê o ranking da pessoa no servidor. Só lê: nada aqui
 * grava. O aviso que estiver na tela continua (quem chama decide).
 */
async function openResult({ focus = true } = {}) {
  window.clearTimeout(advanceTimer);
  const run = ++epoch;
  busy = false;
  resultData = null;
  resultFailed = false;
  finalTab = "";
  renderResult({ focus });
  const key = identity || readStored(IDENTITY_KEY);
  try {
    const data = await surveyApi.result(surveyId, key);
    if (run !== epoch || view !== "result") return;
    resultData = data && typeof data === "object" ? data : { answeredRounds: 0, ranking: [] };
  } catch (error) {
    if (run !== epoch || view !== "result") return;
    if (survey?.status === "closed" && !created && error.status === 403 && error.code === "CPF_REGISTRATION_REQUIRED") {
      // Encerrada (ICM 82): sem cadastro não há resultado, nem o geral. A
      // tela de encerrada, com o motivo.
      resultFromFeed = false;
      notice = "O resultado final aparece para quem fez o cadastro com CPF.";
      renderStopped("closed", { focus, noFinal: true });
      return;
    }
    if (resultFromFeed && error.status === 403 && error.code === "CPF_REGISTRATION_REQUIRED") {
      // `ver=resultado` com uma conta sem cadastro: não há resultado para
      // mostrar. Abre a página da pesquisa como se não houvesse o pedido (a
      // entrada de sempre, que leva ao cadastro no toque).
      resultFromFeed = false;
      identity = "";
      openSurvey();
      return;
    }
    resultFailed = true;
    notice = `${error.status === 429 ? "Muitas tentativas agora. Espere um pouco e tente de novo." : "Não conseguimos carregar o seu resultado agora."} ${retryButton("result")}`;
  }
  renderResult({ focus });
}

/** "Ver meu resultado": do voto, da confirmação ou do aviso de rodada registrada. */
function showResult() {
  if (!["play", "registered", "result"].includes(view) || (busy && view !== "registered")) return;
  if (view === "play" && uncertain) return;
  notice = "";
  openResult();
}

/**
 * "Continuar votando": volta para a rodada que está pela metade, ou pede a
 * seguinte. Pedir a seguinte com uma rodada emitida e sem resposta devolve
 * essa mesma: o toque repetido não emite duas.
 */
function continueVoting() {
  if (busy || view !== "result") return;
  notice = "";
  if (progress && survey?.status === "open") {
    view = "play";
    renderPlay({ focus: true });
    return;
  }
  start({ next: true });
}

// Compartilhar --------------------------------------------------------------

// A imagem com a escolha e as finalistas é montada quando a tela aparece, com
// as cartas que já estão na tela, e o botão libera quando ela fica pronta.
// Assim o toque chama o compartilhamento do aparelho na hora, como os
// navegadores exigem, já com a imagem. O toque só tem dois destinos: o
// compartilhamento do aparelho com a imagem, ou a prévia na tela. Se a imagem
// não sair no prazo, o botão libera mesmo assim e o toque abre a prévia, que
// espera a imagem ou oferece tentar de novo. O link só vai se a pessoa pedir.
const SHARE_PREPARE_MS = 8000;
const SHARE_LOCK_MS = 10000;
let shareFile = null;
// Cada preparação tem um número: o resultado de uma preparação antiga (a tela
// mudou, ou a pessoa pediu para tentar de novo) é ignorado.
let shareRun = 0;
let sharePreparing = false;
let shareChampion = "";
let shareOthers = [];
let shareLabels = CHOICE_LABELS;
let sharing = false;
let sharingTimer = 0;
// A prévia: a imagem na tela, para baixar, onde o aparelho não compartilha arquivo.
let sharePreview = null;
let sharePreviewUrl = "";

function prepareShare(champion, others = shareOthers) {
  const run = ++shareRun;
  shareFile = null;
  shareChampion = champion;
  shareOthers = others;
  sharePreparing = Boolean(champion);
  if (!champion) return;
  const art = artById.get(champion);
  const current = () => run === shareRun && (view === "done" || view === "result") && shareChampion === champion;
  const release = () => {
    const button = root.querySelector('[data-action="share"]');
    if (!current() || !button) return;
    button.dataset.ready = shareFile ? "true" : "text";
    button.disabled = false;
    button.removeAttribute("aria-busy");
  };
  // O prazo é desta preparação: outra tela não o apaga.
  const timer = window.setTimeout(release, SHARE_PREPARE_MS);
  // No resultado os rótulos falam da primeira colocada e das seguintes.
  shareLabels = view === "result" ? RESULT_LABELS : CHOICE_LABELS;
  shareImage({
    src: art.src,
    name: art.name,
    question: question(),
    labels: shareLabels,
    others: others.map((id) => ({ src: artById.get(id).src })),
    photos: [art, ...others.map((id) => artById.get(id))].map((card) => card.photo).filter(Boolean),
  }).then((file) => {
    window.clearTimeout(timer);
    if (!current()) return;
    sharePreparing = false;
    shareFile = file;
    release();
    // A prévia pode estar aberta à espera da imagem.
    if (sharePreviewOpen()) renderSharePreview();
  });
}

/** O link que vai junto: a pesquisa criada tem endereço próprio (`?c=`). */
const shareLinkUrl = () => (created ? `https://polimatch.com.br/?c=${encodeURIComponent(surveyId)}` : "");

/** Trava contra o toque repetido, com saída: um compartilhamento que nunca responde não mata o botão. */
function lockShare() {
  sharing = true;
  window.clearTimeout(sharingTimer);
  sharingTimer = window.setTimeout(() => { sharing = false; }, SHARE_LOCK_MS);
  return () => {
    window.clearTimeout(sharingTimer);
    sharing = false;
  };
}

/** Só acontece no toque. Leva as escolhas da pessoa, nunca resultado somado. */
async function share() {
  const champion = shareChampion;
  if ((view !== "done" && view !== "result") || !artById.has(champion)) return;
  if (sharePlan(navigator, shareFile) === "preview") {
    openSharePreview();
    return;
  }
  if (sharing) return;
  const release = lockShare();
  const outcome = await shareChoice({ surveyId, name: cardName(champion), question: question(), file: shareFile, url: shareLinkUrl() });
  release();
  // O aparelho recusou o arquivo: a imagem continua sendo a entrega. Quem
  // compartilhou ou fechou a folha não vê nada a mais.
  if ((view === "done" || view === "result") && outcome === "failed") openSharePreview();
}

function sharePreviewOpen() {
  return Boolean(sharePreview?.hasAttribute("open"));
}

function releaseSharePreviewUrl() {
  if (sharePreviewUrl) URL.revokeObjectURL(sharePreviewUrl);
  sharePreviewUrl = "";
}

/** Desenha a prévia conforme a imagem: pronta, a caminho ou sem sair. */
function renderSharePreview() {
  releaseSharePreviewUrl();
  if (shareFile) sharePreviewUrl = URL.createObjectURL(shareFile);
  sharePreview.innerHTML = sharePreviewMarkup({
    state: shareFile ? "ready" : sharePreparing ? "preparing" : "failed",
    url: sharePreviewUrl,
    name: cardName(shareChampion),
    others: shareOthers.map(cardName),
    othersLabel: shareLabels === RESULT_LABELS ? "Depois dela" : "Também na final",
    canShareLink: typeof navigator.share === "function",
  });
  sharePreview.focus({ preventScroll: true });
}

function openSharePreview() {
  if (!artById.has(shareChampion) || sharePreviewOpen()) return;
  if (!sharePreview) {
    sharePreview = document.createElement("dialog");
    sharePreview.className = "ps-share";
    sharePreview.setAttribute("aria-label", "Imagem para compartilhar");
    sharePreview.tabIndex = -1;
    document.body.append(sharePreview);
    sharePreview.addEventListener("close", sharePreviewClosed);
    sharePreview.addEventListener("click", (event) => {
      const action = event.target.closest("[data-share]")?.dataset.share;
      if (action === "close") closeSharePreview();
      else if (action === "link") shareLink();
      else if (action === "retry") {
        prepareShare(shareChampion);
        renderSharePreview();
      }
    });
    // Sem `showModal` o navegador não fecha no Esc: o Esc é ouvido no documento.
    if (typeof sharePreview.showModal !== "function") {
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeSharePreview();
      });
    }
  }
  // A imagem não saiu e ninguém está montando: o toque tenta de novo.
  if (!shareFile && !sharePreparing) prepareShare(shareChampion);
  // Sem `showModal` (Safari antes do 15.4) a prévia abre pelo atributo.
  if (typeof sharePreview.showModal === "function") sharePreview.showModal();
  else sharePreview.setAttribute("open", "");
  renderSharePreview();
}

/** Solta a imagem da prévia. Pode rodar duas vezes: o evento de fechar do navegador chega um instante depois. */
function sharePreviewClosed() {
  const wasShown = Boolean(sharePreview.innerHTML);
  releaseSharePreviewUrl();
  sharePreview.innerHTML = "";
  if (wasShown) root.querySelector('[data-action="share"]')?.focus({ preventScroll: true });
}

function closeSharePreview() {
  if (!sharePreviewOpen()) return;
  if (typeof sharePreview.close === "function") sharePreview.close();
  else sharePreview.removeAttribute("open");
  // O navegador avisa do fechamento num instante seguinte: a imagem sai já.
  sharePreviewClosed();
}

/** O segundo botão da prévia: o link da pesquisa, pelo aparelho ou copiado. */
async function shareLink() {
  const champion = shareChampion;
  if (sharing || !artById.has(champion)) return;
  const release = lockShare();
  const outcome = await shareChoice({ surveyId, name: cardName(champion), question: question(), file: null, url: shareLinkUrl() });
  release();
  const text = {
    copied: "Link copiado. Cole onde quiser compartilhar.",
    unavailable: "Este navegador não copia por aqui. O endereço é polimatch.com.br.",
    failed: "Não deu para compartilhar o link agora. Tente de novo.",
  }[outcome];
  const target = sharePreview?.querySelector("#ps-share-notice");
  if (!text || !target) return;
  target.textContent = text;
  target.hidden = false;
}

function renderStopped(kind, { focus = false, noFinal = false } = {}) {
  view = kind;
  // Encerrada (ICM 82, #362): quem entrou com Google tem o resultado final a
  // um toque; quem não entrou lê que precisa entrar. A pesquisa criada tirada
  // do ar também chega aqui como fechada, e não tem resultado final.
  // `noFinal`: a conta já tentou e não tem cadastro; o botão só repetiria a recusa.
  const final = kind === "closed" && !created;
  const account = final && signedIn() && !noFinal;
  const copy = {
    closed: ["Encerrada", "Esta pesquisa foi encerrada.", final && !account && !noFinal ? "Ela não recebe mais respostas. Entre com Google para ver o resultado final." : "Ela não recebe mais respostas."],
    scheduled: ["Em breve", "Esta pesquisa ainda não abriu.", "Volte quando ela estiver aberta."],
    unavailable: ["Pesquisa", "Esta pesquisa não está disponível.", "Volte mais tarde."],
  }[kind];
  const finalButton = account ? '<button class="ps-btn" data-action="final" type="button">Ver resultado final</button>' : "";
  shell({
    step: copy[0],
    mainClass: "ps-main--entry",
    focus,
    body: `${heading("Pesquisa", copy[1], copy[2])}${atHome ? (finalButton ? `<div class="ps-stack">${finalButton}</div>` : "") : `<div class="ps-stack">${finalButton}${ALL_SURVEYS_LINK}</div>`}`,
  });
}

/** "Ver resultado final" na tela de encerrada: só lê o resultado, nada sorteia. */
function showFinal() {
  if (view !== "closed" || busy || created || !signedIn()) return;
  notice = "";
  identity = readStored(IDENTITY_KEY);
  resultFromFeed = false;
  openResult();
}

const renderClosed = (status, options) => renderStopped(status === "scheduled" ? "scheduled" : "closed", options);

// Imagens -------------------------------------------------------------------

function imageSettled(image) {
  if (image.complete) return image.naturalWidth > 0 ? Promise.resolve() : Promise.reject(new Error("imagem"));
  return new Promise((resolve, reject) => {
    image.addEventListener("load", resolve, { once: true });
    image.addEventListener("error", () => reject(new Error("imagem")), { once: true });
  });
}

/**
 * Libera o toque só quando as quatro cartas da tela estão visíveis. Carta
 * que falha ou que não chega no prazo trava a tela inteira, com saída.
 */
function armGrid() {
  const grid = root.querySelector(".ps-grid");
  if (!grid || !grid.querySelector("button")) return;
  const token = gridToken;
  let timer = 0;
  const deadline = new Promise((_, reject) => {
    timer = window.setTimeout(() => reject(new Error("prazo")), GRID_TIMEOUT_MS);
  });
  Promise.race([Promise.all([...grid.querySelectorAll("img")].map(imageSettled)), deadline]).then(
    () => {
      window.clearTimeout(timer);
      if (token !== gridToken) return;
      grid.dataset.ready = "true";
      // Travada, a grade mostra as cartas sem liberar o toque.
      if (grid.dataset.locked === "true") return;
      for (const button of grid.querySelectorAll("button")) button.disabled = false;
      // As fotos do duelo estão na tela e o toque liberado: o tempo de decisão corre daqui.
      if (clockDuel >= 0) lotClock.show(clockDuel);
    },
    () => {
      window.clearTimeout(timer);
      if (token !== gridToken) return;
      notice = `Não conseguimos carregar as cartas.${navigator.onLine === false ? " Confira a conexão." : ""} ${retryButton("reload-cards")}`;
      const target = root.querySelector("#ps-notice");
      target.innerHTML = notice;
      target.hidden = false;
      // O aviso ocupa altura: a faixa "A seguir" confere se ainda cabe.
      fitNextStrip();
    },
  );
}

function preload(cardIds = []) {
  for (const id of cardIds) {
    if (!artById.has(id)) continue;
    const { src, srcset } = artSources(id);
    const image = new Image();
    image.decoding = "async";
    if (srcset) {
      image.sizes = GRID_SIZES;
      image.srcset = srcset;
    }
    image.src = src;
  }
}

// Ações ---------------------------------------------------------------------

const validGroups = (groups) => Array.isArray(groups) && groups.length > 0
  && groups.every((group) => Array.isArray(group) && group.length > 0 && group.every((id) => artById.has(id)));

/**
 * A pesquisa parou com uma rodada nova pela metade: a tela volta para a
 * última rodada que a pessoa respondeu, que continua valendo, e o aviso diz o
 * que aconteceu com a rodada que não foi confirmada.
 */
function showLastAnswered(text = "") {
  response = rounds.lastAnswered.response;
  rounds = { ...rounds, round: rounds.lastAnswered.round, open: false };
  progress = null;
  persist();
  notice = text;
  openResult();
}

/** O aviso de quem pediu outra rodada sem duelo por fazer. */
const ALL_SEEN_NOTICE = "Você já concluiu esta pesquisa.";

/**
 * O que o sorteio devolveu. `next` diz que a pessoa pediu outra rodada: se o
 * servidor devolveu a última respondida, não havia rodada para abrir.
 */
function applyDraw(result, { next = false, auto = false, mix = [] } = {}) {
  resultFromFeed = false;
  survey = result?.survey || survey;
  rounds = roundState(result);
  const groups = result?.draw?.groups;
  // Votação misturada: sem rodada para abrir nesta pesquisa, vai à seguinte.
  if (mix.length && (result?.response || survey?.status !== "open" || !validGroups(groups))) {
    mixTo(mix);
    return;
  }
  if (result?.response) {
    response = result.response;
    // Outra aba pode já ter aberto o lote seguinte enquanto este pedido
    // voltava: o que ela guardou dele continua guardado. Sem isso, esta aba
    // apagaria o registro e a outra entenderia que o lote dela foi respondido
    // (ICM 83, #367).
    const newer = savedRecord();
    progress = newer && newer.identity === identityTag(identity) && savedLaterRound(newer, rounds.round) ? newer.progress : null;
    persist();
    progress = null;
    // Com a pesquisa fora da janela, o resultado não diz por que a rodada
    // não abriu: o aviso diz. Aberta, o pedido de outra rodada que volta com
    // a última respondida quer dizer que não havia confronto por ver: o aviso
    // diz, e "Continuar votando" some (o progresso do servidor não deixa).
    if (next && survey?.status !== "open") notice = "Esta pesquisa fechou. Não dá para jogar outra rodada.";
    else if (next) notice = ALL_SEEN_NOTICE;
    // Um servidor de antes das rodadas não tem resultado: vale a tela de antes.
    if (rounds.round) openResult();
    else renderDone({ focus: true });
    return;
  }
  if (survey?.status !== "open") {
    if (rounds.lastAnswered) {
      showLastAnswered(survey?.status === "closed" && hasSavedPicks()
        ? "A pesquisa fechou antes de você terminar a rodada nova. A escolha dela não foi registrada."
        : "");
      return;
    }
    // Quem tinha escolhas neste aparelho precisa saber que elas não chegaram a valer.
    if (survey?.status === "closed" && hasSavedPicks()) notice = "A pesquisa fechou antes de você terminar. Sua escolha não foi registrada.";
    renderClosed(survey?.status, { focus: true });
    return;
  }
  if (!validGroups(groups)) {
    notice = "Atualize a página para abrir esta pesquisa.";
    renderStopped("unavailable", { focus: true });
    return;
  }
  // Abrir uma pesquisa já respondida, sem toque, mostra o resultado, mesmo com
  // uma rodada emitida e ainda não tocada: só quem já escolheu carta nela
  // volta direto para o voto. O toque em "Continuar votando" abre essa rodada.
  if (resultOnOpen(rounds, { auto, hasPicks: hasSavedPicksFor(groups) })) {
    response = rounds.lastAnswered.response;
    // O lote emitido e ainda não tocado pode estar aberto em outra aba: o que
    // ela guardou dele continua guardado. Sem isso, esta aba apagaria o
    // registro e a outra entenderia que o lote foi respondido (ICM 83, #367).
    const kept = savedRecord();
    progress = kept && kept.identity === identityTag(identity) && sameGroups(kept.progress?.groups, groups) ? kept.progress : null;
    persist();
    progress = null;
    openResult();
    return;
  }
  // Cadastro por atualizar (ICM 88, #377): daqui para baixo a tela seria o
  // duelo. No lugar dele entra a tela curta de atualização; o lote sorteado
  // fica guardado e abre depois dela, sem novo sorteio. Ver o resultado e
  // navegar não passam por aqui.
  if (registrationOutdated(result)) {
    openUpdate(result, { next, auto, mix });
    return;
  }
  // As escolhas salvas só voltam se o sorteio for o mesmo, da mesma rodada,
  // seja qual for a identidade.
  progress = restoreProgress(savedRecord()?.progress, groups, undefined, rounds.round);
  // O lote na tela: os motivos que o sorteio trouxe e os tempos já contados.
  duelWhy = lotReasons(result?.draw, groups);
  lotClock.load(duelTimes(progress));
  response = null;
  superArmed = false;
  persist();
  view = "play";
  renderPlay({ focus: true });
}

function sessionNotice() {
  // Com conta Google a saída é sair e entrar de novo; sem conta, entrar.
  const way = accountKind(readStored(IDENTITY_KEY)) === "google" ? "Abra o menu, saia da conta e entre de novo." : "Abra o menu e entre com Google.";
  return `Sua sessão precisa ser recuperada. ${way} ${MENU_LINK}`;
}

/**
 * A entrada com o aviso de conta trocada. Sem conta nenhuma no aparelho, o
 * toque leva à entrada com Google, e o texto diz isso. `recorded`: a confirmação
 * que viajava quando a conta mudou chegou e foi registrada na conta de antes;
 * se a pessoa saiu da conta, vê a tela de registrada.
 */
function renderSwitched({ recorded = false } = {}) {
  const signedOut = !readStored(IDENTITY_KEY);
  if (signedOut && recorded) {
    // A pessoa acabou de responder: a tela de registrada, sem convite para
    // responder outra vez como visitante.
    switched = false;
    response = null;
    notice = "Você saiu da conta neste aparelho. A sua última resposta foi registrada.";
    renderDone({ focus: true });
    return;
  }
  notice = [
    signedOut ? "Você saiu da conta neste aparelho." : "Sua conta mudou.",
    recorded ? "A sua última resposta foi registrada na conta anterior." : "",
    signedOut ? "Toque em Começar para entrar de novo." : "Toque em Continuar para seguir com a conta atual.",
  ].filter(Boolean).join(" ");
  renderEntry({ label: signedOut ? "Começar" : "Continuar", focus: true });
}

/** A conta desta aba deixou de ser a que está salva: recomeça com a atual, com um toque. */
function identityChanged() {
  // A pesquisa criada não sobrevive à troca de conta: as fotos podem ser de um
  // perfil privado que a conta nova não vê. A página reabre com a conta atual.
  if (created) {
    resetSurveyState();
    init();
    return;
  }
  const wasDone = view === "done" || view === "result" || view === "registered";
  resultFromFeed = false;
  epoch += 1;
  busy = false;
  uncertain = false;
  window.clearTimeout(advanceTimer);
  // A faixa "A seguir" era da conta de antes, e as fotos de capa dela também.
  dropNextStrip();
  social.releasePhotos();
  identity = "";
  progress = null;
  response = null;
  rounds = NO_ROUNDS;
  // Com a pesquisa parada não há entrada para oferecer: a página reabre e
  // mostra a resposta da conta atual, se houver.
  if (survey && survey.status !== "open") {
    switched = false;
    init();
    return;
  }
  // Quem estava vendo a própria resposta e saiu da conta não é convidado a
  // responder de novo como visitante.
  if (wasDone && !readStored(IDENTITY_KEY)) {
    switched = false;
    notice = "Você saiu da conta neste aparelho. A sua resposta continua registrada.";
    renderDone({ focus: true });
    return;
  }
  view = "entry";
  switched = true;
  renderSwitched();
}

/**
 * A conta mudou enquanto a confirmação viajava, e a resposta foi registrada
 * na conta de antes. O aparelho guarda que aquela conta respondeu, e a pessoa
 * lê que a resposta valeu. Se a conta já voltou a ser a de antes, a tela
 * mostra a resposta.
 */
function recordedBeforeSwitch(key, result) {
  if (!result?.response) return;
  if (identity === key) {
    // A conta trocou e voltou enquanto a confirmação viajava: a resposta é
    // desta conta. Vale mais que o sorteio pedido na volta, que saiu do
    // servidor antes de a confirmação chegar.
    epoch += 1;
    busy = false;
    uncertain = false;
    switched = false;
    window.clearTimeout(advanceTimer);
    survey = result.survey || survey;
    response = result.response;
    rounds = roundState(result);
    progress = null;
    notice = "";
    persist();
    if (rounds.round) openResult();
    else renderDone({ focus: true });
    return;
  }
  const saved = savedRecord();
  if (saved?.identity === identityTag(key)) {
    safeStorage.set(PHOTO_SURVEY_STORAGE_KEY, savedProgressText(readStored(PHOTO_SURVEY_STORAGE_KEY), surveyId, {
      identity: saved.identity,
      progress: null,
      answered: true,
    }));
  }
  if (switched && view === "entry" && !busy) renderSwitched({ recorded: true });
}

/** Põe a pesquisa no endereço, para a recarga voltar a ela e não à capa. */
function leaveHome() {
  if (!atHome) return;
  atHome = false;
  try {
    window.history.replaceState(window.history.state, "", surveyHref(surveyId));
  } catch {
    // Sem histórico (página aberta de um arquivo, por exemplo) a pesquisa segue nesta visita.
  }
}

/**
 * Abre ou retoma a pesquisa. `auto` é a retomada sem toque (abrir a página ou
 * outra aba confirmar): nela nunca se cria jogador nem se troca de identidade.
 * `next` é o toque em "Mais uma rodada": o pedido de sorteio leva o pedido da
 * rodada seguinte. Só um toque manda `next`; a retomada e a capa, nunca.
 */
async function start({ auto = false, retried = false, fromGate = false, next = false, hold = 0, mix = [] } = {}) {
  if (busy || !surveyId) return;
  leaveHome();
  busy = true;
  notice = "";
  uncertain = false;
  switched = false;
  const run = ++epoch;
  const key = readStored(IDENTITY_KEY);
  if (!key && auto) {
    busy = false;
    init();
    return;
  }
  // Sem conta Google não há sorteio. A retomada sem toque fica na entrada da
  // pesquisa, à espera do toque. Quem tocou vai para a entrada com Google,
  // mas só se a pesquisa segue aberta: a tela pode estar parada há muito
  // tempo, e ninguém faz cadastro para descobrir depois que ela fechou.
  if (accountKind(key) !== "google") {
    // A pesquisa criada só abre com conta: sem ela, a página mostra a entrada com Google.
    if (created) {
      resetSurveyState();
      init();
      return;
    }
    if (auto) {
      busy = false;
      openSurvey({ resume: false });
      return;
    }
    view = "entry";
    renderEntry({ pending: "Abrindo…" });
    try {
      survey = await surveyApi.load(surveyId);
    } catch (error) {
      if (run !== epoch) return;
      busy = false;
      failStart(error);
      return;
    }
    if (run !== epoch) return;
    busy = false;
    if (survey?.status !== "open") {
      renderClosed(survey?.status, { focus: true });
      return;
    }
    // A pessoa pode ter entrado pelo menu enquanto a pesquisa era lida.
    if (signedIn()) start();
    else openGate("signin");
    return;
  }
  if (fromGate) renderGate();
  else if (hold) {
    // O aviso "Rodada registrada" já está na tela e fica até o sorteio chegar.
  } else {
    view = "entry";
    if (next) renderOpening("Abrindo a rodada nova…");
    else if (resumable()) renderOpening();
    else renderEntry({ pending: "Abrindo…" });
  }
  identity = key;
  let result;
  const startedAt = Date.now();
  // O aviso de rodada registrada fica ao menos `hold` ms, para dar para ler.
  const held = async () => {
    const left = hold - (Date.now() - startedAt);
    if (left > 0) await new Promise((resolve) => { window.setTimeout(resolve, left); });
  };
  try {
    result = await surveyApi.draw(surveyId, key, { next });
  } catch (error) {
    await held();
    if (run !== epoch) return;
    busy = false;
    if (error.status === 403 && error.code === "CPF_REGISTRATION_REQUIRED") {
      // A conta ainda não tem cadastro. Sem toque, a entrada da pesquisa.
      identity = "";
      if (auto) {
        openSurvey({ resume: false });
        return;
      }
      // Com o toque, o formulário, mas só se a pesquisa segue aberta: o
      // servidor recusa pela falta do cadastro antes de olhar se ela fechou,
      // e ninguém faz o cadastro para descobrir isso depois.
      busy = true;
      try {
        survey = await surveyApi.load(surveyId);
      } catch {
        // Sem essa leitura o formulário abre assim mesmo: o sorteio confere depois.
      }
      if (run !== epoch) return;
      busy = false;
      if (survey && survey.status !== "open") renderClosed(survey.status, { focus: true });
      else openGate("form");
      return;
    }
    if (error.status === 401 && readStored(IDENTITY_KEY) !== key) {
      // A identidade mudou no meio do pedido. Sem toque, só o aviso. O pedido
      // de outra rodada era da conta de antes: não é repetido para a atual.
      if (auto || retried || next) identityChanged();
      else start({ retried: true, fromGate });
      return;
    }
    if (error.status === 401 && !(survey && survey.status !== "open")) {
      // A sessão venceu ou foi encerrada no servidor. O aparelho esquece a
      // chave morta e a pessoa entra de novo: repetir o pedido com ela daria
      // sempre a mesma recusa. As escolhas guardadas neste aparelho ficam, e
      // voltam se o sorteio da conta for o mesmo.
      forgetDeadSession(key);
      identity = "";
      if (auto) {
        view = "entry";
        notice = "Sua sessão venceu. Toque em Começar para entrar de novo.";
        renderEntry({ focus: true });
      } else {
        openGate("signin", "Sua sessão venceu. Entre de novo para continuar.");
      }
      return;
    }
    // Na votação misturada, a pesquisa que falhou dá a vez à seguinte.
    if (mix.length) {
      mixTo(mix);
      return;
    }
    // Com a resposta na tela, a falha de "Mais uma rodada" não a tira de lá.
    if (next && (response || resultFromFeed)) failNext(error);
    else failStart(error);
    return;
  }
  await held();
  if (run !== epoch) return;
  busy = false;
  applyDraw(result, { next, auto, mix });
}

/**
 * A rodada nova não abriu (depois de confirmar, ou no toque em "Continuar
 * votando"): a tela vai para o resultado, com o motivo. "Continuar votando"
 * fica lá para tentar de novo, e repetir o pedido não emite duas rodadas: com
 * uma rodada emitida e sem resposta, o servidor devolve essa. Um servidor de
 * antes das rodadas não chega aqui.
 */
function failNext(error) {
  if (error.status === 404) {
    renderStopped("unavailable", { focus: true });
    return;
  }
  if (error.status === 409 && error.code === "PHOTO_SURVEY_CLOSED") {
    stoppedByServer(error);
    notice = "Esta pesquisa fechou. Não dá para jogar outra rodada.";
  } else if (error.status === 429) {
    notice = "Muitas tentativas agora. Espere um pouco e tente de novo.";
  } else if (error.status === 0 && navigator.onLine === false) {
    notice = "Não conseguimos abrir a rodada nova. Confira a conexão e tente de novo.";
  } else {
    notice = "Não conseguimos abrir a rodada nova agora. Tente de novo em instantes.";
  }
  if (rounds.round || resultFromFeed) openResult();
  else renderDone({ focus: true });
}

/**
 * O servidor recusou porque a pesquisa parou depois de esta página ser
 * aberta. A página guarda isso: quem troca de conta em seguida vê a pesquisa
 * parada, não a entrada.
 */
function stoppedByServer(error) {
  survey = { ...(survey || {}), status: error.body?.current?.status === "scheduled" ? "scheduled" : "closed" };
}

function failStart(error) {
  if (error.status === 404) {
    renderStopped("unavailable", { focus: true });
    return;
  }
  if (error.status === 409 && error.code === "PHOTO_SURVEY_CLOSED") {
    stoppedByServer(error);
    renderClosed(error.body?.current?.status, { focus: true });
    return;
  }
  if (error.status === 401) {
    // Só chega aqui com a pesquisa parada (a sessão vencida de uma pesquisa
    // aberta é tratada em start): não há o que recuperar, vale a tela de fechada.
    renderClosed(survey?.status, { focus: true });
    return;
  }
  const busyServer = error.status === 429 ? "Muitas tentativas agora. Espere um pouco e tente de novo." : "";
  if (survey && survey.status !== "open") {
    // A pesquisa não está aberta e não deu para conferir se há resposta desta
    // identidade: a pessoa fica na tela de fechada, sem entrada para começar e
    // sem ler que nada foi registrado.
    notice = `${busyServer || "Não conseguimos conferir agora se há uma resposta sua nesta pesquisa."} ${retryButton("init")}`;
    renderClosed(survey.status, { focus: true });
    return;
  }
  const saved = resumable() ? savedRecord() : null;
  if (saved?.answered) {
    // Quem já respondeu não volta para a entrada só porque o servidor não respondeu.
    response = null;
    // A nova tentativa refaz a abertura, sem toque de rodada: quem respondeu
    // vê o resultado, e nenhuma rodada nasce dela.
    notice = `${busyServer || "Não conseguimos falar com o servidor para mostrar a sua escolha."} ${retryButton("init")}`;
    renderDone({ focus: true });
    return;
  }
  notice = busyServer || (saved
    ? "Não conseguimos abrir a pesquisa agora. Suas escolhas continuam neste aparelho."
    : "Não conseguimos abrir a pesquisa agora. Nenhuma escolha foi registrada.");
  renderEntry({ label: "Tentar de novo", focus: true });
}

async function submit() {
  if (busy || !progress || view !== "play") return;
  const body = responseBody(progress, rounds.round);
  if (!body) return;
  busy = true;
  notice = "";
  const run = ++epoch;
  const key = identity;
  // A pesquisa e a visão desta resposta: a pessoa pode voltar ao feed com a
  // resposta ainda no caminho (ICM 77, #356).
  const sent = surveyId;
  const visit = visits;
  // No duelo a tela do último duelo fica como está enquanto as escolhas viajam.
  const duel = isDuelProgress(progress);
  if (!duel || !duelSendingInPlace()) renderPlay({ sending: true });
  let result;
  try {
    result = await surveyApi.respond(surveyId, key, body);
  } catch (error) {
    if (run !== epoch) return;
    busy = false;
    failSubmit(error, key);
    return;
  }
  if (run !== epoch) {
    if (visit !== visits) answeredAfterLeaving(sent, key, result);
    else recordedBeforeSwitch(key, result);
    return;
  }
  busy = false;
  uncertain = false;
  feedStale = true;
  survey = result?.survey || survey;
  response = result?.response || null;
  rounds = roundState(result);
  progress = null;
  persist();
  const after = afterConfirm(response ? rounds : NO_ROUNDS, survey?.status);
  if (after === "done") renderDone({ focus: true });
  else if (after === "result") openResult();
  else {
    // A rodada seguinte abre sozinha: o aviso fica um instante e o sorteio
    // pede a rodada seguinte. Foi a pessoa quem confirmou: é o toque dela.
    // A pesquisa criada não entra na votação misturada: ela é de uma pessoa.
    const queue = mixEnabled() && !created ? mixQueue(surveyId, PHOTO_SURVEYS, new Date()) : [];
    // No duelo (ICM 83, #367) não há aviso de rodada registrada: o último
    // duelo fica na tela até o lote seguinte chegar, e a pessoa só segue.
    const hold = duel ? 1 : REGISTERED_MS;
    // Para o resto da página o estado é o mesmo do aviso: a rodada está
    // registrada e a seguinte está abrindo.
    if (duel) view = "registered";
    else renderRegistered({ mixing: queue.length > 1 });
    if (queue.length > 1) mixTo(queue, hold);
    else start({ next: true, hold });
  }
}

/**
 * Votação misturada: tenta a primeira pesquisa da fila; se ela não tem rodada
 * para abrir (fechou, a pessoa já viu todos os confrontos, ou o servidor
 * falhou), passa à seguinte. A última da fila é a pesquisa de onde a pessoa
 * veio, e nela vale o fluxo de sempre. O endereço troca sem entrada nova no
 * histórico: o voltar leva ao feed, como antes.
 */
function mixTo(queue, hold = 0) {
  const [id, ...rest] = queue;
  if (id !== surveyId) {
    resetSurveyState();
    atHome = false;
    useSurvey(id);
    try {
      window.history.replaceState(window.history.state, "", `./?p=${encodeURIComponent(id)}`);
    } catch {
      // Sem trocar o endereço, recarregar volta à pesquisa anterior; o voto segue igual.
    }
  }
  start({ next: true, hold, mix: rest });
}

function failSubmit(error, key) {
  if (error.status === 403 && error.code === "CPF_REGISTRATION_REQUIRED") {
    // A conta ficou sem cadastro no meio do caminho. As escolhas continuam
    // neste aparelho e voltam depois do cadastro, se o sorteio for o mesmo.
    uncertain = false;
    openGate("form", "Falta o cadastro para registrar a sua escolha. As suas escolhas continuam neste aparelho.");
    return;
  }
  if (error.status === 409 && error.code === "PHOTO_SURVEY_ALREADY_ANSWERED" && error.body?.current) {
    uncertain = false;
    feedStale = true;
    response = error.body.current;
    progress = null;
    // A recusa traz a resposta que valeu, sem o progresso: a tela mostra a
    // resposta e não oferece outra rodada. Abrir a pesquisa de novo oferece.
    const answeredRound = rounds.round;
    rounds = { ...NO_ROUNDS, round: answeredRound };
    persist();
    notice = answeredRound >= 2
      ? "Você já tinha respondido esta rodada. Vale a primeira resposta, que é esta."
      : "Você já tinha respondido esta pesquisa. Vale a primeira resposta, que é esta.";
    renderDone({ focus: true });
    return;
  }
  if (error.status === 409 && error.code === "PHOTO_SURVEY_CLOSED") {
    uncertain = false;
    stoppedByServer(error);
    if (rounds.lastAnswered) {
      // As rodadas anteriores continuam registradas: só esta não chegou a valer.
      showLastAnswered("A pesquisa fechou antes de a sua escolha chegar. A escolha desta rodada não foi registrada.");
      return;
    }
    notice = "A pesquisa fechou antes de a sua escolha chegar. Sua escolha não foi registrada.";
    renderClosed(error.body?.current?.status, { focus: true });
    return;
  }
  if (error.status === 404) {
    uncertain = false;
    renderStopped("unavailable", { focus: true });
    return;
  }
  // Sem resposta, ou com falha do servidor, não dá para saber se foi gravada.
  // Até o servidor dizer o que tem guardado, a escolha fica travada: trocar
  // agora poderia mostrar uma escolha e registrar outra. Uma recusa que não
  // chega a olhar a resposta guardada (limite de requisições, sessão) não
  // desfaz a dúvida; `uncertain` só volta a falso onde o servidor respondeu
  // sobre ela.
  if (error.status === 0 || error.status >= 500) {
    uncertain = true;
    notice = "Não deu para saber se a sua resposta chegou. Toque em Tentar de novo para conferir: nada é registrado duas vezes.";
    renderPlay({ focus: true });
    return;
  }
  if (error.status === 401) {
    if (readStored(IDENTITY_KEY) !== key) {
      identityChanged();
      return;
    }
    notice = sessionNotice();
    renderPlay({ focus: true });
    return;
  }
  if (error.code === "PHOTO_SURVEY_RESPONSE_INVALID" && error.body?.current?.reason === "answer-id") {
    // O recibo foi recusado, e o servidor só chega a essa recusa quando não
    // tem resposta guardada deste jogador: um recibo novo resolve.
    uncertain = false;
    progress = { ...progress, answerId: crypto.randomUUID() };
    persist();
    notice = "Não conseguimos registrar agora. Sua escolha continua aqui.";
    renderPlay({ focus: true });
    return;
  }
  if (error.code === "PHOTO_SURVEY_RESPONSE_INVALID" || error.code === "PHOTO_SURVEY_DRAW_REQUIRED") {
    // A resposta não bate com o sorteio guardado no servidor (o jogador ativo
    // da conta pode ter mudado): busca o sorteio de novo e recomeça com ele.
    uncertain = false;
    progress = null;
    forgetSaved();
    const visit = visits;
    start().then(() => {
      if (view !== "play" || visit !== visits) return;
      notice = "Não deu para registrar com as cartas que estavam na tela. Estas são as cartas da sua conta: escolha de novo.";
      renderPlay({ focus: true });
    });
    return;
  }
  notice = error.status === 429
    ? "Muitas tentativas agora. Espere um pouco e tente de novo."
    : "Não conseguimos registrar agora. Sua escolha continua aqui.";
  renderPlay({ focus: true });
}

function choose(cardId, button) {
  if (busy || uncertain || view !== "play" || button.disabled) return;
  if (isDuelProgress(progress)) {
    chooseDuel(cardId, button);
    return;
  }
  const current = progressView(progress);
  // Na final o toque registra a rodada (ICM 77, #356): a resposta vai na hora,
  // sem tela de confirmar. Depois de uma falha que não gravou, a final fica na
  // tela com a escolhida marcada, e o toque numa carta dela manda de novo.
  if (current.kind === "final" || current.kind === "confirm") {
    const chosen = current.kind === "final"
      ? chooseChampion(progress, cardId)
      : progress.picks.includes(cardId) ? { ...progress, championId: cardId } : progress;
    if (progressView(chosen).kind !== "confirm") return;
    progress = chosen;
    persist();
    submit();
    return;
  }
  const next = current.kind === "vote" ? pickCard(progress, cardId) : progress;
  if (next === progress) return;
  busy = true;
  notice = "";
  progress = next;
  persist();
  const grid = button.closest(".ps-grid");
  grid.classList.add("has-choice");
  for (const card of grid.querySelectorAll("button")) card.setAttribute("aria-pressed", String(card === button));
  const run = epoch;
  advanceTimer = window.setTimeout(() => {
    if (run !== epoch) return;
    busy = false;
    renderPlay({ focus: true });
  }, ADVANCE_MS);
}

function back() {
  if (busy || uncertain || view !== "play") return;
  notice = "";
  progress = goBack(progress);
  persist();
  renderPlay({ focus: true });
}

function init() {
  const target = routeFromSearch(window.location.search);
  currentRoute = target;
  if (target.kind === "view" || target.kind === "user") {
    atHome = false;
    useSurvey("");
    return openSocial(target);
  }
  if (target.kind === "created") {
    atHome = false;
    return openCreated(target.id, { answer: Boolean(target.answer) });
  }
  const requested = target.kind === "survey" ? target.id : "";
  atHome = !requested;
  if (!requested) return openHome();
  useSurvey(requested);
  resultFromFeed = false;
  // O cartão "Ver meu resultado" do feed: o resultado, só leitura, também
  // noutro aparelho. Sem conta Google, a página de sempre.
  if (resultRequested(window.location.search) && signedIn()) return openResultOnly();
  return openSurvey();
}

/**
 * O resultado pedido pelo feed (`ver=resultado`). Lê a pesquisa e o resultado
 * da pessoa (`GET …/result`); nada aqui sorteia nem grava. Lida a pesquisa, o
 * pedido sai do endereço: recarregar volta à página de sempre, e quem tocou
 * em "Continuar votando" não é levado de novo ao resultado.
 */
async function openResultOnly() {
  view = "loading";
  notice = "";
  progress = null;
  response = null;
  rounds = NO_ROUNDS;
  renderEntry({ pending: "Carregando…" });
  const run = ++epoch;
  const key = readStored(IDENTITY_KEY);
  try {
    survey = await loadPhotoSurvey(surveyId);
  } catch (error) {
    if (run !== epoch) return;
    if (error.status === 404) {
      renderStopped("unavailable");
      return;
    }
    view = "entry";
    notice = unreachableNotice(error);
    renderEntry({ action: "init", label: "Tentar de novo" });
    return;
  }
  if (run !== epoch) return;
  try {
    window.history.replaceState(window.history.state, "", surveyHref(surveyId));
  } catch {
    // Sem histórico, o pedido fica no endereço; o resultado abre igual.
  }
  identity = key;
  resultFromFeed = true;
  openResult();
}

const unreachableNotice = (error) => (error.status !== 0
  ? "O servidor não respondeu como esperado. Tente de novo em instantes."
  : navigator.onLine === false
    ? "Não conseguimos falar com o servidor. Confira a conexão."
    : "Não conseguimos falar com o servidor agora. Tente de novo em instantes.");

/**
 * A capa. Quem entrou com Google vê o feed (ICM 76, #354). Para quem não
 * entrou, a capa é a de sempre: lê a definição de cada pesquisa (uma leitura
 * por pesquisa, sem identidade), destaca a primeira aberta e lista as outras.
 * Nada aqui grava, e a capa nunca emite rodada.
 */
async function openHome() {
  view = "loading";
  notice = "";
  survey = null;
  identity = "";
  const key = readStored(IDENTITY_KEY);
  homeKey = key;
  homeMode = "";
  homeViews = [];
  // Só uma conta Google responde. O que este aparelho guardou de uma chave
  // sem conta não vale como "respondida" nem como "pela metade": a capa
  // convida a entrar, em vez de dizer que não há o que responder.
  if (accountKind(key) === "google") {
    openFeed(key);
    return;
  }
  useSurvey(PHOTO_SURVEYS[0].id);
  renderEntry({ pending: "Carregando…" });
  const run = ++epoch;
  const results = await Promise.all(PHOTO_SURVEYS.map((item) => loadPhotoSurvey(item.id).then((value) => ({ value }), (error) => ({ error }))));
  if (run !== epoch) return;
  // Uma pesquisa que o servidor não conhece (404) só some da lista. Qualquer
  // outra falha deixa a capa sem saber o que está aberto: em vez de mostrar
  // uma lista pela metade, ela pede para tentar de novo.
  const failure = results.find((result) => result.error && result.error.status !== 404)?.error;
  if (failure) {
    view = "entry";
    notice = unreachableNotice(failure);
    renderEntry({ action: "init", label: "Tentar de novo" });
    return;
  }
  homeViews = results.filter((result) => result.value && photoSurveyById(result.value.id)).map((result) => result.value);
  if (!homeViews.length) {
    useSurvey("");
    renderStopped("unavailable");
    return;
  }
  const choice = coverFeature(homeViews);
  homeMode = choice.mode;
  useSurvey(choice.id);
  survey = homeViews.find((item) => item.id === choice.id) || null;
  view = "entry";
  renderEntry();
}

// Feed (ICM 76, #354) --------------------------------------------------------

// O que o feed leu: o perfil da conta (para a primeira colocada de cada
// pesquisa) e o que este aparelho sabe de respondidas e de pela metade.
let feedProfile = null;
let feedAnswered = [];
let feedPending = [];
// Desde a ICM 77 (#356) o feed fica guardado nesta página enquanto a pessoa
// abre uma pesquisa: `feedKey` é a conta com que ele foi lido (vazio enquanto
// não leu), `feedScroll` é onde a pessoa estava, `feedStale` diz que uma
// rodada foi registrada desde a leitura (a primeira colocada pode ter mudado)
// e `feedFrom` é a pesquisa do cartão tocado, que recebe o foco na volta.
let feedKey = "";
let feedScroll = 0;
let feedStale = false;
let feedFrom = "";
// As cartas que ilustram o cartão de cada pesquisa: sorteadas uma vez por
// visita, da lista que pode ilustrar a entrada dela.
const feedFans = new Map();

/**
 * O leque do cartão: três cartas da lista da entrada. Com a primeira colocada
 * da pessoa, ela vai na frente, no meio do leque.
 */
function feedFan(entry) {
  if (!feedFans.has(entry.id)) feedFans.set(entry.id, sampleCards(entryCardIdsFor(photoSurveyById(entry.id)).filter((card) => artById.has(card)), 3));
  const sampled = feedFans.get(entry.id);
  if (!entry.firstCardId) return sampled;
  const others = sampled.filter((id) => id !== entry.firstCardId).slice(0, 2);
  return [...others, entry.firstCardId];
}

// O que vem do servidor (pergunta, assunto) entra sempre escapado.
function feedCard(entry) {
  const base = photoSurveyById(entry.id);
  const remote = homeViews.find((item) => item.id === entry.id) || {};
  const title = (typeof remote.question === "string" && remote.question) || base.question;
  const topic = (typeof remote.subject === "string" && remote.subject) || base.subject;
  const [tag, modifier] = Object.hasOwn(STATUS_TAG, entry.status) ? STATUS_TAG[entry.status] : STATUS_TAG.closed;
  const fan = feedFan(entry);
  // A carta da frente leva a classe `ps-feed-lead`: é a primeira colocada, quando há.
  const media = fan.map((id, index) => `<span class="ps-card${index === fan.length - 1 ? " ps-feed-lead" : ""}" aria-hidden="true">${cardImage(id, "112px")}</span>`).join("");
  return `<a class="ps-feed-card" href="${escapeText(feedHref(entry))}" data-survey="${escapeText(entry.id)}"><span class="ps-feed-media${entry.firstCardId ? " has-first" : ""}">${media}</span><span class="ps-feed-text"><small><span>${escapeText(topic)}</span><em class="pm-tag${modifier}">${tag}</em></small><b>${escapeText(title)}</b>${entry.firstCardId ? `<span class="ps-feed-first">Seu 1º lugar: <strong>${escapeText(cardName(entry.firstCardId))}</strong></span>` : ""}<span class="ps-feed-go">${escapeText(entry.label)} <i aria-hidden="true">›</i></span></span></a>`;
}

/**
 * A capa de quem entrou com Google: as pesquisas em cartões grandes, uma
 * embaixo da outra, com o estado e, nas respondidas, a primeira colocada da
 * pessoa na frente do leque.
 */
function renderFeed({ pending = false, retry = false, focus = false } = {}) {
  view = "entry";
  const entries = pending || retry ? [] : feedEntries(homeViews, {
    firstPlaces: feedProfile?.firstPlaces,
    answeredIds: feedAnswered,
    pendingIds: feedPending,
    doneIds: feedProfile?.done instanceof Set ? feedProfile.done : new Set(),
  });
  const hint = pending
    ? "Carregando…"
    : retry ? "Não deu para carregar as pesquisas." : entries.length ? "Vote nas abertas e veja a sua primeira colocada em cada uma." : "Nenhuma pesquisa aberta agora. Quando abrir outra, ela aparece aqui.";
  // O feed social (ICM 81, #360, decisão 0010, escolha 7): primeiro as
  // pesquisas novas de quem a pessoa segue, com indicações e patrocinados no
  // meio; "Você está em dia"; as pesquisas do PoliMatch; e, por fim, as
  // indicações que sobraram. Sem o feed social, só as pesquisas do PoliMatch.
  const parts = pending || retry ? { head: "", caughtUp: "", tail: "", hasPosts: false } : social.feedParts();
  const siteFeed = entries.length ? `<div class="ps-feed">${entries.map(feedCard).join("")}</div>` : "";
  // Com posts sociais no topo o feed começa neles, como no Instagram; o cabeçalho
  // "Suas pesquisas" vai para a seção das pesquisas do PoliMatch, para o post
  // de outra pessoa não parecer uma delas. O título da página fica para o
  // leitor de tela.
  const top = parts.head
    ? `<h1 class="sp-sr" id="ps-title" tabindex="-1" aria-describedby="ps-step">Início</h1>${noticeMarkup()}${offlineMarkup()}
      ${parts.head}${parts.caughtUp}
      <section class="sp-site-feed" aria-labelledby="sp-site-title"><p class="ps-kicker">Pesquisas do PoliMatch</p><h2 class="ps-title sp-site-title" id="sp-site-title">Suas pesquisas</h2><p class="ps-hint">${escapeText(hint)}</p>${siteFeed}</section>`
    : `${heading("Pesquisas", "Suas pesquisas", hint)}${siteFeed}`;
  shell({
    step: "Pesquisas",
    mainClass: "ps-main--entry ps-main--feed",
    focus,
    body: `${top}
      ${parts.tail}
      ${retry ? '<div class="ps-cta"><button class="ps-btn" id="ps-action" data-action="init" type="button">Tentar de novo</button></div>' : ""}
      <div class="ps-home">${upcomingSectionMarkup()}</div>`,
  });
  social.hydrate(root);
}

/** O que este aparelho sabe agora das pesquisas respondidas e pela metade. */
function readFeedDevice(key) {
  const tag = identityTag(key);
  const saved = readStored(PHOTO_SURVEY_STORAGE_KEY);
  feedAnswered = answeredSurveyIds(saved, tag);
  feedPending = inProgressSurveyIds(saved, tag);
}

/**
 * Lê as pesquisas (sem identidade) e o perfil da conta, que traz a primeira
 * colocada de cada pesquisa respondida: um pedido só, em vez de um por
 * pesquisa. Os dois só leem; a capa não grava nada e não emite rodada.
 */
async function openFeed(key) {
  readFeedDevice(key);
  feedProfile = null;
  feedKey = "";
  feedStale = false;
  useSurvey("");
  renderFeed({ pending: true });
  const run = ++epoch;
  const [results, profile] = await Promise.all([
    Promise.all(PHOTO_SURVEYS.map((item) => loadPhotoSurvey(item.id).then((value) => ({ value }), (error) => ({ error })))),
    // Sem o perfil o feed sai assim mesmo, sem a primeira colocada.
    loadMyProfile(key).catch(() => null),
    // Sem o feed social, também: ficam as pesquisas do site.
    social.loadHomeFeed(key),
  ]);
  if (run !== epoch) return;
  const failure = results.find((result) => result.error && result.error.status !== 404)?.error;
  if (failure) {
    notice = unreachableNotice(failure);
    renderFeed({ retry: true });
    return;
  }
  homeViews = results.filter((result) => result.value && photoSurveyById(result.value.id)).map((result) => result.value);
  feedProfile = profile ? profileState(profile, (id) => artById.has(id)) : null;
  feedKey = key;
  renderFeed();
}

/**
 * A volta ao feed sem recarregar (ICM 77, #356): o feed já lido aparece de
 * novo, no mesmo ponto da rolagem, sem pedido nenhum. Só o que este aparelho
 * guarda (respondidas e pela metade) é relido. Se uma rodada foi registrada
 * desde a leitura, o perfil da conta é lido de novo depois, sem tirar a
 * pessoa do lugar: a primeira colocada pode ter mudado.
 */
function showFeedAgain() {
  atHome = true;
  useSurvey("");
  readFeedDevice(feedKey);
  notice = "";
  renderFeed();
  window.scrollTo(0, feedScroll);
  const card = feedFrom ? root.querySelector(`.ps-feed-card[data-survey="${CSS.escape(feedFrom)}"], .sp-post[data-created="${CSS.escape(feedFrom)}"] .sp-post-go, .sp-post[data-survey="${CSS.escape(feedFrom)}"] .sp-post-go`) : null;
  (card || root.querySelector("#ps-title"))?.focus({ preventScroll: true });
  if (feedStale) refreshFeedProfile();
}

async function refreshFeedProfile() {
  const key = feedKey;
  const run = epoch;
  // O feed social também é relido: a pesquisa criada que a pessoa acabou de
  // responder sai dele (ICM 81, #360).
  const [profile] = await Promise.all([
    loadMyProfile(key).catch(() => null),
    social.loadHomeFeed(key),
  ]);
  if (run !== epoch || !atHome || view !== "entry" || feedKey !== key) return;
  // Sem a leitura nova do perfil, fica o que o feed já mostrava; a próxima volta tenta de novo.
  if (profile) {
    feedStale = false;
    feedProfile = profileState(profile, (id) => artById.has(id));
  }
  const top = window.scrollY;
  const focused = document.activeElement?.closest?.(".ps-feed-card")?.dataset.survey || "";
  renderFeed();
  window.scrollTo(0, top);
  if (focused) root.querySelector(`.ps-feed-card[data-survey="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

/** A capa foi montada para outra identidade: refaz, sem gravar nada. */
function refreshHome() {
  if (!atHome || busy || view !== "entry" || readStored(IDENTITY_KEY) === homeKey) return false;
  init();
  return true;
}

/**
 * A página de uma pesquisa. `resume: false` é para quem não pode retomar sem
 * toque (sem conta, ou com conta sem cadastro): só lê a pesquisa e mostra a
 * entrada, ou a tela de parada.
 */
async function openSurvey({ resume = true } = {}) {
  view = "loading";
  notice = "";
  const account = signedIn();
  // Quem já começou nesta conta vai direto ao sorteio, que também diz se a
  // pesquisa continua aberta.
  if (resume && account && resumable()) {
    start({ auto: true });
    return;
  }
  renderEntry({ pending: "Carregando…" });
  const run = ++epoch;
  try {
    survey = await surveyApi.load(surveyId);
  } catch (error) {
    if (run !== epoch) return;
    if (error.status === 404) {
      renderStopped("unavailable");
      return;
    }
    view = "entry";
    notice = unreachableNotice(error);
    renderEntry({ action: "init", label: "Tentar de novo" });
    return;
  }
  if (run !== epoch) return;
  if (survey?.status !== "open") {
    // Fechada: quem já respondeu com a conta deste aparelho ainda vê a
    // própria resposta. Com a pesquisa fechada o sorteio não grava nada.
    if (resume && account && survey?.status === "closed") {
      start({ auto: true });
      return;
    }
    renderClosed(survey?.status);
    return;
  }
  view = "entry";
  renderEntry();
}

// Telas sociais (ICM 81, #360, e ICM 79, #359) ------------------------------

// A rota do endereço atual: o rodapé acende o botão dela.
let currentRoute = { kind: "home" };

const social = createSocialPages({
  root,
  readKey: () => readStored(IDENTITY_KEY),
  renderShell({ step, body, mainClass = "", focus = false }) {
    view = "social";
    shell({ step, body, mainClass, focus });
  },
  art: (id) => artById.get(id) || null,
  fan: (id) => {
    const base = photoSurveyById(id);
    if (!base) return "";
    if (!feedFans.has(id)) feedFans.set(id, sampleCards(entryCardIdsFor(base).filter((card) => artById.has(card)), 3));
    return feedFans.get(id).map((card) => `<span class="ps-card" aria-hidden="true">${cardImage(card, "112px")}</span>`).join("");
  },
  navigate: (search) => goTo(search),
  rerenderFeed: () => {
    if (!atHome || view !== "entry" || !feedKey) return;
    const top = window.scrollY;
    renderFeed();
    window.scrollTo(0, top);
  },
});

/** Sem conta Google, as telas sociais pedem a entrada pelo menu. */
function renderSignedOutSocial() {
  view = "social";
  shell({
    step: "Entrar",
    mainClass: "ps-main--entry",
    focus: true,
    body: `${heading("PoliMatch", "Entre para continuar", "Perfis, seguir, criar pesquisas e a atividade são para quem entrou com Google e fez o cadastro.")}<div class="ps-stack"><button class="ps-btn" type="button" data-action="menu">Entrar pelo menu</button><a class="ps-btn ps-btn--ghost" href="./">Ver as pesquisas</a></div>`,
  });
}

function openSocial(target) {
  notice = "";
  if (!signedIn()) {
    renderSignedOutSocial();
    return;
  }
  view = "social";
  social.open(target);
}

/**
 * Uma pesquisa criada (`?c=`). Quem criou vê os insights (social-page.js).
 * Os outros jogam com o fluxo de sempre: as fotos são buscadas com a sessão e
 * viram as cartas da pesquisa, pelo endereço do Blob. Com `answer`
 * (`&ver=responder`, ICM 84, #369), quem criou joga do mesmo jeito.
 */
async function openCreated(id, { answer = false } = {}) {
  notice = "";
  view = "loading";
  if (!signedIn()) {
    social.leave();
    dropCreatedArt();
    created = null;
    useSurvey("");
    renderSignedOutSocial();
    return;
  }
  useSurvey("");
  shell({ step: "Pesquisa", mainClass: "ps-main--entry", body: heading("Pesquisa", "Carregando…", "") });
  const run = ++epoch;
  let opened;
  try {
    opened = await social.openCreated(id, { answer });
  } catch (error) {
    if (run !== epoch) return;
    if (error.status === 403 && error.code === "SOCIAL_PROFILE_PRIVATE") {
      view = "unavailable";
      shell({ step: "Pesquisa", mainClass: "ps-main--entry", focus: true, body: `${heading("Pesquisa", "Esta conta é privada.", "Siga a pessoa para ver e responder as pesquisas dela.")}<div class="ps-stack"><a class="ps-btn ps-btn--ghost" href="./">Voltar ao início</a></div>` });
      return;
    }
    if (error.status === 404) {
      renderStopped("unavailable", { focus: true });
      return;
    }
    view = "unavailable";
    notice = `${unreachableNotice(error)} ${retryButton("init")}`;
    shell({ step: "Pesquisa", mainClass: "ps-main--entry", focus: true, body: heading("Pesquisa", "Não deu para abrir esta pesquisa.", "") });
    return;
  }
  if (run !== epoch || opened.stale || opened.handled) return;
  const createdView = opened.view;
  if (!Array.isArray(createdView?.photoIds) || createdView.photoIds.length < 4) {
    renderStopped("unavailable", { focus: true });
    return;
  }
  shell({ step: "Pesquisa", mainClass: "ps-main--entry", body: heading(createdByline(createdView), createdView.title, "Carregando as fotos…") });
  let urls;
  try {
    urls = await Promise.all(createdView.photoIds.map((photoId) => social.photoUrl(photoId)));
  } catch (error) {
    if (run !== epoch) return;
    view = "unavailable";
    notice = `${unreachableNotice(error)} ${retryButton("init")}`;
    shell({ step: "Pesquisa", mainClass: "ps-main--entry", focus: true, body: heading("Pesquisa", "Não deu para carregar as fotos.", "") });
    return;
  }
  if (run !== epoch) return;
  dropCreatedArt();
  createdView.photoIds.forEach((photoId, index) => {
    artById.set(photoId, { id: photoId, name: `Foto ${index + 1}`, src: urls[index], srcset: "", width: 530, height: 742, blob: true });
    createdArtIds.push(photoId);
  });
  useSurvey(id, createdView);
  survey = createdPublic(createdView);
  openSurvey();
}

// Cadastro ------------------------------------------------------------------

// A entrada com Google e o formulário de cadastro (ICM 71, #336) ficam entre
// o toque em "Começar" e o sorteio. `gateStep` diz qual das duas telas vale.
// O que a pessoa preenche fica só na memória desta página.
let gateStep = "signin";
let form = { ...EMPTY_REGISTRATION_FORM };
// A sessão para a qual o formulário foi aberto. Quando a conta do aparelho
// deixa de ser essa, o que estava preenchido é apagado: o CPF de uma pessoa
// não aparece para a próxima conta que entra nesta aba.
let formOwner = "";
// O campo da última recusa: fica marcado e recebe o foco.
let invalidField = "";

// Atualização do cadastro (ICM 88, #377). Quem se cadastrou antes da cidade e
// do texto novo do aceite vê, no lugar do duelo, a tela curta de atualização:
// é o terceiro passo de `gateStep`, `update`, e usa o mesmo `form` (só o
// estado, a cidade e o aceite). `pendingLot` é o lote que o sorteio trouxe e
// que abre depois de a atualização ser gravada: `{ result, options, key }`,
// com a sessão para a qual ele foi sorteado.
let pendingLot = null;
// As sessões que já passaram pela atualização nesta página: a tela aparece
// uma vez só, mesmo que um sorteio seguinte ainda diga que falta atualizar.
const updatedKeys = new Set();

/** O sorteio diz que o cadastro não está em dia, e esta sessão ainda não passou pela atualização. */
const registrationOutdated = (result) => result?.registration?.current === false && !updatedKeys.has(identity);

const FIELD_TARGETS = Object.freeze({
  cpf: "#ps-cpf",
  ageRange: 'button[data-field="ageRange"]',
  gender: 'button[data-field="gender"]',
  state: "#ps-state",
  city: "#ps-city",
  consent: "#ps-consent",
});

const fillingGate = () => gateStep === "form" || gateStep === "update";

// O campo da cidade, do cadastro e da atualização. A lista de municípios fica
// fora do pacote principal: o arquivo só é baixado quando um formulário com
// estado escolhido aparece.
const cityField = mountCityField({
  root,
  enabled: () => view === "gate" && fillingGate(),
  read: () => form,
  write: (patch) => {
    form = { ...form, ...patch };
    clearFormNotice();
  },
  load: () => loadCityLists(municipiosUrl),
});

function renderGate({ focus = false, mount = true, again = false } = {}) {
  view = "gate";
  if (fillingGate()) {
    const updating = gateStep === "update";
    const target = focus && Object.hasOwn(FIELD_TARGETS, invalidField) ? FIELD_TARGETS[invalidField] : "";
    const fields = { form, busy, invalid: invalidField, cityStatus: cityField.status(form.state) };
    shell({
      step: updating ? "Atualização do cadastro" : "Cadastro",
      mainClass: "ps-main--entry",
      focus: focus && !target,
      body: updating
        ? `${heading("Cadastro", "Atualize seu cadastro", "O PoliMatch passou a pedir a cidade e atualizou o texto de autorização.")}${registrationUpdateMarkup(fields)}`
        : `${heading("Cadastro", "Faça seu voto contar", "Um CPF, uma pessoa. A sua escolha só aparece no perfil que você ligar.")}${registrationFormMarkup(fields)}`,
    });
    // Com estado escolhido, a lista de cidades começa a chegar. Se ela já
    // falhou, só a tela aberta de novo (`again`) pede outra vez: um aviso
    // redesenhado não refaz o pedido.
    cityField.ensure({ again });
    if (target) {
      // O aviso fica no topo, à vista; o foco vai para o campo que ele cita.
      // O campo da cidade parado (lista por chegar, ou que não chegou) não
      // recebe foco: vai para "Tentar de novo", se houver, ou para o título.
      window.scrollTo(0, 0);
      const field = root.querySelector(target);
      const reachable = field && !field.disabled ? field : root.querySelector('[data-action="city-retry"]') || root.querySelector("#ps-title");
      reachable?.focus({ preventScroll: true });
    }
    return;
  }
  const googleReady = googleLoginReady();
  shell({
    step: "Entrar",
    mainClass: "ps-main--entry",
    focus,
    body: `${heading("Para responder", "Entre para responder", "Um CPF, uma pessoa. Entre com Google e faça o seu cadastro.")}${signInMarkup({ googleReady, busy })}`,
  });
  if (mount && googleReady && !busy) mountGateGoogle();
}

/**
 * Abre a entrada, o formulário ou a atualização. Nada aqui fala com o
 * servidor. `lot` só vem com a atualização: o lote que abre depois dela e o
 * estado que a pessoa informou no cadastro.
 */
function openGate(step, text = "", lot = null) {
  epoch += 1;
  busy = false;
  uncertain = false;
  window.clearTimeout(advanceTimer);
  identity = "";
  // O formulário é de uma sessão. Voltar para a entrada, ou abrir o
  // formulário para outra sessão, apaga o que estava preenchido. A
  // atualização abre sempre limpa, só com o estado do cadastro.
  const key = step === "update" ? lot.key : readStored(IDENTITY_KEY);
  if (step === "update") form = { ...EMPTY_REGISTRATION_FORM, state: lot.state };
  else if (step !== "form" || formOwner !== key) form = { ...EMPTY_REGISTRATION_FORM };
  pendingLot = step === "update" ? { result: lot.result, options: lot.options, key } : null;
  formOwner = step === "signin" ? "" : key;
  invalidField = "";
  gateStep = step;
  notice = text;
  renderGate({ focus: true, again: true });
}

/** No lugar do duelo, a atualização do cadastro; o lote sorteado fica para depois dela. */
function openUpdate(result, options) {
  const state = STATES.includes(result.registration.state) ? result.registration.state : "";
  openGate("update", "", { result, options, key: identity, state });
}

async function mountGateGoogle() {
  const slot = root.querySelector("#ps-google");
  if (!slot) return;
  try {
    await mountGoogleButton(slot, { callback: gateSignIn });
  } catch (error) {
    if (view !== "gate" || gateStep !== "signin" || !slot.isConnected) return;
    notice = `${escapeText(error.message || "Não foi possível abrir o Google agora.")} ${retryButton("gate-retry", "Tentar carregar o Google de novo")}`;
    renderGate({ mount: false });
    root.querySelector("#ps-google")?.replaceChildren();
  }
}

/** O botão do Google devolveu a credencial: troca pela sessão e segue para o sorteio. */
async function gateSignIn(response) {
  if (!response?.credential || busy || view !== "gate") return;
  busy = true;
  notice = "";
  const run = ++epoch;
  renderGate();
  try {
    await signInWithGoogleCredential(response.credential);
  } catch (error) {
    if (run !== epoch) return;
    busy = false;
    notice = error.status === 0 ? "Não conseguimos falar com o servidor. Tente de novo." : "Não foi possível entrar agora. Tente de novo.";
    renderGate({ focus: true });
    return;
  }
  if (run !== epoch) return;
  busy = false;
  // O Google só guarda um destino para a credencial por página. Se o botão
  // tocado foi o do menu, ele ficaria aberto e desatualizado por cima da tela.
  siteMenu.close();
  // Com a conta no aparelho, o pedido de sorteio diz se falta o cadastro.
  start({ fromGate: true });
}

/** A pessoa voltou a mexer no formulário: o aviso da tentativa anterior sai da tela. */
function clearFormNotice() {
  if (view !== "gate" || (!notice && !invalidField)) return;
  notice = "";
  invalidField = "";
  const target = root.querySelector("#ps-notice");
  if (target) target.hidden = true;
  for (const marked of root.querySelectorAll(':is(#ps-register, #ps-update) [aria-describedby="ps-notice"]')) {
    marked.removeAttribute("aria-invalid");
    marked.removeAttribute("aria-describedby");
  }
}

function chooseOption(chip) {
  const { field, value } = chip.dataset;
  if (busy || view !== "gate" || !["ageRange", "gender"].includes(field)) return;
  clearFormNotice();
  form = { ...form, [field]: value };
  for (const other of chip.parentElement.querySelectorAll("button[data-field]")) other.setAttribute("aria-pressed", String(other === chip));
}

async function submitRegistration() {
  if (busy || view !== "gate" || gateStep !== "form") return;
  // A conta do aparelho pode ter mudado sem aviso (outra aba, antes de o
  // evento chegar). O que está preenchido é de quem abriu o formulário: nada
  // é enviado na sessão de outra conta, e a tela se acerta com a conta atual.
  if (readStored(IDENTITY_KEY) !== formOwner) {
    gateIdentityMoved();
    return;
  }
  // O nome da cidade escrito por inteiro, sem toque na lista, vale como escolha.
  cityField.settle();
  const problem = registrationProblem(form, { isCityOfState: cityField.isCityOfState });
  if (problem) {
    notice = problem.text;
    invalidField = problem.field;
    renderGate({ focus: true });
    return;
  }
  const key = readStored(IDENTITY_KEY);
  busy = true;
  notice = "";
  invalidField = "";
  const run = ++epoch;
  renderGate();
  try {
    await registerCpf(key, registrationBody(form));
  } catch (error) {
    if (run !== epoch) return;
    busy = false;
    const refusal = registrationRefusal(error);
    if (refusal.next === "signin") {
      // Uma sessão que o servidor não reconhece mais sai do aparelho: senão,
      // qualquer volta a esta aba tentaria seguir com ela. A entrada abre com
      // o formulário vazio, porque a próxima conta pode ser de outra pessoa.
      if (error.status === 401) forgetDeadSession(key);
      openGate("signin", refusal.text);
      return;
    }
    if (refusal.next === "form") {
      notice = refusal.text;
      invalidField = refusal.field;
      renderGate({ focus: true });
      return;
    }
  }
  if (run !== epoch) return;
  busy = false;
  // Enviado, o CPF sai da memória da página.
  form = { ...EMPTY_REGISTRATION_FORM };
  start({ fromGate: true });
}

/**
 * "Continuar" na tela de atualização (ICM 88, #377): grava o estado, a cidade
 * e o aceite do texto novo. Gravado, a pessoa segue para o duelo do lote que
 * já tinha sido sorteado, sem novo sorteio.
 */
async function submitUpdate() {
  if (busy || view !== "gate" || gateStep !== "update" || !pendingLot) return;
  // Como no cadastro: nada é enviado na sessão de outra conta.
  if (readStored(IDENTITY_KEY) !== formOwner) {
    gateIdentityMoved();
    return;
  }
  cityField.settle();
  const problem = registrationUpdateProblem(form, { isCityOfState: cityField.isCityOfState });
  if (problem) {
    notice = problem.text;
    invalidField = problem.field;
    renderGate({ focus: true });
    return;
  }
  const key = formOwner;
  busy = true;
  notice = "";
  invalidField = "";
  const run = ++epoch;
  renderGate();
  try {
    await updateRegistration(key, registrationUpdateBody(form));
  } catch (error) {
    if (run !== epoch) return;
    busy = false;
    const refusal = registrationUpdateRefusal(error);
    if (refusal.next === "signin") {
      // A sessão que o servidor não reconhece mais sai do aparelho, como no cadastro.
      forgetDeadSession(key);
      openGate("signin", refusal.text);
      return;
    }
    if (refusal.next === "register") {
      // A conta não tem cadastro: o formulário abre vazio, com o motivo.
      formOwner = "";
      openGate("form", refusal.text);
      return;
    }
    if (refusal.next === "update") {
      notice = refusal.text;
      invalidField = refusal.field;
      renderGate({ focus: true });
      return;
    }
    // `continue`: o servidor não tem a rota de atualização. A pessoa segue
    // para o duelo, como com um servidor de antes.
  }
  if (run !== epoch) return;
  busy = false;
  const lot = pendingLot;
  updatedKeys.add(key);
  pendingLot = null;
  form = { ...EMPTY_REGISTRATION_FORM };
  formOwner = "";
  invalidField = "";
  gateStep = "signin";
  notice = "";
  // A conta do aparelho mudou enquanto o pedido ia: o lote era da conta de
  // antes, e a de agora pede o próprio sorteio.
  if (readStored(IDENTITY_KEY) !== key) {
    start({ fromGate: true });
    return;
  }
  identity = key;
  applyDraw(lot.result, lot.options);
}

/**
 * A conta do aparelho mudou com a entrada ou o formulário na tela (pelo menu,
 * ou em outra aba). Entrou: o sorteio diz se falta o cadastro. Saiu: volta
 * para a entrada.
 */
function gateIdentityMoved() {
  if (busy) return;
  const key = readStored(IDENTITY_KEY);
  if (accountKind(key) !== "google") {
    if (gateStep === "form") openGate("signin", "Você saiu da conta neste aparelho. Entre de novo para fazer o cadastro.");
    else if (gateStep === "update") openGate("signin", "Você saiu da conta neste aparelho. Entre de novo para continuar.");
    return;
  }
  if (fillingGate() && key === formOwner) return;
  // Na pesquisa criada, a conta nova pode ser a de quem criou (ou não ver a
  // pesquisa): a página reabre com ela, como em `identityChanged`.
  if (created) {
    resetSurveyState();
    init();
    return;
  }
  // Entrou uma conta (ou outra conta, com o formulário na tela): o que estava
  // preenchido não é dela, e o sorteio diz se ela já tem cadastro. O lote
  // guardado pela atualização era da conta de antes: sai junto.
  form = { ...EMPTY_REGISTRATION_FORM };
  formOwner = "";
  invalidField = "";
  pendingLot = null;
  gateStep = "signin";
  start({ fromGate: true });
}

root.addEventListener("input", (event) => {
  const input = event.target;
  if (input.id !== "ps-cpf") return;
  const end = typeof input.selectionStart === "number" ? input.selectionStart : input.value.length;
  const digitsBefore = input.value.slice(0, end).replace(/\D/g, "").length;
  const masked = formatCpf(input.value);
  if (input.value !== masked) {
    input.value = masked;
    // Reescrever o campo levaria o cursor para o fim: ele volta para depois
    // dos mesmos dígitos, para dar para corrigir um número no meio.
    const caret = caretAfterDigits(masked, digitsBefore);
    try {
      input.setSelectionRange(caret, caret);
    } catch {
      // Sem controle do cursor, ele fica onde o navegador puser.
    }
  }
  form = { ...form, cpf: masked };
  clearFormNotice();
});

root.addEventListener("change", (event) => {
  if (event.target.id === "ps-state") {
    // Mudar o estado limpa a cidade: ela era do estado de antes. A lista de
    // cidades começa a chegar (ou é pedida de novo, se não tinha chegado), e
    // o campo é redesenhado no lugar, já dizendo em que pé está.
    form = { ...form, state: event.target.value, city: null, cityText: "" };
    cityField.ensure({ again: true });
    cityField.refresh();
  } else if (event.target.id === "ps-consent") form = { ...form, consent: event.target.checked };
  else return;
  clearFormNotice();
});

root.addEventListener("submit", (event) => {
  if (event.target.id === "ps-register") {
    event.preventDefault();
    submitRegistration();
  } else if (event.target.id === "ps-update") {
    event.preventDefault();
    submitUpdate();
  }
});

// As abas do resultado final andam com as setas, como uma lista de abas.
root.addEventListener("keydown", (event) => {
  const tab = event.target.closest?.(".ps-tab");
  if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const order = ["geral", "voce"];
  const index = order.indexOf(tab.dataset.tab);
  const next = event.key === "Home" ? 0 : event.key === "End" ? order.length - 1 : (index + (event.key === "ArrowRight" ? 1 : order.length - 1)) % order.length;
  chooseFinalTab(order[next]);
});

root.addEventListener("click", (event) => {
  if (social.handleClick(event)) return;
  // O toque numa sugestão da faixa "A seguir": o link segue o caminho dele.
  const next = event.target.closest("a[data-next]");
  if (next) {
    tapNext(next, event);
    return;
  }
  const card = event.target.closest("button[data-card]");
  if (card) {
    choose(card.dataset.card, card);
    return;
  }
  const chip = event.target.closest("button[data-field]");
  if (chip) {
    chooseOption(chip);
    return;
  }
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "start") start();
  else if (action === "result") showResult();
  else if (action === "final") showFinal();
  else if (action === "final-tab") chooseFinalTab(event.target.closest("[data-action]").dataset.tab);
  else if (action === "continue") continueVoting();
  else if (action === "gate-retry" && view === "gate" && !busy) {
    notice = "";
    renderGate();
  }
  else if (action === "init") init();
  else if (action === "back") back();
  else if (action === "duel-undo") undoDuel();
  else if (action === "duel-skip") skipDuel();
  else if (action === "duel-super") toggleSuper(event.target.closest("[data-action]"));
  else if (action === "switch") openSwitch();
  else if (action === "confirm") submit();
  else if (action === "share") share();
  else if (action === "menu") siteMenu.open(event.target.closest("[data-action]"));
  else if (action === "reload-cards" && view === "play" && !busy) {
    notice = "";
    imageRetry += 1;
    renderPlay({ focus: true });
  }
});

/**
 * Acerta a tela de voto com o que outra aba desta identidade deixou guardado.
 * Lê o armazenamento como está agora, não o valor de um evento que pode ter
 * chegado atrasado.
 */
function followOtherTab() {
  if (view !== "play" || !progress) return;
  const saved = savedRecord();
  if (!saved || saved.identity !== identityTag(identity)) return;
  // Outra aba confirmou a resposta: esta busca a resposta no servidor em vez
  // de seguir com a tela de voto. Numa rodada nova o registro já diz que a
  // pessoa respondeu antes: o sinal é ele não guardar mais escolha pela
  // metade, ou já guardar as escolhas de uma rodada mais nova que a desta aba.
  if (answeredElsewhere(saved, rounds.round)) {
    epoch += 1;
    busy = false;
    uncertain = false;
    window.clearTimeout(advanceTimer);
    progress = null;
    start({ auto: true });
    return;
  }
  // Outra aba avançou ou trocou uma escolha no mesmo sorteio: esta acompanha,
  // em vez de ficar numa tela antiga. Um aviso que esteja na tela continua.
  if (busy || uncertain || !progress || !saved.progress || !sameGroups(saved.progress.groups, progress.groups)) return;
  const next = restoreProgress(saved.progress, progress.groups, undefined, rounds.round);
  if (JSON.stringify(next) === JSON.stringify(progress)) return;
  // Só o tempo mudou (a outra aba guardou o que contou ao sair da frente): as
  // escolhas e a tela são as mesmas. O relógio segue do que ela guardou, sem
  // redesenhar nada.
  if (JSON.stringify(withDuelTimes(next, null)) === JSON.stringify(withDuelTimes(progress, null))) {
    progress = next;
    lotClock.adopt(duelTimes(progress));
    return;
  }
  progress = next;
  // O tempo de cada duelo passa a ser o que a outra aba guardou.
  lotClock.load(duelTimes(progress));
  renderPlay({ focus: true });
}

window.addEventListener("storage", (event) => {
  if (event.key === IDENTITY_KEY || event.key === null) {
    if (view === "gate") gateIdentityMoved();
    else if (identity && readStored(IDENTITY_KEY) !== identity && view !== "unavailable") identityChanged();
    else if (!refreshHome() && (view === "social" || created) && readStored(IDENTITY_KEY) !== social.ownerKey()) {
      resetSurveyState();
      init();
    }
    return;
  }
  if (event.key === PHOTO_SURVEY_STORAGE_KEY) followOtherTab();
});

/**
 * A pessoa entrou ou saiu da conta pelo menu, nesta aba. Com uma identidade
 * em uso, vale o mesmo caminho da troca feita em outra aba. Sem identidade em
 * uso (a entrada, antes do primeiro toque), a página reabre: o aviso de cota
 * sai e o próximo toque já vale para a conta.
 */
function identityUpdated() {
  if (view === "gate") {
    gateIdentityMoved();
    return;
  }
  if (identity && view !== "unavailable" && readStored(IDENTITY_KEY) !== identity) {
    identityChanged();
    return;
  }
  if (!identity && !busy && ["entry", "done", "result", "closed", "scheduled", "social", "unavailable"].includes(view)) {
    resetSurveyState();
    init();
  }
}

// O rodapé acende o botão da tela: Início, Buscar, Criar, Atividade ou Perfil.
const siteMenu = mountSiteMenu({ current: () => (atHome ? "home" : tabForRoute(currentRoute) || surveyId), onIdentityChange: identityUpdated });

// A troca feita nesta mesma aba por outro caminho (voltar pelo histórico com a
// conta já trocada) não gera evento de armazenamento: confere ao voltar a aparecer.
// Uma aba congelada também não recebe o que a outra guardou: confere junto.
function recheckIdentity() {
  if (view === "gate") {
    gateIdentityMoved();
    return;
  }
  if (identity && view !== "unavailable" && readStored(IDENTITY_KEY) !== identity) {
    identityChanged();
    return;
  }
  if (refreshHome()) return;
  if ((view === "social" || created) && readStored(IDENTITY_KEY) !== social.ownerKey()) {
    resetSurveyState();
    init();
    return;
  }
  followOtherTab();
}
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  // A capa que volta do histórico pode estar velha: a pessoa respondeu uma
  // pesquisa e tocou em voltar. Refaz, sem gravar nada.
  if (atHome && !busy && view === "entry") init();
  else recheckIdentity();
});
document.addEventListener("visibilitychange", () => {
  // O tempo de decisão só conta com a página visível (ICM 86, #373).
  const visible = document.visibilityState === "visible";
  lotClock.setVisible(visible);
  // Escondida, a página pode ser descartada sem aviso: o que o relógio já
  // contou do duelo na tela fica guardado com as escolhas.
  if (visible) recheckIdentity();
  else keepDuelTimes();
});
// Recarregar ou sair da página: o mesmo, antes de ela ir embora.
window.addEventListener("pagehide", keepDuelTimes);

for (const name of ["online", "offline"]) {
  window.addEventListener(name, () => {
    const target = root.querySelector("#ps-offline");
    if (target) target.hidden = navigator.onLine !== false;
    fitNextStrip();
  });
}
// A janela mudou de tamanho: a faixa "A seguir" confere de novo se cabe.
window.addEventListener("resize", fitNextStrip);

// Navegação sem recarregar (ICM 77, #356, decisão 0009) ---------------------

// Para quem entrou com Google, ir do feed a uma pesquisa e voltar é troca de
// visão nesta mesma página: o endereço muda (`history.pushState`, `?p=<id>`),
// o voltar do navegador e do celular funcionam (`popstate`), e o feed volta
// onde estava, sem nova leitura se nada mudou. Quem não entrou navega como
// antes, com recarga. Trocar de visão não grava nada: abrir uma pesquisa
// segue as regras de sempre (só o toque emite rodada).

// Cresce a cada troca de visão: o que chega de uma visão anterior é ignorado.
let visits = 0;

/** Volta a página ao estado de quem ainda não abriu nenhuma pesquisa. */
function resetSurveyState() {
  window.clearTimeout(advanceTimer);
  // As telas sociais e a pesquisa criada saem junto: as fotos são revogadas.
  social.leave();
  dropCreatedArt();
  created = null;
  epoch += 1;
  visits += 1;
  busy = false;
  uncertain = false;
  switched = false;
  superArmed = false;
  lotClock.load(null);
  clockDuel = -1;
  duelWhy = [];
  dropNextStrip();
  identity = "";
  survey = null;
  progress = null;
  response = null;
  rounds = NO_ROUNDS;
  resultData = null;
  resultFailed = false;
  finalTab = "";
  resultFromFeed = false;
  notice = "";
  // O formulário do cadastro é desta visão: o CPF não fica para depois. O
  // lote guardado pela atualização do cadastro também.
  form = { ...EMPTY_REGISTRATION_FORM };
  formOwner = "";
  invalidField = "";
  pendingLot = null;
  gateStep = "signin";
}

/**
 * A resposta chegou depois de a pessoa sair da pesquisa (voltou ao feed com
 * ela no caminho). O aparelho guarda que a conta respondeu aquela pesquisa, e
 * o feed relê a primeira colocada.
 */
function answeredAfterLeaving(id, key, result) {
  if (!result?.response || readStored(IDENTITY_KEY) !== key) return;
  safeStorage.set(PHOTO_SURVEY_STORAGE_KEY, savedProgressText(readStored(PHOTO_SURVEY_STORAGE_KEY), id, {
    identity: identityTag(key),
    progress: null,
    answered: true,
  }));
  feedStale = true;
  if (atHome && view === "entry" && feedKey === key) {
    readFeedDevice(key);
    refreshFeedProfile();
  }
}

/** Mostra a visão do endereço atual: o feed guardado, ou a página de sempre. */
function route() {
  // A pessoa vai a outra visão sem recarregar: o tempo do duelo que estava na
  // tela fica guardado com as escolhas, para a volta a ele.
  keepDuelTimes();
  resetSurveyState();
  currentRoute = routeFromSearch(window.location.search);
  const key = readStored(IDENTITY_KEY);
  if (routeFromSearch(window.location.search).kind === "home" && feedKey && feedKey === key && accountKind(key) === "google") {
    showFeedAgain();
    return;
  }
  window.scrollTo(0, 0);
  init();
}

/** Vai a outra visão desta página, com uma entrada nova no histórico. */
function goTo(search) {
  const fromFeed = atHome && view === "entry" && Boolean(feedKey);
  if (search === window.location.search) {
    // O mesmo endereço: na capa, "Início" sobe para o topo; numa pesquisa, nada muda.
    if (atHome) window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (fromFeed) {
    feedScroll = window.scrollY;
    const next = routeFromSearch(search);
    feedFrom = next.kind === "survey" || next.kind === "created" ? next.id : "";
  }
  // De volta à capa, com o feed logo atrás no histórico: o voltar do
  // navegador faz o mesmo caminho, e o histórico não cresce à toa.
  if (!search && window.history.state?.pmFromFeed) {
    window.history.back();
    return;
  }
  try {
    window.history.pushState({ pmFromFeed: fromFeed }, "", search ? `./${search}` : "./");
  } catch {
    window.location.assign(search ? `./${search}` : "./");
    return;
  }
  route();
}

document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = event.target.closest?.("a[href]");
  if (!anchor || anchor.target || anchor.hasAttribute("download") || !signedIn()) return;
  const search = pageSearch(anchor.getAttribute("href"), window.location.href);
  if (search === null) return;
  event.preventDefault();
  goTo(search);
});

window.addEventListener("popstate", () => {
  if (atHome && view === "entry" && feedKey) feedScroll = window.scrollY;
  route();
});

if ("scrollRestoration" in window.history) {
  try {
    window.history.scrollRestoration = "manual";
  } catch {
    // Sem o controle, o navegador põe a rolagem onde quiser; a página repõe a do feed.
  }
}

// O sw.js não intercepta nada: só limpa caches de versões antigas.
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));

// No app do iPhone, o símbolo da abertura sai quando a capa desenhar (ICM 97).
announceFirstPaint(root);
init();
siteMenu.refresh();

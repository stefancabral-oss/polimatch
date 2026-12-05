import "./install-error-reporter.js";
import "./photo-survey.css";
import "./site-menu.css";
import "./panel.css";
import CELEBRITIES from "./celebrity-cards.json" with { type: "json" };
import CLOTHES from "./clothes-cards.json" with { type: "json" };
import ARTS from "./political-chromas.json" with { type: "json" };
import { IDENTITY_KEY, readIdentityKey } from "./account-session.js";
import { loadPanel } from "./api.js";
import { hasPanelMark } from "./panel-signal.js";
import {
  PANEL_CUTS,
  PANEL_TABS,
  cardLabeler,
  backMarkup,
  crossingMarkup,
  expiredMarkup,
  failureMarkup,
  failureText,
  groupsMarkup,
  openableSurveys,
  overviewMarkup,
  panelIsMissing,
  peopleMarkup,
  personMarkup,
  surveyMarkup,
  surveyPickerMarkup,
  tabsMarkup,
  waitMarkup,
} from "./panel-view.js";
import { accountKind, mountSiteMenu } from "./site-menu.js";

// Painel interno dos dados (ICM 89, #381, decisão 0018): `painel.html`. Só
// leitura, só para a sessão que o servidor marcou na entrada com Google.
//
// Quem decide é o servidor. A página pede o resumo; se a resposta é a de uma
// rota que não existe (sessão sem permissão, permissão vencida, servidor de
// antes) ou se não há conta Google no aparelho, ela mostra o aviso de página
// que não existe, com o link para o início, e nada do painel.
//
// Nada do que o painel mostra é guardado no aparelho: as respostas ficam na
// memória desta página e somem ao sair dela. O endereço não muda com a aba, a
// pesquisa ou a pessoa aberta.

const main = document.querySelector("#pn-main");
const cardNames = new Map([...ARTS, ...CELEBRITIES, ...CLOTHES].map((art) => [art.id, art.name]));
const nameOf = (id) => cardNames.get(id) || "";
const labelerOf = (survey) => cardLabeler(survey, nameOf);

const SURVEY_GONE = "Esta pesquisa não está mais na lista.";

const fresh = () => ({
  // "loading", "missing", "expired", "failed" ou "ready".
  phase: "loading",
  failure: "",
  tab: "resumo",
  overview: null,
  // O registro de acesso: `null` até ser pedido.
  access: null,
  // A pesquisa escolhida nas abas Pesquisas e Grupos.
  surveyId: "",
  dimension: "state",
  allRows: false,
  // pesquisa -> { loading, error, data }
  readings: new Map(),
  groups: new Map(),
  crossing: { a: "", b: "", loading: false, error: "", data: null },
  people: { q: "", rows: [], total: null, nextCursor: null, loading: false, error: "", loaded: false },
  // A pessoa aberta: { id, from, loading, error, data }.
  person: null,
});

let state = fresh();
// A sessão com que esta página lê, e a vez dela: a resposta de uma leitura
// pedida por outra sessão (a pessoa saiu ou entrou no meio) é descartada.
let session = "";
let turn = 0;
// Onde a lista estava quando a pessoa foi aberta.
let listScroll = 0;
let skipPop = false;

const read = (path) => loadPanel(path, session);

// A sessão não abre o painel: o servidor respondeu como a uma rota que não
// existe. Sem a marca no aparelho, a página mostra o aviso de página que não
// existe, igual ao de um endereço errado. Com a marca (esta conta já abriu o
// painel neste aparelho), a permissão venceu: a página diz como voltar. A
// marca fica como está: quem grava e apaga é a entrada e a saída da conta.
const closedPhase = () => (accountKind(session) === "google" && hasPanelMark() ? "expired" : "missing");

function missing() {
  state = fresh();
  state.phase = closedPhase();
  render();
}

// --- Tela ---

const body = () => main.querySelector("#pn-body");

function focusSelector(element) {
  const host = body();
  if (!element || !host || !host.contains(element)) return "";
  if (element.id) return `#${CSS.escape(element.id)}`;
  const { panel, id, cut } = element.dataset;
  if (!panel) return "";
  return `[data-panel="${panel}"]${id ? `[data-id="${CSS.escape(id)}"]` : ""}${cut ? `[data-cut="${CSS.escape(cut)}"]` : ""}`;
}

const sectionMarkup = (entry, ready, retry) => (!entry || entry.loading ? waitMarkup() : entry.error ? failureMarkup(entry.error, retry) : ready(entry.data));

function bodyMarkup() {
  const surveys = state.overview?.surveys || [];
  if (state.tab === "resumo") return overviewMarkup(state.overview, { access: state.access });
  if (state.tab === "pesquisas") {
    if (!state.surveyId) return '<p class="pn-empty">Nenhuma pesquisa para abrir.</p>';
    return `${surveyPickerMarkup(surveys, state.surveyId)}${sectionMarkup(
      state.readings.get(state.surveyId),
      (data) => surveyMarkup(data, { labelOf: labelerOf(data.survey), dimension: state.dimension, allRows: state.allRows }),
      "reading-retry",
    )}`;
  }
  if (state.tab === "grupos") {
    const crossing = state.crossing.data;
    const groups = state.surveyId
      ? `${surveyPickerMarkup(surveys, state.surveyId)}${sectionMarkup(state.groups.get(state.surveyId), (data) => groupsMarkup(data, { labelOf: labelerOf(data.survey) }), "groups-retry")}`
      : '<p class="pn-empty">Nenhuma pesquisa para abrir.</p>';
    return `${groups}${crossingMarkup(surveys, state.crossing, { labelA: labelerOf(crossing?.a), labelB: labelerOf(crossing?.b) })}`;
  }
  if (state.person) {
    if (state.person.loading) return `${backMarkup()}${waitMarkup()}`;
    if (state.person.error) return `${backMarkup()}${failureMarkup(state.person.error, "person-retry")}`;
    return personMarkup(state.person.data, { labelerOf });
  }
  return peopleMarkup(state.people);
}

function renderBody() {
  const host = body();
  if (!host) return;
  const selector = focusSelector(document.activeElement);
  host.innerHTML = bodyMarkup();
  host.setAttribute("aria-labelledby", `pn-tab-${state.tab}`);
  if (selector) host.querySelector(selector)?.focus({ preventScroll: true });
}

function render() {
  if (state.phase === "missing") {
    document.title = "Página não encontrada — PoliMatch";
    main.innerHTML = `<h1 class="ps-title" id="ps-title" tabindex="-1">Página não encontrada.</h1>
      <p class="ps-hint">Confira o endereço.</p>
      <div class="ps-stack"><a class="ps-btn" href="./">Ir para o início</a></div>`;
    main.querySelector("#ps-title").focus({ preventScroll: true });
    return;
  }
  if (state.phase === "expired") {
    document.title = "Painel — PoliMatch";
    main.innerHTML = expiredMarkup();
    main.querySelector("#ps-title").focus({ preventScroll: true });
    return;
  }
  document.title = "PoliMatch";
  if (state.phase === "loading") {
    main.innerHTML = '<h1 class="ps-title" id="ps-title" tabindex="-1">Carregando…</h1>';
    return;
  }
  if (state.phase === "failed") {
    main.innerHTML = `<h1 class="ps-title" id="ps-title" tabindex="-1">Não deu para abrir.</h1>${failureMarkup(state.failure, "retry")}`;
    main.querySelector("#ps-title").focus({ preventScroll: true });
    return;
  }
  document.title = "Painel — PoliMatch";
  if (!body()) {
    main.innerHTML = `<p class="ps-kicker">Só para você</p>
      <h1 class="ps-title" id="ps-title" tabindex="-1">Painel</h1>
      <div class="pn-tabs" role="tablist" aria-label="Partes do painel">${tabsMarkup(state.tab)}</div>
      <div class="pn-body" id="pn-body" role="tabpanel" tabindex="-1"></div>`;
  }
  for (const tab of main.querySelectorAll(".pn-tab")) {
    const selected = tab.dataset.tab === state.tab;
    tab.setAttribute("aria-selected", selected ? "true" : "false");
    if (selected) tab.removeAttribute("tabindex");
    else tab.tabIndex = -1;
  }
  renderBody();
}

// --- Leituras ---

/** Lê uma parte guardada por pesquisa (a leitura ou os grupos), uma vez por página. */
async function loadBySurvey(cache, surveyId, path) {
  if (!surveyId) return;
  const current = cache.get(surveyId);
  if (current && (current.loading || current.data)) return;
  const mine = turn;
  cache.set(surveyId, { loading: true, error: "", data: null });
  renderBody();
  try {
    const data = await read(path);
    if (mine !== turn) return;
    cache.set(surveyId, { loading: false, error: "", data });
  } catch (error) {
    if (mine !== turn) return;
    if (panelIsMissing(error)) {
      missing();
      return;
    }
    cache.set(surveyId, { loading: false, error: error.code === "PANEL_SURVEY_NOT_FOUND" ? SURVEY_GONE : failureText(error), data: null });
  }
  renderBody();
}

const loadReading = () => loadBySurvey(state.readings, state.surveyId, `surveys/${encodeURIComponent(state.surveyId)}`);
const loadGroups = () => loadBySurvey(state.groups, state.surveyId, `surveys/${encodeURIComponent(state.surveyId)}/groups`);

async function loadPeople({ reset = false } = {}) {
  const people = state.people;
  if (people.loading) return;
  const mine = turn;
  if (reset) Object.assign(people, { rows: [], total: null, nextCursor: null });
  people.loading = true;
  people.error = "";
  renderBody();
  const query = new URLSearchParams();
  if (people.q) query.set("q", people.q);
  if (!reset && people.nextCursor) query.set("cursor", people.nextCursor);
  const text = query.toString();
  try {
    const page = await read(`people${text ? `?${text}` : ""}`);
    if (mine !== turn) return;
    people.rows.push(...(Array.isArray(page?.people) ? page.people : []));
    people.total = Number.isFinite(Number(page?.total)) ? Number(page.total) : people.rows.length;
    people.nextCursor = typeof page?.nextCursor === "string" && page.nextCursor ? page.nextCursor : null;
  } catch (error) {
    if (mine !== turn) return;
    if (panelIsMissing(error)) {
      missing();
      return;
    }
    people.error = failureText(error);
  }
  people.loading = false;
  people.loaded = true;
  renderBody();
}

async function loadPerson() {
  const person = state.person;
  if (!person) return;
  const mine = turn;
  Object.assign(person, { loading: true, error: "", data: null });
  renderBody();
  try {
    const data = await read(`people/${encodeURIComponent(person.id)}`);
    if (mine !== turn || state.person !== person) return;
    Object.assign(person, { loading: false, data });
  } catch (error) {
    if (mine !== turn || state.person !== person) return;
    if (panelIsMissing(error)) {
      missing();
      return;
    }
    Object.assign(person, { loading: false, error: error.code === "PANEL_PERSON_NOT_FOUND" ? "Esta pessoa não está na lista." : failureText(error) });
  }
  renderBody();
  body()?.querySelector("#pn-person")?.focus({ preventScroll: true });
}

async function loadAccess() {
  if (state.access?.loading) return;
  const mine = turn;
  state.access = { loading: true };
  renderBody();
  try {
    const data = await read("access");
    if (mine !== turn) return;
    state.access = data;
  } catch (error) {
    if (mine !== turn) return;
    if (panelIsMissing(error)) {
      missing();
      return;
    }
    state.access = { error: failureText(error) };
  }
  renderBody();
}

async function loadCrossing() {
  const crossing = state.crossing;
  if (crossing.loading || !crossing.a || !crossing.b || crossing.a === crossing.b) return;
  const mine = turn;
  const { a, b } = crossing;
  Object.assign(crossing, { loading: true, error: "", data: null });
  renderBody();
  try {
    const data = await read(`crossings?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`);
    if (mine !== turn) return;
    // A pessoa pode ter trocado uma das pesquisas enquanto o servidor respondia.
    if (crossing.a === a && crossing.b === b) crossing.data = data;
  } catch (error) {
    if (mine !== turn) return;
    if (panelIsMissing(error)) {
      missing();
      return;
    }
    crossing.error = error.code === "PANEL_CROSSING_INVALID" ? "Escolha duas pesquisas diferentes."
      : error.code === "PANEL_SURVEY_NOT_FOUND" ? "Uma das pesquisas não está mais na lista." : failureText(error);
  }
  crossing.loading = false;
  renderBody();
}

/** Pede o que a aba à vista precisa e ainda não foi lido. */
function ensure() {
  if (state.phase !== "ready") return;
  if (state.tab === "pesquisas") loadReading();
  else if (state.tab === "grupos") loadGroups();
  else if (state.tab === "pessoas" && !state.person && !state.people.loaded) loadPeople({ reset: true });
}

// --- Navegação dentro da página ---

/** Tira do histórico a entrada da pessoa aberta, sem fechar nada de novo. */
function dropPersonEntry() {
  if (window.history.state?.panelPerson) {
    skipPop = true;
    window.history.back();
  }
}

function showTab(tab) {
  if (!PANEL_TABS.some((entry) => entry.id === tab)) return;
  if (state.person) {
    state.person = null;
    dropPersonEntry();
  }
  state.tab = tab;
  render();
  ensure();
}

function openPerson(id) {
  if (!id) return;
  listScroll = window.scrollY;
  const from = state.person ? state.person.from : state.tab;
  const already = Boolean(state.person);
  state.person = { id, from, loading: true, error: "", data: null };
  state.tab = "pessoas";
  // O botão de voltar do aparelho fecha a pessoa. O endereço não muda e o
  // identificador da pessoa não entra no histórico.
  if (!already) window.history.pushState({ panelPerson: true }, "");
  render();
  window.scrollTo(0, 0);
  loadPerson();
}

function closePerson() {
  if (!state.person) return;
  const { from } = state.person;
  state.person = null;
  state.tab = from;
  render();
  ensure();
  window.scrollTo(0, listScroll);
}

async function start() {
  turn += 1;
  const mine = turn;
  session = readIdentityKey();
  state = fresh();
  // Sem conta Google no aparelho não há o que perguntar ao servidor, e o
  // aviso é o de página que não existe, com ou sem a marca.
  if (accountKind(session) !== "google") {
    state.phase = "missing";
    render();
    return;
  }
  render();
  try {
    const overview = await read("overview");
    if (mine !== turn) return;
    state.overview = overview;
    state.surveyId = openableSurveys(overview?.surveys)[0]?.id || "";
    state.phase = "ready";
  } catch (error) {
    if (mine !== turn) return;
    if (panelIsMissing(error)) {
      missing();
      return;
    }
    state.phase = "failed";
    state.failure = failureText(error);
  }
  render();
}

// --- Toques ---

const menu = mountSiteMenu({ current: "panel", onIdentityChange: start });

const ACTIONS = {
  tab: (target) => showTab(target.dataset.tab),
  retry: () => start(),
  "open-survey": (target) => {
    state.surveyId = target.dataset.id || state.surveyId;
    state.allRows = false;
    showTab("pesquisas");
    window.scrollTo(0, 0);
  },
  cut: (target) => {
    if (!PANEL_CUTS.some((entry) => entry.id === target.dataset.cut)) return;
    state.dimension = target.dataset.cut;
    state.allRows = false;
    renderBody();
  },
  "all-rows": () => {
    state.allRows = true;
    renderBody();
  },
  "reading-retry": () => {
    state.readings.delete(state.surveyId);
    loadReading();
  },
  "groups-retry": () => {
    state.groups.delete(state.surveyId);
    loadGroups();
  },
  "load-access": () => loadAccess(),
  cross: () => loadCrossing(),
  "people-more": () => loadPeople(),
  "people-retry": () => loadPeople({ reset: true }),
  "open-person": (target) => openPerson(target.dataset.id),
  "person-retry": () => loadPerson(),
  "back-to-people": () => {
    if (window.history.state?.panelPerson) window.history.back();
    else closePerson();
  },
};

document.addEventListener("click", (event) => {
  const trigger = event.target.closest('[data-action="menu"]');
  if (trigger) {
    menu.open(trigger);
    return;
  }
  const target = event.target.closest("button[data-panel]");
  if (!target || target.disabled || !main.contains(target)) return;
  ACTIONS[target.dataset.panel]?.(target);
});

main.addEventListener("change", (event) => {
  const select = event.target.closest("select[data-panel]");
  if (!select) return;
  const action = select.dataset.panel;
  if (action === "pick-survey") {
    state.surveyId = select.value;
    state.allRows = false;
    renderBody();
    ensure();
  } else if (action === "cross-a" || action === "cross-b") {
    Object.assign(state.crossing, { [action === "cross-a" ? "a" : "b"]: select.value, data: null, error: "" });
    renderBody();
  }
});

main.addEventListener("submit", (event) => {
  const form = event.target.closest('form[data-panel="search"]');
  if (!form) return;
  event.preventDefault();
  state.people.q = String(new FormData(form).get("q") || "").trim().slice(0, 60);
  loadPeople({ reset: true });
});

// As setas andam pelas abas, como num controle de abas.
main.addEventListener("keydown", (event) => {
  const tab = event.target.closest(".pn-tab");
  if (!tab) return;
  const at = PANEL_TABS.findIndex((entry) => entry.id === tab.dataset.tab);
  const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: PANEL_TABS.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  const target = PANEL_TABS[(next + PANEL_TABS.length) % PANEL_TABS.length].id;
  showTab(target);
  main.querySelector(`#pn-tab-${target}`)?.focus({ preventScroll: true });
});

window.addEventListener("popstate", () => {
  if (skipPop) {
    skipPop = false;
    return;
  }
  closePerson();
});

// A conta mudou em outra aba, ou a página voltou do histórico com outra
// sessão no aparelho: o que estava na tela some e a página pergunta de novo.
// A marca do painel só muda junto com a sessão (na entrada e na saída).
window.addEventListener("storage", (event) => {
  if ((event.key === IDENTITY_KEY || event.key === null) && readIdentityKey() !== session) start();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && readIdentityKey() !== session) start();
});

start();

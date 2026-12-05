import { AGE_RANGES, GENDERS } from "../../shared/registration.js";

// A marcação do painel interno (ICM 89, #381, decisão 0018). Funções puras:
// recebem o que o servidor respondeu e devolvem texto de marcação. Tudo o que
// vem do servidor (nome, título de pesquisa, cidade) passa por `escapeText`.
// As barras são de CSS; não há biblioteca de gráfico.

export const PANEL_TABS = Object.freeze([
  Object.freeze({ id: "resumo", label: "Resumo" }),
  Object.freeze({ id: "pesquisas", label: "Pesquisas" }),
  Object.freeze({ id: "grupos", label: "Grupos" }),
  Object.freeze({ id: "pessoas", label: "Pessoas" }),
]);

/** Os recortes da primeira escolha: "o que vota aonde". */
export const PANEL_CUTS = Object.freeze([
  Object.freeze({ id: "state", label: "Estado" }),
  Object.freeze({ id: "city", label: "Cidade" }),
  Object.freeze({ id: "ageRange", label: "Idade" }),
  Object.freeze({ id: "gender", label: "Gênero" }),
]);

/** Quantas linhas de um recorte aparecem antes de "Mostrar todas". */
export const CUT_ROWS_SHOWN = 8;
/** Quantas cartas aparecem em cada linha de um recorte. */
export const CUT_CARDS_SHOWN = 3;
/**
 * O recorte pequeno: quem não está em dia só entra num valor de um recorte
 * quando são pelo menos tantas pessoas com o mesmo valor. A conta é do
 * servidor (`SMALL_CUT_MIN`, em shared/panel-analysis.js); aqui o número só
 * aparece no aviso, e um teste confere que os dois são iguais.
 */
export const SMALL_CUT_MIN = 5;
/** O que o registro de acesso guarda quando o alvo pedido não tem o formato certo. */
export const INVALID_TARGET = "invalido";

export const escapeText = (value = "") => String(value ?? "").replace(
  /[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
);

const list = (value) => (Array.isArray(value) ? value : []);
const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const NUMBER = new Intl.NumberFormat("pt-BR");

/** Um número inteiro como se escreve aqui: 1.234. */
export const count = (value) => NUMBER.format(Math.round(number(value)));

/** "1 pessoa", "2 pessoas". */
export const plural = (value, one, many) => `${count(value)} ${Math.round(number(value)) === 1 ? one : many}`;

/** A parte de um todo, em por cento inteiro. Todo zero: 0. */
export function percent(part, whole) {
  const total = number(whole);
  return total > 0 ? Math.round((number(part) * 100) / total) : 0;
}

/** O tempo de um duelo, em segundos com uma casa: "1,2 s". Sem tempo: "sem tempo". */
export function seconds(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return "sem tempo";
  return `${(Number(ms) / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

/** O dia do resumo: "2026-12-05" vira "05/12". */
export function dayLabel(day) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day ?? ""));
  return match ? `${match[3]}/${match[2]}` : "";
}

const WHEN = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** A hora de uma resposta, no horário de São Paulo: "05/12/2026 14:30". Sem hora: "". */
export function whenLabel(iso) {
  const date = new Date(iso ?? "");
  if (iso === null || iso === undefined || Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(WHEN.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

const NO_REGISTRATION = "Sem cadastro";
const optionLabel = (options, id) => options.find((option) => option.id === id)?.label || "";
export const ageLabel = (id) => optionLabel(AGE_RANGES, id) || (id ? String(id) : NO_REGISTRATION);
export const genderLabel = (id) => optionLabel(GENDERS, id) || (id ? String(id) : NO_REGISTRATION);

/** O nome de uma linha de recorte. A chave vazia junta quem não tem o dado. */
export function cutLabel(dimension, row = {}) {
  const key = String(row.key ?? "");
  if (dimension === "city") {
    if (!key) return "Sem cidade";
    return `${row.name || `Município ${key}`}${row.state ? ` (${row.state})` : ""}`;
  }
  if (dimension === "ageRange") return ageLabel(key);
  if (dimension === "gender") return genderLabel(key);
  return key || NO_REGISTRATION;
}

/** De onde é a pesquisa: o assunto da do site, ou "Criada". */
export function surveyKind(survey = {}) {
  if (survey.kind === "site") return survey.theme ? String(survey.theme) : "Do site";
  if (survey.kind === "created") return survey.status && survey.status !== "active" ? "Criada, fora do ar" : "Criada";
  return "Fora da lista";
}

/**
 * Como chamar cada carta de uma pesquisa. As do site têm nome (`nameOf`); as
 * fotos de uma pesquisa criada não têm, e saem como "Foto 1", "Foto 2", na
 * ordem em que quem criou as pôs. Sem nome nem posição, sai o código.
 */
export function cardLabeler(survey, nameOf = () => "") {
  const position = new Map(list(survey?.cardIds).map((id, index) => [id, index]));
  return (cardId) => {
    const name = survey?.kind === "site" ? nameOf(cardId) : "";
    if (name) return String(name);
    if (survey?.kind === "created" && position.has(cardId)) return `Foto ${position.get(cardId) + 1}`;
    return String(cardId ?? "");
  };
}

/**
 * O aviso de quem ficou fora de um recorte pequeno: pessoas do cadastro antigo
 * que seriam menos de 5 num mesmo valor. Só o número aparece, sem carta. ""
 * quando ninguém ficou fora.
 */
export function heldText(people) {
  const total = Math.round(number(people));
  if (total <= 0) return "";
  return `${count(total)} sem o aceite novo ${total === 1 ? "fica" : "ficam"} fora: menos de ${SMALL_CUT_MIN} no mesmo recorte.`;
}

const PROFILE_HELD = Object.freeze([["state", "estado"], ["ageRange", "idade"], ["gender", "gênero"]]);

/**
 * O mesmo aviso para o perfil somado de um grupo, que tem três recortes
 * (estado, idade, gênero). Com o mesmo número nos três, a frase é a do
 * recorte; senão, diz quantas pessoas ficaram fora em cada um.
 */
export function profileHeldText(withheld = {}) {
  const held = PROFILE_HELD.map(([id, label]) => [label, Math.round(number(withheld?.[id]))]);
  const some = held.filter(([, total]) => total > 0);
  if (!some.length) return "";
  if (some.length === held.length && some.every(([, total]) => total === some[0][1])) return heldText(some[0][1]);
  return `Sem o aceite novo ficam fora: ${some.map(([label, total]) => `${count(total)} em ${label}`).join(", ")}. Menos de ${SMALL_CUT_MIN} no mesmo recorte.`;
}

/** O nome de uma pessoa: o primeiro nome da conta e, quando há, o nome do perfil. */
export function personName(person = {}) {
  const name = String(person.name || "").trim() || "Sem nome";
  return person.handle ? `${name} (@${person.handle})` : name;
}

const bar = (part, whole) => `<span class="pn-bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, percent(part, whole)))}%"></i></span>`;
const heading = (text, id = "") => `<h2 class="pn-h"${id ? ` id="${escapeText(id)}"` : ""}>${escapeText(text)}</h2>`;
const empty = (text) => `<p class="pn-empty">${escapeText(text)}</p>`;
const personButton = (person) => `<button class="pn-person-link" type="button" data-panel="open-person" data-id="${escapeText(person.id)}">${escapeText(personName(person))}</button>`;

/** As quatro abas. `current` é a aba à vista. */
export function tabsMarkup(current = "resumo") {
  return PANEL_TABS.map((tab) => `<button class="pn-tab" type="button" role="tab" id="pn-tab-${tab.id}" data-panel="tab" data-tab="${tab.id}" aria-selected="${tab.id === current ? "true" : "false"}" aria-controls="pn-body"${tab.id === current ? "" : ' tabindex="-1"'}>${tab.label}</button>`).join("");
}

/** O aviso de espera de uma parte da tela. */
export const waitMarkup = (text = "Carregando…") => `<p class="pn-wait" role="status">${escapeText(text)}</p>`;

/** O aviso de falha de uma parte da tela, com o botão de tentar de novo. */
export function failureMarkup(message = "Não deu para carregar.", retry = "retry") {
  return `<div class="pn-fail"><p role="alert">${escapeText(message)}</p><button class="ps-btn ps-btn--ghost" type="button" data-panel="${escapeText(retry)}">Tentar de novo</button></div>`;
}

/**
 * A permissão venceu: a conta já abriu o painel neste aparelho (a marca está
 * lá) e o servidor respondeu como a uma rota que não existe. Quem não tem a
 * marca vê o aviso de página que não existe.
 */
export function expiredMarkup() {
  return `<h1 class="ps-title" id="ps-title" tabindex="-1">A permissão do painel dura 12 horas.</h1>
    <p class="ps-hint">Saia da conta e entre com Google de novo.</p>
    <div class="ps-stack"><a class="ps-btn" href="./">Ir para o início</a></div>`;
}

/** O texto de uma falha do painel, pelo que o servidor respondeu. */
export function failureText(error) {
  if (error?.status === 429) return "Muitos pedidos em pouco tempo. Espere um minuto e tente de novo.";
  if (error?.status === 0) return "Não conseguimos falar com o servidor. Tente de novo.";
  return "Não deu para carregar. Tente de novo em instantes.";
}

/**
 * O servidor respondeu como a uma rota que não existe: a sessão não abre o
 * painel (ou o servidor é o de antes). As recusas próprias do painel têm
 * `code` que começa com `PANEL_` e não entram aqui.
 */
export function panelIsMissing(error) {
  if (!error) return false;
  if (error.status === 401 || error.status === 403) return true;
  return error.status === 404 && !String(error.code || "").startsWith("PANEL_");
}

// --- Resumo ---

const TOTALS = Object.freeze([
  ["accounts", "Contas"],
  ["registrations", "Cadastros"],
  ["currentRegistrations", "Cadastros em dia"],
  ["oldConsentRegistrations", "No aceite antigo"],
  ["respondents", "Pessoas que responderam"],
  ["lots", "Lotes respondidos"],
  ["duels", "Duelos"],
  ["suggestionTaps", "Toques em sugestão"],
]);

const ROUTE_LABELS = Object.freeze({
  "/api/panel/overview": "Resumo",
  "/api/panel/surveys/:surveyId": "Pesquisa",
  "/api/panel/surveys/:surveyId/groups": "Grupos",
  "/api/panel/crossings": "Cruzamento",
  "/api/panel/people": "Lista de pessoas",
  "/api/panel/people/:id": "Pessoa",
  "/api/panel/access": "Registro de acesso",
});

/** O registro de acesso: quem leu o quê, do mais novo para o mais antigo. */
export function accessMarkup(access) {
  const events = list(access?.events);
  if (!events.length) return empty("Nenhuma leitura registrada.");
  return `<ul class="pn-list pn-list--plain">${events.map((event) => `<li class="pn-line"><span class="pn-line-main"><b>${escapeText(ROUTE_LABELS[event.route] || event.route)}</b><small>${escapeText(event.reader || "Sem nome")}${event.target ? ` · ${escapeText(event.target === INVALID_TARGET ? "alvo inválido" : event.target)}` : ""}</small></span><span class="pn-line-side">${escapeText(whenLabel(event.at))}</span></li>`).join("")}</ul>`;
}

/**
 * A aba Resumo: os totais, a lista de pesquisas (cada uma abre na aba
 * Pesquisas) e os últimos 14 dias. `access` é o registro de acesso, quando
 * pedido: `null` (não pedido), `{ loading }`, `{ error }` ou `{ events }`.
 */
export function overviewMarkup(overview, { access = null } = {}) {
  const totals = overview?.totals || {};
  const surveys = list(overview?.surveys);
  const days = list(overview?.days);
  const accessBody = !access
    ? '<button class="ps-btn ps-btn--ghost" type="button" data-panel="load-access">Ver quem leu o painel</button>'
    : access.loading ? waitMarkup() : access.error ? failureMarkup(access.error, "load-access") : accessMarkup(access);
  return `<section class="pn-section" aria-labelledby="pn-h-totals">${heading("Totais", "pn-h-totals")}
      <dl class="pn-stats">${TOTALS.map(([key, label]) => `<div><dt>${label}</dt><dd>${count(totals[key])}</dd></div>`).join("")}</dl>
    </section>
    <section class="pn-section" aria-labelledby="pn-h-surveys">${heading("Pesquisas", "pn-h-surveys")}
      ${surveys.length ? `<ul class="pn-list">${surveys.map((survey) => {
    const body = `<span class="pn-line-main"><b>${escapeText(survey.name)}</b><small>${escapeText(surveyKind(survey))}</small></span><span class="pn-line-side">${plural(survey.people, "pessoa", "pessoas")}<small>${plural(survey.lots, "lote", "lotes")} · ${plural(survey.duels, "duelo", "duelos")}</small></span>`;
    return survey.kind === "other"
      ? `<li class="pn-line">${body}</li>`
      : `<li><button class="pn-line pn-line--button" type="button" data-panel="open-survey" data-id="${escapeText(survey.id)}">${body}</button></li>`;
  }).join("")}</ul>` : empty("Nenhuma pesquisa.")}
    </section>
    <section class="pn-section" aria-labelledby="pn-h-days">${heading("Últimos 14 dias", "pn-h-days")}
      <table class="pn-table"><thead><tr><th scope="col">Dia</th><th scope="col">Cadastros</th><th scope="col">Pessoas</th><th scope="col">Lotes</th></tr></thead>
      <tbody>${days.map((day) => `<tr><th scope="row">${escapeText(dayLabel(day.day))}</th><td>${count(day.registrations)}</td><td>${count(day.people)}</td><td>${count(day.lots)}</td></tr>`).join("")}</tbody></table>
      <p class="pn-note">Cadastros novos, pessoas que responderam e lotes respondidos em cada dia, no horário de São Paulo.</p>
    </section>
    <section class="pn-section" aria-labelledby="pn-h-access">${heading("Registro de acesso", "pn-h-access")}
      <p class="pn-note">Cada leitura do painel fica registrada: quem leu, o quê e quando.</p>
      ${accessBody}
    </section>`;
}

// --- Pesquisas ---

/** As pesquisas que abrem no painel: as do site e as criadas. */
export const openableSurveys = (surveys) => list(surveys).filter((survey) => survey.kind === "site" || survey.kind === "created");

/** O campo de escolher a pesquisa. `action` é o que a página faz na troca. */
export function surveyPickerMarkup(surveys, selectedId, { id = "pn-survey", label = "Pesquisa", action = "pick-survey", placeholder = "" } = {}) {
  const options = openableSurveys(surveys).map((survey) => `<option value="${escapeText(survey.id)}"${survey.id === selectedId ? " selected" : ""}>${escapeText(`${survey.name} · ${surveyKind(survey)}`)}</option>`).join("");
  return `<div class="pn-field"><label class="ps-flabel" for="${escapeText(id)}">${escapeText(label)}</label>
    <select class="ps-input pn-select" id="${escapeText(id)}" data-panel="${escapeText(action)}">${placeholder ? `<option value=""${selectedId ? "" : " selected"}>${escapeText(placeholder)}</option>` : ""}${options}</select></div>`;
}

const pairLabel = (pair, labelOf) => list(pair.cardIds).map((id) => escapeText(labelOf(id))).join(" × ");

/**
 * Uma pesquisa: as cartas por primeira escolha, com barra; o recorte da
 * primeira escolha (`dimension`: estado, cidade, idade ou gênero), com o
 * aviso de quem ficou fora por recorte pequeno (`cutsWithheld`); as duplas
 * mais demoradas. `labelOf(cardId)` dá o nome de cada carta. `allRows` mostra
 * todas as linhas do recorte.
 */
export function surveyMarkup(reading, { labelOf = (id) => String(id), dimension = "state", allRows = false } = {}) {
  const cards = list(reading?.cards);
  const withChoice = number(reading?.withChoice);
  const top = Math.max(0, ...cards.map((card) => number(card.firstChoices)));
  const cut = PANEL_CUTS.some((entry) => entry.id === dimension) ? dimension : "state";
  const rows = list(reading?.cuts?.[cut]);
  const shown = allRows ? rows : rows.slice(0, CUT_ROWS_SHOWN);
  // Quem ficou fora deste recorte por ser pouca gente do cadastro antigo no mesmo valor.
  const held = heldText(reading?.cutsWithheld?.[cut]);
  const slow = list(reading?.slowestPairs);
  return `<p class="pn-summary">${plural(reading?.people, "pessoa", "pessoas")} · ${plural(reading?.lots, "lote", "lotes")} · ${plural(reading?.duels, "duelo", "duelos")}</p>
    <section class="pn-section" aria-labelledby="pn-h-cards">${heading("Cartas por primeira escolha", "pn-h-cards")}
      <p class="pn-note">A primeira escolha de cada pessoa é o primeiro lugar do resultado dela.</p>
      ${cards.length ? `<ol class="pn-bars">${cards.map((card) => `<li><span class="pn-bars-head"><b>${escapeText(labelOf(card.cardId))}</b><span>${count(card.firstChoices)} · ${percent(card.firstChoices, withChoice)}%</span></span>${bar(card.firstChoices, top)}<small>Em ${plural(card.inDuels, "duelo", "duelos")}, escolhida em ${count(card.chosen)}</small></li>`).join("")}</ol>` : empty("Ainda sem respostas.")}
    </section>
    <section class="pn-section" aria-labelledby="pn-h-cut">${heading("Primeira escolha por recorte", "pn-h-cut")}
      <div class="ps-chips pn-chips" role="group" aria-label="Recorte">${PANEL_CUTS.map((entry) => `<button class="ps-chip" type="button" data-panel="cut" data-cut="${entry.id}" aria-pressed="${entry.id === cut ? "true" : "false"}">${entry.label}</button>`).join("")}</div>
      ${rows.length ? `<ul class="pn-list pn-list--plain" data-cut-rows="${cut}">${shown.map((row) => `<li class="pn-cut"><span class="pn-cut-head"><b>${escapeText(cutLabel(cut, row))}</b><span>${plural(row.people, "pessoa", "pessoas")}</span></span>
        <ul class="pn-mini">${list(row.cards).slice(0, CUT_CARDS_SHOWN).map((card) => `<li><span class="pn-mini-name">${escapeText(labelOf(card.cardId))}</span>${bar(card.people, row.people)}<span class="pn-mini-count">${count(card.people)}</span></li>`).join("")}</ul>
        ${list(row.cards).length > CUT_CARDS_SHOWN ? `<small>e mais ${plural(list(row.cards).length - CUT_CARDS_SHOWN, "carta", "cartas")}</small>` : ""}</li>`).join("")}</ul>
        ${rows.length > shown.length ? `<button class="ps-link" type="button" data-panel="all-rows">Mostrar todas (${count(rows.length)})</button>` : ""}` : held ? "" : empty("Ainda sem primeira escolha.")}
      ${held ? `<p class="pn-note pn-held" data-cut-held="${cut}">${escapeText(held)}</p>` : ""}
    </section>
    <section class="pn-section" aria-labelledby="pn-h-slow">${heading("Duplas mais demoradas", "pn-h-slow")}
      <p class="pn-note">A mediana do tempo de decisão, só de duplas com 3 respostas com tempo ou mais.</p>
      ${slow.length ? `<ol class="pn-list pn-list--plain">${slow.map((pair) => `<li class="pn-line"><span class="pn-line-main"><b>${pairLabel(pair, labelOf)}</b><small>Apareceu ${plural(pair.seen, "vez", "vezes")}, ${count(pair.timed)} com tempo</small></span><span class="pn-line-side">${escapeText(seconds(pair.medianMs))}</span></li>`).join("")}</ol>` : empty("Ainda não há dupla com 3 respostas com tempo.")}
    </section>`;
}

// --- Grupos ---

// "SP (3) · MG (1)": o número entre parênteses, para não se confundir com a faixa de idade.
const tally = (label, people) => `${escapeText(label)} (${count(people)})`;
const profileLine = (label, rows, labelOfKey) => {
  const parts = list(rows).map((row) => tally(labelOfKey(row.key), row.people));
  return parts.length ? `<p class="pn-profile"><b>${label}</b> ${parts.join(" · ")}</p>` : "";
};

/**
 * Os grupos pelo padrão de voto: um grupo por carta posta em primeiro, com o
 * tamanho, as cartas que o grupo mais põe logo depois, o perfil somado (com o
 * aviso de quem ficou fora por recorte pequeno) e os nomes de quem está em
 * dia; e a lista "contra a corrente".
 */
export function groupsMarkup(data, { labelOf = (id) => String(id) } = {}) {
  const groups = list(data?.groups);
  const against = data?.againstCurrent || {};
  const rows = list(against.rows);
  const people = number(data?.people);
  return `<section class="pn-section" aria-labelledby="pn-h-groups">${heading("Grupos pela primeira escolha", "pn-h-groups")}
      <p class="pn-note">Um grupo por carta: as pessoas que a puseram em primeiro. Só aparece com nome quem aceitou o texto novo do cadastro; as outras pessoas só contam.</p>
      ${groups.length ? `<ul class="pn-list pn-list--plain">${groups.map((group) => {
    const names = list(group.names);
    const rest = number(group.named) - names.length;
    const held = profileHeldText(group.profileWithheld);
    return `<li class="pn-group"><span class="pn-bars-head"><b>${escapeText(labelOf(group.cardId))}</b><span>${plural(group.size, "pessoa", "pessoas")} · ${percent(group.size, people)}%</span></span>${bar(group.size, people)}
        ${list(group.next).length ? `<p class="pn-profile"><b>Logo depois</b> ${list(group.next).map((entry) => tally(labelOf(entry.cardId), entry.people)).join(" · ")}</p>` : ""}
        ${profileLine("Estado", group.profile?.state, (key) => key || NO_REGISTRATION)}${profileLine("Idade", group.profile?.ageRange, ageLabel)}${profileLine("Gênero", group.profile?.gender, genderLabel)}
        ${held ? `<p class="pn-profile pn-held">${escapeText(held)}</p>` : ""}
        ${names.length ? `<p class="pn-names">${names.map(personButton).join(" ")}</p>` : ""}
        ${rest > 0 || number(group.unnamed) > 0 ? `<small>${[rest > 0 ? `mais ${plural(rest, "pessoa com nome", "pessoas com nome")}` : "", number(group.unnamed) > 0 ? `${plural(group.unnamed, "pessoa só conta", "pessoas só contam")}` : ""].filter(Boolean).join(" · ")}</small>` : ""}</li>`;
  }).join("")}</ul>` : empty("Ainda sem primeira escolha.")}
    </section>
    <section class="pn-section" aria-labelledby="pn-h-against">${heading("Contra a corrente", "pn-h-against")}
      <p class="pn-note">Em quantos duelos a pessoa escolheu a mesma carta que a maioria das outras que viram a mesma dupla. De quem menos acompanha a maioria para quem mais acompanha.</p>
      ${rows.length ? `<ol class="pn-list pn-list--plain">${rows.map((row) => `<li class="pn-against"><span class="pn-bars-head">${personButton(row)}<span>${count(row.withMajority)} de ${count(row.compared)} · ${percent(row.withMajority, row.compared)}%</span></span>${bar(row.withMajority, row.compared)}</li>`).join("")}</ol>` : empty("Ainda não há duplas vistas por três pessoas ou mais.")}
      ${number(against.unnamed) > 0 || number(against.named) > rows.length ? `<small class="pn-note">${[number(against.named) > rows.length ? `mais ${plural(number(against.named) - rows.length, "pessoa com nome", "pessoas com nome")}` : "", number(against.unnamed) > 0 ? plural(against.unnamed, "pessoa só conta", "pessoas só contam") : ""].filter(Boolean).join(" · ")}</small>` : ""}
    </section>`;
}

/**
 * O cruzamento entre duas pesquisas: os dois campos, o botão e, quando há, o
 * resultado. `state` é `{ a, b, loading, error, data }`.
 */
export function crossingMarkup(surveys, state = {}, { labelA = (id) => String(id), labelB = (id) => String(id) } = {}) {
  const data = state.data || null;
  const cells = list(data?.cells);
  const ready = Boolean(state.a && state.b && state.a !== state.b);
  const result = state.loading ? waitMarkup()
    : state.error ? failureMarkup(state.error, "cross")
      : !data ? ""
        : `<p class="pn-summary">${plural(data.answeredBoth, "pessoa respondeu as duas", "pessoas responderam as duas")}${number(data.people) !== number(data.answeredBoth) ? `; ${count(data.people)} com primeira escolha nas duas` : ""}.</p>
          ${cells.length ? `<table class="pn-table pn-table--cross"><thead><tr><th scope="col">${escapeText(data.a?.name || "Primeira")}</th><th scope="col">${escapeText(data.b?.name || "Segunda")}</th><th scope="col">Pessoas</th></tr></thead>
          <tbody>${cells.map((cell) => `<tr><td>${escapeText(labelA(cell.a))}</td><td>${escapeText(labelB(cell.b))}</td><td>${count(cell.people)}</td></tr>`).join("")}</tbody></table>` : empty("Ninguém com primeira escolha nas duas.")}`;
  return `<section class="pn-section" aria-labelledby="pn-h-cross">${heading("Cruzamento entre duas pesquisas", "pn-h-cross")}
      <p class="pn-note">De quem respondeu as duas: a primeira escolha numa contra a primeira escolha na outra.</p>
      ${surveyPickerMarkup(surveys, state.a, { id: "pn-cross-a", label: "Primeira pesquisa", action: "cross-a", placeholder: "Escolha" })}
      ${surveyPickerMarkup(surveys, state.b, { id: "pn-cross-b", label: "Segunda pesquisa", action: "cross-b", placeholder: "Escolha" })}
      ${state.a && state.a === state.b ? '<p class="pn-note" role="status">Escolha duas pesquisas diferentes.</p>' : ""}
      <button class="ps-btn ps-btn--ghost" type="button" data-panel="cross"${ready && !state.loading ? "" : " disabled"}>Cruzar</button>
      <div class="pn-cross-result" aria-live="polite">${result}</div>
    </section>`;
}

// --- Pessoas ---

const personFacts = (person) => [ageLabel(person.ageRange), genderLabel(person.gender), person.city ? `${person.city}${person.state ? ` (${person.state})` : ""}` : person.state || ""].filter(Boolean).join(" · ");

/**
 * A lista de pessoas em dia. `state` é `{ q, rows, total, nextCursor, loading,
 * error }`. A linha abre a pessoa.
 */
export function peopleMarkup(state = {}) {
  const rows = list(state.rows);
  const searched = String(state.q || "").trim();
  const body = state.error && !rows.length ? failureMarkup(state.error, "people-retry")
    : state.loading && !rows.length ? waitMarkup()
      : !rows.length ? empty(searched ? "Ninguém com esse nome ou cidade." : "Ninguém em dia ainda.")
        : `<ul class="pn-list">${rows.map((person) => `<li><button class="pn-line pn-line--button" type="button" data-panel="open-person" data-id="${escapeText(person.id)}"><span class="pn-line-main"><b>${escapeText(personName(person))}</b><small>${escapeText(personFacts(person))}</small></span><span class="pn-line-side">${plural(person.surveys, "pesquisa", "pesquisas")}<small>${plural(person.duels, "duelo", "duelos")}${person.lastResponseAt ? ` · ${escapeText(whenLabel(person.lastResponseAt).slice(0, 10))}` : ""}</small></span></button></li>`).join("")}</ul>
          ${state.error ? failureMarkup(state.error, "people-more") : state.nextCursor ? `<button class="ps-btn ps-btn--ghost" type="button" data-panel="people-more"${state.loading ? " disabled" : ""}>${state.loading ? "Carregando…" : "Mostrar mais"}</button>` : ""}`;
  return `<form class="pn-search" data-panel="search" role="search">
      <label class="ps-flabel" for="pn-q">Buscar por nome ou cidade</label>
      <div class="pn-search-row"><input class="ps-input" id="pn-q" name="q" type="search" autocomplete="off" enterkeyhint="search" maxlength="60" value="${escapeText(state.q || "")}"><button class="ps-btn ps-btn--ghost" type="submit">Buscar</button></div>
    </form>
    <p class="pn-summary" role="status">${state.total === null || state.total === undefined ? "" : searched ? `${plural(state.total, "pessoa encontrada", "pessoas encontradas")}` : `${plural(state.total, "pessoa em dia", "pessoas em dia")}`}</p>
    ${body}`;
}

function duelMarkup(duel, labelOf) {
  const ids = list(duel.cardIds);
  const cards = ids.map((id) => (id === duel.chosenId ? `<b>${escapeText(labelOf(id))}</b>` : escapeText(labelOf(id)))).join(" × ");
  const notes = [duel.final ? "final" : "", duel.chosenId ? "" : "pulou", duel.superLike ? "superlike" : "", seconds(duel.ms)].filter(Boolean).join(" · ");
  return `<li><span>${cards}</span><small>${escapeText(notes)}</small></li>`;
}

/** O botão que fecha a pessoa e volta para de onde ela foi aberta. */
export const backMarkup = () => '<button class="ps-link pn-back" type="button" data-panel="back-to-people">‹ Voltar</button>';

/**
 * Uma pessoa em dia: o cabeçalho, a hora do aceite e, por pesquisa respondida,
 * a ordem dela, os duelos de cada lote na ordem em que apareceram e os toques
 * em sugestão. `labelerOf(survey)` devolve como chamar as cartas da pesquisa.
 */
export function personMarkup(detail, { labelerOf = () => (id) => String(id) } = {}) {
  const person = detail?.person || {};
  const surveys = list(detail?.surveys);
  const taps = list(detail?.taps);
  const facts = [
    ["Idade", ageLabel(person.ageRange)],
    ["Gênero", genderLabel(person.gender)],
    ["Estado", person.state || ""],
    ["Cidade", person.city || ""],
    ["Aceite", whenLabel(person.consentedAt)],
    ["Cadastro", whenLabel(person.registeredAt)],
    ["Pesquisas respondidas", count(person.surveys)],
    ["Duelos", count(person.duels)],
    ["Mediana por duelo", seconds(person.medianMs)],
    ["Última resposta", whenLabel(person.lastResponseAt) || "Ainda não respondeu"],
  ];
  return `${backMarkup()}
    <h2 class="pn-person-name" id="pn-person" tabindex="-1">${escapeText(personName(person))}</h2>
    <dl class="pn-facts">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeText(value)}</dd></div>`).join("")}</dl>
    ${surveys.length ? surveys.map((entry) => {
    const labelOf = labelerOf(entry.survey);
    return `<section class="pn-section pn-answered">${heading(entry.survey?.name || "Pesquisa")}
        <p class="pn-note">${escapeText(surveyKind(entry.survey))} · última resposta em ${escapeText(whenLabel(entry.lastResponseAt))}</p>
        <h3 class="pn-h3">A ordem desta pessoa</h3>
        ${list(entry.ranking).length ? `<ol class="pn-ranking">${list(entry.ranking).map((item) => `<li><span>${escapeText(labelOf(item.cardId))}</span><small>${plural(item.points, "ponto", "pontos")}</small></li>`).join("")}</ol>` : empty("Sem ordem: só pulou.")}
        ${list(entry.lots).map((lot) => `<h3 class="pn-h3">Lote ${count(lot.round)} · ${escapeText(whenLabel(lot.respondedAt))}</h3>
          ${list(lot.duels).length ? `<ol class="pn-duels">${list(lot.duels).map((duel) => duelMarkup(duel, labelOf)).join("")}</ol>` : empty("Sem duelos para mostrar.")}`).join("")}
      </section>`;
  }).join("") : `<section class="pn-section">${empty("Ainda não respondeu nenhuma pesquisa.")}</section>`}
    <section class="pn-section" aria-labelledby="pn-h-taps">${heading("Toques em sugestão", "pn-h-taps")}
      ${taps.length ? `<ul class="pn-list pn-list--plain">${taps.map((tap) => `<li class="pn-line"><span class="pn-line-main"><b>${escapeText(tap.to?.name || "")}</b><small>saindo de ${escapeText(tap.from?.name || "")}</small></span><span class="pn-line-side">${escapeText(whenLabel(tap.at))}</span></li>`).join("")}</ul>` : empty("Nenhum toque em sugestão.")}
    </section>`;
}

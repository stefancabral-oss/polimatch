// Painel interno dos dados (ICM 89, #381, decisão 0018), com a API simulada no
// navegador. O menu mostra "Painel" por uma marca no aparelho, que a entrada
// com Google grava (quando a resposta traz `panel: true`) ou apaga, e que a
// saída da conta apaga; o menu não pede nada ao servidor por causa do item.
// Sem permissão e sem a marca, `painel.html` mostra o aviso de página que não
// existe, tanto sem conta quanto com conta que não abre; com a marca, o aviso
// de que a permissão dura 12 horas. O servidor responde a quem não abre como o
// Express responde a uma rota que não existe: 404 em HTML, sem `code`. Com
// permissão: as quatro abas (Resumo, Pesquisas, Grupos, Pessoas), o recorte
// por estado numa pesquisa (com o aviso de quem ficou fora por recorte
// pequeno), a pessoa aberta pela lista, os grupos com nome só de quem está em
// dia, o cruzamento, a busca, o registro de acesso. A permissão que acaba no
// meio e a saída da conta tiram tudo da tela. Do painel, só a marca fica
// guardada no aparelho. Tudo em 360×640 e 390×844 sem rolar para o lado.
//
// As contas do servidor simulado são as do servidor de verdade
// (shared/panel-analysis.js). As pessoas são
// inventadas: nomes genéricos, nenhum e-mail, nenhum CPF.
// `POLIMATCH_E2E_SHOTS=<pasta>` grava as capturas (só no Chromium).
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium, webkit } from "playwright";
import { cityKey } from "../../shared/city-search.js";
import { PHOTO_SURVEYS, photoSurveyById } from "../../shared/photo-survey.js";
import { createdPhotoSurvey } from "../../shared/social.js";
import {
  againstCurrent,
  firstChoiceCrossing,
  firstChoiceGroups,
  lotScreens,
  lotTotals,
  median,
  personRanking,
  surveyReading,
} from "../../shared/panel-analysis.js";
import CLOTHES from "../src/clothes-cards.json" with { type: "json" };

const browserName = process.env.POLIMATCH_E2E_BROWSER || "chromium";
const appUrl = process.env.POLIMATCH_E2E_URL || "http://127.0.0.1:4173/";
const browserType = { chromium, webkit }[browserName];
if (!browserType) throw new Error(`Navegador não suportado: ${browserName}`);
const shotsDir = process.env.POLIMATCH_E2E_SHOTS || "";
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const IDENTITY_KEY = "polimatch:v3:recovery-key";
// A marca do painel: uma chave própria, com valor fixo, ao lado da sessão.
const PANEL_MARK_KEY = "polimatch:v3:panel-mark";
const PANEL_MARK_VALUE = "1";
// O Google de mentira: um botão que entrega uma credencial de teste.
const GOOGLE_SCRIPT = `window.google={accounts:{id:{initialize(options){window.__e2eGoogle=options.callback},renderButton(element){const button=document.createElement('button');button.type='button';button.id='e2e-google';button.textContent='Continuar com Google';button.addEventListener('click',()=>window.__e2eGoogle({credential:'credencial-de-teste'}));element.replaceChildren(button)}}}};`;
const sessionKey = (letter) => `pms_${letter.repeat(43)}`;
const OWNER = sessionKey("p");
const COMMON = sessionKey("c");
const at = (path) => new URL(path, appUrl).href;
const PANEL_URL = at("painel.html");
const HOW_URL = at("como-funciona.html");

// --- O mundo de teste ---------------------------------------------------------

const NOW = new Date("2026-12-05T15:00:00.000Z");
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const ago = (milliseconds) => NOW.getTime() - milliseconds;
const iso = (milliseconds) => new Date(milliseconds).toISOString();
const uuid = (number) => `${String(number).padStart(8, "0")}-0000-4000-8000-${String(number).padStart(12, "0")}`;
const SP_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
const dayKey = (milliseconds) => SP_DAY.format(new Date(milliseconds));

const CLOTHES_SURVEY = photoSurveyById("roupas-demo-01");
const [C0, C1, C2, C3, C4, C5, C6, C7] = CLOTHES_SURVEY.cardIds;
const clothesName = (id) => CLOTHES.find((card) => card.id === id).name;
const CREATED_ID = uuid(900);
const PHOTOS = [uuid(901), uuid(902), uuid(903), uuid(904)];
const [F1, F2, F3, F4] = PHOTOS;
const CREATED_TITLE = "Qual destas capas?";

const person = (number, name, rest = {}) => ({
  id: uuid(number), name, handle: null, registered: true, current: true, ageRange: "25-34", gender: "mulher", state: "SP", cityCode: 3550308, city: "São Paulo",
  consentedAt: ago(2 * DAY), registeredAt: ago(20 * DAY), ...rest,
});
// Paula é a conta que abre o painel. Davi está no aceite antigo (sem cidade) e
// Gil não fez o cadastro: os dois contam e nunca aparecem com nome. Nos
// recortes e no perfil dos grupos, sozinhos no valor deles, ficam fora das
// linhas e viram só um número (recorte pequeno).
const PAULA = person(1, "Paula", { ageRange: "35-44" });
const ANA = person(2, "Ana", { handle: "ana_fotos", registeredAt: ago(19 * DAY) });
const BRUNO = person(3, "Bruno", { ageRange: "35-44", gender: "homem", cityCode: 3509502, city: "Campinas", registeredAt: ago(18 * DAY) });
const CARLA = person(4, "Carla", { state: "RJ", cityCode: 3304557, city: "Rio de Janeiro", registeredAt: ago(17 * DAY) });
const EVA = person(5, "Eva", { ageRange: "16-24", state: "MG", cityCode: 3106200, city: "Belo Horizonte", registeredAt: ago(16 * DAY) });
const FABI = person(6, "Fabi", { ageRange: "45-59", registeredAt: ago(15 * DAY) });
const HUGO = person(7, "Hugo", { ageRange: "60+", gender: "homem", state: "RJ", cityCode: 3303302, city: "Niterói", registeredAt: ago(14 * DAY) });
const DAVI = person(8, "Davi", { current: false, ageRange: "35-44", gender: "homem", state: "MG", cityCode: null, city: null, registeredAt: ago(25 * DAY) });
const GIL = person(9, "Gil", { registered: false, current: false, ageRange: null, gender: null, state: null, cityCode: null, city: null, consentedAt: null, registeredAt: null });
const HIDDEN_NAMES = [DAVI.name, GIL.name];
// Pessoas em dia que ainda não responderam, para a lista ter mais de uma página.
const EXTRAS = Array.from({ length: 55 }, (_, index) => person(100 + index, `Pessoa ${String(index + 1).padStart(2, "0")}`, {
  cityCode: 3509502, city: "Campinas", registeredAt: ago(DAY + index * MINUTE), consentedAt: ago(DAY + index * MINUTE),
}));
const PROFILES = new Map([PAULA, ANA, BRUNO, CARLA, EVA, FABI, HUGO, DAVI, GIL, ...EXTRAS].map((profile) => [profile.id, profile]));

const lot = (round, respondedAt, pairs, pickIds, superId, duelMs = []) => ({ round, respondedAt, shownIds: pairs.flat(), pickIds, championId: "", superIds: superId ? [superId] : [], duelMs });
// Na pesquisa de roupas todos viram as mesmas três duplas no primeiro lote.
const SAME = [[C0, C1], [C2, C3], [C4, C5]];
const CLOTHES_PEOPLE = [
  { id: ANA.id, lots: [lot(1, ago(3 * 60 * MINUTE), SAME, [C0, C2, C4], C0, [1200, 2500, 900]), lot(2, ago(20 * MINUTE), [[C0, C2], [C6, C7]], [C0, C6], C0, [800, 1500])] },
  { id: BRUNO.id, lots: [lot(1, ago(170 * MINUTE), SAME, [C0, C3, C4], C0, [3000, 4100, 1000])] },
  { id: CARLA.id, lots: [lot(1, ago(160 * MINUTE), SAME, [C1, C2, C4], C1, [2000, 6000, 1100])] },
  { id: EVA.id, lots: [lot(1, ago(150 * MINUTE), SAME, [C0, C2, C5], C5, [1800, 2200, 4000])] },
  // Fabi pulou um duelo e respondeu pelo aplicativo de antes, sem tempo.
  { id: FABI.id, lots: [lot(1, ago(26 * 60 * MINUTE), SAME, [C0, C3, ""], C0)] },
  { id: HUGO.id, lots: [lot(1, ago(27 * 60 * MINUTE), SAME, [C1, C2, C4], C4, [5000, 7000, 1300])] },
  { id: DAVI.id, lots: [lot(1, ago(140 * MINUTE), SAME, [C0, C2, C4], C0, [1500, 3500, 950])] },
  { id: GIL.id, lots: [lot(1, ago(130 * MINUTE), SAME, [C1, C3, C5], C1)] },
];
const CAPAS = [[F1, F2], [F3, F4]];
const CREATED_PEOPLE = [
  { id: ANA.id, lots: [lot(1, ago(10 * MINUTE), CAPAS, [F1, F3], F1, [1000, 1400])] },
  { id: BRUNO.id, lots: [lot(1, ago(60 * MINUTE), CAPAS, [F1, F4], F4, [2100, 900])] },
  { id: CARLA.id, lots: [lot(1, ago(50 * MINUTE), CAPAS, [F2, F3], F2, [1700, 1600])] },
  { id: EVA.id, lots: [lot(1, ago(40 * MINUTE), CAPAS, [F1, F3], F3, [2600, 3000])] },
];
const TAPS = [{ personId: ANA.id, from: CLOTHES_SURVEY.id, to: CREATED_ID, at: ago(15 * MINUTE) }];

// As pesquisas, como o servidor as descreve.
const CATALOG = new Map(PHOTO_SURVEYS.map((survey) => [survey.id, { id: survey.id, kind: "site", name: survey.question, theme: survey.subject, status: null, definition: survey, cardIds: [...survey.cardIds] }]));
CATALOG.set(CREATED_ID, { id: CREATED_ID, kind: "created", name: CREATED_TITLE, theme: null, status: "active", definition: createdPhotoSurvey({ id: CREATED_ID, title: CREATED_TITLE, photoIds: PHOTOS }), cardIds: [...PHOTOS] });
const ANSWERS = new Map([[CLOTHES_SURVEY.id, CLOTHES_PEOPLE], [CREATED_ID, CREATED_PEOPLE]]);
const summaryOf = (entry) => ({ id: entry.id, name: entry.name, kind: entry.kind, theme: entry.theme, status: entry.status });
const detailOf = (entry) => ({ ...summaryOf(entry), cardIds: entry.cardIds });
const profileOf = (id) => PROFILES.get(id);
const isCurrent = (id) => PROFILES.get(id)?.current === true;
const named = (profile) => ({ id: profile.id, name: profile.name, handle: profile.handle });

// O que as respostas somam por pessoa em dia.
const STATS = new Map();
for (const [surveyId, people] of ANSWERS) {
  for (const answered of people) {
    if (!isCurrent(answered.id)) continue;
    if (!STATS.has(answered.id)) STATS.set(answered.id, { surveys: new Set(), duels: 0, times: [], last: 0 });
    const entry = STATS.get(answered.id);
    entry.surveys.add(surveyId);
    for (const item of answered.lots) {
      const totals = lotTotals(CATALOG.get(surveyId).definition, item);
      entry.duels += totals.duels;
      entry.times.push(...totals.times);
      entry.last = Math.max(entry.last, item.respondedAt);
    }
  }
}
const headerOf = (profile) => {
  const stats = STATS.get(profile.id);
  return {
    id: profile.id, name: profile.name, handle: profile.handle, ageRange: profile.ageRange, gender: profile.gender, state: profile.state, city: profile.city,
    surveys: stats ? stats.surveys.size : 0, duels: stats ? stats.duels : 0, medianMs: stats ? median(stats.times) : null, lastResponseAt: stats?.last ? iso(stats.last) : null,
  };
};
const CURRENT_PEOPLE = [...PROFILES.values()].filter((profile) => profile.current)
  .map((profile) => ({ profile, last: STATS.get(profile.id)?.last || 0 }))
  .sort((left, right) => right.last - left.last || right.profile.registeredAt - left.profile.registeredAt || (left.profile.id < right.profile.id ? -1 : 1));
const PAGE = 50;

function overviewOf() {
  const days = new Map();
  for (let back = 0; back < 14; back += 1) {
    const key = dayKey(ago(back * DAY));
    days.set(key, { day: key, registrations: 0, people: new Set(), lots: 0 });
  }
  let registrations = 0;
  let current = 0;
  for (const profile of PROFILES.values()) {
    if (!profile.registered) continue;
    registrations += 1;
    if (profile.current) current += 1;
    const bucket = days.get(dayKey(profile.registeredAt));
    if (bucket) bucket.registrations += 1;
  }
  const respondents = new Set();
  let lots = 0;
  let duels = 0;
  const rows = new Map();
  for (const [surveyId, people] of ANSWERS) {
    const entry = CATALOG.get(surveyId);
    let surveyLots = 0;
    let surveyDuels = 0;
    for (const answered of people) {
      respondents.add(answered.id);
      for (const item of answered.lots) {
        surveyLots += 1;
        surveyDuels += lotTotals(entry.definition, item).duels;
        const bucket = days.get(dayKey(item.respondedAt));
        if (bucket) {
          bucket.lots += 1;
          bucket.people.add(answered.id);
        }
      }
    }
    lots += surveyLots;
    duels += surveyDuels;
    rows.set(surveyId, { ...summaryOf(entry), people: people.length, lots: surveyLots, duels: surveyDuels });
  }
  return {
    generatedAt: NOW.toISOString(),
    totals: { accounts: PROFILES.size, registrations, currentRegistrations: current, oldConsentRegistrations: registrations - current, respondents: respondents.size, lots, duels, suggestionTaps: TAPS.length },
    surveys: [
      ...PHOTO_SURVEYS.map((survey) => rows.get(survey.id) || { ...summaryOf(CATALOG.get(survey.id)), people: 0, lots: 0, duels: 0 }),
      ...[...rows.values()].filter((row) => row.kind !== "site"),
    ],
    days: [...days.values()].map((bucket) => ({ day: bucket.day, registrations: bucket.registrations, people: bucket.people.size, lots: bucket.lots })),
  };
}
const OVERVIEW = overviewOf();

function surveyOf(surveyId) {
  const entry = CATALOG.get(surveyId);
  const reading = surveyReading(entry.definition, ANSWERS.get(surveyId) || [], profileOf);
  const city = reading.cuts.city.map((row) => {
    const found = row.key ? [...PROFILES.values()].find((profile) => String(profile.cityCode) === row.key) : null;
    return { ...row, name: found?.city || null, state: found?.state || null };
  });
  return { survey: detailOf(entry), ...reading, cuts: { ...reading.cuts, city } };
}

function groupsOf(surveyId) {
  const entry = CATALOG.get(surveyId);
  const people = ANSWERS.get(surveyId) || [];
  const groups = firstChoiceGroups(entry.definition, people, profileOf).map(({ memberIds, ...group }) => {
    const members = memberIds.filter(isCurrent);
    return { ...group, names: members.map((id) => named(PROFILES.get(id))), named: members.length, unnamed: memberIds.length - members.length };
  });
  const rows = againstCurrent(entry.definition, people);
  const listed = rows.filter((row) => isCurrent(row.id));
  return {
    survey: detailOf(entry),
    people: people.length,
    groups,
    againstCurrent: { rows: listed.map((row) => ({ ...named(PROFILES.get(row.id)), compared: row.compared, withMajority: row.withMajority, share: row.share })), named: listed.length, unnamed: rows.length - listed.length },
  };
}

function crossingOf(a, b) {
  const first = CATALOG.get(a);
  const second = CATALOG.get(b);
  return { a: detailOf(first), b: detailOf(second), ...firstChoiceCrossing(first.definition, ANSWERS.get(a) || [], second.definition, ANSWERS.get(b) || []) };
}

function peopleOf(q, cursor) {
  const wanted = cityKey(q || "");
  const rows = CURRENT_PEOPLE.filter(({ profile }) => !wanted || cityKey(profile.name).includes(wanted) || cityKey(profile.city || "").includes(wanted) || (profile.handle || "").includes(wanted));
  const from = cursor ? rows.findIndex(({ profile }) => profile.id === cursor.split(".")[2]) + 1 : 0;
  const page = rows.slice(from, from + PAGE);
  const lastRow = page[page.length - 1];
  return {
    people: page.map(({ profile }) => headerOf(profile)),
    total: rows.length,
    nextCursor: from + PAGE < rows.length ? `${lastRow.last}.${lastRow.profile.registeredAt}.${lastRow.profile.id}` : null,
  };
}

function personOf(id) {
  const profile = PROFILES.get(id);
  if (!profile?.current) return null;
  const surveys = [];
  for (const [surveyId, people] of ANSWERS) {
    const answered = people.find((entry) => entry.id === id);
    if (!answered) continue;
    const entry = CATALOG.get(surveyId);
    surveys.push({
      survey: detailOf(entry),
      lastResponseAt: iso(answered.lots[answered.lots.length - 1].respondedAt),
      ranking: personRanking(entry.definition, answered).map(({ cardId, points }) => ({ cardId, points })),
      lots: answered.lots.map((item) => ({ round: item.round, respondedAt: iso(item.respondedAt), duels: lotScreens(entry.definition, item) })),
    });
  }
  surveys.sort((left, right) => (left.lastResponseAt < right.lastResponseAt ? 1 : -1));
  return {
    person: { ...headerOf(profile), consentedAt: iso(profile.consentedAt), registeredAt: iso(profile.registeredAt) },
    surveys,
    taps: TAPS.filter((tap) => tap.personId === id).map((tap) => ({ from: summaryOf(CATALOG.get(tap.from)), to: summaryOf(CATALOG.get(tap.to)), at: iso(tap.at) })),
  };
}

// --- API simulada ------------------------------------------------------------

// A resposta do Express a uma rota que não existe: uma página, sem `code`.
const expressNotFound = (route, method, pathname) => route.fulfill({
  status: 404,
  headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'", "X-Content-Type-Options": "nosniff" },
  body: `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Error</title>\n</head>\n<body>\n<pre>Cannot ${method} ${pathname}</pre>\n</body>\n</html>\n`,
});

const UUID_FORMAT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INVALID_TARGET = "invalido";
// O alvo do registro de acesso, como o servidor de verdade o guarda: só no formato certo.
const surveyTarget = (id) => (CATALOG.has(id) || UUID_FORMAT.test(id) ? id : null);
const targetOf = (...parts) => (parts.every((part) => part !== null) ? parts.join(",") : INVALID_TARGET);

/**
 * O servidor em memória. `open` diz se a sessão de Paula abre o painel agora
 * (a marca de 12 horas da sessão); `old` simula o servidor de antes do painel:
 * nem as rotas, nem o campo `panel` na entrada. `signInAs` diz de quem é a
 * credencial de teste que o Google de mentira entrega ("owner" ou "common").
 * A leitura do perfil da conta nunca leva `panel`.
 */
function createServer({ open = true, old = false, signInAs = "owner" } = {}) {
  const server = { open, old, signInAs, requests: [], access: [], sessions: new Set([OWNER, COMMON]) };
  server.calls = (pattern, method = "GET") => server.requests.filter((request) => request.method === method && pattern.test(request.pathname));
  const opens = (key) => !server.old && server.open && key === OWNER && server.sessions.has(key);
  server.handler = async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const { pathname } = url;
    const method = request.method();
    const key = (request.headers().authorization || "").replace(/^Bearer /, "");
    server.requests.push({ method, pathname, search: url.search, key });
    const json = (status, body) => route.fulfill({ status, json: body, headers: { "Cache-Control": "no-store" } });
    if (method === "GET" && pathname === "/api/me/profile") {
      if (!server.sessions.has(key)) return json(401, { error: "sessão inválida", code: "INVALID_SESSION" });
      return json(200, { enabled: false, handle: null, registered: true, surveys: [] });
    }
    if (method === "POST" && pathname === "/api/auth/google") {
      const owner = server.signInAs === "owner";
      const sessionToken = owner ? OWNER : COMMON;
      server.sessions.add(sessionToken);
      const body = { sessionToken, account: { displayName: owner ? PAULA.name : "Caio", avatarUrl: "" }, player: {}, merge: null };
      // Só a sessão que nasce abrindo o painel leva o campo; senão ele não vem.
      return json(200, opens(sessionToken) ? { ...body, panel: true } : body);
    }
    if (method === "POST" && pathname === "/api/auth/logout") {
      server.sessions.delete(key);
      return route.fulfill({ status: 204, body: "" });
    }
    if (method !== "GET" || !pathname.startsWith("/api/panel/") || !opens(key)) return expressNotFound(route, method, pathname);
    const read = (routeName, target, build) => {
      server.access.unshift({ at: iso(NOW.getTime() + server.access.length * 1000), route: routeName, target, reader: PAULA.name });
      const body = build();
      return body?.status ? json(body.status, body.body) : json(200, body);
    };
    const refuse = (status, code) => ({ status, body: { error: "recusado", code } });
    const survey = /^\/api\/panel\/surveys\/([^/]+)(\/groups)?$/.exec(pathname);
    const one = /^\/api\/panel\/people\/([^/]+)$/.exec(pathname);
    if (pathname === "/api/panel/overview") return read("/api/panel/overview", "", () => OVERVIEW);
    if (survey) {
      const id = decodeURIComponent(survey[1]);
      return read(survey[2] ? "/api/panel/surveys/:surveyId/groups" : "/api/panel/surveys/:surveyId", targetOf(surveyTarget(id)), () => (!CATALOG.has(id) ? refuse(404, "PANEL_SURVEY_NOT_FOUND") : survey[2] ? groupsOf(id) : surveyOf(id)));
    }
    if (pathname === "/api/panel/crossings") {
      const a = url.searchParams.get("a") || "";
      const b = url.searchParams.get("b") || "";
      return read("/api/panel/crossings", targetOf(surveyTarget(a), surveyTarget(b)), () => (!CATALOG.has(a) || !CATALOG.has(b) ? refuse(404, "PANEL_SURVEY_NOT_FOUND") : a === b ? refuse(400, "PANEL_CROSSING_INVALID") : crossingOf(a, b)));
    }
    if (pathname === "/api/panel/people") return read("/api/panel/people", "", () => peopleOf(url.searchParams.get("q"), url.searchParams.get("cursor")));
    if (one) {
      const id = decodeURIComponent(one[1]);
      return read("/api/panel/people/:id", targetOf(UUID_FORMAT.test(id) ? id : null), () => personOf(id) || refuse(404, "PANEL_PERSON_NOT_FOUND"));
    }
    if (pathname === "/api/panel/access") return read("/api/panel/access", "", () => ({ events: server.access.slice(0, 100) }));
    return expressNotFound(route, method, pathname);
  };
  return server;
}

// --- Navegador ---------------------------------------------------------------

const browser = await browserType.launch();
const contexts = [];
const pageErrors = [];

/**
 * Um aparelho. `key` é a sessão que já está nele; `mark`, se ele tem a marca
 * do painel (a conta entrou com Google ali e a resposta trouxe `panel: true`).
 */
async function newContext(server, { key, mark = false, width = 390, height = 844 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
  contexts.push(context);
  // A sessão e a marca são postas no aparelho uma vez; depois vale o que a página fizer (entrar, sair).
  if (key || mark) {
    await context.addInitScript(([identityKey, identity, markKey, markValue]) => {
      if (!sessionStorage.getItem("e2e-semeado")) {
        if (identity) localStorage.setItem(identityKey, identity);
        if (markValue) localStorage.setItem(markKey, markValue);
        sessionStorage.setItem("e2e-semeado", "1");
      }
    }, [IDENTITY_KEY, key || "", PANEL_MARK_KEY, mark ? PANEL_MARK_VALUE : ""]);
  }
  await context.route("https://accounts.google.com/gsi/client", (route) => route.fulfill({ contentType: "application/javascript", body: GOOGLE_SCRIPT }));
  await context.route("**/api/**", server.handler);
  return context;
}

async function open(context, url = PANEL_URL) {
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(`${currentScenario} (${page.url()}): ${error.message}`));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  return page;
}

const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const mainText = (page) => page.locator("#pn-main").innerText();
const title = (page) => page.locator("#ps-title");
const menu = (page) => page.locator("dialog.pm-menu");
const openMenu = async (page) => {
  await page.locator('[data-action="menu"]').click();
  await menu(page).locator('[data-menu="close"]').waitFor();
};
const closeMenu = async (page) => {
  await menu(page).locator('[data-menu="close"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog.pm-menu").hasAttribute("open"));
};
const panelLink = (page) => menu(page).locator('a[href="./painel.html"]');
/** Espera uma condição do lado do teste (o servidor simulado), sem depender da ordem dos eventos. */
async function until(check, message, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Não aconteceu a tempo: ${message}`);
}
const PROFILE_READ = /^\/api\/me\/profile$/;
const stored = (page, name) => page.evaluate((key) => localStorage.getItem(key), name);
/** Entra com o Google de mentira pelo menu aberto e espera a entrada terminar. */
async function signInByMenu(page, server) {
  const before = server.calls(/^\/api\/auth\/google$/, "POST").length;
  await menu(page).locator("#e2e-google").click();
  await until(() => server.calls(/^\/api\/auth\/google$/, "POST").length > before, "a entrada com Google");
  await menu(page).locator('[data-menu="signout"]').waitFor();
}
/** Sai da conta pelo menu aberto e espera a saída terminar. */
async function signOutByMenu(page, server) {
  const before = server.calls(/^\/api\/auth\/logout$/, "POST").length;
  await menu(page).locator('[data-menu="signout"]').click();
  await until(() => server.calls(/^\/api\/auth\/logout$/, "POST").length > before, "a saída da conta");
  await page.waitForFunction((key) => localStorage.getItem(key) === null, IDENTITY_KEY);
}
const tab = (page, name) => page.locator(`.pn-tab[data-tab="${name}"]`);
const selectedTab = (page) => page.locator('.pn-tab[aria-selected="true"]').innerText();
const showTab = async (page, name) => {
  await tab(page, name).click();
  await page.waitForFunction((wanted) => document.querySelector('.pn-tab[aria-selected="true"]')?.dataset.tab === wanted, name);
};
/** A aba à vista terminou de carregar: nenhum aviso de espera na tela. */
const settled = (page) => page.waitForFunction(() => document.querySelector("#pn-body") && !document.querySelector("#pn-body .pn-wait"), null, { timeout: 15000 });
const ready = async (page) => {
  await page.locator(".pn-tabs").waitFor();
  await settled(page);
};
const notFound = (page) => page.waitForFunction(() => document.querySelector("#ps-title")?.textContent === "Página não encontrada.", null, { timeout: 15000 });
const NOT_FOUND_TEXT = "Página não encontrada.\nConfira o endereço.\nIr para o início";
const expired = (page) => page.waitForFunction(() => document.querySelector("#ps-title")?.textContent === "A permissão do painel dura 12 horas.", null, { timeout: 15000 });
const EXPIRED_TEXT = "A permissão do painel dura 12 horas.\nSaia da conta e entre com Google de novo.\nIr para o início";
const HELD_ONE = "1 sem o aceite novo fica fora: menos de 5 no mesmo recorte.";
const HELD_TWO = "2 sem o aceite novo ficam fora: menos de 5 no mesmo recorte.";
const normalized = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean).join("\n");
/** O texto das linhas de uma lista, uma por item. */
const lines = (page, selector) => page.locator(selector).evaluateAll((nodes) => nodes.map((node) => node.innerText.replace(/\s+/g, " ").trim()));
/** O que o aparelho guarda: as chaves do armazenamento, os cookies e os caches. */
const deviceState = (page) => page.evaluate(async () => ({
  local: Object.keys(localStorage).sort(),
  session: Object.keys(sessionStorage).sort(),
  cookies: document.cookie,
  caches: "caches" in window ? await caches.keys() : [],
  stored: JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]),
}));
/** Grava uma captura da tela, quando pedida (só no Chromium). */
const shot = async (page, name, { fullPage = false } = {}) => {
  if (!shotsDir || browserName !== "chromium") return;
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${shotsDir}/${name}.png`, fullPage });
};

const results = [];
const only = process.env.CI ? "" : process.env.POLIMATCH_E2E_ONLY || "";
let currentScenario = "";
async function scenario(name, run) {
  currentScenario = name;
  if (only && !name.includes(only)) return;
  const opened = contexts.length;
  try {
    await run();
  } finally {
    const done = contexts.splice(opened);
    await Promise.all(done.map((context) => context.close().catch(() => {})));
  }
  results.push(name);
  console.log(`ok - ${name}`);
}

/** Abre a pesquisa de roupas pela lista do Resumo: vai para a aba Pesquisas. */
async function openClothes(page) {
  await page.locator(`[data-panel="open-survey"][data-id="${CLOTHES_SURVEY.id}"]`).click();
  await page.locator(".pn-bars").waitFor();
}

try {
  await scenario("sem conta: o menu não tem Painel e a página mostra o aviso de página que não existe", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { width: 360, height: 640 }), HOW_URL);
    await openMenu(page);
    assert.equal(await panelLink(page).count(), 0);
    assert.equal(await menu(page).getByText("Painel", { exact: true }).count(), 0);
    await closeMenu(page);
    await page.goto(PANEL_URL, { waitUntil: "domcontentloaded" });
    await notFound(page);
    assert.equal(normalized(await mainText(page)), NOT_FOUND_TEXT);
    assert.equal(await page.title(), "Página não encontrada — PoliMatch");
    assert.equal(await page.locator("#pn-main a.ps-btn").getAttribute("href"), "./");
    assert.equal(await page.locator(".pn-tabs, .pn-tab, #pn-body").count(), 0, "sem abas");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "ps-title", "o foco vai para o aviso");
    assert.equal(await noSideScroll(page), true);
    await openMenu(page);
    assert.equal(await panelLink(page).count(), 0);
    // Sem conta Google não há o que perguntar: nenhum pedido ao servidor.
    assert.deepEqual(server.requests, []);
    // O link do aviso leva ao início.
    await closeMenu(page);
    await page.locator("#pn-main a.ps-btn").click();
    await page.waitForURL(at("./"));

    // Uma marca que sobrou num aparelho sem conta não muda nada: sem item, o
    // mesmo aviso de página que não existe e nenhum pedido.
    const stale = createServer();
    const other = await open(await newContext(stale, { mark: true, width: 360, height: 640 }), HOW_URL);
    await openMenu(other);
    assert.equal(await panelLink(other).count(), 0);
    await closeMenu(other);
    await other.goto(PANEL_URL, { waitUntil: "domcontentloaded" });
    await notFound(other);
    assert.equal(normalized(await mainText(other)), NOT_FOUND_TEXT);
    assert.deepEqual(stale.requests, []);
  });

  await scenario("conta Google sem a marca: sem Painel no menu e sem pedido nenhum por causa dele; a página mostra o aviso de página que não existe", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: COMMON, width: 360, height: 640 }), HOW_URL);
    await openMenu(page);
    assert.equal(await menu(page).locator('a[href="./meu-perfil.html"]').count(), 1, "é uma conta Google");
    assert.equal(await panelLink(page).count(), 0);
    // Abrir e fechar o menu não pede nada ao servidor: nem o perfil, nem o painel.
    await closeMenu(page);
    await openMenu(page);
    await page.waitForTimeout(200);
    assert.equal(await panelLink(page).count(), 0);
    assert.deepEqual(server.requests, [], "o menu não faz pedido nenhum");
    await closeMenu(page);

    await page.goto(PANEL_URL, { waitUntil: "domcontentloaded" });
    await notFound(page);
    assert.equal(normalized(await mainText(page)), NOT_FOUND_TEXT, "o mesmo aviso de quem não tem conta");
    assert.equal(await page.title(), "Página não encontrada — PoliMatch");
    assert.equal(await page.locator(".pn-tabs, .pn-tab, #pn-body").count(), 0);
    // A página só pediu o resumo, e o servidor respondeu como a uma rota que não existe.
    assert.deepEqual(server.requests.map((request) => `${request.method} ${request.pathname}`), ["GET /api/panel/overview"]);
    assert.equal(await noSideScroll(page), true);
    // O menu desta página também não mostra o item, e não pede nada.
    await openMenu(page);
    await page.waitForTimeout(150);
    assert.equal(await panelLink(page).count(), 0);
    assert.equal(server.requests.length, 1);
    assert.equal(server.calls(PROFILE_READ).length, 0);
    // A conta continua no aparelho, e a página não grava a marca.
    assert.equal(await stored(page, IDENTITY_KEY), COMMON);
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
  });

  await scenario("a marca não abre nada e a falta dela não fecha: quem decide é o servidor", async () => {
    // Sessão que abre, num aparelho sem a marca (o armazenamento foi limpo, por
    // exemplo): o menu não mostra o item, mas o endereço abre o painel.
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, width: 360, height: 640 }), HOW_URL);
    await openMenu(page);
    assert.equal(await panelLink(page).count(), 0);
    assert.deepEqual(server.requests, []);
    await closeMenu(page);
    await page.goto(PANEL_URL, { waitUntil: "domcontentloaded" });
    await ready(page);
    assert.deepEqual(await page.locator(".pn-tab").allInnerTexts(), ["Resumo", "Pesquisas", "Grupos", "Pessoas"]);
    // A página lê a marca e não grava: o menu continua sem o item.
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
    await openMenu(page);
    assert.equal(await panelLink(page).count(), 0);

    // Conta que não abre, num aparelho com a marca posta à mão: o menu mostra o
    // item, e o servidor continua respondendo como a uma rota que não existe.
    const closed = createServer();
    const forged = await open(await newContext(closed, { key: COMMON, mark: true, width: 360, height: 640 }), HOW_URL);
    await openMenu(forged);
    await panelLink(forged).waitFor();
    assert.deepEqual(closed.requests, []);
    await panelLink(forged).click();
    await forged.waitForURL(PANEL_URL);
    await expired(forged);
    assert.equal(await forged.locator(".pn-tabs, .pn-tab, #pn-body").count(), 0, "nada do painel aparece");
    assert.deepEqual(closed.requests.map((request) => `${request.method} ${request.pathname}`), ["GET /api/panel/overview"]);
  });

  await scenario("entrada com Google: a resposta com panel: true grava a marca e o item aparece na hora; outra entrada apaga", async () => {
    const server = createServer({ signInAs: "owner" });
    const page = await open(await newContext(server, { width: 360, height: 640 }), HOW_URL);
    await openMenu(page);
    assert.equal(await panelLink(page).count(), 0);
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
    await signInByMenu(page, server);
    // A marca é uma chave com valor fixo: sem nome, sem sessão, sem data.
    await panelLink(page).waitFor();
    assert.equal(await stored(page, PANEL_MARK_KEY), PANEL_MARK_VALUE);
    assert.equal(await stored(page, IDENTITY_KEY), OWNER);
    const items = await menu(page).locator("a.pm-item").evaluateAll((links) => links.map((link) => link.querySelector("span").textContent));
    assert.deepEqual(items.slice(PHOTO_SURVEYS.length), ["Início", "Meu perfil", "Editar perfil", "Painel", "Como funciona", "Créditos das fotos"]);
    // Por causa do item, só a entrada foi ao servidor.
    assert.deepEqual(server.requests.map((request) => `${request.method} ${request.pathname}`), ["POST /api/auth/google"]);
    // A marca fica entre uma página e outra, sem pedido novo.
    await page.reload({ waitUntil: "domcontentloaded" });
    await openMenu(page);
    await panelLink(page).waitFor();
    assert.equal(server.requests.length, 1);

    // Sair apaga a marca junto com a sessão.
    await signOutByMenu(page, server);
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
    assert.equal(await panelLink(page).count(), 0);

    // Outra conta entra no mesmo aparelho: a resposta não traz o campo, sem marca e sem item.
    server.signInAs = "common";
    await signInByMenu(page, server);
    assert.equal(await stored(page, IDENTITY_KEY), COMMON);
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
    assert.equal(await panelLink(page).count(), 0);

    // Uma marca que sobrou no aparelho é apagada pela entrada que não traz o campo.
    const leftover = createServer({ signInAs: "common" });
    const other = await open(await newContext(leftover, { mark: true, width: 360, height: 640 }), HOW_URL);
    assert.equal(await stored(other, PANEL_MARK_KEY), PANEL_MARK_VALUE);
    await openMenu(other);
    await signInByMenu(other, leftover);
    assert.equal(await stored(other, PANEL_MARK_KEY), null);
    assert.equal(await panelLink(other).count(), 0);
  });

  await scenario("aplicativo novo com o servidor de antes: a marca nunca é gravada, sem item, e a página mostra o aviso de página que não existe", async () => {
    // O servidor de antes não manda o campo na entrada nem tem as rotas, nem para a conta da lista.
    const old = createServer({ old: true, signInAs: "owner" });
    const page = await open(await newContext(old, { width: 360, height: 640 }), HOW_URL);
    await openMenu(page);
    await signInByMenu(page, old);
    assert.equal(await stored(page, IDENTITY_KEY), OWNER);
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
    assert.equal(await panelLink(page).count(), 0);
    await closeMenu(page);
    await page.goto(PANEL_URL, { waitUntil: "domcontentloaded" });
    await notFound(page);
    assert.equal(normalized(await mainText(page)), NOT_FOUND_TEXT);
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
    assert.equal(old.calls(PROFILE_READ).length, 0);
  });

  await scenario("com a marca e a sessão que abre: o menu mostra Painel depois de Editar perfil, sem pedido ao servidor, e leva à página, que abre no Resumo", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }), HOW_URL);
    await openMenu(page);
    await panelLink(page).waitFor();
    assert.deepEqual(server.requests, [], "o item aparece pela marca, sem pedido nenhum");
    const items = await menu(page).locator("a.pm-item").evaluateAll((links) => links.map((link) => link.querySelector("span").textContent));
    assert.deepEqual(items.slice(PHOTO_SURVEYS.length), ["Início", "Meu perfil", "Editar perfil", "Painel", "Como funciona", "Créditos das fotos"]);
    await panelLink(page).click();
    await page.waitForURL(PANEL_URL);
    await ready(page);
    assert.equal(await page.title(), "Painel — PoliMatch");
    assert.equal(await title(page).innerText(), "Painel");
    assert.deepEqual(await page.locator(".pn-tab").allInnerTexts(), ["Resumo", "Pesquisas", "Grupos", "Pessoas"]);
    assert.equal(await selectedTab(page), "Resumo");
    assert.equal(await page.locator(".pn-tabs").getAttribute("role"), "tablist");
    assert.equal(await page.locator("#pn-body").getAttribute("role"), "tabpanel");

    // Os totais, na ordem do contrato.
    const totals = await page.locator(".pn-stats > div").evaluateAll((nodes) => nodes.map((node) => [node.querySelector("dt").textContent, node.querySelector("dd").textContent]));
    const expected = OVERVIEW.totals;
    assert.deepEqual(totals, [
      ["Contas", String(expected.accounts)], ["Cadastros", String(expected.registrations)], ["Cadastros em dia", String(expected.currentRegistrations)],
      ["No aceite antigo", String(expected.oldConsentRegistrations)], ["Pessoas que responderam", String(expected.respondents)], ["Lotes respondidos", String(expected.lots)],
      ["Duelos", String(expected.duels)], ["Toques em sugestão", String(expected.suggestionTaps)],
    ]);
    assert.deepEqual([expected.accounts, expected.registrations, expected.currentRegistrations, expected.oldConsentRegistrations, expected.respondents, expected.lots, expected.duels, expected.suggestionTaps], [64, 63, 62, 1, 8, 13, 34, 1]);
    // As pesquisas do site, na ordem da capa, e a criada; cada uma abre.
    const surveyRows = await page.locator('[data-panel="open-survey"]').evaluateAll((nodes) => nodes.map((node) => [node.dataset.id, node.querySelector("b").textContent]));
    assert.deepEqual(surveyRows, [...PHOTO_SURVEYS.map((survey) => [survey.id, survey.question]), [CREATED_ID, CREATED_TITLE]]);
    assert.match((await lines(page, `[data-panel="open-survey"][data-id="${CLOTHES_SURVEY.id}"]`))[0], /Roupas 8 pessoas 9 lotes · 26 duelos$/);
    assert.match((await lines(page, `[data-panel="open-survey"][data-id="${CREATED_ID}"]`))[0], /Criada 4 pessoas 4 lotes · 8 duelos$/);
    // Os 14 dias, do mais novo para o mais antigo.
    const days = await page.locator(".pn-table tbody tr").evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => cell.textContent)));
    assert.equal(days.length, 14);
    assert.deepEqual(days[0], ["05/12", String(OVERVIEW.days[0].registrations), String(OVERVIEW.days[0].people), String(OVERVIEW.days[0].lots)]);
    assert.deepEqual(days.map((row) => row[0]).slice(0, 3), ["05/12", "04/12", "03/12"]);
    assert.equal(days[13][0], "22/11");
    assert.ok(OVERVIEW.days[0].lots > 0 && OVERVIEW.days[1].lots > 0, "há resposta hoje e ontem");
    assert.equal(await noSideScroll(page), true);

    // O menu da página do painel marca "Painel" e não pede nada ao servidor.
    await openMenu(page);
    assert.equal(await panelLink(page).getAttribute("aria-current"), "page");
    assert.equal(server.calls(PROFILE_READ).length, 0);
    // Do começo até aqui, o único pedido foi a leitura do resumo.
    assert.deepEqual(server.requests.map((request) => `${request.method} ${request.pathname}`), ["GET /api/panel/overview"]);
    for (const request of server.calls(/^\/api\/panel\//)) assert.equal(request.key, OWNER);
  });

  await scenario("Pesquisas: a pesquisa abre pela lista, com as cartas por primeira escolha, o recorte por estado e as duplas demoradas", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }));
    await ready(page);
    await openClothes(page);
    assert.equal(await selectedTab(page), "Pesquisas");
    assert.equal(await page.locator("#pn-survey").inputValue(), CLOTHES_SURVEY.id);
    assert.match(await page.locator(".pn-summary").first().innerText(), /^8 pessoas · 9 lotes · 26 duelos$/);

    // As cartas, da mais posta em primeiro para a menos: a parte é de quem tem primeira escolha.
    const cards = await lines(page, ".pn-bars > li");
    assert.equal(cards.length, CLOTHES_SURVEY.cardIds.length);
    assert.match(cards[0], new RegExp(`^${clothesName(C0)} 4 · 50% Em \\d+ duelos, escolhida em \\d+$`));
    assert.match(cards[1], new RegExp(`^${clothesName(C1)} 2 · 25% `));
    assert.deepEqual(new Set(cards.slice(2, 4).map((line) => line.split(" 1 · 13% ")[0])), new Set([clothesName(C4), clothesName(C5)]));
    const widths = await page.locator(".pn-bars > li .pn-bar i").evaluateAll((bars) => bars.map((bar) => bar.style.width));
    assert.deepEqual(widths.slice(0, 4), ["100%", "50%", "25%", "25%"]);
    assert.ok(widths.slice(4).every((width) => width === "0%"));

    // O recorte por estado: a primeira escolha de quem é de cada estado.
    const pressed = () => page.locator('[data-panel="cut"][aria-pressed="true"]').innerText();
    const cutRows = async () => (await lines(page, ".pn-cut")).map((line) => line.replace(/ (\d+ pessoas?) /, " | $1 | "));
    assert.equal(await pressed(), "Estado");
    assert.deepEqual(await page.locator('[data-panel="cut"]').allInnerTexts(), ["Estado", "Cidade", "Idade", "Gênero"]);
    // Davi (aceite antigo, de MG) e Gil (sem cadastro) têm primeira escolha e
    // estão sozinhos no valor deles: ficam fora das linhas e viram só um número.
    const held = () => page.locator(".pn-held").allInnerTexts();
    assert.deepEqual(await cutRows(), [
      `SP | 3 pessoas | ${clothesName(C0)} 3`,
      `RJ | 2 pessoas | ${clothesName(C1)} 1 ${clothesName(C4)} 1`,
      `MG | 1 pessoa | ${clothesName(C5)} 1`,
    ]);
    assert.deepEqual(await held(), [HELD_TWO]);
    assert.equal(await page.locator(".pn-held").getAttribute("data-cut-held"), "state");
    // As linhas mais os retidos somam as 8 pessoas com primeira escolha.
    assert.equal((await cutRows()).reduce((sum, row) => sum + Number(/\| (\d+) pessoas? \|/.exec(row)[1]), 0) + 2, 8);
    // Por cidade: o nome do município, só de quem está em dia. Quem não está em dia não vira "Sem cidade".
    await page.locator('[data-panel="cut"][data-cut="city"]').click();
    assert.equal(await pressed(), "Cidade");
    const cities = await cutRows();
    assert.equal(cities[0], `São Paulo (SP) | 2 pessoas | ${clothesName(C0)} 2`, cities.join(" / "));
    assert.ok(cities.includes(`Campinas (SP) | 1 pessoa | ${clothesName(C0)} 1`));
    assert.deepEqual(new Set(cities.map((row) => row.split(" | ")[0])), new Set(["São Paulo (SP)", "Campinas (SP)", "Rio de Janeiro (RJ)", "Belo Horizonte (MG)", "Niterói (RJ)"]));
    assert.deepEqual(await held(), [HELD_TWO]);
    await page.locator('[data-panel="cut"][data-cut="ageRange"]').click();
    assert.equal(await pressed(), "Idade");
    assert.ok((await cutRows()).some((row) => row.startsWith("25 a 34 | 2 pessoas | ")));
    // Bruno e Davi têm a mesma idade: a linha fica só com Bruno, que está em dia.
    assert.ok((await cutRows()).includes(`35 a 44 | 1 pessoa | ${clothesName(C0)} 1`));
    assert.deepEqual(await held(), [HELD_TWO]);
    // Pelo teclado: o foco continua no botão do recorte depois de a tela ser refeita.
    await page.locator('[data-panel="cut"][data-cut="gender"]').focus();
    await page.keyboard.press("Enter");
    assert.equal(await pressed(), "Gênero");
    assert.deepEqual((await cutRows()).map((row) => row.split(" | ").slice(0, 2).join(" ")), ["Mulher 4 pessoas", "Homem 2 pessoas"]);
    assert.deepEqual(await held(), [HELD_TWO]);
    assert.equal((await mainText(page)).includes("Sem cadastro"), false, "ninguém sozinho aparece como \"Sem cadastro\"");
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.cut), "gender");
    await page.locator('[data-panel="cut"][data-cut="state"]').click();
    assert.equal((await cutRows())[0], `SP | 3 pessoas | ${clothesName(C0)} 3`);
    // O aviso cabe na largura da tela e fica logo abaixo das linhas do recorte.
    const heldBox = await page.locator(".pn-held").evaluate((node) => {
      const box = node.getBoundingClientRect();
      const rows = document.querySelector('[data-cut-rows="state"]').getBoundingClientRect();
      return { fits: box.left >= 0 && box.right <= window.innerWidth + 0.5, below: box.top >= rows.bottom - 0.5 };
    });
    assert.deepEqual(heldBox, { fits: true, below: true });

    // As duplas mais demoradas, pela mediana, só com 3 tempos ou mais.
    const slow = await lines(page, "#pn-h-slow ~ ol > li");
    assert.equal(slow.length, 3);
    assert.equal(slow[0], `${clothesName(C2)} × ${clothesName(C3)} Apareceu 8 vezes, 6 com tempo 3,8 s`);
    assert.equal(slow[1], `${clothesName(C0)} × ${clothesName(C1)} Apareceu 8 vezes, 6 com tempo 1,9 s`);
    assert.match(slow[2], new RegExp(`^${clothesName(C4)} × ${clothesName(C5)} Apareceu 8 vezes, 6 com tempo 1,[01] s$`));
    assert.equal(await noSideScroll(page), true);

    // Trocar de pesquisa pelo campo: as fotos da criada saem como "Foto 1", "Foto 2"…
    await page.locator("#pn-survey").focus();
    await page.locator("#pn-survey").selectOption(CREATED_ID);
    await page.waitForFunction(() => /Foto 1/.test(document.querySelector(".pn-bars")?.textContent || ""), null, { timeout: 15000 });
    assert.deepEqual((await lines(page, ".pn-bars > li")).map((line) => line.split(" 1 · ")[0]).sort(), ["Foto 1", "Foto 2", "Foto 3", "Foto 4"]);
    // Na criada só respondeu quem está em dia: nenhum aviso de recorte pequeno.
    assert.equal(await page.locator(".pn-held").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "pn-survey", "o foco continua no campo");
    // Voltar à primeira não pede de novo: cada pesquisa é lida uma vez por página.
    await page.locator("#pn-survey").selectOption(CLOTHES_SURVEY.id);
    await page.locator(".pn-bars").waitFor();
    assert.match((await lines(page, ".pn-bars > li"))[0], new RegExp(`^${clothesName(C0)} `));
    assert.deepEqual(server.calls(/^\/api\/panel\/surveys\//).map((request) => request.pathname), [`/api/panel/surveys/${CLOTHES_SURVEY.id}`, `/api/panel/surveys/${CREATED_ID}`]);
    // Ninguém fora de dia aparece com nome nesta aba (ela nem tem nomes).
    for (const name of HIDDEN_NAMES) assert.equal((await mainText(page)).includes(name), false, name);
  });

  await scenario("Grupos: os grupos com nome só de quem está em dia, contra a corrente e o cruzamento entre duas pesquisas", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }));
    await ready(page);
    await openClothes(page);
    await showTab(page, "grupos");
    await page.locator(".pn-group").first().waitFor();
    assert.equal(await page.locator("#pn-survey").inputValue(), CLOTHES_SURVEY.id, "a pesquisa escolhida vale nas duas abas");

    const groups = await page.locator(".pn-group").evaluateAll((nodes) => nodes.map((node) => ({
      head: node.querySelector(".pn-bars-head").innerText.replace(/\s+/g, " ").trim(),
      names: [...node.querySelectorAll(".pn-names button")].map((button) => button.textContent),
      note: node.querySelector(":scope > small")?.textContent || "",
      profile: [...node.querySelectorAll(".pn-profile:not(.pn-held)")].map((line) => line.textContent.replace(/\s+/g, " ").trim()),
      held: [...node.querySelectorAll(".pn-held")].map((line) => line.textContent.replace(/\s+/g, " ").trim()),
    })));
    assert.deepEqual(groups.map((group) => group.head), [`${clothesName(C0)} 4 pessoas · 50%`, `${clothesName(C1)} 2 pessoas · 25%`, `${clothesName(C4)} 1 pessoa · 13%`, `${clothesName(C5)} 1 pessoa · 13%`]);
    // Davi (aceite antigo) e Gil (sem cadastro) contam no grupo e não aparecem com nome.
    assert.deepEqual(groups.map((group) => group.names), [["Ana (@ana_fotos)", "Bruno", "Fabi"], ["Carla"], ["Hugo"], ["Eva"]]);
    assert.deepEqual(groups.map((group) => group.note), ["1 pessoa só conta", "1 pessoa só conta", "", ""]);
    // O perfil somado segue a decisão do recorte: Davi (no grupo da primeira
    // carta) e Gil (no da segunda) ficam fora e viram só um número.
    assert.ok(groups[0].profile.includes("Estado SP (3)"), groups[0].profile.join(" / "));
    assert.ok(groups[0].profile.some((line) => line.startsWith("Logo depois ")));
    assert.ok(groups[1].profile.includes("Estado RJ (1)"), groups[1].profile.join(" / "));
    assert.deepEqual(groups.map((group) => group.held), [[HELD_ONE], [HELD_ONE], [], []]);
    assert.equal(groups.some((group) => group.profile.some((line) => line.includes("Sem cadastro"))), false, "ninguém sozinho aparece como \"Sem cadastro\"");
    assert.equal(groups[0].profile.some((line) => line.includes("MG")), false, "o estado de Davi não aparece no grupo dele");
    assert.equal(groups.some((group) => group.profile.some((line) => line.startsWith("Cidade"))), false, "o perfil somado não tem cidade");

    // Contra a corrente: de quem menos acompanha a maioria para quem mais acompanha, só com nome de quem está em dia.
    const against = await page.locator(".pn-against").evaluateAll((nodes) => nodes.map((node) => ({ name: node.querySelector("button").textContent, text: node.querySelector(".pn-bars-head > span").textContent })));
    const shares = against.map((row) => Number(/(\d+)%$/.exec(row.text)[1]));
    assert.ok(shares.every((share, index) => index === 0 || shares[index - 1] <= share), `em ordem crescente: ${shares.join(", ")}`);
    assert.deepEqual(new Set(against.map((row) => row.name)), new Set(["Ana (@ana_fotos)", "Bruno", "Carla", "Eva", "Fabi", "Hugo"]));
    assert.match(against[0].text, /^\d+ de \d+ · \d+%$/);
    assert.equal(await page.locator("#pn-h-against ~ small.pn-note").innerText(), "2 pessoas só contam");
    for (const name of HIDDEN_NAMES) assert.equal((await mainText(page)).includes(name), false, `${name} não aparece`);

    // Cruzamento: só libera com duas pesquisas diferentes.
    const cross = page.locator('[data-panel="cross"]');
    assert.equal(await cross.isDisabled(), true);
    await page.locator("#pn-cross-a").selectOption(CLOTHES_SURVEY.id);
    assert.equal(await cross.isDisabled(), true);
    await page.locator("#pn-cross-b").selectOption(CLOTHES_SURVEY.id);
    assert.equal(await cross.isDisabled(), true);
    assert.equal(await page.getByText("Escolha duas pesquisas diferentes.").count(), 1);
    await page.locator("#pn-cross-b").selectOption(CREATED_ID);
    assert.equal(await cross.isDisabled(), false);
    assert.equal(server.calls(/^\/api\/panel\/crossings$/).length, 0, "nada é pedido antes do toque");
    await cross.click();
    await page.locator(".pn-table--cross").waitFor();
    assert.equal(await page.locator(".pn-cross-result .pn-summary").innerText(), "4 pessoas responderam as duas.");
    const table = await page.locator(".pn-table--cross tr").evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => cell.textContent)));
    assert.deepEqual(table[0], ["Qual você usaria?", CREATED_TITLE, "Pessoas"]);
    assert.deepEqual(new Set(table.slice(1).map((row) => row.join("|"))), new Set([
      `${clothesName(C0)}|Foto 1|1`, `${clothesName(C0)}|Foto 4|1`, `${clothesName(C1)}|Foto 2|1`, `${clothesName(C5)}|Foto 3|1`,
    ]));
    assert.deepEqual(server.calls(/^\/api\/panel\/crossings$/).map((request) => request.search), [`?a=${CLOTHES_SURVEY.id}&b=${CREATED_ID}`]);
    // Trocar uma das pesquisas tira o resultado antigo da tela.
    await page.locator("#pn-cross-a").selectOption(PHOTO_SURVEYS[0].id);
    assert.equal(await page.locator(".pn-table--cross").count(), 0);
    assert.equal(await noSideScroll(page), true);
  });

  await scenario("Pessoas: a lista em páginas, a busca e a pessoa aberta pela lista, com a ordem dela, os duelos e os toques", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }));
    await ready(page);
    await showTab(page, "pessoas");
    await page.locator('[data-panel="open-person"]').first().waitFor();
    const rowIds = () => page.locator('.pn-list [data-panel="open-person"]').evaluateAll((nodes) => nodes.map((node) => node.dataset.id));
    assert.equal(await page.locator(".pn-summary").innerText(), "62 pessoas em dia");
    assert.deepEqual(await rowIds(), CURRENT_PEOPLE.slice(0, PAGE).map(({ profile }) => profile.id));
    // Quem respondeu por último vem primeiro.
    assert.deepEqual((await rowIds()).slice(0, 6), [ANA.id, EVA.id, CARLA.id, BRUNO.id, FABI.id, HUGO.id]);
    assert.equal((await lines(page, `[data-panel="open-person"][data-id="${ANA.id}"]`))[0], "Ana (@ana_fotos) 25 a 34 · Mulher · São Paulo (SP) 2 pesquisas 7 duelos · 05/12/2026");
    for (const hidden of [DAVI, GIL]) assert.equal((await rowIds()).includes(hidden.id), false, `${hidden.name} não está na lista`);
    // Mais uma página, sem repetir ninguém.
    await page.locator('[data-panel="people-more"]').click();
    await page.waitForFunction((total) => document.querySelectorAll('.pn-list [data-panel="open-person"]').length === total, CURRENT_PEOPLE.length);
    assert.deepEqual(await rowIds(), CURRENT_PEOPLE.map(({ profile }) => profile.id));
    assert.equal(await page.locator('[data-panel="people-more"]').count(), 0);
    assert.equal(await noSideScroll(page), true);

    // A busca procura no nome e na cidade, sem olhar acento nem maiúscula.
    const search = async (text) => {
      await page.locator("#pn-q").fill(text);
      await page.locator("#pn-q").press("Enter");
      await settled(page);
      await page.waitForFunction((typed) => document.querySelector("#pn-q")?.value === typed && !document.querySelector("#pn-body .pn-wait"), text);
    };
    await search("NITEROI");
    assert.deepEqual(await rowIds(), [HUGO.id]);
    assert.equal(await page.locator(".pn-summary").innerText(), "1 pessoa encontrada");
    await search("ana");
    assert.deepEqual(await rowIds(), [ANA.id]);
    await search("davi");
    assert.deepEqual(await rowIds(), []);
    assert.equal(await page.getByText("Ninguém com esse nome ou cidade.").count(), 1);
    await search("");
    assert.equal((await rowIds()).length, PAGE);
    const searches = server.calls(/^\/api\/panel\/people$/).map((request) => request.search);
    assert.deepEqual(searches.slice(2), ["?q=NITEROI", "?q=ana", "?q=davi", ""]);

    // A linha abre a pessoa. O endereço não muda.
    await page.locator(`[data-panel="open-person"][data-id="${ANA.id}"]`).click();
    await page.locator("#pn-person").waitFor();
    assert.equal(await page.locator("#pn-person").innerText(), "Ana (@ana_fotos)");
    assert.equal(page.url(), PANEL_URL);
    assert.equal(await selectedTab(page), "Pessoas");
    const facts = Object.fromEntries(await page.locator(".pn-facts > div").evaluateAll((nodes) => nodes.map((node) => [node.querySelector("dt").textContent, node.querySelector("dd").textContent])));
    assert.deepEqual(facts, {
      Idade: "25 a 34", "Gênero": "Mulher", Estado: "SP", Cidade: "São Paulo", Aceite: "03/12/2026 12:00", Cadastro: "16/11/2026 12:00",
      "Pesquisas respondidas": "2", Duelos: "7", "Mediana por duelo": "1,2 s", "Última resposta": "05/12/2026 11:50",
    });
    // Da pesquisa respondida por último para a primeira.
    assert.deepEqual(await page.locator(".pn-answered > .pn-h").allInnerTexts(), [CREATED_TITLE, "Qual você usaria?"]);
    const clothes = page.locator(".pn-answered").nth(1);
    assert.equal((await lines(clothes, ".pn-ranking > li"))[0].startsWith(`${clothesName(C0)} `), true, "a primeira da ordem dela");
    assert.deepEqual(await clothes.locator(".pn-h3").allInnerTexts(), ["A ordem desta pessoa", "Lote 1 · 05/12/2026 09:00", "Lote 2 · 05/12/2026 11:40"]);
    // Os duelos na ordem em que apareceram: a escolhida em negrito, o superlike e o tempo.
    const duels = await clothes.locator(".pn-duels").first().locator("li").evaluateAll((nodes) => nodes.map((node) => ({ text: node.innerText.replace(/\s+/g, " ").trim(), chosen: node.querySelector("b")?.textContent || "" })));
    assert.deepEqual(duels, [
      { text: `${clothesName(C0)} × ${clothesName(C1)} superlike · 1,2 s`, chosen: clothesName(C0) },
      { text: `${clothesName(C2)} × ${clothesName(C3)} 2,5 s`, chosen: clothesName(C2) },
      { text: `${clothesName(C4)} × ${clothesName(C5)} 0,9 s`, chosen: clothesName(C4) },
    ]);
    assert.deepEqual(await lines(page, ".pn-answered:first-of-type .pn-duels > li"), ["Foto 1 × Foto 2 superlike · 1,0 s", "Foto 3 × Foto 4 1,4 s"]);
    assert.deepEqual(await lines(page, "#pn-h-taps ~ ul > li"), [`${CREATED_TITLE} saindo de Qual você usaria? 05/12/2026 11:45`]);
    assert.deepEqual(server.calls(/^\/api\/panel\/people\/[^/]+$/).map((request) => request.pathname), [`/api/panel/people/${ANA.id}`]);
    assert.equal(await noSideScroll(page), true);

    // "Voltar" fecha a pessoa e a lista continua como estava, sem pedir de novo.
    const listCalls = server.calls(/^\/api\/panel\/people$/).length;
    await page.locator('[data-panel="back-to-people"]').click();
    await page.locator("#pn-q").waitFor();
    assert.equal((await rowIds()).length, PAGE);
    assert.equal(server.calls(/^\/api\/panel\/people$/).length, listCalls);
    assert.equal(page.url(), PANEL_URL);
    // O botão de voltar do aparelho também fecha a pessoa, sem sair do painel.
    await page.locator(`[data-panel="open-person"][data-id="${BRUNO.id}"]`).click();
    await page.locator("#pn-person").waitFor();
    await page.goBack();
    await page.locator("#pn-q").waitFor();
    assert.equal(page.url(), PANEL_URL);
    assert.equal(await page.locator("#pn-person").count(), 0);

    // Pelo nome num grupo a pessoa também abre, e "Voltar" devolve aos grupos.
    await showTab(page, "resumo");
    await openClothes(page);
    await showTab(page, "grupos");
    await page.locator(".pn-names button").first().waitFor();
    await page.locator(".pn-names button", { hasText: "Carla" }).click();
    await page.locator("#pn-person").waitFor();
    assert.equal(await page.locator("#pn-person").innerText(), "Carla");
    assert.equal(await selectedTab(page), "Pessoas");
    await page.locator('[data-panel="back-to-people"]').click();
    await page.locator(".pn-group").first().waitFor();
    assert.equal(await selectedTab(page), "Grupos");
  });

  await scenario("o registro de acesso só é lido quando pedido e mostra cada leitura, sem texto livre no alvo", async () => {
    const server = createServer();
    // Uma tentativa antiga com o endereço mexido à mão: o servidor guardou a linha sem o texto digitado.
    server.access.push({ at: iso(ago(5 * MINUTE)), route: "/api/panel/people/:id", target: INVALID_TARGET, reader: PAULA.name });
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }));
    await ready(page);
    assert.equal(server.calls(/^\/api\/panel\/access$/).length, 0);
    await openClothes(page);
    await showTab(page, "resumo");
    await page.locator('[data-panel="load-access"]').click();
    await page.locator("#pn-h-access ~ ul").waitFor();
    const events = await lines(page, "#pn-h-access ~ ul > li");
    assert.deepEqual(events.map((line) => line.split(" Paula")[0]), ["Registro de acesso", "Pesquisa", "Resumo", "Pessoa"]);
    assert.match(events[1], new RegExp(`^Pesquisa Paula · ${CLOTHES_SURVEY.id} 05/12/2026 12:00$`));
    assert.equal(events[3], "Pessoa Paula · alvo inválido 05/12/2026 11:55");
    assert.equal((await mainText(page)).includes(INVALID_TARGET), false);
    assert.equal(server.calls(/^\/api\/panel\/access$/).length, 1);
    assert.equal(await noSideScroll(page), true);
  });

  await scenario("com a marca e a permissão vencida: a tela vira o aviso das 12 horas, nada do painel fica à vista, e sair e entrar de novo abre", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }));
    await ready(page);
    await showTab(page, "pessoas");
    await page.locator('[data-panel="open-person"]').first().waitFor();
    assert.ok((await mainText(page)).includes("Ana"));
    // Passaram as 12 horas: o servidor responde como a uma rota que não existe.
    server.open = false;
    await tab(page, "grupos").click();
    await expired(page);
    assert.equal(normalized(await mainText(page)), EXPIRED_TEXT);
    assert.equal(await page.title(), "Painel — PoliMatch");
    assert.equal(await page.locator("#pn-main a.ps-btn").getAttribute("href"), "./");
    assert.equal(await page.locator(".pn-tabs, .pn-tab, #pn-body").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "ps-title", "o foco vai para o aviso");
    const everything = await page.evaluate(() => document.body.innerText);
    for (const name of ["Ana", "Bruno", "Carla", "Pessoa 01"]) assert.equal(everything.includes(name), false, `${name} saiu da tela`);
    assert.equal(await noSideScroll(page), true);
    // A sessão e a marca continuam no aparelho: a sessão vale para o resto do
    // site, e quem grava e apaga a marca é a entrada e a saída da conta.
    assert.equal(await stored(page, IDENTITY_KEY), OWNER);
    assert.equal(await stored(page, PANEL_MARK_KEY), PANEL_MARK_VALUE);
    // Abrir de novo o endereço dá no mesmo aviso.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expired(page);
    assert.equal(normalized(await mainText(page)), EXPIRED_TEXT);

    // "Saia da conta": pelo menu. A marca sai, e o aviso passa a ser o de página que não existe.
    await openMenu(page);
    await panelLink(page).waitFor();
    await signOutByMenu(page, server);
    await notFound(page);
    assert.equal(await stored(page, PANEL_MARK_KEY), null);
    assert.equal(await panelLink(page).count(), 0);
    // "Entre com Google de novo": a sessão nova abre, a marca volta e o painel aparece.
    server.open = true;
    server.signInAs = "owner";
    await signInByMenu(page, server);
    await ready(page);
    assert.equal(await stored(page, PANEL_MARK_KEY), PANEL_MARK_VALUE);
    assert.equal(await selectedTab(page), "Resumo");
    await panelLink(page).waitFor();
  });

  await scenario("com a marca e sem permissão desde o começo: o endereço mostra o aviso das 12 horas", async () => {
    // A lista foi esvaziada, a conta saiu dela ou as 12 horas passaram: para o
    // aparelho é a mesma coisa. O servidor não diz qual foi.
    const server = createServer({ open: false });
    const page = await open(await newContext(server, { key: OWNER, mark: true }), HOW_URL);
    await openMenu(page);
    await panelLink(page).waitFor();
    assert.deepEqual(server.requests, []);
    await panelLink(page).click();
    await page.waitForURL(PANEL_URL);
    await expired(page);
    assert.equal(normalized(await mainText(page)), EXPIRED_TEXT);
    assert.deepEqual(server.requests.map((request) => `${request.method} ${request.pathname}`), ["GET /api/panel/overview"]);
    // O link do aviso leva ao início.
    await page.locator("#pn-main a.ps-btn").click();
    await page.waitForURL(at("./"));
  });

  await scenario("sair da conta pelo menu tira o painel da tela e apaga a marca", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }));
    await ready(page);
    await showTab(page, "pessoas");
    await page.locator('[data-panel="open-person"]').first().waitFor();
    await openMenu(page);
    await panelLink(page).waitFor();
    await menu(page).locator('[data-menu="signout"]').click();
    await notFound(page);
    assert.equal(server.calls(/^\/api\/auth\/logout$/, "POST").length, 1);
    assert.equal(normalized(await mainText(page)), NOT_FOUND_TEXT);
    assert.equal(await stored(page, IDENTITY_KEY), null);
    assert.equal(await stored(page, PANEL_MARK_KEY), null, "a marca sai junto com a sessão");
    assert.deepEqual((await deviceState(page)).local, [], "nada da conta nem do painel fica no aparelho");
    assert.equal(await panelLink(page).count(), 0);
    const everything = await page.evaluate(() => document.querySelector("#pn-main").innerText);
    for (const name of ["Ana", "Bruno", "Pessoa 01"]) assert.equal(everything.includes(name), false, `${name} saiu da tela`);
    // Depois de sair, a página não pergunta mais nada ao servidor.
    const before = server.calls(/^\/api\/panel\//).length;
    await page.reload({ waitUntil: "domcontentloaded" });
    await notFound(page);
    assert.equal(server.calls(/^\/api\/panel\//).length, before);
  });

  await scenario("a saída que o servidor recusa deixa a sessão e a marca como estavam", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true, width: 360, height: 640 }), HOW_URL);
    // O servidor fora do ar na hora de sair: a sessão continua viva, e a marca também.
    await page.route("**/api/auth/logout", (route) => route.fulfill({ status: 503, json: { error: "indisponível", code: "UNAVAILABLE" } }));
    await openMenu(page);
    await panelLink(page).waitFor();
    await menu(page).locator('[data-menu="signout"]').click();
    await menu(page).locator(".pm-error").waitFor();
    assert.equal(await stored(page, IDENTITY_KEY), OWNER);
    assert.equal(await stored(page, PANEL_MARK_KEY), PANEL_MARK_VALUE);
    assert.equal(await panelLink(page).count(), 1);
  });

  await scenario("do painel, só a marca fica guardada no aparelho, e o endereço não muda", async () => {
    const server = createServer();
    const page = await open(await newContext(server, { key: OWNER, mark: true }));
    await ready(page);
    const before = await deviceState(page);
    await openClothes(page);
    await showTab(page, "grupos");
    await page.locator(".pn-group").first().waitFor();
    await page.locator("#pn-cross-a").selectOption(CLOTHES_SURVEY.id);
    await page.locator("#pn-cross-b").selectOption(CREATED_ID);
    await page.locator('[data-panel="cross"]').click();
    await page.locator(".pn-table--cross").waitFor();
    await showTab(page, "pessoas");
    await page.locator('[data-panel="open-person"]').first().waitFor();
    await page.locator("#pn-q").fill("ana");
    await page.locator("#pn-q").press("Enter");
    await page.waitForFunction(() => document.querySelectorAll('.pn-list [data-panel="open-person"]').length === 1);
    await page.locator(`[data-panel="open-person"][data-id="${ANA.id}"]`).click();
    await page.locator("#pn-person").waitFor();
    await showTab(page, "resumo");
    await page.locator('[data-panel="load-access"]').click();
    await page.locator("#pn-h-access ~ ul").waitFor();

    const after = await deviceState(page);
    assert.deepEqual(after.local, before.local, "nenhuma chave nova no armazenamento");
    // As chaves guardadas no aparelho: a sessão e a marca do painel. Mais nada.
    assert.deepEqual(after.local, [PANEL_MARK_KEY, IDENTITY_KEY].sort());
    assert.equal(await stored(page, PANEL_MARK_KEY), PANEL_MARK_VALUE, "a marca é o valor fixo, sem dado nenhum");
    assert.equal(after.stored, before.stored, "o que estava guardado não mudou");
    assert.deepEqual(after.session, before.session);
    assert.equal(after.cookies, "");
    assert.deepEqual(after.caches, []);
    const kept = after.stored.replace(OWNER, "").replace(PANEL_MARK_KEY, "");
    for (const text of ["Ana", "ana_fotos", ANA.id, "Camiseta", "panel", "Paula", "2026"]) assert.equal(kept.includes(text), false, `${text} não foi para o armazenamento`);
    assert.equal(page.url(), PANEL_URL, "o endereço não ganha aba, pesquisa nem pessoa");
    assert.deepEqual(await page.evaluate(() => window.history.state), null);
    // O painel só lê: todos os pedidos são GET, com a sessão, e só das rotas do contrato.
    const panelRequests = server.requests.filter((request) => request.pathname.startsWith("/api/"));
    assert.ok(panelRequests.length >= 8);
    for (const request of panelRequests) {
      assert.equal(request.method, "GET", request.pathname);
      assert.equal(request.key, OWNER);
      assert.match(request.pathname, /^\/api\/panel\/(?:overview|surveys\/[^/]+(?:\/groups)?|crossings|people(?:\/[^/]+)?|access)$/);
    }
  });

  for (const [width, height] of [[360, 640], [390, 844]]) {
    await scenario(`${width}×${height}: as quatro abas e a pessoa sem rolar para o lado`, async () => {
      const server = createServer();
      const page = await open(await newContext(server, { key: OWNER, mark: true, width, height }));
      await ready(page);
      const size = `${width}x${height}`;
      // `from` é onde a captura começa (o começo da tela, se não vier); `shows`
      // é o que precisa estar à vista nela, inteiro e acima do rodapé.
      const check = async (name, { from = "", shows = "" } = {}) => {
        assert.equal(await noSideScroll(page), true, `${width}×${height} ${name}: sem rolar para o lado`);
        // Nada da tela passa da largura da janela.
        const wide = await page.evaluate(() => [...document.querySelectorAll("#pn-main *")].filter((node) => node.getBoundingClientRect().right > window.innerWidth + 0.5).map((node) => node.className || node.tagName).slice(0, 5));
        assert.deepEqual(wide, [], `${width}×${height} ${name}: nada passa da largura`);
        await page.evaluate((selector) => {
          const start = selector ? document.querySelector(selector) : null;
          window.scrollTo(0, start ? Math.max(0, start.getBoundingClientRect().top + window.scrollY - 12) : 0);
        }, from);
        if (shows) {
          const seen = await page.locator(shows).first().evaluate((node) => {
            const box = node.getBoundingClientRect();
            const bar = document.querySelector(".pm-tabbar");
            const floor = bar && !bar.hidden ? bar.getBoundingClientRect().top : window.innerHeight;
            return box.top >= 0 && box.bottom <= floor + 0.5;
          });
          assert.equal(seen, true, `${width}×${height} ${name}: ${shows} à vista na captura`);
        }
        await shot(page, `89-${name}-${size}`);
        if (width === 390) await shot(page, `89-${name}-390-inteira`, { fullPage: true });
      };
      await check("resumo");
      // As abas têm área de toque de 44 px.
      assert.ok((await page.locator(".pn-tab").evaluateAll((tabs) => tabs.map((node) => node.getBoundingClientRect().height))).every((tall) => tall >= 44));
      await openClothes(page);
      // A captura começa no recorte, com o aviso de quem ficou fora à vista.
      assert.equal(await page.locator(".pn-held").innerText(), HELD_TWO);
      await check("pesquisas", { from: "#pn-h-cut", shows: ".pn-held" });
      await showTab(page, "grupos");
      await page.locator(".pn-group").first().waitFor();
      await page.locator("#pn-cross-a").selectOption(CLOTHES_SURVEY.id);
      await page.locator("#pn-cross-b").selectOption(CREATED_ID);
      await page.locator('[data-panel="cross"]').click();
      await page.locator(".pn-table--cross").waitFor();
      // A captura começa nos grupos, com o aviso do primeiro grupo à vista.
      assert.equal(await page.locator(".pn-group .pn-held").first().innerText(), HELD_ONE);
      await check("grupos", { from: "#pn-h-groups", shows: ".pn-group .pn-held" });
      await showTab(page, "pessoas");
      await page.locator('[data-panel="open-person"]').first().waitFor();
      await check("pessoas");
      await page.locator(`[data-panel="open-person"][data-id="${ANA.id}"]`).click();
      await page.locator("#pn-person").waitFor();
      await check("pessoa");
      // O rodapé de quem entrou com Google não cobre o fim da tela.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(80);
      const covered = await page.evaluate(() => {
        const bar = document.querySelector(".pm-tabbar");
        const last = document.querySelector("#pn-body").lastElementChild;
        return bar && !bar.hidden ? last.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 0.5 : false;
      });
      assert.equal(covered, false, `${width}×${height}: o fim da pessoa fica acima do rodapé`);
    });

    await scenario(`${width}×${height}: o aviso das 12 horas sem rolar para o lado`, async () => {
      const server = createServer({ open: false });
      const page = await open(await newContext(server, { key: OWNER, mark: true, width, height }));
      await expired(page);
      assert.equal(normalized(await mainText(page)), EXPIRED_TEXT);
      assert.equal(await noSideScroll(page), true, `${width}×${height}: sem rolar para o lado`);
      const wide = await page.evaluate(() => [...document.querySelectorAll("#pn-main *")].filter((node) => node.getBoundingClientRect().right > window.innerWidth + 0.5).map((node) => node.className || node.tagName));
      assert.deepEqual(wide, [], `${width}×${height}: nada passa da largura`);
      // O botão de ir para o início tem área de toque de 44 px.
      assert.ok((await page.locator("#pn-main a.ps-btn").evaluate((node) => node.getBoundingClientRect().height)) >= 44);
      await shot(page, `89-venceu-${width}x${height}`);
    });
  }

  assert.deepEqual(pageErrors, [], `erros de página: ${pageErrors.join(" | ")}`);
  if (only && results.length === 0) throw new Error(`POLIMATCH_E2E_ONLY="${only}" não casa com nenhum cenário.`);
  console.log(JSON.stringify({ suite: "panel", browser: browserName, scenarios: results.length }));
} finally {
  await Promise.all(contexts.map((context) => context.close().catch(() => {})));
  await browser.close();
}

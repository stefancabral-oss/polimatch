import "./install-error-reporter.js";
import "./photo-survey.css";
import "./site-menu.css";
import CELEBRITIES from "./celebrity-cards.json" with { type: "json" };
import CLOTHES from "./clothes-cards.json" with { type: "json" };
import ARTS from "./political-chromas.json" with { type: "json" };
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { PROFILE_CONSENT_TEXT, PROFILE_CONSENT_VERSION, normalizeHandle } from "../../shared/profile.js";
import { IDENTITY_KEY, readIdentityKey } from "./account-session.js";
import { loadMyProfile, saveMyProfile } from "./api.js";
import { HANDLE_CHOOSE_NOTE, HANDLE_LOCKED_NOTE, MARKS_NEED_REGISTRATION_NOTE, enableBody, enableProblem, handleLockedOutcome, ownProfileCards, profileGridMarkup, profileLink, profileRefusal, profileState } from "./profile-view.js";
import { accountKind, mountSiteMenu } from "./site-menu.js";
import { loadSocialMe, setPrivacy } from "./social-api.js";
import { socialRefusal } from "./social-view.js";
import { mixEnabled, setMixEnabled } from "./mix-preference.js";

// "Meu perfil" (ICM 76, #354, decisão 0008). A versão do perfil que só a
// própria pessoa vê: ligado ou desligado, o nome de perfil, as pesquisas
// marcadas e, ligado, o link para copiar. O perfil nasce desligado e, ao
// ligar, nenhuma pesquisa vem marcada. Ligar pede o aceite próprio do perfil,
// com o texto por extenso; desligar não pede nada e vale na hora.
//
// Abrir a página só lê. Só os toques em "Ligar meu perfil", "Salvar
// marcações" e "Desligar" gravam.
//
// O nome de perfil, depois de gravado, não muda (o servidor recusa com
// `handle-locked`): com um nome gravado o campo vem preenchido e travado.
// Desligar não exige cadastro, só a conta.
//
// Desde a ICM 77 (#356, decisão 0009) "Meu perfil" é o próprio perfil, como
// no Instagram: no topo, o nome de perfil e a grade de cartas que o público vê
// (a mesma marcação do perfil público); embaixo, na mesma tela, os ajustes.
// Saiu o link para a página pública. Desligado, a grade aparece como prévia, com
// o aviso de que ninguém a vê.
//
// Desde a ICM 79 (#359) e a ICM 81 (#360), decisão 0010, o perfil como o do
// Instagram fica na capa (`./?v=perfil`), e esta página é "Editar perfil":
// ligar e desligar, nome, marcações, votação misturada e, com o perfil ligado,
// conta privada ou pública (escolha 1 da decisão 0010).

const main = document.querySelector("#pf-main");
const artById = new Map([...ARTS, ...CELEBRITIES, ...CLOTHES].map((art) => [art.id, art]));
const REGISTER_HREF = `./?p=${encodeURIComponent(PHOTO_SURVEYS[0].id)}`;

const escapeText = (value = "") => String(value).replace(
  /[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
);

// `phase`: "loading", "signedout", "failed" ou "ready".
let phase = "loading";
let profile = null;
// O que a pessoa preenche fica só na memória desta página.
let form = { handle: "", surveys: new Set(), consent: false };
let busy = false;
// `notice` é texto de aviso (recusa ou falha); `done`, a confirmação do que foi salvo.
let notice = "";
let done = "";
let invalid = "";
let copied = "";
let run = 0;
// A sessão com que a página foi montada.
let owner = "";
// Conta privada (decisão 0010, escolha 1): `null` enquanto não se sabe.
let isPrivate = null;
let privacyBusy = false;
let privacyNote = "";

const thumb = (id) => {
  const art = artById.get(id);
  return `<span class="ps-card" aria-hidden="true"><img src="${escapeText(art.src)}" srcset="${escapeText(art.srcset)}" sizes="40px" width="${art.width}" height="${art.height}" alt="" decoding="async" draggable="false"></span>`;
};

const noticeMarkup = () => `<p class="ps-notice" id="pf-notice" role="alert"${notice ? "" : " hidden"}>${escapeText(notice)}</p>`;
const doneMarkup = () => `<p class="ps-done-note" id="pf-done" role="status"${done ? "" : " hidden"}>${escapeText(done)}</p>`;

function head(title, hint, state = "") {
  return `<p class="ps-kicker"><a class="ps-link pf-back" href="./?v=perfil">← Meu perfil</a> · Editar perfil</p><h1 class="ps-title" id="ps-title" tabindex="-1">${escapeText(title)}</h1>${state}<p class="ps-hint">${escapeText(hint)}</p>${noticeMarkup()}${doneMarkup()}`;
}

/** Ligado ou desligado, logo abaixo do nome. */
const stateMarkup = (enabled) => `<p class="ps-me-state" id="pf-state"><em class="pm-tag${enabled ? " pm-tag--open" : ""}">${enabled ? "Perfil ligado" : "Perfil desligado"}</em></p>`;

/**
 * A grade do perfil, como o público vê (ICM 77, #356). Ligado, ela segue as
 * marcações gravadas: é exatamente o que o perfil público mostra. Desligado,
 * é a prévia do que apareceria, e segue as caixas marcadas na tela.
 */
function gridMarkup() {
  const cards = ownProfileCards(profile, profile.enabled ? profile.surveys : [...form.surveys]);
  const grid = profileGridMarkup(cards, (id) => artById.get(id));
  const empty = profile.enabled
    ? "O seu perfil ainda não mostra nenhuma pesquisa. Marque abaixo as que você respondeu."
    : "Nenhuma pesquisa na prévia. Marque abaixo as que você respondeu.";
  const preview = profile.enabled ? "" : '<p class="ps-me-preview" id="pf-preview">Prévia. Ninguém vê o seu perfil enquanto ele estiver desligado.</p>';
  return `${preview}${grid || `<p class="ps-muted ps-me-empty">${escapeText(empty)}</p>`}`;
}

const profileSection = () => `<section class="ps-me" id="pf-grid" aria-label="${profile.enabled ? "O seu perfil" : "Prévia do seu perfil"}">${gridMarkup()}</section>`;

/** Desligado, a prévia acompanha as caixas marcadas, sem refazer a tela. */
function refreshPreview() {
  if (phase !== "ready" || profile.enabled) return;
  const section = main.querySelector("#pf-grid");
  if (section) section.innerHTML = gridMarkup();
}

/**
 * As pesquisas para marcar, na ordem do site, com a primeira colocada da
 * pessoa quando ela tem. `readOnly`: as caixas aparecem travadas (perfil
 * ligado sem cadastro, que só pode desligar).
 */
function marksMarkup({ readOnly = false } = {}) {
  const rows = PHOTO_SURVEYS.map((survey) => {
    const first = profile.firstPlaces.get(survey.id) || "";
    const status = first
      ? `Seu 1º lugar: ${escapeText(artById.get(first).name)}`
      : "Você ainda não respondeu. Só aparece depois da primeira rodada.";
    return `<label class="ps-mark">${first ? thumb(first) : '<span class="ps-card" aria-hidden="true"></span>'}<span class="ps-survey-text"><small>${escapeText(survey.subject)}</small><b>${escapeText(survey.question)}</b><small>${status}</small></span><input type="checkbox" name="survey" value="${escapeText(survey.id)}"${form.surveys.has(survey.id) ? " checked" : ""}${busy || readOnly ? " disabled" : ""}></label>`;
  }).join("");
  return `<fieldset class="ps-fieldset"><legend>Pesquisas no perfil</legend>${rows}</fieldset>`;
}

const consentMarkup = () => `<label class="ps-check"${invalid === "consent" ? ' aria-invalid="true"' : ""}><input type="checkbox" id="pf-consent"${form.consent ? " checked" : ""}${busy ? " disabled" : ""}${invalid === "consent" ? ' aria-describedby="pf-notice"' : ""}><span>${escapeText(PROFILE_CONSENT_TEXT)}</span></label>`;

function render({ focus = false, target = "" } = {}) {
  if (phase === "loading") {
    main.innerHTML = head("Meu perfil", "Carregando…");
  } else if (phase === "signedout") {
    main.innerHTML = `${head("Meu perfil", "Entre com Google pelo menu para ver e ligar o seu perfil.")}<div class="ps-stack"><button class="ps-btn" type="button" data-action="menu">Abrir o menu</button></div>`;
  } else if (phase === "failed") {
    main.innerHTML = `${head("Meu perfil", "Não deu para carregar o seu perfil.")}<div class="ps-stack"><button class="ps-btn" type="button" data-action="reload">Tentar de novo</button></div>`;
  } else if (!profile.enabled && !profile.canEnable) {
    main.innerHTML = `${head(profile.handle || "Meu perfil", "Para ligar o perfil, falta o cadastro com CPF. Ele é feito na primeira vez que você responde uma pesquisa: abra uma e toque em Começar.", stateMarkup(false))}<div class="ps-stack"><a class="ps-btn" href="${REGISTER_HREF}">Fazer o cadastro</a></div>`;
  } else if (!profile.enabled) {
    // Com nome gravado, o campo vem preenchido e travado: o nome não muda.
    const locked = Boolean(profile.handle);
    const describedBy = locked ? "pf-handle-help" : "pf-handle-help pf-handle-care";
    const help = locked
      ? `<small id="pf-handle-help">${escapeText(HANDLE_LOCKED_NOTE)}</small>`
      : `<small id="pf-handle-help">De 3 a 20 letras sem acento, números ou _. Aparece no link e no perfil.</small><small class="ps-handle-care" id="pf-handle-care">${escapeText(HANDLE_CHOOSE_NOTE)}</small>`;
    main.innerHTML = `${head(profile.handle || "Meu perfil", "Em público, ninguém vê as suas escolhas. Se você ligar, quem tiver o link vê a sua primeira colocada nas pesquisas que você marcar.", stateMarkup(false))}
      ${profileSection()}
      <h2 class="ps-me-title">Ajustes do perfil</h2>
      <form class="ps-profile-form" id="pf-form" novalidate>
        <div class="ps-field"><label for="pf-handle">Nome de perfil</label>
          <div class="ps-handle${locked ? " ps-handle--locked" : ""}"${invalid === "handle" ? ' aria-invalid="true"' : ""}><span aria-hidden="true">@</span><input id="pf-handle" name="handle" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="20" value="${escapeText(locked ? profile.handle : form.handle)}"${locked ? " readonly" : ""}${busy ? " disabled" : ""}${invalid === "handle" ? ` aria-invalid="true" aria-describedby="pf-notice ${describedBy}"` : ` aria-describedby="${describedBy}"`}></div>
          ${help}</div>
        ${marksMarkup()}
        ${consentMarkup()}
        <div class="ps-stack"><button class="ps-btn" type="submit"${busy ? " disabled" : ""}>${busy ? "Ligando…" : "Ligar meu perfil"}</button></div>
      </form>`;
  } else {
    const link = profileLink(profile.handle);
    const outdated = profile.consentVersion !== PROFILE_CONSENT_VERSION;
    // Sem cadastro, o perfil ligado só desliga: as marcações aparecem travadas.
    const onlyDisable = !profile.canEnable;
    const actions = onlyDisable
      ? `<p class="ps-muted" id="pf-marks-help">${escapeText(MARKS_NEED_REGISTRATION_NOTE)}</p>
        <div class="ps-stack"><button class="ps-btn ps-btn--ghost" type="button" data-action="disable"${busy ? " disabled" : ""}>Desligar</button></div>`
      : `${outdated ? consentMarkup() : ""}
        <div class="ps-stack ps-stack--pair"><button class="ps-btn" type="submit"${busy ? " disabled" : ""}>${busy ? "Salvando…" : "Salvar marcações"}</button>
          <button class="ps-btn ps-btn--ghost" type="button" data-action="disable"${busy ? " disabled" : ""}>Desligar</button></div>`;
    main.innerHTML = `${head(profile.handle, "Quem tiver o link vê a sua primeira colocada nas pesquisas marcadas. Pesquisa sem marca não aparece.", stateMarkup(true))}
      ${profileSection()}
      <h2 class="ps-me-title">Ajustes do perfil</h2>
      <div class="ps-link-box"><output id="pf-link">${escapeText(link)}</output>
        <button class="ps-btn ps-btn--ghost" type="button" data-action="copy">Copiar link</button>
        <p class="ps-muted" id="pf-copied" role="status"${copied ? "" : " hidden"}>${escapeText(copied)}</p>
        <p class="ps-muted" id="pf-handle-help">${escapeText(HANDLE_LOCKED_NOTE)}</p></div>
      <form class="ps-profile-form" id="pf-form" novalidate>
        ${marksMarkup({ readOnly: onlyDisable })}
        ${actions}
      </form>`;
  }
  // Votação misturada (02/12/2026): fica neste aparelho, para quem entrou.
  if (phase === "ready") main.insertAdjacentHTML("beforeend", `${privacyMarkup()}${mixMarkup()}`);
  if (target) {
    window.scrollTo(0, 0);
    main.querySelector(target)?.focus({ preventScroll: true });
  } else if (focus) {
    window.scrollTo(0, 0);
    main.querySelector("#ps-title")?.focus({ preventScroll: true });
  }
}

function useProfile(raw) {
  profile = profileState(raw, (id) => artById.has(id));
  form = { handle: profile.handle, surveys: new Set(profile.surveys), consent: false };
}

async function load() {
  const key = readIdentityKey();
  owner = key;
  const mine = ++run;
  busy = false;
  notice = "";
  done = "";
  invalid = "";
  copied = "";
  if (accountKind(key) !== "google") {
    phase = "signedout";
    render({ focus: true });
    return;
  }
  phase = "loading";
  render();
  try {
    const [raw, social] = await Promise.all([
      loadMyProfile(key),
      // Sem a parte social a página sai assim mesmo, sem a privacidade.
      loadSocialMe(key).catch(() => null),
    ]);
    if (mine !== run) return;
    useProfile(raw);
    isPrivate = social && typeof social.private === "boolean" ? social.private : null;
    privacyNote = "";
    phase = "ready";
  } catch (error) {
    if (mine !== run) return;
    phase = "failed";
    notice = profileRefusal(error).text;
  }
  render({ focus: true });
}

async function save(body, doneText) {
  const key = readIdentityKey();
  if (key !== owner) {
    // A conta mudou em outra aba: nada é salvo na conta errada.
    load();
    return;
  }
  busy = true;
  notice = "";
  done = "";
  copied = "";
  const mine = ++run;
  render();
  try {
    const raw = await saveMyProfile(key, body);
    if (mine !== run) return;
    busy = false;
    invalid = "";
    useProfile(raw);
    done = doneText;
    render({ target: "#pf-done" });
  } catch (error) {
    if (mine !== run) return;
    busy = false;
    const refusal = profileRefusal(error);
    // Recusa não muda o que a tela diz do perfil: um "desligar" recusado não
    // vira "desligado". Sem cadastro, só some a opção de ligar; quem está
    // ligado continua vendo o perfil ligado e o botão "Desligar".
    if (refusal.next === "register") profile = { ...profile, canEnable: false };
    notice = refusal.text;
    invalid = refusal.field;
    if (refusal.next === "reload") await refreshKeepingForm(key, mine);
    render({ target: refusal.field === "handle" ? "#pf-handle" : refusal.field === "consent" ? "#pf-consent" : "#ps-title" });
  }
}

// Busca o perfil de novo depois de uma recusa (o nome gravado mudou em outra
// aba). Ainda desligado: fica o que a pessoa preencheu (marcações e aceite) e
// o campo mostra o nome gravado, travado. Já ligado em outra aba: vale o que o
// servidor tem (nome e marcações), com um aviso que não fala de campo. Se a
// busca falhar, a tela fica como estava, com o aviso da recusa.
async function refreshKeepingForm(key, mine) {
  try {
    const raw = await loadMyProfile(key);
    if (mine !== run) return;
    const kept = form;
    useProfile(raw);
    const outcome = handleLockedOutcome(profile);
    notice = outcome.text;
    if (outcome.keepForm) form = { ...form, surveys: kept.surveys, consent: kept.consent };
  } catch {
    // Fica o aviso da recusa.
  }
}

function submit() {
  if (busy || phase !== "ready") return;
  // Ligado sem cadastro: só "Desligar" grava; o servidor recusaria as marcações.
  if (profile.enabled && !profile.canEnable) return;
  if (profile.enabled) {
    const outdated = profile.consentVersion !== PROFILE_CONSENT_VERSION;
    if (outdated && !form.consent) {
      notice = enableProblem({ handle: profile.handle, consent: false }).text;
      invalid = "consent";
      done = "";
      render({ target: "#pf-consent" });
      return;
    }
    // Ligado, o aceite da versão atual já foi dado: ele vai de novo, porque o
    // servidor só aceita `enabled: true` com a versão atual do aceite.
    save(enableBody({ handle: profile.handle, surveys: [...form.surveys], consent: true, consentVersion: PROFILE_CONSENT_VERSION }), "Marcações salvas.");
    return;
  }
  const problem = enableProblem(form);
  if (problem) {
    // Sem aceite ou com nome inválido, nada vai para o servidor.
    notice = problem.text;
    invalid = problem.field;
    done = "";
    render({ target: problem.field === "handle" ? "#pf-handle" : "#pf-consent" });
    return;
  }
  save(enableBody({ handle: form.handle, surveys: [...form.surveys], consent: true, consentVersion: PROFILE_CONSENT_VERSION }), "Perfil ligado.");
}

async function copyLink() {
  const link = profileLink(profile.handle);
  let ok = false;
  try {
    await navigator.clipboard.writeText(link);
    ok = true;
  } catch {
    ok = false;
  }
  copied = ok ? "Link copiado." : "Este navegador não copiou. Selecione o endereço acima e copie.";
  const target = main.querySelector("#pf-copied");
  if (target) {
    target.textContent = copied;
    target.hidden = false;
  }
}

main.addEventListener("input", (event) => {
  if (event.target.id !== "pf-handle" || event.target.readOnly) return;
  form = { ...form, handle: normalizeHandle(event.target.value) };
});

/**
 * Conta privada (ICM 81, #360; decisão 0010, escolha 1). Só com o perfil
 * ligado: privada, quem quer seguir pede e espera o aceite; pública, segue na
 * hora. Voltar a pública aceita os pedidos que esperavam (ICM 80).
 */
function privacyMarkup() {
  if (!profile?.enabled || isPrivate === null) return "";
  return `<h2 class="ps-me-title">Privacidade</h2><label class="ps-check ps-mix"><input type="checkbox" id="pf-private"${isPrivate ? " checked" : ""}${privacyBusy ? " disabled" : ""}><span>Conta privada: só quem você aceitar vê as suas pesquisas e segue você. Pública, qualquer pessoa segue na hora.</span></label><p class="ps-muted" id="pf-private-note" role="status"${privacyNote ? "" : " hidden"}>${escapeText(privacyNote)}</p>`;
}

async function savePrivacy(checked) {
  const key = readIdentityKey();
  if (key !== owner || privacyBusy) {
    // Nada foi gravado: a caixa volta ao que vale.
    render({ target: "#pf-private" });
    return;
  }
  privacyBusy = true;
  privacyNote = "";
  const mine = run;
  try {
    const result = await setPrivacy(key, checked);
    if (mine !== run) return;
    isPrivate = result?.private === true;
    privacyNote = isPrivate
      ? "Conta privada. Pedidos novos para seguir aparecem em Atividade."
      : `Conta pública.${result?.accepted ? ` ${result.accepted === 1 ? "1 pedido que esperava foi aceito." : `${result.accepted} pedidos que esperavam foram aceitos.`}` : ""}`;
  } catch (error) {
    if (mine !== run) return;
    privacyNote = socialRefusal(error, "Não deu para mudar agora. Tente de novo.");
  }
  privacyBusy = false;
  render({ target: "#pf-private" });
}

const mixMarkup = () => `<h2 class="ps-me-title">Votação</h2><label class="ps-check ps-mix"><input type="checkbox" id="pf-mix"${mixEnabled() ? " checked" : ""}><span>Misturar pesquisas: de tempos em tempos, os duelos passam para outra pesquisa aberta.</span></label>`;

main.addEventListener("change", (event) => {
  if (event.target.id === "pf-private") {
    savePrivacy(event.target.checked);
    return;
  }
  if (event.target.id === "pf-mix") {
    setMixEnabled(event.target.checked);
    return;
  }
  if (event.target.id === "pf-consent") form = { ...form, consent: event.target.checked };
  else if (event.target.name === "survey") {
    const surveys = new Set(form.surveys);
    if (event.target.checked) surveys.add(event.target.value);
    else surveys.delete(event.target.value);
    form = { ...form, surveys };
    refreshPreview();
  }
});

main.addEventListener("submit", (event) => {
  if (event.target.id !== "pf-form") return;
  event.preventDefault();
  submit();
});

const menu = mountSiteMenu({ current: "profile", onIdentityChange: load });

document.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "menu") menu.open(event.target.closest("[data-action]"));
  else if (action === "reload") load();
  else if (action === "copy" && phase === "ready" && profile?.enabled) copyLink();
  else if (action === "disable" && !busy && phase === "ready" && profile?.enabled) save({ enabled: false }, "Perfil desligado. Ninguém mais vê as suas escolhas pelo link.");
});

// Outra aba entrou, saiu ou trocou de conta: a página acompanha, sem gravar nada.
window.addEventListener("storage", (event) => {
  if ((event.key === IDENTITY_KEY || event.key === null) && readIdentityKey() !== owner) load();
});

load();

import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { IDENTITY_KEY, readIdentityKey as readKey, signInWithGoogleCredential } from "./account-session.js";
import { endSession } from "./api.js";
import { googleClientId, mountGoogleButton } from "./google-login.js";
import { PANEL_MARK_KEY, clearPanelMark, hasPanelMark } from "./panel-signal.js";
import { safeStorage } from "./safe-storage.js";

// Menu do site (ICM 69, #331). Abrir o menu não grava nada: ele só lê a chave
// do aparelho para saber se há uma conta Google. Entrar e sair usam as rotas
// que a capa antiga já usava.

const GOOGLE_SESSION_PREFIX = "pms_";

/**
 * Próximas pesquisas: só anúncio, sem página, data nem cartas. A lista está
 * vazia: "Roupas" saiu quando ganhou pesquisa própria (ICM 73, #345), e
 * "Famosos e influenciadores", na ICM 74 (#348). Com a lista vazia, nem o menu
 * nem a capa mostram "Em breve".
 */
export const UPCOMING_SURVEYS = Object.freeze([]);

const escapeText = (value = "") => String(value).replace(
  /[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
);

const MENU_ICON = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14"/></svg>';
const CLOSE_ICON = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>';

/**
 * A sessão Google começa com `pms_`; a chave de quem responde sem conta, com
 * `pm2_`. O prefixo basta para o menu, sem consultar o servidor.
 */
export function accountKind(key) {
  const value = String(key ?? "").trim();
  if (!value) return "none";
  return value.startsWith(GOOGLE_SESSION_PREFIX) ? "google" : "anonymous";
}

export const menuButtonMarkup = () => `<button class="pm-menu-btn" type="button" data-action="menu" aria-haspopup="dialog" aria-label="Abrir menu">${MENU_ICON}</button>`;

/** Os anúncios das próximas pesquisas. Sem nenhuma, não sai nada. */
export const upcomingMarkup = (names = UPCOMING_SURVEYS) => names
  .map((name) => `<div class="pm-item is-soon"><span>${escapeText(name)}</span><em class="pm-tag">Em breve</em></div>`)
  .join("");

/** O bloco "Em breve" da capa: o rótulo e os anúncios. Sem anúncio, não sai nem o rótulo. */
export const upcomingSectionMarkup = (names = UPCOMING_SURVEYS) => (names.length
  ? `<p class="ps-label ps-home-label">Em breve</p>${upcomingMarkup(names)}`
  : "");

function accountMarkup({ account, googleReady, busy, error }) {
  const alert = error ? `<p class="pm-error" role="alert">${escapeText(error)}</p>` : "";
  if (account === "google") {
    return `<div class="pm-account">${alert}<p class="pm-account-state" role="status">Você entrou com Google.</p>
      <button class="ps-btn ps-btn--ghost" type="button" data-menu="signout"${busy ? " disabled" : ""}>${busy ? "Saindo…" : "Sair da conta"}</button></div>`;
  }
  if (!googleReady) return "";
  return `<div class="pm-account">${alert}<div class="pm-google${busy ? " is-busy" : ""}" id="pm-google"><span>${busy ? "Confirmando…" : "Carregando Google…"}</span></div>
    <p class="pm-account-hint">Para responder, entre e cadastre o CPF.</p></div>`;
}

/**
 * A marcação do painel. `account` é o resultado de `accountKind`; `current`
 * diz onde a pessoa está: `"home"`, `"how"`, `"credits"`, `"profile"` ou o
 * código de uma pesquisa. "Meu perfil" (ICM 76, #354) só aparece com conta
 * Google. `surveys` são as pesquisas, na ordem da capa; cada uma tem
 * endereço próprio. `upcoming` são os anúncios das próximas pesquisas.
 * `panel` diz se o aparelho tem a marca do painel interno (ICM 89, #381): só
 * com ela, e com conta Google, o item "Painel" aparece.
 */
export function menuMarkup({ account = "none", googleReady = false, busy = false, error = "", current = "", surveys = PHOTO_SURVEYS, upcoming = UPCOMING_SURVEYS, panel = false } = {}) {
  const here = (page) => (current === page ? ' aria-current="page"' : "");
  const surveyLinks = surveys
    .map((survey) => `<a class="pm-item" href="./?p=${encodeURIComponent(survey.id)}"${here(survey.id)}><span>${escapeText(survey.question)}</span><small class="pm-sub">${escapeText(survey.subject)}</small></a>`)
    .join("");
  return `<div class="pm-menu-top"><a class="ps-brand" href="./" aria-label="PoliMatch, início">Poli<b>Match</b></a><button class="pm-menu-btn" type="button" data-menu="close" aria-label="Fechar menu">${CLOSE_ICON}</button></div>
    <p class="pm-group">Pesquisas</p>
    ${surveyLinks}${upcomingMarkup(upcoming)}
    <p class="pm-group">PoliMatch</p>
    <a class="pm-item" href="./"${here("home")}><span>Início</span><i aria-hidden="true">›</i></a>
    ${account === "google" ? `<a class="pm-item" href="./?v=perfil"${here("profile")}><span>Meu perfil</span><i aria-hidden="true">›</i></a><a class="pm-item" href="./meu-perfil.html"><span>Editar perfil</span><i aria-hidden="true">›</i></a>` : ""}
    ${account === "google" && panel === true ? `<a class="pm-item" href="./painel.html"${here("panel")}><span>Painel</span><i aria-hidden="true">›</i></a>` : ""}
    <a class="pm-item" href="./como-funciona.html"${here("how")}><span>Como funciona</span><i aria-hidden="true">›</i></a>
    <a class="pm-item" href="./creditos.html"${here("credits")}><span>Créditos das fotos</span><i aria-hidden="true">›</i></a>
    ${accountMarkup({ account, googleReady, busy, error })}`;
}

// Rodapé fixo (ICM 77, #356; desde a ICM 79, #359, e a ICM 81, #360, como o
// do Instagram, decisão 0010, desenho 9): "Início" (o feed), "Buscar",
// "Criar" (+), "Atividade" e "Perfil", só para quem entrou com Google.
const icon = (path) => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const HOME_ICON = icon('<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>');
const SEARCH_ICON = icon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>');
const CREATE_ICON = icon('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M12 8v8M8 12h8"/>');
const ACTIVITY_ICON = icon('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>');
const PROFILE_ICON = icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>');

export const TABS = Object.freeze([
  Object.freeze({ id: "home", href: "./", label: "Início", icon: HOME_ICON }),
  Object.freeze({ id: "search", href: "./?v=buscar", label: "Buscar", icon: SEARCH_ICON }),
  Object.freeze({ id: "create", href: "./?v=criar", label: "Criar", icon: CREATE_ICON }),
  Object.freeze({ id: "activity", href: "./?v=atividade", label: "Atividade", icon: ACTIVITY_ICON }),
  Object.freeze({ id: "profile", href: "./?v=perfil", label: "Perfil", icon: PROFILE_ICON }),
]);

/**
 * A marcação do rodapé. Só sai com conta Google; sem ela, texto vazio.
 * `current` diz o botão da página atual ("home", "search", "create",
 * "activity" ou "profile"), marcado com `aria-current="page"`. Numa pesquisa
 * e no perfil de outra pessoa nenhum é a página atual.
 */
export function tabBarMarkup({ account = "none", current = "" } = {}) {
  if (account !== "google") return "";
  return TABS.map((tab) => `<a class="pm-tab${tab.id === "create" ? " pm-tab--create" : ""}" href="${tab.href}"${current === tab.id ? ' aria-current="page"' : ""}>${tab.icon}<span>${tab.label}</span></a>`).join("");
}

/**
 * Monta o rodapé fixo e devolve como atualizá-lo. A classe `pm-has-tabbar` no
 * `body` dá às telas o espaço de baixo, para o rodapé não cobrir botão. O
 * rodapé acompanha a conta: entrar, sair e a outra aba.
 */
function mountTabBar(currentPage) {
  const nav = document.createElement("nav");
  nav.className = "pm-tabbar";
  nav.setAttribute("aria-label", "Atalhos");
  document.body.append(nav);
  function refresh() {
    const markup = tabBarMarkup({ account: accountKind(readKey()), current: currentPage() });
    if (nav.innerHTML !== markup) nav.innerHTML = markup;
    nav.hidden = !markup;
    document.body.classList.toggle("pm-has-tabbar", Boolean(markup));
  }
  refresh();
  window.addEventListener("storage", (event) => {
    if (event.key === IDENTITY_KEY || event.key === null) refresh();
  });
  return refresh;
}

/**
 * Monta o menu dentro de `host` e devolve como abri-lo. `onIdentityChange` é
 * chamada depois de a pessoa entrar ou sair, com a chave do aparelho já
 * atualizada. Desde a ICM 77 (#356) o menu monta também o rodapé de quem
 * entrou com Google.
 */
export function mountSiteMenu({ host = document.body, current = "", onIdentityChange = () => {} } = {}) {
  // `current` pode ser um valor ou uma função: a página da pesquisa troca de
  // pesquisa sem recarregar.
  const currentPage = () => (typeof current === "function" ? current() : current);
  const dialog = document.createElement("dialog");
  dialog.className = "pm-menu";
  dialog.setAttribute("aria-label", "Menu");
  // O foco entra no painel, não no primeiro item: nada aparece destacado ao abrir.
  dialog.tabIndex = -1;
  host.append(dialog);
  const state = { busy: false, error: "" };
  let opener = null;
  const refreshTabBar = mountTabBar(currentPage);
  // Sem `showModal` (Safari antes do 15.4) o painel abre pelo atributo: perde
  // o foco preso, mas continua sendo a saída de quem precisa entrar na conta.
  const modal = typeof dialog.showModal === "function" && typeof dialog.close === "function";
  const isOpen = () => dialog.hasAttribute("open");

  function render() {
    const account = accountKind(readKey());
    const googleReady = Boolean(googleClientId());
    // "Painel" aparece com conta Google e a marca que a entrada gravou no
    // aparelho. O menu não pergunta nada ao servidor por causa disso.
    const panel = account === "google" && hasPanelMark();
    dialog.innerHTML = menuMarkup({ account, googleReady, busy: state.busy, error: state.error, current: currentPage(), panel });
    // Trocar o conteúdo leva embora o elemento que tinha o foco: ele volta ao painel.
    if (isOpen() && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    if (account !== "google" && googleReady && !state.busy) mountGoogle();
  }

  async function mountGoogle() {
    const slot = dialog.querySelector("#pm-google");
    if (!slot) return;
    try {
      await mountGoogleButton(slot, { callback: signIn });
    } catch (error) {
      if (!isOpen() || !slot.isConnected) return;
      slot.innerHTML = `<button class="ps-link" type="button" data-menu="retry-google">Tentar carregar o Google de novo</button>`;
      state.error = error.message || "Não foi possível abrir o Google agora.";
      const alert = document.createElement("p");
      alert.className = "pm-error";
      alert.setAttribute("role", "alert");
      alert.textContent = state.error;
      slot.before(alert);
    }
  }

  async function signIn(response) {
    if (!response?.credential || state.busy) return;
    state.busy = true;
    state.error = "";
    render();
    try {
      await signInWithGoogleCredential(response.credential);
    } catch (error) {
      state.busy = false;
      state.error = error.status === 0 ? "Não conseguimos falar com o servidor. Tente de novo." : "Não foi possível entrar agora. Tente de novo.";
      render();
      return;
    }
    state.busy = false;
    render();
    refreshTabBar();
    onIdentityChange();
  }

  async function signOut() {
    if (state.busy) return;
    state.busy = true;
    state.error = "";
    render();
    const key = readKey();
    try {
      await endSession(key);
    } catch (error) {
      // Sessão que o servidor já não reconhece não tem o que revogar: o
      // aparelho esquece mesmo assim. Com qualquer outra falha a sessão fica,
      // para não sobrar uma sessão viva sem ninguém para encerrá-la.
      if (error.status !== 401) {
        state.busy = false;
        state.error = error.status === 0 ? "Não conseguimos falar com o servidor. Você continua na conta." : "Não foi possível sair agora. Tente de novo.";
        render();
        return;
      }
    }
    // Só esquece a sessão que acabou de encerrar: outra aba pode ter entrado
    // de novo enquanto o servidor respondia. A marca do painel sai junto.
    if (readKey() === key) {
      clearPanelMark();
      safeStorage.remove(IDENTITY_KEY);
    }
    state.busy = false;
    render();
    refreshTabBar();
    onIdentityChange();
  }

  function open(trigger = null) {
    if (isOpen()) return;
    opener = trigger;
    state.error = "";
    render();
    if (modal) dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.focus({ preventScroll: true });
  }

  function closed() {
    // O botão que abriu pode ter saído da tela enquanto o menu estava aberto.
    const target = opener?.isConnected ? opener : document.querySelector('[data-action="menu"]') || document.querySelector("h1");
    target?.focus({ preventScroll: true });
    opener = null;
  }

  function close() {
    if (!isOpen()) return;
    if (modal) dialog.close();
    else {
      dialog.removeAttribute("open");
      closed();
    }
  }

  dialog.addEventListener("close", closed);
  // Sem `showModal` o navegador não fecha no Esc nem prende o foco: o Esc é
  // ouvido no documento, onde quer que o foco esteja.
  if (!modal) {
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && isOpen()) close();
    });
  }

  dialog.addEventListener("click", (event) => {
    const action = event.target.closest("[data-menu]")?.dataset.menu;
    if (action === "close") close();
    else if (action === "signout") signOut();
    else if (action === "retry-google") {
      state.error = "";
      render();
    } else if (event.target.closest("a[href]")) close();
  });

  // A outra aba entrou ou saiu: o menu aberto acompanha, com a marca do painel.
  window.addEventListener("storage", (event) => {
    if ((event.key === IDENTITY_KEY || event.key === PANEL_MARK_KEY || event.key === null) && isOpen() && !state.busy) render();
  });

  // `refresh` refaz o rodapé: a página da pesquisa troca de visão sem
  // recarregar, e a marcação de "Início" acompanha.
  return { open, close, refresh: refreshTabBar };
}

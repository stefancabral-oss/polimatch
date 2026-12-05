import { cityByName, searchCities } from "../../shared/city-search.js";
import { municipiosIndex } from "../../shared/municipios-index.js";

// O campo da cidade (ICM 88, #377): a pessoa digita o começo do nome e escolhe
// na lista de municípios do estado. É o mesmo no cadastro e na tela de
// atualização. O que vale é o código do município: texto que não é da lista
// não vira cidade.
//
// A lista de municípios não entra no pacote principal. Ela é um arquivo à
// parte, baixado na primeira vez em que um formulário com estado escolhido
// aparece, e fica na memória da página.

export const CITY_INPUT_ID = "ps-city";
export const CITY_LIST_ID = "ps-city-list";
export const CITY_HINT_ID = "ps-city-hint";

const escapeText = (value = "") => String(value).replace(
  /[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
);

/**
 * Em que pé está o campo: `idle` (falta o estado), `loading` (a lista está
 * chegando), `ready` (dá para digitar) ou `failed` (a lista não chegou).
 */
export function cityFieldStatus({ state = "", loaded = false, failed = false } = {}) {
  if (!state) return "idle";
  if (loaded) return "ready";
  return failed ? "failed" : "loading";
}

const PLACEHOLDERS = Object.freeze({
  idle: "Escolha o estado primeiro",
  loading: "Carregando cidades…",
  ready: "Digite o começo do nome",
  failed: "Lista de cidades indisponível",
});

export const CITY_HINTS = Object.freeze({
  pick: "Escolha a cidade na lista.",
  none: "Nenhuma cidade com esse nome neste estado.",
  failed: "Não foi possível carregar a lista de cidades.",
});

const RETRY = '<button class="ps-link" data-action="city-retry" type="button">Tentar de novo</button>';

/**
 * O campo: o rótulo, a caixa de texto com a lista de sugestões embaixo e uma
 * linha de aviso. `cityText` é o que está escrito na caixa. `invalid` marca o
 * campo citado pela última recusa, que aponta para o aviso da tela.
 *
 * A linha de aviso está sempre na tela, vazia quando não há o que dizer: o
 * aviso que aparece quando a pessoa sai do campo não empurra o que vem
 * embaixo. Sem isso, o toque em "Concluir" com o campo em foco moveria o
 * botão debaixo do dedo, e o toque não valeria.
 */
export function cityFieldMarkup({ cityText = "", status = "idle", invalid = false } = {}) {
  const ready = status === "ready";
  const failed = status === "failed";
  return `<div class="ps-field ps-city" data-city-field data-status="${escapeText(status)}">
    <label class="ps-flabel" for="${CITY_INPUT_ID}">Cidade</label>
    <div class="ps-combo">
      <input class="ps-input" id="${CITY_INPUT_ID}" name="city" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${CITY_LIST_ID}" aria-required="true" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${PLACEHOLDERS[status] || PLACEHOLDERS.idle}"${status === "loading" ? ' aria-busy="true"' : ""}${invalid ? ' aria-invalid="true" aria-describedby="ps-notice"' : ""}${ready ? "" : " disabled"} value="${ready ? escapeText(cityText) : ""}">
      <ul class="ps-city-list" id="${CITY_LIST_ID}" role="listbox" aria-label="Cidades" hidden></ul>
    </div>
    <p class="ps-city-hint" id="${CITY_HINT_ID}" role="status">${failed ? `${CITY_HINTS.failed} ${RETRY}` : ""}</p>
  </div>`;
}

/** As sugestões da lista: uma opção por cidade, com a ativa marcada. */
export function cityOptionsMarkup(options, active = -1) {
  return options
    .map((city, index) => `<li class="ps-city-option" id="${CITY_LIST_ID}-${index}" role="option" data-city="${escapeText(city.code)}" aria-selected="${index === active}">${escapeText(city.name)}</li>`)
    .join("");
}

/** A opção ativa depois de uma tecla de seta, Home ou End; a lista dá a volta. */
export function nextActive(active, count, key) {
  if (!Number.isInteger(count) || count < 1) return -1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowDown") return active < 0 || active >= count - 1 ? 0 : active + 1;
  if (key === "ArrowUp") return active <= 0 ? count - 1 : active - 1;
  return active;
}

/**
 * O que fica no formulário quando a pessoa sai do campo sem tocar numa
 * sugestão. O nome escrito por inteiro, com ou sem acento, vale como escolha.
 * Outro texto fica na caixa, sem cidade: o envio é recusado até ela escolher.
 */
export function settleCity(cities, { city = null, cityText = "" } = {}) {
  if (city !== null) return { city, cityText, hint: "" };
  if (!String(cityText).trim()) return { city: null, cityText: "", hint: "" };
  const exact = cityByName(cities, cityText);
  return exact ? { city: exact.code, cityText: exact.name, hint: "" } : { city: null, cityText, hint: CITY_HINTS.pick };
}

/**
 * Baixa o arquivo de municípios e devolve `{ citiesOfState, isCityOfState }`.
 * É um `fetch` comum, e não um `import()`: o navegador guarda a falha de um
 * `import()` e não busca o mesmo endereço outra vez, e aí "Tentar de novo"
 * nunca teria como dar certo. Resposta que não é a lista (erro do servidor,
 * outra página no lugar, arquivo pela metade) conta como falha.
 */
export async function loadCityLists(url, fetcher = globalThis.fetch) {
  const response = await fetcher(url);
  if (!response?.ok) throw new Error(`lista de municípios: resposta ${response?.status}`);
  return municipiosIndex(await response.json());
}

/**
 * Liga o campo à página. Os eventos são ouvidos em `root`, porque a página
 * redesenha a tela inteira a cada passo.
 *
 * - `enabled()`: há um formulário com o campo na tela e ele aceita toque.
 * - `read()`: `{ state, city, cityText }` do formulário que está na tela.
 * - `write(patch)`: grava `city` e `cityText` nesse formulário.
 * - `load()`: promessa de `{ citiesOfState, isCityOfState }`; a página passa
 *   `loadCityLists` com o endereço do arquivo.
 */
export function mountCityField({ root, enabled, read, write, load }) {
  let lists = null;
  let failed = false;
  let pending = null;
  // As sugestões da lista aberta e a opção ativa. A página redesenha a tela
  // por conta própria: o que diz se a lista está aberta é a tela (`isOpen`).
  let options = [];
  let active = -1;
  // O toque em "Tentar de novo" leva o foco para o campo quando a lista chega.
  let focusAfterLoad = false;

  const input = () => root.querySelector(`#${CITY_INPUT_ID}`);
  const list = () => root.querySelector(`#${CITY_LIST_ID}`);
  const hint = () => root.querySelector(`#${CITY_HINT_ID}`);
  const cities = () => (lists ? lists.citiesOfState(read().state) : []);
  const isOpen = () => {
    const target = list();
    return Boolean(target && !target.hidden && options.length);
  };
  const status = (state = read().state) => cityFieldStatus({ state, loaded: Boolean(lists), failed });

  function showHint(text) {
    const target = hint();
    if (target && target.textContent !== text) target.textContent = text;
  }

  function close() {
    options = [];
    active = -1;
    const target = list();
    if (target) {
      target.hidden = true;
      target.replaceChildren();
    }
    const field = input();
    if (field) {
      field.setAttribute("aria-expanded", "false");
      field.removeAttribute("aria-activedescendant");
    }
  }

  function mark() {
    const field = input();
    const target = list();
    if (!field || !target) return;
    for (const [index, option] of [...target.children].entries()) option.setAttribute("aria-selected", String(index === active));
    if (active < 0) field.removeAttribute("aria-activedescendant");
    else {
      field.setAttribute("aria-activedescendant", `${CITY_LIST_ID}-${active}`);
      target.children[active]?.scrollIntoView({ block: "nearest" });
    }
  }

  // A lista abre embaixo do campo. Se não couber na parte visível da tela, a
  // página rola até o campo ficar no alto, com a lista à vista.
  function reveal() {
    const wrapper = root.querySelector("[data-city-field]");
    const target = list();
    if (!wrapper || !target) return;
    const visible = window.visualViewport?.height || window.innerHeight;
    const box = target.getBoundingClientRect();
    if (box.bottom > visible || wrapper.getBoundingClientRect().top < 0) wrapper.scrollIntoView({ block: "start" });
  }

  function open(found) {
    const field = input();
    const target = list();
    if (!field || !target) return;
    if (!found.length) {
      close();
      return;
    }
    const wasOpen = !target.hidden;
    options = found;
    active = 0;
    target.innerHTML = cityOptionsMarkup(options, active);
    target.hidden = false;
    field.setAttribute("aria-expanded", "true");
    mark();
    if (!wasOpen) reveal();
  }

  function suggest() {
    const field = input();
    if (!field) return;
    const found = searchCities(cities(), field.value);
    open(found);
    showHint(field.value.trim() && !found.length ? CITY_HINTS.none : "");
  }

  function choose(city) {
    const field = input();
    write({ city: city.code, cityText: city.name });
    if (field) {
      field.value = city.name;
      field.removeAttribute("aria-invalid");
    }
    close();
    showHint("");
  }

  /** Acerta o campo com o que a pessoa deixou escrito. Devolve o que ficou no formulário. */
  function settle() {
    const current = read();
    if (!lists) return current;
    const settled = settleCity(cities(), current);
    if (settled.city !== current.city || settled.cityText !== current.cityText) write({ city: settled.city, cityText: settled.cityText });
    const field = input();
    if (field && status() === "ready") {
      if (field.value !== settled.cityText) field.value = settled.cityText;
      close();
      showHint(settled.hint);
    }
    return read();
  }

  /** Redesenha só o campo, no lugar: o resto do formulário fica como está. */
  function refresh() {
    const wrapper = root.querySelector("[data-city-field]");
    if (!wrapper) return;
    const invalid = input()?.getAttribute("aria-invalid") === "true";
    options = [];
    active = -1;
    wrapper.outerHTML = cityFieldMarkup({ cityText: read().cityText, status: status(), invalid });
  }

  /**
   * Garante a lista de municípios. Chamado quando um formulário com estado
   * aparece e quando a pessoa escolhe o estado. Uma falha fica no campo, com
   * o botão de tentar de novo; o resto do formulário segue funcionando.
   *
   * Depois de uma falha, só há pedido novo com `again`: quando a pessoa age
   * (abre a tela, troca o estado, toca em "Tentar de novo"). Redesenhar o
   * formulário, sozinho, não pede a lista outra vez.
   */
  function ensure({ again = false } = {}) {
    if (lists || pending || !read().state) return pending || Promise.resolve();
    if (failed && !again) return Promise.resolve();
    failed = false;
    pending = Promise.resolve()
      .then(load)
      .then((module) => {
        if (typeof module?.citiesOfState !== "function" || typeof module?.isCityOfState !== "function") throw new Error("lista de cidades incompleta");
        lists = module;
      })
      .catch(() => {
        failed = true;
      })
      .then(() => {
        pending = null;
        if (!enabled()) return;
        refresh();
        if (!focusAfterLoad) return;
        focusAfterLoad = false;
        (status() === "ready" ? input() : root.querySelector('[data-action="city-retry"]'))?.focus();
      });
    return pending;
  }

  root.addEventListener("input", (event) => {
    if (event.target.id !== CITY_INPUT_ID || !enabled() || !lists) return;
    // Mexer no texto desfaz a escolha: só vale cidade tocada na lista.
    write({ city: null, cityText: event.target.value });
    suggest();
  });

  root.addEventListener("focusin", (event) => {
    if (event.target.id !== CITY_INPUT_ID || !enabled() || !lists) return;
    // Com cidade escolhida a lista fica fechada. Sem cidade, volta a sugerir
    // pelo que está escrito (num estado de uma cidade só, ela já aparece).
    if (read().city === null) suggest();
  });

  root.addEventListener("focusout", (event) => {
    if (event.target.id !== CITY_INPUT_ID || !enabled()) return;
    settle();
  });

  root.addEventListener("keydown", (event) => {
    if (event.target.id !== CITY_INPUT_ID || !enabled() || !lists) return;
    const opened = isOpen();
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      if (!opened) {
        // As setas abrem a lista; Home e End, com ela fechada, andam no texto.
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (read().city === null) suggest();
        }
        return;
      }
      event.preventDefault();
      active = nextActive(active, options.length, event.key);
      mark();
    } else if (event.key === "Enter" && opened) {
      // Com a lista aberta, Enter escolhe a cidade ativa e não envia o formulário.
      event.preventDefault();
      if (options[active]) choose(options[active]);
    } else if (event.key === "Escape" && opened) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });

  // O toque numa sugestão não tira o foco da caixa: sem isso, a saída do
  // campo fecharia a lista antes de o toque chegar.
  root.addEventListener("mousedown", (event) => {
    if (event.target.closest?.(`#${CITY_LIST_ID}`)) event.preventDefault();
  });

  root.addEventListener("click", (event) => {
    if (!enabled()) return;
    const option = event.target.closest?.(`#${CITY_LIST_ID} [role="option"]`);
    if (option) {
      const city = options.find((entry) => String(entry.code) === option.dataset.city);
      if (city) choose(city);
      return;
    }
    if (event.target.closest?.('[data-action="city-retry"]')) {
      failed = false;
      focusAfterLoad = true;
      refresh();
      ensure({ again: true });
    }
  });

  return {
    /** Em que pé está o campo para esse estado: entra na marcação do formulário. */
    status,
    ensure,
    refresh,
    settle,
    /** A conferência da cidade, quando a lista já chegou; antes disso, nenhuma cidade vale. */
    isCityOfState: (state, code) => Boolean(lists) && lists.isCityOfState(state, code),
  };
}

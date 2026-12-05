import { safeStorage } from "./safe-storage.js";

// A marca do painel interno (ICM 89, #381, decisão 0018). O servidor diz se a
// sessão abre o painel num lugar só: a resposta da entrada com Google, com
// `panel: true`. Em toda entrada com Google o aplicativo grava ou apaga esta
// marca no aparelho; ao sair da conta, apaga. O menu mostra "Painel" quando a
// conta é Google e a marca existe, sem pedido nenhum ao servidor.
//
// A marca é uma chave própria, no mesmo armazenamento da sessão, com valor
// fixo: não leva e-mail, nome, sessão nem data. É a única coisa do painel que
// fica no aparelho, e não abre nada: quem decide é o servidor, a cada pedido.
// Uma marca que sobrou (a permissão dura 12 horas) só muda o aviso da página.

export const PANEL_MARK_KEY = "polimatch:v3:panel-mark";
const PANEL_MARK_VALUE = "1";

/**
 * Lê direto do navegador, como a chave da conta: vale o que está no aparelho
 * agora, inclusive o que outra aba mudou. A cópia em memória só serve quando
 * o navegador não deixa guardar nada.
 */
export function hasPanelMark() {
  try {
    if (window.localStorage.getItem(PANEL_MARK_KEY) === PANEL_MARK_VALUE) return true;
    return safeStorage.persistent ? false : safeStorage.get(PANEL_MARK_KEY) === PANEL_MARK_VALUE;
  } catch {
    return safeStorage.get(PANEL_MARK_KEY) === PANEL_MARK_VALUE;
  }
}

/** Grava a marca quando a entrada trouxe `panel: true`; com qualquer outra coisa, apaga. */
export function setPanelMark(opens) {
  if (opens === true) safeStorage.set(PANEL_MARK_KEY, PANEL_MARK_VALUE);
  else safeStorage.remove(PANEL_MARK_KEY);
}

/** Apaga a marca: na saída da conta. */
export function clearPanelMark() {
  safeStorage.remove(PANEL_MARK_KEY);
}

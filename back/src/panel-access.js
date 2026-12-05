// Quem abre o painel interno (ICM 89, #381, decisão 0018). Módulo puro: a
// lista vem de uma variável de ambiente do servidor e a regra só compara
// texto, na memória. O e-mail da conta Google nunca sai daqui: não é gravado,
// não vai para log e não volta em resposta. O que fica no banco é só a hora
// até a qual a sessão nascida na entrada abre o painel.

/** A variável com os e-mails das contas Google que abrem o painel, separados por vírgula. */
export const PANEL_EMAILS_ENV = "POLIMATCH_PANEL_EMAILS";
/** Quanto dura a permissão depois da entrada com Google. */
export const PANEL_SESSION_HOURS = 12;
/**
 * Limite de pedidos às rotas do painel, por processo, na mesma janela fixa de
 * um minuto dos relatos de erro do navegador: por sessão que abre e ao todo.
 */
export const PANEL_LIMITS = Object.freeze({ perReaderPerMinute: 120, globalPerMinute: 600 });

const normalize = (value) => (typeof value === "string" ? value.trim().toLowerCase() : "");

/** A lista, sem espaços em volta, em minúsculas, sem entradas vazias nem repetidas. */
export function panelEmails(value) {
  const list = String(value ?? "").split(",").map(normalize).filter(Boolean);
  return Object.freeze([...new Set(list)]);
}

/**
 * A conta abre o painel: a lista não está vazia, o Google diz que o e-mail é
 * conferido (só `true` vale) e o e-mail está na lista, sem diferença de
 * maiúscula e sem espaços em volta.
 */
export function panelAllows(list, { email, emailVerified } = {}) {
  if (!Array.isArray(list) || !list.length || emailVerified !== true) return false;
  const wanted = normalize(email);
  return wanted !== "" && list.includes(wanted);
}

/** Até quando a sessão nascida em `now` abre o painel. */
export function panelUntil(now) {
  const at = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(at.getTime())) throw new TypeError("instante inválido");
  return new Date(at.getTime() + PANEL_SESSION_HOURS * 60 * 60 * 1000);
}

/**
 * A regra ligada ao ambiente do servidor. A variável é lida a cada pergunta:
 * lista esvaziada desliga o painel na hora, mesmo para sessão já marcada. A
 * lista só é montada de novo quando o texto da variável muda.
 */
export function createPanelAccess(env = process.env) {
  let raw = null;
  let list = panelEmails("");
  const current = () => {
    const value = String(env?.[PANEL_EMAILS_ENV] ?? "");
    if (value !== raw) {
      raw = value;
      list = panelEmails(value);
    }
    return list;
  };
  return Object.freeze({
    /** Há ao menos uma conta na lista. Sem nenhuma, o painel está desligado para todos. */
    enabled: () => current().length > 0,
    allows: (identity) => panelAllows(current(), identity),
    until: panelUntil,
  });
}

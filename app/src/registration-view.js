import {
  AGE_RANGES,
  CONSENT_TEXT,
  CONSENT_VERSION,
  GENDERS,
  STATES,
  validateRegistration,
  validateRegistrationUpdate,
} from "../../shared/registration.js";
import { cityFieldMarkup } from "./city-field.js";

// Telas do cadastro com CPF (ICM 71, #336): a entrada com Google e o
// formulário. Só marcação e texto; quem fala com o servidor é a página da
// pesquisa. O CPF digitado vive na memória da página até o envio e nunca é
// escrito no aparelho.
//
// Desde a ICM 88 (#377) o formulário pede a cidade, depois do estado, e há a
// tela curta de atualização para quem se cadastrou antes disso.

const escapeText = (value = "") => String(value).replace(
  /[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
);

// `city` é o código do município escolhido na lista (`null` sem escolha);
// `cityText` é o que está escrito no campo da cidade.
export const EMPTY_REGISTRATION_FORM = Object.freeze({ cpf: "", ageRange: "", gender: "", state: "", city: null, cityText: "", consent: false });

const BACK_LINK = '<div class="ps-stack"><a class="ps-btn ps-btn--ghost" href="./">Voltar</a></div>';

/** A entrada: o lugar do botão do Google e a volta para a capa. */
export function signInMarkup({ googleReady = false, busy = false } = {}) {
  if (!googleReady) {
    return `<p class="ps-notice" role="alert">A entrada com Google não está disponível agora. Tente de novo mais tarde.</p>${BACK_LINK}`;
  }
  return `<div class="ps-gate"><div class="pm-google${busy ? " is-busy" : ""}" id="ps-google"><span>${busy ? "Confirmando…" : "Carregando Google…"}</span></div>
    <p class="ps-muted ps-cta-note">O cadastro é feito uma vez só. Depois, é só entrar.</p></div>${BACK_LINK}`;
}

const chips = (field, list, selected) => list
  .map((item) => `<button class="ps-chip" type="button" data-field="${field}" data-value="${escapeText(item.id)}" aria-pressed="${item.id === selected}">${escapeText(item.label)}</button>`)
  .join("");

const wrongWhen = (invalid) => (field) => (invalid === field ? ' aria-invalid="true" aria-describedby="ps-notice"' : "");

// O estado, a cidade e a caixa de aceite são os mesmos no cadastro e na
// atualização: uma tela só aparece de cada vez, com os mesmos ids.
function stateField(form, wrong) {
  const states = STATES.map((uf) => `<option value="${uf}"${uf === form.state ? " selected" : ""}>${uf}</option>`).join("");
  return `<div class="ps-field"><label class="ps-flabel" for="ps-state">Estado</label><select class="ps-input" id="ps-state" name="state" aria-required="true"${wrong("state")}><option value="">Escolha</option>${states}</select></div>`;
}

const consentField = (form, wrong) => `<label class="ps-consent"><input type="checkbox" id="ps-consent" name="consent" aria-required="true"${wrong("consent")}${form.consent ? " checked" : ""}><span>${escapeText(CONSENT_TEXT)}</span></label>`;

/**
 * O formulário, com o que a pessoa já preencheu. `invalid` é o campo da
 * última recusa: ele aponta para o aviso da tela (`#ps-notice`), para o
 * leitor de tela dizer o motivo junto com o campo. `cityStatus` diz em que pé
 * está a lista de cidades (ver `cityFieldStatus`).
 */
export function registrationFormMarkup({ form = EMPTY_REGISTRATION_FORM, busy = false, invalid = "", cityStatus = "idle" } = {}) {
  const described = (field) => (invalid === field ? ' aria-describedby="ps-notice"' : "");
  const wrong = wrongWhen(invalid);
  return `<form class="ps-form" id="ps-register" novalidate autocomplete="off">
    <div class="ps-field"><label class="ps-flabel" for="ps-cpf">CPF</label><input class="ps-input" id="ps-cpf" name="cpf" type="text" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00" aria-required="true"${wrong("cpf")} value="${escapeText(form.cpf)}"></div>
    <div class="ps-field"><p class="ps-flabel" id="ps-age-label">Idade</p><div class="ps-chips" role="group" aria-labelledby="ps-age-label"${described("ageRange")}>${chips("ageRange", AGE_RANGES, form.ageRange)}</div></div>
    <div class="ps-field"><p class="ps-flabel" id="ps-gender-label">Gênero</p><div class="ps-chips" role="group" aria-labelledby="ps-gender-label"${described("gender")}>${chips("gender", GENDERS, form.gender)}</div></div>
    ${stateField(form, wrong)}
    ${cityFieldMarkup({ cityText: form.cityText, status: cityStatus, invalid: invalid === "city" })}
    ${consentField(form, wrong)}
    <p class="ps-muted ps-form-note">Não guardamos o número do CPF, só um código gerado a partir dele, para reconhecer um CPF repetido. Em público só aparece o resultado somado; a sua escolha só aparece no perfil que você ligar.</p>
    <div class="ps-stack"><button class="ps-btn" type="submit"${busy ? " disabled" : ""}>${busy ? "Concluindo…" : "Concluir"}</button><a class="ps-btn ps-btn--ghost" href="./">Voltar</a></div>
  </form>`;
}

/**
 * A tela de atualização (ICM 88, #377), para quem já se cadastrou: o estado,
 * já com o que a pessoa informou, a cidade e o texto novo com a caixa de
 * aceite. O CPF não aparece e não é pedido de novo.
 */
export function registrationUpdateMarkup({ form = EMPTY_REGISTRATION_FORM, busy = false, invalid = "", cityStatus = "idle" } = {}) {
  const wrong = wrongWhen(invalid);
  return `<form class="ps-form" id="ps-update" novalidate autocomplete="off">
    ${stateField(form, wrong)}
    ${cityFieldMarkup({ cityText: form.cityText, status: cityStatus, invalid: invalid === "city" })}
    ${consentField(form, wrong)}
    <div class="ps-stack"><button class="ps-btn" type="submit"${busy ? " disabled" : ""}>${busy ? "Atualizando…" : "Continuar"}</button><a class="ps-btn ps-btn--ghost" href="./">Voltar</a></div>
  </form>`;
}

const FIELD_PROBLEMS = Object.freeze({
  cpf: "Confira o CPF: os números não fecham.",
  ageRange: "Escolha a sua faixa de idade.",
  gender: "Escolha o gênero.",
  state: "Escolha o estado.",
  city: "Escolha a sua cidade na lista.",
  consent: "Marque a autorização para concluir.",
  consentVersion: "Atualize a página para concluir o cadastro.",
});

// Na atualização o botão diz "Continuar": os textos acompanham.
const UPDATE_PROBLEMS = Object.freeze({
  state: FIELD_PROBLEMS.state,
  city: FIELD_PROBLEMS.city,
  consent: "Marque a autorização para continuar.",
  consentVersion: "Atualize a página para continuar.",
});

/**
 * Onde o cursor fica depois de a máscara reescrever o campo: logo depois do
 * mesmo número de dígitos que havia antes dele. Sem isso, corrigir um dígito
 * no meio do CPF jogaria o cursor para o fim.
 */
export function caretAfterDigits(masked, digits) {
  let position = 0;
  let seen = 0;
  while (position < masked.length && seen < digits) {
    if (/\d/.test(masked[position])) seen += 1;
    position += 1;
  }
  return position;
}

// A cidade vai como o código do município, um número inteiro; sem escolha, `null`.
const cityCode = (form) => (Number.isInteger(form?.city) ? form.city : null);

/** O pedido de cadastro: só os campos do contrato, com a versão do texto aceito. */
export function registrationBody(form) {
  const { cpf, ageRange, gender, state, consent } = form;
  return { cpf, ageRange, gender, state, city: cityCode(form), consent, consentVersion: CONSENT_VERSION };
}

/** O pedido de atualização: estado, cidade, aceite e a versão do texto. Nada do CPF. */
export function registrationUpdateBody(form) {
  const { state, consent } = form;
  return { state, city: cityCode(form), consent, consentVersion: CONSENT_VERSION };
}

/**
 * O primeiro campo que falta no formulário, com o texto dele; `null` quando
 * está tudo certo. `isCityOfState` é a conferência da cidade, da lista de
 * municípios que o aplicativo baixa à parte: sem ela, nenhuma cidade vale.
 */
export function registrationProblem(form, { isCityOfState } = {}) {
  const checked = validateRegistration(registrationBody(form), { isCityOfState });
  return checked.ok ? null : { field: checked.field, text: FIELD_PROBLEMS[checked.field] };
}

/** O mesmo, para a tela de atualização. */
export function registrationUpdateProblem(form, { isCityOfState } = {}) {
  const checked = validateRegistrationUpdate(registrationUpdateBody(form), { isCityOfState });
  return checked.ok ? null : { field: checked.field, text: UPDATE_PROBLEMS[checked.field] };
}

// O campo que a recusa do servidor cita, quando ela diz qual é.
const refusedField = (error) => String(error?.body?.current?.field || "");

const SERVER_REFUSALS = Object.freeze({
  CPF_INVALID: FIELD_PROBLEMS.cpf,
  REGISTRATION_INVALID: "Confira idade, gênero, estado e cidade.",
  CONSENT_REQUIRED: FIELD_PROBLEMS.consent,
  CONSENT_VERSION_MISMATCH: FIELD_PROBLEMS.consentVersion,
  CPF_ALREADY_REGISTERED: "Este CPF já tem cadastro em outra conta Google. Entre com a conta usada no cadastro.",
  REGISTRATION_ATTEMPT_LIMIT: "Muitas tentativas de cadastro hoje. Tente de novo amanhã.",
});

const CPF_REFUSALS = Object.freeze(["CPF_INVALID", "CPF_ALREADY_REGISTERED"]);

/**
 * O que fazer com uma recusa do cadastro. `next` diz para onde a pessoa vai:
 * `form` (fica no formulário, com o texto), `signin` (volta para a entrada)
 * ou `start` (a conta já tem cadastro: a pesquisa abre). `field` é o campo
 * que deve receber o foco, quando a recusa é sobre ele. O texto é sempre
 * daqui, nunca o que o servidor mandou.
 */
export function registrationRefusal(error) {
  const status = Number(error?.status) || 0;
  const code = String(error?.code || "");
  const refusal = (next, text, field = "") => ({ next, text, field });
  if (code === "REGISTRATION_EXISTS") return refusal("start", "");
  if (status === 401) return refusal("signin", "Sua sessão venceu. Entre de novo para concluir o cadastro.");
  if (code === "GOOGLE_ACCOUNT_REQUIRED") return refusal("signin", "Entre com Google para fazer o cadastro.");
  // A recusa da cidade (ICM 88, #377) diz o campo: o texto e o foco são dele.
  if (code === "REGISTRATION_INVALID" && refusedField(error) === "city") return refusal("form", FIELD_PROBLEMS.city, "city");
  // As recusas sobre o CPF levam o foco de volta ao campo dele.
  if (Object.hasOwn(SERVER_REFUSALS, code)) return refusal("form", SERVER_REFUSALS[code], CPF_REFUSALS.includes(code) ? "cpf" : "");
  if (status === 429) return refusal("form", "Muitas tentativas agora. Espere um pouco e tente de novo.");
  if (status === 0) return refusal("form", "Não conseguimos falar com o servidor. Confira a conexão e tente de novo.");
  return refusal("form", "Não foi possível concluir o cadastro agora. Tente de novo.");
}

/**
 * O que fazer com uma recusa da atualização do cadastro. `next` diz para onde
 * a pessoa vai: `update` (fica na tela, com o texto), `signin` (a sessão
 * venceu), `register` (a conta não tem cadastro: abre o formulário) ou
 * `continue` (o servidor não tem a rota: é um servidor de antes, e a pessoa
 * segue para o duelo). O texto é sempre daqui, nunca o que o servidor mandou.
 *
 * Rota que não existe é o 404 sem código: é o que o servidor responde quando
 * nenhuma rota casa. Um 404 que traz código é uma recusa de verdade (as
 * pesquisas desligadas, por exemplo) e mostra o aviso de erro, como os outros.
 */
export function registrationUpdateRefusal(error) {
  const status = Number(error?.status) || 0;
  const code = String(error?.code || "");
  const refusal = (next, text, field = "") => ({ next, text, field });
  if (status === 401) return refusal("signin", "Sua sessão venceu. Entre de novo para continuar.");
  if (code === "CPF_REGISTRATION_REQUIRED" || code === "GOOGLE_ACCOUNT_REQUIRED") return refusal("register", "Esta conta ainda não tem cadastro. Faça o cadastro para responder.");
  if (status === 404 && !code && !error?.body?.code) return refusal("continue", "");
  if (code === "REGISTRATION_INVALID") {
    const field = refusedField(error);
    if (field === "city") return refusal("update", UPDATE_PROBLEMS.city, "city");
    return refusal("update", "Confira o estado e a cidade.", field === "state" ? "state" : "");
  }
  if (code === "CONSENT_REQUIRED") return refusal("update", UPDATE_PROBLEMS.consent, "consent");
  if (code === "CONSENT_VERSION_MISMATCH") return refusal("update", UPDATE_PROBLEMS.consentVersion);
  if (status === 429) return refusal("update", "Muitas tentativas agora. Espere um pouco e tente de novo.");
  if (status === 0) return refusal("update", "Não conseguimos falar com o servidor. Confira a conexão e tente de novo.");
  return refusal("update", "Não foi possível atualizar o cadastro agora. Tente de novo.");
}

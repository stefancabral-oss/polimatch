import test from "node:test";
import assert from "node:assert/strict";
import { isCityOfState } from "../../shared/municipios.js";
import { AGE_RANGES, CONSENT_TEXT, CONSENT_VERSION, GENDERS, STATES } from "../../shared/registration.js";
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

// 3550308 é o código do IBGE de um município de SP; 3304557, de um do RJ.
const FILLED = Object.freeze({ cpf: "529.982.247-25", ageRange: "25-34", gender: "mulher", state: "SP", city: 3550308, cityText: "São Paulo", consent: true });
// A conferência da cidade que a página usa depois de baixar a lista.
const CITIES = Object.freeze({ isCityOfState });
const count = (text, pattern) => (text.match(pattern) || []).length;

test("a entrada reserva o lugar do botão do Google e oferece voltar à capa", () => {
  const markup = signInMarkup({ googleReady: true });
  assert.match(markup, /<div class="pm-google" id="ps-google"><span>Carregando Google…<\/span><\/div>/);
  assert.match(markup, /<a class="ps-btn ps-btn--ghost" href="\.\/">Voltar<\/a>/);
  assert.doesNotMatch(markup, /<form|name="cpf"/);
});

test("enquanto o servidor confirma a entrada, o lugar do botão avisa", () => {
  assert.match(signInMarkup({ googleReady: true, busy: true }), /<div class="pm-google is-busy" id="ps-google"><span>Confirmando…<\/span><\/div>/);
});

test("sem o identificador do Google no build, a entrada diz que não dá para entrar agora", () => {
  const markup = signInMarkup({ googleReady: false });
  assert.doesNotMatch(markup, /id="ps-google"/);
  assert.match(markup, /A entrada com Google não está disponível agora\./);
  assert.match(markup, /href="\.\/">Voltar<\/a>/);
});

test("o formulário traz o CPF, as opções do protótipo, o consentimento e Concluir", () => {
  const markup = registrationFormMarkup({ form: EMPTY_REGISTRATION_FORM });
  assert.match(markup, /<form class="ps-form" id="ps-register" novalidate autocomplete="off">/);
  assert.match(markup, /<label class="ps-flabel" for="ps-cpf">CPF<\/label><input class="ps-input" id="ps-cpf" name="cpf" type="text" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000\.000\.000-00" aria-required="true" value="">/);
  for (const item of [...AGE_RANGES, ...GENDERS]) assert.ok(markup.includes(`>${item.label}</button>`), item.label);
  assert.equal(markup.match(/data-field="ageRange"/g).length, AGE_RANGES.length);
  assert.equal(markup.match(/data-field="gender"/g).length, GENDERS.length);
  assert.equal(markup.match(/aria-pressed="false"/g).length, AGE_RANGES.length + GENDERS.length);
  assert.match(markup, /<select class="ps-input" id="ps-state" name="state" aria-required="true"><option value="">Escolha<\/option>/);
  assert.equal(markup.match(/<option /g).length, STATES.length + 1);
  assert.ok(markup.includes(CONSENT_TEXT));
  assert.match(markup, /<input type="checkbox" id="ps-consent" name="consent" aria-required="true">/);
  assert.match(markup, /<button class="ps-btn" type="submit">Concluir<\/button><a class="ps-btn ps-btn--ghost" href="\.\/">Voltar<\/a>/);
  assert.match(markup, /Não guardamos o número do CPF/);
  // Desde o perfil (ICM 76, #354) a escolha de uma pessoa pode aparecer no
  // perfil que ela ligar: a nota diz isso, e não "nunca a escolha". Desde a
  // ICM 88 (#377) a equipe pode ler os dados por pessoa: a nota fala só do
  // que aparece em público, e não diz mais que "só sai o resultado somado".
  assert.ok(markup.includes("<p class=\"ps-muted ps-form-note\">Não guardamos o número do CPF, só um código gerado a partir dele, para reconhecer um CPF repetido. Em público só aparece o resultado somado; a sua escolha só aparece no perfil que você ligar.</p>"));
  assert.doesNotMatch(markup, /nunca a escolha de uma pessoa/);
  assert.doesNotMatch(markup, /Do PoliMatch só sai o resultado somado/);
});

test("o texto do aceite é o da versão atual, palavra por palavra", () => {
  const text = "Autorizo o PoliMatch a usar meu CPF para garantir um voto por pessoa e a guardar minhas escolhas, o tempo que levo em cada uma, as pesquisas que abro, minha faixa de idade, meu gênero, meu estado e minha cidade. O resultado das pesquisas mostra esses dados somados. A equipe do PoliMatch pode analisá-los por pessoa, com o meu nome.";
  assert.equal(CONSENT_VERSION, "2026-12-05");
  assert.equal(CONSENT_TEXT, text);
  for (const markup of [registrationFormMarkup({ form: EMPTY_REGISTRATION_FORM }), registrationUpdateMarkup({ form: EMPTY_REGISTRATION_FORM })]) {
    assert.equal(count(markup, new RegExp(`<span>${text.replace(/[.]/g, "\\.")}</span>`, "g")), 1);
  }
});

test("a cidade vem depois do estado e antes do aceite, e fica parada até haver estado", () => {
  const markup = registrationFormMarkup({ form: EMPTY_REGISTRATION_FORM });
  const order = ["id=\"ps-cpf\"", "id=\"ps-age-label\"", "id=\"ps-gender-label\"", "id=\"ps-state\"", "id=\"ps-city\"", "id=\"ps-consent\"", "ps-form-note", "type=\"submit\""].map((piece) => markup.indexOf(piece));
  assert.ok(order.every((at) => at >= 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(markup, /<label class="ps-flabel" for="ps-city">Cidade<\/label>/);
  assert.match(markup, /<input class="ps-input" id="ps-city" name="city" type="text" role="combobox"[^>]* placeholder="Escolha o estado primeiro" disabled value="">/);
  assert.match(markup, /<ul class="ps-city-list" id="ps-city-list" role="listbox" aria-label="Cidades" hidden><\/ul>/);
  // Com estado e a lista por chegar, o campo avisa e segue parado.
  assert.match(registrationFormMarkup({ form: { ...EMPTY_REGISTRATION_FORM, state: "SP" }, cityStatus: "loading" }), /id="ps-city"[^>]* placeholder="Carregando cidades…" aria-busy="true" disabled value="">/);
  // Com a lista, dá para digitar; o que a pessoa escolheu volta escrito.
  const ready = registrationFormMarkup({ form: FILLED, cityStatus: "ready" });
  assert.match(ready, /id="ps-city"[^>]* placeholder="Digite o começo do nome" value="São Paulo">/);
  assert.doesNotMatch(ready.match(/<input class="ps-input" id="ps-city"[^>]*>/)[0], /disabled|aria-busy/);
  // A lista não chegou: o campo diz, e oferece tentar de novo.
  const failed = registrationFormMarkup({ form: { ...EMPTY_REGISTRATION_FORM, state: "SP" }, cityStatus: "failed" });
  assert.match(failed, /id="ps-city"[^>]* disabled value="">/);
  assert.match(failed, /<p class="ps-city-hint" id="ps-city-hint" role="status">Não foi possível carregar a lista de cidades\. <button class="ps-link" data-action="city-retry" type="button">Tentar de novo<\/button><\/p>/);
});

test("o formulário volta com o que a pessoa já tinha preenchido", () => {
  const markup = registrationFormMarkup({ form: FILLED });
  assert.match(markup, /name="cpf"[^>]* value="529\.982\.247-25">/);
  assert.match(markup, /data-field="ageRange" data-value="25-34" aria-pressed="true">25 a 34<\/button>/);
  assert.match(markup, /data-field="gender" data-value="mulher" aria-pressed="true">Mulher<\/button>/);
  assert.equal(markup.match(/aria-pressed="true"/g).length, 2);
  assert.match(markup, /<option value="SP" selected>SP<\/option>/);
  assert.equal(markup.match(/ selected>/g).length, 1);
  assert.match(markup, /name="consent" aria-required="true" checked>/);
});

test("enquanto envia, o botão fica travado e diz o que acontece", () => {
  assert.match(registrationFormMarkup({ form: FILLED, busy: true }), /<button class="ps-btn" type="submit" disabled>Concluindo…<\/button>/);
});

test("o que a pessoa digitou nunca entra como marcação", () => {
  const markup = registrationFormMarkup({ form: { ...FILLED, cpf: '"><img src=x onerror=alert(1)>', state: '"><b>' } });
  assert.doesNotMatch(markup, /<img|<b>/);
  assert.match(markup, /value="&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;"/);
});

test("o que falta no formulário é dito antes de chamar o servidor, com o campo e um texto só dele", () => {
  assert.deepEqual(registrationProblem(EMPTY_REGISTRATION_FORM), { field: "cpf", text: "Confira o CPF: os números não fecham." });
  assert.deepEqual(registrationProblem({ ...FILLED, cpf: "529.982.247-24" }), { field: "cpf", text: "Confira o CPF: os números não fecham." });
  assert.deepEqual(registrationProblem({ ...FILLED, ageRange: "" }), { field: "ageRange", text: "Escolha a sua faixa de idade." });
  assert.deepEqual(registrationProblem({ ...FILLED, gender: "" }), { field: "gender", text: "Escolha o gênero." });
  assert.deepEqual(registrationProblem({ ...FILLED, state: "" }, CITIES), { field: "state", text: "Escolha o estado." });
  assert.deepEqual(registrationProblem({ ...FILLED, consent: false }, CITIES), { field: "consent", text: "Marque a autorização para concluir." });
  assert.equal(registrationProblem(FILLED, CITIES), null);
});

test("a cidade: sem escolha, de outro estado ou só escrita, o formulário diz antes de chamar o servidor", () => {
  const problem = { field: "city", text: "Escolha a sua cidade na lista." };
  assert.deepEqual(registrationProblem({ ...FILLED, city: null }, CITIES), problem);
  assert.deepEqual(registrationProblem({ ...FILLED, city: null, cityText: "São Paulo" }, CITIES), problem, "o texto escrito não vale: vale o código da lista");
  assert.deepEqual(registrationProblem({ ...FILLED, city: 3304557 }, CITIES), problem);
  assert.deepEqual(registrationProblem({ ...FILLED, city: "3550308" }, CITIES), problem);
  assert.deepEqual(registrationProblem({ ...FILLED, state: "RJ" }, CITIES), problem);
  // A cidade vem depois do estado e antes do aceite na ordem dos avisos.
  assert.deepEqual(registrationProblem({ ...FILLED, state: "", city: null }, CITIES).field, "state");
  assert.deepEqual(registrationProblem({ ...FILLED, city: null, consent: false }, CITIES).field, "city");
  // Sem a lista de municípios (ela ainda não chegou), nenhuma cidade vale.
  assert.deepEqual(registrationProblem(FILLED), problem);
  assert.deepEqual(registrationProblem(FILLED, {}), problem);
});

test("os campos são marcados como obrigatórios, e o que tem erro aponta para o aviso", () => {
  const clean = registrationFormMarkup({ form: FILLED });
  assert.doesNotMatch(clean, /aria-invalid|aria-describedby/);
  assert.match(clean, /id="ps-cpf"[^>]* aria-required="true"/);
  assert.match(clean, /id="ps-state"[^>]* aria-required="true"/);
  assert.match(clean, /id="ps-consent"[^>]* aria-required="true"/);
  const marked = {
    cpf: /<input class="ps-input" id="ps-cpf"[^>]* aria-invalid="true" aria-describedby="ps-notice"/,
    ageRange: /<div class="ps-chips" role="group" aria-labelledby="ps-age-label" aria-describedby="ps-notice">/,
    gender: /<div class="ps-chips" role="group" aria-labelledby="ps-gender-label" aria-describedby="ps-notice">/,
    state: /<select class="ps-input" id="ps-state"[^>]* aria-invalid="true" aria-describedby="ps-notice"/,
    city: /<input class="ps-input" id="ps-city"[^>]* aria-invalid="true" aria-describedby="ps-notice"/,
    consent: /<input type="checkbox" id="ps-consent"[^>]* aria-invalid="true" aria-describedby="ps-notice"/,
  };
  assert.match(clean, /id="ps-city"[^>]* aria-required="true"/);
  for (const [field, pattern] of Object.entries(marked)) {
    const markup = registrationFormMarkup({ form: FILLED, invalid: field, cityStatus: "ready" });
    assert.match(markup, pattern, field);
    assert.equal(markup.match(/aria-describedby="ps-notice"/g).length, 1, `${field}: só o campo com erro é marcado`);
  }
});

test("a máscara não joga o cursor para o fim: ele fica depois dos mesmos dígitos", () => {
  assert.equal(caretAfterDigits("529.982.247-25", 0), 0);
  assert.equal(caretAfterDigits("529.982.247-25", 1), 1);
  assert.equal(caretAfterDigits("529.982.247-25", 3), 3);
  // Depois do quarto dígito há um ponto antes dele: o cursor passa do ponto.
  assert.equal(caretAfterDigits("529.982.247-25", 4), 5);
  assert.equal(caretAfterDigits("529.982.247-25", 9), 11);
  assert.equal(caretAfterDigits("529.982.247-25", 10), 13);
  assert.equal(caretAfterDigits("529.982.247-25", 11), 14);
  assert.equal(caretAfterDigits("529.982.247-25", 99), 14);
  assert.equal(caretAfterDigits("", 3), 0);
  // Apagar o segundo dígito e digitar outro no lugar: o cursor segue no meio.
  assert.equal(caretAfterDigits("599.822.472-5", 1), 1);
  assert.equal(caretAfterDigits("539.982.247-25", 2), 2);
});

test("o pedido leva o CPF como foi digitado, o perfil, a cidade em código, o consentimento e a versão do texto", () => {
  assert.deepEqual(registrationBody(FILLED), {
    cpf: "529.982.247-25", ageRange: "25-34", gender: "mulher", state: "SP", city: 3550308, consent: true, consentVersion: CONSENT_VERSION,
  });
  assert.deepEqual(Object.keys(registrationBody({ ...FILLED, outro: "campo" })).sort(), ["ageRange", "city", "consent", "consentVersion", "cpf", "gender", "state"]);
  // O nome escrito no campo não viaja; sem escolha na lista, a cidade vai vazia.
  assert.ok(!JSON.stringify(registrationBody(FILLED)).includes("São Paulo"));
  assert.equal(registrationBody({ ...FILLED, city: null }).city, null);
  assert.equal(registrationBody({ ...FILLED, city: "3550308" }).city, null);
  assert.equal(registrationBody(EMPTY_REGISTRATION_FORM).city, null);
});

test("cada recusa do servidor tem o seu texto e o seu destino", () => {
  const cases = [
    [{ status: 400, code: "CPF_INVALID" }, "form", /Confira o CPF/],
    [{ status: 400, code: "REGISTRATION_INVALID" }, "form", /^Confira idade, gênero, estado e cidade\.$/],
    [{ status: 400, code: "REGISTRATION_INVALID", body: { current: { field: "state" } } }, "form", /^Confira idade, gênero, estado e cidade\.$/],
    [{ status: 400, code: "CONSENT_REQUIRED" }, "form", /Marque a autorização/],
    [{ status: 400, code: "CONSENT_VERSION_MISMATCH" }, "form", /Atualize a página/],
    [{ status: 409, code: "CPF_ALREADY_REGISTERED" }, "form", /Este CPF já tem cadastro em outra conta Google/],
    [{ status: 409, code: "REGISTRATION_EXISTS" }, "start", null],
    [{ status: 429, code: "REGISTRATION_ATTEMPT_LIMIT" }, "form", /Muitas tentativas de cadastro hoje/],
    [{ status: 429, code: "RATE_LIMITED" }, "form", /Muitas tentativas agora/],
    [{ status: 401, code: "PLAYER_SESSION_REQUIRED" }, "signin", /Sua sessão venceu/],
    [{ status: 403, code: "GOOGLE_ACCOUNT_REQUIRED" }, "signin", /Entre com Google/],
    [{ status: 0, code: "NETWORK" }, "form", /Não conseguimos falar com o servidor/],
    [{ status: 500, code: "INTERNAL_ERROR" }, "form", /Não foi possível concluir o cadastro agora/],
    [{ status: 404, code: "PHOTO_SURVEYS_DISABLED" }, "form", /Não foi possível concluir o cadastro agora/],
  ];
  for (const [error, next, text] of cases) {
    const refusal = registrationRefusal(error);
    assert.equal(refusal.next, next, error.code);
    // As recusas sobre o CPF levam o foco de volta ao campo dele.
    assert.equal(refusal.field, ["CPF_INVALID", "CPF_ALREADY_REGISTERED"].includes(error.code) ? "cpf" : "", error.code);
    if (text) assert.match(refusal.text, text, error.code);
    else assert.equal(refusal.text, "", error.code);
  }
});

test("nenhum texto de recusa repete o que veio do servidor", () => {
  const refusal = registrationRefusal({ status: 409, code: "CPF_ALREADY_REGISTERED", message: "<b>529.982.247-25</b>", body: { error: "<b>x</b>" } });
  assert.doesNotMatch(refusal.text, /529|<b>/);
});

test("a recusa da cidade pelo servidor tem o texto dela e leva o foco ao campo", () => {
  assert.deepEqual(
    registrationRefusal({ status: 400, code: "REGISTRATION_INVALID", body: { current: { field: "city" } } }),
    { next: "form", text: "Escolha a sua cidade na lista.", field: "city" },
  );
});

// Tela de atualização (ICM 88, #377).

const UPDATE = Object.freeze({ ...EMPTY_REGISTRATION_FORM, state: "SP", city: 3550308, cityText: "São Paulo", consent: true });

test("a atualização traz só o estado, a cidade, o aceite e Continuar; nada do CPF", () => {
  const markup = registrationUpdateMarkup({ form: { ...EMPTY_REGISTRATION_FORM, state: "MG" }, cityStatus: "ready" });
  assert.match(markup, /<form class="ps-form" id="ps-update" novalidate autocomplete="off">/);
  // O estado já vem com o que a pessoa informou no cadastro.
  assert.match(markup, /<select class="ps-input" id="ps-state" name="state" aria-required="true"><option value="">Escolha<\/option>/);
  assert.match(markup, /<option value="MG" selected>MG<\/option>/);
  assert.equal(count(markup, / selected>/g), 1);
  assert.equal(count(markup, /<option /g), STATES.length + 1);
  assert.match(markup, /id="ps-city"[^>]* placeholder="Digite o começo do nome" value="">/);
  assert.ok(markup.includes(CONSENT_TEXT));
  assert.match(markup, /<input type="checkbox" id="ps-consent" name="consent" aria-required="true">/);
  assert.match(markup, /<button class="ps-btn" type="submit">Continuar<\/button><a class="ps-btn ps-btn--ghost" href="\.\/">Voltar<\/a>/);
  assert.doesNotMatch(markup, /ps-cpf|name="cpf"|data-field=|ps-form-note|Concluir|agora não/i);
  const order = ["id=\"ps-state\"", "id=\"ps-city\"", "id=\"ps-consent\"", "type=\"submit\""].map((piece) => markup.indexOf(piece));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("a atualização sem estado no cadastro abre com o estado por escolher e a cidade parada", () => {
  const markup = registrationUpdateMarkup({ form: EMPTY_REGISTRATION_FORM });
  assert.equal(count(markup, / selected>/g), 0);
  assert.match(markup, /id="ps-city"[^>]* placeholder="Escolha o estado primeiro" disabled value="">/);
});

test("enquanto a atualização vai, o botão fica travado e diz o que acontece", () => {
  assert.match(registrationUpdateMarkup({ form: UPDATE, busy: true, cityStatus: "ready" }), /<button class="ps-btn" type="submit" disabled>Atualizando…<\/button>/);
});

test("na atualização, o campo com erro aponta para o aviso, e só ele", () => {
  const marked = {
    state: /<select class="ps-input" id="ps-state"[^>]* aria-invalid="true" aria-describedby="ps-notice"/,
    city: /<input class="ps-input" id="ps-city"[^>]* aria-invalid="true" aria-describedby="ps-notice"/,
    consent: /<input type="checkbox" id="ps-consent"[^>]* aria-invalid="true" aria-describedby="ps-notice"/,
  };
  assert.doesNotMatch(registrationUpdateMarkup({ form: UPDATE, cityStatus: "ready" }), /aria-invalid|aria-describedby/);
  for (const [field, pattern] of Object.entries(marked)) {
    const markup = registrationUpdateMarkup({ form: UPDATE, invalid: field, cityStatus: "ready" });
    assert.match(markup, pattern, field);
    assert.equal(count(markup, /aria-describedby="ps-notice"/g), 1, field);
  }
});

test("o pedido de atualização leva estado, cidade em código, aceite e versão, e nada do CPF", () => {
  const filled = { ...FILLED, state: "SP" };
  assert.deepEqual(registrationUpdateBody(filled), { state: "SP", city: 3550308, consent: true, consentVersion: CONSENT_VERSION });
  assert.deepEqual(Object.keys(registrationUpdateBody(filled)).sort(), ["city", "consent", "consentVersion", "state"]);
  assert.ok(!JSON.stringify(registrationUpdateBody(filled)).includes("529"));
  assert.equal(registrationUpdateBody({ ...UPDATE, city: null }).city, null);
});

test("o que falta na atualização é dito antes de chamar o servidor", () => {
  assert.equal(registrationUpdateProblem(UPDATE, CITIES), null);
  assert.deepEqual(registrationUpdateProblem({ ...UPDATE, state: "" }, CITIES), { field: "state", text: "Escolha o estado." });
  assert.deepEqual(registrationUpdateProblem({ ...UPDATE, city: null }, CITIES), { field: "city", text: "Escolha a sua cidade na lista." });
  assert.deepEqual(registrationUpdateProblem({ ...UPDATE, state: "RJ" }, CITIES), { field: "city", text: "Escolha a sua cidade na lista." });
  assert.deepEqual(registrationUpdateProblem({ ...UPDATE, consent: false }, CITIES), { field: "consent", text: "Marque a autorização para continuar." });
  // O CPF, a idade e o gênero não entram na conta: a atualização não os pede.
  assert.equal(registrationUpdateProblem({ ...UPDATE, cpf: "", ageRange: "", gender: "" }, CITIES), null);
  // Sem a lista de municípios, nenhuma cidade vale.
  assert.deepEqual(registrationUpdateProblem(UPDATE), { field: "city", text: "Escolha a sua cidade na lista." });
});

test("cada recusa da atualização tem o seu texto e o seu destino", () => {
  const cases = [
    [{ status: 401, code: "PLAYER_SESSION_REQUIRED" }, "signin", /Sua sessão venceu/, ""],
    [{ status: 403, code: "CPF_REGISTRATION_REQUIRED" }, "register", /Esta conta ainda não tem cadastro/, ""],
    [{ status: 400, code: "REGISTRATION_INVALID", body: { current: { field: "city" } } }, "update", /^Escolha a sua cidade na lista\.$/, "city"],
    [{ status: 400, code: "REGISTRATION_INVALID", body: { current: { field: "state" } } }, "update", /^Confira o estado e a cidade\.$/, "state"],
    [{ status: 400, code: "REGISTRATION_INVALID" }, "update", /^Confira o estado e a cidade\.$/, ""],
    [{ status: 400, code: "CONSENT_REQUIRED" }, "update", /Marque a autorização para continuar/, "consent"],
    [{ status: 400, code: "CONSENT_VERSION_MISMATCH" }, "update", /Atualize a página para continuar/, ""],
    [{ status: 429, code: "RATE_LIMITED" }, "update", /Muitas tentativas agora/, ""],
    [{ status: 0, code: "NETWORK" }, "update", /Não conseguimos falar com o servidor/, ""],
    [{ status: 500, code: "INTERNAL_ERROR" }, "update", /Não foi possível atualizar o cadastro agora/, ""],
    // O servidor de antes não tem a rota: responde 404 sem código, e a pessoa
    // segue para o duelo.
    [{ status: 404 }, "continue", null, ""],
    [{ status: 404, code: "", body: null }, "continue", null, ""],
    // Um 404 com código é uma recusa de verdade: a pessoa fica na tela, com o aviso.
    [{ status: 404, code: "PHOTO_SURVEYS_DISABLED" }, "update", /Não foi possível atualizar o cadastro agora/, ""],
    [{ status: 404, code: "NOT_FOUND" }, "update", /Não foi possível atualizar o cadastro agora/, ""],
    [{ status: 404, body: { code: "PHOTO_SURVEYS_DISABLED" } }, "update", /Não foi possível atualizar o cadastro agora/, ""],
  ];
  for (const [error, next, text, field] of cases) {
    const refusal = registrationUpdateRefusal(error);
    assert.equal(refusal.next, next, error.code);
    assert.equal(refusal.field, field, error.code);
    if (text) assert.match(refusal.text, text, error.code);
    else assert.equal(refusal.text, "", error.code);
  }
});

test("nenhum texto de recusa repete o que o servidor mandou", () => {
  const error = { status: 400, code: "REGISTRATION_INVALID", message: "<b>texto do servidor</b>", body: { error: "<b>texto do servidor</b>", current: { field: "city" } } };
  for (const refusal of [registrationRefusal(error), registrationUpdateRefusal(error)]) assert.doesNotMatch(refusal.text, /servidor|<b>/);
});

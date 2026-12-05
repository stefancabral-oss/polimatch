import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { isCityOfState } from "./municipios.js";
import {
  AGE_RANGES,
  CONSENT_TEXT,
  CONSENT_TEXTS,
  CONSENT_VERSION,
  CONSENT_VERSION_PREVIOUS,
  GENDERS,
  STATES,
  cpfDigits,
  formatCpf,
  isValidCpf,
  validateRegistration,
  validateRegistrationUpdate,
} from "./registration.js";

// Códigos do IBGE: São Paulo (SP), Campinas (SP) e Rio de Janeiro (RJ).
const SAO_PAULO = 3550308;
const CAMPINAS = 3509502;
const RIO = 3304557;
const CITIES = Object.freeze({ isCityOfState });

const VALID = Object.freeze({
  cpf: "529.982.247-25",
  ageRange: "25-34",
  gender: "mulher",
  state: "SP",
  city: SAO_PAULO,
  consent: true,
  consentVersion: CONSENT_VERSION,
});
// O pedido do aplicativo em cache: o texto de antes, sem cidade.
const { city: _city, ...WITHOUT_CITY } = VALID;
const PREVIOUS = Object.freeze({ ...WITHOUT_CITY, consentVersion: CONSENT_VERSION_PREVIOUS });

test("o CPF vale pelos dois dígitos verificadores", () => {
  for (const cpf of ["52998224725", "529.982.247-25", " 111.444.777-35 ", "123 456 789 09"]) {
    assert.equal(isValidCpf(cpf), true, cpf);
  }
  // Um dígito trocado em cada posição derruba o número.
  for (let index = 0; index < 11; index += 1) {
    const digits = "52998224725".split("");
    digits[index] = String((Number(digits[index]) + 1) % 10);
    assert.equal(isValidCpf(digits.join("")), false, digits.join(""));
  }
});

test("resto dez vira dígito zero, nos dois verificadores, e zeros à esquerda contam", () => {
  assert.equal(isValidCpf("100.000.001-08"), true);
  assert.equal(isValidCpf("100.000.028-10"), true);
  assert.equal(isValidCpf("000.000.001-91"), true);
  assert.equal(isValidCpf("100.000.001-18"), false);
  assert.equal(isValidCpf("100.000.028-11"), false);
});

test("dígitos todos iguais passam na conta e não valem", () => {
  for (let digit = 0; digit <= 9; digit += 1) assert.equal(isValidCpf(String(digit).repeat(11)), false);
});

test("o que não é um CPF escrito não vale", () => {
  for (const value of ["", "   ", "5299822472", "529982247250", "529.982.247-2x", "cpf 529.982.247-25", "５２９９８２２４７２５", null, undefined, 52998224725, ["52998224725"], { cpf: "52998224725" }]) {
    assert.equal(isValidCpf(value), false, String(value));
    assert.equal(cpfDigits(value), typeof value === "string" && /^[\d.\-\s]*$/.test(value) ? value.replace(/\D/g, "") : "");
  }
  assert.equal(cpfDigits("529.982.247-25"), "52998224725");
});

test("a máscara acompanha a digitação e ignora o que não é número", () => {
  assert.equal(formatCpf(""), "");
  assert.equal(formatCpf("5"), "5");
  assert.equal(formatCpf("529"), "529");
  assert.equal(formatCpf("5299"), "529.9");
  assert.equal(formatCpf("529982"), "529.982");
  assert.equal(formatCpf("5299822"), "529.982.2");
  assert.equal(formatCpf("529982247"), "529.982.247");
  assert.equal(formatCpf("5299822472"), "529.982.247-2");
  assert.equal(formatCpf("52998224725"), "529.982.247-25");
  assert.equal(formatCpf("529.982.247-25"), "529.982.247-25");
  assert.equal(formatCpf("529982247259999"), "529.982.247-25");
  assert.equal(formatCpf("52a9b9"), "529.9");
  assert.equal(formatCpf(null), "");
});

test("as opções do cadastro são as do protótipo aprovado", () => {
  assert.deepEqual(AGE_RANGES.map((item) => item.label), ["16 a 24", "25 a 34", "35 a 44", "45 a 59", "60 ou mais"]);
  assert.deepEqual(GENDERS.map((item) => item.label), ["Mulher", "Homem", "Outro", "Prefiro não dizer"]);
  assert.equal(STATES.length, 27);
  assert.equal(new Set(STATES).size, 27);
  assert.ok(STATES.every((uf) => /^[A-Z]{2}$/.test(uf)));
  for (const uf of ["AC", "DF", "SP", "TO"]) assert.ok(STATES.includes(uf));
  for (const list of [AGE_RANGES, GENDERS]) {
    assert.equal(new Set(list.map((item) => item.id)).size, list.length);
    assert.ok(list.every((item) => /^[a-z0-9+-]+$/.test(item.id)));
    assert.ok(Object.isFrozen(list));
  }
  assert.ok(Object.isFrozen(STATES));
});

// O servidor guarda a versão aceita, não o texto. Cada versão fica presa aqui
// ao texto exato que ela nomeia: mudar o texto pede versão nova e uma linha
// nova nesta lista, sem apagar as antigas.
const CONSENT_TEXT_SHA256 = Object.freeze({
  "2026-11-16": "c8549285e0f95e4f198fd88fc114683eadd4d77342242a6a91fc83111e0c76a3",
  "2026-12-05": "f6aab38054787be45dbad7099496c8079ba0857ad889503830bf6db5d40685ca",
});

test("a versão do consentimento nomeia um texto exato: mudar o texto pede versão nova", () => {
  assert.ok(Object.hasOwn(CONSENT_TEXT_SHA256, CONSENT_VERSION), "a versão em uso precisa estar na lista");
  assert.equal(createHash("sha256").update(CONSENT_TEXT).digest("hex"), CONSENT_TEXT_SHA256[CONSENT_VERSION]);
});

test("o texto de cada versão continua no repositório, igual ao que foi aceito", () => {
  assert.deepEqual(Object.keys(CONSENT_TEXTS).sort(), Object.keys(CONSENT_TEXT_SHA256).sort());
  for (const [version, text] of Object.entries(CONSENT_TEXTS)) {
    assert.equal(createHash("sha256").update(text).digest("hex"), CONSENT_TEXT_SHA256[version], version);
  }
  assert.ok(Object.isFrozen(CONSENT_TEXTS));
  assert.equal(CONSENT_TEXT, CONSENT_TEXTS[CONSENT_VERSION]);
});

test("o aceite em uso é o de 05/12/2026, palavra por palavra, e o de antes é o de 16/11/2026", () => {
  assert.equal(CONSENT_VERSION, "2026-12-05");
  assert.equal(CONSENT_VERSION_PREVIOUS, "2026-11-16");
  assert.equal(CONSENT_TEXT, "Autorizo o PoliMatch a usar meu CPF para garantir um voto por pessoa e a guardar minhas escolhas, o tempo que levo em cada uma, as pesquisas que abro, minha faixa de idade, meu gênero, meu estado e minha cidade. O resultado das pesquisas mostra esses dados somados. A equipe do PoliMatch pode analisá-los por pessoa, com o meu nome.");
});

test("o consentimento tem versão e diz para que servem o CPF e os dados", () => {
  assert.match(CONSENT_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(CONSENT_TEXT, /CPF/);
  assert.match(CONSENT_TEXT, /um voto por pessoa/);
  assert.match(CONSENT_TEXT, /minha cidade/);
  assert.match(CONSENT_TEXT, /o tempo que levo em cada uma/);
  assert.match(CONSENT_TEXT, /as pesquisas que abro/);
  assert.match(CONSENT_TEXT, /dados somados/);
  assert.match(CONSENT_TEXT, /por pessoa, com o meu nome/);
});

test("um cadastro completo é aceito, com o CPF só em dígitos e a cidade pelo código", () => {
  assert.deepEqual(validateRegistration(VALID, CITIES), {
    ok: true,
    value: { cpf: "52998224725", ageRange: "25-34", gender: "mulher", state: "SP", city: SAO_PAULO, consentVersion: CONSENT_VERSION },
  });
  assert.equal(validateRegistration({ ...VALID, city: CAMPINAS }, CITIES).value.city, CAMPINAS);
  assert.equal(validateRegistration({ ...VALID, state: "RJ", city: RIO }, CITIES).value.city, RIO);
});

test("com o aceite atual, a cidade precisa ser um município do estado informado", () => {
  const cases = [
    ["sem cidade", WITHOUT_CITY],
    ["cidade nula", { ...VALID, city: null }],
    ["cidade de outro estado", { ...VALID, city: RIO }],
    ["estado trocado, cidade de antes", { ...VALID, state: "RJ" }],
    ["código que não existe", { ...VALID, city: 3599999 }],
    ["código em texto", { ...VALID, city: String(SAO_PAULO) }],
    ["nome no lugar do código", { ...VALID, city: "São Paulo" }],
    ["número quebrado", { ...VALID, city: SAO_PAULO + 0.5 }],
    ["lista", { ...VALID, city: [SAO_PAULO] }],
    ["zero", { ...VALID, city: 0 }],
  ];
  for (const [label, input] of cases) {
    assert.deepEqual(validateRegistration(input, CITIES), { ok: false, code: "REGISTRATION_INVALID", field: "city" }, label);
  }
});

test("sem a lista de municípios, nenhuma cidade passa", () => {
  const refusal = { ok: false, code: "REGISTRATION_INVALID", field: "city" };
  assert.deepEqual(validateRegistration(VALID), refusal);
  assert.deepEqual(validateRegistration(VALID, {}), refusal);
  assert.deepEqual(validateRegistration(VALID, { isCityOfState: true }), refusal);
  // A função precisa dizer `true`: um valor qualquer que passe por verdadeiro não serve.
  assert.deepEqual(validateRegistration(VALID, { isCityOfState: () => "sim" }), refusal);
  assert.equal(validateRegistration(VALID, { isCityOfState: () => true }).ok, true);
});

test("o aplicativo em cache cadastra com o texto de antes, sem cidade", () => {
  const accepted = {
    ok: true,
    value: { cpf: "52998224725", ageRange: "25-34", gender: "mulher", state: "SP", city: null, consentVersion: CONSENT_VERSION_PREVIOUS },
  };
  assert.deepEqual(validateRegistration(PREVIOUS, CITIES), accepted);
  // Não precisa da lista, e o que vier em `city` não é lido nem guardado.
  assert.deepEqual(validateRegistration(PREVIOUS), accepted);
  assert.deepEqual(validateRegistration({ ...PREVIOUS, city: RIO }, CITIES), accepted);
  assert.deepEqual(validateRegistration({ ...PREVIOUS, city: "qualquer coisa" }), accepted);
  // O resto é conferido como antes.
  assert.deepEqual(validateRegistration({ ...PREVIOUS, state: "XX" }), { ok: false, code: "REGISTRATION_INVALID", field: "state" });
  assert.deepEqual(validateRegistration({ ...PREVIOUS, consent: false }), { ok: false, code: "CONSENT_REQUIRED", field: "consent" });
  assert.deepEqual(validateRegistration({ ...PREVIOUS, cpf: "529.982.247-24" }), { ok: false, code: "CPF_INVALID", field: "cpf" });
});

test("qualquer outra versão do aceite é recusada, com ou sem cidade", () => {
  const refusal = { ok: false, code: "CONSENT_VERSION_MISMATCH", field: "consentVersion" };
  for (const consentVersion of ["2020-01-01", "2026-12-06", "", null, undefined, 20261205, ["2026-12-05"]]) {
    assert.deepEqual(validateRegistration({ ...VALID, consentVersion }, CITIES), refusal, String(consentVersion));
    assert.deepEqual(validateRegistration({ ...WITHOUT_CITY, consentVersion }, CITIES), refusal, String(consentVersion));
  }
});

test("cada campo errado é recusado com o código e o nome do campo", () => {
  const cases = [
    [{ cpf: "529.982.247-24" }, "CPF_INVALID", "cpf"],
    [{ cpf: "" }, "CPF_INVALID", "cpf"],
    [{ cpf: 52998224725 }, "CPF_INVALID", "cpf"],
    [{ ageRange: "0-15" }, "REGISTRATION_INVALID", "ageRange"],
    [{ ageRange: "" }, "REGISTRATION_INVALID", "ageRange"],
    [{ ageRange: "25 a 34" }, "REGISTRATION_INVALID", "ageRange"],
    [{ gender: "Mulher" }, "REGISTRATION_INVALID", "gender"],
    [{ gender: undefined }, "REGISTRATION_INVALID", "gender"],
    [{ state: "sp" }, "REGISTRATION_INVALID", "state"],
    [{ state: "XX" }, "REGISTRATION_INVALID", "state"],
    [{ state: ["SP"] }, "REGISTRATION_INVALID", "state"],
    [{ consent: false }, "CONSENT_REQUIRED", "consent"],
    [{ consent: "true" }, "CONSENT_REQUIRED", "consent"],
    [{ consent: 1 }, "CONSENT_REQUIRED", "consent"],
    [{ consentVersion: "2020-01-01" }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
    [{ consentVersion: undefined }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
  ];
  for (const [change, code, field] of cases) {
    assert.deepEqual(validateRegistration({ ...VALID, ...change }, CITIES), { ok: false, code, field }, JSON.stringify(change));
  }
});

test("a recusa nunca devolve o que foi digitado", () => {
  for (const input of [null, undefined, "texto", 7, [], { cpf: "529.982.247-24" }, { ...VALID, city: 1234567 }]) {
    for (const result of [validateRegistration(input, CITIES), validateRegistrationUpdate(input, CITIES)]) {
      assert.equal(result.ok, false);
      assert.deepEqual(Object.keys(result).sort(), ["code", "field", "ok"]);
      assert.doesNotMatch(JSON.stringify(result), /529|1234567/);
    }
  }
});

test("o primeiro erro é o do CPF, depois o perfil, a cidade, o consentimento e a versão", () => {
  const broken = { cpf: "1", ageRange: "x", gender: "x", state: "x", city: "x", consent: false, consentVersion: "x" };
  const field = (change) => validateRegistration({ ...broken, ...change }, CITIES).field;
  assert.equal(field({}), "cpf");
  assert.equal(field({ cpf: VALID.cpf }), "ageRange");
  assert.equal(field({ cpf: VALID.cpf, ageRange: "25-34" }), "gender");
  assert.equal(field({ cpf: VALID.cpf, ageRange: "25-34", gender: "homem" }), "state");
  // Com uma versão que não é a atual a cidade não é lida: o erro seguinte é o do consentimento.
  assert.equal(field({ cpf: VALID.cpf, ageRange: "25-34", gender: "homem", state: "RJ" }), "consent");
  assert.equal(field({ cpf: VALID.cpf, ageRange: "25-34", gender: "homem", state: "RJ", consent: true }), "consentVersion");
  // Com a versão atual a cidade vem logo depois do estado, como na tela.
  const current = { cpf: VALID.cpf, ageRange: "25-34", gender: "homem", state: "RJ", consentVersion: CONSENT_VERSION };
  assert.equal(field(current), "city");
  assert.equal(field({ ...current, city: RIO }), "consent");
  assert.equal(validateRegistration({ ...broken, ...current, city: RIO, consent: true }, CITIES).ok, true);
});

// Atualização do cadastro (ICM 88, #377) ------------------------------------

const UPDATE = Object.freeze({ state: "SP", city: SAO_PAULO, consent: true, consentVersion: CONSENT_VERSION });

test("a atualização completa é aceita: estado, cidade do estado e o aceite atual", () => {
  assert.deepEqual(validateRegistrationUpdate(UPDATE, CITIES), { ok: true, value: { state: "SP", city: SAO_PAULO, consentVersion: CONSENT_VERSION } });
  assert.deepEqual(
    validateRegistrationUpdate({ ...UPDATE, state: "RJ", city: RIO, cpf: "529.982.247-25", ageRange: "x" }, CITIES),
    { ok: true, value: { state: "RJ", city: RIO, consentVersion: CONSENT_VERSION } },
    "campo a mais é ignorado e não sai no valor",
  );
});

test("a atualização recusa cada campo errado com os códigos do cadastro, na ordem da tela", () => {
  const cases = [
    [{ state: "sp" }, "REGISTRATION_INVALID", "state"],
    [{ state: "XX" }, "REGISTRATION_INVALID", "state"],
    [{ state: undefined }, "REGISTRATION_INVALID", "state"],
    [{ city: undefined }, "REGISTRATION_INVALID", "city"],
    [{ city: RIO }, "REGISTRATION_INVALID", "city"],
    [{ city: String(SAO_PAULO) }, "REGISTRATION_INVALID", "city"],
    [{ state: "RJ" }, "REGISTRATION_INVALID", "city"],
    [{ consent: false }, "CONSENT_REQUIRED", "consent"],
    [{ consent: "true" }, "CONSENT_REQUIRED", "consent"],
    [{ consentVersion: CONSENT_VERSION_PREVIOUS }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
    [{ consentVersion: "2020-01-01" }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
    [{ consentVersion: undefined }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
  ];
  for (const [change, code, field] of cases) {
    assert.deepEqual(validateRegistrationUpdate({ ...UPDATE, ...change }, CITIES), { ok: false, code, field }, JSON.stringify(change));
  }
  const broken = { state: "x", city: "x", consent: false, consentVersion: "x" };
  assert.equal(validateRegistrationUpdate(broken, CITIES).field, "state");
  assert.equal(validateRegistrationUpdate({ ...broken, state: "SP" }, CITIES).field, "city");
  assert.equal(validateRegistrationUpdate({ ...broken, state: "SP", city: SAO_PAULO }, CITIES).field, "consent");
  assert.equal(validateRegistrationUpdate({ ...broken, state: "SP", city: SAO_PAULO, consent: true }, CITIES).field, "consentVersion");
});

test("a atualização sem a lista de municípios recusa a cidade", () => {
  assert.deepEqual(validateRegistrationUpdate(UPDATE), { ok: false, code: "REGISTRATION_INVALID", field: "city" });
  for (const input of [null, undefined, "texto", 7, []]) {
    assert.deepEqual(validateRegistrationUpdate(input, CITIES), { ok: false, code: "REGISTRATION_INVALID", field: "state" });
  }
});

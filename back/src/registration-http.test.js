import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { CONSENT_VERSION, CONSENT_VERSION_PREVIOUS } from "../../shared/registration.js";
import { createHttpApp } from "./http-app.js";
import { cpfPseudonym } from "./registration-store.js";

const NOW = new Date("2026-11-20T15:00:00.000Z");
const SECRET = "segredo-de-teste-com-mais-de-trinta-e-dois-caracteres";
const CPF = "52998224725";
const googleIdentity = { configured: false, verify: async () => ({ subject: "test" }) };
// 3550308 é o código do IBGE de um município de SP; 3304557, de um do RJ.
const CITY = 3550308;
const OTHER_STATE_CITY = 3304557;
const BODY = Object.freeze({ cpf: "529.982.247-25", ageRange: "25-34", gender: "mulher", state: "SP", city: CITY, consent: true, consentVersion: CONSENT_VERSION });
// O que o aplicativo de antes da cidade manda: o texto de aceite anterior, sem cidade.
const OLD_APP_BODY = Object.freeze({ cpf: "529.982.247-25", ageRange: "25-34", gender: "mulher", state: "SP", consent: true, consentVersion: CONSENT_VERSION_PREVIOUS });
const UPDATE = Object.freeze({ state: "SP", city: CITY, consent: true, consentVersion: CONSENT_VERSION });
const BEARER = { Authorization: "Bearer pms_sessao" };
// Toda resposta traz um requestId aleatório: a busca é pelo CPF inteiro, com
// ou sem pontuação, e não por um trecho de três dígitos que o acaso produz.
const ANY_TEST_CPF = /52998224725|529\.982\.247|529 982 247|11111111111|111\.111\.111/;

function harness(overrides = {}, env = {}) {
  const calls = [];
  const logs = [];
  const store = {
    health: async () => {},
    registerCpf: async (input) => {
      calls.push(input);
      return { status: "created", registeredAt: NOW.toISOString() };
    },
    updateRegistration: async (input) => {
      calls.push(input);
      return { updated: true };
    },
    ...overrides,
  };
  const logger = Object.fromEntries(["debug", "info", "warn", "error"].map((level) => [level, (entry) => logs.push(entry)]));
  const app = createHttpApp({
    store,
    googleIdentity,
    logger,
    env: { PHOTO_SURVEYS_ENABLED: "true", VOTER_NETWORK_SECRET: SECRET, ...env },
    clock: () => NOW,
  });
  return { app, calls, logs };
}

async function withServer(app, run) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

const post = (url, body, headers = {}) => fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: typeof body === "string" ? body : JSON.stringify(body ?? {}),
});

test("o código do CPF depende do segredo e é estável", () => {
  const code = cpfPseudonym(CPF, SECRET);
  assert.match(code, /^[0-9a-f]{64}$/);
  assert.equal(cpfPseudonym(CPF, SECRET), code);
  assert.notEqual(cpfPseudonym(CPF, `${SECRET}!`), code);
  assert.notEqual(cpfPseudonym("11144477735", SECRET), code);
  assert.ok(!code.includes(CPF));
});

test("a chave do código é derivada do segredo com rótulo próprio, não o segredo direto", () => {
  const hmac = (key, text) => createHmac("sha256", key).update(text).digest();
  // A conta, refeita aqui por fora: HMAC(HMAC(segredo, rótulo), dígitos).
  const expected = hmac(hmac(SECRET, "polimatch:cpf-registration:v1"), CPF).toString("hex");
  assert.equal(cpfPseudonym(CPF, SECRET), expected);
  // O segredo usado direto é a conta do pseudônimo de rede: o mesmo texto
  // não pode dar o mesmo código nos dois usos.
  assert.notEqual(cpfPseudonym(CPF, SECRET), hmac(SECRET, CPF).toString("hex"));
});

test("o código só é calculado para onze dígitos e com segredo", () => {
  for (const value of ["529.982.247-25", "5299822472", "529982247250", "", null, undefined, 52998224725]) {
    assert.throws(() => cpfPseudonym(value, SECRET), /onze dígitos/);
  }
  assert.throws(() => cpfPseudonym(CPF, ""), /VOTER_NETWORK_SECRET/);
});

test("o cadastro exige sessão antes de chegar ao store", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration`, BODY);
    assert.equal(response.status, 401);
    assert.equal((await response.json()).code, "PLAYER_SESSION_REQUIRED");
  });
  assert.deepEqual(calls, []);
});

test("o store recebe o código do CPF, nunca o número", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration`, BODY, BEARER);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { registered: true, status: "created", registeredAt: NOW.toISOString() });
  });
  assert.deepEqual(calls, [{
    recoveryKey: "pms_sessao",
    cpfHash: cpfPseudonym(CPF, SECRET),
    ageRange: "25-34",
    gender: "mulher",
    state: "SP",
    cityCode: CITY,
    consentVersion: CONSENT_VERSION,
    now: NOW,
  }]);
  assert.ok(!JSON.stringify(calls).includes(CPF));
});

test("o cadastro do aplicativo de antes, com o texto anterior e sem cidade, segue para o store sem cidade", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration`, OLD_APP_BODY, BEARER);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { registered: true, status: "created", registeredAt: NOW.toISOString() });
    // Uma cidade mandada junto do texto anterior não é gravada.
    assert.equal((await post(`${base}/api/registration`, { ...OLD_APP_BODY, city: CITY }, BEARER)).status, 200);
  });
  const expected = {
    recoveryKey: "pms_sessao",
    cpfHash: cpfPseudonym(CPF, SECRET),
    ageRange: "25-34",
    gender: "mulher",
    state: "SP",
    cityCode: null,
    consentVersion: CONSENT_VERSION_PREVIOUS,
    now: NOW,
  };
  assert.deepEqual(calls, [expected, expected]);
});

test("o mesmo CPF escrito de outro jeito dá o mesmo código", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    for (const cpf of ["52998224725", "529.982.247-25", " 529 982 247 25 "]) {
      assert.equal((await post(`${base}/api/registration`, { ...BODY, cpf }, BEARER)).status, 200, cpf);
    }
  });
  assert.equal(new Set(calls.map((call) => call.cpfHash)).size, 1);
});

test("pedido inválido é recusado sem chegar ao store e sem devolver o CPF", async () => {
  const { app, calls } = harness();
  const cases = [
    [{ cpf: "529.982.247-24" }, "CPF_INVALID", "cpf"],
    [{ cpf: "111.111.111-11" }, "CPF_INVALID", "cpf"],
    [{ cpf: 52998224725 }, "CPF_INVALID", "cpf"],
    [{ ageRange: "idade" }, "REGISTRATION_INVALID", "ageRange"],
    [{ gender: "x" }, "REGISTRATION_INVALID", "gender"],
    [{ state: "sp" }, "REGISTRATION_INVALID", "state"],
    // A cidade (ICM 88, #377): ausente, de outro estado, fora da lista ou em texto.
    [{ city: undefined }, "REGISTRATION_INVALID", "city"],
    [{ city: null }, "REGISTRATION_INVALID", "city"],
    [{ city: OTHER_STATE_CITY }, "REGISTRATION_INVALID", "city"],
    [{ city: 3599999 }, "REGISTRATION_INVALID", "city"],
    [{ city: String(CITY) }, "REGISTRATION_INVALID", "city"],
    [{ city: "São Paulo" }, "REGISTRATION_INVALID", "city"],
    [{ state: "RJ" }, "REGISTRATION_INVALID", "city"],
    [{ consent: false }, "CONSENT_REQUIRED", "consent"],
    [{ consentVersion: "2020-01-01" }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
  ];
  await withServer(app, async (base) => {
    for (const [change, code, field] of cases) {
      const response = await post(`${base}/api/registration`, { ...BODY, ...change }, BEARER);
      const text = await response.text();
      assert.equal(response.status, 400, code);
      const body = JSON.parse(text);
      assert.equal(body.code, code);
      assert.deepEqual(body.current, { field });
      assert.doesNotMatch(text, ANY_TEST_CPF);
    }
    const empty = await post(`${base}/api/registration`, "", BEARER);
    assert.equal(empty.status, 400);
    assert.equal((await empty.json()).code, "CPF_INVALID");
  });
  assert.deepEqual(calls, []);
});

test("as recusas do store saem com o código e o prazo, sem detalhe a mais", async () => {
  const refusals = [
    [{ status: 403, code: "GOOGLE_ACCOUNT_REQUIRED", message: "entre com Google para se cadastrar" }, {}],
    [{ status: 409, code: "CPF_ALREADY_REGISTERED", message: "este CPF já tem cadastro em outra conta" }, {}],
    [{ status: 409, code: "REGISTRATION_EXISTS", message: "esta conta já tem cadastro" }, {}],
    [{ status: 429, code: "REGISTRATION_ATTEMPT_LIMIT", message: "muitas tentativas de cadastro hoje", retryAfterSeconds: 3600 }, { retryAfterSeconds: 3600 }],
  ];
  for (const [refusal, extra] of refusals) {
    const { app } = harness({ registerCpf: async () => { throw Object.assign(new Error(refusal.message), refusal); } });
    await withServer(app, async (base) => {
      const response = await post(`${base}/api/registration`, BODY, BEARER);
      assert.equal(response.status, refusal.status, refusal.code);
      const body = await response.json();
      assert.equal(body.code, refusal.code);
      assert.equal(body.retryAfterSeconds, extra.retryAfterSeconds);
      if (extra.retryAfterSeconds) assert.equal(response.headers.get("retry-after"), "3600");
      assert.doesNotMatch(JSON.stringify(body), ANY_TEST_CPF);
    });
  }
});

test("nem o log de requisição nem o de falha levam o CPF", async () => {
  const { app, logs } = harness({ registerCpf: async () => { throw new Error("banco fora do ar"); } });
  await withServer(app, async (base) => {
    const failed = await post(`${base}/api/registration`, BODY, BEARER);
    assert.equal(failed.status, 500);
    assert.doesNotMatch(await failed.text(), ANY_TEST_CPF);
    await post(`${base}/api/registration`, { ...BODY, cpf: "529.982.247-24" }, BEARER);
  });
  assert.ok(logs.length >= 2);
  const text = JSON.stringify(logs);
  assert.doesNotMatch(text, ANY_TEST_CPF);
  assert.doesNotMatch(text, /pms_sessao/);
  assert.match(text, /\/api\/registration/);
});

test("com as pesquisas desligadas, o cadastro também responde 404 e nada é gravado", async () => {
  const { app, calls } = harness({}, { PHOTO_SURVEYS_ENABLED: "" });
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration`, BODY, BEARER);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).code, "PHOTO_SURVEYS_DISABLED");
  });
  assert.deepEqual(calls, []);
});

// Atualização do cadastro (ICM 88, #377).

test("a atualização exige sessão antes de chegar ao store", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration/update`, UPDATE);
    assert.equal(response.status, 401);
    assert.equal((await response.json()).code, "PLAYER_SESSION_REQUIRED");
  });
  assert.deepEqual(calls, []);
});

test("a atualização entrega ao store o estado, a cidade e a versão do aceite, e nada do CPF", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration/update`, UPDATE, BEARER);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { updated: true });
    // O que vier a mais no corpo, CPF inclusive, não passa da rota.
    const extra = await post(`${base}/api/registration/update`, { ...UPDATE, cpf: "529.982.247-25", ageRange: "60+", gender: "homem" }, BEARER);
    assert.equal(extra.status, 200);
    assert.deepEqual(await extra.json(), { updated: true });
  });
  const expected = { recoveryKey: "pms_sessao", state: "SP", cityCode: CITY, consentVersion: CONSENT_VERSION, now: NOW };
  assert.deepEqual(calls, [expected, expected]);
  assert.ok(!JSON.stringify(calls).includes(CPF));
});

test("atualização inválida é recusada sem chegar ao store, com os códigos do cadastro", async () => {
  const { app, calls } = harness();
  const cases = [
    [{ state: "sp" }, "REGISTRATION_INVALID", "state"],
    [{ state: undefined }, "REGISTRATION_INVALID", "state"],
    [{ city: undefined }, "REGISTRATION_INVALID", "city"],
    [{ city: OTHER_STATE_CITY }, "REGISTRATION_INVALID", "city"],
    [{ city: String(CITY) }, "REGISTRATION_INVALID", "city"],
    [{ state: "RJ" }, "REGISTRATION_INVALID", "city"],
    [{ consent: false }, "CONSENT_REQUIRED", "consent"],
    [{ consent: "true" }, "CONSENT_REQUIRED", "consent"],
    // A atualização só vale com o texto atual: o de antes não serve aqui.
    [{ consentVersion: CONSENT_VERSION_PREVIOUS }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
    [{ consentVersion: "2020-01-01" }, "CONSENT_VERSION_MISMATCH", "consentVersion"],
  ];
  await withServer(app, async (base) => {
    for (const [change, code, field] of cases) {
      const response = await post(`${base}/api/registration/update`, { ...UPDATE, ...change }, BEARER);
      assert.equal(response.status, 400, `${code} ${JSON.stringify(change)}`);
      const body = await response.json();
      assert.equal(body.code, code);
      assert.deepEqual(body.current, { field });
    }
    const empty = await post(`${base}/api/registration/update`, "", BEARER);
    assert.equal(empty.status, 400);
    assert.equal((await empty.json()).code, "REGISTRATION_INVALID");
  });
  assert.deepEqual(calls, []);
});

test("sem cadastro, a atualização sai com a recusa de sempre", async () => {
  const refusal = { status: 403, code: "CPF_REGISTRATION_REQUIRED", message: "cadastro com CPF obrigatório para responder" };
  const { app } = harness({ updateRegistration: async () => { throw Object.assign(new Error(refusal.message), refusal); } });
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration/update`, UPDATE, BEARER);
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "CPF_REGISTRATION_REQUIRED");
  });
});

test("com as pesquisas desligadas, a atualização também responde 404 e nada é gravado", async () => {
  const { app, calls } = harness({}, { PHOTO_SURVEYS_ENABLED: "" });
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration/update`, UPDATE, BEARER);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).code, "PHOTO_SURVEYS_DISABLED");
  });
  assert.deepEqual(calls, []);
});

// O aplicativo novo reconhece o servidor de antes (sem a rota de atualização)
// pelo 404 sem código. É o que este servidor responde quando nenhuma rota
// casa; um 404 com código é uma recusa de verdade, como a de cima.
test("rota que não existe responde 404 sem código no corpo", async () => {
  const { app, calls } = harness();
  await withServer(app, async (base) => {
    const response = await post(`${base}/api/registration/rota-que-nao-existe`, UPDATE, BEARER);
    assert.equal(response.status, 404);
    const text = await response.text();
    let code = "";
    try {
      code = String(JSON.parse(text)?.code || "");
    } catch {
      // Corpo que não é JSON: sem código.
    }
    assert.equal(code, "");
  });
  assert.deepEqual(calls, []);
});

import assert from "node:assert/strict";
import test from "node:test";
import { createClientErrorLimiter } from "./client-error-report.js";
import { createHttpApp } from "./http-app.js";
import { PANEL_EMAILS_ENV } from "./panel-access.js";

// Painel interno (ICM 89, #381, decisão 0018), pela rota, com um store de
// mentira. A conta que abre nos testes é painel@example.test; nenhum e-mail
// de verdade entra aqui.
const OWNER = "painel@example.test";
const NOW = new Date("2026-12-05T15:00:00.000Z");
const SECRET = "segredo-de-teste-com-mais-de-trinta-e-dois-caracteres";
const SESSION = `pms_${"a".repeat(43)}`;
const OTHER_SESSION = `pms_${"b".repeat(43)}`;
const READER = "11111111-1111-4111-8111-111111111111";
const PERSON = "22222222-2222-4222-8222-222222222222";
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

function harness({ store: overrides = {}, env = {}, identity, panelLimiter } = {}) {
  const calls = [];
  const logs = [];
  const call = (name, value) => async (input) => {
    calls.push([name, input]);
    return typeof value === "function" ? value(input) : value;
  };
  const store = {
    health: async () => {},
    signInWithGoogle: call("signInWithGoogle", { sessionToken: SESSION, account: { displayName: "Ana", avatarUrl: "" }, player: {}, merge: null }),
    myProfile: call("myProfile", { enabled: false, handle: null }),
    // Só a sessão SESSION está marcada.
    panelSession: async (token, now) => {
      calls.push(["panelSession", { token, now }]);
      return token === SESSION ? { playerId: READER } : null;
    },
    panelOverview: call("panelOverview", { totals: { accounts: 3 }, surveys: [], days: [] }),
    panelSurvey: call("panelSurvey", { survey: { id: "famosos-01" }, cards: [] }),
    panelGroups: call("panelGroups", { groups: [] }),
    panelCrossing: call("panelCrossing", { cells: [] }),
    panelPeople: call("panelPeople", { people: [], total: 0, nextCursor: null }),
    panelPerson: call("panelPerson", { person: { id: PERSON, name: "Bruno" }, surveys: [], taps: [] }),
    panelAccessLog: call("panelAccessLog", { events: [] }),
    ...overrides,
  };
  const logger = Object.fromEntries(["debug", "info", "warn", "error"].map((level) => [level, (entry) => logs.push(entry)]));
  const environment = { PHOTO_SURVEYS_ENABLED: "true", VOTER_NETWORK_SECRET: SECRET, [PANEL_EMAILS_ENV]: OWNER, ...env };
  const app = createHttpApp({
    store,
    googleIdentity: { configured: true, verify: async () => identity || { subject: "google-teste", displayName: "Ana", avatarUrl: "", email: OWNER, emailVerified: true } },
    logger,
    env: environment,
    clock: () => NOW,
    ...(panelLimiter ? { panelLimiter } : {}),
  });
  return { app, calls, logs, env: environment };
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

const signIn = (baseUrl, headers = {}) => fetch(`${baseUrl}/api/auth/google`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify({ credential: "credencial-de-teste" }),
});

// O que identifica uma resposta, tirando o que muda a cada pedido.
async function shape(response, path) {
  const headers = Object.fromEntries([...response.headers.entries()].filter(([name]) => !["date", "x-request-id", "content-length"].includes(name)));
  return { status: response.status, headers, body: (await response.text()).replaceAll(path, "<caminho>") };
}

test("a entrada de quem está na lista marca a sessão por 12 horas e responde panel: true, sem o e-mail", async () => {
  const { app, calls, logs } = harness();
  await withServer(app, async (baseUrl) => {
    const response = await signIn(baseUrl);
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.equal(JSON.parse(text).panel, true);
    assert.doesNotMatch(text, /example\.test|emailVerified|"email"/);
  });
  const [, received] = calls.find(([name]) => name === "signInWithGoogle");
  // O banco recebe a identidade sem o e-mail e a hora até a qual a sessão abre.
  assert.deepEqual(received.identity, { subject: "google-teste", displayName: "Ana", avatarUrl: "" });
  assert.equal(received.panelUntil.toISOString(), "2026-12-06T03:00:00.000Z");
  assert.doesNotMatch(JSON.stringify(received), /example\.test/);
  assert.doesNotMatch(JSON.stringify(logs), /example\.test/);
});

test("a lista vale sem diferença de maiúscula e sem espaços em volta", async () => {
  const { app, calls } = harness({ env: { [PANEL_EMAILS_ENV]: " outra@example.test ,  PAINEL@Example.Test " } });
  await withServer(app, async (baseUrl) => {
    assert.equal((await (await signIn(baseUrl)).json()).panel, true);
  });
  assert.ok(calls.find(([name]) => name === "signInWithGoogle")[1].panelUntil instanceof Date);
});

test("quem não está na lista, e-mail não conferido e lista vazia entram sem marca e sem o campo", async () => {
  const cases = [
    { identity: { subject: "s", displayName: "Bruno", avatarUrl: "", email: "bruno@example.test", emailVerified: true } },
    { identity: { subject: "s", displayName: "Ana", avatarUrl: "", email: OWNER, emailVerified: false } },
    { identity: { subject: "s", displayName: "Ana", avatarUrl: "", email: "", emailVerified: true } },
    // O verificador de antes, ou o dos outros testes, não manda e-mail.
    { identity: { subject: "s", displayName: "Ana", avatarUrl: "" } },
    { env: { [PANEL_EMAILS_ENV]: "" } },
    { env: { [PANEL_EMAILS_ENV]: " , " } },
    { env: { [PANEL_EMAILS_ENV]: undefined } },
  ];
  for (const options of cases) {
    const { app, calls } = harness(options);
    await withServer(app, async (baseUrl) => {
      const response = await signIn(baseUrl);
      assert.equal(response.status, 200);
      const text = await response.text();
      assert.equal(Object.hasOwn(JSON.parse(text), "panel"), false, JSON.stringify(options));
      assert.doesNotMatch(text, /example\.test/);
    });
    const [, received] = calls.find(([name]) => name === "signInWithGoogle");
    assert.equal(Object.hasOwn(received, "panelUntil"), false, JSON.stringify(options));
    assert.equal(Object.hasOwn(received.identity, "email"), false);
    assert.equal(Object.hasOwn(received.identity, "emailVerified"), false);
  }
});

test("uma falha na entrada não põe o e-mail no log nem na resposta", async () => {
  const failure = Object.assign(new Error("banco fora do ar"), { status: 500 });
  const { app, logs } = harness({ store: { signInWithGoogle: async () => { throw failure; } } });
  await withServer(app, async (baseUrl) => {
    const response = await signIn(baseUrl);
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /example\.test/);
  });
  assert.ok(logs.some((entry) => entry.event === "request_failed"));
  assert.doesNotMatch(JSON.stringify(logs), /example\.test/);
});

const PANEL_PATHS = [
  "/api/panel/overview",
  "/api/panel/surveys/famosos-01",
  "/api/panel/surveys/famosos-01/groups",
  "/api/panel/crossings?a=famosos-01&b=looks-01",
  "/api/panel/people",
  `/api/panel/people/${PERSON}`,
  "/api/panel/access",
];
// Sem sessão, com sessão que não abre, com chave de visitante e com texto qualquer.
const CLOSED = [{}, bearer(OTHER_SESSION), bearer(`pm2_${"c".repeat(43)}`), bearer("qualquer coisa")];
const UNKNOWN_PATH = "/api/rota-que-nao-existe";

test("sem permissão, as rotas do painel respondem como uma rota que não existe", async () => {
  const { app, calls } = harness();
  await withServer(app, async (baseUrl) => {
    const missing = await shape(await fetch(`${baseUrl}${UNKNOWN_PATH}`, { headers: bearer(OTHER_SESSION) }), UNKNOWN_PATH);
    assert.equal(missing.status, 404);
    assert.match(missing.headers["content-type"], /^text\/html/);
    assert.doesNotMatch(missing.body, /"code"/);
    for (const path of PANEL_PATHS) {
      const pathname = path.split("?")[0];
      for (const headers of CLOSED) {
        // O 404 do Express mostra o caminho sem a busca.
        const answer = await shape(await fetch(`${baseUrl}${path}`, { headers }), pathname);
        assert.deepEqual(answer, missing, `${path} ${JSON.stringify(headers)}`);
      }
    }
  });
  // Nenhuma leitura do painel foi feita.
  assert.deepEqual(calls.filter(([name]) => name.startsWith("panel") && name !== "panelSession"), []);
});

// A comparação inteira (status, cabeçalhos e corpo) vale para os outros
// métodos e para o caminho com barra no fim: nenhum deles pode responder de
// um jeito que só o painel responde.
test("sem permissão, POST, HEAD e os outros métodos respondem igual a uma rota que não existe", async () => {
  const { app, calls } = harness();
  const withBody = { "Content-Type": "application/json" };
  const methods = [
    ["POST", { headers: withBody, body: JSON.stringify({ a: 1 }) }],
    ["POST", {}],
    ["HEAD", {}],
    ["PUT", { headers: withBody, body: "{}" }],
    ["PATCH", { headers: withBody, body: "{}" }],
    ["DELETE", {}],
  ];
  await withServer(app, async (baseUrl) => {
    for (const [method, extra] of methods) {
      const ask = (path, headers) => fetch(`${baseUrl}${path}`, { method, ...extra, headers: { ...extra.headers, ...headers } });
      const missing = await shape(await ask(UNKNOWN_PATH, bearer(OTHER_SESSION)), UNKNOWN_PATH);
      assert.equal(missing.status, 404, method);
      assert.match(missing.headers["content-type"], /^text\/html/, method);
      // HEAD não tem corpo; nos outros o 404 do Express diz o método e o caminho.
      if (method === "HEAD") assert.equal(missing.body, "");
      else assert.match(missing.body, new RegExp(`Cannot ${method} <caminho>`));
      for (const path of PANEL_PATHS) {
        const pathname = path.split("?")[0];
        for (const headers of CLOSED) {
          const answer = await shape(await ask(path, headers), pathname);
          assert.deepEqual(answer, missing, `${method} ${path} ${JSON.stringify(headers)}`);
        }
      }
    }
    // HEAD: o tamanho anunciado é o do 404 daquele caminho, nem mais nem menos.
    const headUnknown = await fetch(`${baseUrl}/api/panel-x/overview`, { method: "HEAD" });
    const headPanel = await fetch(`${baseUrl}/api/panel/overview-x`, { method: "HEAD" });
    const headClosed = await fetch(`${baseUrl}/api/panel/overview`, { method: "HEAD", headers: bearer(OTHER_SESSION) });
    assert.equal(headClosed.headers.get("content-length"), String(Number(headUnknown.headers.get("content-length")) - 2));
    assert.equal(headPanel.headers.get("content-length"), headUnknown.headers.get("content-length"));
  });
  assert.deepEqual(calls.filter(([name]) => name.startsWith("panel") && name !== "panelSession"), []);
});

test("sem permissão, o caminho com barra no fim e a raiz do painel respondem igual a uma rota que não existe", async () => {
  const { app, calls } = harness();
  await withServer(app, async (baseUrl) => {
    for (const method of ["GET", "POST", "HEAD"]) {
      const unknownPath = `${UNKNOWN_PATH}/`;
      const missing = await shape(await fetch(`${baseUrl}${unknownPath}`, { method, headers: bearer(OTHER_SESSION) }), unknownPath);
      assert.equal(missing.status, 404, method);
      const paths = [
        ...PANEL_PATHS.map((path) => path.replace(/(\?|$)/, "/$1")),
        "/api/panel/",
        "/api/panel/surveys/",
        "/api/panel//overview",
      ];
      for (const path of paths) {
        const pathname = path.split("?")[0];
        assert.ok(pathname.endsWith("/") || pathname.includes("//"), path);
        for (const headers of CLOSED) {
          const answer = await shape(await fetch(`${baseUrl}${path}`, { method, headers }), pathname);
          assert.deepEqual(answer, missing, `${method} ${path} ${JSON.stringify(headers)}`);
        }
      }
      // A raiz sem barra também.
      const bare = await shape(await fetch(`${baseUrl}/api/panel`, { method, headers: bearer(OTHER_SESSION) }), "/api/panel");
      const bareMissing = await shape(await fetch(`${baseUrl}${UNKNOWN_PATH}`, { method, headers: bearer(OTHER_SESSION) }), UNKNOWN_PATH);
      assert.deepEqual(bare, bareMissing, `${method} /api/panel`);
    }
  });
  assert.deepEqual(calls.filter(([name]) => name.startsWith("panel") && name !== "panelSession"), []);
});

test("para quem abre, não há rota de escrita: outro método responde como rota que não existe", async () => {
  const { app, calls } = harness();
  await withServer(app, async (baseUrl) => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const missing = await shape(await fetch(`${baseUrl}${UNKNOWN_PATH}`, { method, headers: bearer(SESSION) }), UNKNOWN_PATH);
      for (const path of PANEL_PATHS) {
        const answer = await shape(await fetch(`${baseUrl}${path}`, { method, headers: bearer(SESSION) }), path.split("?")[0]);
        assert.deepEqual(answer, missing, `${method} ${path}`);
      }
    }
  });
  assert.deepEqual(calls.filter(([name]) => name.startsWith("panel") && name !== "panelSession"), []);
});

test("com permissão, cada rota lê o que pede, sem cache, com quem leu e a hora", async () => {
  const { app, calls } = harness();
  const reader = { readerId: READER, now: NOW };
  const routes = [
    ["/api/panel/overview", "panelOverview", reader],
    ["/api/panel/surveys/famosos-01", "panelSurvey", { ...reader, surveyId: "famosos-01" }],
    ["/api/panel/surveys/famosos-01/groups", "panelGroups", { ...reader, surveyId: "famosos-01" }],
    ["/api/panel/crossings?a=famosos-01&b=looks-01", "panelCrossing", { ...reader, a: "famosos-01", b: "looks-01" }],
    ["/api/panel/people?q=ana&cursor=10.20.x", "panelPeople", { ...reader, q: "ana", cursor: "10.20.x" }],
    ["/api/panel/people", "panelPeople", { ...reader, q: undefined, cursor: undefined }],
    [`/api/panel/people/${PERSON}`, "panelPerson", { ...reader, personId: PERSON }],
    ["/api/panel/access", "panelAccessLog", reader],
  ];
  await withServer(app, async (baseUrl) => {
    for (const [path, method, expected] of routes) {
      calls.length = 0;
      const response = await fetch(`${baseUrl}${path}`, { headers: bearer(SESSION) });
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get("cache-control"), "no-store", path);
      assert.match(response.headers.get("content-type"), /^application\/json/, path);
      await response.json();
      assert.deepEqual(calls.filter(([name]) => name !== "panelSession"), [[method, expected]], path);
      assert.deepEqual(calls[0], ["panelSession", { token: SESSION, now: NOW }]);
    }
    // Caminho que o painel não tem: o 404 de sempre, mesmo para quem abre.
    const unknown = await fetch(`${baseUrl}/api/panel/outra-coisa`, { headers: bearer(SESSION) });
    assert.equal(unknown.status, 404);
    assert.match(unknown.headers.get("content-type"), /^text\/html/);
  });
});

test("lista esvaziada desliga na hora quem já tinha sessão marcada, sem consultar a sessão", async () => {
  const { app, calls, env } = harness();
  await withServer(app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/api/panel/overview`, { headers: bearer(SESSION) })).status, 200);
    env[PANEL_EMAILS_ENV] = "";
    calls.length = 0;
    const off = await fetch(`${baseUrl}/api/panel/overview`, { headers: bearer(SESSION) });
    assert.equal(off.status, 404);
    assert.match(off.headers.get("content-type"), /^text\/html/);
    const profile = await (await fetch(`${baseUrl}/api/me/profile`, { headers: bearer(SESSION) })).json();
    assert.equal(Object.hasOwn(profile, "panel"), false);
    assert.deepEqual(calls.filter(([name]) => name.startsWith("panel")), []);
    env[PANEL_EMAILS_ENV] = OWNER;
    assert.equal((await fetch(`${baseUrl}/api/panel/overview`, { headers: bearer(SESSION) })).status, 200);
  });
});

test("a recusa de uma leitura sai em JSON, sem cache", async () => {
  const notFound = Object.assign(new Error("pessoa não encontrada"), { status: 404, code: "PANEL_PERSON_NOT_FOUND" });
  const { app } = harness({ store: { panelPerson: async () => { throw notFound; } } });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/panel/people/${PERSON}`, { headers: bearer(SESSION) });
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).code, "PANEL_PERSON_NOT_FOUND");
  });
});

// O sinal do painel sai só na resposta da entrada com Google. A leitura da
// conta voltou a ser a de antes: não leva o campo e não consulta a marca.
test("a leitura da conta não leva o campo panel, nem para a sessão que abre o painel", async () => {
  const { app, calls } = harness();
  await withServer(app, async (baseUrl) => {
    for (const token of [SESSION, OTHER_SESSION]) {
      const response = await fetch(`${baseUrl}/api/me/profile`, { headers: bearer(token) });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(await response.json(), { enabled: false, handle: null });
    }
  });
  assert.deepEqual(calls.map(([name]) => name), ["myProfile", "myProfile"]);
});

test("se não dá para conferir a permissão, a rota responde como rota que não existe e registra a falha", async () => {
  const { app, calls, logs } = harness({ store: { panelSession: async () => { throw new Error("banco fora do ar"); } } });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/panel/overview`, { headers: bearer(SESSION) });
    assert.equal(response.status, 404);
    assert.match(response.headers.get("content-type"), /^text\/html/);
  });
  assert.deepEqual(calls.filter(([name]) => name.startsWith("panel")), []);
  const failure = logs.find((entry) => entry.event === "panel_gate_failed");
  assert.equal(failure.error, "banco fora do ar");
  assert.doesNotMatch(JSON.stringify(logs), /pms_/);
});

test("o limite de pedidos vale para quem abre; quem não abre nunca recebe 429", async () => {
  let minute = 0;
  const panelLimiter = createClientErrorLimiter({ perNetworkPerMinute: 2, globalPerMinute: 10, now: () => minute * 60000 });
  const { app } = harness({ panelLimiter });
  await withServer(app, async (baseUrl) => {
    const read = (token) => fetch(`${baseUrl}/api/panel/overview`, { headers: bearer(token) });
    assert.deepEqual([(await read(SESSION)).status, (await read(SESSION)).status], [200, 200]);
    const limited = await read(SESSION);
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get("retry-after"), "60");
    assert.equal(limited.headers.get("cache-control"), "no-store");
    assert.equal((await limited.json()).code, "PANEL_RATE_LIMITED");
    for (let attempt = 0; attempt < 5; attempt += 1) assert.equal((await read(OTHER_SESSION)).status, 404);
    // Na janela seguinte volta a abrir.
    minute += 1;
    assert.equal((await read(SESSION)).status, 200);
  });
});

test("a linha de log de um pedido ao painel não leva a busca nem a sessão", async () => {
  const { app, logs } = harness();
  await withServer(app, async (baseUrl) => {
    await fetch(`${baseUrl}/api/panel/people?q=Ana`, { headers: bearer(SESSION) });
    await fetch(`${baseUrl}/api/panel/people?q=Ana`, { headers: bearer(OTHER_SESSION) });
  });
  const requests = logs.filter((entry) => entry.event === "http_request");
  assert.deepEqual(requests.map((entry) => [entry.status, entry.route, entry.path]), [
    [200, "/api/panel/people", undefined],
    [404, null, "/api/panel/people"],
  ]);
  assert.doesNotMatch(JSON.stringify(logs), /Ana|pms_/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

// A marca do painel interno (ICM 89, #381): uma chave própria no mesmo
// armazenamento da sessão, com valor fixo. O armazenamento aqui é de mentira e
// é posto no lugar antes de os módulos serem usados.
function fakeStorage() {
  const items = new Map();
  const writes = [];
  return {
    items,
    writes,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem(key, value) {
      writes.push(["set", key, String(value)]);
      items.set(key, String(value));
    },
    removeItem(key) {
      writes.push(["remove", key]);
      items.delete(key);
    },
  };
}

const storage = fakeStorage();
Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => storage });
globalThis.window = globalThis;

const { PANEL_MARK_KEY, clearPanelMark, hasPanelMark, setPanelMark } = await import("./panel-signal.js");
const { IDENTITY_KEY, signInWithGoogleCredential } = await import("./account-session.js");
const { safeStorage } = await import("./safe-storage.js");

const SESSION = `pms_${"a".repeat(43)}`;
const OTHER = `pms_${"b".repeat(43)}`;

function reset() {
  clearPanelMark();
  safeStorage.remove(IDENTITY_KEY);
  storage.items.clear();
  storage.writes.length = 0;
}

async function withAnswers(answers, run) {
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method, headers: options.headers, body: options.body ? JSON.parse(options.body) : undefined });
    const answer = answers.shift();
    if (answer instanceof Error) throw answer;
    return { ok: answer.status < 400, status: answer.status, headers: { get: () => null }, json: async () => answer.body };
  };
  try {
    await run(requests);
  } finally {
    globalThis.fetch = original;
  }
}

test("a marca é uma chave própria, com valor fixo, ao lado da chave da sessão", () => {
  reset();
  assert.equal(PANEL_MARK_KEY, "polimatch:v3:panel-mark");
  assert.notEqual(PANEL_MARK_KEY, IDENTITY_KEY);
  assert.equal(hasPanelMark(), false);
  setPanelMark(true);
  assert.equal(hasPanelMark(), true);
  // O que fica no aparelho: a chave e o valor fixo, sem dado nenhum.
  assert.deepEqual([...storage.items], [[PANEL_MARK_KEY, "1"]]);
  clearPanelMark();
  assert.equal(hasPanelMark(), false);
  assert.deepEqual([...storage.items], []);
});

test("só `true` grava a marca; qualquer outra coisa apaga a que estava", () => {
  for (const value of [false, undefined, null, "true", 1, {}, []]) {
    reset();
    setPanelMark(true);
    setPanelMark(value);
    assert.equal(hasPanelMark(), false, String(value));
    assert.equal(storage.items.has(PANEL_MARK_KEY), false, String(value));
  }
});

test("a marca vale o que está no aparelho agora, inclusive o que outra aba mudou", () => {
  reset();
  setPanelMark(true);
  // A outra aba saiu da conta: a marca some do armazenamento, sem passar por esta página.
  storage.items.delete(PANEL_MARK_KEY);
  assert.equal(hasPanelMark(), false, "a cópia desta página não vale mais que o aparelho");
  // A outra aba entrou com uma conta que abre.
  storage.items.set(PANEL_MARK_KEY, "1");
  assert.equal(hasPanelMark(), true);
  // Só o valor fixo é marca.
  for (const value of ["", "0", "true", "pms_sessao", "2026-12-05T15:00:00.000Z"]) {
    storage.items.set(PANEL_MARK_KEY, value);
    assert.equal(hasPanelMark(), false, value);
  }
});

test("a entrada com Google grava a marca quando a resposta traz panel: true, antes de guardar a sessão", async () => {
  reset();
  await withAnswers([{ status: 200, body: { sessionToken: SESSION, panel: true } }], async (requests) => {
    const result = await signInWithGoogleCredential("credencial-de-teste");
    assert.equal(result.sessionToken, SESSION);
    assert.deepEqual(requests.map((request) => [request.method, request.url]), [["POST", "/api/auth/google"]]);
  });
  assert.equal(hasPanelMark(), true);
  // A marca vem antes da sessão: a outra aba acorda com a troca da sessão e já acha a marca.
  assert.deepEqual(storage.writes, [["set", PANEL_MARK_KEY, "1"], ["set", IDENTITY_KEY, SESSION]]);
  // O aparelho guarda a sessão e a marca; da resposta, mais nada.
  assert.deepEqual([...storage.items].sort(), [[PANEL_MARK_KEY, "1"], [IDENTITY_KEY, SESSION]].sort());
});

test("a entrada com Google apaga a marca quando a resposta não traz o campo, ou traz outro valor", async () => {
  for (const extra of [{}, { panel: false }, { panel: "true" }, { panel: 1 }, { panel: null }]) {
    reset();
    // A conta de antes, neste aparelho, abria o painel.
    setPanelMark(true);
    storage.writes.length = 0;
    await withAnswers([{ status: 200, body: { sessionToken: OTHER, ...extra } }], () => signInWithGoogleCredential("credencial-de-teste"));
    assert.equal(hasPanelMark(), false, JSON.stringify(extra));
    assert.deepEqual(storage.writes, [["remove", PANEL_MARK_KEY], ["set", IDENTITY_KEY, OTHER]], JSON.stringify(extra));
    assert.deepEqual([...storage.items], [[IDENTITY_KEY, OTHER]], JSON.stringify(extra));
  }
});

test("com o servidor de antes, que não manda o campo, a marca nunca é gravada", async () => {
  reset();
  await withAnswers([{ status: 200, body: { sessionToken: SESSION, account: { displayName: "Ana", avatarUrl: "" }, merge: null } }], () => signInWithGoogleCredential("credencial-de-teste"));
  assert.equal(hasPanelMark(), false);
  assert.equal(storage.writes.some(([kind, key]) => kind === "set" && key === PANEL_MARK_KEY), false);
});

test("uma entrada que falha não mexe na marca nem na sessão que estavam no aparelho", async () => {
  const failures = [
    [{ status: 500, body: { error: "falhou" } }],
    [{ status: 401, body: { code: "INVALID_GOOGLE_CREDENTIAL" } }],
    [new TypeError("sem rede")],
    // Resposta sem sessão.
    [{ status: 200, body: { panel: true } }],
  ];
  for (const answers of failures) {
    reset();
    setPanelMark(true);
    safeStorage.set(IDENTITY_KEY, SESSION);
    storage.writes.length = 0;
    await withAnswers([...answers], async () => {
      await assert.rejects(signInWithGoogleCredential("credencial-de-teste"));
    });
    assert.deepEqual(storage.writes, []);
    assert.equal(hasPanelMark(), true);
    assert.equal(storage.items.get(IDENTITY_KEY), SESSION);
  }
  // E sem marca antes, continua sem marca.
  reset();
  await withAnswers([{ status: 200, body: { panel: true } }], async () => {
    await assert.rejects(signInWithGoogleCredential("credencial-de-teste"));
  });
  assert.equal(hasPanelMark(), false);
});

test("o módulo da marca só guarda a chave com o valor fixo, pelo mesmo armazenamento da sessão", () => {
  const source = readFileSync(new URL("./panel-signal.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(source.match(/safeStorage\.set\([^)]*\)/g), ["safeStorage.set(PANEL_MARK_KEY, PANEL_MARK_VALUE)"]);
  assert.match(source, /const PANEL_MARK_VALUE = "1";/);
  assert.doesNotMatch(source, /setItem|sessionStorage|indexedDB|document\.cookie|caches\b|fetch\(|loadMyProfile|requestJson/);
  assert.deepEqual(source.match(/^import .*$/gm), ['import { safeStorage } from "./safe-storage.js";']);
});

// Fica por último: depois que o navegador recusa guardar, o armazenamento
// seguro passa a valer só para a aba, até a página ser recarregada.
test("com o armazenamento bloqueado, a marca vale só nesta aba, como a sessão", () => {
  reset();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("bloqueado");
    },
  });
  assert.equal(hasPanelMark(), false);
  setPanelMark(true);
  assert.equal(safeStorage.persistent, false);
  assert.equal(hasPanelMark(), true);
  clearPanelMark();
  assert.equal(hasPanelMark(), false);
  assert.deepEqual(storage.writes, []);
});

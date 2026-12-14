import assert from "node:assert/strict";
import test from "node:test";
import { googleClientId, googleLoginReady, loadGoogleIdentity, mountGoogleButton, nativeGoogle } from "./google-login.js";

test("Google login is optional when the public client id is absent", async () => {
  assert.equal(googleClientId({}), "");
  assert.equal(await mountGoogleButton({}, { clientId: "" }), false);
});

test("the official GIS renderer receives a light, compact Portuguese button", async () => {
  const calls = [];
  const element = { replaceChildren() {}, getBoundingClientRect: () => ({ width: 300 }) };
  const windowRef = { google: { accounts: { id: {
    initialize: (options) => calls.push(["initialize", options]),
    renderButton: (_element, options) => calls.push(["render", options]),
  } } } };
  const callback = () => {};
  assert.equal(await mountGoogleButton(element, { clientId: "client-id", callback, windowRef, documentRef: {} }), true);
  assert.equal(calls[0][1].client_id, "client-id");
  assert.equal(calls[0][1].callback, callback);
  assert.deepEqual(calls[1][1], { type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with", locale: "pt_BR", width: 300 });
});

test("a failed script load is discarded, so a retry requests the script again", async () => {
  const appended = [];
  const documentRef = {
    getElementById: (id) => appended.find((script) => script.id === id && !script.removed) || null,
    createElement: () => {
      const script = { listeners: {}, removed: false };
      script.addEventListener = (type, listener) => { script.listeners[type] = listener; };
      script.remove = () => { script.removed = true; };
      return script;
    },
    head: { append: (script) => appended.push(script) },
  };
  const windowRef = {};
  const first = loadGoogleIdentity(windowRef, documentRef);
  appended[0].listeners.error();
  await assert.rejects(first, /Não foi possível carregar o acesso com Google/);
  assert.equal(appended[0].removed, true, "the failed script element is removed");

  const second = loadGoogleIdentity(windowRef, documentRef);
  assert.equal(appended.length, 2, "the retry appends a fresh script instead of waiting on the dead one");
  windowRef.google = { accounts: { id: {} } };
  appended[1].listeners.load();
  assert.equal(await second, windowRef.google);
});

// ICM 93 (#392): o login nativo do Google no app do iPhone.
function capacitorWindow({ native = true, plugin = true, result, error } = {}) {
  const calls = [];
  return {
    calls,
    Capacitor: {
      isNativePlatform: () => native,
      PluginHeaders: plugin ? [{ name: "GoogleSignIn", methods: [{ name: "signIn", rtype: "promise" }] }] : [],
      nativePromise: async (...args) => {
        calls.push(args);
        if (error) throw error;
        return result;
      },
    },
  };
}

function fakeDocument() {
  const make = (tag) => {
    const node = { tag, style: {}, attributes: {}, listeners: {}, children: [], hidden: false, disabled: false, textContent: "", innerHTML: "" };
    node.setAttribute = (name, value) => { node.attributes[name] = value; };
    node.addEventListener = (type, listener) => { node.listeners[type] = listener; };
    node.replaceChildren = (...children) => { node.children = children; };
    return node;
  };
  return { createElement: make, root: make("div") };
}

test("the native login exists only inside the app that carries the plugin", () => {
  assert.equal(nativeGoogle(undefined), null);
  assert.equal(nativeGoogle({}), null);
  assert.equal(nativeGoogle(capacitorWindow({ native: false })), null, "Capacitor on the web is not the app");
  assert.equal(nativeGoogle(capacitorWindow({ plugin: false })), null, "an app build without the plugin keeps Google off");
  assert.equal(typeof nativeGoogle(capacitorWindow()).signIn, "function");
  assert.equal(googleLoginReady({}, capacitorWindow()), true, "the app needs no site client id");
  assert.equal(googleLoginReady({}, {}), false);
  assert.equal(googleLoginReady({ VITE_GOOGLE_CLIENT_ID: "web" }, {}), true);
});

test("in the app, the button opens the native login and hands its token to the site's callback", async () => {
  const windowRef = capacitorWindow({ result: { idToken: "native-id-token" } });
  const documentRef = fakeDocument();
  const slot = documentRef.root;
  const received = [];
  assert.equal(await mountGoogleButton(slot, { clientId: "", callback: (response) => received.push(response), windowRef, documentRef }), true);
  const [button, message] = slot.children;
  assert.equal(button.tag, "button");
  assert.equal(button.type, "button");
  assert.match(button.innerHTML, /Continuar com o Google/);
  assert.equal(message.attributes.role, "alert");
  assert.equal(message.hidden, true);
  await button.listeners.click();
  assert.deepEqual(windowRef.calls, [["GoogleSignIn", "signIn", {}]]);
  assert.deepEqual(received, [{ credential: "native-id-token" }]);
  assert.equal(button.disabled, false);
});

test("cancelling the native login shows nothing; a failure shows a message", async () => {
  for (const [error, shown] of [[{ code: "CANCELED", message: "Entrada cancelada." }, false], [{ code: "GOOGLE_SIGN_IN_FAILED", message: "Não foi possível entrar com o Google agora." }, true]]) {
    const documentRef = fakeDocument();
    const received = [];
    await mountGoogleButton(documentRef.root, { callback: (response) => received.push(response), windowRef: capacitorWindow({ error }), documentRef });
    const [button, message] = documentRef.root.children;
    await button.listeners.click();
    assert.deepEqual(received, []);
    assert.equal(message.hidden, !shown);
    if (shown) assert.equal(message.textContent, error.message);
  }
});

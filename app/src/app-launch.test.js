import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAUNCH_MESSAGE, announceFirstPaint, launchHandler } from "./app-launch.js";

// ICM 97: a página avisa o app do iPhone quando desenhou a primeira tela.

const nextFrame = () => {
  const queue = [];
  return { frame: (callback) => queue.push(callback), run: () => { while (queue.length) queue.shift()(); } };
};

class FakeObserver {
  static last = null;
  constructor(callback) {
    this.callback = callback;
    this.disconnected = false;
    FakeObserver.last = this;
  }
  observe(target, options) {
    this.target = target;
    this.options = options;
  }
  disconnect() {
    this.disconnected = true;
  }
}

test("o canal do app só existe dentro do app", () => {
  const handler = { postMessage() {} };
  assert.equal(launchHandler({ webkit: { messageHandlers: { [LAUNCH_MESSAGE]: handler } } }), handler);
  assert.equal(launchHandler({}), null, "site no navegador");
  assert.equal(launchHandler({ webkit: { messageHandlers: {} } }), null, "outro app com WebKit");
  assert.equal(launchHandler(undefined), null);
  assert.equal(LAUNCH_MESSAGE, "pmLaunchCover");
});

test("no site, sem app, nada é observado nem avisado", () => {
  FakeObserver.last = null;
  assert.equal(announceFirstPaint({ firstElementChild: null }, { handler: null, Observer: FakeObserver, frame: () => assert.fail() }), false);
  assert.equal(FakeObserver.last, null);
});

test("a raiz vazia: o aviso sai uma vez, dois quadros depois do primeiro elemento", () => {
  const sent = [];
  const root = { firstElementChild: null };
  const frames = nextFrame();
  assert.equal(announceFirstPaint(root, { handler: { postMessage: (value) => sent.push(value) }, Observer: FakeObserver, frame: frames.frame }), true);
  const observer = FakeObserver.last;
  assert.equal(observer.target, root);
  assert.deepEqual(observer.options, { childList: true });

  observer.callback();
  frames.run();
  assert.deepEqual(sent, [], "ainda sem elemento: nada");
  assert.equal(observer.disconnected, false);

  root.firstElementChild = {};
  observer.callback();
  assert.equal(observer.disconnected, true);
  assert.deepEqual(sent, [], "espera os quadros");
  frames.run();
  assert.deepEqual(sent, ["ready"]);

  observer.callback();
  frames.run();
  assert.deepEqual(sent, ["ready"], "um aviso só");
});

test("a raiz já desenhada, sem raiz ou sem observador: o aviso sai logo", () => {
  for (const [root, Observer] of [[{ firstElementChild: {} }, FakeObserver], [null, FakeObserver], [{ firstElementChild: null }, undefined]]) {
    const sent = [];
    const frames = nextFrame();
    FakeObserver.last = null;
    announceFirstPaint(root, { handler: { postMessage: (value) => sent.push(value) }, Observer, frame: frames.frame });
    assert.equal(FakeObserver.last, null);
    frames.run();
    assert.deepEqual(sent, ["ready"]);
  }
});

test("um erro do canal não quebra a página", () => {
  const frames = nextFrame();
  announceFirstPaint({ firstElementChild: {} }, { handler: { postMessage: () => { throw new Error("sem canal"); } }, frame: frames.frame });
  assert.doesNotThrow(() => frames.run());
});

test("a capa observa a raiz da página antes de começar", () => {
  const page = readFileSync(new URL("./photo-survey-page.js", import.meta.url), "utf8");
  assert.match(page, /import \{ announceFirstPaint \} from "\.\/app-launch\.js";/);
  assert.match(page, /const root = document\.querySelector\("#photo-survey"\);/);
  const call = page.indexOf("announceFirstPaint(root);");
  assert.ok(call > 0, "a capa chama o aviso");
  assert.ok(call < page.lastIndexOf("\ninit();"), "antes do init");
});

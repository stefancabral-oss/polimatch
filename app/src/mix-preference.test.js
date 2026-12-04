import assert from "node:assert/strict";
import test from "node:test";
import { MIX_KEY, mixEnabled, mixQueue, setMixEnabled } from "./mix-preference.js";

const memory = () => {
  const data = new Map();
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)) };
};
const survey = (id, extra = {}) => ({ id, opensAt: null, closesAt: null, ...extra });

test("votação misturada vem desligada (ICM 83) e a pessoa liga e desliga", () => {
  const storage = memory();
  assert.equal(mixEnabled(storage), false);
  setMixEnabled(true, storage);
  assert.equal(storage.getItem(MIX_KEY), "1");
  assert.equal(mixEnabled(storage), true);
  setMixEnabled(false, storage);
  assert.equal(storage.getItem(MIX_KEY), "0");
  assert.equal(mixEnabled(storage), false);
});

test("sem armazenamento, vale desligada", () => {
  const broken = { getItem() { throw new Error("bloqueado"); }, setItem() { throw new Error("bloqueado"); } };
  assert.equal(mixEnabled(broken), false);
  assert.equal(setMixEnabled(false, broken), false);
});

test("a fila começa pela pesquisa seguinte, dá a volta e termina na atual", () => {
  const surveys = [survey("a"), survey("b"), survey("c"), survey("d")];
  assert.deepEqual(mixQueue("b", surveys), ["c", "d", "a", "b"]);
  assert.deepEqual(mixQueue("d", surveys), ["a", "b", "c", "d"]);
});

test("pesquisa fechada ou ainda não aberta fica fora da fila", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  const surveys = [survey("a"), survey("b", { closesAt: "2026-12-01T00:00:00Z" }), survey("c", { opensAt: "2026-12-10T00:00:00Z" }), survey("d")];
  assert.deepEqual(mixQueue("a", surveys, now), ["d", "a"]);
});

test("pesquisa fora do catálogo: as abertas e ela no fim", () => {
  assert.deepEqual(mixQueue("x", [survey("a")]), ["a", "x"]);
});

test("armazenamento que lança erro só de ler a propriedade: vale desligada, sem quebrar", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("insecure"); } });
  try {
    assert.equal(mixEnabled(), false);
    assert.equal(setMixEnabled(false), false);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});

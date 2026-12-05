import assert from "node:assert/strict";
import test from "node:test";
import { PANEL_EMAILS_ENV, PANEL_SESSION_HOURS, createPanelAccess, panelAllows, panelEmails, panelUntil } from "./panel-access.js";

// A conta que abre o painel nos testes. Nenhum e-mail de verdade entra aqui.
const OWNER = "painel@example.test";

test("a lista sai sem espaços, em minúsculas, sem vazios nem repetidos", () => {
  assert.deepEqual(panelEmails(` Painel@Example.TEST , outra@example.test,, ${OWNER} ,`), [OWNER, "outra@example.test"]);
  assert.deepEqual(panelEmails(""), []);
  assert.deepEqual(panelEmails(undefined), []);
  assert.deepEqual(panelEmails(null), []);
  assert.deepEqual(panelEmails(" , ,"), []);
  assert.ok(Object.isFrozen(panelEmails(OWNER)));
});

test("abre quem está na lista com e-mail conferido, sem diferença de maiúscula nem de espaços em volta", () => {
  const list = panelEmails(OWNER);
  assert.equal(panelAllows(list, { email: OWNER, emailVerified: true }), true);
  assert.equal(panelAllows(list, { email: "  PAINEL@example.test ", emailVerified: true }), true);
  assert.equal(panelAllows(list, { email: "outra@example.test", emailVerified: true }), false);
  // Parte do e-mail, ou o e-mail dentro de outro, não vale.
  assert.equal(panelAllows(list, { email: "painel@example.test.br", emailVerified: true }), false);
  assert.equal(panelAllows(list, { email: "xpainel@example.test", emailVerified: true }), false);
});

test("e-mail não conferido não abre, e só `true` vale como conferido", () => {
  const list = panelEmails(OWNER);
  for (const emailVerified of [false, undefined, null, "true", 1]) {
    assert.equal(panelAllows(list, { email: OWNER, emailVerified }), false, String(emailVerified));
  }
});

test("lista vazia não abre para ninguém, nem para e-mail vazio", () => {
  assert.equal(panelAllows([], { email: OWNER, emailVerified: true }), false);
  assert.equal(panelAllows(panelEmails(" , "), { email: "", emailVerified: true }), false);
  assert.equal(panelAllows(panelEmails(OWNER), { email: "", emailVerified: true }), false);
  assert.equal(panelAllows(panelEmails(OWNER), { emailVerified: true }), false);
  assert.equal(panelAllows(panelEmails(OWNER), { email: 42, emailVerified: true }), false);
  assert.equal(panelAllows(panelEmails(OWNER)), false);
  assert.equal(panelAllows(null, { email: OWNER, emailVerified: true }), false);
});

test("a permissão dura 12 horas a partir da entrada", () => {
  assert.equal(PANEL_SESSION_HOURS, 12);
  assert.equal(panelUntil(new Date("2026-12-05T10:00:00.000Z")).toISOString(), "2026-12-05T22:00:00.000Z");
  assert.throws(() => panelUntil(new Date("nada")), TypeError);
});

test("a variável é lida a cada pergunta: esvaziar a lista desliga na hora", () => {
  const env = { [PANEL_EMAILS_ENV]: OWNER };
  const access = createPanelAccess(env);
  assert.equal(access.enabled(), true);
  assert.equal(access.allows({ email: OWNER, emailVerified: true }), true);
  env[PANEL_EMAILS_ENV] = "";
  assert.equal(access.enabled(), false);
  assert.equal(access.allows({ email: OWNER, emailVerified: true }), false);
  delete env[PANEL_EMAILS_ENV];
  assert.equal(access.enabled(), false);
  env[PANEL_EMAILS_ENV] = `outra@example.test, ${OWNER.toUpperCase()}`;
  assert.equal(access.enabled(), true);
  assert.equal(access.allows({ email: OWNER, emailVerified: true }), true);
  assert.equal(access.until(new Date("2026-12-05T10:00:00.000Z")).toISOString(), "2026-12-05T22:00:00.000Z");
});

test("sem a variável, o painel está desligado para todos", () => {
  const access = createPanelAccess({});
  assert.equal(access.enabled(), false);
  assert.equal(access.allows({ email: OWNER, emailVerified: true }), false);
});

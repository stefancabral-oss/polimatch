import assert from "node:assert/strict";
import test from "node:test";
import { createGoogleIdentityVerifier } from "./google-auth.js";

test("Google login remains optional when the client id is absent", async () => {
  const verifier = createGoogleIdentityVerifier({ clientId: "" });
  assert.equal(verifier.configured, false);
  await assert.rejects(verifier.verify("credential"), (error) => error.code === "GOOGLE_LOGIN_NOT_CONFIGURED" && error.status === 503);
});

test("Google identity is derived from a verified token and stable subject", async () => {
  const calls = [];
  const verifier = createGoogleIdentityVerifier({
    clientId: "web-client.apps.googleusercontent.com",
    client: {
      async verifyIdToken(options) {
        calls.push(options);
        return { getPayload: () => ({ sub: "google-sub-123", email: "painel@example.test", email_verified: true, given_name: "Bia", picture: "https://example.com/avatar.jpg" }) };
      },
    },
  });
  const identity = await verifier.verify("signed-id-token");
  assert.deepEqual(calls, [{ idToken: "signed-id-token", audience: "web-client.apps.googleusercontent.com" }]);
  // O e-mail e se o Google o conferiu vêm junto (ICM 89, #381): só para a
  // entrada comparar com a lista do painel. A rota tira os dois antes do banco.
  assert.deepEqual(identity, { subject: "google-sub-123", displayName: "Bia", avatarUrl: "https://example.com/avatar.jpg", email: "painel@example.test", emailVerified: true });
});

test("email is never promoted to an account key", async () => {
  const verifier = createGoogleIdentityVerifier({
    clientId: "client-id",
    client: { async verifyIdToken() { return { getPayload: () => ({ sub: "stable-sub", email: "unverified@example.test", email_verified: false }) }; } },
  });
  const identity = await verifier.verify("token");
  // A chave da conta continua sendo o `sub`. O e-mail não conferido sai
  // marcado como tal: a entrada não abre o painel com ele.
  assert.equal(identity.subject, "stable-sub");
  assert.equal(identity.emailVerified, false);
  await assert.rejects(verifier.verify(""), (error) => error.code === "INVALID_GOOGLE_CREDENTIAL");
});

test("só `email_verified: true` conta como e-mail conferido, e e-mail ausente vira texto vazio", async () => {
  const payloads = [
    { sub: "a", email: "painel@example.test", email_verified: "true" },
    { sub: "b", email: "painel@example.test", email_verified: 1 },
    { sub: "c", email: "painel@example.test" },
    { sub: "d", email_verified: true },
    { sub: "e", email: 42, email_verified: true },
  ];
  const verifier = createGoogleIdentityVerifier({
    clientId: "client-id",
    client: { async verifyIdToken() { return { getPayload: () => payloads.shift() }; } },
  });
  assert.deepEqual([(await verifier.verify("t")).emailVerified, (await verifier.verify("t")).emailVerified, (await verifier.verify("t")).emailVerified], [false, false, false]);
  assert.deepEqual(await verifier.verify("t"), { subject: "d", displayName: "Jogador", avatarUrl: "", email: "", emailVerified: true });
  assert.equal((await verifier.verify("t")).email, "");
});

test("a recusa da credencial não leva o e-mail na mensagem", async () => {
  const verifier = createGoogleIdentityVerifier({
    clientId: "client-id",
    client: { async verifyIdToken() { return { getPayload: () => ({ email: "painel@example.test", email_verified: true }) }; } },
  });
  await assert.rejects(verifier.verify("token"), (error) => {
    assert.equal(error.code, "INVALID_GOOGLE_CREDENTIAL");
    assert.doesNotMatch(`${error.message} ${error.cause?.message} ${error.stack}`, /painel@example\.test/);
    return true;
  });
});

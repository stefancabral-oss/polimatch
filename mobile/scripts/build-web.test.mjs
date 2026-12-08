import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NATIVE_API_URL, nativeWebEnv } from "./build-web.mjs";

const config = JSON.parse(readFileSync(new URL("../capacitor.config.json", import.meta.url), "utf8"));
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

test("o app nativo usa a API do site no ar e não leva o cliente Google do site", () => {
  assert.equal(NATIVE_API_URL, "https://api.polimatch.com.br");
  const env = nativeWebEnv({ PATH: "/bin", VITE_API_URL: "http://localhost:3001", VITE_GOOGLE_CLIENT_ID: "x.apps.googleusercontent.com" });
  assert.equal(env.VITE_API_URL, NATIVE_API_URL);
  assert.equal("VITE_GOOGLE_CLIENT_ID" in env, false);
  assert.equal(env.PATH, "/bin");
});

test("a configuração do Capacitor fixa a identidade e as origens padrão", () => {
  assert.equal(config.appId, "br.com.polimatch.app");
  assert.equal(config.appName, "PoliMatch");
  assert.equal(config.webDir, "../app/dist");
  assert.equal(config.backgroundColor, "#ffffff");
  // Trocar o esquema ou o host apagaria o que o app guardou no aparelho.
  assert.equal(config.server, undefined);
  assert.equal(config.ios?.scheme, undefined);
  assert.equal(config.android?.androidScheme, undefined);
});

test("as versões do Capacitor são exatas e iguais", () => {
  const versions = ["@capacitor/core", "@capacitor/cli", "@capacitor/ios", "@capacitor/android"]
    .map((name) => pkg.dependencies?.[name] ?? pkg.devDependencies?.[name]);
  assert.match(versions[0], /^\d+\.\d+\.\d+$/);
  assert.deepEqual(new Set(versions).size, 1);
});

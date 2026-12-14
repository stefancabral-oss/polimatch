// ICM 93 (#392): o login nativo do Google no app do iPhone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const mobile = fileURLToPath(new URL("../", import.meta.url));
const repo = path.join(mobile, "..");
const read = (...parts) => readFileSync(path.join(mobile, ...parts), "utf8");

async function apiClientIds() {
  // Lido do código da API sem importar o módulo (o mobile não instala o back).
  const source = readFileSync(path.join(repo, "back", "src", "google-auth.js"), "utf8");
  const block = source.match(/NATIVE_GOOGLE_CLIENT_IDS = Object\.freeze\(\[([\s\S]*?)\]\)/)[1];
  return [...block.matchAll(/"([^"]+)"/g)].map(([, id]) => id);
}

test("o app do iPhone usa o mesmo cliente do Google que a API aceita, com o endereço de volta dele", async () => {
  const plist = read("ios", "App", "App", "Info.plist");
  const clientId = plist.match(/<key>GIDClientID<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
  assert.ok(clientId, "GIDClientID no Info.plist");
  assert.match(clientId, /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/);
  assert.ok((await apiClientIds()).includes(clientId), "a API aceita o cliente do app");
  const reversed = `com.googleusercontent.apps.${clientId.replace(/\.apps\.googleusercontent\.com$/, "")}`;
  const schemes = [...plist.matchAll(/<key>CFBundleURLSchemes<\/key>\s*<array>([\s\S]*?)<\/array>/g)].flatMap(([, list]) => [...list.matchAll(/<string>([^<]+)<\/string>/g)].map(([, scheme]) => scheme));
  assert.deepEqual(schemes, [reversed]);
});

test("o plugin entra no pacote do app e traz só o kit oficial do Google", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.dependencies["polimatch-google-sign-in"], "file:plugins/google-sign-in");
  const plugin = JSON.parse(read("plugins", "google-sign-in", "package.json"));
  assert.deepEqual(plugin.capacitor, { ios: { src: "ios" } }, "só iPhone por enquanto");
  const swift = read("plugins", "google-sign-in", "Package.swift");
  assert.match(swift, /name: "PolimatchGoogleSignIn"/);
  assert.match(swift, new RegExp(`capacitor-swift-pm\\.git", exact: "${pkg.dependencies["@capacitor/ios"].replaceAll(".", "\\.")}"`));
  assert.match(swift, /GoogleSignIn-iOS\.git", exact: "10\.1\.0"/);
  const packages = [...swift.matchAll(/\.package\(url: "([^"]+)"/g)].map(([, url]) => url);
  assert.deepEqual(packages, ["https://github.com/ionic-team/capacitor-swift-pm.git", "https://github.com/google/GoogleSignIn-iOS.git"]);
  const app = read("ios", "App", "CapApp-SPM", "Package.swift");
  assert.match(app, /\.package\(name: "PolimatchGoogleSignIn", path: "\.\.\/\.\.\/\.\.\/plugins\/google-sign-in"\)/);
  assert.match(app, /\.product\(name: "PolimatchGoogleSignIn", package: "PolimatchGoogleSignIn"\)/);
});

test("o plugin se apresenta à página como GoogleSignIn, com o método signIn", () => {
  const source = read("plugins", "google-sign-in", "ios", "Sources", "GoogleSignInPlugin", "GoogleSignInPlugin.swift");
  assert.match(source, /@objc\(GoogleSignInPlugin\)/);
  assert.match(source, /jsName = "GoogleSignIn"/);
  assert.match(source, /CAPPluginMethod\(name: "signIn", returnType: CAPPluginReturnPromise\)/);
  assert.match(source, /call\.resolve\(\["idToken": idToken\]\)/);
  assert.match(source, /"CANCELED"/);
  // Na falha do kit, o domínio e o código do erro do Google vão no registro.
  assert.match(source, /"GOOGLE_SIGN_IN_FAILED",\s*error,\s*\["domain": nsError\.domain, "googleCode": nsError\.code\]/);
  const page = readFileSync(path.join(repo, "app", "src", "google-login.js"), "utf8");
  assert.match(page, /const NATIVE_PLUGIN = "GoogleSignIn";/);
  assert.match(page, /nativePromise\(NATIVE_PLUGIN, "signIn", \{\}\)/);
});

// Compila o app web de app/ para dentro dos apps nativos (ICM 92, #386).
//
// É o mesmo build do site (validadores e Vite), com a API do site no ar.
// Sem VITE_GOOGLE_CLIENT_ID: o botão do Google do site não funciona dentro
// de app, e o login do app chega no estágio 93. Depois daqui, `cap sync`
// copia app/dist para mobile/ios e mobile/android.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const NATIVE_API_URL = "https://api.polimatch.com.br";

export function nativeWebEnv(env = process.env) {
  const next = { ...env, VITE_API_URL: NATIVE_API_URL };
  delete next.VITE_GOOGLE_CLIENT_ID;
  return next;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const appDir = fileURLToPath(new URL("../../app/", import.meta.url));
  if (!existsSync(new URL("../../app/node_modules/", import.meta.url))) {
    console.error("Falta instalar o app web: npm ci --prefix app");
    process.exit(1);
  }
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(npm, ["run", "build"], { cwd: appDir, env: nativeWebEnv(), stdio: "inherit" });
  process.exit(result.status ?? 1);
}

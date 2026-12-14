const GOOGLE_SCRIPT_ID = "google-identity-services";
const GOOGLE_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
let scriptPromise;

export function googleClientId(environment = import.meta.env) {
  return String(environment?.VITE_GOOGLE_CLIENT_ID || "").trim();
}

const NATIVE_PLUGIN = "GoogleSignIn";

/**
 * O login nativo do Google do app do iPhone (ICM 93, #392). O botão do site
 * não funciona dentro de app: o Google bloqueia login em navegador embutido.
 * Só existe quando a página roda no app e o app traz o plugin; no site, nulo.
 */
export function nativeGoogle(windowRef = globalThis.window) {
  const capacitor = windowRef?.Capacitor;
  if (!capacitor || typeof capacitor.nativePromise !== "function") return null;
  if (capacitor.isNativePlatform?.() !== true) return null;
  const headers = Array.isArray(capacitor.PluginHeaders) ? capacitor.PluginHeaders : [];
  if (!headers.some((plugin) => plugin?.name === NATIVE_PLUGIN)) return null;
  return { signIn: () => capacitor.nativePromise(NATIVE_PLUGIN, "signIn", {}) };
}

/** Há como entrar com Google aqui: o botão do site ou o login nativo do app. */
export function googleLoginReady(environment = import.meta.env, windowRef = globalThis.window) {
  return Boolean(nativeGoogle(windowRef)) || Boolean(googleClientId(environment));
}

const GOOGLE_MARK = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

/**
 * No app, o botão abre o login nativo e entrega o token ao mesmo `callback`
 * do botão do site, no formato dele (`{ credential }`). Cancelar não mostra
 * erro; outra falha aparece embaixo do botão.
 */
function mountNativeButton(element, { callback, native, documentRef }) {
  const button = documentRef.createElement("button");
  button.type = "button";
  button.className = "pm-google-native";
  button.innerHTML = `${GOOGLE_MARK}<span>Continuar com o Google</span>`;
  Object.assign(button.style, {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    width: "100%",
    maxWidth: "320px",
    minHeight: "44px",
    padding: "0 20px",
    border: "1px solid #dadce0",
    borderRadius: "999px",
    background: "#fff",
    color: "#1f1f1f",
    font: "500 15px/1.2 system-ui, -apple-system, sans-serif",
    cursor: "pointer",
  });
  const message = documentRef.createElement("p");
  message.className = "pm-error";
  message.setAttribute("role", "alert");
  message.hidden = true;
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    button.disabled = true;
    message.hidden = true;
    try {
      const result = await native.signIn();
      if (result?.idToken) await callback?.({ credential: result.idToken });
    } catch (error) {
      if (error?.code !== "CANCELED") {
        message.textContent = error?.message || "Não foi possível entrar com o Google agora.";
        message.hidden = false;
      }
    } finally {
      button.disabled = false;
    }
  });
  element.replaceChildren(button, message);
  return true;
}

export function loadGoogleIdentity(windowRef = window, documentRef = document) {
  if (windowRef.google?.accounts?.id) return Promise.resolve(windowRef.google);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const existing = documentRef.getElementById(GOOGLE_SCRIPT_ID);
    const script = existing || documentRef.createElement("script");
    // Um script que falhou não dispara mais eventos: ele sai do documento,
    // para a próxima tentativa pedir o arquivo de novo.
    const fail = (message) => {
      script.remove?.();
      reject(new Error(message));
    };
    const onLoad = () => windowRef.google?.accounts?.id ? resolve(windowRef.google) : fail("Google Identity Services indisponível");
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", () => fail("Não foi possível carregar o acesso com Google"), { once: true });
    if (!existing) {
      script.id = GOOGLE_SCRIPT_ID;
      script.src = GOOGLE_SCRIPT_SRC;
      script.async = true;
      documentRef.head.append(script);
    }
  }).catch((error) => {
    scriptPromise = undefined;
    throw error;
  });
  return scriptPromise;
}

export async function mountGoogleButton(element, options = {}) {
  const { clientId = googleClientId(), callback } = options;
  const windowRef = options.windowRef || globalThis.window;
  const documentRef = options.documentRef || globalThis.document;
  if (!element) return false;
  const native = nativeGoogle(windowRef);
  if (native) return mountNativeButton(element, { callback, native, documentRef });
  if (!clientId) return false;
  const google = await loadGoogleIdentity(windowRef, documentRef);
  google.accounts.id.initialize({ client_id: clientId, callback, ux_mode: "popup" });
  element.replaceChildren();
  google.accounts.id.renderButton(element, {
    type: "standard",
    theme: "outline",
    size: "large",
    shape: "pill",
    text: "continue_with",
    locale: "pt_BR",
    width: Math.min(320, Math.max(240, Math.round(element.getBoundingClientRect?.().width || 280))),
  });
  return true;
}

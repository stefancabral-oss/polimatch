/**
 * A abertura do app do iPhone (ICM 97). O app deixa o símbolo da abertura na
 * frente da página até ela desenhar a primeira tela; aqui a página avisa o
 * app quando isso acontece: quando a raiz (`#photo-survey`) ganha o primeiro
 * elemento, depois de dois quadros, para a tela já estar pintada quando a
 * capa sair. No site não há app a quem avisar, e nada acontece.
 *
 * O nome do aviso é o mesmo do app (`LaunchCover.message`, em
 * mobile/ios/App/App/SceneDelegate.swift).
 */
export const LAUNCH_MESSAGE = "pmLaunchCover";

/** O canal do app, quando a página roda dentro dele; fora dele, null. */
export function launchHandler(win = globalThis.window) {
  return win?.webkit?.messageHandlers?.[LAUNCH_MESSAGE] || null;
}

/**
 * Observa a raiz e avisa o app uma vez, quando ela tiver o primeiro elemento.
 * Devolve true quando há app a avisar. As dependências entram por parâmetro
 * para o teste: `Observer` é o MutationObserver e `frame`, o
 * requestAnimationFrame.
 */
export function announceFirstPaint(root, {
  handler = launchHandler(),
  Observer = globalThis.MutationObserver,
  frame = (callback) => globalThis.requestAnimationFrame(callback),
} = {}) {
  if (!handler) return false;
  let sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    frame(() => frame(() => {
      try {
        handler.postMessage("ready");
      } catch {
        // Sem o aviso, o app tira a capa sozinho logo depois.
      }
    }));
  };
  if (!root || root.firstElementChild || !Observer) {
    send();
    return true;
  }
  const observer = new Observer(() => {
    if (!root.firstElementChild) return;
    observer.disconnect();
    send();
  });
  observer.observe(root, { childList: true });
  return true;
}

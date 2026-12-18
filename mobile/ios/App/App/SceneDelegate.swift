import UIKit
import WebKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var launchCover: LaunchCover?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let window = UIWindow(windowScene: windowScene)
        // Branco, como a página: enquanto ela carrega, nada de preto por trás (ICM 97).
        window.backgroundColor = .white
        let bridge = CAPBridgeViewController()
        window.rootViewController = bridge
        window.makeKeyAndVisible()
        self.window = window
        bridge.loadViewIfNeeded()
        launchCover = LaunchCover(window: window, webView: bridge.webView)

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// A abertura continua na frente da página (ICM 97). O iPhone mostra a tela
/// de abertura só até o app desenhar a primeira imagem; a página ainda leva um
/// tempo para carregar e, sem esta capa, aparecia uma tela branca vazia. A
/// capa é a própria tela de abertura (o símbolo no centro do branco) e sai
/// quando a página avisa que desenhou a primeira tela (app/src/app-launch.js).
/// Sem aviso, ela sai sozinha pouco depois de a página carregar, ou no limite.
final class LaunchCover: NSObject, WKScriptMessageHandler {
    static let message = "pmLaunchCover"
    /// Depois de a página carregar, quanto a capa espera o aviso.
    static let afterLoad: TimeInterval = 3
    /// O máximo que a capa fica na frente, com ou sem página.
    static let limit: TimeInterval = 15

    private weak var webView: WKWebView?
    private var cover: UIView?
    private var loading: NSKeyValueObservation?

    init(window: UIWindow, webView: WKWebView?) {
        super.init()
        guard let cover = UIStoryboard(name: "LaunchScreen", bundle: nil).instantiateInitialViewController()?.view else { return }
        cover.frame = window.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        window.addSubview(cover)
        self.cover = cover
        self.webView = webView
        webView?.configuration.userContentController.add(self, name: LaunchCover.message)
        loading = webView?.observe(\.isLoading, options: [.new]) { [weak self] webView, _ in
            guard !webView.isLoading else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + LaunchCover.afterLoad) { self?.hide() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + LaunchCover.limit) { [weak self] in self?.hide() }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == LaunchCover.message else { return }
        hide()
    }

    private func hide() {
        guard let cover = cover else { return }
        self.cover = nil
        loading = nil
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: LaunchCover.message)
        UIView.animate(withDuration: 0.2, animations: { cover.alpha = 0 }, completion: { _ in cover.removeFromSuperview() })
    }
}

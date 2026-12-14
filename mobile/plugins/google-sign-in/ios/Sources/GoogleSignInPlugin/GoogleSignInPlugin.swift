import Foundation
import Capacitor
import GoogleSignIn

/// Entrar com o Google pelo app do iPhone (ICM 93, #392).
///
/// O botão do Google do site não funciona dentro de app: o Google bloqueia
/// login em navegador embutido. Aqui o kit oficial abre a conta do Google e
/// devolve só o token de identidade, que a página troca pela sessão na API,
/// como faz o site. O cliente do Google vem do `GIDClientID` do Info.plist.
@objc(GoogleSignInPlugin)
public class GoogleSignInPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GoogleSignInPlugin"
    public let jsName = "GoogleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleOpenURL(_:)),
            name: .capacitorOpenURL,
            object: nil
        )
    }

    /// A volta do Google pelo endereço do app chega aqui pelo Capacitor.
    @objc func handleOpenURL(_ notification: Notification) {
        guard let object = notification.object as? [String: Any],
              let url = object["url"] as? URL else { return }
        _ = GIDSignIn.sharedInstance.handle(url)
    }

    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else {
                call.reject("Não foi possível abrir o Google agora.", "NO_VIEW")
                return
            }
            GIDSignIn.sharedInstance.signIn(withPresenting: presenter) { result, error in
                if let error = error {
                    if let googleError = error as? GIDSignInError, googleError.code == .canceled {
                        call.reject("Entrada cancelada.", "CANCELED")
                    } else {
                        // O domínio e o código do erro do Google vão junto, para
                        // o registro do app dizer o que falhou (chaveiro, rede...).
                        let nsError = error as NSError
                        call.reject(
                            "Não foi possível entrar com o Google agora.",
                            "GOOGLE_SIGN_IN_FAILED",
                            error,
                            ["domain": nsError.domain, "googleCode": nsError.code]
                        )
                    }
                    return
                }
                guard let idToken = result?.user.idToken?.tokenString, !idToken.isEmpty else {
                    call.reject("O Google não devolveu a credencial.", "NO_ID_TOKEN")
                    return
                }
                call.resolve(["idToken": idToken])
            }
        }
    }
}

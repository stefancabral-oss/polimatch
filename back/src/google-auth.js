import { OAuth2Client } from "google-auth-library";

// O app do iPhone entra com o cliente do Google para iPhone (ICM 93, #392,
// decisão 0020). O ID de um cliente OAuth não é segredo: vai dentro do app,
// como o do site vai dentro da página. Fica no código, ao lado das origens do
// app, para não depender de variável do servidor.
export const NATIVE_GOOGLE_CLIENT_IDS = Object.freeze([
  "730443336715-7u8dtt2m4lb1thrk3mtd0v06dfj7mfb2.apps.googleusercontent.com",
]);

export function createGoogleIdentityVerifier({ clientId = process.env.GOOGLE_CLIENT_ID, nativeClientIds = NATIVE_GOOGLE_CLIENT_IDS, client } = {}) {
  const normalizedClientId = String(clientId || "").trim();
  const oauthClient = client || (normalizedClientId ? new OAuth2Client(normalizedClientId) : null);
  // O token vale se foi emitido para o site ou para o app. Sem o cliente do
  // site configurado, a entrada com Google fica desligada nos dois.
  const audiences = [normalizedClientId, ...nativeClientIds.map((id) => String(id || "").trim())].filter(Boolean);
  const audience = audiences.length === 1 ? audiences[0] : [...new Set(audiences)];

  return {
    configured: Boolean(normalizedClientId),

    async verify(credential) {
      const token = String(credential || "").trim();
      if (!normalizedClientId) {
        const error = new Error("acesso com Google ainda não configurado");
        error.status = 503;
        error.code = "GOOGLE_LOGIN_NOT_CONFIGURED";
        throw error;
      }
      if (!token || token.length > 8192) {
        const error = new Error("credencial do Google inválida");
        error.status = 400;
        error.code = "INVALID_GOOGLE_CREDENTIAL";
        throw error;
      }

      try {
        const ticket = await oauthClient.verifyIdToken({ idToken: token, audience });
        const payload = ticket.getPayload() || {};
        if (!payload.sub) throw new Error("identidade ausente");
        // O e-mail e se o Google o conferiu (ICM 89, #381, decisão 0018) saem
        // daqui só para a entrada comparar com a lista de quem abre o painel,
        // na memória. A rota tira os dois antes de chamar o banco: o e-mail
        // não é gravado, não vai para log e não volta em resposta.
        return {
          subject: String(payload.sub),
          displayName: String(payload.given_name || payload.name || "Jogador"),
          avatarUrl: String(payload.picture || ""),
          email: typeof payload.email === "string" ? payload.email : "",
          emailVerified: payload.email_verified === true,
        };
      } catch (cause) {
        const error = new Error("não foi possível confirmar esta conta Google", { cause });
        error.status = 401;
        error.code = "INVALID_GOOGLE_CREDENTIAL";
        throw error;
      }
    },
  };
}

# HANDOFF — [ICM 93] Entrar no app com o Google

## Status

- Estado: `pronto para gate`
- Issue: #392
- Branch: `icm-93-google-no-app`
- Base: `main` em `eb3aaa7`

## Entregue

- Plugin `mobile/plugins/google-sign-in` (pacote Swift
  `PolimatchGoogleSignIn`, classe `GoogleSignInPlugin`, nome na página
  `GoogleSignIn`, método `signIn`). Ele usa o GoogleSignIn-iOS 10.1.0 e
  devolve `{ idToken }`. Cancelar devolve o código `CANCELED`.
- No app, `mountGoogleButton` desenha o botão "Continuar com o Google" e
  entrega o token ao mesmo `callback` do botão do site. O menu e a entrada
  da pesquisa usam `googleLoginReady()`, que vale no site com o cliente do
  site e no app com o plugin.
- A API aceita o público do site ou do cliente do iPhone
  (`NATIVE_GOOGLE_CLIENT_IDS` em `back/src/google-auth.js`).
- `Info.plist`: `GIDClientID`, o endereço de volta do Google e
  `CFBundleName` "PoliMatch". Antes, o aviso do iOS dizia "App".
- `Package.resolved` guardado, com as versões dos pacotes Swift.

## Testes executados

- `npm test --prefix app`: 424/424.
- `npm test --prefix mobile`: 14/14.
- `node --test src/google-auth.test.js` em `back/`: 7/7.
- Build do iPhone para o simulador (Xcode 27.2, iOS 27.2) no iMac: ok.
- No simulador (iPhone 18 Pro):
  - o menu do app mostra "Continuar com o Google";
  - o toque abre o aviso do iOS e, depois dele, a página de login do Google;
  - fechar a página volta ao menu sem erro.
  - com o cliente do projeto do site, a página do Google diz "Prosseguir
    para PoliMatch" e o aviso do iOS diz "PoliMatch".

## Riscos conhecidos

- O primeiro cliente do iPhone era de outro projeto do Google Cloud, e a
  página do Google mostrava o nome daquele projeto. Ele foi trocado pelo
  cliente criado no projeto do login do site.
- Sem o Entrar com Apple, o app não passa na revisão da App Store (regra
  4.8). Ele chega quando a conta da Apple existir.

## Próximo passo exato

1. CI verde, mesclar e publicar a API e o site (autorização de 03/12/2026).
2. O Stefan entra com a conta dele no app do simulador.

## Human gate

- Decisão: `pendente`
- Responsável: Stefan

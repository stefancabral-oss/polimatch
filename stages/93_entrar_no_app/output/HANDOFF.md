# HANDOFF — [ICM 93] Entrar no app com o Google

## Status

- Estado: `publicado e aprovado`
- Issue: #392
- Branch: `icm-93-google-no-app`; registro em `icm-93-registro`
- Base: `main` em `eb3aaa7`
- PR: #393, mesclado em 14/12/2026 como `0ac93b2` (squash, "Refs #392")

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

## Publicação (14/12/2026)

- O CI do PR #393 passou nas 11 verificações, inclusive a compilação do
  iPhone e do Android e os testes nos navegadores Chromium e WebKit.
- A API e o site foram publicados no Dokploy, a partir de `0ac93b2`. O site
  ficou com `builtAt` 2026-12-14T22:04:53Z.
- Conferido só com leitura (GET):
  - home: 200;
  - `/api/health`: ok, com `googleLogin: true`;
  - o pacote do menu no ar traz o botão nativo.

## O erro do primeiro teste

- Na primeira tentativa do Stefan, o Google aceitou a conta, mas o app
  mostrou "Não foi possível entrar com o Google agora.".
- Essa é a mensagem `GOOGLE_SIGN_IN_FAILED` do plugin. O registro do sistema
  mostrou que o app chegou a trocar o código por tokens no Google. A falha
  veio depois, quando o kit tentou guardar a entrada no chaveiro.
- Causa: a compilação de teste foi feita com `CODE_SIGNING_ALLOWED=NO`. Um
  app sem assinatura não tem identificador de aplicativo e, sem ele, não
  acessa o chaveiro.
- A mesma versão, recompilada com a assinatura local do simulador
  (`CODE_SIGN_IDENTITY=-`), entrou na segunda tentativa. Nada no código do
  app nem da API estava errado. No aparelho e nas lojas o app vai sempre
  assinado.
- O que mudou no registro (PR `icm-93-registro`):
  - o `mobile/README.md` explica a compilação assinada para testar o login;
  - quando o kit falha, o plugin manda o domínio e o código do erro do
    Google em `data`, com um teste.

## Próximo passo exato

1. Entrar com Apple (regra 4.8 da App Store), quando a conta da Apple
   existir.
2. Login no Android, com o cliente OAuth do Android.

## Human gate

- Decisão: `aprovado`, em 14/12/2026
- Responsável: Stefan
- Evidência: ele entrou com a conta dele no app do simulador e respondeu
  "Entrei". O registro do app mostrou o token devolvido pelo plugin, e a
  tela passou a mostrar a conta dele.

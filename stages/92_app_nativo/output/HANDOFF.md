# HANDOFF — [ICM 92] App para iPhone e Android: a casca nativa

## Status

- Estado: `pronto para gate` (mesclado e com a API publicada; a issue fica aberta até o Stefan ver as capturas)
- Issue: #386
- Branch: `icm-92-casca-nativa` (base `main` em `25044e5`)
- PR: #387 — https://github.com/stefancabral-oss/polimatch/pull/387
- Último commit: ver `verification.json` (`headSha`); o código está nos
  commits `57d1d83` (API), `caf4285` (casca nativa) e `477e700` (CI)

Nada foi mesclado nem publicado. Nenhuma conta foi criada, nenhum segredo ou
variável do repositório mudou, e o painel do Dokploy não foi aberto.

## Depois do merge (08/12/2026)

- PR #387 mesclado por squash: `main` em `4341e63`, pela autorização
  permanente de 03/12/2026 (CI verde, mescla, publica).
- Publicada só a API (`4341e63`, "1. Done" no Dokploy). O app web não mudou
  e não foi publicado de novo: `version.json` do site seguiu com o mesmo
  `builtAt` (`2026-12-08T03:22:13.109Z`) de antes.
- Conferência por GET em `https://api.polimatch.com.br/api/health` com o
  cabeçalho `Origin`: `capacitor://localhost` e `https://localhost`
  respondem 200 com `Access-Control-Allow-Origin` igual à origem;
  `https://localhost:8443` e `http://localhost` respondem 403;
  `https://polimatch.com.br` segue com 200.
- Execução do CI na `main` (run `48123865940`, push de `4341e63`): todos os
  trabalhos verdes, `native-apps / ios` e `native-apps / android` incluídos.
  As duas capturas (iPhone 17 Pro no simulador e emulador Android) mostram a
  capa com dados: "Começar", a lista "Mais pesquisas" e "Em quem você confia
  mais?" como "Encerrada". Critérios de aceite 5 e 6 atendidos.
- Falta: o Stefan ver as capturas (e, se tiver Android, o APK de teste);
  depois disso, o fechamento da issue #386 com o sim dele.

## Entregue

- **`mobile/`**, pacote próprio `polimatch-mobile` (privado, Node 22):
  - `@capacitor/core`, `@capacitor/cli`, `@capacitor/ios` e
    `@capacitor/android` em `8.6.3`, versões exatas, com `package-lock.json`
    (ver "Diferença do contrato"). `sharp` `0.35.6` (versão exata) só para
    gerar o ícone e a abertura.
  - `capacitor.config.json`: `appId` `br.com.polimatch.app`, `appName`
    `PoliMatch`, `webDir` `../app/dist`, fundo `#ffffff`; origens padrão
    (`capacitor://localhost` no iPhone, `https://localhost` no Android), sem
    `server`, `scheme` ou `androidScheme`.
  - `ios/`, gerado por `npx cap add ios` (Swift Package Manager, o padrão do
    Capacitor 8; o `cap add ios` roda sem o Xcode, então o projeto guardado é
    o que a CLI gera, com os ajustes abaixo). `CapApp-SPM/Package.swift` pede
    `capacitor-swift-pm` `exact: "8.6.3"`.
  - `android/`, gerado por `npx cap add android` (também roda sem o SDK).
  - Ajustes do contrato 4: nome "PoliMatch" na tela do aparelho
    (`CFBundleDisplayName`, `app_name`); `MARKETING_VERSION` `1.0.0` e
    `CURRENT_PROJECT_VERSION` `1`; `versionName` `1.0.0` e `versionCode` `1`;
    `TARGETED_DEVICE_FAMILY = 1`; só `UIInterfaceOrientationPortrait` (a
    lista do iPad saiu) e `android:screenOrientation="portrait"`;
    `ITSAppUsesNonExemptEncryption` falso; `minSdk` 24, `compileSdk` e
    `targetSdk` 36, como vieram do modelo.
  - Fora do git, como no modelo do Capacitor (os `.gitignore` de `ios/` e
    `android/` vêm do modelo): a cópia da web (`App/App/public`,
    `app/src/main/assets/public`), a cópia da configuração
    (`capacitor.config.json`, `capacitor.plugins.json`, `config.xml`), as
    pastas de plugins Cordova, `build/`, `node_modules/`.
  - `npm run web` (`scripts/build-web.mjs`): compila `app/` como o site
    (validadores e Vite), com `VITE_API_URL=https://api.polimatch.com.br` e
    tirando `VITE_GOOGLE_CLIENT_ID` do ambiente. `npm run sync`,
    `sync:ios`, `sync:android`: `web` e depois `cap sync`.
  - **Ícone e abertura** (contrato 5): `scripts/generate-assets.mjs`
    (`npm run assets`) gera tudo a partir de `mobile/assets/icon-1024.png` e
    `mobile/assets/symbol.svg`, cópias byte a byte de
    `app/public/brand/app-icon-1024.png` e `app/public/brand/symbol-flat.svg`
    (um teste confere). iPhone: o ícone de 1024 é a própria imagem; a
    abertura é branca com o símbolo no centro. Android: ícones antigos em
    quadrado e em círculo nas cinco densidades; ícone adaptável com fundo em
    degradê das cores dos cantos do ícone e, na frente, as duas cartas
    recortadas da própria imagem (o que fica fora da borda dourada sai), na
    mesma proporção do ícone do site, dentro do círculo seguro de 66 dp (o
    gerador para com erro se não couberem, e um teste confere pixel a
    pixel). Abertura do Android: `splash_icon.png` (o símbolo em 288 dp,
    dentro de 160 dp) como ícone da abertura do Android 12 em diante, em
    fundo branco, e no centro de `drawable/splash.xml` (branco, sem esticar)
    nas versões anteriores; as 11 imagens de abertura do modelo, que o
    Android esticava na tela, saíram.
  - `mobile/README.md`: como compilar, o que fica fora do git e como o
    ícone e a abertura foram gerados.
  - Testes (`npm test --prefix mobile`, 11): identidade, versões, orientação,
    SDKs, versão do pacote Swift igual à do npm, ícone, abertura, recorte
    dentro do círculo seguro, o que fica fora do git e fora do Docker.
- **API** (`back/src/http-app.js`, contrato 6): `NATIVE_APP_ORIGINS`
  (`capacitor://localhost`, `https://localhost`), aceitas sempre em
  `isAllowedBrowserOrigin`, também em produção e com `APP_ORIGINS`. Só o
  texto exato. Continuam recusadas em produção (403 `CORS_ORIGIN_DENIED`
  antes das rotas): `http://localhost`, `https://localhost:8443`,
  `https://localhost:443`, `https://localhost.evil.example`,
  `capacitor://evil.example`, `capacitor://localhost:8080`,
  `capacitor://localhost.evil.example`, `ionic://localhost`, as locais com
  porta, `https://www.polimatch.com.br`, `null` e as que já eram recusadas.
  Três testes novos em `back/src/http-app.test.js`, inclusive um de ponta a
  ponta em produção com `APP_ORIGINS` definida: preflight e `POST` com a
  origem do app recebem o `Access-Control-Allow-Origin` dela, sem cookie e
  sem `Access-Control-Allow-Credentials`; as origens parecidas recebem 403
  e não chegam à emissão de jogador.
- **Documentos**: `docs/security/VOTE_ABUSE_POLICY.md` na versão 18
  (#386 na lista; seção "App para iPhone e Android (versão 18)" e a regra
  em "Origem e proxy"); `README.md` (estrutura e origem de produção);
  `docs/ops/DR.md` (`APP_ORIGINS` só para origem de site).
- **CI** (contrato 7): `.github/workflows/native-apps.yml`
  (`workflow_call` e `workflow_dispatch`, `permissions: contents: read`,
  nenhum segredo), chamado pelo `ci.yml` com o filtro `native`
  (`mobile/**`, `native-apps.yml`, `ci.yml`); o `ci-gate` depende dele.
  - `ios` (`macos-26`): compila `app/` com `POLIMATCH_REQUIRE_RELEASE=1` e
    confere o SHA no `version.json`, a API do site no bundle e a ausência
    do cliente Google; `cap sync ios`; escolhe o iPhone disponível no
    runtime de iOS mais novo e liga o simulador enquanto compila;
    `xcodebuild ... CODE_SIGNING_ALLOWED=NO build`; instala, abre
    `br.com.polimatch.app`, espera o Capacitor escrever "WebView loaded",
    espera mais 20 s, `xcrun simctl io ... screenshot`, confere que a
    captura não é uma tela lisa, e guarda `polimatch-ios-screenshot`
    (captura e saída do app). Novas tentativas para ligar o simulador e
    instalar o app.
  - `android` (`ubuntu-24.04`, JDK 21 temurin): `npm test --prefix mobile`;
    o mesmo build da web; `cap sync android`; `./gradlew assembleDebug`;
    guarda `polimatch-android-debug-apk`; liga o KVM; abre o app num
    emulador (API 35, `google_apis`, x86_64, perfil `pixel_6`) com o
    `ReactiveCircus/android-emulator-runner` fixado por commit
    (`a421e43…`, v2.38.0) e uma segunda tentativa se a primeira falhar;
    espera a página `https://localhost/` com título "PoliMatch…" aparecer
    na lista de páginas da WebView (depuração aberta no APK de teste),
    espera mais 20 s, `adb exec-out screencap -p`, confere que a captura
    não é uma tela lisa, e guarda `polimatch-android-screenshot` (captura,
    lista de páginas e logcat do app).
  - `app/src/ci-workflows.test.js`: a suíte `native-apps` no mapa, o filtro
    `native`, um teste do filtro (só os três caminhos, sem segredos), um do
    workflow (runners, JDK 21, SHA no build, `cap sync`, sem assinatura,
    nomes dos artefatos) e um que exige toda ação de terceiros fixada por
    commit com a versão no comentário, em todos os workflows.
- **`.dockerignore`**: `mobile` fora do contexto das imagens do site e da
  API. Os Dockerfiles não mudaram.

## Sem o cliente Google (contrato 3)

O app é compilado sem `VITE_GOOGLE_CLIENT_ID`. Pelo código de `app/` (não
mudou), a tela fica assim:

- Na entrada de cada pesquisa, no lugar do botão do Google, o aviso "A
  entrada com Google não está disponível agora. Tente de novo mais tarde."
  e o link de volta (`signInMarkup`, `app/src/registration-view.js`).
- No menu, a área de conta não aparece: nem botão do Google, nem a dica de
  cadastro (`accountMarkup`, `app/src/site-menu.js`).
- A capa continua com a frase "Para responder, entre com Google e cadastre o
  CPF.", que dentro do app promete o que ainda não dá para fazer.
- Ninguém responde pelo app até o estágio 93. A capa com as pesquisas
  (leitura pública da API) funciona depois da publicação da API.

As capturas do CI mostram só a capa; a entrada e o menu sem o Google foram
lidos no código, não vistos em tela.

## Diferença do contrato

1. **Capacitor 8.6.3, não 8.3.8 (contrato 1).** O `Package.swift` que o
   Capacitor gera para o iPhone pede `capacitor-swift-pm` com
   `exact: "<versão do @capacitor/ios>"`, e o repositório
   `ionic-team/capacitor-swift-pm` não tem a etiqueta `8.3.8` (tem `8.3.7`
   e, publicada na mesma hora que o 8.3.8 do npm, uma `8.6.8` que não
   existe no npm). Com 8.3.8, o Xcode não resolve o pacote e o app de
   iPhone não compila. A 8.6.3 é a `latest-8` do npm, pede Node 22 (a 9
   pede Node 24), tem a etiqueta no `capacitor-swift-pm` e traz o mesmo
   modelo de Android (Gradle 8.14.3, AGP 8.13, SDK 24/36). No iPhone, o
   modelo da 8.6.3 traz o ciclo de vida por cena (`SceneDelegate.swift`),
   que a Apple passa a exigir. O `npm audit` acusa a faixa 8.3.5–8.4.2 do
   aviso GHSA-rvm3-566m-v7fv (proxy interno do Capacitor); o código da
   8.3.8 já tem a correção, mas a 8.6.3 não aparece no aviso: as
   dependências de execução saem com `npm audit --omit=dev` limpo.
2. **Abertura do Android (contrato 5).** O modelo do Capacitor usa
   imagens 2:3 que o Android estica na tela; elas saíram e entrou
   `drawable/splash.xml` (branco com o símbolo no centro, sem esticar), e o
   tema de abertura ganhou `windowSplashScreenBackground`,
   `windowSplashScreenAnimatedIcon` e `postSplashScreenTheme` para o
   Android 12 em diante mostrar o mesmo símbolo em fundo branco. É o que o
   contrato pede, por um caminho diferente do modelo.

## Não entregue / pendente

- **Merge** do PR #387 (gate humano).
- **Publicação da API**: só a API muda no ar (a regra de origem). O app web
  não precisa de publicação, e nenhuma variável do Dokploy muda. Antes da
  API nova, a API recusa a origem do app (403), e as capturas do PR mostram
  a capa sem dados.
- **Capturas com dados**: depois da publicação da API, rodar o CI na `main`
  (o push do merge já roda; se a API for publicada depois, rodar de novo
  pelo `workflow_dispatch` do CI) e conferir nos artefatos
  `polimatch-ios-screenshot` e `polimatch-android-screenshot` a capa com
  as pesquisas (critério de aceite 5).
- **Critério 6** (o site no ar fica igual): conferir o
  `https://polimatch.com.br/version.json` antes e depois da publicação da
  API; o app web não é publicado de novo.
- **Estágios seguintes** (decisão 0020): 93 (entrar no app: Google nativo
  e Entrar com Apple; até lá, sem `VITE_GOOGLE_CLIENT_ID`, a entrada da
  pesquisa diz que não dá para entrar agora, e ninguém responde pelo app);
  94 (o que as lojas exigem); 95 (atualização da web pelo app,
  assinatura, TestFlight, teste fechado do Google Play).

## Testes executados

- Local (Node 22.13.0): `npm test --prefix app` (420/420),
  `npm test --prefix back` (451/451), `npm run -s test:shared` (246/246),
  `npm test --prefix mobile` (11/11). Detalhes em `verification.json`.
- CI do PR, execução `48115833846` (commit `477e700`, a última com código):
  todos os trabalhos com sucesso, inclusive `native-apps / ios` (cerca de
  6 min) e `native-apps / android` (cerca de 4,5 min, emulador na primeira
  tentativa) e o `ci-gate`. Execuções, conclusões e artefatos em
  `verification.json`.
- Capturas (`polimatch-ios-screenshot` e `polimatch-android-screenshot`,
  baixadas e olhadas): nos dois sistemas o app abre a capa do PoliMatch,
  desenhada por ele mesmo: marca no topo, "Política · 16 cartas",
  "Quem você prefere?", o leque de cartas e o botão "Tentar de novo", com o
  aviso "Não conseguimos falar com o servidor agora". O aviso é o esperado
  antes da API nova: o logcat do Android registra os pedidos a
  `https://api.polimatch.com.br/api/photo-surveys/...` barrados por CORS, e
  a saída do app no iPhone registra "Loading app at capacitor://localhost"
  e "WebView loaded". Não é tela branca, nem queda, nem a página padrão do
  Capacitor.

## Riscos conhecidos

- **A origem não identifica o app.** Qualquer app de aparelho, ou uma
  página num servidor local em `https://localhost`, pode se apresentar com
  essas origens. Não abre nada: a sessão vai no cabeçalho `Authorization`,
  sem cookie, e qualquer cliente fora do navegador já chamava a API.
- **O app leva o site parado na versão compilada.** Até o estágio 95
  (atualização da web pelo app), cada mudança de tela pede um app novo nas
  lojas. Nada vai para as lojas antes disso.
- **Service worker.** O site registra `sw.js`, que não intercepta pedidos
  nem guarda nada em cache (só apaga caches antigos). No Android ele
  registra (o Capacitor atende os pedidos do service worker); no iPhone,
  fora de domínios vinculados ao app, o WKWebView não tem service worker e
  o registro falha em silêncio. Nos dois casos o app não depende dele e
  nenhuma tela fica presa a uma versão antiga por causa dele.
- **Relato de erros.** Como no site, um erro de JavaScript no app manda um
  relato para `POST /api/client-errors`. Antes da API nova ele recebe 403
  antes das rotas; depois, vira uma linha de log, como o de qualquer
  visitante.
- **Retrato no Android 16 em tela grande.** Com `targetSdk` 36, o Android
  ignora a trava de orientação em telas de 600 dp ou mais (tablets e
  dobráveis abertos). Em telefone vale o retrato.
- **Ferramentas de desenvolvimento.** O `npm audit` acusa o `tar` usado
  pela CLI do Capacitor (só no computador de quem compila e no CI, para
  abrir os modelos do próprio pacote); não vai para o app.
- **Tamanho do app.** O app leva a web compilada inteira: `app/dist` tem
  cerca de 99 MB, quase tudo retratos (`portraits`, 56 MB) e cromos
  (`chromas`, 42 MB). O artefato `polimatch-android-debug-apk` (o APK de
  teste compactado) tem 94.033.021 bytes. Cabe no limite do Google Play
  para o pacote base (200 MB comprimido), mas é pesado para baixar; os
  estágios 94 e 95 podem deixar essas imagens fora do app e lê-las do site.
- **Ícone temático do Android 13** (camada monocromática) não foi feito.
- **CI no macOS**: o trabalho `ios` usa o runner `macos-26` (grátis em
  repositório público); fila e tempo de boot do simulador variam.

## Decisões tomadas

As escolhas do agente listadas no `CONTEXT.md` (Capacitor com o site
embutido; nome "PoliMatch" e `br.com.polimatch.app`; só iPhone; só retrato;
ícone igual ao do site e abertura branca com o símbolo) ficam para o Stefan
rever. Além delas:

- Capacitor 8.6.3 no lugar de 8.3.8 (ver "Diferença do contrato").
- Ícone adaptável em duas camadas, recortando as cartas da própria imagem
  do site, em vez de redesenhar o símbolo; o fundo perde as faixas
  diagonais suaves do ícone e fica só o degradê.
- Captura 20 s depois da página carregar, para as leituras da API
  responderem (o app desiste de cada uma em 8 s).
- Emulador Android API 35 (`google_apis`, x86_64, `pixel_6`); no iPhone, o
  iPhone disponível no iOS mais novo do runner (no PR, iPhone 17 Pro com
  iOS 26.5, Xcode 26.6).
- Origens do app aceitas também fora de produção (o contrato só fala de
  produção; em desenvolvimento a regra é a mesma).

## Próximo passo exato

1. Stefan olha as duas capturas do PR (artefatos `polimatch-ios-screenshot`
   e `polimatch-android-screenshot` da execução indicada em
   `verification.json`) e as escolhas acima, e decide o merge do #387.
2. Depois do merge, publicar só a API no Dokploy (mesmo procedimento de
   sempre, `SOURCE_COMMIT` com o SHA do merge).
3. Conferir as capturas da execução do CI na `main` depois da publicação
   (capa com dados) e o `version.json` do site igual ao de antes.
4. Abrir o estágio 93 (entrar no app), que precisa dos clientes OAuth do
   Google para iPhone e Android e da conta de desenvolvedor da Apple, em
   nome do Stefan ou da empresa dele.

## Human gate

- Decisão: `pendente`
- Responsável: Stefan
- Observação:

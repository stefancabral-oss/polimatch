# PoliMatch para iPhone e Android

Os apps de iPhone e Android levam dentro o mesmo app web de `app/`, com o
[Capacitor](https://capacitorjs.com) 8 ([ICM 92] #386, decisão 0020). A tela
é a do site; o que muda em `app/` vale para os três.

- `capacitor.config.json`: nome `PoliMatch`, identificador
  `br.com.polimatch.app`, web em `../app/dist`, fundo branco. As origens são as
  padrão do Capacitor (`capacitor://localhost` no iPhone, `https://localhost`
  no Android), que a API aceita no código (`back/src/http-app.js`).
- `ios/`: projeto do Xcode, com o Swift Package Manager. Só iPhone, só retrato.
- `android/`: projeto do Gradle. `minSdk` 24, `compileSdk` e `targetSdk` 36.
  Só retrato.
- `assets/`: as imagens de origem do ícone e da abertura.
- `scripts/`: o build da web, o gerador do ícone e da abertura, os testes e os
  roteiros do CI.

A cópia da web e da configuração dentro dos projetos (`ios/App/App/public`,
`android/app/src/main/assets/public` e vizinhos) é gerada pelo `cap sync` e
fica fora do git, como no modelo do Capacitor.

## Compilar

Precisa de Node 22. O iPhone precisa de um Mac com o Xcode 26; o Android, do
JDK 21 e do SDK do Android. Sem eles, o CI compila os dois
(`.github/workflows/native-apps.yml`).

```sh
npm ci --prefix app
npm ci --prefix mobile
cd mobile
npm run sync            # compila app/ e copia para os dois projetos
npx cap open ios        # abre no Xcode
npx cap open android    # abre no Android Studio
```

`npm run sync` roda `npm run web` e depois `npx cap sync`. O `npm run web`
compila `app/` como o site é compilado (validadores e Vite), com
`VITE_API_URL=https://api.polimatch.com.br`, a API do site no ar, e sem
`VITE_GOOGLE_CLIENT_ID`: o botão do Google do site não funciona dentro de
app. No iPhone, o botão do app usa o login nativo (abaixo). Para um só sistema:
`npm run sync:ios` ou `npm run sync:android`.

Pela linha de comando, para o simulador e sem assinatura:

```sh
cd mobile/ios/App
xcodebuild -project App.xcodeproj -scheme App -configuration Debug \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

APK de teste: `cd mobile/android && ./gradlew assembleDebug`.

## Entrar com o Google no iPhone

Desde o [ICM 93] #392, o app do iPhone entra com o Google pelo kit oficial
(`plugins/google-sign-in`, GoogleSignIn-iOS). O cliente do Google fica no
`Info.plist` (`GIDClientID` e o endereço de volta), e a API aceita o mesmo
cliente (`back/src/google-auth.js`). Os três são presos juntos por um teste.

Para testar o login no simulador, compile **com** a assinatura local, sem
`CODE_SIGNING_ALLOWED=NO`. O kit guarda a entrada no chaveiro do iPhone, e um
app sem assinatura não tem acesso a ele. Nesse caso o Google aceita a conta e,
na volta, o app mostra "Não foi possível entrar com o Google agora."

```sh
cd mobile/ios/App
xcodebuild -project App.xcodeproj -scheme App -configuration Debug \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' \
  CODE_SIGN_IDENTITY=- build
```

Quando o kit falha, o registro do app (`⚡️  [error]`) traz o domínio e o
código do erro do Google em `data`.

## Ícone e abertura

As imagens de origem estão em `assets/`:

- `icon-1024.png`: cópia de `app/public/brand/app-icon-1024.png`, o ícone do
  site;
- `symbol.svg`: cópia de `app/public/brand/symbol-flat.svg`, o símbolo.

`npm run assets` (`scripts/generate-assets.mjs`, com o `sharp`) gera, a partir
delas, o que vai para os projetos:

- iPhone: o ícone de 1024 é a própria `icon-1024.png`; a abertura
  (`Splash.imageset`, 2732 x 2732) é branca com o símbolo no centro, sem texto.
- Android, ícones antigos (até o Android 7.1): a imagem reduzida, em quadrado
  e em círculo, em todas as densidades.
- Android, ícone adaptável (Android 8 em diante): o fundo é um degradê com as
  cores dos cantos do ícone; a frente são as duas cartas recortadas da imagem
  (tudo o que fica fora da borda dourada sai), na mesma proporção do ícone do
  site. Assim as cartas ficam dentro do círculo de 66 dp que nenhuma máscara
  corta; o gerador para com erro se não couberem.
- Android, abertura: `splash_icon.png` (o símbolo, 288 dp, dentro do círculo
  de 192 dp) é o ícone da abertura do Android 12 em diante, em fundo branco, e
  fica no centro do fundo branco de `drawable/splash.xml` nas versões
  anteriores. As imagens de abertura do modelo do Capacitor, esticadas na
  tela, saem.

Depois de trocar uma imagem de origem, rode `npm run assets` e
`npm test --prefix mobile`, e guarde no git o que mudou em `ios/` e `android/`.

## Testes e CI

`npm test --prefix mobile` confere a identidade, a versão (1.0.0, compilação
1), a orientação, os SDKs, o ícone, a abertura e o que fica fora do git.

No CI, `native-apps.yml` compila o app de iPhone para o simulador (sem
assinatura), abre num iPhone do simulador e guarda a captura
(`polimatch-ios-screenshot`); e gera o APK de teste
(`polimatch-android-debug-apk`), abre num emulador e guarda a captura
(`polimatch-android-screenshot`). O app no simulador lê as rotas públicas da
API no ar como qualquer visitante: não entra em conta e não grava nada.

Ainda não há assinatura, login nativo, nem nada nas lojas: estágios 93 a 95
(decisão 0020).

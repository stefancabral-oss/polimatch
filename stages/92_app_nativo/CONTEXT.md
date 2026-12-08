# ICM 92 — App para iPhone e Android: a casca nativa — #386

Base: `main` em `25044e5`.
Ler o contexto raiz, o `AGENTS.md` e a decisão 0020 (app nas lojas com
Capacitor, em volta do mesmo site), que registra as escolhas deste estágio e
a ordem dos estágios seguintes.

## Objetivo

Em 08/12/2026 o Stefan pediu: "precisamos começar a construir o app para
IOS e Android, para colocar na loja." Este estágio é o primeiro passo: um app
de iPhone e um de Android que embrulham o mesmo app web, compilam no CI e
abrem no simulador. O login dentro do app, as exigências das lojas e a
subida para as lojas ficam para os estágios 93, 94 e 95.

## Escopo

- `mobile/`: pacote próprio com o Capacitor, a configuração, os projetos
  nativos (`mobile/ios/`, `mobile/android/`), as imagens de origem do ícone
  e da abertura e um `README.md` curto de como compilar.
- `back/src/http-app.js` e os testes dele: as origens do app nativo.
- `.github/workflows/native-apps.yml` (novo), `.github/workflows/ci.yml` e
  `app/src/ci-workflows.test.js`: a compilação no CI.
- `docs/security/VOTE_ABUSE_POLICY.md` (versão 18) e `README.md`: a regra de
  origem nova.
- `.dockerignore`, se preciso, para `mobile/` não entrar no contexto das
  imagens.

## Fora de escopo

- Qualquer mudança de comportamento em `app/` (telas, textos, rotas).
- Entrar com Google dentro do app e Entrar com Apple (estágio 93).
- Apagar a conta pelo app, bloquear pessoas, textos e capturas das lojas,
  rótulos de privacidade (estágio 94).
- Assinatura, TestFlight, teste fechado do Google Play (estágio 95).
- Banco, regra de voto, cadastro.
- Painel do Dokploy: nenhuma variável muda.

## Contratos

1. **Pacote.** `mobile/package.json` (`polimatch-mobile`, privado), com
   versões exatas: `@capacitor/core`, `@capacitor/cli`, `@capacitor/ios` e
   `@capacitor/android` em `8.3.8`; `package-lock.json` junto. Node 22, o
   mesmo do resto do CI.
2. **Configuração.** `mobile/capacitor.config.json`: `appId`
   `br.com.polimatch.app`, `appName` `PoliMatch`, `webDir` `../app/dist`,
   fundo branco. As origens ficam as padrão do Capacitor
   (`capacitor://localhost` no iPhone, `https://localhost` no Android):
   trocar depois apagaria o que o app guardou no aparelho.
3. **A web do app.** Um comando em `mobile/` compila `app/` como o site é
   compilado, com `VITE_API_URL=https://api.polimatch.com.br` (o endereço
   que o site no ar usa), e copia o resultado para os dois projetos
   (`npx cap sync`). Sem `VITE_GOOGLE_CLIENT_ID` neste estágio: o botão do
   Google do site não funciona dentro do app e será trocado no estágio 93.
   O que a tela mostra sem ele fica registrado no HANDOFF.
4. **Projetos nativos.** Gerados com `npx cap add ios` (Swift Package
   Manager, o padrão do Capacitor 8) e `npx cap add android`, e guardados no
   repositório sem dependências baixadas e sem saída de compilação (a cópia
   da web e a cópia da configuração dentro deles ficam fora do git, como no
   modelo do Capacitor). Ajustes:
   - nome na tela do aparelho "PoliMatch"; versão `1.0.0`, compilação `1`
     (iPhone: `MARKETING_VERSION` e `CURRENT_PROJECT_VERSION`; Android:
     `versionName` e `versionCode`);
   - só iPhone no iOS (`TARGETED_DEVICE_FAMILY = 1`) e só retrato nos dois;
   - `ITSAppUsesNonExemptEncryption` falso no `Info.plist` (o app só usa
     HTTPS);
   - Android: `minSdk`, `compileSdk` e `targetSdk` do modelo do
     Capacitor 8 (24 e 36).
5. **Ícone e abertura.** O ícone é o que o site já usa
   (`app/public/brand/app-icon-1024.png`), em todos os tamanhos que os dois
   sistemas pedem, inclusive o ícone adaptável do Android, sem nada
   essencial cortado pelas máscaras redondas. A abertura é fundo branco com o
   símbolo do PoliMatch (`app/public/brand/symbol-flat.svg`) no centro, sem
   texto. As imagens de origem ficam em `mobile/assets/`, e o `README.md` de
   `mobile/` diz como elas foram geradas.
6. **API.** Em `back/src/http-app.js`, as duas origens do app nativo,
   `capacitor://localhost` e `https://localhost`, são aceitas sempre, também
   em produção e com `APP_ORIGINS` definida, ao lado das origens do site.
   Continuam recusadas em produção: `http://localhost` sem porta,
   `https://localhost` com porta, `capacitor://` com outro host e qualquer
   outra origem que já era recusada. A sessão vai no cabeçalho
   `Authorization`, não em cookie: aceitar essas origens não dá a uma página
   nada que ela não tenha sem elas. Testes de unidade cobrem cada caso.
   `docs/security/VOTE_ABUSE_POLICY.md` sobe para a versão 18 com a regra, e
   o `README.md` acompanha.
7. **CI.** `.github/workflows/native-apps.yml`, chamado pelo `ci.yml` como as
   outras suítes (`workflow_call` e `workflow_dispatch`), com o filtro de
   caminho `native` (`mobile/**`, `.github/workflows/native-apps.yml`,
   `.github/workflows/ci.yml`); o `ci-gate` passa a depender dele, e
   `app/src/ci-workflows.test.js` conhece a suíte nova. Dois trabalhos:
   - **iPhone**, em `macos-26` (Xcode 26): compila `app/`, roda
     `cap sync ios`, compila o app para o simulador sem assinatura, abre num
     iPhone do simulador, espera a capa carregar e guarda a captura da tela
     como artefato.
   - **Android**, em `ubuntu-24.04` com JDK 21: compila `app/`, roda
     `cap sync android`, gera o APK de teste (`assembleDebug`), abre num
     emulador, guarda a captura da tela e guarda o APK como artefato.
   Ações de terceiros fixadas por commit, como o `dorny/paths-filter`.
8. **O site fica igual.** Nenhum arquivo de `app/` muda, fora
   `app/src/ci-workflows.test.js`. As imagens Docker do site e da API ficam
   iguais, fora a regra de origem da API.

## Regras

1. Produção só por leitura. No CI, o app aberto no simulador lê as rotas
   públicas da API como qualquer visitante: não entra em conta e não grava
   nada. Antes da API nova estar no ar, a API recusa a origem do app, e a
   captura do pull request mostra a capa sem dados; a captura com dados sai
   da execução na `main`, depois da publicação da API.
2. Nada de banco: nenhuma migração, nenhuma tabela, nenhuma rota nova.
3. Nenhuma conta criada em nome do Stefan (Apple, Google Play, Google Cloud).
4. Visual mínimo, sem verde com dourado nas telas novas (a abertura é branca;
   o ícone é o que o site já usa).
5. Ordem de publicação: só a API muda no ar; o app web não precisa de
   publicação.

## Escolhas do agente, para o Stefan rever

1. Capacitor, com o site embutido no app (não o app abrindo o site no ar).
2. Nome "PoliMatch" e identificador `br.com.polimatch.app` (depois da
   primeira subida para as lojas o identificador não muda mais).
3. Só iPhone no iOS, sem iPad (o iPad pediria capturas próprias na loja).
4. Só retrato.
5. Ícone igual ao do site; abertura branca com o símbolo.

## Critérios de aceite

1. O trabalho do iPhone passa no CI e a captura mostra o app aberto no
   simulador.
2. O trabalho do Android passa no CI, gera o APK e a captura mostra o app
   aberto no emulador.
3. Os testes de unidade da regra de origem passam, e os de antes continuam
   passando.
4. `ci-gate` verde no pull request.
5. Depois da publicação da API, a execução na `main` mostra a capa com dados
   nas duas capturas.
6. O site no ar fica igual (mesmo `version.json` antes e depois, porque o app
   web não é publicado de novo).

## Dependências

- Nenhuma conta do Stefan é necessária neste estágio. Os estágios 93 e 95
  precisam da conta de desenvolvedor da Apple, da conta do Google Play
  Console e dos clientes OAuth do Google para iPhone e Android, todos em nome
  dele ou da empresa dele.

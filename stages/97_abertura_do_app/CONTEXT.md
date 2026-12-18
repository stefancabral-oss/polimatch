# ICM 97 — Abertura do app sem tela preta, faixa do relógio e selo da grade — #395

Base: `main` em `5da8c2d`.
Issue: #395. Em 18/12/2026 o Stefan pediu primeiro as correções e os testes
só no iMac, sem PR, sem merge e sem publicar; depois de ver o resultado,
pediu a issue e o PR ("Abre issue e PR"). Merge e publicação seguem à espera
do sim dele.
Ler o contexto raiz, o `AGENTS.md`, a decisão 0020 (app nas lojas com o
Capacitor) e os estágios 92 e 93.

## Objetivo

Na conferência de 18/12/2026 no simulador (iPhone 18 Pro, iOS 27.2), ficaram
três defeitos do app do iPhone. Ao ver a lista, o Stefan respondeu
"Sim, corrige":

1. Ao abrir, uns 10 s de tela: primeiro preta (6 s), depois branca e vazia
   (3,5 s), e só então a capa.
2. Ao rolar, o conteúdo passa por trás do relógio e da ilha.
3. Na grade do perfil, o selo "Encerrada" fica em cima do logo da carta.

## O que a investigação achou

- Tela preta: o iPhone não mostrava a tela de abertura. O registro do
  simulador dizia, a cada abertura, que o pedido de imagem da abertura do
  app foi recusado porque o app estava numa lista de bloqueio. O SplashBoard
  põe ali o app cuja abertura falhou ao ser montada, e só o tira quando o app
  é atualizado. A abertura de antes era a imagem de 2732 px do modelo do
  Capacitor, esticada na tela inteira. O momento da falha não está nos
  registros guardados; o disco do iMac estava cheio no mesmo dia.
- Tela branca: depois da abertura, o WebKit ainda sobe os processos dele e
  carrega a página, e o app mostrava a página vazia.
- Relógio: com `viewport-fit=cover`, a página vai até o topo da tela, e nada
  cobria a área do relógio ao rolar.
- Selo: além de ficar sobre o logo, o texto saía preto, porque a regra geral
  dos links das telas sociais (`.sp-main a`, cor herdada) vence o branco da
  peça.

## Escopo

- `mobile/ios/App/App/Base.lproj/LaunchScreen.storyboard`: o símbolo de 160
  pontos no centro do branco fixo, sem esticar.
- `mobile/ios/App/App/Assets.xcassets/Splash.imageset/`: o símbolo em 1x, 2x
  e 3x, no lugar das três imagens de 2732 px.
- `mobile/scripts/generate-assets.mjs`: gera a abertura nova.
- `mobile/ios/App/App/SceneDelegate.swift`: janela branca e a capa com a
  própria tela de abertura na frente da página, até a página avisar que
  desenhou a primeira tela, com saída automática 3 s depois de a página
  carregar e o limite de 15 s.
- `app/src/app-launch.js`: o aviso da página para o app (nada acontece no
  site).
- `app/src/photo-survey-page.js`: chama o aviso antes do `init()`.
- `app/src/photo-survey.css`: a faixa branca da altura da área de cima do
  aparelho.
- `app/src/social.css`: o texto da peça em branco e o selo embaixo quando há
  imagem.
- Testes: `mobile/scripts/native-project.test.mjs`,
  `app/src/app-launch.test.js`, `app/src/site-menu.test.js` e
  `app/src/social.test.js`.

## Fora de escopo

- Android, que tem a abertura própria do sistema.
- Velocidade do app compilado em Release e no iPhone de verdade (não há conta
  da Apple ainda).
- Mesclar e publicar o site, a API ou o app sem o sim do Stefan.
- Telas, regras de voto, banco.

## Critérios de aceite

1. No simulador, a abertura mostra o símbolo no branco desde o primeiro
   quadro, sem nenhum quadro preto, e o símbolo continua no mesmo lugar até
   a capa aparecer.
2. A capa tira o símbolo pelo aviso da página, antes da saída automática.
3. Ao rolar, nada aparece por trás do relógio; no navegador a faixa tem
   altura zero.
4. Na grade do perfil, o selo "Encerrada" fica embaixo, em branco, e o logo
   da carta fica livre.
5. `npm test --prefix app` e `npm test --prefix mobile` passam.

## Dependências

- ICM 92 (casca nativa) e ICM 93 (login do Google no app), já no `main`.

## Gate humano

O Stefan vê o resultado no simulador e decide o merge e a publicação.

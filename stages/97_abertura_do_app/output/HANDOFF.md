# HANDOFF — [ICM 97] Abertura do app sem tela preta, faixa do relógio e selo da grade

## Status

- Estado: `publicado, à espera do gate`
- Issue: #395
- Branch: `icm-97-abertura-do-app` (mesclada)
- PR: #396, aberto em 18/12/2026 a pedido do Stefan ("Abre issue e PR") e
  mesclado por squash em `0a05451` depois de ele dizer "Mescla e publica"
- No ar: site publicado em 19/12/2026 (00:01 UTC) no commit `0a05451`; a API
  não muda neste estágio e não foi republicada

## Entregue

- Abertura do iPhone: o símbolo de 160 pontos no centro do branco fixo. As
  três imagens de 2732 px saíram; o gerador faz as de 1x, 2x e 3x (9 KB,
  22 KB e 36 KB).
- A capa da abertura: a janela é branca e a própria tela de abertura fica na
  frente da página até ela avisar (`pmLaunchCover`) que desenhou a primeira
  tela. Sem aviso, a capa sai 3 s depois de a página carregar, e no máximo em
  15 s.
- A faixa do relógio: `body::before`, fixa, branca, da altura de
  `env(safe-area-inset-top)`, acima da página (camada 20) e abaixo do menu e
  das folhas (camada 30).
- O selo da grade: o texto da peça volta ao branco (`.sp-main a.sp-tile`), e
  com imagem o selo vai para o canto de baixo, à esquerda.

## Conferido no simulador (iPhone 18 Pro, iOS 27.2, compilação Debug)

Medido com uma foto da tela a cada 0,4 s:

| Abertura | Preto | Branco vazio | Símbolo | Capa |
| --- | --- | --- | --- | --- |
| Antes (app de 14/12) | 0 a 6,0 s | 6,5 a 9,5 s | nenhum | 10,1 s |
| Depois, primeira após instalar | nenhum | nenhum | 0,8 a 6,3 s | 6,8 s |
| Depois, abertura seguinte | nenhum | nenhum | 0,6 a 3,6 s | 4,0 s |

- O registro do simulador parou de recusar a abertura do app depois da
  instalação nova.
- Na abertura seguinte, a página terminou de carregar aos 3,6 s e a capa
  apareceu aos 4,0 s: quem tirou o símbolo foi o aviso da página, não a
  saída automática (que seria aos 6,6 s).
- O símbolo da tela de abertura do sistema e o da capa do app ficam no mesmo
  lugar: a troca não aparece.
- Rolando a capa, a carta some por baixo da faixa e o relógio fica limpo.
- Na grade do perfil, "Encerrada" aparece em branco no canto de baixo, e o
  logo da carta fica livre.
- As fotos da conferência ficaram fora do repositório: mostram as escolhas e
  fotos pessoais da conta usada no teste.

## Publicação (18/12/2026, noite)

- O CI do PR #396 passou em todas as verificações, inclusive a compilação do
  iPhone (10 min) e do Android e os testes nos navegadores Chromium e WebKit.
- Mesclado por squash em `0a05451`. Site publicado pelo botão Deploy do
  serviço PWA no painel (1 min 23 s), depois de ele entrar no painel.
- Conferido no ar, só por GET:
  - `version.json` com `builtAt` 2026-12-19T00:01:08Z (antes, 14/12);
  - home: 200; `/api/health`: 200;
  - o pacote no ar traz o aviso `pmLaunchCover`, a faixa
    `body::before` com `env(safe-area-inset-top)` e as regras do selo
    (`.sp-main a.sp-tile` e `.sp-tile img ~ .sp-tile-flag`).
- O app do iPhone leva a abertura nova na próxima compilação (já instalada
  no simulador do iMac). A foto de tela que o CI do iPhone guarda não foi
  baixada.

## Não entregue / pendente

- Medir a abertura em Release e num iPhone de verdade (espera a conta da
  Apple). Os tempos acima são do simulador, em Debug.
- O CI do iPhone tira uma foto da tela depois de abrir o app; vale olhar essa
  foto no PR.

## Testes executados

- `npm test --prefix app`: 432/432.
- `npm test --prefix mobile`: 16/16.
- `node --test shared/*.test.js`: 246/246.
- `npm run web --prefix mobile`, `npx cap sync ios` e `xcodebuild` (Debug,
  assinatura local `-`), instalado no simulador por cima do app de 14/12, com
  o login guardado.

## Riscos conhecidos

- Se a página nunca avisar (erro de JavaScript), o símbolo fica até 3 s
  depois de a página carregar.
- A faixa aparece também no site salvo na tela de início (área de cima maior
  que zero). É o mesmo defeito, e a mesma correção.
- O motivo exato da falha da abertura antiga não ficou nos registros
  guardados; a nova é a que a Apple recomenda (imagem pequena no centro).

## Decisões tomadas

- A capa é a própria tela de abertura (mesmo arquivo), para a troca não
  aparecer.
- Sem plugin novo do Capacitor (nada baixado): o aviso usa o canal de
  mensagens do WebKit.
- O selo vai para baixo só quando há imagem; sem imagem, o título ocupa a
  parte de baixo e o selo fica em cima.

## Próximo passo exato

1. O Stefan confere o site no celular (faixa do relógio no site salvo na tela
   de início e o selo da grade do perfil) e o app no simulador.
2. Com a aprovação dele, fechar a #395.

## Human gate

- Decisão: `pendente`
- Responsável: Stefan
- Observação:

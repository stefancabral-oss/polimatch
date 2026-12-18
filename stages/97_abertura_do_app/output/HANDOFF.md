# HANDOFF — [ICM 97] Abertura do app sem tela preta, faixa do relógio e selo da grade

## Status

- Estado: `pronto para gate` (PR aberto, sem merge e sem publicação)
- Issue: #395
- Branch: `icm-97-abertura-do-app`
- PR: aberto em 18/12/2026, a pedido do Stefan ("Abre issue e PR"); antes
  ele tinha pedido só o trabalho local ("não abra PR, não faça merge e não
  publique"), e o merge e a publicação seguem à espera do sim dele
- Último commit: o do PR; base `main` em `5da8c2d`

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

## Não entregue / pendente

- Mesclar e publicar: só com o sim do Stefan.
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

1. O Stefan olha o app no simulador (já instalado) e decide o merge.
2. Com o sim: merge do PR; publicar o site leva a faixa e o selo; o app leva
   tudo na próxima compilação. A API não muda.

## Human gate

- Decisão: `pendente`
- Responsável: Stefan
- Observação:

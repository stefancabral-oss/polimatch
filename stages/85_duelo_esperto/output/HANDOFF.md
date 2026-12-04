# HANDOFF — ICM 85 (#371) — Duelo esperto

Branch `icm-85-duelo-esperto`, base `main` em `6664ccd`.
Decisão 0014. Sem migração de banco.

## O que foi feito

- **Regras (`shared/duel-order.js`, novo):** funções puras, por índice de
  carta. `duelOrder` lê os duelos da pessoa e devolve, por carta, quantas ela
  deixou para trás e quantas estão à frente, por resposta direta ou por
  dedução. `nextDuels` devolve o próximo lote: duplas ainda sem ordem, das
  cartas de situação mais parecida, cada carta uma vez; as vagas que sobram, e
  o lote inteiro com a ordem fechada, vão para os duelos de prova (3 derrotas
  e 3 vitórias diretas por carta, contra a mais próxima ainda não
  enfrentada). `hasPendingDuels` diz se a pesquisa terminou
  para a pessoa. `remainingDuels` estima quantos duelos faltam.
- **Pesquisa (`shared/photo-survey.js`):** `drawDuels` monta a rodada
  seguinte; `surveyFinished` e `surveyProgress` passam a seguir a ordem
  deduzida; os pontos da pessoa nas rodadas de duelo são as cartas que ela
  deixou atrás de cada uma, mais 2 por superlike. `sumRankings` soma os
  resultados de várias pessoas; os insights (`shared/social.js`) e o geral
  usam essa soma.
- **Servidor (`back/src/photo-survey-store.js`):** a rodada seguinte de uma
  pesquisa em duelo sai de `drawDuels`, sobre as rodadas respondidas da
  pessoa; `seenAll` sai de `surveyFinished`. O progresso ganha
  `answeredDuels` e `remainingDuels`.
- **Tela:** uma linha fina no topo do duelo, ao lado da marca, sem número
  (`photo-survey-page.js`, `photo-duel.css`; a conta em `duelBar`, de
  `photo-survey-flow.js`). Anda em todo duelo, volta com "Voltar" dentro do
  lote, não volta de um lote para o outro e não enche antes do fim. No
  resultado parcial, "Faltam cerca de N duelos."; no fim, "Você concluiu esta
  pesquisa." No resultado da pessoa, ao lado de cada foto vão os pontos (a
  ordem é por eles), e não mais os votos da foto; "N votos seus" continua.
- **Aplicativo de antes:** `seenPairs` fica abaixo de `totalPairs` enquanto
  houver duelo, então o app em cache segue pedindo o lote seguinte. Com a API
  de antes, o app novo não desenha a linha e mantém os textos de antes.

## Números da simulação

`node stages/85_duelo_esperto/references/simulacao.mjs` (20 cartas, lotes de
8, 600 simulações por linha; "erro" é a distância média, em posições, entre a
ordem final e o gosto verdadeiro):

| Quem responde | Duelos (média) | 95% até | Máximo | Erro | Erro com as 190 duplas |
|---|---:|---:|---:|---:|---:|
| coerente | 71 | 75 | 78 | 0,00 | 0,00 |
| toque errado em 2% | 73 | 83 | 106 | 0,21 | 0,11 |
| toque errado em 5% | 76 | 88 | 109 | 0,59 | 0,37 |
| toque errado em 10% | 78 | 92 | 106 | 1,23 | 0,81 |
| indecisa entre vizinhas | 72 | 77 | 83 | 0,60 | 0,38 |
| muito indecisa | 77 | 86 | 111 | 2,13 | 1,26 |
| ao acaso | 74 | 81 | 115 | 6,57 | 6,08 |
| pula 1 em cada 5 | 85 | 93 | 102 | 0,42 | 0,65 |

Pessoa coerente, por tamanho: 4 cartas, 6 duelos (eram 6); 6, 13 (15); 8, 20
(28); 10, 28 (45); 12, 36 (66); 16, 53 (120); 20, 71 (190).

A primeira regra de contradição testada (reabrir todas as duplas do ciclo)
chegava a 190 duelos com 2% de toque errado; a regra adotada (item 6 da
decisão 0014) segura o pior caso: o máximo visto nas linhas acima foi 115.
Quem pula todos os duelos vê as 190 duplas.

## Escolhas novas do agente

1. Dedução por transitividade, em vez de eliminar cartas.
2. Duelos entre cartas de situação parecida; cada carta uma vez por lote.
3. A prova: 3 derrotas e 3 vitórias diretas por carta, quando há cartas.
4. A resposta direta vale mais que a dedução; o pulo não entra na dedução.
5. A regra de contradição (situação fora dela, depois saldo direto, depois
   perguntar).
6. Pontos: 1 por carta deixada para trás, mais 2 por superlike. No resultado
   da pessoa, ao lado de cada foto vão os pontos, e não os votos da foto.
7. **A linha de andamento no topo.** Vai contra o "sem contagem à vista" que
   o Stefan pediu em 02/12 (decisão 0009, item 10). Não tem número. Se ele
   não quiser, sai mexendo só na tela.
8. "Faltam cerca de N duelos." no resultado parcial.
9. Vale para todas as pesquisas em duelo; nenhuma opção nova na criação.

## Revisão independente

Um agente só de leitura revisou o diff e tentou quebrar as regras com
roteiros próprios (2 a 20 cartas, lotes de 1 a n/2, respostas coerentes, ao
acaso, com ruído, contra a ordem, pulando um terço e pulando tudo). Nenhum
defeito grave: a pesquisa sempre termina, nenhum duelo se repete, nenhuma
carta aparece duas vezes num lote, e `canContinue`, `seenPairs < totalPairs`,
"o servidor emite lote" e "não terminou" andam juntos em todos os estados.

- **Corrigido:** no resultado da pessoa, a ordem era pelos pontos e o número
  ao lado de cada foto eram os votos; em metade das pesquisas terminadas a 1ª
  aparecia com menos votos que a 3ª. Agora vão os pontos.
- **Corrigido:** a linha de andamento ficava parada em quem se contradiz ou
  pula (até 36 duelos sem andar, numa simulação com 10% de toque errado). A
  conta nova anda em todo duelo, em passos menores quando a estimativa cresce.
- **Corrigido:** o fim da pesquisa virava uma fila de lotes de 1 ou 2 duelos,
  cada um com uma ida ao servidor. As vagas do lote passam a ser preenchidas
  com duelos de prova: mesma quantidade de duelos, menos lotes (12,0 para
  10,7 em média com resposta coerente).
- **Corrigido:** as duplas vistas nas telas de antes do duelo ficavam sem
  ordem para sempre, mesmo quando os duelos novos a davam por dedução. Agora
  a dedução vale para elas; continuam sem voltar e sem contar como duelo
  vencido. Só o duelo pulado segue fora da dedução.
- **Corrigido nos testes:** uma conferência que não conferia nada em
  `playDuels`; duas importações sem uso em `social.mjs`.
- **Ficou como está:** ao reabrir a página, a linha recomeça da estimativa do
  momento e pode aparecer um pouco atrás (a decisão 0014 diz isso). O
  aplicativo em cache mostra "189 de 190 confrontos" durante a prova. O teste
  de unidade do servidor joga só uma pessoa coerente; pulo e contradição no
  servidor ficam por conta do smoke no PostgreSQL.

## Ordem de publicação

API antes do app. Com a API nova e o app de antes, a pesquisa já fica mais
curta e o texto antigo ("Você viu X de Y confrontos") mostra as duplas
resolvidas. Com o app novo, entram a linha e o texto novo.

## Não conferido

- Nenhum voto em produção; o botão real do Google não foi usado.
- Celular de verdade.
- Pessoa de verdade com rodadas de duelo gravadas antes desta etapa: coberto
  por teste de unidade e pelo smoke, não por dado de produção.

## Depende do Stefan

- Testar no celular: responder uma pesquisa de 20 fotos até o fim e ver se a
  linha do topo e a quantidade de duelos resolvem a queixa.
- Dizer se a linha de andamento fica (ela muda um pedido dele de 02/12).
- Rever as escolhas 1 a 9 acima, em especial a prova com 3 e os pontos.

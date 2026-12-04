# HANDOFF — ICM 83 (#367) — Duelo de duas fotos

Base: `main` em `24b2c88`. Decisão: `docs/decisions/0012-duelo-de-duas-fotos.md`.

## O que foi feito

- **Shared:** todas as pesquisas com `groupSize` 2. `validateBracket` passa a
  conferir o lote de duelos (`validateDuels`): uma entrada por duelo em
  `pickIds` (`""` no pulado), `superIds` só entre as escolhidas, sem campeã.
  `drawRound` monta os lotes seguintes só com duplas novas
  (`drawDuelRound`). `personalRanking` soma 1 por duelo vencido e mais 2
  (`SUPER_LIKE_BONUS`) no superlike, e segue lendo as rodadas de antes.
  `roundGroupSize` diz se uma rodada gravada é de antes (4) ou de duelo (2).
  `overallResult` pesa as rodadas de duelo pelos pontos delas sobre 7.
- **Back:** migração de acréscimo `2026-12-04-photo-survey-duels-v1`
  (`super_ids` nas duas tabelas de respostas). `POST …/response` aceita
  `superIds`, nas pesquisas do site e nas criadas. Sorteio de antes sem
  resposta sai em duplas; rodada de antes respondida volta como foi jogada.
- **App:** tela do duelo com duas fotos e a barra Voltar, Pular, Superlike e
  Trocar. O superlike é armado no botão e vale para o toque seguinte. O lote
  é enviado depois do último duelo, que fica na tela enquanto registra; o
  lote seguinte entra sem tela no meio. "Trocar" abre uma folha com as outras
  pesquisas abertas do site (as do mesmo tema primeiro), "Ver meu resultado" e
  "Ir para o início". Resultado e tela de registro mostram os superlikes. A
  votação misturada vem desligada. "Como funciona" e as descrições das
  páginas falam do duelo.
- **Correção achada no caminho:** com duas abas, a que abria o resultado
  apagava o lote guardado da outra, e esta reabria como resultado. A aba do
  resultado agora guarda o lote que estava salvo.
- **Testes:** `app/e2e/photo-duel.mjs` (10 cenários, no CI); `social.mjs` no
  duelo; `photo-survey.mjs` e `site-shell.mjs` seguem na tela de quatro
  cartas, com cópias das pesquisas no formato de antes; os smokes de banco
  `photo-survey`, `cpf-registration`, `profile` e `social` no duelo.

## Escolhas novas do agente

1. 8 duelos por lote nas pesquisas do site; na criada, fotos divididas por 2.
2. Superlike vale 3 pontos, sem limite por lote, armado no botão.
3. Pular conta como dupla vista.
4. Campeã mandada por aplicativo de antes num sorteio de duelo vira superlike.
5. No geral, as rodadas de duelo pesam os pontos delas sobre 7; os blocos de 5
   (geral e insights) são de quem escolheu ao menos uma foto.
6. Votação misturada desligada por padrão.
7. Folha "Trocar" só com pesquisas do site, as do mesmo tema primeiro, e com
   "Ver meu resultado" dentro dela.
8. Sem tela "Rodada registrada" entre os lotes e sem contador à vista.
9. A tela de quatro cartas fica no aplicativo, para quem estava no meio de
   uma rodada na hora da publicação.
10. Na linha do resultado do duelo: votos e confrontos vistos, em vez de
    rodadas.

## Revisão independente

Um subagente só de leitura revisou o diff contra `main`, rodou os testes de
unidade e simulou 408 casos da passagem do formato de antes para o duelo.
Nada grave. Três achados, os três corrigidos, cada um com teste:

1. **Médio:** quem só pulava contava no bloco de 5 do geral e dos insights:
   quatro pessoas pulando tudo e uma escolhendo davam a escolha dessa uma. Os
   blocos agora são de quem escolheu ao menos uma foto.
2. **Pequeno:** com duas abas, a resposta atrasada de um sorteio apagava o
   lote seguinte guardado pela outra aba, que ia para o resultado.
3. **Pequeno:** um lote só com duelos pulados não contava como começado:
   recarregar abria o resultado em vez do duelo.

Sem achado: dados já gravados, passagem na publicação (aplicativo de antes
com a API nova), validação no servidor e a migração.

## Ordem de publicação

API antes do app. O aplicativo de antes funciona com a API nova (recebe as
duplas e a campeã dele vira superlike); o aplicativo novo precisa da API nova.

## Não conferido

- Celular de verdade e o botão real do Google.
- A publicação em si (ver o comentário da issue #367 depois de publicado).

## Depende do Stefan

- Testar no celular e dizer se 8 duelos por lote, o superlike sem limite e a
  folha "Trocar" estão no ponto.
- Fechar a #367 depois do teste.

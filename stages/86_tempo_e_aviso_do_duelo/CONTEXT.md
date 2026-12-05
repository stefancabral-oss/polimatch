# ICM 86 — Tempo de decisão e aviso em cima do duelo — #373

Base: `main` em `3e8a304`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0012, 0014 e 0015
(`docs/decisions/0015-tempo-de-decisao-e-aviso-do-duelo.md`) e o HANDOFF do
estágio 85.

## Objetivo

Pedido do Stefan de 04/12/2026, à noite. Duas das cinco frentes que ele
listou: guardar quanto tempo a pessoa leva para decidir cada duelo, "para
também saber quando a pessoa ficou em dúvida"; e pôr em cima do duelo um
aviso curto, "para a pessoa saber o que ela está votando ali", quando a dupla
apareceu para tirar uma incongruência das respostas dela.

## Levantamento de 04/12/2026 (pedido e respostas)

As cinco frentes, e o que ele respondeu às perguntas feitas uma a uma:

1. **Sugestões de próxima pesquisa embaixo do duelo**, pequenas, "como se
   fosse do YouTube". Estágio próprio (87).
2. **Dados**: quem escolhe quem, onde, e o perfil de quem responde. À
   pergunta "quem deve ver o cruzamento de quem votou em quem?", ele
   respondeu "Só eu": leitura restrita a ele; quem cria continua vendo só o
   total, em blocos de 5. À pergunta "o cadastro passa a pedir também a
   cidade?", respondeu "Sim, pede a cidade". Disse que "classe das pessoas"
   não é classe por renda; o que é ficou em aberto. Estágio próprio (88).
3. **Tempo de decisão por duelo.** Este estágio.
4. **Aviso em cima do duelo.** À pergunta se o "tira-teima" é um aviso
   pequeno em cima do duelo dizendo por que aquela dupla apareceu, respondeu
   "É isso". Este estágio.
5. **Quem cria pesquisa**: à pergunta sobre a motivação, respondeu
   "Recompensa também" (além de reconhecimento). Estágio próprio (89); a
   parte comercial não entra neste repositório.

## Escopo

- `shared/duel-order.js`: o motivo de um duelo, pela ordem deduzida.
- `shared/photo-survey.js`: os motivos do lote; o tempo de cada duelo na
  conferência da resposta.
- `back/src/photo-survey-store.js` e a rota da resposta: guardar o tempo;
  mandar os motivos junto do lote.
- App (`photo-survey-page.js`, `photo-survey-flow.js`, `photo-duel.css`):
  medir o tempo de cada duelo, mandar com o lote e mostrar o aviso.
- Testes: unidade em `shared/`, `app/` e `back/`; smoke
  `photo-survey-smoke.mjs`; E2E `photo-duel.mjs`.
- Registro: decisão 0015, política de voto versão 13, `AGENTS.md`.

## Fora de escopo

- As frentes 1, 2 e 5 acima.
- Qualquer leitura do tempo: nem tela, nem resposta pública da API. O dado
  só é guardado; a leitura é do estágio dos dados.
- Trazer de volta um duelo em que a pessoa demorou.
- Mudar quais duelos aparecem, a ordem deles, a prova ou os pontos.

## Contratos

1. **Motivo do duelo.** `duelReason(state, a, b)` em `shared/duel-order.js`
   devolve `"tiebreak"` quando as respostas da pessoa põem `a` acima de `b`
   e `b` acima de `a` ao mesmo tempo (contradição); `"proof"` quando só um
   dos lados está acima, por dedução; `""` quando nenhuma resposta ordena a
   dupla. `duelReasons(survey, rounds, shownIds)` em `shared/photo-survey.js`
   devolve um motivo por duelo do lote, calculado sobre as rodadas
   respondidas antes dele. Em pesquisa que não é de duelo, lista vazia.
2. **Lote.** Toda resposta da API que entrega um lote de duelos por
   responder leva `reasons`, alinhado aos duelos de `shownIds` (um texto por
   duelo). O lote reaberto leva os mesmos motivos: saem das rodadas já
   respondidas, não são gravados.
3. **Tempo.** O pedido de resposta aceita `duelMs`: uma lista com um inteiro
   por duelo do lote, em milissegundos, alinhada a `pickIds`. O servidor
   arredonda, corta em `DUEL_MS_MAX` (600000) e grava. Lista ausente, de
   outro tamanho ou com valor que não é número finito e não negativo: a
   resposta é aceita e o tempo fica vazio. O tempo não entra na comparação
   do reenvio da mesma resposta.
4. **Banco.** `duel_ms integer[] NOT NULL DEFAULT '{}'` em
   `photo_survey_responses` e `photo_survey_round_responses`; migração
   `2026-12-05-photo-survey-duel-time-v1`. Só aditiva.
5. **Tela.** Com motivo, a linha de ajuda do duelo ("Toque na foto que você
   prefere.") dá lugar ao aviso, na mesma altura, sem a tela pular:
   "Tira-teima · suas respostas se cruzaram" ou "Confirmando · só para ter
   certeza". Sem motivo, ou com a API de antes, a linha de ajuda fica.
6. **Medida.** O relógio de um duelo corre só com a página visível, soma as
   vezes em que a pessoa voltou a ele com "Voltar" e para na decisão
   (escolha, superlike ou pulo).

## Regras

1. O tempo é dado declarado pelo aplicativo: não muda ponto, ordem, prova
   nem os próximos duelos, e não aparece em nenhuma leitura pública.
2. Nada destrutivo no banco; as respostas gravadas ficam como estão.
3. O aplicativo em cache continua respondendo: sem `duelMs`, a resposta é
   aceita; `reasons` a mais é ignorado por ele.
4. Os duelos sorteados, a ordem e os números da simulação do ICM 85 não
   mudam.
5. Tudo cabe em 360×640; visual mínimo; sem verde com dourado.
6. Nenhum nome de pessoa real, CPF ou dado pessoal em teste, registro ou
   captura.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- `photo-duel.mjs`, `social.mjs`, `photo-survey.mjs`, `site-shell.mjs` e
  `client-error-report.mjs` em Chromium e WebKit.
- `test:integration`, `test:photo-survey`, `test:registration`,
  `test:profile` e `test:social` em banco descartável; o smoke da pesquisa
  confere o tempo gravado e a resposta sem `duelMs`.
- `node stages/85_duelo_esperto/references/simulacao.mjs` com os mesmos
  números do HANDOFF do estágio 85.

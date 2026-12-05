# HANDOFF — ICM 86 (#373) — Tempo de decisão e aviso em cima do duelo

Branch `icm-86-tempo-e-aviso-do-duelo`, base `main` em `3e8a304`.
Decisão 0015. Migração só aditiva (uma coluna em cada tabela de respostas).

## O que foi feito

- **Motivo do duelo (`shared/duel-order.js`):** `duelReason(state, a, b)`
  devolve `tiebreak` quando as respostas da pessoa põem cada carta acima da
  outra, `proof` quando só uma está acima por dedução, e vazio quando nada
  ordena a dupla. O estado de `duelOrder` passa a expor `reach`, o fecho das
  vitórias diretas. Só leitura: os duelos, a ordem e os pontos não mudam.
- **Pesquisa (`shared/photo-survey.js`):** `duelReasons(survey, rounds,
  shownIds)` dá um motivo por duelo do lote. `validateDuels` e
  `validateBracket` aceitam `duelMs` e devolvem o tempo conferido:
  arredondado, cortado em `DUEL_MS_MAX` (600000), um por duelo; lista
  ausente ou torta vira tempo vazio e a resposta vale.
- **Servidor:** coluna `duel_ms` nas duas tabelas de respostas (migração
  `2026-12-05-photo-survey-duel-time-v1`); `photoSurveyRespond` grava o
  tempo; o reenvio da mesma resposta não compara o tempo; o lote ainda não
  respondido leva `draw.reasons`. As duas rotas de resposta (pesquisa do
  site e pesquisa criada) repassam `duelMs`. O tempo não sai em nenhuma
  leitura.
- **Tela:** o relógio de cada duelo começa quando as duas fotos estão
  carregadas (se a pessoa decide antes disso, vale a espera desde que o
  duelo apareceu), corre só com a página visível, soma as voltas com
  "Voltar" e para na decisão. O tempo viaja com a resposta do lote. Com motivo, a linha
  de ajuda dá lugar a "Tira-teima · suas respostas se cruzaram" ou
  "Confirmando · só para ter certeza", na mesma altura.
- **Aplicativo de antes:** sem `duelMs`, a resposta é aceita com tempo
  vazio; `reasons` a mais é ignorado. Com a API de antes, o app novo manda
  `duelMs` (o servidor antigo ignora o campo) e não mostra aviso.

## Quanto o aviso aparece

Simulação de apoio, fora do repositório (20 cartas, lotes de 8, 300
simulações): quem responde de forma coerente vê perto de 7 duelos com
"Confirmando" e nenhum "Tira-teima"; com toque errado em 5% dos duelos,
perto de 12 "Confirmando" e 2 "Tira-teima", e metade das pessoas vê ao menos
um "Tira-teima".

## Escolhas novas do agente

1. O tempo é só guardado: não muda nada na pesquisa e não aparece em tela
   nem em leitura pública (decisão 0015, item 3).
2. Como se mede: começa com as duas fotos carregadas; página em segundo
   plano não conta; "Voltar" soma; corte de 10 minutos no servidor.
3. Tempo torto não recusa a resposta: fica vazio.
4. O duelo demorado não volta para a pessoa por enquanto (item 4).
5. Os textos do aviso e o lugar dele, no lugar da linha de ajuda (item 6).
6. O aviso só aparece no duelo especial; o duelo comum fica como estava.
7. `reasons` vai só no lote por responder; o lote já respondido volta sem
   ele.
8. O tempo também é guardado nas pesquisas criadas (mesma rota de resposta
   da parte social).
9. Com o superlike armado, a dica do superlike ocupa a linha; o aviso volta
   quando desarma.
10. O tempo fica guardado no aparelho junto das escolhas do lote, também
    quando a página sai da frente ou recarrega: o relógio retoma de onde
    estava. Lote começado no app de antes vai sem tempo, em vez de tempo
    inventado.
11. O aviso entra na descrição do título do duelo, para o leitor de tela
    ouvir "Tira-teima" ou "Confirmando" a cada dupla.

## Revisão independente

Um agente só de leitura revisou o diff e tentou quebrar a mudança com
roteiros próprios. Nenhum defeito grave: para 600 pessoas simuladas
(coerentes, com ruído, ao acaso, pulando 1 em cada 5), os duelos sorteados,
os pontos e o progresso saem iguais aos da `main`; nenhuma leitura nem
resposta da API devolve o tempo; a migração é só aditiva e roda duas vezes
sem erro; tempo torto (texto, lista aninhada, infinito, tamanho errado)
nunca recusa a resposta.

- **Corrigido:** o tempo do duelo que estava na tela se perdia ao
  recarregar a página (um duelo olhado por 2,5 s saía com 36 ms). Agora o
  tempo é salvo quando a página sai da frente, no `pagehide` e a cada
  redesenho do duelo.
- **Corrigido:** `duelReason` respondia `proof` para uma dupla que a pessoa
  já tinha enfrentado. Não acontecia na prática (toda dupla sorteada é nova),
  mas agora dupla com registro direto fica sem motivo, com teste.
- **Corrigido:** o leitor de tela não ouvia o aviso; ele entrou na descrição
  do título.
- **Corrigido:** "Pular" antes de as fotos carregarem gravava 0 ms, igual a
  "não medido". Agora conta a espera desde que o duelo apareceu.
- **Corrigido nos testes:** três conferências que não tinham como falhar;
  entrou a conferência de que o reenvio leva o mesmo tempo.
- **Ficou como está:** o motivo é calculado antes do lote; uma resposta
  dentro do lote pode tornar dedutível um duelo seguinte do mesmo lote, que
  segue sem aviso. A revisão não rodou o E2E em Chromium (quem construiu
  rodou) nem `test:abuse` e `test:resilience`, que ficam para o CI.

## Não conferido

- Nenhum voto em produção; o botão real do Google não foi usado.
- Celular de verdade.
- A migração só rodou em banco descartável.
- O corpo de `respondCreatedSurvey` no app não tem teste de unidade (o lado
  do servidor tem, e o smoke social confere o tempo gravado).
- Os roteiros `photo-survey.mjs`, `site-shell.mjs` e `social.mjs` não
  mudaram: exercitam o app novo contra uma API simulada sem `reasons`.
- Leitor de tela de verdade e descarte de aba pelo navegador: a página em
  segundo plano é simulada no E2E.

## Ordem de publicação

API antes do app. Com a API nova e o app de antes, nada muda para a pessoa.
Com o app novo, entram o tempo e o aviso.

## Depende do Stefan

- Testar no celular: responder uma pesquisa em duelo e ver se o aviso
  aparece e se ajuda.
- Rever as escolhas 1 a 10 acima, em especial os textos do aviso.
- O aceite do cadastro não cita tempo de decisão (decisão 0015, riscos); a
  revisão do aceite entra no estágio dos dados.

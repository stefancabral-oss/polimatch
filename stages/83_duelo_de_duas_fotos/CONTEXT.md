# ICM 83 — Duelo de duas fotos — #367

Base: `main` em `24b2c88`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0007, 0009, 0010, 0011 e 0012
(`docs/decisions/0012-duelo-de-duas-fotos.md`) e o HANDOFF do estágio 82.

## Objetivo

Pedido do Stefan de 04/12/2026, depois de um teste com uma pessoa de fora:
mostrar só duas fotos por vez, com botões embaixo para pular, dar superlike e
voltar à anterior, e deixar a pessoa trocar de pesquisa.

## Escopo

- `shared/photo-survey.js`: todas as pesquisas com `groupSize` 2; sorteio,
  validação e pontos do duelo (`validateDuels`, `drawDuelRound`,
  `SUPER_LIKE_BONUS`); as rodadas de antes seguem lidas no formato delas.
- `shared/social.js`: a pesquisa criada também em duplas.
- Back: migração de acréscimo `2026-12-04-photo-survey-duels-v1`
  (`super_ids`); a resposta aceita `superIds` e `""` no duelo pulado, nas
  pesquisas do site e nas criadas.
- App: tela do duelo (duas fotos, Voltar, Pular, Superlike, Trocar), folha de
  trocar de pesquisa, lotes sem tela entre eles, resultado com superlikes,
  votação misturada desligada por padrão, "Como funciona".
- E2E: `photo-duel.mjs` (novo, no CI) e `social.mjs` no duelo;
  `photo-survey.mjs` e `site-shell.mjs` seguem provando a tela de quatro
  cartas com cópias das pesquisas no formato de antes.

## Fora de escopo

- Apagar ou converter respostas já gravadas.
- Tirar do aplicativo a tela de quatro cartas.
- Limite de superlikes, pesquisa criada na folha de trocar, gesto de arrastar.

## Regras

1. Migração só de acréscimo; nada destrutivo no banco.
2. O servidor confere cada escolha e cada superlike contra o sorteio dele.
3. Tudo cabe em 360×640 e 320×568; visual mínimo; sem verde com dourado.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- `site-shell.mjs`, `photo-survey.mjs`, `photo-duel.mjs`, `social.mjs` e
  `client-error-report.mjs` em Chromium e WebKit.
- Os smokes do `back-shared.yml` em banco descartável, na ordem do workflow.

## Gate humano

Autorização permanente do Stefan de 03/12/2026: CI verde, mescla e publica,
sem perguntar. Publicar a API antes do app: o app novo manda `superIds` e
espera sorteios em duplas.

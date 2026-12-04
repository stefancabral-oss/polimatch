# ICM 85 — Duelo esperto: menos duelos, a mesma ordem inteira — #371

Base: `main` em `6664ccd`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0007, 0009 (item 10), 0012 e
0014 (`docs/decisions/0014-duelo-esperto.md`) e o HANDOFF do estágio 84.

## Objetivo

Pedido do Stefan de 04/12/2026, depois do teste de uma pesquisa criada com 20
fotos: a pesquisa não pode ficar maçante, e a ordem inteira, da primeira à
última carta, tem de continuar. Dois problemas: duelos demais (190 duplas com
20 cartas) e a tela não dizer quanto falta.

## Escopo

- `shared/duel-order.js` (novo): a ordem deduzida das respostas, os próximos
  duelos, a prova e a estimativa de quantos faltam. Funções puras.
- `shared/photo-survey.js`: `duelState`, `drawDuels`, `surveyFinished`,
  `surveyProgress` (com `answeredDuels` e `remainingDuels`), pontos pela
  ordem deduzida, `sumRankings`. `shared/social.js`: insights como soma dos
  resultados de cada pessoa.
- `back/src/photo-survey-store.js`: a rodada seguinte de uma pesquisa em
  duelo sai de `drawDuels`; "terminou para a pessoa" sai de `surveyFinished`.
- App: linha de andamento no topo do duelo (`photo-survey-page.js`,
  `photo-survey-flow.js`, `photo-duel.css`) e os textos de quanto falta.
- Testes: unidade em `shared/`, `app/` e `back/`; smokes
  `photo-survey-smoke.mjs`, `profile-smoke.mjs` e `social-smoke.mjs`; E2E
  `photo-duel.mjs`, `social.mjs` e `site-shell.mjs`.
- Registro: decisão 0014, política de voto versão 12, `AGENTS.md`.

## Fora de escopo

- Tirar carta da pesquisa (mata-mata com eliminação).
- Opções novas na criação (integral ou ágil, 2 ou 4 cartas, superlike ligado
  ou não, tempo de pesquisa aberta).
- Voltar às telas de 4 cartas.
- Qualquer mudança no banco.

## Regras

1. Nenhuma carta sai; o resultado da pessoa segue da primeira à última.
2. Sem migração; nada destrutivo no banco. As respostas gravadas valem como
   estão.
3. Nenhum duelo se repete; a resposta direta vale mais que a dedução.
4. O aplicativo em cache, de antes desta etapa, tem de continuar pedindo o
   lote seguinte até a pesquisa terminar.
5. A linha de andamento não mostra número, anda em todo duelo, não volta de
   um lote para o outro e não enche antes do fim.
6. Tudo cabe em 360×640; visual mínimo; sem verde com dourado.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- `photo-duel.mjs`, `social.mjs`, `photo-survey.mjs`, `site-shell.mjs` e
  `client-error-report.mjs` em Chromium e WebKit.
- `test:integration`, `test:photo-survey`, `test:registration`,
  `test:profile` e `test:social` em banco descartável.
- `node stages/85_duelo_esperto/references/simulacao.mjs`: pessoa coerente
  com 20 cartas termina em menos de 80 duelos.

## Gate humano

Autorização permanente do Stefan de 03/12/2026: CI verde, mescla e publica,
sem perguntar. Publicar a API antes do app: o app novo desenha a linha com os
números que só a API nova manda (sem eles, a linha não aparece).

# ICM 84 — Quem criou responde a própria pesquisa — #369

Base: `main` em `479d491`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0010, 0012 e 0013
(`docs/decisions/0013-quem-criou-responde-a-propria-pesquisa.md`) e o HANDOFF
do estágio 83.

## Objetivo

Pedido do Stefan de 04/12/2026: quem criou a pesquisa tem de conseguir
responder a própria pesquisa.

## Escopo

- `back/src/social-store.js`: sai a recusa `SOCIAL_ANSWER_OWN`; os insights e
  as respostas das últimas 24 h do feed deixam de fora quem criou.
- `back/src/photo-survey-store.js`: `surveyPeople` aceita deixar uma pessoa de
  fora.
- App: rota `?c=<id>&ver=responder`; botão "Responder" na tela da própria
  pesquisa; no duelo e no resultado dela, "Ver insights" no lugar de
  "Denunciar" e de "Próxima pesquisa".
- Testes: `back/scripts/social-smoke.mjs`, `app/src/social.test.js` e
  `app/e2e/social.mjs` (cenário novo).

## Fora de escopo

- Mudar o bloco de 5, o feed de quem criou ou a folha "Trocar".
- Qualquer mudança no banco.

## Regras

1. Sem migração; nada destrutivo no banco.
2. As respostas de quem criou seguem as mesmas regras de sorteio e recibo.
3. Tudo cabe em 360×640; visual mínimo; sem verde com dourado.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- `social.mjs` em Chromium e WebKit; os demais E2E seguem passando.
- `test:social` em banco descartável.

## Gate humano

Autorização permanente do Stefan de 03/12/2026: CI verde, mescla e publica,
sem perguntar. Publicar a API antes do app: o app novo mostra "Responder", e
a API de antes recusaria o sorteio.

# ICM 82 — Resultado final: o geral e o da pessoa — #362

Base: `main` em `9a37672`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0008, 0010 e 0011
(`docs/decisions/0011-resultado-final-geral-e-da-pessoa.md`) e o HANDOFF do
estágio 81.

## Objetivo

Pedido do Stefan de 02/12/2026: com a pesquisa encerrada, mostrar o
resultado geral (todas as pessoas somadas, com votos e pontos) ao lado do
resultado da própria pessoa. O geral só aparece com a pesquisa encerrada e
nunca mostra a escolha de uma pessoa a outra.

## Escopo

- `shared/photo-survey.js`: `overallResult` (uma pessoa um peso, blocos de 5).
- Back: a rota de resultado (`GET /api/photo-surveys/:id/result`) ganha
  `status` e, encerrada, `overall`. Só leitura, sem tabela nova.
  `surveyPeople` passa a ser a leitura comum do geral e dos insights da ICM 80.
  O perfil (`profileView`) leva o status de cada pesquisa respondida.
- App: tela de resultado final com abas "Geral" e "Você" para as pesquisas
  do site; feed e perfil com "Encerrada" e o caminho ao resultado final.
- E2E: `photo-survey.mjs` e `site-shell.mjs` com cenários novos.

## Fora de escopo

- Encerrar pesquisa criada (não existe; ela só tem "Você").
- Pôr `closesAt` numa pesquisa do site em produção.
- Mudar regras de voto, cadastro ou insights.

## Regras

1. Nada do geral sai do servidor com a pesquisa aberta ou agendada.
2. Só pessoas em blocos completos de 5; foto do fechamento (`closesAt`).
3. Tudo cabe em 360×640; sem verde com dourado; visual mínimo.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- `site-shell.mjs`, `photo-survey.mjs`, `social.mjs` e
  `client-error-report.mjs` em Chromium e WebKit.
- `test:photo-survey`, `test:social` e `test:profile` em banco descartável.

## Gate humano

Merge e publicação pedem o sim do Stefan. Publicar a API antes do app: o app
lê `status` e `overall` da rota de resultado.

## Depois da publicação

Em 07/12/2026, o Stefan pediu para pôr data de fim numa pesquisa do site, para
ver o resultado geral no ar, e escolheu `politica-2026-02` ("Em quem você
confia mais?"). Ela fecha em 08/12/2026 à 0h de Brasília
(`2026-12-08T03:00:00.000Z`). O item "Pôr `closesAt` numa pesquisa do site em
produção" deixa de estar fora de escopo, por pedido dele. A issue #362 fica
aberta até ele ver o resultado geral no celular.

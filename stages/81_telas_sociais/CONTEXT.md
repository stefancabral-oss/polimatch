# ICM 81 — Telas sociais (com a ICM 79, perfil igual ao Instagram) — #360 e #359

Base: `main` em `1c9ba86` (servidor social da ICM 80 mesclado no PR #363).
Ler o contexto raiz, o `AGENTS.md`, a decisão 0010
(`docs/decisions/0010-prototipo-social-como-instagram.md`) e o HANDOFF do
estágio 80.

As issues #360 (ICM 81, telas sociais) e #359 (ICM 79, perfil igual ao
Instagram) são feitas juntas neste estágio: o perfil, o rodapé e as telas
sociais dividem o mesmo roteamento, a mesma grade e o mesmo rodapé, e separar
daria duas telas de perfil por um tempo. Não há pasta `stages/79_*`.

## Objetivo

Decisão 0010, desenhos 8 a 10, sobre as rotas da ICM 80: perfil como o do
Instagram, seguir, rodapé de 5 botões, feed com as pesquisas de quem a pessoa
segue, Buscar, Criar, a pesquisa criada jogada pelo mesmo voto, insights de
quem criou, Atividade, denunciar e apagar.

## Escopo

- `app/src/social-routes.js`, `social-api.js`, `social-photo.js`,
  `social-photo-cache.js`, `social-view.js`, `social-page.js`, `social.css`.
- `app/src/photo-survey-page.js`: as telas sociais e a pesquisa criada na
  mesma página da capa, sem recarregar (`?v=`, `?u=`, `?c=`).
- `app/src/site-menu.js`: rodapé Início, Buscar, Criar, Atividade e Perfil;
  menu com "Meu perfil" e "Editar perfil".
- `app/src/my-profile-page.js` vira "Editar perfil", com conta privada.
- `app/src/public-profile-page.js`: com conta, vai para o perfil social.
- Back: só `GET /api/social/surveys/:id/result` (o resultado da própria
  pessoa na pesquisa criada, só leitura).
- `app/e2e/social.mjs` no CI (Chromium e WebKit).

## Fora de escopo

- Mudar regras do servidor social (são as da ICM 80).
- Anunciante de verdade, notificação fora do site, comentário, curtida.

## Regras

1. Fotos das rotas sociais: `fetch` com a sessão e `URL.createObjectURL`;
   os endereços são revogados ao sair da tela e ao trocar de conta.
2. A foto é reduzida no aparelho para no máximo 2 MB antes de subir.
3. Tudo cabe em 360×640 e respeita a área segura; sem verde com dourado.
4. A pesquisa criada usa o mesmo fluxo de voto das pesquisas do site.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- `site-shell.mjs`, `photo-survey.mjs`, `client-error-report.mjs` e
  `social.mjs` em Chromium e WebKit.
- `test:social` em banco descartável.

## Gate humano

Merge e publicação pedem o sim do Stefan. Publicar a API antes do app: o app
chama a rota nova de resultado da pesquisa criada.

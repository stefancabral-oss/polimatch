# ICM 80 — Servidor da parte social — #358

Base: `main` em `40380e3`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0004, 0007, 0008 e 0010, a
política `docs/security/VOTE_ABUSE_POLICY.md` (versão 8) e o contexto do
estágio 76.

## Objetivo

Decisão 0010: o servidor do protótipo social como o Instagram. Escolhas de
regra 1 a 7 e o que o servidor precisa para as de desenho 8 a 10. As telas são
os estágios 79 e 81; este estágio não muda `app/`.

## Escopo

- `back/src/social-store.js`: seguir (com pedido para perfil privado),
  privacidade, pesquisas criadas com fotos em `bytea`, denúncia, eventos de
  atividade, fixar (`pinned` em `profile_surveys`), feed, insights, busca e
  sugestões. Migração aditiva `2026-12-02-social-v1`.
- `shared/social.js`: regras puras (tipo da foto pelos bytes, validação da
  criada, definição de pesquisa a partir dela, ordem do feed, insights).
- Rotas novas em `back/src/http-app.js`.
- `back/scripts/social-smoke.mjs` no CI e `back/scripts/social-takedown.mjs`
  para a equipe.

## Fora de escopo

- Telas (ICM 79 e 81).
- Mudar as pesquisas do site e as rotas existentes. Duas mudanças pequenas
  nas rotas do perfil, ambas por causa das colunas novas: perfil privado
  responde 404 em `GET /api/profiles/:handle`, e trocar marcações não apaga
  alfinete nem as linhas das criadas fixadas.
- Anunciante de verdade (escolha 6: patrocinado é pesquisa do PoliMatch).

## Regras

1. Tudo pertence à conta (provider + subject).
2. Seguir e ser seguido exige perfil ligado; seguir exige cadastro com CPF.
   Público: seguidor na hora. Privado: pedido, aceito ou recusado. Voltar a
   público aceita os pedidos que esperavam.
3. Criar: cadastro com CPF; título de 1 a 80 caracteres; 4 a 20 fotos já
   enviadas pela própria conta e ainda sem pesquisa; até 2 MB cada; JPEG, PNG
   ou WebP com o tipo conferido nos bytes. Estados: `active`, `deleted`
   (quem criou apaga, as fotos saem do banco), `removed` (a equipe tira do ar).
4. Responder: cadastro com CPF e ver a pesquisa (ativa, perfil de quem criou
   ligado e, se privado, seguido). Quem criou não responde a própria. A
   definição sai de `createdPhotoSurvey`: cartas = ids das fotos, pergunta =
   título, `drawSize` = total de fotos arredondado para baixo a múltiplo de 4,
   4 por tela. Sorteio, rodadas e validação pelo `photoSurveyStore`.
5. Insights só para quem criou: `people`, `rounds`, `rankedPeople` e
   `ranking` somado em blocos congelados de 5 pessoas.
6. Feed (escolha 7): seguidas não respondidas, pela nota
   `idade em horas − 6 × log2(1 + respostas em 24 h)`; uma indicação a cada 4
   cartões, um patrocinado a cada 8; `caughtUp`; indicações que sobraram, com
   patrocinado a cada 8; se nenhum patrocinado coube, um no fim.
7. Fixar: até 3, pesquisa do site marcada no perfil ou criada ativa própria.

## Contrato da API

Todas com `Authorization: Bearer <sessão>`, sem cache, sob
`PHOTO_SURVEYS_ENABLED`. Ver `output/HANDOFF.md` para o formato de cada
resposta.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix back`, `npm test --prefix app`.
- `back/scripts/social-smoke.mjs` e os smokes de banco existentes passam.
- CI verde no PR.

## Gate humano

Merge e publicação pedem o sim do Stefan.

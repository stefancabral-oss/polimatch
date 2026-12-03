# HANDOFF — ICM 80 — Servidor da parte social — #358

Estado em 02/12/2026: PR aberto, sem merge e sem publicação. O merge e a
publicação pedem o sim do Stefan.

## O que foi feito

- `back/src/social-store.js` (novo), `shared/social.js` (novo), rotas em
  `back/src/http-app.js`, ligação em `back/src/topic-store.js`.
- Migração aditiva `2026-12-02-social-v1`: colunas `profile_settings.private`
  e `profile_surveys.pinned`/`pinned_at` (padrão que mantém o comportamento de
  antes) e as tabelas `social_follows`, `created_surveys`, `social_photos`,
  `social_reports` e `social_events`. Gatilho no banco para o limite de 3
  fixadas.
- `back/src/profile-store.js`: trocar marcações só mexe nas pesquisas do site
  (guarda o alfinete das que continuam e as linhas das criadas fixadas);
  perfil privado responde 404 no perfil público da ICM 76.
- Testes: `shared/social.test.js`, `back/src/social-http.test.js`,
  `back/scripts/social-smoke.mjs` (no CI, depois do smoke do perfil).
- `back/scripts/social-takedown.mjs`: a equipe lista as denunciadas e tira uma
  do ar.
- Política de voto, versão 8.
- Revisão independente de um subagente só de leitura; os achados e o que foi
  corrigido estão abaixo.

## Rotas e respostas

Todas pedem sessão, respondem sem cache e seguem `PHOTO_SURVEYS_ENABLED`.

| Rota | Resposta |
|---|---|
| `POST /api/social/follows/:handle` | `{ handle, status: "following" \| "requested" }` |
| `DELETE /api/social/follows/:handle` | `{ handle, status: "none" }` |
| `GET /api/social/requests` | `{ requests: [{ handle, avatarUrl, requestedAt }] }` |
| `POST /api/social/requests/:handle/accept` | `{ handle, status: "accepted" }` |
| `POST /api/social/requests/:handle/decline` | `{ handle, status: "declined" }` |
| `PUT /api/social/privacy` `{ private }` | `{ private, accepted }` |
| `GET /api/social/me`, `GET /api/social/profiles/:handle` | `{ handle, avatarUrl, enabled, private, relation: "self"\|"following"\|"requested"\|"none", followsYou, counts: { surveys \| null, followers, following }, visible, pinned: [id], answered: [{ surveyId, subject, question, cardId, pinned }], created: [{ id, title, owner, photoCount, coverPhotoId, createdAt, status, pinned }] }` |
| `GET /api/social/search?q=` | `{ profiles: [{ handle, avatarUrl, private }] }` |
| `GET /api/social/suggestions` | `{ profiles: [{ handle, avatarUrl, mutual, followers, surveys }] }` |
| `PUT` / `DELETE /api/social/pins/:surveyId` | `{ pinned: [id] }` |
| `POST /api/social/photos` (corpo cru, `Content-Type: image/jpeg\|png\|webp`) | 201 `{ photoId, type, bytes }` |
| `GET /api/social/photos/:photoId` | os bytes, com o tipo gravado |
| `POST /api/social/surveys` `{ title, photoIds }` | 201 `{ id, title, owner: { handle, avatarUrl }, photoCount, coverPhotoId, createdAt, photoIds, drawSize, groupSize, status, mine }` |
| `GET /api/social/surveys/:id` | o mesmo formato |
| `DELETE /api/social/surveys/:id` | `{ id, status: "deleted" }` |
| `POST /api/social/surveys/:id/report` `{ reason? }` | `{ id, reported: true }` |
| `GET /api/social/surveys/:id/insights` | `{ surveyId, status, people, rounds, rankedPeople, ranking: [{ cardId, points, finalWins, screenWins }] }` |
| `POST /api/social/surveys/:id/draw` `{ next? }` | o formato do sorteio das pesquisas do site |
| `POST /api/social/surveys/:id/response` `{ answerId, pickIds, championId, round? }` | o formato da resposta das pesquisas do site |
| `GET /api/feed?cursor=&limit=` | `{ items: [{ kind: "following"\|"suggested", survey: { id, title, owner, photoCount, coverPhotoId, createdAt } } \| { kind: "sponsored", survey: { surveyId, subject, question, note } } \| { kind: "caughtUp" }], nextCursor }` |
| `GET /api/social/activity?before=` | `{ items: [{ kind: "follow"\|"follow_request"\|"follow_accepted"\|"answer"\|"new_survey", actor: { handle, avatarUrl } \| null, survey: { id, title } \| null, at }], nextBefore }` |

A foto exige o cabeçalho de sessão: a tela precisa buscá-la com `fetch` e
mostrar por `URL.createObjectURL`, não por `<img src>` direto.

## Escolhas novas do agente, além das 7 da decisão

1. Seguir exige perfil ligado e cadastro com CPF; ser seguido exige perfil
   ligado. Deixar de seguir e recusar exigem só a conta.
2. Voltar o perfil a público aceita os pedidos que esperavam.
3. Insights: ranking em blocos congelados de 5 pessoas (vazio com menos de
   5), para que nenhum ranking mostre a escolha de uma pessoa, nem por
   diferença entre duas leituras.
4. Quem criou não responde a própria pesquisa.
5. Perfil privado fechado: o número de pesquisas não aparece (`null`).
6. Perfil privado também some do perfil público da ICM 76.
7. A atividade mostra quem respondeu só pelo nome de perfil, e sem nome
   quando o perfil da pessoa está desligado.
8. Feed curto: se nenhum patrocinado coube na regra, um vai no fim.
9. A nota do feed: cada vez que as respostas de 24 h dobram, a pesquisa sobe
   como se fosse 6 horas mais nova.
10. Pesquisa da equipe tirada do ar: quem criou ainda vê, com `status:
    "removed"`, e os insights; ninguém mais vê.
11. Limites: 40 fotos esperando, 120 fotos e 20 pesquisas por conta em 24 h;
    foto sem pesquisa sai depois de 24 h.
12. Denúncia com motivo opcional (`spam`, `ofensiva`, `nudez`, `falsa`,
    `outro`), uma por conta e pesquisa, sem tirar do ar automaticamente.
13. O título vira a pergunta; o assunto da pesquisa criada é "Criada".
14. As rotas sociais seguem `PHOTO_SURVEYS_ENABLED`, como as do perfil.

## Revisão independente

Corrigido: o ranking dos insights mudava com uma rodada nova de quem já
estava nele (agora congela por bloco; quem criou não responde); perfil
privado aparecia no perfil público da ICM 76; sessão conferida antes de ler
a foto; limite diário de fotos e limpeza das esperando de todas as contas;
alfinetes que não valem mais não ocupam vaga; o feed filtra as respondidas
antes do limite; seguir de novo não repete o aviso; pedidos e números só de
perfis ligados; número de pesquisas fora do perfil fechado; foto sem cache;
tirar do ar numa transação.

Ficou para depois: limite por rede no envio de foto; cursor por
`(created_at, id)` no feed e na atividade (hoje o feed pagina por posição e
pode repetir ou pular item se algo mudar entre páginas).

## Riscos

- Fotos no banco crescem o backup; com 120 fotos de até 2 MB por conta por
  dia, o volume depende do uso.
- Junção de históricos no login Google pode mudar a ordem das pessoas nos
  insights em casos raros.

## Próximo passo

Gate do Stefan para o merge. Depois, as telas (ICM 79 e 81).

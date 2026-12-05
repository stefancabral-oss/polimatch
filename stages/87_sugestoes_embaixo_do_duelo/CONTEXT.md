# ICM 87 — Sugestões de próxima pesquisa embaixo do duelo — #375

Base: `main` em `d4b054b`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0010, 0012, 0015 e 0016
(`docs/decisions/0016-sugestoes-embaixo-do-duelo.md`), o levantamento das
cinco frentes em `stages/86_tempo_e_aviso_do_duelo/CONTEXT.md` e o HANDOFF do
estágio 86.

## Objetivo

Pedido do Stefan de 04/12/2026, à noite (frente 1 das cinco):

> "Embaixo, sabe onde a gente faz ali a votação? Embaixo poderiam aparecer
> como se fosse do YouTube, assim, sugestões de próxima votação que a pessoa
> queira fazer, mas pequenininho assim mesmo, as pessoas poderem enxergar e
> ver qual que seria o principal interesse daquela pessoa."

Duas coisas: uma faixa pequena de próximas pesquisas embaixo do duelo, e o
toque em cada sugestão guardado no servidor, para a leitura de interesse do
estágio dos dados (88).

## Escopo

- App (`photo-survey-page.js`, `photo-survey-flow.js`, `photo-duel.css`,
  `social-page.js`, `social-api.js`): a faixa "A seguir" no duelo, a lista do
  que sugerir e o envio do toque.
- `shared/social.js`: a conferência do corpo do toque.
- `back/src/social-store.js` e `back/src/http-app.js`: a tabela nova e a rota
  que grava o toque.
- Testes: unidade em `shared/`, `app/` e `back/`; smoke `social-smoke.mjs`;
  E2E `photo-duel.mjs`.
- Registro: decisão 0016, política de voto versão 14, `AGENTS.md`.

## Fora de escopo

- Ler o interesse: nem tela, nem resposta da API. O toque só é guardado; a
  leitura é do estágio dos dados (88).
- Sugestões na tela de resultado, na capa ou em tela que não seja o duelo.
- Mudar a folha "Trocar", os quatro botões do duelo, a ordem dos duelos, o
  feed do servidor ou a linha de andamento.
- Guardar o que foi mostrado quando não houve toque.
- Pesquisa que não é de duelo (a grade de quatro cartas não ganha a faixa).

## Contratos

1. **Lista.** `duelSuggestions({ feedItems, currentId, siteSurveys, family,
   limit })` em `app/src/photo-survey-flow.js`, função pura, devolve a lista
   da faixa, cada item `{ kind, id, title }` com `kind` `"created"` ou
   `"site"` (e `coverPhotoId` nas criadas):
   - primeiro os itens do feed da pessoa, na ordem em que o servidor os
     mandou (`following`, `suggested` e `sponsored`; `caughtUp` sai);
   - depois as pesquisas abertas do site que ainda não entraram, as do mesmo
     assunto (`family`) primeiro, na ordem da folha "Trocar";
   - sem a pesquisa da tela (`currentId`), sem repetir pesquisa;
   - corta em `limit`, que por padrão é `DUEL_SUGGESTIONS_MAX` (6).
   Entrada que não é lista, item sem id ou sem título: ignorado, sem erro.
2. **Faixa.** Na tela do duelo, embaixo da barra de botões:
   `<nav class="ps-next" aria-label="Próximas pesquisas">` com o rótulo
   "A seguir" e uma fila que desliza para o lado. Cada item é um link de
   sempre (`./?p=<id>` na pesquisa do site; o endereço da pesquisa criada),
   com `data-next="<id>"`, uma miniatura (uma carta da pesquisa do site, a
   foto de capa da criada) e o título em até duas linhas. O nome acessível
   do link é o título inteiro.
3. **Quando aparece.** Só no duelo, com a pessoa conectada. Lista vazia:
   nenhuma faixa, nenhum espaço reservado. Enquanto o lote está sendo
   registrado ("Registrando…") ou travado depois de uma falha de envio, a
   faixa não aceita toque. Em tela com menos de 600 px de altura a faixa não
   aparece. Acima disso, ela só aparece quando cabe no espaço que sobra: a
   faixa nunca encolhe as fotos e nunca faz a tela rolar; onde não cabe (tela
   baixa para a largura que tem, como 414×601), não aparece. O lugar que ela ocupa só muda quando
   um duelo é desenhado ou quando a própria tela muda de altura: a lista que
   chega no meio de um duelo não desloca os botões.
4. **De onde vem a lista.** Do feed que a página já guarda
   (`social`). Se o feed desta conta ainda não foi lido nesta visita, a
   página o lê uma vez, sem travar o duelo; se a leitura falha, a faixa usa
   só as pesquisas do site. Uma abertura que acontece enquanto essa leitura
   ainda corre espera por ela, em vez de ficar só com as pesquisas do site.
   A lista é calculada uma vez por abertura da
   pesquisa e fica a mesma de um duelo ao outro. Quando a lista chega depois
   do duelo, a faixa entra sem redesenhar o duelo: as fotos não piscam, o
   foco não muda e o relógio do duelo (ICM 86) não é tocado.
5. **Toque.** O link leva à pesquisa tocada pelo caminho de sempre (o que a
   pessoa decidiu neste lote e o tempo dos duelos ficam guardados no
   aparelho, como na folha "Trocar"). Antes de sair, a página manda o toque
   ao servidor, sem esperar a resposta; falha ou demora nesse envio não
   atrasa nem impede a troca de pesquisa, e não mostra aviso. Só o toque
   comum manda o registro: o clique que abre a pesquisa em outra aba (com
   tecla ou com o botão do meio) segue o link e não grava nada.
6. **Rota.** `POST /api/social/suggestion-taps`, com a sessão de quem já se
   cadastrou (Google e CPF, como as rotas sociais de responder), corpo `{ fromSurveyId, toSurveyId, shownIds, position }`:
   de qual pesquisa a pessoa saiu, para qual foi, os ids da faixa na ordem
   em que estavam e a posição tocada (a partir de 0). Resposta
   `{ ok: true }`.
7. **Conferência.** `validateSuggestionTap(body)` em `shared/social.js`:
   `fromSurveyId` e `toSurveyId` são ids de pesquisa (texto, no formato dos
   ids do site ou das criadas) e diferentes entre si; `shownIds` é uma lista
   de 1 a `SUGGESTION_SHOWN_MAX` (12) ids, sem repetição, que não contém
   `fromSurveyId`; `position` é inteiro e `shownIds[position]` é
   `toSurveyId`. Fora disso: 400, código `SOCIAL_SUGGESTION_INVALID`. No
   servidor, `fromSurveyId` e `toSurveyId` precisam existir (pesquisa do
   site ou pesquisa criada, em qualquer estado); se não, o mesmo 400.
8. **Banco.** Tabela nova `survey_suggestion_taps`: `id bigserial`,
   `player_id uuid NOT NULL`, `from_survey_id text NOT NULL`,
   `to_survey_id text NOT NULL`, `shown_ids text[] NOT NULL`,
   `position smallint NOT NULL`, `tapped_at timestamptz NOT NULL DEFAULT
   now()`; índice em `(player_id, tapped_at)`. Migração
   `2026-12-05-survey-suggestion-taps-v1`. Só aditiva. A chave para o
   jogador segue o que `photo_survey_responses` faz.
9. **Teto.** No máximo `SUGGESTION_TAPS_DAILY_MAX` (200) toques guardados
   por jogador a cada 24 horas. Acima disso a rota responde `{ ok: true }` e
   não grava.

## Regras

1. O toque é dado de interesse, não é voto: não muda ponto, ordem, prova,
   feed, insights nem nenhuma leitura pública.
2. Nada destrutivo no banco; nenhuma tabela existente muda.
3. O aplicativo em cache continua funcionando com o servidor novo, e o
   aplicativo novo com o servidor de antes (a rota que não existe é só um
   envio que falhou).
4. O duelo não perde lugar: em qualquer tela, com ou sem aviso, as duas
   fotos ficam do tamanho que teriam sem a faixa. Em 360×640 com a barra de
   abas, sem aviso na tela, a faixa aparece inteira, sem rolar. Em 390×844,
   o mesmo. A faixa nunca cobre os botões do duelo nem a barra de abas.
5. Os duelos sorteados, a ordem, os avisos e o tempo medido do ICM 86 não
   mudam.
6. Visual mínimo, letra pequena, sem verde com dourado; a faixa é discreta
   perto das fotos.
7. Nenhum nome de pessoa real, CPF ou dado pessoal em teste, registro ou
   captura.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- `photo-duel.mjs`, `social.mjs`, `photo-survey.mjs`, `site-shell.mjs` e
  `client-error-report.mjs` em Chromium e WebKit.
- `test:integration`, `test:photo-survey`, `test:registration`,
  `test:profile` e `test:social` em banco descartável; o smoke social
  confere o toque gravado, o toque inválido e o teto.
- E2E do duelo cobre: a faixa com os itens na ordem; o tamanho das fotos
  igual com e sem a faixa em 360×640, 390×844, 360×601, 375×630 e em
  360×640 com aviso na tela; os botões no mesmo lugar antes e depois de a
  lista chegar; o toque que troca de pesquisa e manda
  o corpo certo; a troca que acontece com o envio falhando; lista vazia sem
  faixa; a faixa parada durante "Registrando…"; a volta à pesquisa com o
  lote e o tempo guardados; a faixa que chega depois do duelo sem mexer no
  foco.
- `node stages/85_duelo_esperto/references/simulacao.mjs` com os mesmos
  números do HANDOFF do estágio 85.
- Capturas da faixa em 360×640 e 390×844, numa pesquisa do site e numa
  criada.

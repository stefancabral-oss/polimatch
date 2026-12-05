# HANDOFF — ICM 87 (#375) — Sugestões de próxima pesquisa embaixo do duelo

Branch `icm-87-sugestoes-embaixo-do-duelo`, base `main` em `d4b054b`.
Decisão 0016. Migração só aditiva (uma tabela nova).

## O que foi feito

- **Lista (`app/src/photo-survey-flow.js`):** `duelSuggestions({ feedItems,
  currentId, siteSurveys, family, limit })`, função pura. Primeiro o feed da
  pessoa, na ordem do servidor (`following`, `suggested`, `sponsored`;
  `caughtUp` sai); depois as pesquisas abertas do site que ainda não
  entraram, as do mesmo assunto primeiro; nunca a pesquisa da tela, nenhuma
  repetida, no máximo `DUEL_SUGGESTIONS_MAX` (6). Entrada torta é ignorada.
- **Faixa (`app/src/photo-survey-page.js`, `app/src/photo-duel.css`):**
  `<nav class="ps-next" aria-label="Próximas pesquisas">` embaixo da barra
  de botões do duelo, com o rótulo "A seguir" e uma fila que desliza para o
  lado. Cada item é um link de sempre, com `data-next`, miniatura e título
  em até duas linhas. Só no duelo, com a pessoa conectada.
- **Onde a faixa aparece:** ela só usa o espaço que sobra. A conta do
  tamanho das fotos é a da `main`, sem nenhum termo da faixa; a página
  (`fitNextStrip`) tira a faixa onde a tela do duelo com ela passaria da
  altura da janela. Abaixo de 600 px de altura ela não aparece. Lista vazia
  na hora em que o duelo é desenhado: sem faixa e sem espaço reservado.
- **De onde vem a lista:** do feed que a página já guarda
  (`social.homeFeed`, em `app/src/social-page.js`). Se o feed desta conta
  ainda não foi lido na visita, a página pede uma vez, sem travar o duelo;
  se a leitura falha, entram só as pesquisas do site. Uma abertura que
  acontece com a leitura ainda a caminho espera por ela
  (`social.homeFeedPending`). A lista é calculada uma vez por abertura da
  pesquisa. Enquanto a leitura corre, um lugar invisível fica guardado;
  quando a lista chega, entra nesse lugar sem redesenhar o duelo: as fotos,
  o foco, a barra de botões e o relógio do ICM 86 ficam como estavam.
- **Toque:** o link troca de pesquisa pelo caminho de sempre (o lote e o
  tempo dos duelos ficam no aparelho, como na folha "Trocar"). Antes de
  sair, a página manda o toque (`sendSuggestionTap`, em
  `app/src/social-api.js`) sem esperar; falha ou demora não atrasa a troca
  e não mostra aviso. Só o toque comum manda o registro: com tecla de abrir
  em outra aba, ou com o botão do meio, o link segue sozinho e nada é
  mandado. Durante "Registrando…" e com o lote travado depois de uma falha
  de envio, a faixa não aceita toque.
- **Conferência (`shared/social.js`):** `validateSuggestionTap(body)` e
  `SUGGESTION_SHOWN_MAX` (12), como no contrato 7.
- **Servidor:** `POST /api/social/suggestion-taps` (`back/src/http-app.js`)
  e `suggestionTap` (`back/src/social-store.js`), com a sessão de quem
  entrou com Google e fez o cadastro com CPF; visitante ou conta sem
  cadastro: 403 `CPF_REGISTRATION_REQUIRED`, e nada é gravado. Tabela nova
  `survey_suggestion_taps`, índice em `(player_id, tapped_at)`, migração
  `2026-12-05-survey-suggestion-taps-v1`. As duas pesquisas precisam
  existir, do site ou criadas, em qualquer estado; fora do contrato, 400
  `SOCIAL_SUGGESTION_INVALID`. Teto de `SUGGESTION_TAPS_DAILY_MAX` (200) por
  jogador a cada 24 h: acima dele responde `{ ok: true }` e não grava.
  Nenhuma rota lê a tabela.
- **Aplicativo de antes e servidor de antes:** o aplicativo em cache não
  chama a rota nova e as rotas de antes não mudaram. O aplicativo novo com o
  servidor de antes recebe 404 no envio do toque, que ele não espera nem
  mostra.

## Medidas

Tamanho de cada foto do duelo, medido no E2E (`photo-duel.mjs`) em Chromium,
com a barra de abas. O aviso é o de sem conexão. "Sobra" é a altura da
moldura menos a altura da tela do duelo sem a faixa; a faixa pede 64 px.

| Tela    | Aviso | Sobra     | Faixa | Com a lógica da faixa | Com o nó tirado  | Visita sem faixa |
| ------- | ----- | --------- | ----- | --------------------- | ---------------- | ---------------- |
| 360×640 | não   | 118,69 px | sim   | 158 × 221,19          | 158 × 221,19     | 158 × 221,19     |
| 360×640 | sim   | 70,69 px  | sim   | 138,56 × 193,98       | 138,56 × 193,98  | 138,56 × 193,98  |
| 360×601 | não   | 79,69 px  | sim   | 158 × 221,19          | 158 × 221,19     | 158 × 221,19     |
| 360×600 | não   | 130,75 px | sim   | 158 × 221,19          | 158 × 221,19     | 158 × 221,19     |
| 375×630 | não   | 98,19 px  | sim   | 165,5 × 231,69        | 165,5 × 231,69   | 165,5 × 231,69   |
| 390×844 | não   | 297,20 px | sim   | 173 × 242,19          | 173 × 242,19     | 173 × 242,19     |
| 390×844 | sim   | 222,02 px | sim   | 173 × 242,19          | 173 × 242,19     | 173 × 242,19     |
| 414×601 | não   | 45,38 px  | não   | 179,28 × 250,98       | 179,28 × 250,98  | 179,28 × 250,98  |
| 430×620 | não   | 45,39 px  | não   | 192,86 × 270          | 192,86 × 270     | 192,86 × 270     |

- "Com a lógica da faixa": a tela como a pessoa vê, com a faixa na tela ou
  tirada pela página. "Com o nó tirado": a mesma tela depois de o teste
  tirar o nó da faixa. "Visita sem faixa": outra visita, em que a faixa
  nunca existiu (as outras pesquisas encerradas e o feed vazio).
- Nas nove telas os três tamanhos são iguais e a página não rola. O WebKit
  passa pelas mesmas conferências.
- A "visita sem faixa" é a medida de sempre: contra a `main`, o
  `photo-duel.css` só ganhou as regras `.ps-next*` (114 linhas a mais,
  nenhuma a menos). Não houve medida contra um build da `main`.
- Em 360×599, 320×568 e 844×390 a faixa não aparece (regra dos 600 px).
- Fora do E2E, com um roteiro de medida que não ficou no repositório
  (Chromium / WebKit): em 430×640 sobram 65,20 / 65,81 px e a faixa aparece
  por pouco; em 480×640 sobram 58,20 / 58,81 e não aparece; em 360×600 com
  aviso sobram 60,77 / 63,02 e não aparece; em 414×601 e 430×620 com aviso
  sobram 66,2 / 68,0 e aparece. No WebKit as sobras das telas da tabela
  ficam de 0,6 a 2,3 px acima das do Chromium, com a mesma resposta em
  todas.

## Escolhas novas do agente

1. **Altura da faixa:** 64 px fixos (rótulo de 12, folga de 4, fila de 40 e
   8 embaixo). Ela não entra na conta do tamanho da foto: a variável
   `--ps-next-room` saiu.
2. **Letra e largura:** rótulo "A SEGUIR" em 11 px, maiúsculas, cinza;
   título em 11 px, até duas linhas; cada item com 148 px. Em 360 px cabem
   dois itens e a ponta do terceiro, que mostra que a fila desliza.
3. **Miniatura:** 29 × 40 px, a proporção da carta. Na pesquisa do site, uma
   carta do sorteio que a visita já usa na capa; na criada, a foto de capa,
   lida pelo mesmo cache de fotos da parte social. Criada sem capa: quadro
   cinza.
4. **Título do item:** a pergunta da pesquisa do site; o título da criada.
5. **A faixa é a mesma de um duelo ao outro:** a lista fica guardada por
   abertura da pesquisa, e o mesmo pedaço de tela é reencaixado depois de
   cada duelo. A rolagem para o lado e as miniaturas já carregadas ficam.
6. **O feed é pedido pela faixa uma vez por conta por visita.** Com uma
   leitura a caminho (da capa, ou de uma abertura anterior), a faixa espera
   por ela e não pede outra. Leitura que falhou não é repetida pela faixa; a
   capa repete quando a pessoa passa por ela.
7. **Lugar guardado enquanto o feed é lido:** sempre, tenha ou não pesquisa
   do site a sugerir, e só onde a faixa cabe. A lista que chega com itens
   entra nesse mesmo nó. A que chega vazia deixa o lugar invisível como
   está, e ele sai quando o duelo seguinte é desenhado. Assim a barra de
   botões não muda de altura no meio de um duelo.
8. **Envio do toque:** um `fetch` com `keepalive`, sem espera, sem nova
   tentativa e sem aviso. A promessa nunca falha.
9. **Faixa parada:** fica sem toque e mais apagada sempre que o lote está
   todo decidido: durante "Registrando…", depois da falha de envio, no lote
   completo reaberto e na pausa curta depois da última decisão. É mais do
   que o contrato 3 pede (ele cita os dois primeiros casos). Parada, ela
   fica no lugar: não sai nem entra por causa disso, e o toque com tecla
   também não leva a lugar nenhum.
10. **A faixa só fica se couber (`fitNextStrip`):** a página põe a faixa,
    mede a tela do duelo e, se ela passa da altura da moldura por mais de
    meio pixel, tira a faixa. A conta é refeita quando o duelo é desenhado,
    quando a linha de apoio ou um aviso muda, quando a conexão cai ou
    volta, quando a janela muda de tamanho e quando a lista chega. O lugar
    guardado segue a mesma regra.
11. **Menos de 600 px:** a regra é exata (`not all and (min-height:
    600px)`): em 599 a faixa não aparece. Em 600 a barra de botões já é a
    das telas baixas, sobra lugar e a faixa aparece.
12. **Quais pesquisas do site entram:** as abertas pelo relógio do aparelho,
    menos as que o servidor disse, nesta visita, que não estão abertas.
13. **Pesquisa do PoliMatch que o aplicativo não conhece** (id que não está
    no pacote) não entra na faixa.
14. **Só o toque comum manda o registro:** botão principal, sem Ctrl, Cmd,
    Shift ou Alt. O clique que abre a pesquisa em outra aba ou janela segue
    o link e não manda nada.
15. **Banco:** `player_id` aponta para `anonymous_players(id)`, sem `ON
    DELETE`, como `photo_survey_responses`. A hora gravada é a do servidor;
    campo a mais no corpo é ignorado. Os outros ids de `shownIds` só passam
    pela conferência de formato. A conta do teto usa a trava por jogador que
    a leitura da sessão já faz, sem trava nova.
16. **Sessão:** a rota pede o mesmo que as rotas sociais de responder,
    conta Google e cadastro com CPF (`actor(..., { registered: true })`).
    Sessão de visitante ou conta sem cadastro: 403
    `CPF_REGISTRATION_REQUIRED`. A conferência do corpo continua antes da
    sessão, como estava.
17. **Pesquisa criada na tela:** ela não tem assunto, então as do site
    entram na ordem em que a folha "Trocar" as mostra numa pesquisa criada.
18. **O E2E da faixa numa pesquisa criada fica em `social.mjs`**, que já tem
    a API social simulada; o `CONTEXT.md` cita só o `photo-duel.mjs`.
19. **Foto de capa da miniatura:** a faixa pede cada capa uma vez, e só com
    a faixa na tela (`hydrateNextStrip`). A que falhou fica marcada e não é
    pedida de novo. O cache de fotos (`social-photo-cache.js`) não mudou:
    as outras telas chamam `hydrate` várias vezes de propósito (depois de
    cada página do feed, por exemplo), e lá pedir de novo a foto que falhou
    é uma segunda chance; tirar isso de todas não é claramente seguro.
20. **Erro no código da faixa:** `nextStripSafely` segura o erro, tira a
    faixa e a deixa fora até a próxima abertura da pesquisa, sem aviso. O
    duelo segue: as fotos, o relógio e a barra de andamento.
21. **A fila volta para onde estava:** a posição fica guardada por abertura
    e é devolvida quando a faixa volta à tela. Com a faixa escondida, a
    rolagem que o navegador zera não é guardada.
22. **O que o E2E espera de cada tela:** onde a sobra fica longe dos 64 px
    (18 px ou mais, para um lado ou para o outro) o teste diz se a faixa
    aparece. Em 360×601, em 360×640 com aviso e no título comprido de
    pesquisa criada em 360×640, a sobra depende da letra do aparelho: ali o
    teste refaz a conta na página e confere que a faixa aparece se, e só se,
    cabe. O tamanho das fotos e a página sem rolar são conferidos em todas.

## Diferenças para o contexto do estágio

- O `CONTEXT.md` lista o `AGENTS.md` no registro. Quem construiu não editou
  o `AGENTS.md`: a linha do ICM 87 já entrou nele no primeiro commit do
  branch (`ccacbb7`), que diz "em PR"; ela muda depois da publicação.
- Não há, em `back/`, lista de tabelas de teste para limpar: a tabela nova
  só aparece em `social-store.js`, no teste de unidade e no smoke social.
- Depois da revisão, o contrato 3 e a decisão 0016 citavam "aviso na tela"
  como exemplo de onde a faixa não cabe. A medida mostrou outra coisa: com
  o aviso de sem conexão a faixa em geral continua, porque as fotos já
  encolhem pela conta de sempre e sobram cerca de 70 px (em 360×640,
  70,69). Das telas medidas, ela só sai por causa do aviso com 600 px de
  altura e 360 ou mais de largura (em 360×600 sobram 60,77). O exemplo foi
  corrigido nos dois textos antes do commit: a faixa não aparece em tela
  baixa para a largura que tem (414×601, 430×620).
- O contrato 3 diz "lista vazia: nenhum espaço reservado". Vale quando a
  lista já é conhecida na hora em que o duelo é desenhado. Quando ela chega
  vazia no meio de um duelo, o lugar invisível fica até o duelo seguinte,
  como a revisão pediu (escolha 7); o contrato 3 passou a dizer que o lugar
  só muda quando um duelo é desenhado.
- As escolhas 9, 13 e 18 acima vão além do texto do contrato ou ficam ao
  lado dele.

## Revisão independente

Não foi feita por quem construiu. Os achados chegaram pela coordenação,
depois da primeira entrega. O que a revisão achou e o que foi feito:

1. **A faixa encolhia as fotos fora das duas telas medidas** (o CSS tirava
   64 px da conta sempre que a faixa aparecia). Feito: `--ps-next-room`
   saiu do `photo-duel.css` (a variável, a regra com `:has()` e o termo da
   conta); a conta das fotos voltou a ser a da `main`. A faixa só aparece
   se couber (`fitNextStrip`), e o lugar guardado segue a mesma regra.
   Coberto pelo cenário 14 e pelo 17 do `photo-duel.mjs`, nas nove telas da
   tabela acima.
2. **A barra de botões pulava quando a faixa entrava ou saía no meio do
   duelo.** Feito: o lugar invisível é guardado sempre que há leitura a
   caminho; a lista entra no mesmo nó; vazia, o lugar só sai no duelo
   seguinte (`startNextStrip`, `fillNextStrip`, `mountNextStrip`). Coberto
   pelo cenário 19: a posição da barra e de cada botão é a mesma antes e
   depois de a lista chegar, com itens, com a leitura falhando, vazia e
   numa tela em que a faixa não cabe.
3. **Leitura do feed a caminho:** a segunda abertura saía só com as
   pesquisas do site. Feito: `social-page.js` guarda a leitura a caminho e
   a conta dela, e a entrega por `homeFeedPending`; a faixa espera por ela
   (`settleHomeFeed`), também quando a capa pede outra leitura por cima. A
   lista só enche a abertura que a pediu: a comparação é pelo objeto da
   abertura, não pelo texto da chave. A leitura que falhou não é repetida
   pela faixa (`nextFeedAsked`). Coberto pelo cenário 20: abrir uma
   pesquisa e trocar para outra antes de o feed chegar; reabrir a mesma
   pesquisa antes de o feed chegar (a faixa é preenchida uma vez só); a
   capa que pede o feed por cima.
4. **Foto de capa que falha era pedida de novo a cada duelo.** Feito:
   `hydrateNextStrip`, uma vez por miniatura; o cache não mudou (escolha
   19). A revisão sugeriu pedir no preenchimento da faixa; ficou "com a
   faixa na tela", para não buscar capa de faixa que não coube. Coberto
   pelo cenário 21: três duelos, um "Voltar" e a virada de lote, um pedido
   só por capa.
5. **A rota aceitava sessão sem cadastro.** Feito: `suggestionTap` usa
   `actor(client, recoveryKey, { registered: true })`. Testes de unidade
   (`back/src/social-http.test.js`, 389 no total), o smoke social e a
   política de voto (seção da versão 14) acompanham.
6. **Toque com tecla também mandava o registro.** Feito em `tapNext`: só o
   botão principal sem tecla. Coberto pelo cenário 22 (Ctrl, Cmd, Shift,
   Alt e botão do meio, com cliques de script).
7. **Menores.** (a) O `subjectFamily` repetido saiu de
   `photo-survey-page.js`; vale o de `photo-survey-flow.js`. (b) O erro na
   faixa não para o duelo (`nextStripSafely`, escolha 20; cenário 24).
   (c) A fila volta para onde estava depois de a faixa sair e voltar
   (escolha 21; cenário 23).

Deixado como está, a pedido da revisão: a conferência do corpo antes da
sessão; o `limit` de `duelSuggestions`; a barra de rolagem escondida no
computador; pesquisa já respondida na faixa (ver os limites abaixo).

O que a revisão previu e a medida não confirmou: ela esperava a faixa fora
da tela em 360×600 e em 360×640 com aviso. Com a regra pedida (só o espaço
que sobra), a faixa cabe e aparece nessas duas telas, e também em 360×601 e
375×630, com as fotos do tamanho de sempre: a sobra é maior do que a conta
dela supunha (118,69 px em 360×640, e não cerca de 68). As telas medidas em
que a faixa não cabe são as mais largas e baixas, como 414×601 e 430×620.

## Limites conhecidos

- **Pesquisa já respondida pode aparecer na faixa.** A lista segue o feed e
  as pesquisas abertas do site; não olha o que a pessoa já respondeu.
- **A conta de caber é justa em algumas telas.** Em 430×640 a faixa cabe
  por 1 a 2 px; em 360×600 com aviso deixa de caber por 1 a 3 px. Uma letra
  diferente no aparelho pode mudar a resposta nessas telas. As fotos e a
  rolagem da página não mudam em nenhum dos dois casos.
- **Capa de faixa que não coube** só é pedida quando a faixa aparece.
- **No computador a fila não mostra barra de rolagem:** o sinal de que ela
  desliza é o item cortado na ponta.
- **Corpo inválido responde 400 antes de a sessão ser conferida.**
- **Depois de um erro no código da faixa**, ela fica fora até a pessoa
  abrir a pesquisa de novo.

## Não conferido

- Nenhum toque em produção; o botão real do Google não foi usado.
- Celular de verdade: o deslizar da fila com o dedo e o toque.
- A migração só rodou em banco descartável.
- `keepalive` só foi visto sob a interceptação do Playwright, em Chromium e
  WebKit; num Safari de verdade, não.
- O servidor de antes é simulado no E2E (404 na rota do toque); não houve
  teste contra uma API de antes de verdade.
- O toque com tecla foi testado com cliques de script; a aba nova que o
  navegador abre de verdade, não.
- Medida das fotos contra um build da `main`.
- O E2E no Linux do CI, onde a letra é outra: só rodou em macOS.
- Leitor de tela de verdade.
- `test:abuse`, `test:resilience` e os demais smokes do CI não foram
  rodados.

## Ordem de publicação

API antes do app. Com a API nova e o app de antes, nada muda para a pessoa.
Com o app novo, entra a faixa e o toque passa a ser guardado.

## Depende do Stefan

- Testar no celular: abrir uma pesquisa em duelo, ver se a faixa incomoda
  ou ajuda, deslizar e tocar numa sugestão.
- Rever as escolhas 1 a 22 acima, em especial o tamanho da faixa, o texto
  "A seguir", a faixa parada com o lote completo e a faixa que continua na
  tela com o aviso de sem conexão.
- O aceite do cadastro não cita o toque em sugestão (decisão 0016, riscos);
  a revisão do aceite entra no estágio dos dados.

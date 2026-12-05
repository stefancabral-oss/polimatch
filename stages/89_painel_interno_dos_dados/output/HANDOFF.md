# HANDOFF — ICM 89 (#381) — Painel interno dos dados

Base: a `main` com os estágios 88 e 91 (árvore de `3f7337e`), em HEAD solto.
Decisão 0018. Migração só aditiva (uma coluna e uma tabela novas).

Tudo o que este estágio construiu está na árvore de trabalho, sem commit. O
`CONTEXT.md` do estágio, a decisão 0018 e a linha do `AGENTS.md` são da
coordenação; quem construiu não os editou.

Este registro já traz as correções pedidas depois da revisão independente
(itens A a D, na seção "Correções depois da revisão") e as cinco decisões
de não mudar (item E, em "Limites conhecidos").

## O que foi feito

- **Quem abre (`back/src/panel-access.js`, novo, puro).** A lista vem de
  `POLIMATCH_PANEL_EMAILS` (e-mails separados por vírgula; sem espaços em
  volta, sem diferença de maiúscula). `panelAllows` só aceita e-mail que o
  Google diz conferido (`true`, e nada além de `true`) e que está na lista.
  `panelUntil` dá a hora até a qual a sessão abre: 12 horas depois da
  entrada. `createPanelAccess(env)` lê a variável a cada pergunta: lista
  esvaziada desliga na hora.
- **Conferência do Google (`back/src/google-auth.js`).** Passa a devolver
  também `email` e `emailVerified`. O e-mail só é usado na rota de entrada.
- **Entrada com Google (`back/src/http-app.js`, `back/src/topic-store.js`).**
  `POST /api/auth/google` tira `email` e `emailVerified` da identidade antes
  de chamar o banco, compara com a lista na memória e, se abre, manda
  `panelUntil` para `signInWithGoogle`, que grava a hora na sessão que nasce
  ali (`player_sessions.panel_until`). A resposta leva `panel: true` só nesse
  caso. O e-mail não é gravado, não vai para log e não volta na resposta.
- **Sinal para o aplicativo.** O `panel: true` da entrada com Google é o
  único sinal que o servidor dá. `GET /api/me/profile` voltou a ser como na
  base: não leva o campo, nem para a sessão que abre.
- **Marca no aparelho (`app/src/panel-signal.js`, novo;
  `app/src/account-session.js`).** A chave `polimatch:v3:panel-mark`, com o
  valor fixo `1`, no mesmo armazenamento da sessão. Em toda entrada com
  Google o aplicativo grava a marca quando a resposta traz `panel: true` e
  apaga quando não traz; a marca é escrita antes da sessão. A saída da conta
  apaga a marca junto com a sessão, e a página da pesquisa faz o mesmo
  quando descarta uma sessão que o servidor não reconhece mais
  (`app/src/photo-survey-page.js`). A marca não leva dado nenhum e não abre
  nada.
- **Menu (`app/src/site-menu.js`).** O item "Painel" entra depois de "Editar
  perfil" quando a conta é Google e a marca existe. O menu não faz pedido
  nenhum ao servidor por causa disso. A marca gravada ou apagada em outra
  aba vale na abertura seguinte do menu.
- **Rotas (`back/src/http-app.js`).** Sete rotas `GET /api/panel/*`, com
  `Cache-Control: no-store`: `overview`, `surveys/:surveyId`,
  `surveys/:surveyId/groups`, `crossings`, `people`, `people/:id` e
  `access`. Sem permissão o pedido segue adiante, sem ler dado nenhum e sem
  linha no registro de acesso (a conferência só consulta a sessão do
  pedido; com a lista vazia ou sem sessão, nem isso), e recebe o 404 do
  próprio Express (uma página, sem `code`), igual ao de qualquer endereço
  que o servidor não conhece. Vale para qualquer método e para o caminho com
  barra no fim, e também quando não dá para conferir a permissão (o erro vai
  para o log como `panel_gate_failed`). Limite de pedidos: 120 por minuto
  por quem lê e 600 ao todo, pelo limitador que os relatos de erro do
  navegador já usam; acima disso, 429 `PANEL_RATE_LIMITED`. O limite só
  conta para quem abre.
- **Leituras (`back/src/panel-store.js`, novo).** Cada leitura roda numa
  transação só de leitura (`REPEATABLE READ, READ ONLY`). A única gravação é
  o registro de acesso, feita antes da leitura. As consultas não selecionam
  o identificador do Google nem o código do CPF. A pessoa é o jogador ativo
  mais os jogadores incorporados a ele na entrada com Google; em cada rodada
  vale a resposta mais antiga. A cidade só é lida de quem está em dia.
  Recusas: `PANEL_SURVEY_NOT_FOUND` (404), `PANEL_PERSON_NOT_FOUND` (404),
  `PANEL_CROSSING_INVALID` (400) e `PANEL_CURSOR_INVALID` (400).
- **Alvo do registro de acesso (`panelAccessTargets`, em
  `back/src/panel-store.js`, puro).** O alvo só é guardado quando tem o
  formato certo: o código de uma pesquisa do site ou um identificador em
  formato de UUID, em minúsculas, para a pesquisa; os dois para o
  cruzamento; um identificador em formato de UUID para a pessoa. Qualquer
  outra coisa é gravada como `invalido`. A linha continua sendo gravada
  antes da leitura, também quando a leitura responde 404.
- **Contas (`shared/panel-analysis.js`, novo, puro).** As telas e as duplas
  de um lote, a primeira escolha (o primeiro lugar de `personalRanking`), a
  leitura de uma pesquisa (cartas, recortes por estado, cidade, idade e
  gênero, tempo por dupla e as duplas mais demoradas), os grupos pela
  primeira escolha, "contra a corrente" e o cruzamento. Nada ali conhece
  nome, e-mail, código do CPF nem identificador do Google.
- **Recorte pequeno (`SMALL_CUT_MIN = 5`, `smallCutPlan`).** Por pesquisa,
  por dimensão (estado, cidade, faixa de idade, gênero) e por valor
  (inclusive "sem dado"), contam-se as pessoas que não estão em dia e têm
  primeira escolha. De 1 a 4 no mesmo valor: elas não entram naquele valor,
  nem na linha do recorte, nem no perfil somado de nenhum grupo; viram só
  contagem por dimensão (`cutsWithheld` na pesquisa, `profileWithheld` em
  cada grupo). Com 5 ou mais, entram. Quem está em dia sempre entra. A
  decisão por valor é uma só por pesquisa e vale igual para o recorte e para
  os perfis dos grupos. Totais por carta, tamanho do grupo, "logo depois",
  cruzamento, duplas e tempo contam todo mundo.
- **Banco.** Migração `2026-12-05-panel-v1`, que pode rodar de novo:
  `player_sessions` ganha `panel_until timestamptz`, nula; tabela nova
  `panel_access_events` (`id bigserial`, `player_id uuid NOT NULL`, `route
  text NOT NULL`, `target text NOT NULL DEFAULT ''`, `at timestamptz NOT NULL
  DEFAULT now()`), com o índice `panel_access_events_at_idx`. Nenhuma coluna
  de antes muda e nenhuma linha é apagada.
- **Página (`app/painel.html`, `app/src/panel-page.js`,
  `app/src/panel-view.js`, `app/src/panel.css`).** `painel.html` tem
  `noindex`, fica fora do mapa do site e não fala do painel no HTML que vem
  do servidor (título "PoliMatch"). A página pede o resumo; sem conta
  Google no aparelho ela nem pergunta. Sem permissão há dois avisos:
  - sem a marca: "Página não encontrada.", "Confira o endereço." e o botão
    "Ir para o início";
  - com conta Google e com a marca: "A permissão do painel dura 12 horas.",
    "Saia da conta e entre com Google de novo." e o mesmo botão.
  A página nunca grava nem apaga a marca. Com permissão, quatro abas:
  - **Resumo:** os totais, a lista de pesquisas (a linha abre a pesquisa),
    os últimos 14 dias e o registro de acesso, atrás do botão "Ver quem leu
    o painel". O alvo `invalido` aparece como "alvo inválido".
  - **Pesquisas:** o campo de escolher a pesquisa; as cartas por primeira
    escolha, com barra; o recorte por estado, cidade, idade ou gênero; as
    duplas mais demoradas. Embaixo do recorte, quando há retidos: "2 sem
    o aceite novo ficam fora: menos de 5 no mesmo recorte." (no singular,
    "1 sem o aceite novo fica fora: …").
  - **Grupos:** um grupo por carta posta em primeiro (tamanho, as cartas que
    vêm logo depois, o perfil somado, os nomes de quem está em dia e quantas
    pessoas só contam), com a mesma frase dos retidos embaixo do perfil;
    "contra a corrente"; o cruzamento entre duas pesquisas.
  - **Pessoas:** a busca, a lista de 50 em 50 ("Mostrar mais") e a pessoa: o
    cadastro, a ordem dela em cada pesquisa, os duelos de cada lote com a
    escolhida, o superlike e o tempo, e os toques em sugestão. O nome num
    grupo também abre a pessoa.
  A permissão que acaba no meio (ou a saída da conta) troca a tela inteira
  pelo aviso. Barras em CSS; nenhuma biblioteca nova.
- **Só a marca fica guardada no aparelho.** As respostas ficam na memória
  da página. Nada do que o painel lê vai para `localStorage`,
  `sessionStorage`, cookie ou cache. O endereço não muda com a aba, a
  pesquisa ou a pessoa aberta. O service worker (`app/public/sw.js`)
  continua sem `fetch`: não foi tocado.
- **API do aplicativo (`app/src/api.js`).** `loadPanel(path, sessão)` (GET,
  `cache: "no-store"`). `loadMyProfile` voltou a ser como na base, e o
  módulo da API não conhece a marca.
- **Build (`app/vite.config.js`).** `painel.html` é a sexta página.
- **Testes de unidade novos:** `shared/panel-analysis.test.js` (18),
  `back/src/panel-access.test.js` (7), `back/src/panel-http.test.js` (15),
  `back/src/panel-store.test.js` (4), `app/src/panel-signal.test.js` (9),
  `app/src/panel-view.test.js` (33); mais 2 em
  `back/src/google-auth.test.js`, 3 em `app/src/api.test.js` e 3 em
  `app/src/site-menu.test.js`; e 1 que `back/src/disposable-db.test.js`
  gera sozinho para cada smoke (o `panel-smoke.mjs` recusa produção e host
  remoto antes de conectar). Listas de páginas atualizadas em
  `share-preview.test.js`, `edge-delivery.test.js`,
  `error-reporter.test.js` e `repo-hygiene.test.js`.
- **Teste de antes que mudou (`back/src/google-auth.test.js`).** O teste
  "email is never promoted to an account key or collected" conferia que a
  identidade conferida não tinha o campo `email`. Agora tem, porque a
  entrada precisa comparar com a lista. O teste passou a se chamar "email is
  never promoted to an account key" e confere que a chave da conta é o `sub`
  e que o e-mail não conferido sai marcado como não conferido. Os e-mails de
  exemplo desse arquivo passaram a `…@example.test`.
- **Smoke novo (`back/scripts/panel-smoke.mjs`, `npm run test:panel
  --prefix back`)**, num PostgreSQL de verdade, com o servidor HTTP de
  verdade e um conferidor do Google de teste: a conta que abre é
  `painel@example.test`.
- **Roteiro de navegador novo (`app/e2e/panel.mjs`)**, 19 cenários, com a
  API simulada. O servidor simulado faz as contas com
  `shared/panel-analysis.js`, as mesmas do servidor de verdade, e responde a
  quem não abre como o Express responde (404 em HTML, sem `code`).
- **CI:** o smoke entrou em `.github/workflows/back-shared.yml`, depois do
  `test:social`; o roteiro, em `.github/workflows/ui-interaction-smoke.yml`,
  depois do `social.mjs`.
- **Registro:** `README.md` (tabela de rotas, a variável nova no deploy da
  API), `docs/security/VOTE_ABUSE_POLICY.md` (versão 16, seção "Painel
  interno dos dados"; as versões 14 e 15 passaram a dizer que o painel lê o
  toque em sugestão e a cidade), `docs/ops/MONITORING.md` (o evento
  `panel_gate_failed`) e `docs/ops/DR.md` (a variável nova).

## Correções depois da revisão

Pedidas pela coordenação depois da revisão independente e de duas decisões
dela. O texto da revisão está com a coordenação; aqui fica o que mudou.

- **A. Recorte pequeno.** Antes, um recorte ou o perfil de um grupo com uma
  só pessoa do aceite antigo mostrava a escolha dela. Agora vale a regra do
  recorte pequeno descrita acima. `profileOf` diz se a pessoa está em dia e
  só entrega `cityCode` de quem está. Testes de unidade: uma pessoa do
  aceite antigo num valor fica fora e aparece na contagem; 5 entram; 4 em
  dia mais 1 do antigo no mesmo valor dão linha com 4; o perfil de grupo
  segue a mesma decisão; a cidade de quem não está em dia é ignorada;
  `SMALL_CUT_MIN` é igual a `OVERALL_PEOPLE_BLOCK`. O smoke cobre no banco:
  uma pessoa retida por dimensão; cinco do aceite antigo no mesmo estado,
  faixa e gênero entram; a cidade gravada à mão numa conta do aceite antigo
  não aparece.
- **B. Sinal do menu sem pedido extra.** Saíram: o campo `panel` de `GET
  /api/me/profile`, a pergunta do menu ao servidor e o sinal na memória da
  página. Entraram: a marca no aparelho e o aviso das 12 horas. O roteiro de
  navegador confere que o menu não dispara pedido nenhum, que a marca não
  abre nada e que a falta dela não fecha, que a entrada grava e apaga, que
  sair apaga, que a saída recusada pelo servidor deixa tudo como estava e
  que, do painel, só a marca fica guardada.
- **C. Registro de acesso.** O alvo era gravado como vinha no endereço.
  Agora só entra com o formato certo; senão, `invalido`. Um teste com banco
  de mentira prova que a linha é o primeiro pedido ao banco, também nas
  leituras recusadas, e que nada do que foi digitado sobra nela. O smoke
  confere, no fim, que toda linha gravada por ele tem alvo vazio,
  `invalido`, código de pesquisa do site ou identificadores em formato de
  UUID.
- **D. Testes do "não revelar".** `back/src/panel-http.test.js` compara
  status, cabeçalhos e corpo inteiros com os de uma rota desconhecida para
  `GET`, `POST` (com e sem corpo), `HEAD`, `PUT`, `PATCH` e `DELETE`, e para
  o caminho com barra no fim, `/api/panel/`, `/api/panel//overview` e
  `/api/panel`. Um teste confere que quem abre não tem rota de escrita, e
  outro que a leitura da conta não leva `panel`.

## Medidas

Tudo abaixo foi medido de novo com o código final, em 05/12/2026, em macOS.

**Testes de unidade** (os três com saída 0): `npm run test:shared` 242 de
242 (eram 224), `npm test --prefix app` 412 de 412 (eram 364), `npm test
--prefix back` 444 de 444 (eram 415). A contagem de antes é de uma cópia de
`3f7337e` fora do repositório (nessa cópia, sem o histórico do git, 3
testes do `app` que leem o histórico falham; a contagem é a do total).

**E2E (Chromium e WebKit, build final, as doze execuções com saída 0):**
`panel` 19 (nova), `site-shell` 69, `photo-survey` 46, `photo-duel` 35,
`social` 15, `client-error-report` passou. Os arquivos das cinco
suítes de antes são os de `3f7337e`, sem mudança; a base não foi rodada no
navegador nesta construção.

**Smokes de banco** (PostgreSQL 16.14 local, porta 54380):

- banco `polimatch89_test` apagado e recriado vazio: `test:integration`,
  `test:photo-survey`, `test:registration`, `test:profile`, `test:social` e
  `test:panel`, nessa ordem, todos com saída 0;
- depois, num banco novo e vazio (`polimatch89_fila_test`), a fila do
  `back-shared.yml` na ordem do CI, de `test:integration` a `test:panel`:
  `test:integration`, `ordered-choices-smoke.mjs`,
  `presidential-duels-smoke.mjs`, `test:abuse`, `game-progress-smoke.mjs`,
  `civic-schema-smoke.mjs`, `test:resilience`, `test:photo-survey`,
  `test:registration`, `test:profile`, `test:social` e `test:panel`. Os doze
  com saída 0. O ensaio de backup e o `partial-restore-smoke.mjs`, que vêm
  depois no CI, não rodaram.

**Pacote do aplicativo**, build de produção (bytes; entre parênteses, com
`gzip -9`). A base foi construída numa cópia de `3f7337e` fora do
repositório.

| Arquivo                         | Base (`3f7337e`)         | Depois           |
| ------------------------------- | ------------------------ | ---------------- |
| `main-*.js` (principal)         | 113.562 (38.273)         | 111.049 (37.277) |
| `registration-*.js`             | dentro do principal      | 2.688 (1.294)    |
| `profile-view-*.js`             | 56.647                   | 5.623 (2.399)    |
| `political-chromas-*.js`        | dentro do `profile-view` | 51.039 (8.816)   |
| `site-menu-*.js`                | 20.790 (8.252)           | 21.334 (8.430)   |
| `social-view-*.js`              | 29.441                   | 29.441           |
| `myProfile-*.js`                | 10.658                   | 10.703           |
| `publicProfile-*.js`            | 1.870                    | 1.915            |
| `panel-*.js` (novo)             | não existia              | 27.847 (9.262)   |
| `panel-*.css` (novo)            | não existia              | 6.840 (1.802)    |
| `main-*.css`, `site-menu-*.css` | 17.583 e 26.284          | iguais           |

- As telas do painel não entram em nenhuma página pública: só `painel.html`
  carrega `panel-*.js` e `panel-*.css`. No arquivo comum a todas as páginas
  (`site-menu-*.js`) ficam o item "Painel" do menu, o endereço `painel.html`,
  a chave da marca e a função que lê `/api/panel/…`.
- **A capa passou de 4 para 6 arquivos JavaScript** (conferido no
  `index.html` dos dois builds). O painel usa os nomes das cartas e as
  opções do cadastro, que a capa também usa; por isso o build separou esses
  dois módulos em arquivos próprios (`political-chromas-*.js` e
  `registration-*.js`). O conteúdo é o mesmo de antes. Somados, os arquivos
  da capa cresceram 734 bytes (220.440 para 221.174); o menu cresceu 544.

**Capturas** (Chromium, API simulada, dados de teste, da rodada final do
roteiro; fora do repositório): Resumo, Pesquisas, Grupos, Pessoas e a
pessoa, em 360×640 e 390×844, mais a página inteira de cada uma em 390 de
largura; e o aviso das 12 horas nos dois tamanhos (`89-venceu-360x640.png`
e `89-venceu-390x844.png`). As de Pesquisas e Grupos mostram a frase dos
retidos. Quem construiu olhou as de Pesquisas, Grupos e do aviso nos dois
tamanhos.

## Escolhas novas do agente

1. **A marca é lida direto do armazenamento do aparelho**, a cada abertura
   do menu: o que outra aba gravou ou apagou vale na hora. Só com o
   armazenamento bloqueado vale a cópia na memória da página (como a
   sessão).
2. **A marca é escrita antes da sessão**, na entrada, para outra aba nunca
   ver a sessão nova sem a marca dela.
3. **Sem permissão, o 404 é o do Express.** A rota não monta uma resposta
   parecida: deixa o pedido cair no mesmo lugar de um endereço que não
   existe. O corpo, os cabeçalhos e a linha de log são os de sempre.
4. **O limite de pedidos só conta para quem abre**, por quem lê (o jogador
   da sessão), não pela rede. Quem não abre nunca recebe 429.
5. **O registro de acesso é gravado antes da leitura.** A tentativa fica
   registrada mesmo quando a resposta é 404 (pesquisa ou pessoa que não
   existe). A leitura do próprio registro também fica registrada. O texto da
   busca não é guardado.
6. **Um índice no registro** (`panel_access_events_at_idx`, pela hora), para
   a leitura das 100 últimas.
7. **"Duelos" são telas respondidas.** Num lote do formato antigo (quatro
   fotos e final), cada tela conta uma vez. As vezes em duelo e as vezes
   escolhida de cada carta saem das duplas de `roundPairKeys`.
8. **"Logo depois" é o segundo lugar** do resultado de cada pessoa do grupo.
9. **"Contra a corrente"** usa a primeira vez que a pessoa decidiu cada
   dupla; só entram duplas vistas por pelo menos mais duas pessoas; dupla
   empatada entre as outras não conta; quem não tem dupla comparável não
   entra na lista.
10. **Duplas mais demoradas:** entram as que têm 3 respostas com tempo ou
    mais; no máximo 10.
11. **Quem não está em dia nunca vira linha.** Nos grupos e em "contra a
    corrente" a resposta traz só quantas pessoas ficaram sem nome
    (`unnamed`), sem identificador.
12. **O identificador de uma pessoa no painel é o do jogador ativo.** O
    nome é o primeiro nome que o Google informa e, quando há, o nome do
    perfil ("Ana (@ana_fotos)").
13. **A busca procura também no nome do perfil**, além do nome e da cidade.
14. **Campo `theme`, não `subject`,** para o assunto da pesquisa do site, para
    não se confundir com o identificador do Google, que o banco chama de
    `subject`.
15. **Além do contrato 4:** o resumo traz também "pessoas que responderam"
    e, por pesquisa, o estado da criada (`active`, `deleted` ou `removed`;
    a tela diz "Criada" ou "Criada, fora do ar"); a pessoa traz também a
    data do cadastro; a pesquisa que saiu da lista do site aparece no resumo
    como "Fora da lista" e não abre.
16. **Tetos:** 200 nomes por grupo e 200 linhas em "contra a corrente" (o
    total vem junto), 200 toques por pessoa, 60 letras na busca.
17. **As contas ficam em `shared/panel-analysis.js`**, não em `back/`. O CI
    de navegador deixa `back/` de fora de propósito; em `shared/` o servidor
    simulado do roteiro faz as mesmas contas do servidor de verdade. O
    aplicativo não importa esse arquivo.
18. **O HTML de `painel.html` não fala do painel.** O título só vira
    "Painel — PoliMatch" depois que o servidor responde ao resumo, ou no
    aviso das 12 horas.
19. **O aviso de página que não existe é texto novo.** O site não tinha um
    aviso assim: "Página não encontrada." / "Confira o endereço." / "Ir para
    o início".
20. **O registro de acesso fica no Resumo**, atrás de um botão, e só é lido
    quando pedido.
21. **A pessoa aberta não muda o endereço.** O botão de voltar do aparelho
    fecha a pessoa: entra uma marca no histórico, sem o identificador.
22. **As fotos de uma pesquisa criada aparecem como "Foto 1", "Foto 2"…**,
    na ordem em que quem criou as pôs. O painel não mostra miniatura.
23. **Números do perfil somado entre parênteses** ("SP (3) · MG (1)"), para
    não se confundirem com a faixa de idade.
24. **A primeira pesquisa aberta é a primeira da lista** (a de Política). As
    capturas e o roteiro abrem a de roupas, para não ter nome de pessoa de
    verdade em captura.
25. **O smoke grava algumas respostas direto no banco**, para ter as mesmas
    duplas em várias pessoas (o sorteio de verdade é diferente para cada
    uma). O resto passa pelas rotas de verdade.
26. **A página do painel nunca grava nem apaga a marca.** Só a entrada e a
    saída da conta mexem nela. Uma sessão que abre, num aparelho sem a
    marca, não tem o item no menu, e o endereço `painel.html` funciona.
27. **A sessão que o servidor não reconhece mais leva a marca junto**, na
    página da pesquisa (`forgetDeadSession`, em
    `app/src/photo-survey-page.js`). O recado não citava esse arquivo; sem
    isso a marca ficaria no aparelho depois de a sessão sumir.
28. **O aviso das 12 horas depende de conta Google no aparelho, além da
    marca.** Sem conta, mesmo com a marca, vale o aviso de página que não
    existe.
29. **O aviso das 12 horas não tem a palavra "Painel" em cima** (as outras
    telas do painel têm), e o título da aba vira "Painel — PoliMatch". O
    texto é o do recado, em duas linhas: a frase da permissão como título e
    a instrução embaixo.
30. **Alvo certo de pesquisa é o código de uma pesquisa do site ou um
    identificador em formato de UUID em minúsculas.** O código em
    maiúsculas, com espaço ou com outra coisa colada vira `invalido`. Um
    identificador bem formado que não existe fica gravado como veio.
31. **A frase dos retidos diz "sem o aceite novo"** (quem coordena trocou
    o "do cadastro antigo" do recado depois da conferência). Entra na
    contagem toda pessoa que não está em dia, o que inclui quem respondeu
    sem cadastro nenhum.
32. **A contagem dos retidos é de pessoas, por dimensão.** Uma mesma pessoa
    pode ficar fora no estado e entrar no gênero. No grupo, quando as três
    contagens são iguais, a frase é uma só; quando diferem, a frase diz
    cada uma ("Sem o aceite novo ficam fora: 2 em estado, 1 em gênero.
    Menos de 5 no mesmo recorte.").
33. **O smoke grava uma cidade à mão numa conta do aceite antigo dele**
    (um `UPDATE` na linha que ele mesmo criou) para provar que o painel a
    ignora, e depois devolve a coluna ao vazio.

## Diferenças para o contexto do estágio

- **Contrato 3.** O contexto diz que o aplicativo apaga a marca ao sair da
  conta. Ele apaga também quando descarta a sessão que o servidor não
  reconhece mais (escolha 27).
- **Contrato 9.** "O aviso de página que não existe": o site não tinha esse
  aviso; o texto é novo (escolha 19). O aviso das 12 horas pede conta
  Google no aparelho, além da marca (escolha 28).
- **Contrato 4.** Campos a mais: os das escolhas 13 a 15, e `cutsWithheld`
  e `profileWithheld`, que levam os retidos do contrato 5.
- **Contrato 7.** "Alvo fora do formato esperado" foi lido como na escolha
  30.
- **Decisão 0018, item 7** ("quem não abre não fica sabendo que o painel
  existe"): vale para as rotas e para a tela. O arquivo `painel.html` e o
  JavaScript do aplicativo são públicos, como os de qualquer página (a
  decisão já registra isso nos riscos aceitos).
- **`AGENTS.md`, `CONTEXT.md` e decisão 0018.** O contexto os põe no
  registro; quem construiu não os editou. O `git status` mostra o
  `AGENTS.md` mudado: a mudança é da coordenação.

## Revisão independente

Aconteceu, pela coordenação. Quem construiu recebeu dela os itens A a D
(corrigidos, acima) e o item E (decisões de não mudar, abaixo). Depois das
correções não houve nova leitura independente.

## Limites conhecidos

Decisões da coordenação de não mudar (item E):

- **Sem índice novo por `player_id`.** A página de uma pessoa varre a tabela
  de respostas; hoje ela é pequena.
- **A resposta do dono à própria pesquisa e as pesquisas apagadas ou
  removidas contam no painel**, com o estado da pesquisa à mostra (a
  resposta traz o estado; a tela diz "Criada, fora do ar" para as duas).
- **Quem leu pode aparecer como "Sem nome"** em linhas antigas do registro
  de acesso, depois de uma fusão de históricos.
- **A busca e o identificador viajam no endereço do pedido.** O servidor não
  guarda o texto buscado; o log de um proxy no caminho pode guardar.
- **O código público cita o painel**: o arquivo comum das páginas traz a
  palavra "Painel", o endereço `painel.html`, a chave da marca e o caminho
  `/api/panel/`.

Da marca:

- **A marca fica depois das 12 horas.** O menu segue mostrando "Painel" e a
  página mostra o aviso das 12 horas, até a pessoa sair da conta ou entrar
  de novo.
- **O aviso das 12 horas aparece para qualquer recusa com a marca no
  aparelho**: permissão vencida, conta tirada da lista, lista esvaziada ou
  falha na conferência. O texto fala só das 12 horas.
- **Quem escreve a marca à mão** ganha o item no menu e o aviso das 12
  horas no lugar do aviso de página que não existe. Não lê nada.
- **Sessão que abre sem a marca** (entrada feita com o aplicativo de antes,
  em cache, ou armazenamento limpo): o menu não mostra o item até a entrada
  seguinte; o endereço `painel.html` funciona.
- **A marca diz, a quem olha o armazenamento do aparelho, que aquela conta
  já abriu o painel ali.**

Os outros:

- **A sessão marcada lê o painel enquanto durar.** Conta tirada da lista
  segue abrindo por até 12 horas, ou até sair (risco aceito na decisão
  0018).
- **O recorte pequeno protege quem não está em dia.** Quem está em dia
  entra em qualquer recorte, mesmo sozinho: já aparece com nome.
- **O resumo e a lista de pessoas leem todas as respostas a cada pedido**
  e fazem as contas na memória. Serve ao volume de hoje; não foi medido com
  volume grande.
- **O limite de pedidos é por processo** e zera quando a API reinicia.
- **A capa carrega dois arquivos a mais** (ver "Medidas").
- **Só o primeiro nome.** Duas pessoas com o mesmo primeiro nome se
  distinguem pela cidade, pela idade e pelo nome do perfil.
- **Pesquisa que saiu da lista do site** aparece no resumo e não abre.
- **O smoke do painel não roda sem fim no mesmo banco**: a conferência do
  registro lê as 100 últimas linhas, e cada rodada deixa linhas com hora
  adiante. No CI o banco é novo a cada vez.

## Não conferido

- O botão real do Google e uma credencial de verdade: que o Google manda
  `email` e `email_verified` como o código espera só foi conferido com um
  conferidor de teste.
- Nada foi feito em produção. A variável `POLIMATCH_PANEL_EMAILS` não foi
  posta em servidor nenhum.
- Celular de verdade e leitor de tela.
- O E2E no Linux do CI, onde a letra é mais larga: só rodou em macOS. O
  roteiro novo não confere "cabe sem rolar para baixo", só "não rola para o
  lado".
- A imagem Docker e o nginx servindo `painel.html`: só o `vite preview`. A
  configuração do nginx foi lida, não exercitada.
- Servidor de antes e aplicativo de antes de verdade: os dois são
  simulados.
- A migração só rodou em banco descartável, novo. Nunca sobre uma cópia do
  banco de produção.
- O ensaio de backup do CI e o `partial-restore-smoke.mjs` não foram
  rodados.
- A base (`3f7337e`) no navegador: as cinco suítes de antes só rodaram com
  o código deste estágio.
- O tempo de resposta de uma rota do painel sem permissão contra o de um
  endereço que não existe: a resposta é igual; o tempo não foi comparado
  (com sessão, a conferência faz uma consulta a mais).
- Volume grande de respostas.
- A marca com o armazenamento do navegador bloqueado, num navegador de
  verdade: só em teste de unidade.
- As capturas são do Chromium; não há captura do WebKit. Nas capturas da
  página inteira (`…-390-inteira.png`) a barra de baixo aparece no meio da
  imagem: é a barra fixa, fotografada na altura da primeira tela.
- Uma nova leitura independente depois das correções.

## Dúvidas

- **"Do cadastro antigo" (resolvida).** A contagem dos retidos inclui quem
  respondeu sem cadastro nenhum, não só quem ficou no aceite antigo. Quem
  coordena trocou a frase para "N sem o aceite novo ficam fora: menos de 5
  no mesmo recorte." e rodou de novo os testes da tela e o roteiro do
  painel.
- **O aviso das 12 horas para qualquer recusa com a marca.** Se a conta
  saiu da lista, sair e entrar de novo não resolve, e o aviso não diz isso.

## Ordem de publicação

API antes do app. A API nova sobe a migração aditiva na partida; com o app
de antes, nada muda para ninguém. Depois, a coordenação põe
`POLIMATCH_PANEL_EMAILS` no servidor da API (o Stefan diz a conta). O app
novo com a API de antes nunca grava a marca, não mostra o item e
`painel.html` mostra o aviso de página que não existe.

Depois de a variável estar no servidor **e de o app novo estar no ar**, a
conta precisa **sair e entrar com Google de novo**: só a sessão que nasce
numa entrada feita com a variável no ar abre o painel, e só a entrada feita
com o app novo grava a marca que põe o item no menu.

## Depende do Stefan

- Dizer qual conta Google abre o painel (o e-mail vai só para a variável do
  servidor, nunca para o repositório).
- Depois da publicação: sair, entrar com Google de novo e abrir "Painel" no
  menu, no celular.
- Rever as escolhas 1 a 33, em especial: as 12 horas e o aviso quando elas
  acabam (28 e 29); o texto do aviso de página que não existe (19); os
  grupos pela primeira escolha e "contra a corrente" (8 e 9); a frase dos
  retidos (31).
- Mesclar e publicar seguem a autorização permanente de 03/12/2026, com o
  CI verde.

# ICM 89 — Painel interno dos dados — #381

Base: a `main` com os estágios 88 e 91 (a árvore de `3f7337e`).
Ler o contexto raiz, o `AGENTS.md`, as decisões 0004 (cadastro com CPF),
0010 (modo protótipo), 0015 (tempo de decisão), 0016 (toque em sugestão),
0017 (cidade e aceite novo) e a nova (0018), o levantamento das cinco
frentes em `stages/86_tempo_e_aviso_do_duelo/CONTEXT.md` e os HANDOFFs dos
estágios 86, 87 e 88.

## Objetivo

Frente 2 das cinco pedidas pelo Stefan em 04/12/2026 (os dados), segunda
metade: a leitura. Trecho dele:

> "captar como é que as pessoas votam, quem vota em quem, o que vota aonde,
> qual é a classe das pessoas, o lugar, o nome"

Respostas dele na rodada de perguntas:

- quem vê o cruzamento de quem votou em quem: "Só eu";
- "classe das pessoas": "seria como elas se destacam"; à leitura do agente
  (os grupos que se formam pelas escolhas; o painel agrupa as pessoas pelo
  padrão de voto) ele respondeu "É isso, pode seguir";
- quem põe no servidor a configuração de quem abre o painel: "Pode pôr"
  (o agente põe; vale só para essa variável).

O dado já é guardado (escolhas, tempo por duelo, toque em sugestão, idade,
gênero, estado, cidade). Falta a tela que lê, só para ele.

## Escopo

- `back/src/google-auth.js`: a conferência do Google passa a devolver também
  o e-mail e se ele é conferido.
- `back/src/panel-access.js` (novo, puro): a lista de quem abre e a regra.
- `back/src/panel-store.js` (novo): as leituras do painel.
- `shared/panel-analysis.js` (novo, puro): as contas do painel (primeira
  escolha, recortes, grupos, contra a corrente, cruzamento). Fica em
  `shared/` porque o roteiro de navegador também usa.
- `back/src/topic-store.js`: o esquema novo e a entrada com Google, que
  grava até quando a sessão abre o painel.
- `back/src/http-app.js`: a entrada com Google marca a sessão; rotas
  `/api/panel/*`.
- App: `app/painel.html`, `app/src/panel-page.js`, `app/src/panel-view.js`,
  `app/src/panel-signal.js` (e o que for preciso); o menu mostra "Painel"
  só para quem abre.
- Testes de unidade, smoke novo `test:panel`, roteiro de navegador novo
  (`app/e2e/panel.mjs`) e o CI rodando os dois.
- Registro: decisão 0018, `AGENTS.md`, e os documentos de `docs/` que
  listam o que o servidor lê e mostra, se houver.

## Fora de escopo

- Qualquer escrita pelo painel (ele só lê; a única gravação é o registro de
  acesso).
- Mostrar o painel, ou parte dele, a quem cria pesquisa (os insights de quem
  cria ficam como estão, em blocos, sem nome).
- Exportar arquivo (CSV), gráfico com biblioteca, agrupamento por algoritmo
  de aprendizado.
- Guardar o e-mail da conta Google, ou o nome inteiro (hoje o servidor
  guarda só o primeiro nome que o Google informa; fica assim).
- Renda ou classe social.
- Pôr a variável no servidor de produção (o agente coordenador faz, depois
  que o Stefan disser a conta).

## Contratos

1. **Quem abre.** Variável de ambiente `POLIMATCH_PANEL_EMAILS`: e-mails de
   contas Google, separados por vírgula. Vazia ou ausente: o painel está
   desligado para todos. Na entrada com Google, se o Google diz que o e-mail
   é conferido (`email_verified`) e ele está na lista (sem diferença de
   maiúscula, sem espaços em volta), a sessão que nasce ali abre o painel
   por 12 horas. A permissão é da sessão, não da conta: sair encerra;
   passadas 12 horas, a pessoa entra com Google de novo. Lista esvaziada:
   ninguém abre, na hora, mesmo com sessão marcada. Conta tirada da lista:
   deixa de abrir na entrada seguinte, ou em até 12 horas.
2. **O e-mail não fica em lugar nenhum.** Não é gravado no banco, não vai
   para log, não volta em resposta de API. Só é comparado, na memória, na
   hora da entrada.
3. **Sinal para o aplicativo.** A resposta da entrada com Google traz
   `panel: true` quando a sessão que nasce ali abre o painel; quando não
   abre, o campo não vem. Em toda entrada com Google o aplicativo grava ou
   apaga uma marca no aparelho (uma chave, sem dado nenhum), e apaga ao
   sair da conta. O menu mostra "Painel" pela marca, sem perguntar nada ao
   servidor. A marca não abre nada: quem decide é o servidor, a cada
   pedido. O aplicativo de antes ignora o campo.
4. **Rotas**, todas `GET`, com `Cache-Control: no-store`. Sem permissão, a
   resposta é a mesma de uma rota que não existe (404, mesmo corpo), para
   não dizer que o painel existe. Com permissão:
   - `GET /api/panel/overview`: totais (contas, cadastros, cadastros em dia,
     cadastros no aceite antigo, lotes respondidos, duelos, toques em
     sugestão); por pesquisa (código, nome, se é do site ou criada, pessoas
     que responderam, lotes, duelos); os últimos 14 dias, dia a dia
     (cadastros novos, pessoas que responderam, lotes).
   - `GET /api/panel/surveys/:surveyId`: por carta, vezes em duelo, vezes
     escolhida e primeiras escolhas; a primeira escolha de cada pessoa é o
     primeiro lugar do resultado dela, pela mesma conta do "resultado da
     pessoa" que o site já mostra (`personalRanking`, em
     `shared/photo-survey.js`); as duplas são as de `roundPairKeys`. Recortes da primeira escolha por estado,
     por cidade, por faixa de idade e por gênero ("o que vota aonde"). Tempo
     de decisão: por dupla, quantas vezes apareceu e a mediana do tempo; as
     duplas mais demoradas (com 3 respostas com tempo ou mais).
   - `GET /api/panel/surveys/:surveyId/groups`: os grupos pelo padrão de
     voto (contrato 6).
   - `GET /api/panel/crossings?a=<pesquisa>&b=<pesquisa>`: de quem respondeu
     as duas, a primeira escolha numa contra a primeira escolha na outra, em
     contagem de pessoas.
   - `GET /api/panel/people?q=&cursor=`: as pessoas em dia (contrato 5):
     identificador, nome, faixa de idade, gênero, estado, cidade (o nome do
     município), pesquisas respondidas, duelos, mediana do tempo por duelo,
     última resposta. Da mais recente para a mais antiga, 50 por página;
     `q` procura no nome, no nome do perfil e na cidade.
   - `GET /api/panel/people/:id`: uma pessoa em dia: o cabeçalho acima, a
     hora do aceite, e por pesquisa respondida a ordem dela (o resultado),
     os duelos de cada lote na ordem em que apareceram (dupla, escolhida,
     superlike, tempo) e os toques em sugestão (de qual pesquisa para qual,
     quando).
   - `GET /api/panel/access`: os últimos 100 registros de acesso (contrato
     7), para ele ver quem leu o quê.
5. **Por pessoa, só quem aceitou o texto novo.** "Em dia" é o mesmo
   `registrationIsCurrent` do estágio 88 (aceite `2026-12-05` e cidade).
   Quem não está em dia entra nos totais e nos recortes somados (estado,
   idade, gênero, que o aceite antigo já cobria) e nunca aparece com nome,
   nem em lista, nem em grupo; `people/:id` de quem não está em dia responde
   404. **Recorte pequeno:** num recorte (e no perfil somado de um grupo),
   quem não está em dia só entra num valor (um estado, uma faixa de idade,
   um gênero, ou "sem dado") quando pelo menos 5 pessoas não em dia daquela
   pesquisa têm o mesmo valor; com menos, elas saem desse valor e viram só
   um número ("retidos") daquela dimensão, sem carta. Assim, tirar da linha
   quem tem nome nunca deixa sobrar uma pessoa só. O 5 é o mesmo bloco do
   resultado público (`OVERALL_PEOPLE_BLOCK`). A cidade só entra de quem
   está em dia. Os totais por carta, o tamanho dos grupos, o cruzamento e o
   tempo das duplas seguem contando todo mundo.
6. **Grupos pelo padrão de voto** (é a "classe" do pedido: como as pessoas
   se destacam pelo jeito de votar). Por pesquisa:
   - um grupo por carta: as pessoas que a puseram em primeiro; de cada
     grupo, o tamanho, as três cartas que o grupo mais põe logo depois, o
     perfil somado (estado, idade, gênero) e os nomes de quem está em dia
     (os outros só contam);
   - "contra a corrente": para cada pessoa, a parte dos duelos em que ela
     escolheu a mesma carta que a maioria das outras pessoas que viram a
     mesma dupla (só duplas vistas por mais duas pessoas, pelo menos); a
     lista vem de quem menos acompanha a maioria para quem mais acompanha,
     com nome só de quem está em dia.
7. **Registro de acesso.** Tabela nova `panel_access_events` (`id
   bigserial`, `player_id uuid NOT NULL`, `route text NOT NULL`, `target
   text NOT NULL DEFAULT ''`, `at timestamptz NOT NULL DEFAULT now()`): uma
   linha por leitura do painel, com a rota e o alvo (a pesquisa ou a
   pessoa). A linha é gravada antes da leitura, também quando a leitura
   responde que a pesquisa ou a pessoa não existe; alvo fora do formato
   esperado é gravado como `invalido`.
8. **Banco só aditivo.** `player_sessions` ganha `panel_until timestamptz`
   (nula); a tabela do contrato 7; índices novos só se as leituras
   precisarem. Migração `2026-12-05-panel-v1`, que pode rodar de novo.
9. **Tela.** `painel.html`, com `noindex`, fora do mapa do site. No menu, o
   item "Painel" só aparece para a sessão que abre. Sem permissão, a página
   mostra o aviso de página que não existe ("Página não encontrada.",
   "Confira o endereço.", "Ir para o início"). Sem permissão e com a marca
   do contrato 3 no aparelho (a conta já abriu o painel ali), a página
   mostra no lugar: "A permissão do painel dura 12 horas. Saia da conta e
   entre com Google de novo."
   Com permissão, quatro abas: **Resumo** (totais, lista de pesquisas, os 14
   dias), **Pesquisas** (escolhe a pesquisa; cartas por primeira escolha com
   barra; recorte por estado, cidade, idade ou gênero; duplas mais
   demoradas), **Grupos** (os grupos, "contra a corrente" e o cruzamento
   entre duas pesquisas) e **Pessoas** (busca; a linha abre a pessoa).
   Feita para o celular (360×640 e 390×844, sem rolar para o lado) e usável
   no computador. Barras em CSS, sem biblioteca de gráfico.
10. **Nada do que o painel lê fica guardado no aparelho.** O service worker
    não guarda `painel.html` com dados nem as respostas de `/api/panel/*`.
    A única coisa guardada é a marca do contrato 3.

## Regras

1. Nada destrutivo no banco e nada que o painel escreva além do registro de
   acesso.
2. O número do CPF não existe no banco; o código gerado a partir dele e o
   identificador da conta Google nunca saem nas rotas do painel.
3. O painel não muda nada do que o público vê: resultado somado, perfil,
   insights de quem cria.
4. Limite de pedidos nas rotas do painel, pelo mesmo mecanismo que o
   servidor já usa.
5. Nenhum e-mail de verdade, nome de pessoa real ou dado pessoal em teste,
   registro, captura ou documento. Nos testes, a conta que abre é
   `painel@example.test`.
6. Visual mínimo, o mesmo das outras telas; sem verde com dourado. Nenhum
   rótulo político para pessoa.
7. Compatibilidade: o aplicativo novo com o servidor de antes não mostra o
   item do menu e a página mostra o aviso de página que não existe; o
   servidor novo com o aplicativo de antes não muda nada.

## Escolhas do agente, para o Stefan rever

1. A permissão vale 12 horas depois da entrada com Google.
2. Os grupos são pela primeira escolha, mais a lista "contra a corrente";
   agrupamento por algoritmo fica para quando houver volume.
3. O nome é o que o servidor já guarda (o primeiro nome que o Google
   informa, e o nome do perfil, quando existe).
4. Sem exportar arquivo por enquanto.
5. Fica um registro de cada leitura do painel.
6. Recorte pequeno: quem está no aceite antigo só entra num recorte quando
   são pelo menos 5 com o mesmo valor.
7. O menu mostra "Painel" por uma marca no aparelho, sem consulta ao
   servidor; passadas as 12 horas, a página diz para sair e entrar de novo.
8. O painel conta a resposta do dono à própria pesquisa e mostra pesquisa
   apagada ou removida, com o estado.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- As suítes E2E em Chromium e WebKit, com a nova.
- `test:integration`, `test:photo-survey`, `test:registration`,
  `test:profile`, `test:social` e o novo `test:panel` em banco descartável.
  O do painel confere: a sessão de quem está na lista abre e a de quem não
  está não abre; e-mail não conferido não abre; passadas 12 horas não abre;
  lista vazia desliga quem já tinha sessão marcada; sem permissão as rotas
  respondem como rota que não existe; quem está no aceite antigo conta nos
  totais, não aparece em lista nem em grupo e não abre por identificador;
  cada leitura deixa uma linha no registro de acesso; a migração roda duas
  vezes sem mudar nada; nenhuma resposta traz e-mail, código do CPF ou
  identificador do Google.
- E2E cobre: sem permissão, o menu não tem "Painel" e a página mostra o
  aviso; com permissão, as quatro abas, o recorte por estado numa pesquisa,
  a pessoa aberta pela lista; 360×640 e 390×844 sem rolar para o lado.
- Capturas das quatro abas e da pessoa em 360×640 e 390×844, com dados de
  teste.

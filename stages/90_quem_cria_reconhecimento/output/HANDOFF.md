# HANDOFF — ICM 90 (#382) — Quem cria pesquisa: reconhecimento

Branch `icm-90-quem-cria-reconhecimento`, base `main` em `b666595`.
Decisão 0019. Sem migração: o banco não muda.

Nada está em commit. O código, os testes e este registro estão na árvore de
trabalho; quem coordena confere, junta o estágio 89 e envia.

## O que foi feito

- **Regras (`shared/social.js`):** `MILESTONES` (5, 10, 25, 50, 100, 250,
  500 e 1.000), `nextMilestone(people)`, `reachedMilestones(times)` e
  `creatorInsights(survey, people, { now, fromSuggestions })`. Esta última
  devolve o resultado de `insightsSummary`, sem mudar nada nele, mais
  `last24h`, `fromSuggestions` e `nextMilestone`. `insightsSummary` não
  mudou (só o comentário).
- **Perfil (`back/src/social-store.js`, `profileView`):** `counts.responses`
  no próprio perfil (`GET /api/social/me`) e no público
  (`GET /api/social/profiles/:handle`). É a soma, nas pesquisas criadas com
  estado `active`, das pessoas que responderam. Cada pessoa é a identidade
  (o jogador e os incorporados a ele) e conta uma vez por pesquisa; quem
  criou não conta (`responsesTo`). É a mesma conta de `people` nos insights
  de cada pesquisa. Perfil que não pode ser visto: `null`, como
  `counts.surveys`.
- **Atividade (`activity`):** item novo
  `{ kind: "milestone", actor: null, survey: { id, title }, at, count }`.
  Uma consulta numera os avisos `answer` de cada pesquisa pela hora
  (`row_number()`); os de número 5, 10, 25… viram item, com a hora desse
  aviso. Só pesquisa `active` da própria conta. O marco entra na lista pela
  hora e fica logo acima do aviso que completou o número. Nada é gravado, e
  os tipos de `social_events` não mudaram.
- **Insights (`surveyInsights`):** `last24h`, `fromSuggestions` e
  `nextMilestone`. `fromSuggestions` conta as pessoas diferentes (pela
  identidade) com toque em `survey_suggestion_taps` que levava a esta
  pesquisa, fora quem criou. O `superLikes` de cada foto do ranking já saía
  do servidor, das mesmas pessoas e das mesmas rodadas da ordem; nada mudou
  nele.
- **Telas (`app/src/social-view.js`, `app/src/social-page.js`,
  `app/src/social.css`):**
  - Perfil: "respostas" entre "pesquisas" e "seguidores", só quando o
    servidor manda o número e a pessoa tem pesquisa criada no ar
    (`profileResponses`). Para os outros, os três números de antes.
  - Atividade: "Sua pesquisa “título” chegou a N respostas.", com a ligação
    para a pesquisa e um sinal de linha que sobe no lugar da foto.
  - Página da própria pesquisa: embaixo dos dois números, "+N nas últimas
    24 horas", "N vieram pela faixa A seguir" e, a partir da primeira
    pessoa, "Faltam N para M respostas."; no ranking, "N superlikes" ao
    lado dos pontos.
  - Convite para compartilhar: a frase "Mande para quem você quer que
    responda." e o botão "Compartilhar", o único botão escuro da página.
    Aparece logo depois de publicar, embaixo do aviso "Pesquisa
    publicada…", e em toda visita de quem criou enquanto ninguém respondeu,
    no alto da página (`showShareInvite`). O aviso verde segue só logo
    depois de publicar. O que o botão compartilha é o link, como antes
    (`shareCreated` não mudou).
- **Aplicativo novo com o servidor de antes:** sem `counts.responses`, o
  perfil fica com três números; sem `last24h`, a página da pesquisa não
  mostra nenhuma linha nova nem superlike; não chega item `milestone`. O
  convite para compartilhar aparece: ele só usa a contagem de pessoas, que
  o servidor de antes já manda.
- **Servidor novo com o aplicativo de antes:** o aplicativo ignora os
  campos novos. O item `milestone` também é ignorado: no código da `main`
  (`b666595`), `activityLine` devolve nada para tipo que não conhece e a
  linha não é desenhada. Isso foi conferido por leitura, não por teste.

## Escolhas novas do agente

1. **Ordem dos números:** pesquisas, respostas, seguidores, seguindo.
2. **"0 respostas" aparece.** Quem tem pesquisa criada no ar e ainda não
   recebeu resposta vê o quarto número com zero.
3. **Quatro números na largura:** quatro colunas iguais, foto de 64 px (com
   três números ela segue com 76), rótulos em 11 px. Rótulo que não couber
   é cortado com reticências, sem empurrar a tela para o lado. Abaixo de
   360 px de largura os números descem para a linha de baixo da foto.
4. **Sinal do marco:** círculo escuro com uma linha que sobe, no lugar da
   foto de perfil. Sem cor nova.
5. **Singular:** "1 veio pela faixa A seguir" e "Falta 1 para M
   respostas."; "1 superlike".
6. **"Faltam N para M respostas." não aparece em pesquisa que a equipe
   tirou do ar.** Com zero pessoas ela também não aparece: ajuste 1 da
   coordenação, abaixo.
7. **O convite só aparece com a pesquisa no ar e o perfil ligado.** Com o
   perfil desligado ninguém abre o link, e a página já avisa isso.
8. **Um "Compartilhar" só por página.** Com o convite na tela, o botão do
   fim da página não aparece e o "Responder" fica claro. Sem o convite,
   tudo como antes: "Responder" escuro e "Compartilhar" no fim.
9. **"Ninguém respondeu" é a contagem dos insights**, que não conta quem
   criou: a resposta do dono à própria pesquisa não tira o convite. A
   página só conta zero quando a contagem veio do servidor. Enquanto ela
   carrega, ou se a leitura falha (a tela mostra zeros e um aviso de
   erro), a página fica como a de sempre e o convite só vale logo depois
   de publicar.
10. **A página da atividade não separa itens da mesma hora.** O marco e o
    aviso que o completou têm a mesma hora; se a página fechasse entre os
    dois, o segundo se perderia, porque a página seguinte começa antes
    dessa hora. Por isso uma página pode ter mais de 50 itens.
11. **O aplicativo só mostra superlike quando o servidor manda `last24h`.**
    O servidor de antes já mandava `superLikes`; sem essa regra, o
    aplicativo novo mostraria um número novo com o servidor de antes.
12. **`surveyInsights` aceita `{ now }`**, para os testes. A rota não passa
    nada, e vale o relógio do servidor.
13. **"Vieram pela faixa A seguir" conta quem tocou**, como o contrato 3
    escreve, mesmo que a pessoa não tenha respondido.

## Ajustes pedidos pela coordenação

A construção foi conferida e aceita com dois ajustes de tela, feitos depois
da primeira entrega:

1. **Linha do próximo marco com zero.** Com zero pessoas, "Faltam 5 para 5
   respostas." não aparece: o aviso de que o ranking aparece com 5 pessoas
   já diz isso. A linha só aparece a partir de 1 pessoa (`insightsCopy`,
   em `app/src/social-view.js`). O servidor segue mandando `nextMilestone`
   igual a 5 com zero pessoas; a regra é da tela.
2. **Convite enquanto ninguém respondeu.** Antes o convite sumia ao
   recarregar a página, junto do aviso. Agora ele aparece em toda visita
   de quem criou enquanto a pesquisa tiver zero respostas, e também logo
   depois de publicar; sempre com a pesquisa no ar e o perfil ligado. Com
   pelo menos uma resposta e fora do momento de publicar, a página fica
   como era: "Responder" principal e "Compartilhar" no fim.

Aceito como está, sem mudar: o marco sem marca de lido; o superlike só
quando o servidor manda `last24h`; o singular nos textos; a política de
voto fica para a junção com o estágio 89; `fromSuggestions` como está (a
coordenação registra o limite na decisão); nenhum índice novo.

## Diferenças para o contexto do estágio

1. **"Conta como não lido do mesmo jeito que eles" (contrato 2).** Não
   existe marca de lido na Atividade: nem no aplicativo, nem no servidor,
   nem no banco. O marco entra na lista como os outros avisos, e é só.
2. **`superLikes` (contrato 3).** O contrato diz que os insights "ganham"
   o campo. O servidor já mandava; o que é novo é a tela. Nada mudou no
   servidor para ele.
3. **Convite (contrato 4).** O contrato não fala de perfil desligado nem
   do "Responder", e põe o convite só na página aberta logo depois de
   criar. Ver as escolhas 7 a 9 e o ajuste 2 da coordenação.
4. **Textos (contrato 3).** O contrato dá os textos no plural. Ver as
   escolhas 5 e 6.
5. **Política de voto (escopo: "os documentos de `docs/` que listam o que
   o servidor mostra").** `docs/security/VOTE_ABUSE_POLICY.md` é esse
   documento, e o estágio 89 mexe nele. Não foi editado aqui. O texto
   pronto está na seção "Texto para a política de voto", abaixo, para
   entrar depois da junção com o número de versão certo. Sem ele, a seção
   da versão 14 fica errada em dois pontos: diz que o toque não muda os
   insights e que nenhuma rota lê a tabela dos toques.
6. **Porta 4190 (briefing).** O WebKit recusa a porta 4190 ("Not allowed
   to use restricted network port"), e o `fetch` do Node também ("bad
   port"), o que derruba `site-shell.mjs` e `photo-survey.mjs` no primeiro
   pedido. Um segundo `vite preview` na porta 4192 serviu o mesmo
   `app/dist`. Ver "Como foi conferido".
7. **Capturas.** A captura do perfil usa um perfil só com pesquisas
   criadas, sem pesquisa do site marcada: as capas das pesquisas do site
   são fotos de gente.
8. **Uma frase da decisão 0019 não bate com o código.** Ela diz que
   "respostas" é "a soma de contagens que a página de cada pesquisa já
   mostra". Quem lê essa contagem hoje é só quem criou, nos insights;
   nenhuma outra leitura diz quantas pessoas responderam uma pesquisa
   criada (o feed usa as respostas das últimas 24 horas só para ordenar, e
   tira o número antes de responder). Para quem visita o perfil, o número é
   novo. Num perfil com uma pesquisa criada só, "respostas" é o total
   dela. O código segue o contrato 1 e a escolha 1 do `CONTEXT.md`; a
   decisão não foi editada.

## Como foi conferido

Por quem construiu, em 05/12/2026, em macOS. Depois dos dois ajustes de tela
rodou de novo o que a coordenação pediu. O resto vale da rodada anterior,
feita antes dos ajustes, e está marcado.

Depois dos ajustes, com o código final:

- `npm run test:shared`: 228 de 228 (eram 224 na base).
- `npm test --prefix app`: 369 de 369 (eram 364). Dois testes mudaram; o
  total é o mesmo.
- `npm test --prefix back`: 419 de 419 (eram 415).
- Build: `VITE_GOOGLE_CLIENT_ID=e2e-client.apps.googleusercontent.com npm
  run build --prefix app`. Depois das suítes de navegador só mudou um
  comentário em `app/src/social.css`. O build refeito tem 496 dos 497
  arquivos byte a byte iguais aos que elas usaram (pelo `sha256` de cada
  um); o que muda é `version.json`, que leva a hora do build.
- Banco (`polimatch90_test`, PostgreSQL 16 local, porta 54380):
  `test:social` passou.
- E2E com a API simulada, contra `vite preview` na porta 4192:

  | Suíte        | Chromium | WebKit |
  | ------------ | -------- | ------ |
  | `social`     | 19       | 19     |
  | `photo-duel` | 35       | 35     |
  | `site-shell` | 69       | 69     |

  `social.mjs` tinha 15 cenários na base. Quatro são novos (os que têm "ICM
  90" no nome) e quatro mudaram: "criar…", "quem criou responde a própria
  pesquisa…", "perfil: cabeçalho…" e "tudo cabe em 360×640 e 320×568…".

Só antes dos ajustes (os ajustes mexeram só nas telas sociais):

- Banco criado de novo, na ordem: `test:integration`, `test:photo-survey`,
  `test:registration`, `test:profile`, `test:social`. Os cinco passaram.
- E2E: `photo-survey`, 46 no Chromium e 46 no WebKit (porta 4192);
  `client-error-report` passou no Chromium (porta 4190) e no WebKit (porta
  4192). Naquela rodada `social` (19), `photo-duel` (35) e `site-shell` (69)
  também passaram nos dois navegadores.

O que cada parte confere:

- **Smoke social (`back/scripts/social-smoke.mjs`), num PostgreSQL de
  verdade:** "respostas" começa em zero; a resposta de quem criou não
  conta; com 4 pessoas não há marco nem superlike; a quinta pessoa gera o
  marco, com a hora dela, logo acima do aviso dela, e só na Atividade de
  quem criou; o ranking é a soma das cinco primeiras pessoas, e a sexta
  pessoa e uma rodada a mais não mudam o ranking nem os superlikes;
  "respostas" igual à soma de `people` dos insights, para a própria pessoa,
  para outra conta e para visitante; três marcos na ordem certa, e a página
  seguinte pelo `before`; `fromSuggestions` com toque repetido, com quem
  tocou e não respondeu, sem quem criou e com jogador incorporado;
  `last24h` no limite exato das 24 horas; os insights, os números do perfil
  e os marcos não trazem conta, jogador, nome de perfil nem tempo de
  decisão de quem respondeu; pesquisa apagada e pesquisa tirada do ar saem
  de "respostas" e dos marcos. A contagem e o resumo
  (`md5`) de todas as tabelas ficam iguais antes e depois de duas rodadas
  de todas as leituras.
- **Erros postos de propósito no store, um por vez:** contar quem criou;
  marco sem olhar se a pesquisa está no ar; toques sem contar pessoas
  diferentes; pesquisa tirada do ar em "respostas". O smoke falhou nos
  quatro. O store voltou ao que era, conferido byte a byte.
- **Unidade:** as regras puras (marcos, `creatorInsights`, o limite das 24
  horas, superlike só dentro do bloco e do corte); o store com banco de
  mentira (o marco acima do aviso que o completou, a página que não separa
  itens da mesma hora, os insights só com `SELECT`, 404 para outra conta
  antes de ler pessoas e toques); o esquema preso (as mesmas 6 tabelas, 9
  índices e 3 `ALTER`, o `CHECK` dos tipos de aviso igual); as telas
  (três e quatro números, a linha do marco, as linhas novas, o servidor de
  antes).
- **E2E:** o perfil com quatro números (o próprio e o público), com três
  (quem não criou, perfil fechado, servidor de antes); o marco na
  Atividade, com "Ver mais" e o toque que abre a pesquisa, e nenhum marco
  com 4 respostas; a página de quem criou com as linhas novas e os
  superlikes, sem "Faltam" na pesquisa tirada do ar e sem nada novo com o
  servidor de antes; o convite logo depois de publicar, com o link
  compartilhado e sem a linha de quanto falta para o marco; o convite que
  continua, sem o aviso verde, depois de recarregar com zero respostas, e
  depois de quem criou responder a própria pesquisa; a página de sempre com
  uma resposta, com "Faltam 4 para 5 respostas."; nenhum convite com o
  perfil desligado, com a pesquisa fora do ar e quando a leitura dos
  insights falha. Em 360×640 e 390×844 nada rola para o lado. O roteiro
  escuta todos os pedidos do navegador e confere que nenhum foi para
  `polimatch.com.br`.
- **Largura dos quatro números:** em 360×640 e 390×844 o roteiro confere
  que nenhum rótulo é cortado, com a fonte do aparelho e com Verdana, nos
  dois navegadores. Em 320×568 o cenário "tudo cabe…" confere que nada rola
  para o lado. Uma rodada fora do repositório, com 320×568 e 359×640
  acrescentados ao mesmo cenário, deu os rótulos inteiros nas quatro
  larguras, nos dois navegadores.
- **Capturas**, com dados de teste, fora do repositório: perfil, Atividade
  com marco, página logo depois de publicar, página sem respostas depois de
  recarregar e página com respostas, em 360×640 e 390×844 (Chromium).

## Texto para a política de voto

Para `docs/security/VOTE_ABUSE_POLICY.md`, depois da junção com o estágio
89. Falta o número da versão no título e na linha de status, e a issue #382
na lista da linha de status.

> ## Reconhecimento de quem cria (versão N)
>
> A versão N mostra a quem cria pesquisa o que acontece com ela ([ICM 90]
> #382, decisão 0019). É só leitura: nada novo é gravado, o banco não muda
> e nenhuma regra de voto, ponto, ordem ou feed muda.
>
> - **Perfil (muda a versão 8).** O perfil ganha `counts.responses`: nas
>   pesquisas criadas que estão no ar, as pessoas que responderam, somadas.
>   Cada pessoa conta uma vez por pesquisa, e quem criou não conta. Perfil
>   que não pode ser visto: `null`, como o número de pesquisas. O número é
>   público no perfil que pode ser visto.
> - **Atividade.** Quando uma pesquisa criada chega a 5, 10, 25, 50, 100,
>   250, 500 ou 1.000 avisos de resposta, quem criou vê um item `milestone`
>   com o número e a hora do aviso que o completou. O item é montado na
>   leitura; pesquisa apagada ou tirada do ar não gera marco.
> - **Insights (muda as versões 8 e 14).** Quem criou vê três contagens de
>   pessoas a mais, sem escolha de ninguém: `last24h` (a primeira resposta
>   nas últimas 24 horas), `fromSuggestions` (as pessoas diferentes que
>   tocaram numa sugestão da faixa "A seguir" que levava a esta pesquisa,
>   fora quem criou) e `nextMilestone`. A leitura dos insights passa a ler
>   a tabela `survey_suggestion_taps`, só para essa contagem; a versão 14
>   dizia que nenhuma rota lia a tabela e que o toque não mudava os
>   insights.
> - **Superlike.** O `superLikes` de cada foto do ranking é o das mesmas
>   pessoas e das mesmas rodadas da ordem (os blocos de 5 e o corte): com
>   menos de 5 pessoas não há ranking nem superlike, e comparar duas
>   leituras não isola ninguém. O servidor já o mandava; agora a tela
>   mostra.
> - **Limite conhecido.** Quem criou vê na Atividade quem respondeu, com
>   nome de perfil e hora. Lendo `fromSuggestions` antes e depois de um
>   aviso, pode supor que aquela pessoa chegou pela faixa. Não é escolha de
>   foto, mas é um dado de caminho de uma pessoa.
> - O smoke `back/scripts/social-smoke.mjs` prova num PostgreSQL de
>   verdade: o número "respostas" sem a resposta de quem criou e sem
>   pesquisa apagada ou tirada do ar; o marco quando a quinta pessoa
>   responde, com a hora dela, e não antes; `last24h`, `fromSuggestions` e
>   `nextMilestone`; superlike só dentro dos blocos de 5; e todas as
>   tabelas iguais antes e depois das leituras.

## Revisão independente

Não foi feita. Quem construiu não revisa o próprio trabalho; a revisão fica
com a coordenação.

## Limites conhecidos

- **O marco conta avisos; os outros números contam pessoas.** O marco sai
  dos avisos `answer` (um por conta por pesquisa); "N pessoas responderam",
  "respostas" e "Faltam N" saem das tabelas de resposta, pela identidade.
  Em geral batem. Se um aviso faltar ou sobrar (uma conta apagada, por
  exemplo), o marco pode chegar numa hora diferente da que a contagem da
  página sugere. A decisão 0019 aceita que o marco mude ou suma.
- **"Vieram pela faixa A seguir" e quem respondeu.** Ver o limite no texto
  da política, acima. A coordenação aceitou o número como está e registra
  o limite na decisão.
- **`fromSuggestions` lê `survey_suggestion_taps` por `to_survey_id`, sem
  índice.** O índice que existe é por `(player_id, tapped_at)`, e o
  contrato 5 proíbe índice novo. Cada abertura dos insights percorre a
  tabela inteira. Hoje ela é pequena. Aceito pela coordenação.
- **A consulta dos marcos numera todos os avisos `answer` da conta** a cada
  leitura da Atividade, não só os da página. O índice por destinatário
  ajuda a achá-los.
- **Uma página da Atividade pode passar de 50 itens** (escolha 10).
- **A paginação da Atividade é pela hora do último item**, em
  milissegundos, e cada consulta traz no máximo 50 linhas. Itens com
  exatamente a mesma hora que ficarem além desse limite podem não aparecer.
  Isso já era assim e não mudou.
- **Enquanto a contagem carrega, a página aparece como a de sempre**
  (escolha 9). Numa pesquisa sem respostas, o convite entra quando a
  contagem chega: o "Responder" passa de escuro a claro e o resto da página
  desce.
- **Com 1 a 4 pessoas, o que falta aparece duas vezes**: na linha "Faltam
  N para 5 respostas." e no aviso do ranking, que já dizia "(faltam N)".
- **Se a leitura do perfil falha, a página não sabe se ele está desligado**
  e mostra o convite. A regra já era essa logo depois de publicar.
- **Com fonte mais larga, o rótulo pode ser cortado.** Em 320, 359, 360 e
  390 px de largura os quatro rótulos saíram inteiros, com a fonte do
  aparelho e com uma fonte mais larga posta pelo teste (Verdana). Com fonte
  ainda mais larga, o rótulo ganha reticências e a tela não rola para o
  lado.

## Não conferido

- Celular de verdade.
- O botão real do Google; nenhum pedido foi feito à produção.
- O E2E no Linux do CI, onde a letra é outra: só rodou em macOS. A fonte
  larga do teste é uma aproximação.
- O servidor de antes de verdade: no E2E ele é simulado (sem os campos
  novos). O aplicativo de antes com o servidor novo foi conferido por
  leitura do código da `main`.
- A folha de compartilhar do aparelho: o teste troca `navigator.share` por
  um espião e confere o que foi mandado.
- A junção com o estágio 89. Este estágio não toca em nenhum dos arquivos
  que o briefing lista para ele.
- `test:abuse`, `test:resilience` e os demais smokes do CI.
- Leitor de tela de verdade.
- O tempo das consultas novas com muitos dados.

## Ordem de publicação

API antes do app. Com a API nova e o app de antes, nada muda para a pessoa.
Com o app novo, entram o quarto número, o marco, as linhas novas e o
convite.

## Depende do Stefan

- Testar no celular: criar uma pesquisa, ver o convite, compartilhar; abrir
  o perfil com os quatro números; ver um marco na Atividade.
- Rever as escolhas 1 a 13, em especial os textos e o "0 respostas" no
  perfil.

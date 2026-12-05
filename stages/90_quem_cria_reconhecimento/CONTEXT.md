# ICM 90 — Quem cria pesquisa: reconhecimento — #382

Base: a `main` em `b666595` (estágios 88 e 91). O estágio 89 (painel
interno) entra na `main` em paralelo; quem coordena junta antes do PR.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0010 (modo protótipo), 0011,
0013 (quem criou responde a própria), 0016 (sugestões embaixo do duelo) e a
nova (0019), o levantamento das cinco frentes em
`stages/86_tempo_e_aviso_do_duelo/CONTEXT.md` e os HANDOFFs dos estágios 80,
81, 84 e 87.

## Objetivo

Frente 5 das cinco pedidas pelo Stefan em 04/12/2026: quem cria pesquisa.
Ele perguntou como quem cria se sente engajado e motivado a criar mais. À
pergunta do que quem cria ganha, respondeu: "Recompensa também" (além de
reconhecimento).

Este estágio é o reconhecimento: quem cria passa a ver que a pesquisa dele
anda. O que vai além disso é conversa à parte com ele e não entra no
repositório.

## O que existe hoje (conferido no código em 05/12/2026)

- Depois de criar, a pessoa cai na página da própria pesquisa (`?c=<id>`),
  com o aviso "Pesquisa publicada…", os botões "Responder", "Fixar no
  perfil" e, no fim da página, "Compartilhar" (só o link).
- A página mostra "N pessoas responderam", "N rodadas" e a ordem das fotos
  em blocos de 5 pessoas (`insightsSummary`, em `shared/social.js`).
- Na aba Atividade chega "@x respondeu a 'título'": um aviso por pessoa por
  pesquisa (`social_events`, tipo `answer`).
- O perfil mostra pesquisas, seguidores e seguindo.
- Não existe: total de respostas recebidas, marco, resumo do movimento.
- O servidor já guarda e nenhuma tela usa: os superlikes de cada lote, os
  toques na faixa "A seguir" que levaram a cada pesquisa
  (`survey_suggestion_taps`) e a hora de cada resposta.

## Escopo

- `shared/social.js`: os marcos e os campos novos dos insights (puro).
- `back/src/social-store.js`: as leituras novas (perfil, atividade,
  insights).
- App: `app/src/social-page.js`, `app/src/social-view.js` e o que for
  preciso das telas sociais.
- Testes de unidade, o smoke `test:social` e o roteiro `app/e2e/social.mjs`.
- Registro: decisão 0019 e os documentos de `docs/` que listam o que o
  servidor mostra, se houver.

## Fora de escopo

- Selo, nível, ranking de criadores, resumo por e-mail ou aviso fora do
  site.
- Imagem para compartilhar a pesquisa criada (segue o link).
- Qualquer recompensa.
- Qualquer mudança no banco.
- O `AGENTS.md` (quem coordena edita depois de juntar o estágio 89).

## Contratos

1. **"respostas" no perfil.** A leitura do perfil (o próprio e o público)
   ganha `counts.responses`: a soma, nas pesquisas criadas pela pessoa que
   estão no ar (apagada ou removida não conta), das pessoas que responderam
   (cada pessoa conta uma vez por pesquisa; a resposta do dono não conta).
   Segue a mesma regra de visibilidade de `counts.surveys` (perfil que não
   pode ser visto: `null`). Na tela, o número "respostas" aparece só para
   quem tem pelo menos uma pesquisa criada no ar; para os outros o perfil
   fica com os três números de hoje.
2. **Marcos na Atividade.** Marcos: 5, 10, 25, 50, 100, 250, 500 e 1.000
   pessoas. Quando uma pesquisa criada pela pessoa chega a um marco, a
   Atividade dela mostra: "Sua pesquisa “título” chegou a N respostas.",
   com a ligação para a pesquisa. O marco é montado na leitura, a partir
   dos avisos de resposta que já existem (`answer`, um por pessoa por
   pesquisa), com a hora do aviso que completou o número; nada novo é
   gravado. Ele entra na lista pela hora, junto dos outros avisos (a
   Atividade não tem marca de lido). Pesquisa apagada ou removida não gera
   marco.
3. **A página da própria pesquisa conta mais.** Os insights (só o dono lê)
   ganham:
   - `last24h`: as pessoas cuja primeira resposta foi nas últimas 24 horas.
     Na tela, quando é mais que zero: "+N nas últimas 24 horas".
   - `fromSuggestions`: as pessoas diferentes que tocaram numa sugestão da
     faixa "A seguir" que levava a esta pesquisa (o dono não conta). Na
     tela, quando é mais que zero: "N vieram pela faixa A seguir".
   - `nextMilestone`: o próximo marco, ou nada depois de 1.000. Na tela, a
     partir de 1 pessoa: "Faltam N para M respostas." (com zero, o aviso de
     que a ordem aparece com 5 pessoas já diz isso).
   - `superLikes` em cada foto da ordem: o servidor já mandava, das mesmas
     pessoas e das mesmas rodadas que entram na ordem (os blocos de 5 e o
     corte de `insightsSummary`). A tela passa a mostrar, quando é mais que
     zero, ao lado dos pontos. Com menos de 5 pessoas não há ordem nem
     superlike.
   Os três primeiros são contagem de pessoas, sem escolha de ninguém. Os
   textos vão no singular quando o número é 1.
4. **Convite para compartilhar.** Logo depois de criar (a página do aviso
   "Pesquisa publicada…") e em toda visita do dono enquanto ninguém
   respondeu, o botão "Compartilhar" fica em cima, como ação principal, com
   a frase "Mande para quem você quer que responda." Só com a pesquisa no
   ar e o perfil ligado. O que é compartilhado continua sendo o link. Com
   pelo menos uma resposta, fora do momento de publicar, a página fica como
   era: "Responder" em cima e "Compartilhar" no fim.
5. **Sem banco novo.** Nenhuma tabela, coluna, índice ou mudança de regra
   de coluna. Só leituras novas.
6. **O que não muda.** Os insights seguem sem nome de quem respondeu e em
   blocos de 5; comparar duas leituras nunca isola as escolhas de uma
   pessoa; o feed e a ordem dele; a resposta do dono fora da conta
   (decisão 0013).
7. **Compatibilidade.** O aplicativo novo com o servidor de antes não
   mostra os números novos e não quebra; o servidor novo com o aplicativo
   de antes não muda nada.

## Regras

1. Nada destrutivo e nada novo gravado.
2. Nenhuma leitura nova mostra a escolha de uma pessoa, nem deixa isolar
   uma pessoa comparando duas leituras.
3. Nenhum e-mail de verdade, nome de pessoa real ou dado pessoal em teste,
   registro, captura ou documento.
4. Visual mínimo, o mesmo das outras telas; sem verde com dourado. Nenhum
   rótulo político para pessoa.
5. As telas cabem em 360×640 e 390×844 sem rolar para o lado, com os
   quatro números no perfil.

## Escolhas do agente, para o Stefan rever

1. O número "respostas" aparece também no perfil público, só de quem tem
   pesquisa criada no ar.
2. Os marcos: 5, 10, 25, 50, 100, 250, 500 e 1.000.
3. Sem selo nem ranking por enquanto: o reconhecimento é o número, o marco
   e a página que conta mais.
4. Os textos de tela desta lista.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- As suítes E2E em Chromium e WebKit.
- `test:integration`, `test:photo-survey`, `test:registration`,
  `test:profile`, `test:social` em banco descartável. O social confere: o
  número "respostas" (sem a resposta do dono, sem pesquisa apagada); o
  marco aparece na Atividade do dono quando a quinta pessoa responde, com
  a hora dela, e não antes; `last24h`, `fromSuggestions`, `nextMilestone`;
  superlike só dentro dos blocos de 5; nada novo gravado (as tabelas ficam
  com as mesmas linhas depois das leituras).
- E2E cobre: o perfil com os quatro números e o de quem não criou com
  três; o marco na Atividade; a página do dono com as linhas novas; o
  "Compartilhar" junto do aviso logo depois de publicar; 360×640 e 390×844
  sem rolar para o lado.
- Capturas do perfil, da Atividade com marco e da página da própria
  pesquisa (logo depois de publicar e numa visita com respostas) em
  360×640 e 390×844, com dados de teste.

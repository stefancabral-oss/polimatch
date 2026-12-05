# HANDOFF — ICM 91 (#378) — Pesquisa de looks

Base: `main` em 76dd547. Branch: `icm-91-pesquisa-de-looks`. Modo protótipo
(decisão 0010): autoria e licença das fotos não foram conferidas. Sobre como
as fotos foram feitas, vale o que os próprios arquivos declaram (ver "Fotos
feitas com IA", abaixo).
Em 05/12/2026 nada disto estava em commit: o agente que construiu deixou
tudo como mudança solta na árvore de trabalho, para a coordenação rever.

## O que foi feito

- **Pesquisa nova** em `shared/photo-survey.js`, no fim da lista: `looks-01`,
  assunto "Looks", pergunta "Qual look você prefere?", observação "Fotos
  feitas com IA.", sem `people`, 12 cartas (`LOOKS_CARD_IDS`), sorteio de 12,
  duelo de duas fotos. Todo mundo vê as 12; cada lote tem 6 duelos; a ordem
  inteira tem 66 duplas.
- **12 cartas de foto inteira**, feitas por
  `node scripts/build-look-cards.mjs` (a partir de `app/`), das fotos em
  `output/sources/`. A foto de 1086×1448 é cortada só nas laterais, ao centro
  (25,86 px de cada lado), e redimensionada. Sem moldura, sem nome, sem texto
  e sem marca em cima. O roteiro confere o hash e o tamanho de cada foto
  contra `output/sources.json` antes de montar, confere se o arquivo traz ou
  não o bloco de credenciais de conteúdo que a lista registra, e para se a
  ordem das cartas for diferente da de `LOOKS_CARD_IDS`.
- **Arquivos**: um desenho de origem por carta em `output/masters/` (SVG de
  1060×1484 que aponta para a foto, com o nome da carta no `<title>` e, no
  `<desc>`, "Foto feita com IA" e o hash da foto); `output/manifest.json`;
  24 WebP em `app/public/chromas/looks/` (530×742 e 1060×1484), com o código
  da carta e o começo do hash do desenho de origem no nome; a folha
  `references/cartas-looks.jpg`.
- **Catálogo**: as 12 entram em `app/src/clothes-cards.json`, depois das 16
  de roupas, com `edition: "looks-v1"` e `aiAssisted: true`, sem
  `drawnByCode`. As 16 de antes ficaram iguais, byte a byte.
- **Lista de origem** (`output/sources.json`): cada entrada ganhou
  `contentCredentials` (verdadeiro em 11, falso em `look-franjas`) e, nas 11,
  `declaredSourceType: "trainedAlgorithmicMedia"`. Os outros campos e as
  fotos não mudaram.
- **Manifesto**: cada carta com `aiAssisted: true`, com os dois campos acima
  dentro de `source`, e com a linha `tool` dizendo como a imagem foi feita,
  pelo que o arquivo declara, e o que foi feito com ela aqui.
- **Nenhuma tela, rota ou tabela mudou.** A capa, o menu, o feed, a faixa
  "A seguir", a entrada, o duelo, o resultado, o perfil e o compartilhar já
  leem `shared/` e o catálogo.
- **Testes**: `app/src/look-cards.test.js` prende a pesquisa (com a
  observação), o catálogo e o manifesto (com `aiAssisted`), a lista de
  origem, as fotos de origem, os desenhos de origem e os arquivos publicados
  (código, nome, hash, tamanho, proporção). Ele abre cada PNG e confere que
  as 11 fotos marcadas trazem o bloco de credenciais (trecho `caBX`) com a
  declaração de imagem gerada por IA, e que a de franjas não traz marca
  nenhuma de C2PA. Os testes e os roteiros que contavam seis pesquisas
  contam sete. O teste das roupas olha só a edição `roupas-demo-v1` e
  confere que ela segue sendo as 16 primeiras do catálogo.
- **Roteiros de navegador**: em `site-shell.mjs`, a capa, o menu e o feed com
  a sétima pesquisa, a entrada da pesquisa de looks (com a observação, sem
  link de créditos), e a API de antes (sem a de looks). Em `photo-duel.mjs`,
  um cenário novo: a entrada com a observação, o duelo com duas fotos
  inteiras, seis duelos por lote e o resultado com o nome da roupa, em
  360×640 e 390×844.
- **Smoke de banco**: `back/scripts/photo-survey-smoke.mjs` ganhou um bloco
  da pesquisa de looks (a observação, sorteio de 12 em 6 duelos, resposta
  forjada recusada, lotes até as 66 duplas, ordem final, nenhuma migração
  nova).
- **Correção do smoke que falhava de vez em quando.** No mesmo arquivo, no
  bloco do tempo de decisão (ICM 86), as rodadas pares do duelo mandam de
  propósito um tempo torto e o smoke espera que nada seja gravado. Um dos
  tempos tortos era `[700]`, uma lista "de tamanho errado" que saía válida
  quando a rodada tinha um duelo só. Agora a lista tem um tempo a mais que o
  maior lote possível (9, para lotes de 1 a 8 duelos): não serve para lote
  nenhum. É uma linha, mais o comentário. A regra do servidor não mudou.
- **CI**: `stages/91_pesquisa_de_looks/output/**` no filtro de design.
- **`CREDITS.md`**: seção "Cartas de looks — estágio 91", com o que se sabe
  e o que não foi validado.
- **`app/scripts/build-clothes-cards.mjs`** (estágio 73): passou a guardar
  as cartas de outra edição ao reescrever o catálogo. Antes ele gravava só as
  16 dele, e rodar de novo apagaria as de looks.

## Fotos feitas com IA

O que os arquivos declaram:

- Onze das doze fotos em `output/sources/` trazem, dentro do próprio arquivo,
  um bloco de credenciais de conteúdo no padrão C2PA ("Content Credentials"),
  de 21 a 24 KB (trecho `caBX` do PNG). O bloco declara a imagem como criada
  por IA (`digitalSourceType` com o valor `trainedAlgorithmicMedia`), nomeia
  a ferramenta de geração de imagem da OpenAI (ChatGPT) e traz a data de
  05/12/2026.
- `look-franjas.png` não traz bloco nenhum. É da mesma série: o mesmo tipo
  de foto e de fundo, o mesmo tamanho, enviada junto com as outras.
- A assinatura do bloco não foi validada: não havia ferramenta para isso na
  máquina e nada foi baixado. O que está registrado é o que os arquivos
  declaram.

O que isso mudou, pela regra do `CREDITS.md` ("Chromas e artes editadas":
arte gerada com IA é informada na interface e no manifesto):

- A pesquisa leva a observação "Fotos feitas com IA.".
- O catálogo e o manifesto marcam as 12 cartas com `aiAssisted: true`.
- A linha `tool` do manifesto diz, nas 11, "imagem gerada por IA (é o que
  declaram as credenciais de conteúdo embutidas no arquivo; a assinatura não
  foi validada)". Na de franjas diz "imagem tratada como gerada por IA: este
  arquivo não traz credenciais de conteúdo, e é da mesma série das outras
  11".
- O desenho de origem de cada carta diz "Foto feita com IA". Com isso o hash
  do desenho mudou e os 24 arquivos publicados trocaram de nome. Os bytes
  deles são os mesmos de antes, e a folha de conferência saiu igual.
- A lista de origem diz, arquivo por arquivo, se o bloco existe.
- As cartas publicadas (WebP) não carregam o bloco. As fotos em
  `output/sources/` carregam, e o repositório é público.

Onde a observação aparece: só na entrada da pesquisa, abaixo de "Leva menos
de um minuto.", acima das três cartas e do botão, sem rolar, em 360×640 e em
390×844. Não leva o link "Ver os créditos" (a página de créditos é das
fotografias licenciadas). É o mesmo lugar da observação das outras
pesquisas. A entrada aparece para quem abre a pesquisa pela primeira vez no
aparelho, com ou sem conta, venha da capa, do menu, do feed, da faixa "A
seguir" ou da folha "Trocar" (todos são links para `./?p=looks-01`).

Onde ela não aparece: no duelo, no resultado, na capa, no menu, no cartão do
feed, no perfil e na imagem do compartilhar. Quem já começou a pesquisa
naquele aparelho volta direto ao duelo, sem passar de novo pela entrada.
Mostrar a observação em outra tela é mudança de tela, fora deste estágio.

## O que as telas mostram

Conferido no navegador, com API simulada, em 360×640 e 390×844:

- Capa e menu: "Qual look você prefere?", "Looks · 12 cartas", no fim.
- Feed de quem entrou: o cartão "Looks", com três cartas da própria pesquisa.
- Entrada: "LOOKS · 12 CARTAS", a pergunta, "Leva menos de um minuto.",
  "Fotos feitas com IA.", três cartas da pesquisa e o botão. Sem link de
  créditos.
- Duelo: duas fotos inteiras, lado a lado, "Duelo 1 de 6".
- Resultado: o nome da roupa no título e na lista ("Casaco e botas",
  "Couro preto"…), com a foto ao lado.

Nenhuma tela dessa pesquisa diz "demonstração", "crédito" ou "licença".

## Escolhas do agente, para o Stefan rever

As do contexto do estágio (nome e pergunta; os 12 nomes; a pesquisa no fim;
carta de foto inteira; a observação; o nome da roupa fora do duelo) e mais
estas, da construção:

1. **Qualidade do WebP: 90**, a mesma do estágio 73. Os arquivos de 530 px
   têm de 23 a 52 KB; os de 1060 px, de 58 a 149 KB.
2. **No duelo o nome da roupa não aparece escrito.** A carta não tem placa
   de nome, e a tela do duelo não escreve nome embaixo da foto (nas outras
   pesquisas o nome está desenhado na carta). O leitor de tela lê "Escolher
   Longo preto". O nome aparece no resultado, no feed e no perfil. Pôr o
   nome embaixo da foto no duelo é mudança de tela, fora deste estágio.
3. **A faixa "A seguir" corta em seis.** Com sete pesquisas no site, a de
   looks, que é a última, fica de fora quando o feed da pessoa traz algum
   item na frente, e no duelo de uma pesquisa criada. Dentro de uma pesquisa
   do site e sem item do feed, as outras seis cabem.
4. **"Looks" e "Roupas" não são tratadas como o mesmo assunto** na ordem da
   folha "Trocar" e da faixa. Juntar as duas pedia mexer na regra de ordem e
   em dois roteiros de navegador; não foi feito.
5. **Folha de conferência** montada com os arquivos de 530 px publicados, com
   o nome e o código embaixo de cada carta.
6. **Manifesto com campos a mais** que o do estágio 73: a foto de origem
   (arquivo, hash, bytes, tamanho, dia em que chegou, se traz as credenciais
   de conteúdo e o que elas declaram), o corte e o que foi mudado.
7. **A linha `tool` da carta de franjas é outra.** A coordenação pediu uma
   linha só, que cita as credenciais embutidas no arquivo. A foto de franjas
   não tem credenciais: a linha dela diz isso, e que a foto entra como as
   outras por ser da mesma série.
8. **A observação só na entrada**, que é onde as outras pesquisas mostram a
   delas. Ver "Fotos feitas com IA", acima.

## Diferenças para o contexto do estágio

- O contrato 6 pede que a arte feita com IA seja informada na interface. É
  informada na entrada da pesquisa, e só nela (escolha 8).
- O contrato 7 diz que a faixa "A seguir" lê `shared/`. Lê, mas corta em
  seis (escolha 3; o contexto já registra isso em "Limites conhecidos").
- As capturas das telas ficaram fora do repositório, como no estágio 87.

## O que não foi conferido

- A assinatura do bloco de credenciais de conteúdo. Sem ela, o que as 11
  fotos dizem sobre como foram feitas é uma declaração não validada.
- A foto de franjas: não traz bloco. Entra como feita com IA por ser da
  mesma série, não por declaração do arquivo.
- Autoria, licença e termos de uso das imagens, e direito de imagem (modo
  protótipo).
- Celular de verdade, botão real do Google e leitor de tela de verdade.
- Produção: nenhum pedido foi feito ao site nem à API no ar.
- As imagens Docker do CI e os roteiros de navegador no Linux do CI.
- A API de antes de verdade: o caso "app novo com API de antes" é simulado
  no roteiro de navegador.
- Os nomes das cartas contra as fotos: conferidos só a olho, na folha
  `references/cartas-looks.jpg`.

## Riscos

- **Ordem de publicação.** O menu e as caixas do "Meu perfil" leem
  `shared/`. Se o app for ao ar antes da API, o menu oferece a pesquisa de
  looks, o endereço dela diz "Esta pesquisa não está disponível.", e a API de
  antes recusa gravar o perfil com ela marcada. A capa e o feed só mostram o
  que a API conhece. Publique a API antes, ou as duas juntas.
- **O repositório cresce cerca de 25 MB**: 23,2 MB das 12 fotos de origem em
  PNG e 1,6 MB dos 24 WebP publicados.
- **As cartas dependem da máquina que as monta.** Os arquivos gravados
  saíram do Chromium headless shell 1187 e do cwebp 1.6.0. Em outra versão os
  bytes podem mudar; o teste confere os hashes gravados, não refaz as cartas.
- **`build-clothes-cards.mjs` não foi rodado na árvore de trabalho** depois
  da mudança, para não regravar as cartas de roupas. A mudança foi conferida
  numa cópia separada (ver `verification.json`).

## Testes executados

Com o código final, em 05/12/2026, em macOS, pelo agente que construiu. Os
comandos e os números estão em `verification.json`.

- `npm run test:shared`: 198 de 198, e a taxonomia do catálogo.
- `npm test --prefix app`: 336 de 336.
- `npm test --prefix back`: 389 de 389.
- `npm run editorial:verify --prefix back`: passou.
  `npm run test:card-art-pilot-contract --prefix app`: 64 de 64.
- Build do app, com as conferências dele (assets editoriais, retratos, piloto
  fora do pacote, prévia de compartilhamento e referências públicas).
- Roteiros de navegador contra o build local em `127.0.0.1:4191`, com API
  simulada, em Chromium e em WebKit: `photo-duel` 27, `social` 14,
  `photo-survey` 46, `site-shell` 68 e `client-error-report`. Todos
  passaram nos dois.
- Smokes de banco num PostgreSQL 16 descartável (banco `polimatch91_test`,
  criado de novo antes da sequência): `test:integration`,
  `test:photo-survey`, `test:registration`, `test:profile` e `test:social`.
  Todos aprovados.

**O smoke que falhava de vez em quando.** Antes da correção,
`test:photo-survey` falhou 2 vezes em 14 execuções, em "tempo da rodada 10".
Depois dela, rodou 200 vezes seguidas, cada uma num banco criado de novo, e
passou nas 200. Em 8 dessas 200 a rodada 10 do duelo teve um duelo só, que é
o caso que antes falhava: nas 8 nada foi gravado, e o smoke passou. Fora do
banco, a regra foi conferida para todo tamanho de lote, de 1 a 8 duelos: a
lista nova nunca é aceita; a de antes era aceita no lote de um duelo.

## Gate humano

Merge e publicação seguem a autorização permanente de 03/12/2026, depois do
CI verde. Ficam com o Stefan: as escolhas acima e o teste no celular.

# HANDOFF — ICM 78, pesquisas novas de Política e Famosos (#357)

Base: `main` em 40380e3. Branch: `icm/78-novas-listas`. Modo protótipo
(decisão do Stefan, 02/12/2026): sem conferência de licença na origem, sem
questão jurídica, sem download novo.

## O que foi feito

- **Duas pesquisas novas** em `shared/photo-survey.js`, no fim da lista:
  `politica-2026-03` ("Política 2026", "De quem você gosta mais?") e
  `famosos-02` ("Famosos 2026", "Quem você mais curte?"). 20 cartas cada,
  sorteio de 16, telas de 4, `people: true`, observação "Fotos de licença
  livre." com o link dos créditos.
- **40 cartas** (`p26-*` e `f26-*`) feitas por
  `node app/scripts/build-celebrity-cards.mjs 78`, a partir das fotos já
  baixadas em 01/12/2026 (`output/sources/`, 21 MB, e `output/sources.json`).
  Publicadas em `app/public/chromas/listas-78/` (80 WebP, 6,7 MB) e no
  catálogo `app/src/celebrity-cards.json`, depois das 20 do estágio 74, que
  não mudaram.
- **As cinco do estágio 74** (Anitta, Ivete Sangalo, Luísa Sonza, Gusttavo
  Lima, Alok) entram em Famosos 2026 com a mesma foto, o mesmo enquadramento e
  o mesmo crédito, mas com código novo (`f26-`) e moldura colorida. As cartas
  de `famosos-01` ficam como estavam.
- **Moldura colorida** (pedido de 02/12/2026): dez mesclas de duas cores; a
  cor sai do hash do código da carta, nunca da pessoa; cada mescla duas vezes
  por pesquisa; nenhuma carta repete a cor da anterior na ordem do catálogo.
  A placa do nome é clara em todas. Grade conferida em
  `references/telas-78.jpg`.
- **Créditos**: `app/creditos.html` passa a ter uma seção por pesquisa com
  foto (Famosos, Política 2026, Famosos 2026; 60 linhas).
- **Registro** nos lugares onde as pesquisas aparecem: servidor (lê
  `shared/`), capa, menu e feed (leem `shared/`), créditos, testes e roteiros
  de navegador. O `sitemap.xml` não mudou: ele lista páginas, e a
  `creditos.html` já estava lá; as pesquisas abrem por `?p=`, como as de antes.
- **CI**: `stages/78_novas_listas/output/**` no filtro de design.

## Ajustes depois da leitura independente

- O crédito de Tabata Amaral levava, depois do nome do fotógrafo, o nome da
  conta que publicou a foto, que tem sigla de partido. Agora é "Chico Ferreira", o fotógrafo que a descrição do
  arquivo dá. O campo bruto da Commons em `sources.json` guarda o nome da
  conta como estava.
- A lista de Política estava agrupada de um jeito que lia como divisão por
  lado. Agora está em ordem alfabética no código, na lista de origem e no
  catálogo; as cores foram recalculadas por essa ordem.
- Comentários: a ordem dos blocos de créditos no CSS e um aviso no roteiro de
  que uma edição fora de `PHOTO_STAGES` sai do catálogo.

## Escolhas para o Stefan ver no merge

1. As duas novas vêm no fim (depois de roupas).
2. Perguntas novas, porque cada pesquisa tem pergunta própria.
3. Assunto com o ano ("Política 2026", "Famosos 2026"). Com isso a entrada
   mostra cartas da própria pesquisa, e não a lista fixa das pesquisas
   "Política" em `photo-survey-flow.js`.
4. Código com prefixo `p26-`/`f26-`, porque sete políticos e cinco famosos já
   tinham carta com outro desenho.
5. Todas no mesmo catálogo de foto, então as páginas do ICM 77 não mudaram.
6. Licenças como a Commons dizia em 01/12: duas aparecem como "Atribuição" e
   uma como "Domínio público", sem link de licença.
7. Créditos com nota quando diferem do campo da Commons (21 casos). Alguns
   foram abreviados para caber; o de Ronaldo Caiado é a conta do Flickr,
   porque a Commons não dá nome.
8. Moldura: duas das dez mesclas têm laranja (com ameixa e com fúcsia). A cor
   não depende da pessoa, então ficaram; dá para trocar se ele preferir.

## O que não foi conferido

- Que cada foto é da pessoa certa: conferido só olhando as cartas.
- Licença, autor e origem fora da Commons, além de idade e falecimento na
  Wikidata (modo protótipo).
- Teste num celular de verdade e com o botão real do Google.
- Numa tela de 4 sorteada, duas cartas podem ter a mesma mescla (10 mesclas
  para 20 cartas). A regra de não repetir vale só para a ordem do catálogo.

## Riscos

- **Ordem de publicação.** O menu e as caixas do perfil leem `shared/`. Se o
  app for ao ar antes da API, ele oferece as duas pesquisas novas, mas a API
  velha responde 404 na pesquisa e recusa o perfil com uma delas marcada.
  Publique a API antes, ou as duas juntas.
- O repositório cresce cerca de 28 MB (fotos de origem e WebP), no mesmo
  padrão do estágio 74.
- Ana Castela foi ampliada cerca de quatro vezes e perdeu nitidez.

## Gate humano

Merge e publicação pedem o sim do Stefan, um de cada vez.

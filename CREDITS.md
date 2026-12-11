# Créditos e proveniência de imagens

O PoliMatch mantém ativos com funções e estados diferentes. Fotografia documental, arte de carta e Chroma não são tratados como se fossem a mesma imagem.

## Fotografias de perfil

Em 17/09/2026 o responsável pelo produto autorizou restaurar as fotografias existentes nas cartas e adiar as ilustrações (issue #202). O conjunto de 54 nomes e arquivos está fixado, com SHA-256, em `shared/photo-recovery-manifest.json`. Essa restauração não resolve pendências de origem ou licença nem aprova os textos dos perfis. Durante a recuperação, alegações biográficas e classificações pendentes não são publicadas.

As fotografias reais vêm de Wikimedia Commons, páginas institucionais, perfis públicos, veículos de imprensa e lotes entregues pelo curador. Fonte, crédito, licença declarada e checksum dos pacotes de referência estão documentados em:

- `stages/10_rebuild_eleicoes_2026/input/polimatch-fotos-catalogo-125.md`;
- `stages/10_rebuild_eleicoes_2026/output/TREATED_PHOTO_AUDIT.md`;
- `docs/design/USER_EDITED_PHOTOS.md`;
- os campos `sources` de cada perfil em `shared/elections-2026.json`.

Os slots locais atuais ficam em `app/public/portraits/001.jpg` a `125.jpg`. A existência de um arquivo no slot não equivale a aprovação editorial, de identidade ou de licença.

## Arte de carta — piloto da Issue #176

O diretório de evidência `stages/12_quality_gate_main/evidence/card-art-pilot-176/` contém oito retratos sintéticos experimentais gerados com a ferramenta integrada de geração de imagens da OpenAI. Eles usam fotografias locais somente como referência de identidade. O lote foi invalidado porque o guia `pilot-2` foi ajustado depois de as imagens serem observadas; ele não comprova conformidade com uma regra prévia.

Esses arquivos:

- têm estado `pilot-invalidated-regeneration-required` no manifesto;
- ficam fora de `app/public`, não são servidos pelo catálogo e não substituem fotografias de perfil;
- são verificados depois de cada build para garantir que nenhum dos oito hashes entre em `app/dist`;
- não foram aprovados para produção;
- não podem ser usados em coleta humana nem sustentar uma decisão `seguir`;
- precisam ser substituídos por um lote novo gerado sob o guia já versionado antes de qualquer teste cego;
- possuem referência, ferramenta, dimensões e SHA-256 da arte e da referência no manifesto de evidência.

As referências de João Campos (`017`), Douglas Ruas (`019`) e Sônia Guajajara (`052`) mantêm fonte fotográfica, autoria e licença documentadas no catálogo auditado. As referências de Lula (`001`), Michelle Bolsonaro (`028`), Marina Silva (`033`), Jair Bolsonaro (`063`) e Tabata Amaral (`084`) vieram de arquivos editados entregues pelo usuário; o arquivo recebido é conhecido, mas a origem fotográfica, a autoria e a licença não estão documentadas. Por isso, essas cinco estão marcadas `license-pending`. As fontes editoriais listadas anteriormente para outras fotografias dessas pessoas não são apresentadas como licença dos arquivos substitutos.

Essas artes têm aparência fotográfica, mas são sintéticas. Qualquer uso futuro precisa exibir `Retrato sintético gerado por IA` junto da imagem e preservar a fotografia documental como ativo separado.

## Chromas e artes editadas

As prévias em `app/public/chromas/` são ativos separados das fotografias documentais e da arte básica da carta. Quando uma arte tiver edição ou geração assistida por IA, essa condição deve ser informada na interface e em seu manifesto. Raridade, brilho ou acabamento não representam julgamento sobre a pessoa retratada. Desde 11/12/2026 ([ICM 96] #389) cada carta de política tem a cor de uma pedra própria, tirada da roupa, do cabelo, dos óculos ou da maquiagem da própria foto; a cor também não representa julgamento, e o manifesto em `stages/96_cores_das_cartas/output/manifest.json` diz de onde veio cada uma.

## Cartas de famosos — estágio 74

As cartas da pesquisa de famosos e influenciadores ([ICM 74] #348, decisão 0006) usam fotografias da Wikimedia Commons com licença livre declarada na página de cada arquivo (CC BY ou CC BY-SA). Autor, licença, página de origem, endereço e SHA-1 do original, o hash do arquivo baixado e o que foi conferido fora da Commons estão em `stages/74_celebrity_survey/output/sources.json` e no manifesto do estágio. Os arquivos estão em `stages/74_celebrity_survey/output/sources/`, como foram baixados em 24/11/2026.

A fotografia não é editada: é posicionada, recortada pela janela da moldura e redimensionada. A moldura é desenhada por código, e o roteiro que a desenha e monta a carta (`app/scripts/build-celebrity-cards.mjs`) foi escrito por um agente de IA. Cada carta traz "Foto: autor · licença", em letra que não se lê nos tamanhos em que o aplicativo mostra a carta. O crédito legível está na página `/creditos.html`, que lista autor, licença, título e origem de cada fotografia e diz o que foi mudado, e no pé da imagem do compartilhar.

As cartas feitas de fotografia com licença CC BY-SA 4.0 (Juliette, Selton Mello e Wagner Moura) podem ser reutilizadas nos termos dessa mesma licença. Isso vale para o desenho dessas três cartas, com a moldura e o nome "PoliMatch" que está nela, e não para o resto do repositório. A licença não dá direito de usar o nome como marca.

A licença é a declarada na Wikimedia Commons. O que foi conferido na origem, e o que não foi, está no HANDOFF do estágio. A licença trata do direito de quem fez a fotografia, não do direito da pessoa retratada.

## Cartas das pesquisas Política 2026 e Famosos 2026 — estágio 78

As 40 cartas das pesquisas `politica-2026-03` e `famosos-02` ([ICM 78] #357) usam fotografias da Wikimedia Commons, baixadas em 01/12/2026 e 02/12/2026, com a licença que a Commons declarava nesse dia (CC BY, CC BY-SA, a marcação "Attribution" e domínio público). Por decisão do Stefan em 02/12/2026 (protótipo), a licença não foi conferida na origem. Autor, licença, página, hash e o crédito mostrado, com nota quando ele difere do campo da Commons, estão em `stages/78_novas_listas/output/sources.json` e no manifesto do estágio; os arquivos estão em `stages/78_novas_listas/output/sources/`. Cinco cartas de Famosos 2026 usam as mesmas fotos de cartas do estágio 74.

A fotografia não é editada: é posicionada, recortada pela janela da moldura e redimensionada. A moldura é a do estágio 74, desenhada pelo mesmo roteiro, com borda e fundo coloridos que mudam de carta para carta pelo código da carta. O crédito legível está em `/creditos.html` e no pé da imagem do compartilhar.

## Cartas de looks — estágio 91

As 12 cartas da pesquisa `looks-01` ([ICM 91] #378) são 12 fotos enviadas pelo responsável do projeto em 05/12/2026. Onze dos 12 arquivos trazem embutido um bloco de credenciais de conteúdo (C2PA) que declara a imagem como gerada por IA e nomeia a ferramenta de geração de imagem da OpenAI (ChatGPT). O 12º arquivo, `look-franjas.png`, não traz o bloco e é da mesma série. A assinatura do bloco não foi validada: o que está registrado é o que os próprios arquivos declaram. Por isso a pesquisa mostra a observação "Fotos feitas com IA.", e o catálogo e o manifesto marcam as 12 cartas como feitas com IA. Os arquivos estão em `stages/91_pesquisa_de_looks/output/sources/`, como chegaram; o hash e o tamanho de cada um, e se ele traz o bloco, estão em `stages/91_pesquisa_de_looks/output/sources.json` e no manifesto do estágio.

A foto não é editada pelo PoliMatch: é só cortada nas laterais, ao centro (cerca de 26 px de cada lado), para ficar na proporção das outras cartas, e redimensionada. A carta não tem moldura, nome, texto nem marca por cima; o nome de cada carta é o da roupa e aparece só no texto da tela. As cartas são montadas por `app/scripts/build-look-cards.mjs`, um roteiro escrito por um agente de IA. A pesquisa não está na página `/creditos.html`, que é das fotografias licenciadas.

## Independência

O projeto não é afiliado a partidos, candidaturas, TSE, Wikimedia, OpenAI ou às pessoas retratadas. A presença de uma imagem no repositório não representa apoio, oposição nem aprovação para publicação.

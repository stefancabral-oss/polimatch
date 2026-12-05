# ICM 91 — Pesquisa de looks — #378

Base: `main` em `76dd547`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0005 (roupas), 0010 (modo
protótipo) e 0012 (duelo de duas fotos), e os contextos dos estágios 73
(roupas) e 78 (pesquisas novas de foto), de onde vem o padrão.

Os números 89 e 90 estão reservados (painel interno dos dados e quem cria
pesquisa); por isso este estágio é o 91.

## Objetivo

Em 05/12/2026 o Stefan enviou 12 fotos de looks (uma modelo em estúdio, uma
roupa por foto) e pediu: "Cria essa". Leitura do agente: abrir uma pesquisa
nova do site com essas 12 fotos, uma carta por foto.

## Escopo

- `shared/photo-survey.js`: a pesquisa nova e a lista das cartas dela.
- `app/scripts/build-look-cards.mjs`: o roteiro que monta as cartas.
- `stages/91_pesquisa_de_looks/output/`: as fotos como chegaram, a lista de
  origem, os desenhos de origem e o manifesto.
- `app/public/chromas/looks/`: as cartas publicadas.
- `app/src/clothes-cards.json`: o catálogo que as páginas já leem.
- Testes de unidade, roteiros de navegador, filtro do CI, `CREDITS.md`.

## Fora de escopo

- Trocar ou retirar carta de qualquer pesquisa de antes.
- Banco, regra de voto, cadastro, telas.
- Conferir origem, autoria ou licença das fotos (modo protótipo).
- Publicação (segue a autorização permanente de 03/12/2026, depois do CI).

## Contratos

1. **Pesquisa.** `looks-01`, no fim de `PHOTO_SURVEYS`: assunto "Looks",
   pergunta "Qual look você prefere?", observação "Fotos feitas com IA.",
   `people` falso (a carta é a roupa, não a pessoa), 12 cartas, sorteio de
   12, duelo de duas fotos (`DUEL_GROUP_SIZE`).
2. **Cartas**, na ordem em que as fotos chegaram:

   | Código | Nome | Arquivo de origem |
   |---|---|---|
   | `look-noiva` | Vestido de noiva | `look-noiva.png` |
   | `look-longo-preto` | Longo preto | `look-longo-preto.png` |
   | `look-couro-preto` | Couro preto | `look-couro-preto.png` |
   | `look-conjunto-vinho` | Conjunto vinho | `look-conjunto-vinho.png` |
   | `look-jaqueta-marrom` | Jaqueta marrom | `look-jaqueta-marrom.png` |
   | `look-cargo` | Cargo | `look-cargo.png` |
   | `look-couro-e-bege` | Couro e bege | `look-couro-e-bege.png` |
   | `look-treino` | Treino | `look-treino.png` |
   | `look-longo-verde` | Longo verde | `look-longo-verde.png` |
   | `look-casaco-e-botas` | Casaco e botas | `look-casaco-e-botas.png` |
   | `look-casaco-e-calca` | Casaco e calça | `look-casaco-e-calca.png` |
   | `look-franjas` | Jaqueta de franjas | `look-franjas.png` |

3. **Carta de foto inteira.** A foto ocupa a carta toda: sem moldura, sem
   placa de nome, sem texto e sem marca desenhados em cima. A carta tem a
   proporção das outras (5 por 7), nos dois tamanhos publicados (530×742 e
   1060×1484, WebP). A foto de origem (1086×1448) é só cortada nas laterais,
   ao centro (cerca de 26 px de cada lado), e redimensionada. Nenhuma edição
   da imagem.
4. **Arquivos.** As fotos como chegaram em `output/sources/`; a lista de
   origem em `output/sources.json` (código, nome, arquivo, sha256, largura e
   altura); um desenho de origem por carta em `output/masters/` (SVG que
   aponta para a foto, com o nome da carta no `<title>`); o manifesto em
   `output/manifest.json`, com o hash de cada arquivo; as cartas publicadas
   em `app/public/chromas/looks/`, com o código da carta e o começo do hash
   do desenho de origem no nome do arquivo, como nos estágios 73 e 78.
5. **Catálogo.** As 12 cartas entram em `app/src/clothes-cards.json`, depois
   das 16 de antes, com `edition: "looks-v1"`. As 16 de antes ficam iguais.
   Assim as páginas que já leem esse catálogo não precisam mudar.
6. **Fotos feitas com IA, dito na tela.** Na construção, viu-se que 11 dos
   12 arquivos trazem embutido um bloco de credenciais de conteúdo (C2PA)
   que declara a imagem como gerada por IA; o 12º (`look-franjas`) não traz
   o bloco e é da mesma série. A assinatura do bloco não foi validada. Pela
   regra do `CREDITS.md` (arte gerada com IA é informada na interface e no
   manifesto), a pesquisa leva a observação "Fotos feitas com IA.", e o
   catálogo e o manifesto marcam as 12 cartas com `aiAssisted`. Elas não
   levam `drawnByCode`. A lista de origem diz, arquivo por arquivo, se o
   bloco existe. O `CREDITS.md` diz o que se sabe e o que não foi validado.
7. **Registro onde as pesquisas aparecem.** Servidor, capa, menu, feed e a
   faixa "A seguir" leem `shared/`; os testes e os roteiros de navegador que
   contam ou listam as pesquisas passam a contar sete; o filtro de design do
   CI ganha `stages/91_pesquisa_de_looks/output/**`.

## Regras

1. As seis pesquisas de antes não mudam: cartas, arquivos publicados e
   catálogos ficam iguais, byte a byte.
2. Nada de banco: nenhuma migração, nenhuma tabela, nenhuma rota nova.
3. Os nomes das cartas são das roupas. Nenhum nome de pessoa.
4. Visual mínimo, sem verde com dourado.
5. Ordem de publicação: a API antes do app (o app novo com a API de antes
   ofereceria uma pesquisa que a API não conhece).

## Escolhas do agente, para o Stefan rever

1. Nome curto "Looks" e pergunta "Qual look você prefere?" (cada pesquisa
   tem pergunta própria; "Qual você usaria?" já é da de roupas).
2. Os nomes das 12 cartas.
3. A pesquisa entra no fim da ordem, como as do estágio 78.
4. Carta de foto inteira, sem moldura.
5. A observação "Fotos feitas com IA.", pelo que os próprios arquivos
   declaram.
6. O nome da roupa não aparece no duelo (a carta é só a foto); aparece no
   resultado, no feed e no perfil.

## Limites conhecidos

- A faixa "A seguir" mostra até seis pesquisas. Com sete pesquisas do site,
  a de looks, que é a última, pode ficar fora da faixa.
- `app/scripts/build-clothes-cards.mjs` ganhou três linhas para não apagar
  as cartas de looks do catálogo quando for rodado de novo.
- O teste do servidor `test:photo-survey` falhava de vez em quando desde o
  estágio 86 (um tempo de duelo errado de propósito que, com sorte, saía
  válido); foi corrigido aqui.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- As cinco suítes E2E em Chromium e WebKit.
- `test:integration`, `test:photo-survey`, `test:registration`,
  `test:profile` e `test:social` em banco descartável.
- A verificação editorial e a de referências públicas que o CI roda.
- Um teste prende a pesquisa, o catálogo, o manifesto, a lista de origem,
  as fotos de origem, os desenhos de origem e os arquivos publicados (código,
  nome, hash, tamanho, proporção), como o do estágio 73 faz para as roupas.
- As 16 cartas de roupas e os arquivos delas iguais aos da `main`.
- Folha de conferência com as 12 cartas em
  `references/cartas-looks.jpg` e capturas do duelo, do resultado e da
  entrada da pesquisa em 360×640 e 390×844.

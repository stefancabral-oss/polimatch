# HANDOFF — [ICM 96] Uma cor para cada carta de política

## Status

- Estado: `publicado, à espera do gate`
- Issue: #389 (aberta até o Stefan ver as cartas no ar)
- Branch: `icm-96-cores-das-cartas`
- PR: #390, com "Refs #389", mesclado em 11/12/2026 (21:22 UTC) como `2d9ff67`
- Base: `main` em `04f1934`
- No ar: app publicado em 14/12/2026 (20:01 UTC) no commit `2d9ff67`; a API
  não muda neste estágio e não foi republicada

## Entregue

- As 20 cartas "Políticos 2026" deixaram a malaquita verde: cada pessoa tem uma
  pedra própria no fundo, nas facetas da moldura, no símbolo e nas letras do
  nome. A linha da placa diz o nome da pedra ("SAFIRA • POLÍTICOS 2026").
- A cor de cada pedra saiu da própria foto (roupa, gravata, cabelo, óculos ou
  maquiagem). A tabela está na decisão 0021 e em `references/gems.json`.
- Rosto, cabelo e roupa ficaram idênticos: dentro da máscara da pessoa nenhum
  pixel mudou em nenhuma das 20 (10.723.760 pixels conferidos, 0 mudados).
- 40 WebPs novos (`-v03-`, 530 e 1060) no lugar dos 40 de antes; de 142 KB a
  551 KB cada, todos com qualidade 90.
- `app/src/political-chromas.json` com a edição `pedras-politicos-v3` e o
  campo `gem`; o teste prende cada arquivo ao manifesto deste estágio e cada
  arte de origem ao manifesto do estágio 29.
- O teste confere a regra de cor: nenhuma pedra verde, nenhum vermelho,
  laranja ou amarelo vivo, nenhuma pedra repetida, nenhum par parecido demais.
- O CI passa a rodar os testes do app quando o estágio 96 muda.
- Decisão 0021, `AGENTS.md` e `CREDITS.md`.

## Como refazer

Da raiz, no macOS (a máscara da pessoa vem do Vision):

    python3 stages/96_cores_das_cartas/references/build.py

Usa as máscaras guardadas em `output/masks`; com `--masks` gera de novo. As
artes de origem do estágio 29 não mudam e são conferidas pelo SHA-256.

## Publicação

- CI do PR #390: as 11 verificações passaram (inclusive o teste de navegador
  em Chromium e WebKit e o build dos apps iOS e Android); o CI da `main` em
  `2d9ff67` também passou.
- O Stefan disse "Publica." Mesclado por squash e app publicado pelo botão
  Deploy do serviço PWA no painel (50 s), depois de ele entrar no painel.
- Conferido no ar, só por GET: `version.json` com `builtAt`
  2026-12-14T20:01:59Z; a capa responde 200; os 40 WebPs `-v03-` respondem
  200 como `image/webp`; o pacote `political-chromas` no ar tem as 40
  referências novas, a edição `pedras-politicos-v3` e as 20 pedras, e nenhuma
  referência `-v02-`; um WebP `-v02-` antigo responde 404.

## Não entregue / pendente

- O Stefan ver as cartas no ar e dizer se alguma pedra deve mudar.

## Testes executados

- `npm test --prefix app`: 421/421.
- `node --test app/src/political-chromas.test.js`: 3/3.
- `npm run build` no app: build ok, 55 referências locais conferidas.
- Folha de revisão (`output/review.jpg`) olhada carta a carta: antes em cima,
  depois embaixo.

## Riscos conhecidos

- Nas pedras claras (Pérola, Pedra-da-lua) o fundo fica claro e o ouro da
  moldura aparece menos; o nome continua escuro sobre o creme.
- A troca alcança só o matiz verde. Uma peça verde de roupa fora da máscara da
  pessoa mudaria de cor; nas 20 artes não há nenhuma.

## Decisões tomadas

- Trocar a cor da arte que existe em vez de gerar 20 artes novas (decisão 0021).
- A pedra de cada pessoa é escolha do agente, para o Stefan rever.

## Próximo passo exato

1. O Stefan olha as cartas no ar (a folha de antes e depois já foi mandada).
2. Se ele pedir outra pedra para alguém: mudar `references/gems.json`, rodar
   `build.py`, testar e publicar de novo.
3. Com o sim dele, fechar a #389.

## Human gate

- Decisão: `aprovado`, em 14/12/2026
- Responsável: Stefan
- Observação: ele já tinha votado e não via as 20 cartas no site. Por isso
  recebeu uma folha com as 20 cartas numeradas e a pedra de cada uma, e
  respondeu "Todas estão boas". Nenhuma pedra mudou, e a issue #389 foi
  fechada.

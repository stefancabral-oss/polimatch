# HANDOFF — [ICM 96] Uma cor para cada carta de política

## Status

- Estado: `pronto para gate`
- Issue: #389
- Branch: `icm-96-cores-das-cartas`
- PR: a abrir, com "Refs #389"
- Base: `main` em `04f1934`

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

1. CI verde, mesclar e publicar o app (autorização de 03/12/2026).
2. Conferir no ar que os 40 WebPs novos respondem 200.
3. Mandar ao Stefan a folha de antes e depois.

## Human gate

- Decisão: `pendente`
- Responsável: Stefan
- Observação: a issue fica aberta até ele ver as cartas no ar.

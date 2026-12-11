# ICM 96 — Uma cor para cada carta de política — #389

Base: `main` em `04f1934`.
Ler o contexto raiz, o `AGENTS.md`, a decisão 0021 (uma pedra por pessoa) e o
estágio 29 (`stages/29_political_chromas/`), de onde vêm as 20 artes.

## Objetivo

Em 11/12/2026 o Stefan pediu, sobre as cartas das primeiras pesquisas: "elas
estão todas da mesma cor. Tem que mudar a cor das cromas aqui, os efeitos
especiais delas [...] Muda a cor para cada pessoa, dando uma cor diferente
para cada uma, [...] de acordo com a roupa, de acordo com o cabelo, com o
olho, [...] maquiagem, se quiser."

As 20 cartas "Políticos 2026" (pesquisas `politica-2026-01` e
`politica-2026-02`) têm o mesmo fundo de malaquita verde, com as mesmas
facetas verdes na moldura. Cada uma passa a ter uma pedra própria.

## Escopo

- `stages/96_cores_das_cartas/references/`: a paleta (`gems.json`), o código
  que troca a cor (`oklab.py`, `recolor.py`, `build.py`) e o que gera a
  máscara da pessoa (`personmask.swift`, com o Vision do macOS).
- `stages/96_cores_das_cartas/output/`: as máscaras, o manifesto, a folha de
  revisão (antes e depois) e o registro.
- `app/public/chromas/politicos/`: os 40 WebPs novos (`-v03-`) no lugar dos
  40 de antes (`-v02-`).
- `app/src/political-chromas.json` e `app/src/political-chromas.test.js`.
- `.github/workflows/ci.yml`: o filtro `design` passa a olhar o estágio 96.
- `docs/decisions/0021-uma-pedra-por-pessoa.md`, `AGENTS.md` e `CREDITS.md`.

## Fora de escopo

- As artes de origem do estágio 29: ficam como estão e continuam sendo a
  origem conferida pelo SHA-256.
- Rosto, cabelo, roupa, nome e "Arte com IA": não mudam.
- As outras cartas (famosos, roupas, looks, listas do estágio 78) e a capa.
- Banco, regra de voto, API.

## Contratos

1. **Uma pedra por pessoa.** `references/gems.json` dá a cada uma das 20
   pessoas uma pedra (nome e cor) e diz de onde a cor saiu na foto: roupa,
   gravata, cabelo, óculos ou maquiagem. Nenhum nome e nenhuma cor se repetem.
2. **Sem cor de partido ou de campanha.** Fica de fora o verde (a malaquita
   de antes e a cor de campanha junto com o amarelo) e o vermelho, o laranja
   e o amarelo vivos. Quando a peça mais marcante da foto tem uma dessas
   cores, a cor sai do traço seguinte da pessoa. O teste confere a regra na
   cor de cada pedra.
3. **Só o verde muda.** A troca alcança os pixels de matiz verde fora da
   pessoa: o fundo, as facetas da moldura, as duas cartas do símbolo e as
   letras do nome. Ouro, foil, placa creme, rosto, cabelo e roupa ficam. A
   pessoa é separada pela máscara do Vision; dentro dela nenhum pixel muda, e
   o manifesto guarda a contagem (zero em todas).
4. **Legível em toda pedra.** Na moldura e na placa a cor muda e a luz fica:
   o nome continua escuro sobre o creme, o "M" do símbolo continua claro.
5. **A linha da placa.** "MALAQUITA • POLÍTICOS 2026" vira
   "{PEDRA} • POLÍTICOS 2026", no mesmo lugar e na mesma altura.
6. **Arquivos.** 530 e 1060 de largura, WebP abaixo de 600 KB, nome com o
   começo do SHA-256 do próprio arquivo. O manifesto prende cada WebP à arte
   de origem do estágio 29 e à máscara guardada.

## Escolhas do agente, para o Stefan rever

1. Trocar a cor da arte que já existe, e não gerar 20 artes novas: o rosto
   fica idêntico, não há custo de geração e o resultado se repete.
2. Pedras como nome das cores (a edição de antes era "Malaquita").
3. A pedra de cada pessoa, na tabela da decisão 0021.

## Critérios de aceite

1. As 20 cartas no ar com cores diferentes e o rosto igual ao de antes.
2. Testes de unidade do app passando, com a regra de cor conferida.
3. `ci-gate` verde.
4. Depois da publicação, os 40 WebPs novos respondem 200 no site.

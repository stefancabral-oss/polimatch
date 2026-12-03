# ICM 78 — Pesquisas novas de Política e Famosos com as listas validadas — #357

Base: `main` em `40380e3`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0002, 0006 e 0008 e o
contexto do estágio 74, de onde vem o padrão das cartas de foto.

## Objetivo

Abrir duas pesquisas novas de foto, uma de Política e uma de Famosos, com as
listas que o Stefan validou. As pesquisas de antes (as duas de Política, a de
famosos e a de roupas) ficam como estão, com as rodadas e os resultados de
quem já respondeu.

## Entradas

- Issue #357. Em 26/11/2026 o Stefan respondeu "Sim, ficam" às listas de 20
  políticos e 20 famosos. Em 01/12/2026: "Foca hoje em fotos públicas.",
  "Sim, baixa" (fotos da Wikimedia) e "Pesquisas novas" à pergunta se as
  listas trocavam as cartas das pesquisas atuais.
- Em 02/12/2026: "É um protótipo [...] não se preocupa com a parte jurídica,
  ou ver se pode usar foto ou não pode" (modo protótipo: sem conferência de
  licença na origem). Lista de Política fechada com 20: saem Lucas Pavanato e
  Renan Santos (sem foto usável), entram André Fernandes e Ronaldo Caiado.
- Em 02/12/2026, sobre as cartas: "eu vejo que as cromas iguais, elas são
  muito cansativas. O certo é que a borda e o fundo [...] sejam diferentes
  para cada uma das fotos [...] Tem que ser colorido [...] Tem que ter
  mesclas ali."
- As fotos, baixadas antes deste estágio, fora do repositório, em
  `~/polimatch-analise-2026-11-09/elenco-2026-11-26/fotos-2026-12-01/`, com
  título, página, licença, autor e sha256 de cada uma. Nada foi baixado
  neste estágio.

## O que existe hoje e o que muda

| Tema | Hoje | Depois deste estágio |
|---|---|---|
| Pesquisas | Quatro | Seis: entram `politica-2026-03` e `famosos-02` |
| Ordem da capa, do menu e do feed | Política, Política, Famosos, Roupas | As quatro na mesma ordem, e as duas novas no fim |
| Cartas | Política em arte, famosos em foto, roupas desenhadas | Quarenta cartas de foto novas, com borda e fundo coloridos |
| Créditos das fotos | Uma lista, a de famosos | Uma seção por pesquisa com foto: Famosos, Política 2026, Famosos 2026 |

## As duas pesquisas

| | Política 2026 | Famosos 2026 |
|---|---|---|
| Código | `politica-2026-03` | `famosos-02` |
| Assunto (nome curto na capa, no menu e no feed) | "Política 2026" | "Famosos 2026" |
| Pergunta | "De quem você gosta mais?" | "Quem você mais curte?" |
| Observação | "Fotos de licença livre." e o link dos créditos | igual |
| Cartas | 20, sorteio de 16, telas de 4, `people: true` | igual |
| Código das cartas | `p26-<nome>` | `f26-<nome>` |

Política, em ordem alfabética (a mesma do catálogo e do código): André do
Prado, André Fernandes, Augusto Cury, Cleitinho, Erika Hilton, Fernando
Haddad, Flávio Bolsonaro, Geraldo Alckmin, Guilherme Derrite, Jair Bolsonaro,
Jerônimo Rodrigues, Lula, Marília Campos, Nikolas Ferreira, Ronaldo Caiado,
Rui Costa, Sâmia Bomfim, Sergio Moro, Tabata Amaral, Tarcísio de Freitas.

Famosos: Anitta, Ivete Sangalo, Luísa Sonza, Gusttavo Lima e Alok (mesmas
fotos e enquadramento das cartas do estágio 74, refeitas na moldura nova),
Maisa, Fátima Bernardes, Caetano Veloso, Gilberto Gil, Zezé Di Camargo,
Leonardo, Ratinho, Ana Castela, MC Mirella, Amado Batista, Virginia Fonseca,
Larissa Manoela, Marina Ruy Barbosa, Wesley Safadão, Paolla Oliveira.

## Escolhas de regra (para o Stefan ver no merge)

1. **Ordem.** As duas novas entram no fim, depois da de roupas. Quem já
   respondeu as quatro passa a ver a de Política 2026 em destaque; quem chega
   agora continua vendo primeiro a "Quem você prefere?".
2. **Perguntas.** Cada pesquisa tem pergunta própria (regra testada desde o
   estágio 70), então as novas não repetem "Quem você prefere?" nem "De quem
   você é mais fã?": "De quem você gosta mais?" e "Quem você mais curte?".
3. **Assunto com o ano.** "Política 2026" e "Famosos 2026". Com o assunto
   diferente de "Política", a entrada da nova mostra três cartas de foto da
   própria pesquisa, e não a lista fixa de entrada das pesquisas "Política"
   (que vive em `photo-survey-flow.js`, fora deste estágio).
4. **Código das cartas com prefixo.** As páginas juntam todos os catálogos
   num só, pelo código da carta; sete políticos e cinco famosos já tinham
   carta com outro desenho. O prefixo da pesquisa evita trocar uma carta pela
   outra nas pesquisas de antes.
5. **Mesmo catálogo de foto.** As 40 cartas vão para `app/src/celebrity-cards.json`,
   que as páginas de perfil, feed e pesquisa já leem; assim nenhuma dessas
   páginas precisou mudar (elas estão com o ICM 77).
6. **Modo protótipo.** Licença não conferida na origem, idade e falecimento
   não conferidos na Wikidata; vale o que a Commons dizia no dia do download.
   Duas fotos têm a marcação "Attribution" da Commons e uma está em domínio
   público: aparecem como "Atribuição" e "Domínio público", sem link de
   licença.
7. **Créditos.** O nome mostrado é o campo de atribuição da Commons, ou o
   autor; quando esse campo é uma conta institucional ("Palácio do Planalto
   from Brasilia"), vale o fotógrafo da descrição, e há nota em cada caso
   (`authorNote`). Alguns créditos foram abreviados para caber na carta ou
   nas duas linhas da imagem do compartilhar. O de Ronaldo Caiado é a conta
   do Flickr, porque a Commons não dá nome. Quando a conta que publicou a
   foto tem nome de partido, o crédito mostra só o fotógrafo (Tabata Amaral:
   "Chico Ferreira"), para nenhuma carta levar sigla de partido.

## Escolhas de desenho

- **Borda e fundo coloridos** (pedido de 02/12/2026). A moldura é a do
  estágio 74, com a mesma janela, a mesma placa clara do nome e a mesma
  marca; muda a cor. Dez combinações de duas cores, em mescla: a borda é a
  mescla viva e o fundo é a mesma mescla clareada pela metade, no sentido
  contrário. Ficam de fora vermelho puro, azul puro e verde com amarelo,
  para nenhuma cor lembrar partido ou campanha. Duas combinações têm laranja
  misturado com outra cor (ameixa e fúcsia); como a cor sai do código da
  carta e não da pessoa, ficaram.
- **Cor pelo código da carta.** As cartas de cada pesquisa são ordenadas pelo
  hash do código, e a posição dá a combinação: cada uma das dez sai duas
  vezes por pesquisa. Na ordem do catálogo, nenhuma carta repete a cor da
  anterior. A cor nunca depende de quem é a pessoa. Numa tela de 4 sorteada,
  duas cartas podem ter a mesma combinação (há 10 para 20 cartas); o sentido
  da mescla, também pelo hash, varia entre elas.
- **Nome legível.** A placa do nome é clara em todas as cartas.
- **Enquadramento.** Ajustado à mão olhando cada carta: Jerônimo Rodrigues e
  Amado Batista sem a pessoa da borda (de Amado sobra uma mão, sem rosto),
  Ana Castela e MC Mirella aproximadas (Ana Castela fica ampliada cerca de
  quatro vezes e perde nitidez), André Fernandes, Ratinho, Ronaldo Caiado,
  Guilherme Derrite e Tarcísio de Freitas aproximados.

## Fora de escopo

- Trocar ou retirar cartas das pesquisas de antes.
- `app/src/photo-survey-flow.js`, `site-menu.*`, `profile-view.js`,
  `my-profile-page.js`, `public-profile-page.js` e `como-funciona.html`
  (ICM 77).
- Conferência de licença e de identidade na origem.
- Publicação.

## Critérios de aceite

- As duas pesquisas têm 20 cartas de foto, sorteio de 16 e telas de 4.
- As quatro pesquisas de antes não mudam; suas cartas e arquivos ficam iguais.
- Cada carta nova tem foto, autor, licença e hash no repositório, e crédito
  na página de créditos.
- Nenhuma carta mostra o rosto de outra pessoa.
- Testes de `shared/`, `back/`, `app/`, a verificação editorial e os roteiros
  de navegador passam.

## Gate humano

Merge e publicação pedem o sim do Stefan, um a um.

# Decisão 0014 — Duelo esperto: menos duelos, a mesma ordem inteira

- Data da decisão: 04/12/2026
- Quem decidiu: Stefan (o objetivo: a pesquisa não pode ficar maçante, e a
  ordem inteira, da primeira à última, tem de continuar). O método e as
  escolhas de desenho marcadas abaixo são do agente, pelo critério de
  engajamento, e ficam para ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 85] #371
- Estado: mesclado e publicado em 04/12/2026 (PR #372, `main` em `3e8a304`),
  pela autorização permanente de 03/12/2026 (CI verde, mescla, publica).
- Depois da publicação, à pergunta "A linha de andamento no topo do duelo
  fica, ou tiro?", o Stefan respondeu "Fica" (item 9).
- Altera a [decisão 0007](0007-rodadas-enquanto-houver-confrontos.md) (quando
  a pesquisa termina para a pessoa), a
  [0009](0009-voto-sem-confirmacao-feed-e-perfil-como-instagram.md) (item 10,
  "sem contagem à vista") e a [0012](0012-duelo-de-duas-fotos.md) (itens 4, 6
  e 8: pontos, lotes seguintes e contador). Vale no modo protótipo da
  [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Com o duelo de duas fotos (decisão 0012), uma pesquisa de 20 cartas pedia as
190 duplas até terminar para a pessoa. Em 04/12/2026 o Stefan relatou o teste
de uma pesquisa criada com 20 fotos: no meio do caminho, quem respondia
perguntou se aquilo tinha fim e reclamou da quantidade. Ele escreveu (trecho):

> "às vezes o sistema ele pode ser inteligente para ir provando se ele
> entendeu que tá realmente a pessoa tá falando que não é legal […] Tem que
> pensar em algum modelo de prova […] uma metodologia estilo meio que
> mata-mata para não perder o melhor. A minha ideia é assim, que a melhor tem
> a melhor votação, a segunda, a terceira e a última a mesma forma. Não quero
> mudar isso, mas também não quero que fique maçante"

São dois problemas: duelos demais, e a tela não dizer quanto falta.

## Decisão

1. **Nenhuma carta sai, e a ordem inteira continua.** O resultado da pessoa
   segue indo da primeira à última carta. *(Pedido do Stefan.)*
2. **A pesquisa deduz o que já dá para saber.** Se a pessoa escolheu A contra
   B e B contra C, A fica acima de C sem perguntar. Só vira duelo a dupla que
   as respostas dela ainda não ordenam. *(Escolha do agente.)*
3. **Pergunta entre cartas parecidas.** Entre as duplas sem ordem, vêm
   primeiro as de cartas de situação mais próxima (cartas que cada uma deixou
   para trás menos cartas que estão à frente dela). Cada carta aparece no
   máximo uma vez por lote, e o lote tem até metade do sorteio em duelos: 8
   nas pesquisas do site, 10 numa criada de 20 fotos. As vagas que sobram no
   lote vão para os duelos de prova do item 4, para o fim da pesquisa não
   virar uma fila de lotes de um duelo só. *(Escolha do agente; o
   preenchimento do lote veio da revisão independente.)*
4. **A prova.** Nenhuma carta fica embaixo por um toque só, nem em cima por
   um toque só: antes de a pesquisa terminar, cada carta precisa de 3 derrotas
   diretas e
   de 3 vitórias diretas, enquanto houver carta para isso, contra a carta mais
   próxima, acima ou abaixo, que ela ainda não enfrentou. Se a carta vence
   quem estava acima, sobe e continua sendo provada. *(Escolha do agente,
   para o "modelo de prova" pedido; o 3 veio do exemplo dele, "uma que
   recebeu 3 nãos".)*
5. **A resposta direta vale mais que a dedução.** Se a pessoa escolheu B
   contra A, B está acima de A, digam o que disserem as outras respostas.
   Duelo pulado conta como visto, não dá ponto a nenhuma das duas, nem por
   dedução, e não volta. *(Escolha do agente; o pulo já era assim.)*
6. **Quando a pessoa se contradiz** (A ganhou de B, B de C e C de A), as
   duplas do meio que ela não respondeu ficam com a carta de melhor situação
   fora da contradição; no empate, com a de melhor saldo de duelos diretos;
   só com os dois iguais a dupla fica sem ordem, até ser perguntada.
   *(Escolha do agente. A primeira regra testada reabria todas as duplas da
   contradição e, na simulação, levava a pesquisa de volta a até 190
   duelos.)*
7. **Fim da pesquisa para a pessoa.** Termina quando todas as duplas têm
   ordem e não há carta por provar, e não mais quando ela viu todas as
   duplas. Numa pesquisa de 20 cartas, quem responde de forma coerente faz
   perto de 71 duelos no lugar de 190. *(Escolha do agente; números em
   `stages/85_duelo_esperto/output/HANDOFF.md`.)*
8. **Pontos.** A carta ganha 1 ponto por carta que a pessoa deixou atrás
   dela, por duelo ou por dedução, e mais 2 por superlike. Para quem viu
   todas as duplas é a conta de antes (1 por duelo vencido, 3 com superlike).
   "Votos" continuam sendo os duelos que a carta venceu. No resultado geral
   (decisão 0011) e nos insights, cada pessoa continua pondo o mesmo peso; a
   soma é dos resultados de cada pessoa, porque a dedução é de cada uma.
   No resultado da própria pessoa, ao lado de cada foto vão os pontos, e não
   mais os votos da foto: a ordem é pelos pontos, e uma foto mais abaixo pode
   ter vencido mais duelos. A linha "N votos seus" continua. *(Escolha do
   agente: sem os pontos, a carta que venceu logo e não foi mais perguntada
   ficaria atrás; a troca do número ao lado da foto veio da revisão
   independente e mexe nos "votos à vista" pedidos em 02/12.)*
9. **Uma linha de andamento no topo, sem número.** Ao lado da marca, uma
   linha fina anda em todo duelo e segue de um lote para o outro, sem voltar
   enquanto a pessoa está na pesquisa, e não enche antes do fim. ("Voltar"
   devolve o duelo desfeito; ao reabrir a página, a linha recomeça da
   estimativa do momento.) O leitor de tela ouve "Faltam cerca de N
   duelos". **Isto altera o item 10 da decisão 0009, que foi pedido do
   Stefan ("sem contagem à vista"), e o item 8 da 0012.** *(Escolha do
   agente, a partir do relato: quem respondia perguntou se tinha fim.
   Confirmada pelo Stefan em 04/12/2026, depois da publicação: "Fica".)*
10. **Texto.** Na tela do resultado parcial, "Você viu X de Y confrontos" dá
    lugar a "Faltam cerca de N duelos."; ao terminar, "Você concluiu esta
    pesquisa." *(Escolha do agente.)*
11. **Vale para todas as pesquisas em duelo**, do site e criadas, e para quem
    já estava no meio de uma: as respostas gravadas continuam valendo, a
    dedução passa a contar sobre elas e os pontos dessas pessoas são
    recalculados pela regra do item 8. As rodadas de antes do duelo (quatro
    cartas e campeã) seguem com a regra delas e entram só como duplas já
    vistas: não voltam, não dão vitória de duelo a ninguém e só ganham ordem
    se os duelos novos a derem por dedução.
12. **Sem opção nova na criação.** A ideia de escolher, ao criar, entre
    pesquisa integral e ágil, ou entre 2 e 4 cartas, não foi construída: o
    método acima vale para todas. *(Escolha do agente; a decisão 0012 já
    tirou as telas de 4 cartas.)*
13. **Banco e aplicativo de antes.** Sem migração. A API passa a mandar
    `answeredDuels` e `remainingDuels` no progresso; `seenPairs` passa a
    contar as duplas resolvidas e fica abaixo do total enquanto houver duelo,
    para o aplicativo em cache continuar pedindo o lote seguinte.

## O que não muda

- Duas fotos por vez, voltar, pular, superlike e trocar de pesquisa
  (decisão 0012).
- Entrada com Google e cadastro com CPF para responder (decisão 0004).
- Uma resposta por lote, sem troca depois de gravar; o servidor confere cada
  escolha contra o sorteio que ele emitiu.
- Os blocos de 5 do geral e dos insights, e quem criou fora dos insights
  (decisões 0011 e 0013).
- Compartilhar continua sendo só a imagem.

## Riscos aceitos

- **A ordem fica um pouco menos firme do que perguntando tudo.** Com toque
  errado em 2% dos duelos, a ordem final erra em média 0,21 posição por carta
  (0,11 perguntando as 190 duplas) e a primeira colocada sai certa em 96% das
  simulações (97%).
- **Quem se contradiz ou pula faz mais duelos.** Na simulação, o pior caso de
  quem responde ao acaso foi 115 duelos; o de quem pula 1 em cada 5, 102.
  Quem pula tudo vê as 190 duplas, que continuam sendo o teto.
- **A linha de andamento é uma estimativa.** Ela supõe que a pessoa siga
  respondendo como vinha; se ela se contradiz, a linha anda em passos
  menores. Ao reabrir a página, pode aparecer um pouco atrás de onde estava.
- **Pontos recalculados.** Quem já tinha respondido em duelo pode ver os
  pontos e a ordem do próprio resultado mudarem um pouco, e os insights e o
  geral somados também.
- Revisão jurídica (#283) e gate de publicação agregada (#177) seguem
  pendentes, pelo modo protótipo.

## Referências

- `stages/85_duelo_esperto/`: contexto, handoff, verificação e a simulação
  (`references/simulacao.mjs`).
- `shared/duel-order.js`: as regras, em funções puras.
- `docs/security/VOTE_ABUSE_POLICY.md`, versão 12.

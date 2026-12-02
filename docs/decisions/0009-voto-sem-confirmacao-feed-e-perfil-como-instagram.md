# Decisão 0009 — Voto sem confirmação, feed dinâmico, perfil como no Instagram

- Data da decisão: 27/11/2026
- Quem decidiu: Stefan
- Registrado por: agente (Claude)
- Issue: #356 ([ICM 77])
- Estado: em 27/11/2026, em construção no estágio 77, sem merge e sem
  publicação.
- Altera a [decisão 0001](0001-pesquisa-de-preferencia-por-foto.md) no
  passo de confirmar a escolha, e a
  [decisão 0008](0008-rodadas-continuas-resultado-feed-e-perfil.md) nas
  escolhas de desenho 14 (rodada contínua), 15 (feed) e 16 (perfil).

## Contexto

Com o estágio 76 no ar, cada rodada termina numa tela "Confirmar escolha";
o feed abre cada pesquisa numa página nova; e "Meu perfil" é uma tela de
ajustes, com o botão "Ver como os outros veem".

Em 27/11/2026 o Stefan escreveu:

> "Eu acho que você ainda consegue, por gentileza, aqui nesse caso, a gente
> vai votando e de repente aparece confirmar escolha. Confirmar escolha.
> Meu, deixa eu ficar votando à vontade. Eu queria que fosse mais ou menos
> como se fosse um feed do Instagram, entendeu? Você rola para baixo, vai
> ter uma nova pesquisa, você clica e se você quiser clicando várias
> pesquisas e fazendo, ótimo, mas ela tem que ser mais dinâmica essa troca.
> Outra coisa, meu perfil, ver como as pessoas veem meu perfil, é muito
> ruim. É igual ter que fazer igual ao Instagram. O meu perfil é meu
> perfil, eu já vejo ele como ele é. E tem que ter botões embaixo, no
> rodapé, para poder apertar botões rápidos para poder selecionar esse
> perfil ou não perfil e tal."

## Decisão

1. **Sem a tela de confirmar.** A pessoa vota à vontade: a rodada é
   registrada sem um passo de confirmação.
2. **Feed como o do Instagram:** rolar mostra as pesquisas, uma depois da
   outra, e a troca entre elas é rápida.
3. **Meu perfil é o próprio perfil,** visto como ele é, sem "Ver como os
   outros veem".
4. **Botões fixos no rodapé** para trocar rápido entre as partes do site.

## Escolhas do agente

A mensagem do Stefan cobre os itens acima. O resto é escolha do agente, e
ele pode mudar qualquer uma.

### De regra e de dado (vão por extenso ao gate do merge)

1. **O toque na final registra a rodada.** Ele grava a resposta na hora,
   como a confirmação gravava. Até a final, a pessoa ainda pode voltar e
   trocar as escolhas das telas de voto; depois do toque na final, não.
2. **Nada mais muda no que é gravado:** uma resposta por rodada, as mesmas
   tabelas, o mesmo servidor. O servidor não muda neste estágio.
3. **"Como funciona"** deixa de dizer "Dá para voltar e trocar até
   confirmar" e passa a dizer que a escolha da final registra a rodada.

### De desenho

4. **Feed.** Na capa de quem entrou, as pesquisas em cartões grandes, um
   embaixo do outro. Tocar num cartão abre a pesquisa sem recarregar a
   página; o rodapé ou o gesto de voltar do celular trazem de volta ao feed
   no mesmo ponto da rolagem.
5. **Depois da final,** "Rodada registrada" por um instante e a rodada
   seguinte; "Ver meu resultado" e o caminho de volta ao feed continuam à
   mão.
6. **Meu perfil** mostra o perfil como os outros o veem (nome de perfil e
   grade de cartas), com os controles na mesma tela: ligar ou desligar e
   marcar pesquisas. Sai o botão "Ver como os outros veem".
7. **Rodapé** com dois botões para quem entrou: "Início" (o feed) e
   "Perfil". Quem não entrou não vê o rodapé.

## O que não muda

- O aceite próprio do perfil e as regras da decisão 0008 sobre quem vê o
  quê.
- O cadastro obrigatório da decisão 0004.
- O gate de publicação agregada (#177).
- O fluxo ICM e o gate humano do `AGENTS.md`.

## Referências

- `stages/77_feed_flow/`: contexto, handoff e verificação deste estágio.

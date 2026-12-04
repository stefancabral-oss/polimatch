# Decisão 0012 — Duelo de duas fotos

- Data da decisão: 04/12/2026
- Quem decidiu: Stefan (o formato). As escolhas de desenho marcadas abaixo são
  do agente, pelo critério de engajamento, e ficam para ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 83] #367
- Estado: em 04/12/2026, em PR. Merge e publicação seguem a autorização
  permanente de 03/12/2026 (CI verde, mescla, publica).
- Altera a [decisão 0001](0001-pesquisa-de-preferencia-por-foto.md) (telas de
  quatro cartas e final), a [0007](0007-rodadas-enquanto-houver-confrontos.md)
  (o que é uma rodada) e a [0009](0009-voto-sem-confirmacao-feed-e-perfil-como-instagram.md)
  (a escolha da final registra a rodada). Vale no modo protótipo da
  [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Em 04/12/2026 o Stefan testou uma pesquisa criada com uma pessoa de fora e
relatou três coisas: ela queria seguir respondendo só o mesmo tema; achou
maçante escolher, mais ainda entre coisas que não interessam; e às vezes
apareciam 5 opções. Ele escreveu (trecho):

> "acho que 4 fotos tira da pessoa muito rapidamente a surpresa de escolha e
> também tira dela aquela sensação e escolher aquilo que é dificil, como duas
> que gosta e duas que odeia. Deve então mudar para apenas apresentar duas
> fotos por vez. e botões estilo tinder embaixo para poder pular, dar
> superlike e retornar a anterior. Também poder mudar a pesquisa."

## Decisão

1. **Duas fotos por vez.** Toda pesquisa, do site ou criada, mostra duas
   fotos por tela (`groupSize` 2). Não há mais final.
2. **Barra de botões embaixo:** Voltar (ao duelo anterior), Pular, Superlike e
   Trocar (de pesquisa). O toque na foto escolhe e passa ao duelo seguinte.
3. **Lote de duelos.** Um sorteio de 16 cartas vira 8 duelos. As escolhas do
   lote vão ao servidor de uma vez, depois do último duelo, sem tela de
   confirmar. *(Escolha do agente: 8 duelos por lote nas pesquisas do site; na
   criada, as fotos divididas por dois.)*
4. **Pontos.** 1 ponto por duelo vencido; 3 quando a escolha leva superlike.
   Duelo pulado não pontua. *(Escolha do agente: o valor do superlike e não
   haver limite de superlikes por lote.)*
5. **Pular conta como visto.** A dupla pulada não volta em outro lote.
   *(Escolha do agente.)*
6. **Lotes seguintes.** Como na decisão 0007, a pesquisa segue aberta para a
   pessoa enquanto houver dupla que ela não viu (190 duplas com 20 cartas), e
   cada lote novo só traz duplas novas. Entre um lote e outro não aparece tela
   nenhuma: o último duelo fica na tela enquanto registra e o lote seguinte
   entra. *(Escolha do agente.)*
7. **Trocar de pesquisa.** O botão abre uma folha com as outras pesquisas
   abertas do site, as do mesmo tema primeiro, mais "Ver meu resultado" e "Ir
   para o início". A votação misturada (o lote seguinte vir de outra
   pesquisa) passa a vir **desligada**: a pessoa fica no tema que escolheu.
   *(Escolha do agente, a partir do relato do teste.)*
8. **Sem contador na tela.** "Duelo 3 de 8" fica só para o leitor de tela.
   *(Escolha do agente: o contador lembrava quanto faltava.)*
9. **O que já foi respondido vale como está.** As rodadas de antes (quatro
   escolhas e uma campeã) continuam gravadas e contando: 1 ponto por vitória
   em tela, 3 pela final. Um sorteio de antes ainda sem resposta é servido em
   duplas. Um aplicativo de antes do duelo que mande campeã num sorteio de
   duelo tem a campeã contada como superlike.
10. **Resultado geral (decisão 0011).** Cada pessoa continua pondo o mesmo
    peso: as rodadas de duelo pesam os pontos delas divididos por 7 (o total
    de uma rodada de antes). Quem só pulou aparece na contagem de quem
    respondeu, não soma ponto e **não entra nos blocos de 5** do geral nem dos
    insights: o bloco é de quem escolheu ao menos uma foto. Sem isso, quatro
    pessoas pulando tudo deixariam a soma ser a escolha de uma só.
    *(Escolha do agente; a parte dos blocos veio da revisão independente.)*
11. **Banco.** Migração só de acréscimo, `2026-12-04-photo-survey-duels-v1`:
    a coluna `super_ids` nas duas tabelas de respostas. No duelo,
    `champion_id` fica vazio e `pick_ids` leva `''` no duelo pulado.

## O que não muda

- Entrada com Google e cadastro com CPF para responder (decisão 0004).
- Uma resposta por lote, sem troca depois de gravar; o servidor confere cada
  escolha contra o sorteio que ele emitiu.
- O geral só aparece com a pesquisa encerrada (decisão 0011).
- Compartilhar continua sendo só a imagem.
- O fluxo ICM do `AGENTS.md`.

## Riscos aceitos

- O superlike sem limite deixa a pessoa dar 3 pontos a todas as escolhas de
  um lote. No resultado geral o peso por pessoa (item 10) segura isso; no
  resultado dela, é só a ordem dela.
- A tela de quatro cartas continua no código do aplicativo e nos testes, para
  quem estava no meio de uma rodada na hora da publicação. Depois dela, o
  servidor só emite duelos.
- Revisão jurídica (#283) e gate de publicação agregada (#177) seguem
  pendentes, pelo modo protótipo.

## Referências

- `stages/83_duelo_de_duas_fotos/`: contexto, handoff e verificação.
- `docs/security/VOTE_ABUSE_POLICY.md`, versão 10.

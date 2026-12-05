# Decisão 0015 — Tempo de decisão por duelo e aviso em cima do duelo

- Data da decisão: 04/12/2026
- Quem decidiu: Stefan (guardar o tempo de cada decisão; pôr em cima do
  duelo um aviso do que a pessoa está votando, confirmado em pergunta). As
  escolhas de desenho marcadas abaixo são do agente, pelo critério de
  engajamento, e ficam para ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 86] #373
- Estado: mesclado e publicado em 05/12/2026 (PR #374, `main` em
  `d4b054b`), pela autorização permanente de 03/12/2026 (CI verde, mescla,
  publica).
- Completa a [decisão 0014](0014-duelo-esperto.md) e vale no modo protótipo
  da [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Depois da publicação do duelo esperto, o Stefan pediu cinco frentes (o
levantamento inteiro está em `stages/86_tempo_e_aviso_do_duelo/CONTEXT.md`).
Duas são desta decisão. Trechos dele:

> "qual é o tempo que essa pessoa demorou para tomar as decisões […] algum
> dado relacionado a tempo, para também saber quando a pessoa ficou em
> dúvida"

> "A incongruência, né? Tipo, tirar a incongruência […] Alguns pontos em
> cima para a pessoa saber o que ela está votando ali"

À pergunta "o tira-teima é um aviso pequeno em cima do duelo dizendo por que
aquela dupla apareceu?", com os exemplos "Tira-teima" e "Confirmando", ele
respondeu "É isso".

## Decisão

1. **O tempo de cada duelo é guardado.** *(Pedido do Stefan.)* Junto da
   resposta do lote vai, por duelo, quanto tempo a pessoa levou até decidir.
2. **Como se mede.** O relógio começa quando as duas fotos estão na tela
   (se a pessoa decide antes, vale a espera desde que o duelo apareceu),
   corre só com a página visível, soma as vezes em que a pessoa voltou ao
   duelo com "Voltar" e para na escolha, no superlike ou no pulo. Se a
   página recarrega, retoma de onde estava. O servidor corta em 10 minutos.
   *(Escolha do agente.)*
3. **O tempo é só dado.** Não muda ponto, ordem, prova nem os próximos
   duelos, e não aparece em nenhuma tela nem em resposta pública da API. A
   leitura (média por dupla, onde as pessoas ficam em dúvida) é do estágio
   dos dados, restrita ao Stefan. *(Escolha do agente, a partir da resposta
   dele "Só eu" sobre quem vê os dados cruzados.)*
4. **Trazer de volta o duelo demorado fica para depois.** Ele disse que
   esses pontos "podem" ser revisitados; por ora o duelo demorado só fica
   marcado no dado, para a pesquisa não crescer. *(Escolha do agente.)*
5. **O aviso em cima do duelo.** *(Pedido do Stefan.)* Quando a dupla
   aparece porque as respostas da pessoa se contradisseram, a tela diz
   "Tira-teima"; quando aparece para confirmar a posição de uma foto já
   ordenada por dedução (a prova da decisão 0014), diz "Confirmando". O
   duelo comum, de uma dupla que as respostas ainda não ordenam, fica sem
   aviso.
6. **Os textos e o lugar.** "Tira-teima · suas respostas se cruzaram" e
   "Confirmando · só para ter certeza", no lugar da linha de ajuda do duelo,
   sem a tela pular. *(Escolha do agente.)*
7. **Os mesmos duelos.** O aviso só explica; os duelos, a ordem e os números
   da decisão 0014 não mudam.
8. **Banco e aplicativo de antes.** Uma coluna nova, aditiva, em cada tabela
   de respostas. O aplicativo em cache continua respondendo: sem o tempo, a
   resposta é aceita.

## O que não muda

- Duas fotos por vez, voltar, pular, superlike e trocar de pesquisa
  (decisão 0012); a dedução, a prova e a linha de andamento (decisão 0014).
- Uma resposta por lote, sem troca depois de gravar.
- Os blocos de 5 do geral e dos insights (decisões 0011 e 0013).

## Riscos aceitos

- **O tempo vem do aplicativo.** Quem mexe no aplicativo manda o número que
  quiser. Por isso ele não vale para nada além de leitura somada, e é
  cortado em 10 minutos.
- **O aceite do cadastro não fala em tempo.** O texto de 16/11/2026 fala em
  guardar "minhas escolhas, minha faixa de idade, meu gênero e meu estado
  para o resultado somado das pesquisas". O tempo de decisão é dado novo
  sobre as escolhas. Fica registrado para a revisão do aceite, que o estágio
  dos dados vai precisar de qualquer forma (cidade e leitura por pessoa).
  Revisão jurídica (#283) segue pendente, pelo modo protótipo.
- **Relógio de celular.** Página em segundo plano não conta, mas quem deixa
  a tela acesa e sai conta até o corte.

## Referências

- `stages/86_tempo_e_aviso_do_duelo/`: contexto, handoff e verificação.
- `shared/duel-order.js` (`duelReason`), `shared/photo-survey.js`
  (`duelReasons`, `validateDuels`).
- `docs/security/VOTE_ABUSE_POLICY.md`, versão 13.

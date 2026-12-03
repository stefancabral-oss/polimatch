# Decisão 0011 — Resultado final: o geral e o da pessoa

- Data da decisão: 02/12/2026
- Quem decidiu: Stefan
- Registrado por: agente (Claude)
- Issue: [ICM 82] #362
- Estado: em 03/12/2026, em construção, sem merge e sem publicação.
- Altera a [decisão 0008](0008-rodadas-continuas-resultado-feed-e-perfil.md)
  ("O que não muda": nenhuma soma de respostas aparece) só para as pesquisas
  do site **encerradas**. Vale no modo protótipo da
  [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Em 02/12/2026 o Stefan escreveu (trecho):

> "Quando aparecer lá o resultado momentâneo... tem que aparecer a quantidade
> de votos que foram até aquele ponto... Precisa aparecer também quando o
> resultado for final, tanto no geral como o voto da própria pessoa."

O resultado momentâneo da pessoa (decisão 0008) já mostrava os votos dela
por carta, em `main`. Faltava o resultado final: com a pesquisa encerrada, o
de todos somado ao lado do da pessoa.

## Decisão

1. **Votos no resultado.** Votos de uma carta = vitórias em tela + vitórias na
   final. O resultado da pessoa continua com os votos dela; o geral mostra os
   votos somados por carta e o total.
2. **Geral só com a pesquisa encerrada.** O servidor só manda `overall` no
   resultado (`GET /api/photo-surveys/:id/result`) quando o status da pesquisa
   é `closed` (depois de `closesAt`). Aberta ou agendada, nada do geral sai.
3. **Uma pessoa, um peso.** Os pontos de cada pessoa (1 por vitória em tela,
   3 por vitória na final) são divididos pelo número de rodadas dela: cada
   pessoa soma o total de uma rodada, jogue quantas rodadas jogar. Os votos somam
   sem peso.
4. **Blocos de 5, como os insights da ICM 80.** Só entram pessoas em blocos
   completos de 5, pela ordem da primeira resposta. Com menos de 5 pessoas, o
   ranking vem vazio, e a tela diz quantas responderam e por que não há geral.
5. **Foto do fechamento.** Só contam respostas e ligações de jogadores (login
   Google) anteriores a `closesAt`. Uma ligação feita depois não muda quem
   entra na soma, então duas leituras subtraídas não isolam ninguém.
6. **Desempate:** pontos (já arredondados a uma casa, como aparecem), votos,
   vitórias na final, ordem da carta na pesquisa.
7. **Quem vê.** Toda conta com cadastro com CPF, tenha respondido ou não. Sem
   cadastro, HTTP 403 como hoje; sem conta, a tela pede para entrar.
8. **Nunca a escolha de outra pessoa.** O geral não traz jogador, rodada nem
   resposta de ninguém, só a soma por carta.
9. **Pesquisa criada.** Não tem como encerrar, então não tem geral: só o
   resultado da pessoa ("Você"). Quem criou continua com os insights da 0010.
10. **Tela.** Resultado final com as abas "Geral" e "Você". Abre no "Geral"
    quando há geral para mostrar; senão no "Você". Compartilhar só no "Você".
    "Fechada" passa a "Encerrada" em todo o site; feed e perfil mostram
    "Encerrada" e levam ao resultado final.

## O que não muda

- Pesquisa aberta continua sem soma para quem responde.
- Uma resposta por rodada, sem troca depois de gravar; cadastro obrigatório
  da decisão 0004.
- O fluxo ICM e o gate humano do `AGENTS.md`.

## Riscos aceitos

- Com exatamente 5 pessoas, 4 contas combinadas podem subtrair as próprias
  escolhas e descobrir a da quinta. O cadastro com CPF limita contas falsas;
  um primeiro bloco maior reduziria isso. Fica para o Stefan decidir.
- O gate de publicação agregada (#177) e a revisão jurídica (#283) seguem
  pendentes. Pelo modo protótipo (0010) o geral das encerradas fica ligado;
  antes do uso comercial isso precisa passar pela revisão.

## Referências

- `stages/82_resultado_final/`: contexto, handoff e verificação.
- `docs/security/VOTE_ABUSE_POLICY.md`, versão 9.

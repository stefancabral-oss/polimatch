# Decisão 0017 — Cidade no cadastro e texto novo do aceite

- Data da decisão: 05/12/2026
- Quem decidiu: Stefan (o cadastro pede a cidade; o texto novo do aceite,
  aprovado por ele palavra por palavra). As escolhas de desenho marcadas
  abaixo são do agente, pelo critério de engajamento, e ficam para ele
  rever.
- Registrado por: agente (Claude)
- Issue: [ICM 88] #377
- Estado: mesclada e publicada em 05/12/2026 (PR #379), pela autorização
  permanente de 03/12/2026 (CI verde, mescla, publica).
- Completa a [decisão 0004](0004-cadastro-obrigatorio-com-cpf.md) e vale no
  modo protótipo da [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Das cinco frentes pedidas em 04/12/2026 (o levantamento inteiro está em
`stages/86_tempo_e_aviso_do_duelo/CONTEXT.md`), a dos dados é a que ele
chamou de "um dos pontos mais importantes". Trecho dele:

> "captar como é que as pessoas votam, quem vota em quem, o que vota aonde,
> qual é a classe das pessoas, o lugar, o nome"

Na rodada de perguntas ele respondeu:

- quem vê o cruzamento de quem votou em quem: "Só eu";
- "classe das pessoas" é renda: "Não, outra coisa" (depois: é como as
  pessoas se destacam pelo jeito de votar; nada a perguntar no cadastro);
- o cadastro passa a pedir a cidade: "Sim, pede a cidade".

O aceite de 16/11/2026 fala em guardar "minhas escolhas, minha faixa de
idade, meu gênero e meu estado para o resultado somado das pesquisas". Ele
não cobre a cidade, o tempo de decisão (decisão 0015), o toque em sugestão
(decisão 0016) nem a leitura por pessoa, com nome, que o painel interno vai
fazer. O agente propôs um texto novo e disse a ele, junto: quem já se
cadastrou aceita o texto novo e informa a cidade na visita seguinte; no
painel só aparece por pessoa quem aceitou o texto novo; dizer "com o meu
nome" pode afastar parte das pessoas no cadastro. Resposta dele, em
05/12/2026: "Pode ser esse".

A frente dos dados foi dividida em dois estágios: este, o do cadastro, e o
seguinte (89), o do painel interno.

## Decisão

1. **Texto novo do aceite**, versão `2026-12-05`:

   > "Autorizo o PoliMatch a usar meu CPF para garantir um voto por pessoa e
   > a guardar minhas escolhas, o tempo que levo em cada uma, as pesquisas
   > que abro, minha faixa de idade, meu gênero, meu estado e minha cidade.
   > O resultado das pesquisas mostra esses dados somados. A equipe do
   > PoliMatch pode analisá-los por pessoa, com o meu nome."

2. **Cidade no cadastro.** Depois do estado, a pessoa escolhe a cidade na
   lista de municípios do IBGE daquele estado. Sem texto livre (escolha do
   agente): a lista evita grafia diferente para a mesma cidade.
3. **Quem já se cadastrou (escolha do agente).** Na visita seguinte, antes
   de responder de novo, vê uma tela curta: a cidade e o texto novo, com a
   caixa de aceite. O CPF não é pedido de novo. Não há "agora não":
   navegar e ver resultado continuam livres; para responder, atualiza.
4. **O aplicativo em cache não quebra (escolha do agente).** O servidor
   segue aceitando o cadastro com o texto de antes, sem cidade, e não recusa
   resposta de quem está com o aceite antigo. Essa pessoa passa pela tela de
   atualização quando abrir o aplicativo novo.
5. **Histórico de aceites.** O servidor guarda cada aceite com a versão e a
   hora: o do cadastro e o de cada atualização. O aceite antigo não é
   apagado.
6. **Banco só aditivo.** Uma coluna nova, nula para quem ainda não informou
   a cidade, e uma tabela nova para o histórico.
7. **Leitura por pessoa só com o aceite novo.** O painel do estágio 89 só
   mostra por pessoa, com nome, quem aceitou a versão `2026-12-05`. Quem
   ficou no aceite antigo entra só nos totais.
8. **Textos em volta (escolha do agente).** "Como funciona" e o perfil
   deixam de dizer que só sai o resultado somado ou que ninguém vê as
   escolhas. Passam a dizer o que aparece em público e, em "Como funciona",
   que a equipe do PoliMatch pode analisar as respostas por pessoa.

## O que não muda

- O número do CPF continua sem ser guardado: só o código gerado a partir
  dele.
- O que as pesquisas mostram em público: só o resultado somado, e a escolha
  de quem ligou o perfil.
- Renda e classe social não são perguntadas.
- O e-mail da conta Google não é guardado.

## Riscos aceitos

- **"Com o meu nome" pode afastar gente no cadastro.** Dito a ele antes da
  aprovação.
- **Quem está com o aceite antigo segue respondendo no aplicativo em
  cache.** O tempo de decisão e o toque em sugestão dessa pessoa continuam
  sendo guardados, como já eram (decisões 0015 e 0016), sem o aceite que os
  cita. Ela só aparece por pessoa no painel depois de aceitar o texto novo.
- **A cidade é declarada.** Ninguém confere se a pessoa mora onde disse.
- **Sem a lista de municípios, o cadastro novo não conclui.** Se a lista
  não carrega (falha de rede), a tela oferece tentar de novo; não há
  cadastro sem cidade no aplicativo novo.
- **A cidade não muda depois.** A atualização vale uma vez por versão do
  aceite; quem errou a cidade não tem, por enquanto, onde corrigir.
- **Revisão jurídica (#283) segue pendente**, pelo modo protótipo.

## Referências

- `stages/88_cidade_e_aceite_novo/`: contexto, handoff e verificação.
- `shared/registration.js`, `back/src/registration-store.js`.
- `docs/security/VOTE_ABUSE_POLICY.md`, versão 15.

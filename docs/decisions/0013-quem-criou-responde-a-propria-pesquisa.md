# Decisão 0013 — Quem criou responde a própria pesquisa

- Data da decisão: 04/12/2026
- Quem decidiu: Stefan (quem criou pode responder). As escolhas de desenho
  marcadas abaixo são do agente, pelo critério de engajamento, e ficam para
  ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 84] #369
- Estado: em 04/12/2026, em PR. Merge e publicação seguem a autorização
  permanente de 03/12/2026 (CI verde, mescla, publica).
- Altera a [decisão 0010](0010-prototipo-social-como-instagram.md) no ponto
  "quem criou não responde a própria pesquisa" e vale no modo protótipo dela.

## Contexto

Desde a ICM 80 o servidor recusava a resposta de quem criou a pesquisa (HTTP
403, `SOCIAL_ANSWER_OWN`), e a tela da própria pesquisa mostrava só os
insights. O motivo registrado era proteger o ranking somado: quem criou
conhece as próprias escolhas. Em 04/12/2026 o Stefan escreveu:

> "A propria pessoa tem que ser capaz de responder sua propria pesquisa. Nao?"

## Decisão

1. **Quem criou responde.** O sorteio, a resposta e o resultado da pessoa
   valem para quem criou com as mesmas regras de todo mundo: conta Google,
   cadastro com CPF, duelo de duas fotos, lotes, recibo único. A recusa
   `SOCIAL_ANSWER_OWN` sai.
2. **A resposta dela não entra nos insights.** A contagem de pessoas, a de
   rodadas e o ranking somado deixam de fora quem criou. O bloco continua
   sendo de 5 outras pessoas. *(Escolha do agente: com ela dentro, o primeiro
   bloco seria a soma de 4 pessoas mais as escolhas que ela já conhece.)*
3. **Nem na ordem do feed.** As respostas de quem criou não contam nas
   respostas das últimas 24 horas, que fazem a pesquisa subir no feed de quem
   segue e nas indicações. *(Escolha do agente: sem isso, responder a própria
   pesquisa em vários lotes viraria um jeito de se promover.)*
4. **Sem aviso para si mesma.** A resposta de quem criou não gera item na
   atividade dela. Isso já era assim no código.
5. **Tela.** A tela da própria pesquisa (os insights) ganha o botão
   "Responder", com a linha "Você também pode responder. Sua resposta não
   entra nos insights." Ele abre o mesmo duelo, no endereço
   `?c=<id>&ver=responder`. Nesse duelo não aparece "Denunciar": no lugar
   fica "Ver insights", que também aparece no resultado dela. *(Escolha do
   agente.)*
6. **Pesquisa tirada do ar** pela equipe segue sem voto, também para quem
   criou.

## O que não muda

- Quem vê e responde a pesquisa de outra pessoa, e as recusas de sempre.
- O bloco de 5 dos insights e o congelamento dele.
- O feed de quem criou: a própria pesquisa não aparece nele.
- Compartilhar continua sendo só a imagem.
- Sem migração de banco.

## Riscos aceitos

- Quem criou com duas contas (dois CPFs) ainda consegue pôr uma resposta dela
  no bloco. Isso já era possível antes desta decisão.
- Revisão jurídica (#283) e gate de publicação agregada (#177) seguem
  pendentes, pelo modo protótipo.

## Referências

- `stages/84_dono_responde_a_propria/`: contexto, handoff e verificação.
- `docs/security/VOTE_ABUSE_POLICY.md`, versão 11.

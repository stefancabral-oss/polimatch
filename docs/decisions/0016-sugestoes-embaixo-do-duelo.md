# Decisão 0016 — Sugestões de próxima pesquisa embaixo do duelo

- Data da decisão: 04/12/2026
- Quem decidiu: Stefan (pôr embaixo do duelo sugestões pequenas de próxima
  pesquisa, e saber por elas o interesse de cada pessoa). As escolhas de
  desenho marcadas abaixo são do agente, pelo critério de engajamento, e
  ficam para ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 87] #375
- Estado: em 05/12/2026, em PR. Merge e publicação seguem a autorização
  permanente de 03/12/2026 (CI verde, mescla, publica).
- Completa a [decisão 0012](0012-duelo-de-duas-fotos.md) e vale no modo
  protótipo da [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Das cinco frentes pedidas em 04/12/2026 (o levantamento inteiro está em
`stages/86_tempo_e_aviso_do_duelo/CONTEXT.md`), esta é a primeira. Trecho
dele:

> "Embaixo, sabe onde a gente faz ali a votação? Embaixo poderiam aparecer
> como se fosse do YouTube, assim, sugestões de próxima votação que a pessoa
> queira fazer, mas pequenininho assim mesmo, as pessoas poderem enxergar e
> ver qual que seria o principal interesse daquela pessoa."

Até aqui, quem está num duelo só chega a outra pesquisa pelo botão "Trocar"
(uma folha com as pesquisas do site) ou voltando à capa. E nada do que a
pessoa escolhe abrir fica guardado.

## Decisão

1. **Faixa "A seguir" embaixo do duelo.** Uma fila pequena de pesquisas,
   embaixo dos botões do duelo, que desliza para o lado: miniatura e título.
   Só no duelo.
2. **O que entra na faixa (escolha do agente).** A ordem do feed que a
   pessoa já tem na capa: pesquisas de quem ela segue, indicações e
   pesquisas do PoliMatch. Se sobrar lugar, as pesquisas abertas do site, as
   do mesmo assunto primeiro. Nunca a pesquisa da tela. No máximo 6.
3. **O toque troca de pesquisa.** Como na folha "Trocar": o lote em
   andamento e o tempo dos duelos ficam guardados no aparelho, e a pessoa
   retoma de onde parou quando volta.
4. **O toque fica guardado.** A cada toque o servidor grava quem tocou, de
   qual pesquisa saiu, para qual foi, o que havia na faixa e a posição
   tocada. Com o que havia na faixa dá para ler preferência entre as opções
   mostradas, e não só contagem de toques.
5. **Só guarda.** Nenhuma tela e nenhuma resposta da API lê esse dado neste
   estágio. A leitura é do painel interno do estágio dos dados (88), que é
   só para o Stefan (resposta dele: "Só eu").
6. **O duelo não perde lugar (escolha do agente).** A faixa é pequena e
   nunca muda o tamanho das fotos: ela só usa o espaço que sobra na tela.
   Onde não cabe (tela baixa para a largura que tem), não aparece. A lista que chega
   no meio de um duelo não desloca os botões. O envio do toque nunca atrasa
   a troca de pesquisa.
7. **Banco e aplicativo antigo.** Tabela nova, só aditiva. O aplicativo em
   cache segue funcionando; o aplicativo novo com o servidor de antes só
   deixa de gravar o toque.

## O que não muda

- A folha "Trocar", os quatro botões do duelo e a linha de andamento.
- Os duelos, a ordem, a prova e os pontos (decisão 0014); o tempo e os
  avisos (decisão 0015).
- O feed da capa e os insights de quem cria.

## Riscos aceitos

- **O aceite do cadastro não fala em interesse.** O texto de 16/11/2026 fala
  em guardar "minhas escolhas, minha faixa de idade, meu gênero e meu estado
  para o resultado somado das pesquisas". O toque em sugestão é dado novo de
  comportamento, por pessoa. Fica na lista da revisão do aceite, junto do
  tempo de decisão, da cidade e da leitura por pessoa, que o estágio dos
  dados vai precisar. Revisão jurídica (#283) segue pendente, pelo modo
  protótipo.
- **O toque vem do aplicativo.** Quem mexe no aplicativo manda o toque que
  quiser. Por isso ele não vale para nada além de leitura interna, só quem
  já se cadastrou grava, e há um teto por pessoa por dia.
- **Pesquisa já respondida pode aparecer na faixa.** A lista segue o feed, e
  o feed não diz o que a pessoa já respondeu até o fim.
- **Só o toque, sem o que foi visto.** O que a pessoa viu e não tocou só
  fica guardado quando ela toca em alguma sugestão. Quem nunca toca não
  deixa registro.

## Referências

- `stages/87_sugestoes_embaixo_do_duelo/`: contexto, handoff e verificação.
- `app/src/photo-survey-flow.js` (`duelSuggestions`), `shared/social.js`
  (`validateSuggestionTap`).
- `docs/security/VOTE_ABUSE_POLICY.md`, versão 14.

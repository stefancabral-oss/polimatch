# Decisão 0019 — Reconhecimento de quem cria pesquisa

- Data da decisão: 05/12/2026
- Quem decidiu: Stefan pediu a frente (quem cria pesquisa precisa se sentir
  motivado a criar mais). O desenho abaixo é escolha do agente, pelo
  critério de engajamento, e fica para ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 90] #382
- Estado: mesclada e publicada em 05/12/2026 (PR #384, `main` em
  `5187ec1`); testada pelo Stefan no celular em 07/12/2026, quando a
  issue #382 foi fechada com o sim dele.
- Vale no modo protótipo da [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Das cinco frentes pedidas em 04/12/2026 (o levantamento inteiro está em
`stages/86_tempo_e_aviso_do_duelo/CONTEXT.md`), esta é a de quem cria. À
pergunta do que quem cria ganha, ele respondeu: "Recompensa também" (além
de reconhecimento). Este registro cobre o reconhecimento.

Hoje quem cria vê pouco do que acontece com a pesquisa: um aviso por
pessoa que respondeu e a ordem das fotos em blocos de 5. Não vê o total do
que já recebeu, não é avisado quando a pesquisa cresce e não é chamado a
espalhar a pesquisa na hora em que mais quer fazer isso, logo depois de
publicar.

## Decisão

1. **O perfil mostra as respostas recebidas.** Um quarto número,
   "respostas": as pessoas que responderam as pesquisas criadas pela
   pessoa. Só para quem tem pesquisa criada no ar.
2. **Marcos.** Quando uma pesquisa criada chega a 5, 10, 25, 50, 100, 250,
   500 e 1.000 pessoas, o dono vê na Atividade.
3. **A página da própria pesquisa conta mais.** As respostas das últimas 24
   horas, quantas pessoas vieram pela faixa "A seguir", quanto falta para o
   próximo marco e os superlikes por foto.
4. **Convite para compartilhar** logo depois de publicar e enquanto
   ninguém respondeu.
5. **Nada novo é gravado.** Tudo é leitura do que o servidor já guarda.

## O que não muda

- Os insights de quem cria seguem sem nome de quem respondeu e em blocos de
  5 pessoas; os superlikes por foto seguem os mesmos blocos.
- A resposta do dono à própria pesquisa continua fora da conta
  ([decisão 0013](0013-quem-criou-responde-a-propria-pesquisa.md)).
- O feed e a ordem dele.

## Riscos aceitos

- **O número "respostas" é público** no perfil que pode ser visto, e é
  informação nova para quem visita: até aqui só quem criou via quantas
  pessoas responderam. Num perfil com uma pesquisa criada só, é o total
  dela. É contagem, sem nome e sem escolha de ninguém.
- **"Vieram pela faixa A seguir" e o aviso de quem respondeu.** Quem criou
  vê na Atividade quem respondeu e quando. Olhando o número da faixa antes
  e depois, pode supor que aquela pessoa chegou pela faixa. É dado de
  caminho, não de escolha.
- **O marco é montado na leitura, dos avisos de resposta.** Se uma conta
  que respondeu é apagada, o aviso some com ela e o marco pode mudar de
  hora ou sumir, enquanto o perfil e os insights seguem contando as
  respostas guardadas. O marco conta contas; o perfil e os insights contam
  pessoas (contas juntadas valem uma).
- **"Vieram pela faixa A seguir" lê a tabela de toques sem índice por
  pesquisa.** Hoje é pequena; o índice entra quando o banco puder mudar.

## Referências

- `stages/90_quem_cria_reconhecimento/`: contexto, handoff e verificação.
- `shared/social.js`, `back/src/social-store.js`.

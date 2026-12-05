# Decisão 0018 — Painel interno dos dados

- Data da decisão: 05/12/2026
- Quem decidiu: Stefan (o painel é só para ele; os grupos são pelo jeito de
  votar; o agente põe no servidor a configuração de quem abre). As escolhas
  de desenho marcadas abaixo são do agente e ficam para ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 89] #381
- Estado: mesclada e publicada em 05/12/2026 (PR #383), pela autorização
  permanente de 03/12/2026 (CI verde, mescla, publica). O painel fica
  desligado até a lista de contas ser posta no servidor.
- Completa a [decisão 0017](0017-cidade-no-cadastro-e-aceite-novo.md) e vale
  no modo protótipo da [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

Das cinco frentes pedidas em 04/12/2026 (o levantamento inteiro está em
`stages/86_tempo_e_aviso_do_duelo/CONTEXT.md`), a dos dados foi dividida em
duas: o cadastro (estágio 88, decisão 0017) e a leitura, que é esta. Trecho
dele:

> "captar como é que as pessoas votam, quem vota em quem, o que vota aonde,
> qual é a classe das pessoas, o lugar, o nome"

Na rodada de perguntas ele respondeu:

- quem vê o cruzamento de quem votou em quem: "Só eu";
- "classe das pessoas": "seria como elas se destacam". O agente disse como
  entendeu (os grupos que se formam pelas escolhas; o painel agrupa as
  pessoas pelo padrão de voto) e ele respondeu: "É isso, pode seguir";
- quem põe no servidor a configuração de quem abre o painel: "Pode pôr".

O servidor já guarda o que o painel lê: as escolhas de cada lote, o tempo
de cada duelo (decisão 0015), o toque em sugestão (decisão 0016), a faixa
de idade, o gênero, o estado e, desde a decisão 0017, a cidade. O aceite
`2026-12-05` diz que a equipe do PoliMatch pode analisar esses dados por
pessoa, com o nome.

## Decisão

1. **Um painel só de leitura, só para quem está na lista.** A lista de
   contas Google que abrem o painel fica numa variável de ambiente do
   servidor. Lista vazia: painel desligado.
2. **O e-mail não é guardado.** Na entrada com Google, o servidor compara o
   e-mail conferido com a lista e marca a sessão. O e-mail não vai para o
   banco, para log nem para resposta de API.
3. **A permissão é da sessão e dura 12 horas (escolha do agente).** Depois
   disso, a pessoa entra com Google de novo. Esvaziar a lista desliga todos
   na hora.
4. **Por pessoa, só quem aceitou o texto novo.** Quem está no aceite de
   16/11/2026 entra nos totais e nos recortes somados e não aparece com
   nome. Num recorte (um estado, uma faixa de idade, um gênero), essas
   pessoas só são contadas quando são pelo menos 5 com o mesmo valor; com
   menos, viram só um número, sem carta (escolha do agente; o 5 é o mesmo
   bloco do resultado público).
5. **O que o painel mostra.** Totais e movimento dos últimos dias; por
   pesquisa, as cartas pela primeira escolha, com recorte por estado,
   cidade, idade e gênero, e as duplas em que as pessoas mais demoram; os
   grupos pelo padrão de voto; o cruzamento da primeira escolha entre duas
   pesquisas; as pessoas, e de cada uma a ordem dela, os duelos com o tempo
   e os toques em sugestão.
6. **Grupos pelo padrão de voto (escolha do agente).** Um grupo por carta
   posta em primeiro, e a lista "contra a corrente", de quem menos acompanha
   a escolha da maioria nos mesmos duelos. Agrupamento por algoritmo fica
   para quando houver volume.
7. **Quem não abre não fica sabendo que o painel existe.** As rotas
   respondem como rota que não existe e a página mostra o aviso de página
   que não existe.
8. **Fica um registro de cada leitura do painel (escolha do agente).**
9. **Banco só aditivo.** Uma coluna nova na sessão e uma tabela nova para o
   registro de acesso.

## O que não muda

- O que o público vê: o resultado somado e o perfil de quem ligou.
- Os insights de quem cria pesquisa: em blocos, sem nome.
- O número do CPF continua sem ser guardado; o código gerado a partir dele
  e o identificador da conta Google não saem no painel.
- Renda e classe social não são perguntadas.
- O nome guardado continua sendo o primeiro nome que o Google informa.

## Riscos aceitos

- **Uma sessão marcada, se for roubada, lê dado por pessoa.** A permissão
  dura 12 horas, as respostas não ficam guardadas no aparelho, cada leitura
  fica registrada e esvaziar a lista desliga na hora.
- **Tirar uma conta da lista não derruba a sessão dela na hora.** Leva até
  12 horas, ou até ela entrar de novo.
- **Com pouca gente, os grupos dizem pouco.** A leitura melhora com volume.
- **O código público do site cita o painel.** O arquivo comum das páginas
  traz a palavra "Painel", o endereço `painel.html` e o caminho
  `/api/panel/`. Quem lê o código vê que existe; não abre nem lê nada sem
  a sessão marcada.
- **Fica uma marca no aparelho de quem abriu o painel.** Ela só serve para
  o menu mostrar o item e para a página dizer que a permissão de 12 horas
  venceu; não abre nada e some ao sair da conta. Uma conta tirada da lista
  vê o item e o aviso até sair; ela já sabia do painel.
- **O painel conta também a resposta do dono à própria pesquisa e mostra
  pesquisa apagada ou removida, com o estado.** É leitura interna do que
  foi respondido; os insights de quem cria seguem sem a resposta do dono.
- **A busca por nome viaja no endereço do pedido.** O servidor não registra
  a busca; um registro de acesso de proxy poderia guardar o texto buscado.
- **Só o primeiro nome.** Duas pessoas com o mesmo primeiro nome se
  distinguem pela cidade, pela idade e pelo nome do perfil, quando existe.
- **Revisão jurídica (#283) segue pendente**, pelo modo protótipo.

## Referências

- `stages/89_painel_interno_dos_dados/`: contexto, handoff e verificação.
- `back/src/panel-access.js`, `back/src/panel-store.js`,
  `shared/panel-analysis.js`, `app/src/panel-signal.js`.

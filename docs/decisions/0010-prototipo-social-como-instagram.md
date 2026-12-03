# Decisão 0010 — Protótipo social como o Instagram

- Data da decisão: 02/12/2026
- Quem decidiu: Stefan
- Registrado por: agente (Claude)
- Issues: [ICM 79], [ICM 80], [ICM 81]
- Estado: em 02/12/2026, em construção, sem merge e sem publicação.
- Altera a [decisão 0008](0008-rodadas-continuas-resultado-feed-e-perfil.md)
  (perfil só com a primeira colocada; feed só com as pesquisas do site) e a
  [decisão 0009](0009-voto-sem-confirmacao-feed-e-perfil-como-instagram.md)
  (perfil e feed).

## Contexto

Em 02/12/2026 o Stefan escreveu (trechos):

> "Eu quero que você continue fazendo o site para ele ser, esse aplicativo,
> desculpa, para ele ser divertido. Depois a gente vê essa outra parte quando
> eu, de fato, for usar ele comercialmente. Por enquanto eu estou montando a
> ideia ainda, não tá? É um protótipo, tá? [...] Pode deixar tudo ativado, tudo
> funcionando, não muda nada. Mas não se preocupa com a parte jurídica, ou ver
> se pode usar foto ou não pode, não se preocupa com isso."

> "Eu preciso que a gente faça, por exemplo, a página de perfil da pessoa,
> igualzinha do Instagram [...] Aonde ficam as fotos que ela mesma postou [...]
> Ali eu quero que estejam todas as pesquisas. [...] A pessoa pode ter lá, pode
> colocar quais são as principais dela, ela gostaria, pode colocar as próprias
> dela, ela mesma pode ter ali os insights de quais são as pesquisas,
> igualzinho o Instagram"

> "Também dentro disso daqui, precisa fazer aí sim o feed da pessoa. Como que
> ela vai ver que os amigos, ou pessoas que ela segue, ou pessoas que nós
> indicamos, ou publicidade vão ter colocado pesquisas novas no ar. E aí como
> que ela vai receber isso, em que ordem? Mesma coisa, igual o Instagram."

## Decisão

1. **Protótipo.** Enquanto não houver uso comercial, o site é protótipo:
   tudo segue ligado; licença de foto e revisão jurídica ficam para depois.
2. **Perfil como o do Instagram:** cabeçalho com foto, nome e números, e uma
   grade com todas as pesquisas da pessoa: as que ela respondeu e as que ela
   criou. Ela fixa as principais no topo.
3. **A pessoa cria pesquisas próprias** com as fotos dela, e vê os insights
   de cada uma.
4. **Seguir.** A pessoa segue outras pessoas, como no Instagram.
5. **Feed como o do Instagram:** pesquisas novas de quem ela segue, de
   pessoas que o PoliMatch indica e espaços de publicidade, numa ordem como
   a do Instagram.

## Escolhas do agente

### De regra e de dado (vão por extenso ao gate de cada merge)

1. **Conta pública ou privada, como no Instagram.** Perfil público: qualquer
   pessoa segue na hora. Perfil privado: o pedido de seguir espera aceite. O
   perfil continua nascendo desligado (decisão 0008) e a pessoa liga.
2. **Quem cria pesquisa:** só quem entrou com Google e fez o cadastro com
   CPF (decisão 0004). De 4 a 20 fotos por pesquisa, até 2 MB cada, guardadas
   no banco depois de reduzidas no aparelho.
3. **Quem responde a pesquisa criada:** qualquer pessoa cadastrada que vê a
   pesquisa: no perfil público de quem criou, ou no feed de quem segue.
4. **Insights de quem criou:** quantas pessoas responderam, quantas rodadas,
   e o ranking somado de todos os votos da pesquisa dela. Só quem criou vê
   esse ranking somado. Nenhuma escolha de uma pessoa aparece nos insights.
5. **Denunciar e apagar.** Qualquer pessoa denuncia uma pesquisa criada; quem
   criou apaga a sua; a equipe tira do ar uma denunciada.
6. **Publicidade:** sem anunciante contratado, o espaço "Patrocinado" mostra
   pesquisas do próprio PoliMatch. Nenhum dado de quem responde vai a
   anunciante.
7. **Ordem do feed:** primeiro as pesquisas que a pessoa ainda não respondeu,
   de quem ela segue, das mais novas para as mais antigas, com peso para as
   com mais respostas nas últimas 24 h; a cada 4 cartões, uma indicação
   ("Sugerido para você"); a cada 8, um "Patrocinado". Quando acabam as
   novas, "Você está em dia" e, embaixo, as sugestões.

### De desenho

8. Perfil: cabeçalho com foto do Google, nome de perfil, "pesquisas",
   "seguidores" e "seguindo"; botões "Editar perfil" e "Compartilhar"; abas
   "Pesquisas" (grade 3 colunas) e "Criadas"; até 3 fixadas com alfinete.
9. Rodapé com "Início", "Buscar", "Criar" (+), "Atividade" e "Perfil".
10. Atividade: quem começou a seguir a pessoa, quem respondeu a pesquisa
    dela, pesquisas novas de quem ela segue.

## O que não muda

- O cadastro obrigatório da decisão 0004.
- O aceite próprio para ligar o perfil (decisão 0008).
- O fluxo ICM e o gate humano do `AGENTS.md`: cada merge e cada publicação
  pedem o sim do Stefan.

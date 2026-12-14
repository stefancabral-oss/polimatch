# Decisão 0020 — App nas lojas com Capacitor, em volta do mesmo site

- Data da decisão: 08/12/2026
- Quem decidiu: Stefan pediu o app ("precisamos começar a construir o app
  para IOS e Android, para colocar na loja."). O desenho abaixo é escolha do
  agente, pelo critério de engajamento, e fica para ele rever.
- Registrado por: agente (Claude)
- Issue: [ICM 92] #386
- Estado: mesclada em 08/12/2026 (PR #387, `main` em `4341e63`); só a API
  foi publicada, porque o app web não mudou. Nada foi para as lojas.
- Vale no modo protótipo da [decisão 0010](0010-prototipo-social-como-instagram.md).

## Contexto

O PoliMatch é um app web (PWA) em `polimatch.com.br`, com a API em
`api.polimatch.com.br`. Para estar na App Store e no Google Play é preciso um
app nativo de cada sistema. Escrever dois apps do zero (Swift e Kotlin)
dobraria cada mudança de tela. O Mac usado no trabalho não tem o Xcode
completo nem o Android Studio.

## Decisão

1. **Uma base só.** Os apps de iPhone e Android embrulham o mesmo app web
   (`app/`) com o Capacitor 8 (código aberto, MIT). A tela é a mesma do site;
   uma mudança de tela vale para os três.
2. **O site vai dentro do app.** O app leva os arquivos do site compilados
   junto (não abre `polimatch.com.br` no ar). A App Store recusa app que é só
   um site embrulhado (regra 4.2), e o app embutido é o caminho que o
   Capacitor recomenda para produção. O preço: o código da tela fica parado
   até o app ser atualizado. Antes da primeira subida para as lojas, um
   estágio próprio põe atualização da parte web pelo próprio app (as regras
   das duas lojas permitem trocar conteúdo web assim). Até lá, nenhuma
   versão vai para as lojas.
3. **Projetos nativos em `mobile/`**, com pacote próprio. O site, o Docker e
   o CI do site não mudam por causa do app.
4. **Identidade.** Nome "PoliMatch", identificador `br.com.polimatch.app`
   (o domínio ao contrário; depois da primeira subida para as lojas não muda
   mais), versão `1.0.0`. Só iPhone no iOS e só retrato, no começo.
5. **Compilação no CI.** O GitHub Actions compila os dois apps (o
   repositório é público, e as máquinas macOS saem sem custo). Ninguém
   precisa instalar o Xcode ou o Android Studio para compilar. A assinatura
   e a subida para as lojas também vão rodar no CI, com as chaves das contas
   dele guardadas como segredos do repositório (estágio 95).
6. **A API aceita o app.** As origens do app nativo (`capacitor://localhost`
   e `https://localhost`) entram no código, ao lado da do site. A sessão vai
   no cabeçalho `Authorization`, não em cookie; por isso essas origens não
   dão a uma página nada que ela já não tenha.
7. **Ordem dos estágios.**
   - 92: a casca nativa, compilando e abrindo no simulador.
   - 93: entrar no app. O botão do Google do site não funciona dentro de app
     (o Google bloqueia login em navegador embutido), então entra o login
     nativo do Google e, pela regra 4.8 da App Store, o Entrar com Apple. A
     API passa a conferir os dois. O CPF continua obrigatório para responder.
   - 94: o que as lojas exigem de app com conteúdo criado por quem usa:
     apagar a conta pelo próprio app, bloquear pessoas, denunciar (já
     existe), link da política de privacidade, textos e capturas das lojas,
     rótulos de privacidade (App Store) e formulário de segurança de dados
     (Google Play).
   - 95: atualização da parte web pelo app, assinatura, TestFlight e teste
     fechado do Google Play.

## O que depende do Stefan

- Em 08/12/2026 ele respondeu que as contas das lojas ficam em nome de uma
  empresa.
- Conta de desenvolvedor da Apple (US$ 99 por ano) e conta do Google Play
  Console (US$ 25, uma vez), em nome dele ou da empresa dele. Conta de
  empresa pede número D-U-N-S; no Google Play, conta pessoal criada depois de
  13/11/2023 só publica depois de um teste fechado com 12 pessoas por 14
  dias.
- Os clientes OAuth do Google para iPhone e Android, no mesmo projeto do
  Google Cloud do login do site (estágio 93).
- O nome que aparece como vendedor nas lojas é o da conta.

## Alternativas descartadas

- **App abrindo o site no ar.** Atualiza sozinho, mas corre o risco da
  regra 4.2 da App Store, e o Capacitor diz que esse modo é para
  desenvolvimento.
- **Dois apps nativos do zero.** Dobra o trabalho de cada tela.
- **TWA no Android e outra coisa no iPhone.** Duas técnicas para manter, e
  o iPhone continuaria precisando de app nativo.

## Atualização de 14/12/2026: o login do Google no app (ICM 93, #392)

- O Stefan criou o cliente OAuth do Google para iPhone. O login do Google
  no app entra antes do Entrar com Apple, que espera a conta da Apple.
- O login usa um plugin próprio, com o kit oficial do Google e nada mais.
  O plugin pronto mais usado traz o kit do Facebook junto.
- A API aceita o token do cliente do site ou do cliente do iPhone. O ID do
  cliente do iPhone fica no código, como as origens do app.
- O cliente do iPhone foi criado num projeto do Google Cloud diferente do
  projeto do login do site. A tela do Google mostra o nome daquele projeto.
  Antes das lojas, o cliente precisa estar no projeto do site. Trocar é
  mudar o ID no `Info.plist` e na lista da API.

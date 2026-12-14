# ICM 93 — Entrar no app com o Google — #392

Base: `main` em `eb3aaa7`.
Ler o `AGENTS.md`, a decisão 0020 (app nas lojas com Capacitor) e o
estágio 92 (`stages/92_app_nativo/`), que montou a casca nativa.

## Objetivo

Em 14/12/2026, testando o app no simulador do iPhone, o Stefan escreveu:
"Não consigo logar no google pelo xcode para testar". O botão do Google do
site não funciona dentro de app, porque o Google bloqueia login em navegador
embutido. Por isso o estágio 92 saiu sem login no app (decisão 0020, item 7).
No mesmo dia ele criou o cliente OAuth do Google para iPhone (ID do pacote
`br.com.polimatch.app`) e mandou o ID.

## Escopo

- `mobile/plugins/google-sign-in/`: plugin próprio do Capacitor, só para
  iPhone, com o GoogleSignIn-iOS oficial do Google e nada mais.
- `mobile/package.json`, `mobile/package-lock.json`,
  `mobile/ios/App/CapApp-SPM/Package.swift`, o `Package.resolved` do projeto
  e o `Info.plist` do app (cliente do Google, endereço de volta e nome).
- `app/src/google-login.js` e quem monta o botão (`site-menu.js`,
  `photo-survey-page.js`): dentro do app, o botão chama o login nativo.
- `back/src/google-auth.js`: a API aceita o token emitido para o app.
- Testes de cada parte.

## Fora de escopo

- Entrar com Apple (regra 4.8 da App Store): espera a conta de
  desenvolvedor da Apple, que é do Stefan.
- Login no Android: espera o cliente OAuth do Android.
- O site: no navegador nada muda.
- Banco, cadastro e regra de voto: o CPF continua obrigatório para
  responder, no app como no site.
- Painel do Dokploy: nenhuma variável muda.

## Contratos

1. **Só o kit do Google.** O plugin depende só do `capacitor-swift-pm` (a
   mesma versão do app) e do `GoogleSignIn-iOS` em versão exata (10.1.0).
   O plugin pronto mais usado (`@capgo/capacitor-social-login`) traz o kit do
   Facebook junto. Ele foi descartado.
2. **Um token, a mesma troca.** O plugin devolve só o token de identidade do
   Google. A página entrega esse token ao mesmo `callback` do botão do site,
   no formato dele (`{ credential }`), e a troca pela sessão segue igual
   (`POST /api/auth/google`).
3. **A API aceita o app.** O token vale se o público for o cliente do site
   (variável `GOOGLE_CLIENT_ID`) ou o cliente do iPhone. O cliente do iPhone
   fica no código: um ID de cliente OAuth não é segredo, vai dentro do app.
   Sem o cliente do site configurado, a entrada com Google fica desligada nos
   dois.
4. **O mesmo cliente nos dois lados.** O `GIDClientID` do `Info.plist` está
   na lista da API, e o endereço de volta do app é o ID ao contrário. Um
   teste prende os três juntos.
5. **Cancelar não é erro.** Fechar a janela do Google volta à tela sem aviso.
   Outra falha aparece embaixo do botão.
6. **Sem login no site pelo app.** O botão nativo só aparece quando a página
   roda no app e o app traz o plugin. No navegador, o botão do site continua
   o mesmo.

## Critérios de aceite

- Testes do app, do `mobile/` e da API passam; o CI compila o app do iPhone.
- No simulador, o botão "Continuar com o Google" do app abre a página de
  login do Google, e cancelar volta sem erro.
- Com a API publicada, o Stefan entra com a conta dele no app do simulador.

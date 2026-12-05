# ICM 88 — Cidade no cadastro e aceite novo — #377

Base: `main` em `76dd547`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0004 (cadastro com CPF),
0010, 0015, 0016 e a nova (0017), o levantamento das cinco frentes em
`stages/86_tempo_e_aviso_do_duelo/CONTEXT.md` e os HANDOFFs dos estágios 71,
86 e 87.

## Objetivo

Frente 2 das cinco pedidas pelo Stefan em 04/12/2026 (os dados), primeira
metade: o cadastro. Trecho dele:

> "captar como é que as pessoas votam, quem vota em quem, o que vota aonde,
> qual é a classe das pessoas, o lugar, o nome"

Respostas dele: o cadastro pede a cidade ("Sim, pede a cidade"); o texto
novo do aceite foi aprovado em 05/12/2026 ("Pode ser esse"). O painel que lê
os dados é o estágio seguinte (89) e é só para ele ("Só eu").

## Escopo

- `shared/registration.js`: versão e texto novos do aceite, a cidade na
  conferência do cadastro, a conferência da atualização do cadastro.
- `shared/`: a lista de municípios do IBGE por estado (dado público).
- `back/src/registration-store.js` e `back/src/http-app.js`: a coluna da
  cidade, o histórico de aceites, a rota de atualização e o que o sorteio
  do lote devolve sobre o cadastro.
- App (`registration-view.js`, `photo-survey-page.js` e o que for preciso):
  a cidade no formulário e a tela curta de atualização para quem já se
  cadastrou.
- Testes de unidade, smoke `test:registration`, E2E.
- Registro: decisão 0017, política de voto com versão nova, `AGENTS.md`.

## Fora de escopo

- Painel interno e qualquer leitura por pessoa (estágio 89).
- Renda ou classe social (resposta dele: "Não, outra coisa").
- Pedir o CPF de novo a quem já se cadastrou.
- Recusar resposta de quem ainda está com o aceite antigo (ver regra 3).
- Guardar o e-mail da conta Google.

## Contratos

1. **Aceite.** `CONSENT_VERSION` passa a `"2026-12-05"` e `CONSENT_TEXT` a,
   palavra por palavra: "Autorizo o PoliMatch a usar meu CPF para garantir
   um voto por pessoa e a guardar minhas escolhas, o tempo que levo em cada
   uma, as pesquisas que abro, minha faixa de idade, meu gênero, meu estado
   e minha cidade. O resultado das pesquisas mostra esses dados somados. A
   equipe do PoliMatch pode analisá-los por pessoa, com o meu nome." A versão
   de antes fica em `CONSENT_VERSION_PREVIOUS` (`"2026-11-16"`).
2. **Municípios.** `shared/` ganha a lista dos municípios do IBGE: por
   estado, o código de 7 dígitos e o nome. Funções puras:
   `citiesOfState(state)` (lista `{ code, name }`, em ordem alfabética) e
   `isCityOfState(state, code)`. O arquivo de dados diz a fonte e a data em
   que foi lido. No aplicativo, a lista só é baixada quando o formulário
   precisa dela (não entra no pacote principal): vai num arquivo de dados à
   parte, que a tela busca; se a busca falha, a tela oferece tentar de novo.
3. **Cadastro novo.** `validateRegistration` passa a pedir `city` (o código
   do município, inteiro) quando `consentVersion` é a versão atual: cidade
   que não é do estado informado, ou ausente, recusa com
   `REGISTRATION_INVALID`, campo `city`. Com `consentVersion` igual à versão
   de antes, o pedido é conferido como antes, sem cidade (é o aplicativo em
   cache). Qualquer outra versão: `CONSENT_VERSION_MISMATCH`.
4. **Atualização.** `validateRegistrationUpdate({ state, city, consent,
   consentVersion })`: estado da lista, cidade daquele estado, `consent`
   igual a `true`, versão atual. Recusas com os mesmos códigos do cadastro.
5. **Banco.** Só aditivo: `cpf_registrations` ganha `city_code integer`
   (nula para quem ainda não informou). Tabela nova
   `cpf_consent_events` (`id bigserial`, `provider text NOT NULL`,
   `subject text NOT NULL`, `consent_version text NOT NULL`,
   `accepted_at timestamptz NOT NULL`), com um registro por aceite: o do
   cadastro e o de cada atualização. Na migração, cada cadastro existente
   ganha o registro do aceite que já tinha (versão e hora que estão na
   linha dele). Migração `2026-12-05-registration-city-consent-v2`. Cada
   conta tem no máximo um registro por versão do aceite, e o histórico
   pertence à conta, como o cadastro. Um cadastro gravado por um servidor de
   antes, depois da migração, ganha o registro do aceite antigo na
   instalação seguinte ou, se a pessoa atualizar antes disso, na própria
   atualização.
6. **Rotas.** `POST /api/registration` aceita `city` no corpo.
   `POST /api/registration/update`, com a sessão de quem já se cadastrou,
   corpo `{ state, city, consent, consentVersion }`, grava estado, cidade,
   versão do aceite e a hora, e responde `{ updated: true }`. Sem cadastro:
   a recusa de sempre (`CPF_REGISTRATION_REQUIRED`). Com o cadastro já em
   dia, responde `{ updated: true }` sem mudar nada e sem novo registro no
   histórico: a atualização vale uma vez por versão do aceite.
7. **Leitura.** As respostas de sorteio de lote (pesquisa do site e
   pesquisa criada) passam a trazer `registration: { current }`, com
   `current` verdadeiro quando a versão aceita é a atual e há cidade; quando
   não está em dia, vem também `state`, o estado que a pessoa informou, para
   a tela de atualização já abrir com ele. Nada do CPF e nada da cidade. O
   aplicativo de antes ignora o campo a mais.
8. **Formulário.** Depois do estado, o campo da cidade: a pessoa digita o
   começo do nome e escolhe na lista (acha com e sem acento, com maiúscula
   ou minúscula). Sem estado escolhido o campo fica parado; mudar o estado
   limpa a cidade. Não aceita texto que não é da lista. A nota embaixo do
   aceite deixa de dizer "Do PoliMatch só sai o resultado somado" e passa a
   dizer: "Não guardamos o número do CPF, só um código gerado a partir dele,
   para reconhecer um CPF repetido. Em público só aparece o resultado
   somado; a sua escolha só aparece no perfil que você ligar."
9. **Tela de atualização.** Quem já se cadastrou e não está em dia vê, antes
   de responder de novo (no lugar do duelo, como o cadastro), uma tela
   curta: "Atualize seu cadastro", o estado (já preenchido com o que ela
   informou), a cidade, o texto novo com a caixa de aceite e o botão
   "Continuar". Depois de gravar, a pessoa segue para o duelo de onde
   estava. Não há "agora não": navegar e ver resultado continuam livres. A
   tela aparece também quando a página retoma sozinha um lote em andamento.
   Com o servidor de antes, que não tem a rota de atualização, a pessoa
   segue para o duelo.
10. **Textos em volta.** "Como funciona" e o perfil deixam de dizer que só
    sai o resultado somado ou que ninguém vê as escolhas: passam a dizer o
    que aparece em público e, em "Como funciona", que a equipe do PoliMatch
    pode analisar as respostas por pessoa.

## Regras

1. Nada destrutivo no banco. Nenhuma linha de cadastro é apagada; o aceite
   antigo fica no histórico.
2. O número do CPF continua sem ser guardado nem pedido de novo.
3. O aplicativo em cache continua funcionando com o servidor novo: cadastra
   com o texto de antes, sem cidade, e responde. O servidor não recusa
   resposta por aceite antigo. Quem está assim passa pela tela de
   atualização quando abrir o aplicativo novo.
4. O aplicativo novo com o servidor de antes: o sorteio não traz
   `registration`; a página trata como em dia (não mostra a tela) e o
   cadastro novo, se recusado por versão, mostra o aviso de sempre.
5. A cidade é dado pessoal: não aparece em nenhuma tela pública, em nenhum
   resultado e em nenhuma resposta de API além da leitura da própria pessoa.
6. Visual mínimo, o mesmo do cadastro de hoje; sem verde com dourado.
7. Nenhum nome de pessoa real, CPF de verdade ou dado pessoal em teste,
   registro ou captura.

## Critérios de aceite

- `npm run test:shared`, `npm test --prefix app`, `npm test --prefix back`.
- As cinco suítes E2E em Chromium e WebKit.
- `test:integration`, `test:photo-survey`, `test:registration`,
  `test:profile` e `test:social` em banco descartável; o smoke do cadastro
  confere: cadastro novo com cidade; cidade de outro estado recusada;
  cadastro do aplicativo de antes (versão anterior, sem cidade) aceito;
  atualização que grava cidade e versão e deixa o histórico com os dois
  aceites; atualização sem cadastro recusada; a migração rodando duas vezes
  sem duplicar o histórico.
- E2E cobre: o cadastro novo com a cidade (digitar sem acento e escolher);
  trocar o estado limpa a cidade; a tela de atualização para quem está com
  o aceite antigo, uma vez só, e a volta ao duelo de onde estava; o
  servidor de antes (sorteio sem `registration`) sem tela de atualização.
- A lista de municípios tem os 27 estados e 5.570 ou mais municípios (o
  número exato sai da fonte, com a data).
- Capturas do cadastro com a cidade e da tela de atualização em 360×640 e
  390×844.

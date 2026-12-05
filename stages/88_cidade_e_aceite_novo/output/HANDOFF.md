# HANDOFF — ICM 88 (#377) — Cidade no cadastro e aceite novo

Branch `icm-88-cidade-e-aceite-novo`, base `main` em `76dd547`.
Decisão 0017. Migração só aditiva (uma coluna e uma tabela novas).

O primeiro commit do branch (`8403276`) é só de registro. Tudo o que este
estágio construiu está na árvore de trabalho, sem commit. A leitura
independente já aconteceu; os ajustes dela estão na seção "Ajustes depois
da leitura independente".

## O que foi feito

- **Aceite (`shared/registration.js`):** `CONSENT_VERSION` é `"2026-12-05"`,
  `CONSENT_VERSION_PREVIOUS` é `"2026-11-16"`. Os dois textos ficam em
  `CONSENT_TEXTS`, por versão; `CONSENT_TEXT` é o da versão atual. O texto
  novo foi conferido letra por letra contra o `CONTEXT.md` e a decisão 0017.
- **Municípios (`shared/`):**
  - `municipios-data.json`: os dados, gerados. Diz a fonte (`source`), a
    data da leitura (`readAt`), o total (`total`) e, por estado, o código de
    7 dígitos e o nome, em ordem de nome.
  - `scripts/build-municipios.mjs`: o roteiro que lê a resposta da API do
    IBGE (baixada à parte) e escreve o arquivo de dados. O teste refaz o
    arquivo pelo roteiro, a partir da própria lista, e confere letra por
    letra: prova a ordem e o formato, e que ninguém mexeu à mão. A resposta
    crua da API fica fora do repositório; no fim da construção o arquivo foi
    refeito a partir dela, na memória, e saiu igual ao do repositório.
  - `municipios-index.js`: `municipiosIndex(data)`, função pura que monta
    `citiesOfState(state)` e `isCityOfState(state, code)` a partir do
    conteúdo do arquivo. Arquivo em outro formato, vazio ou com total
    diferente do declarado para com erro.
  - `municipios.js`: o que o servidor e os testes importam
    (`citiesOfState`, `isCityOfState`, `MUNICIPIOS_SOURCE`,
    `MUNICIPIOS_READ_AT`).
  - `city-search.js`: a busca pelo nome (`cityKey`, `searchCities`,
    `cityByName`, `CITY_SUGGESTIONS_MAX` = 8).
- **Conferência (`shared/registration.js`):**
  `validateRegistration(input, { isCityOfState })` pede `city` (inteiro,
  município do estado) quando a versão é a atual; com a versão de antes
  confere como antes e devolve `city: null`; outra versão,
  `CONSENT_VERSION_MISMATCH`. `validateRegistrationUpdate(input,
  { isCityOfState })` confere estado, cidade do estado, aceite e a versão
  atual, com os mesmos códigos de recusa.
- **Banco (`back/src/registration-store.js`):** `cpf_registrations` ganha
  `city_code integer`, nula para quem não informou. Tabela nova
  `cpf_consent_events`, um registro por aceite. Cada cadastro que já existia
  ganha o registro do aceite que tinha, com a versão e a hora da linha dele.
  A atualização, antes de trocar a versão e a hora da linha, põe no
  histórico o aceite que a linha tinha, se ele ainda não estava lá.
  Migração `2026-12-05-registration-city-consent-v2`
  (`REGISTRATION_CITY_MIGRATION_ID`). Nenhuma coluna de antes muda e
  nenhuma linha é apagada.
- **Rotas (`back/src/http-app.js`):** `POST /api/registration` aceita
  `city`. `POST /api/registration/update`, nova, com a sessão de quem já se
  cadastrou: grava estado, cidade, versão e hora, põe o aceite no histórico e
  responde `{ updated: true }` (`updateRegistration`, no store). Sem
  cadastro: 403 `CPF_REGISTRATION_REQUIRED`. Com o cadastro já em dia:
  `{ updated: true }`, sem mudar nada e sem registro novo no histórico. As
  recusas de conferência saem como 400, com o campo em `current.field`
  (`registrationRefusal`).
- **Leitura (`back/src/photo-survey-store.js`, `back/src/social-store.js`):**
  o sorteio de lote, da pesquisa do site e da criada, traz
  `registration: { current: true }` ou `{ current: false, state }`. A regra
  de "em dia" é uma só, `registrationIsCurrent` (versão atual e cidade
  gravada). Nada do CPF e nada da cidade saem. A resposta de enviar o lote
  não leva o campo.
- **Campo da cidade (`app/src/city-field.js`, `app/src/photo-survey.css`):**
  uma caixa de texto com lista de sugestões embaixo (`role="combobox"`). A
  pessoa digita o começo do nome e escolhe: acha com e sem acento, com
  maiúscula ou minúscula, pelo começo de qualquer palavra do nome; mostra no
  máximo 8. Setas, Enter e Esc funcionam; o toque numa sugestão escolhe. O
  que vale é o código do município: texto que não é da lista não vira
  cidade. Sem estado o campo fica parado; trocar o estado limpa a cidade. É
  o mesmo campo no cadastro e na atualização.
- **A lista no aplicativo:** o arquivo de municípios é um arquivo à parte do
  build, com nome próprio. A página só guarda o endereço dele e o baixa com
  `fetch` (`loadCityLists`) quando um formulário com estado escolhido
  aparece. Enquanto chega, o campo diz "Carregando cidades…". Se não chega:
  "Não foi possível carregar a lista de cidades." com "Tentar de novo"; o
  resto do formulário segue funcionando.
- **Formulário (`app/src/registration-view.js`):** a cidade entra depois do
  estado; `registrationBody` manda `city` como inteiro. A nota embaixo do
  aceite tem o texto do contrato 8. Recusas: `REGISTRATION_INVALID` diz
  "Confira idade, gênero, estado e cidade."; a do campo `city`, "Escolha a
  sua cidade na lista.", com o foco no campo.
- **Tela de atualização (`app/src/registration-view.js`,
  `app/src/photo-survey-page.js`):** "Atualize seu cadastro", com a linha "O
  PoliMatch passou a pedir a cidade e atualizou o texto de autorização.", o
  estado já preenchido, a cidade, o texto novo com a caixa de aceite, o
  botão "Continuar" ("Atualizando…" enquanto grava) e "Voltar". Aparece no
  lugar do duelo quando o sorteio diz que o cadastro não está em dia
  (`registrationOutdated`, em `applyDraw`). O lote sorteado fica guardado
  (`pendingLot`); gravada a atualização, a pessoa vai para o duelo desse
  lote, sem novo sorteio. O CPF não aparece nem é pedido. Ver resultado e
  navegar não passam pela tela.
- **Aplicativo de antes e servidor de antes:** o aplicativo em cache
  cadastra com a versão de antes, sem cidade, e é aceito; ignora o campo
  `registration` do sorteio; o servidor não recusa resposta por aceite
  antigo. O aplicativo novo com o servidor de antes: sorteio sem
  `registration` é tratado como em dia; cadastro recusado por versão mostra
  o aviso de sempre; rota de atualização que não existe (404 sem código)
  deixa a pessoa seguir para o duelo.
- **Textos em volta (contrato 10):** `app/como-funciona.html` e a frase de
  abertura de "Meu perfil" com o perfil desligado
  (`app/src/my-profile-page.js`) passaram a falar do que aparece em público;
  "Como funciona" diz também que a equipe pode analisar as respostas por
  pessoa.
- **Registro:** `README.md` (tabela de rotas) e
  `docs/security/VOTE_ABUSE_POLICY.md`, versão 15, com a seção "Cidade no
  cadastro e aceite novo".

## Medidas

**Municípios.** 5.571 municípios em 27 estados, lidos em 05/12/2026 de
`https://servicodados.ibge.gov.br/api/v1/localidades/municipios`. O estado
com mais municípios tem 853 (MG); o DF tem 1. A resposta crua da API ficou
fora do repositório.

**Pacote do aplicativo**, no build de produção (bytes; entre parênteses, com
gzip, como o Vite informa):

| Arquivo                  | Antes (`76dd547`)   | Depois              |
| ------------------------ | ------------------- | ------------------- |
| `main-*.js` (principal)  | 100.538 (34,20 kB)  | 113.562 (38,36 kB)  |
| `municipios-data-*.json` | não existia         | 140.642 (49,90 kB)  |
| `main-*.css`             | 17.583              | 17.583              |
| `site-menu-*.css`        | 25,26 kB            | 26,28 kB            |

- O arquivo de municípios não é citado por nenhum HTML, e o pacote
  principal não leva nenhum nome de município: só o endereço do arquivo.
  Conferido no build final, nome por nome. Fora do principal, 27 palavras
  iguais a nomes de município aparecem em `profile-view-*.js` e em
  `creditos.html`: vêm dos textos das cartas e dos créditos, que este
  estágio não mudou.
- O principal cresceu 13.024 bytes (4,16 kB com gzip): o campo da cidade, a
  busca, a tela de atualização e os dois textos do aceite.
- Os números são do build feito depois dos ajustes da leitura independente
  (`main-BVOmPW6K.js`); antes deles o principal tinha 113.448 bytes.

**Testes de unidade:** `shared` 223 (eram 197), `app` 359 (eram 331), `back`
415 (eram 389).

**E2E (Chromium e WebKit):** `photo-duel` 34 (eram 26), `photo-survey` 46,
`site-shell` 68 (eram 67), `social` 15 (eram 14), `client-error-report`
passou. Os ajustes da leitura independente não mudaram a contagem: entraram
como conferências novas dentro de cenários que já existiam.

Tudo acima foi rodado de novo depois dos ajustes da leitura independente,
com o código final: as três suítes de unidade, os cinco smokes num banco
`polimatch88_test` recriado vazio, o build, as cinco suítes do E2E nos dois
navegadores e a linha da simulação do estágio 85.

## Escolhas novas do agente

1. **A conferência da cidade chega como argumento.** `validateRegistration`
   e `validateRegistrationUpdate` recebem `{ isCityOfState }`. Sem a função,
   nenhuma cidade passa: esquecer de entregá-la recusa o pedido. Assim
   `shared/registration.js` não importa a lista e segue leve no pacote
   principal.
2. **A lista viaja como arquivo de dados, baixado com `fetch`.** A
   orientação da construção falava em `import()`. No Chromium, um `import()`
   que falhou fica guardado e o navegador não busca o mesmo endereço outra
   vez: "Tentar de novo" nunca daria certo. Com `fetch` a nova tentativa
   busca de verdade. O servidor e os testes importam o mesmo arquivo.
3. **O arquivo de dados declara o total**, e quem lê recusa arquivo com
   contagem diferente, vazio ou em outro formato (uma página de erro com
   código 200, por exemplo). Lista pela metade não vira lista.
4. **Banco, além do contrato 5:** `cpf_consent_events` tem `UNIQUE
   (provider, subject, consent_version)`, chave para `player_identities`
   com `ON DELETE CASCADE` (como `cpf_registrations`) e `CHECK` de versão
   não vazia; `city_code` tem `CHECK` de 7 dígitos. O preenchimento do
   histórico roda a cada instalação e só entra onde falta (`WHERE NOT
   EXISTS`, para a instalação repetida não gastar um número da sequência
   por cadastro). Um cadastro gravado por um servidor de antes, depois da
   migração, ganha o registro do aceite antigo na instalação seguinte ou,
   se a pessoa atualizar antes disso, na própria atualização:
   `updateRegistration` grava o aceite que a linha tinha, com a versão e a
   hora dela, antes de trocá-los.
5. **Última barreira no store.** `registerCpf` só aceita a versão atual (com
   cidade do estado) e a de antes (sem cidade); outra versão sai como
   `CONSENT_VERSION_MISMATCH`. Com a versão de antes, o que vier em `city` é
   ignorado na conferência e nada é gravado em `city_code`.
6. **`registration` só no sorteio**, montado campo a campo
   (`registrationView`): o que quer que a leitura do cadastro devolva, só
   saem `current` e `state`.
7. **`socialStore` ganhou `registrationStatus`**, trocável em teste como
   `hasRegistration`, para o sorteio da pesquisa criada dizer o mesmo que o
   do site.
8. **Atualização com o cadastro em dia não muda nada**, mesmo que venha
   outra cidade: a troca de cidade depois de atualizado não existe neste
   estágio. A rota não conta no limite de tentativas do cadastro (o limite é
   do palpite de CPF, que aqui não entra).
9. **Onde a tela de atualização entra.** Num ponto só, em `applyDraw`, logo
   antes de o duelo ser desenhado. Vale também na retomada sem toque
   (recarregar a página no meio do lote): ali a pessoa já estava
   respondendo. O formulário de cadastro, na retomada sem toque, continua
   esperando o toque, como antes.
10. **Uma vez só.** A sessão que passou pela atualização entra em
    `updatedKeys` e não vê a tela de novo nesta página, mesmo que um sorteio
    seguinte ainda diga que falta atualizar.
11. **Servidor sem a rota de atualização:** a pessoa segue para o duelo,
    sem aviso. Só vale o 404 sem código, que é o que o servidor responde
    quando nenhuma rota casa. Um 404 com código (as pesquisas desligadas,
    por exemplo) é uma recusa: a pessoa fica na tela, com o aviso de erro.
12. **Recusas da atualização** (`registrationUpdateRefusal`): sessão vencida
    volta para a entrada; conta sem cadastro abre o formulário de cadastro
    com o motivo; cidade ou estado recusado, aceite, limite, sem rede e erro
    do servidor ficam na tela, cada um com o seu texto, e o que estava
    preenchido fica. Se a conta do aparelho muda com a tela aberta: "Você
    saiu da conta neste aparelho. Entre de novo para continuar."
13. **Busca:** primeiro as cidades cujo nome começa pelo que foi digitado,
    depois as que têm o trecho no começo de outra palavra; hífen vale
    espaço e apóstrofo some ("sao joao d", "ji parana"). No que a pessoa
    digita, um "d" sozinho antes de outra palavra junta-se a ela: "olho d
    agua", "olho dagua" e "olho d'agua" acham "Olho d'Água". Num estado de
    uma cidade só, ela já aparece sem digitar.
14. **O nome escrito por inteiro vale como escolha** quando a pessoa sai do
    campo ou envia, com ou sem acento. Outro texto fica na caixa, sem
    cidade, com o aviso "Escolha a cidade na lista.".
15. **A primeira sugestão já vem marcada**: Enter escolhe sem precisar de
    seta. Com a lista aberta, Enter não envia o formulário.
16. **Textos do campo:** "Escolha o estado primeiro", "Carregando cidades…",
    "Digite o começo do nome", "Lista de cidades indisponível", "Nenhuma
    cidade com esse nome neste estado.".
17. **A lista abre por cima do que vem embaixo** e não empurra o formulário.
    Se não cabe na parte visível, a página rola até o campo ficar no alto.
18. **A linha de aviso do campo está sempre na tela** (20 px, vazia quando
    não há o que dizer). Sem isso, o aviso que aparece quando a pessoa sai
    do campo moveria o botão "Concluir" debaixo do dedo, e o toque não
    valeria.
19. **Lista que falhou fica como falhou até a pessoa agir:** abrir a tela,
    trocar o estado ou tocar em "Tentar de novo". Redesenhar um aviso não
    pede a lista outra vez.
20. **Foco com o campo parado:** quando a recusa aponta para a cidade e o
    campo está parado (lista por chegar ou que não chegou), o foco vai para
    "Tentar de novo", se houver, ou para o título.
21. **E2E:** as quatro suítes com API simulada conferem o corpo do cadastro
    e da atualização com as regras e a lista de `shared/`. Em
    `photo-duel.mjs` entraram a opção `touch` e, fora do CI, o filtro
    `POLIMATCH_E2E_ONLY`.

## Diferenças para o contexto do estágio

Depois da leitura independente a coordenação acertou o `CONTEXT.md` e a
decisão 0017. O que era diferença e passou a estar no contexto: a lista
como arquivo de dados que a tela busca (contrato 2), o `registration` no
sorteio do lote (escopo), um registro por versão e o histórico da conta
(contrato 5), a tela de atualização na retomada sem toque e o servidor de
antes sem a rota (contrato 9), os textos em volta (contrato 10).

O que continua diferente:

- **`AGENTS.md`.** O `CONTEXT.md` o lista no registro. Quem construiu não o
  editou: a linha do ICM 88 já entrou no primeiro commit do branch
  (`8403276`); ela muda depois da publicação.
- **Contrato 5.** Além do que o contrato diz, `cpf_consent_events` tem
  chave para `player_identities` e `CHECK` de versão não vazia, e
  `city_code` tem `CHECK` de 7 dígitos (escolha 4).
- **Orientação da construção.** Ela falava em `import()` para a lista; foi
  `fetch` de um arquivo de dados (escolha 2).

## Ajustes depois da leitura independente

A leitura independente não foi feita por quem construiu. Não achou nada
que impedisse a entrega; os pedidos chegaram pela coordenação. O que foi
feito:

1. **Aceite antigo que podia sumir do histórico.** A atualização trocava a
   versão e a hora da linha e gravava só o aceite novo, contando que o
   antigo já estivesse no histórico. Não está quando a linha foi escrita
   por um servidor de antes depois da migração e a pessoa atualiza antes da
   instalação seguinte. Feito: `updateRegistration` lê também
   `consented_at` e grava no histórico o aceite que a linha tinha, com a
   versão e a hora dela, antes do `UPDATE`
   (`back/src/registration-store.js`). Coberto por um teste de unidade
   (`back/src/registration-store.test.js`) e por um caso do smoke: linha
   posta direto na tabela, sem registro no histórico, atualizada sem nova
   instalação; o histórico fica com os dois aceites, o antigo com a hora da
   linha.
2. **O preenchimento gastava um número da sequência por cadastro a cada
   instalação.** Feito: `WHERE NOT EXISTS` na seleção, com o `ON CONFLICT`
   mantido. O smoke confere a sequência: a instalação que acha um aceite
   por preencher gasta um número; a que não acha nada, nenhum; no esquema
   de teste da migração, duas instalações sobre dois cadastros param em 2.
   O banco em memória de `back/test-support/photo-survey-memory-db.js` não
   roda essa instalação; o teste de unidade confere o texto do comando.
3. **Textos que contradiziam o aceite novo.**
   a. `app/como-funciona.html`: a nota passou a ser "Em público aparecem
      só o resultado somado e o perfil que você ligar. A equipe pode
      analisar as respostas por pessoa. Do CPF fica só um código, nunca o
      número." O E2E (`site-shell.mjs`) confere o texto novo, e a página
      segue cabendo sem rolar em 360×640 e 390×844. Uma primeira versão,
      mais comprida (231 caracteres contra 168 da nota de antes), passava
      no macOS e deixou a página maior que a tela de 360×640 no Linux do
      CI; a nota que ficou tem 158 caracteres e, medida no navegador, nunca
      fica mais alta que a de antes.
   b. `app/src/my-profile-page.js`: "Ninguém vê as suas escolhas." passou a
      "Em público, ninguém vê as suas escolhas." O resto da frase ficou.
   c. A busca por outras frases do mesmo tipo em `app/` está na lista
      abaixo. Nenhuma outra foi mudada.
4. **404 da atualização.** Qualquer 404 fazia a pessoa seguir para o duelo.
   Feito: só o 404 sem código (`registrationUpdateRefusal`, em
   `app/src/registration-view.js`). Um teste novo no servidor
   (`back/src/registration-http.test.js`) confere que rota que não existe
   responde 404 sem código. As simulações do E2E passaram a responder a
   rota que falta como o servidor responde (uma página, sem código); antes
   mandavam um código que o servidor de verdade não manda.
5. **"olho d agua" não achava nada.** Feito em `shared/city-search.js`
   (`typedKey`): no texto digitado, um "d" sozinho antes de outra palavra
   junta-se a ela. Nenhum nome de município tem a palavra "d" sozinha, e um
   teste confere isso e que as outras buscas acham o mesmo, na mesma ordem
   e com o mesmo limite.

Deixado como está, por decisão da coordenação: a rota de atualização sem
limite de tentativas próprio; o `ALTER TABLE … ADD COLUMN IF NOT EXISTS` a
cada instalação.

**Frases de `app/` sobre quem vê as escolhas, lidas e deixadas como
estão** (nenhuma contradiz o aceite com clareza; ficam para o Stefan rever):

- `app/src/photo-survey-page.js`, título do cadastro: "Um CPF, uma pessoa.
  A sua escolha só aparece no perfil que você ligar." Usa "aparece", como a
  nota aprovada do formulário, que logo abaixo diz "Em público só aparece o
  resultado somado".
- `app/src/photo-survey-page.js`, resultado: "O geral só aparece quando 5
  delas escolhem ao menos uma foto, para não revelar a escolha de ninguém."
  e "O geral só aparece com 5 pessoas ou mais, para não revelar a escolha
  de ninguém." Falam do resultado público, como as duas frases de
  `app/src/social-view.js` que a coordenação mandou deixar.
- `app/src/my-profile-page.js`: "Prévia. Ninguém vê o seu perfil enquanto
  ele estiver desligado." (fala do perfil, não das escolhas) e "Perfil
  desligado. Ninguém mais vê as suas escolhas pelo link." (diz "pelo
  link").
- `app/src/social-page.js`: "Seu perfil está desligado. Ninguém vê o seu
  perfil nem as pesquisas que você criar…", "…ninguém a vê até você ligar o
  perfil." e "Ninguém vê esta pesquisa até você ligar o perfil." Falam do
  perfil e das pesquisas criadas.

## Limites conhecidos

- **Sem a lista, não há cadastro novo.** Se o arquivo de municípios não
  chega, a pessoa preenche o resto, mas o envio é recusado até a lista
  chegar. Não há saída sem cidade no aplicativo novo.
- **Quem está com o aplicativo em cache segue respondendo sem atualizar**
  (regra 3). Só passa pela tela quando abrir o aplicativo novo.
- **Trocar de cidade depois de atualizado não existe.**
- **A lista é a de 05/12/2026.** Município novo só entra rodando o roteiro
  de novo. Quando o arquivo mudar, ele ganha outro nome no build; uma
  página aberta antes dessa publicação pede o nome antigo, e "Tentar de
  novo" só resolve depois de recarregar.
- **`updatedKeys` vive na página.** Com um servidor que pede a atualização e
  não tem a rota, a tela volta depois de recarregar.
- **A busca é pelo começo da palavra.** Erro de digitação no meio do nome
  não acha a cidade. O espaço no lugar do apóstrofo só vale para o "d":
  "sant ana" não acha "Sant'Ana do Livramento", o único nome com apóstrofo
  de outro tipo ("santana" e "sant'ana" acham).
- **Corpo inválido responde 400 antes de a sessão ser conferida**, como no
  cadastro.
- **A cidade é declarada.** Ninguém confere se a pessoa mora onde disse
  (decisão 0017, riscos).

## Não conferido

- Celular de verdade: o toque na sugestão, a lista com o teclado aberto e a
  rolagem até o campo. O teste usou toque simulado, sem teclado na tela.
- O botão real do Google; nada foi feito em produção.
- Servidor de antes e aplicativo de antes de verdade: os dois são simulados
  (E2E com sorteio sem `registration` e rota 404; testes e smoke com a
  versão de antes, sem cidade).
- A migração só rodou em banco descartável, novo, e sobre um cadastro de
  antes criado pelo próprio smoke. Nunca sobre uma cópia do banco de
  produção.
- A imagem Docker e o nginx servindo o arquivo de municípios: só o `vite
  preview`. A configuração do nginx foi lida (cache longo em `/assets/`,
  gzip para JSON), não exercitada.
- O E2E no Linux do CI, onde a letra é outra: só rodou em macOS.
- Leitor de tela de verdade.
- `test:abuse`, `test:resilience`, os demais smokes do CI e o ensaio de
  backup não foram rodados.
- A lista do IBGE não foi comparada com outra fonte.
- Os ajustes da leitura independente não passaram por uma segunda leitura
  independente.
- As capturas (o cadastro com a lista aberta, o cadastro preenchido e a
  tela de atualização, em 360×640 e 390×844) são do Chromium, com API
  simulada, da rodada final do E2E. Ficaram fora do repositório e ninguém
  além de quem construiu as olhou.

## Ordem de publicação

API antes do app. A API nova sobe a migração aditiva na partida. Com a API
nova e o app de antes, nada muda para a pessoa. Com o app novo, entram a
cidade no cadastro e a tela de atualização. O app novo com a API de antes
teria o cadastro recusado por versão (o aviso de sempre): por isso a ordem.

## Depende do Stefan

- Testar no celular: fazer um cadastro novo escolhendo a cidade; com uma
  conta já cadastrada, passar pela tela de atualização e ver se volta ao
  duelo de onde estava.
- Rever as escolhas 1 a 21 acima, em especial a tela de atualização na
  retomada sem toque (9), os textos do campo (16) e o cadastro que não
  fecha sem a lista de cidades (limites).
- Rever as frases sobre quem vê as escolhas que foram lidas e deixadas como
  estão (lista em "Ajustes depois da leitura independente").
- Mesclar e publicar seguem a autorização permanente de 03/12/2026, com o
  CI verde.

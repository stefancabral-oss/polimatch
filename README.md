# PoliMatch

PoliMatch é um jogo web casual de comparação entre personalidades públicas. A pessoa escolhe sua preferida entre quatro cartas, recebe uma nova rodada imediatamente e acompanha seu ranking pessoal. Superfícies agregadas permanecem retidas por padrão enquanto a decisão humana da issue #177 estiver pendente.

**Direção desde 12/11/2026:** o PoliMatch caminha para ser uma pesquisa de preferência por foto (issue #318, [registro de decisão](docs/decisions/0001-pesquisa-de-preferencia-por-foto.md)). A primeira etapa de produto é a #324 ([decisão 0002](docs/decisions/0002-ordem-de-construcao-e-cartas-com-moldura.md)): desde 14/11/2026 a pesquisa de Política está publicada em endereço próprio, fora do menu. A [decisão 0003](docs/decisions/0003-a-pesquisa-vira-a-capa.md) fez dela a capa do site e tirou as páginas do produto anterior (#331): a troca está no ar desde 14/11/2026, e o código dessas páginas saiu de `app/` em seguida (as imagens delas e alguns restos ficaram; ver o HANDOFF do estágio 69). As rotas do jogo anterior continuam na API. A exibição dos cinco primeiros e a entrega de resultado somado dependem de etapas e decisões ainda abertas. A seção abaixo descreve o produto anterior, que saiu do site em 14/11/2026; a correção dos números dela é da [ICM 61] #303. Desde a [decisão 0004](docs/decisions/0004-cadastro-obrigatorio-com-cpf.md), de 16/11/2026 ([ICM 71] #336), a regra é que só responde uma pesquisa quem entrou com Google e fez o cadastro com CPF; o código que exige isso está publicado desde 16/11/2026, e a recusa não foi exercitada em produção pelo agente (ver o HANDOFF do estágio 71).

## Produto atual

- Interface reconstruída na direção `Malaquita 2026 / Digital First`.
- Aplicação online-only: um voto só altera a tela depois da confirmação do servidor.
- Rodada do dia com dez escolhas fixas de quatro cartas, iguais para todos na mesma data editorial de São Paulo; o progresso retoma no slot autoritativo.
- Duelo contínuo; o ranking abre apenas quando a pessoa pedir.
- Toque na carta escolhe; pressão longa abre a ficha educativa sem votar.
- Carta padrão neutra para todos.
- Chromas são personalizações pessoais e futuras; não alteram Elo, pareamento ou voto.
- O acesso com Google é opcional: preserva o jogador anônimo atual e permite recuperar o mesmo progresso em outro aparelho.

O catálogo mestre possui 125 pessoas:

- `Eleições 2026`: 100 nomes políticos no assunto ativo;
- `Influenciadores`: 25 perfis preparados para a próxima área;
- `Escândalos e acontecimentos`: estrutura anunciada, ainda sem curadoria ativa.

Os 125 perfis estão em revisão editorial. O catálogo de 1.500 Chromas contém 12 rascunhos por pessoa e permanece fora do fluxo público até passar por fonte, arte e aprovação.

## Estrutura

```text
app/       frontend Vite/PWA
back/      API Express e persistência PostgreSQL
shared/    catálogo canônico e cálculos compartilhados (Elo, pesquisa por foto, contas do painel interno)
mobile/    apps de iPhone e Android (Capacitor) em volta do mesmo app web; veja mobile/README.md
stages/    contexto, entradas, auditorias e handoff do programa ICM
```

O frontend antigo em `front/` foi removido na reconstrução. Seu histórico continua disponível no Git.

## Desenvolvimento

Requisitos: Node.js 20+, npm e PostgreSQL para executar a API.

```sh
npm install --prefix app
npm install --prefix back
```

API:

```sh
DATABASE_URL=postgresql://usuario:senha@localhost:5432/polimatch \
GOOGLE_CLIENT_ID=seu-cliente-web.apps.googleusercontent.com \
npm run dev:back
```

App:

```sh
npm run dev:app
```

Por padrão, o Vite abre o app em `http://localhost:5174` e encaminha `/api` para `http://localhost:3001`.

## Testes e build

```sh
npm test
npm run build
```

O app compilado fica em `app/dist`.

## Catálogo editorial

As fontes de edição estão em `stages/10_rebuild_eleicoes_2026/input/`. Para reconstruir deterministicamente o catálogo de pessoas e o rascunho de Chromas:

```sh
npm run build:catalog --prefix back
```

Saídas:

- `shared/elections-2026.json`: 125 pessoas e seus perfis;
- `stages/10_rebuild_eleicoes_2026/output/chromas-catalog-draft.json`: 1.500 Chromas bloqueadas como rascunho.

Não edite essas saídas manualmente. Corrija a entrada e execute o importador novamente.

O contrato de `role`, `party`, `primaryArea`, `contextAffiliation` e da proveniência por atributo está em `docs/data/CATALOG_TAXONOMY.md`. `npm run test:shared` valida a fonte e confirma que o artefato gerado continua sincronizado.

## API

| Método | Rota | Função |
|---|---|---|
| `GET` | `/api/health` | saúde da API e do PostgreSQL |
| `GET` | `/api/capabilities` | estado fail-closed dos quatro escopos de publicação agregada; sempre `no-store` |
| `GET` | `/api/topics` | assuntos ativos e anunciados |
| `GET` | `/api/candidates?topic=eleicoes-2026` | pessoas da curadoria |
| `GET` | `/api/ranking?topic=eleicoes-2026` | ranking agregado; exige receipt válida de `global-ranking` |
| `POST` | `/api/player` | cria identidade anônima e chave de recuperação |
| `GET` | `/api/player/state?topic=eleicoes-2026` | ranking pessoal; exige chave Bearer |
| `GET` | `/api/daily-session?topic=eleicoes-2026` | edição diária e progresso autoritativo do jogador; exige chave Bearer |
| `GET` | `/api/daily-cut?topic=eleicoes-2026&date=AAAA-MM-DD` | recorte agregado imutável; exige receipt válida de `daily-distribution` |
| `POST` | `/api/daily-prediction` | registra previsão separada; exige receipt válida de `prediction-reveal` |
| `GET` | `/api/daily-prediction-results?topic=eleicoes-2026` | revela apuração fechada; exige Bearer e receipt válida de `prediction-reveal` |
| `POST` | `/api/auth/google` | valida a credencial Google no servidor, liga a conta ao jogador atual e emite uma sessão própria; se o e-mail conferido da conta está em `POLIMATCH_PANEL_EMAILS`, a sessão abre o painel interno por 12 horas e a resposta traz `panel: true` (senão o campo não vem); é o único sinal que o servidor dá: em toda entrada o aplicativo grava ou apaga uma marca no aparelho, e o menu mostra "Painel" por ela, sem pedido ao servidor; o e-mail não é gravado, não vai para log e não volta na resposta ([ICM 89] #381) |
| `POST` | `/api/auth/logout` | revoga a sessão própria atual |
| `POST` | `/api/daily-vote` | confirma o próximo slot diário por `editionId`, `slot`, `winnerId` e `answerId`; a ordem das cartas nunca vem do cliente |
| `POST` | `/api/round-vote` | confirma uma escolha entre quatro pessoas numa transação; exige `roundId`, `winnerId`, quatro `candidateIds` únicos e `playerVersion` |
| `GET` | `/api/photo-surveys/:surveyId` | definição pública de uma pesquisa por foto e se ela está aberta; as três rotas de pesquisa respondem 404 `PHOTO_SURVEYS_DISABLED` enquanto `PHOTO_SURVEYS_ENABLED` não for `true` ([ICM 68] #324) |
| `POST` | `/api/photo-surveys/:surveyId/draw` | emite ou devolve a rodada do jogador (sorteio de cartas e resposta, se já houver), com `round`, `progress` e `lastAnswered`; `next: true` no corpo pede a rodada seguinte enquanto houver confronto por ver ([ICM 75] #350); exige sessão de conta Google com cadastro com CPF, senão 403 `CPF_REGISTRATION_REQUIRED` ([ICM 71] #336); a resposta traz `registration: { current }` e, com o cadastro por atualizar, também `state`, sem cidade e sem nada do CPF ([ICM 88] #377) |
| `POST` | `/api/photo-surveys/:surveyId/response` | grava uma única vez a resposta de uma rodada, por `answerId`, `pickIds`, `championId` e `round` (opcional), conferida contra o sorteio da rodada; mesma exigência do sorteio |
| `GET` | `/api/photo-surveys/:surveyId/result` | resultado da própria pessoa na pesquisa: `surveyId`, `answeredRounds` e `ranking` (`cardId`, `points`, `finalWins`, `screenWins`), pelas rodadas respondidas; só lê; mesma exigência do sorteio ([ICM 76] #354) |
| `GET` | `/api/me/profile` | perfil da conta Google da sessão: `enabled`, `handle`, `consentVersion`, `consentedAt`, `surveys`, `firstPlaces` e `canEnable`; cadastro não exigido para ler; sem conta, 403 `GOOGLE_ACCOUNT_REQUIRED` ([ICM 76] #354) |
| `PUT` | `/api/me/profile` | liga ou desliga o perfil, troca o nome e as pesquisas marcadas: `enabled`, `handle`, `surveys` e `consentVersion`; ligar exige o aceite atual e nome livre (409 `PROFILE_HANDLE_TAKEN`); exige conta com cadastro com CPF ([ICM 76] #354) |
| `GET` | `/api/profiles/:handle` | perfil público, sem sessão e sem cache: o nome e, por pesquisa marcada com rodada respondida, `surveyId`, `subject`, `question` e a primeira colocada; desligado e inexistente respondem igual, 404 `PROFILE_NOT_FOUND`; as quatro rotas do estágio 76 seguem `PHOTO_SURVEYS_ENABLED` ([ICM 76] #354) |
| `POST` | `/api/registration` | cadastro com CPF da conta Google da sessão: `cpf`, `ageRange`, `gender`, `state`, `city` (código do município no IBGE, do estado informado), `consent` e `consentVersion`; um CPF por conta e uma conta por CPF; o número do CPF não é guardado, só um código; cinco tentativas por conta por dia ([ICM 71] #336); com a versão anterior do aceite o pedido vale sem `city`, para o aplicativo em cache ([ICM 88] #377) |
| `POST` | `/api/registration/update` | atualização do cadastro de quem já se cadastrou: `state`, `city`, `consent` e `consentVersion` (a atual); grava estado, cidade, versão e hora do aceite e responde `{ updated: true }`; com o cadastro já em dia responde igual e não muda nada; sem cadastro, 403 `CPF_REGISTRATION_REQUIRED`; não pede o CPF ([ICM 88] #377) |
| `GET` | `/api/panel/overview` | painel interno, só de leitura ([ICM 89] #381, [decisão 0018](docs/decisions/0018-painel-interno-dos-dados.md)): totais, pesquisas e os últimos 14 dias. As sete rotas `/api/panel/*` só respondem à sessão marcada na entrada com Google de uma conta de `POLIMATCH_PANEL_EMAILS`, por 12 horas; para qualquer outro pedido, de qualquer método, a resposta é a de uma rota que não existe (o 404 do Express, sem `code`). Respostas `no-store`; cada leitura grava antes uma linha em `panel_access_events`, com o alvo só quando ele tem o formato certo (senão `invalido`); 429 `PANEL_RATE_LIMITED` acima de 120 pedidos por minuto de quem lê |
| `GET` | `/api/panel/surveys/:surveyId` | uma pesquisa, do site ou criada: pessoas, lotes, duelos, cada carta (em quantos duelos apareceu, em quantos foi escolhida, de quantas pessoas é a primeira escolha), a primeira escolha por estado, cidade, idade e gênero, e as duplas mais demoradas; nos recortes, quem não está com o cadastro em dia só entra num valor quando pelo menos 5 dessas pessoas têm o mesmo valor (com menos, vira só uma contagem em `cutsWithheld`, sem carta), e a cidade só entra de quem está em dia; 404 `PANEL_SURVEY_NOT_FOUND` |
| `GET` | `/api/panel/surveys/:surveyId/groups` | os grupos pela primeira escolha, com o perfil somado e a carta que vem logo depois, e "contra a corrente"; nome só de quem aceitou o texto atual do cadastro, os outros só contam; o perfil somado segue a mesma regra do recorte pequeno (`profileWithheld`) |
| `GET` | `/api/panel/crossings?a=&b=` | de quem respondeu as duas pesquisas: a primeira escolha numa contra a primeira escolha na outra; 400 `PANEL_CROSSING_INVALID` com a mesma pesquisa nos dois lados |
| `GET` | `/api/panel/people?q=&cursor=` | pessoas com o cadastro em dia, de 50 em 50, da resposta mais recente para a mais antiga; `q` procura no nome, no nome do perfil e na cidade; 400 `PANEL_CURSOR_INVALID` |
| `GET` | `/api/panel/people/:id` | uma pessoa com o cadastro em dia: o cadastro (sem CPF e sem e-mail), a ordem dela em cada pesquisa, os duelos de cada lote com o tempo e os toques em sugestão; quem não está em dia responde como quem não existe, 404 `PANEL_PERSON_NOT_FOUND` |
| `GET` | `/api/panel/access` | as últimas 100 leituras do painel: quando, qual rota, qual pesquisa ou pessoa (ou `invalido`, quando o que veio no endereço não tinha formato de código) e o primeiro nome de quem leu |

Exemplo do corpo atual:

```json
{
  "roundId": "550e8400-e29b-41d4-a716-446655440000",
  "winnerId": "lula",
  "candidateIds": ["lula", "jair-bolsonaro", "anitta", "neymar-jr"],
  "topicId": "eleicoes-2026",
  "playerVersion": 3
}
```

O PostgreSQL guarda somente hashes das chaves de recuperação e sessões. O token de identidade do Google não é persistido; a ligação usa o `sub` validado pelo servidor. A rodada é idempotente e imutável; ela avança a escolha uma vez e mantém três comparações Elo vinculadas ao mesmo `roundId`. Escritas exigem sessão emitida pelo servidor e seguem a [política de integridade do voto](docs/security/VOTE_ABUSE_POLICY.md).

Respostas de voto usam o contrato V2: o canal pessoal fica em `player`/`round`/`vote`; qualquer publicação autorizada fica exclusivamente em `publicAggregate`. Não há fallback V1. O gate completo, o formato de autoridade externa e o limite jurídico do mecanismo estão em [Gate de publicação agregada](docs/legal/AGGREGATE_PUBLICATION_GATE.md).

A edição diária persiste ruleset, versão da ficha pública (`catalogSchema`), janela, dez slots e o snapshot editorial completo antes do primeiro jogador. Retirar uma pessoa ou ampliar a projeção da API corrente não reescreve a edição aberta nem seu recorte: sessões históricas e cortes publicados continuam autoexplicativos pelo snapshot e seus hashes. `daily-four-card-v1@1` permanece selado com `candidate-public-v1`; datas ainda não materializadas usam `daily-four-card-v2@2` com `candidate-public-v2`. Somente sessões concluídas em `10/10` entram no recorte público.

## Deploy no Dokploy

API:

- contexto: repositório inteiro;
- Dockerfile: `back/Dockerfile`;
- porta: `3001`;
- variável obrigatória: `DATABASE_URL`;
- segredo obrigatório de produção: `VOTER_NETWORK_SECRET=<valor aleatório com ao menos 32 caracteres>`;
- topologia obrigatória de produção: `TRUST_PROXY_HOPS=<quantidade exata de proxies confiáveis até a API>`;
- para o login: `GOOGLE_CLIENT_ID=<OAuth Web Client ID>`. Desde o cadastro obrigatório ([ICM 71] #336) ele é necessário para a pesquisa por foto: sem ele ninguém entra e, portanto, ninguém responde. O boot não falha sem a variável;
- para o painel interno ([ICM 89] #381): `POLIMATCH_PANEL_EMAILS=<e-mails das contas Google que abrem o painel, separados por vírgula>`. Sem a variável, ou com ela vazia, o painel está desligado para todos e as rotas `/api/panel/*` respondem como rota que não existe. A lista é lida a cada pedido: esvaziar desliga na hora; tirar um e-mail deixa de marcar as entradas novas, e uma sessão já marcada segue abrindo até completar as 12 horas dela. O valor só existe no servidor: não vai para o banco, para log nem para o repositório;
- `VOTER_NETWORK_SECRET` também gera o código de cada CPF cadastrado: trocar ou perder o valor desfaz a regra de uma conta por CPF para os cadastros antigos (`docs/ops/DR.md`);
- enquanto o ledger editorial estiver vazio, a autoridade editorial externa permanece ausente e o catálogo fica fechado;
- antes de publicar qualquer decisão editorial, injetar `EDITORIAL_AUTHORITY_PUBLIC_JWK`, `EDITORIAL_AUTHORITY_ISSUER`, `EDITORIAL_AUTHORITY_KEY_ID` e `EDITORIAL_AUTHORITY_RECEIPTS`; recibos inválidos ou ausentes mantêm default-deny;
- origem padrão de produção: somente `https://polimatch.com.br`; ambientes adicionais exigem `APP_ORIGINS=https://polimatch.com.br,https://staging.exemplo`. As origens dos apps de iPhone e Android (`capacitor://localhost` e `https://localhost`, [ICM 92] #386) ficam no código e valem sempre, com ou sem `APP_ORIGINS`; não é preciso pôr nenhuma delas na variável;
- healthcheck: `GET /api/health`.
- logs: uma linha JSON por requisição no stdout, sem IP nem token, e uma linha `client_error` para cada erro relatado pelo navegador em `POST /api/client-errors`; prazos do banco ajustáveis por `PG_*_TIMEOUT_MS`. Campos, consultas e o alarme externo estão em [Monitoramento e alertas](docs/ops/MONITORING.md);
- revisão do release: construa a imagem da API com `--build-arg SOURCE_COMMIT=<SHA completo do checkout>`; o Dockerfile grava a revisão no artefato e a receipt deve conter o mesmo `releaseRevision`;
- publicação agregada: `AGGREGATE_AUTHORITY_RECEIPTS=<array JSON>` é a única entrada operacional. JWK, emissor e `keyId` precisam estar previamente pinados no artefato versionado; enquanto o keyring estiver vazio ou qualquer vínculo falhar, todos os escopos permanecem bloqueados.

App:

- contexto: repositório inteiro;
- Dockerfile: `app/Dockerfile`;
- porta: `80`;
- build arg: `VITE_API_URL=https://api.polimatch.com.br`;
- para o botão oficial do Google: `VITE_GOOGLE_CLIENT_ID=<mesmo OAuth Web Client ID>`. Desde o [ICM 71] ele é necessário para responder: sem ele a entrada da pesquisa diz que não dá para entrar agora, e o build não falha;
- revisão do release: `--build-arg SOURCE_COMMIT=<mesmo SHA completo da API>`; o build grava `/version.json` e a meta `polimatch-release`. Sem ele, o app sai com `sha: "unknown"`. O Dokploy não preenche esse valor sozinho; veja [Release e CI](docs/ops/RELEASE.md).

No Google Cloud, o cliente OAuth deve ser do tipo aplicação Web e autorizar a origem JavaScript `https://polimatch.com.br`. Se as duas variáveis de Google estiverem ausentes, nenhuma entrada quebrada é exibida, mas ninguém consegue responder a pesquisa por foto: a capa continua aberta e a entrada avisa que não dá para entrar agora.

O contrato de voto V2 é incompatível com frontend/backend antigos em rolling mix. Faça deploy coordenado do par construído do mesmo commit e rollback também coordenado; a ordem, os smokes e a proibição de fallback V1 estão documentados no [gate de publicação agregada](docs/legal/AGGREGATE_PUBLICATION_GATE.md#deploy-coordenado-do-contrato-v2).

O domínio público `polimatch.com.br` aponta para o app; `api.polimatch.com.br`, para a API. HTTPS é obrigatório para o PWA. A publicação só deve ocorrer depois do gate visual e fotográfico.

Backup externo do PostgreSQL, ensaio de restauração e reconstrução do ambiente: [docs/ops/BACKUP.md](docs/ops/BACKUP.md) e [docs/ops/DR.md](docs/ops/DR.md). O piso de rollback da API está no [ROLLBACK.md](stages/08_release_deploy_observabilidade/output/ROLLBACK.md).

## Fonte de verdade

Decisões e estado da reconstrução:

- `CONTEXT.md`
- `docs/decisions/0001-pesquisa-de-preferencia-por-foto.md` e as decisões seguintes da mesma pasta (0002 a 0008)
- `stages/67_photo_survey_direction/CONTEXT.md`
- `stages/10_rebuild_eleicoes_2026/CONTEXT.md`
- `stages/10_rebuild_eleicoes_2026/output/HANDOFF.md`
- `stages/10_rebuild_eleicoes_2026/output/verification.json`
- `stages/11_google_login/CONTEXT.md`
- `stages/11_google_login/output/HANDOFF.md`

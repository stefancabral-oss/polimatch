# Política de integridade do voto público

Status: política normativa da API do PoliMatch, versão 18, vinculada às issues #170, #179, #282, #324, #336, #350, #354, #358, #362, #367, #369, #371, #373, #375, #377, #381, #382 e #386.

Esta política existe para que o placar público seja um painel de preferências declaradas com limites conhecidos. Ela não transforma o resultado em pesquisa eleitoral nem prova que cada jogador corresponde a uma pessoa única.

## Quem pode votar

- Leituras de catálogo e perfis continuam públicas. Ranking, distribuição diária, revelação de previsões e futura comparação de espelho ficam retidos por padrão e seguem o [gate de publicação agregada](../legal/AGGREGATE_PUBLICATION_GATE.md).
- Uma escrita no ranking só é aceita quando vinculada a um jogador existente por um token opaco emitido pelo servidor (`pm2_` para visitante anônimo ou `pms_` para sessão Google).
- Requisições sem token, com token inválido ou expirado não alteram o ranking.
- Um login Google verificado é ligado a um único jogador por `provider + subject`; trocar de sessão não cria um novo histórico para a mesma identidade.
- O servidor persiste apenas o hash dos tokens. Tokens e endereços IP brutos não entram em logs nem no banco.

## Quanto cada jogador pode votar

Somente escolhas novas consomem cota. Repetir o mesmo `roundId` livre ou `answerId` diário com a mesma escolha é uma recuperação idempotente e não consome outra unidade.

| Escopo | Limite | Janela | Resultado ao exceder |
|---|---:|---|---|
| jogador | 8 escolhas | minuto do PostgreSQL | HTTP 429, `VOTE_RATE_LIMITED` |
| jogador, total | 30 escolhas | dia editorial de São Paulo | HTTP 429, `VOTE_DAILY_LIMIT` |
| jogador, rodada do dia | 10 escolhas | janela persistida da edição diária | HTTP 429, `DAILY_CHOICE_LIMIT` |
| jogador, conjunto não diário: livre, aquecimento e desempate | 20 escolhas compartilhadas | dia editorial de São Paulo | HTTP 429, `FREE_CHOICE_LIMIT` |
| pseudônimo de rede | 3 novos jogadores anônimos | dia editorial de São Paulo | HTTP 429, `PLAYER_ISSUANCE_LIMIT` |

Uma escolha entre quatro gera três comparações Elo, mas consome uma unidade; uma escolha entre duas também consome uma unidade. Na consolidação #182 de 17/09/2026, aquecimento e desempate usam o mesmo conjunto não diário do modo livre: três votos no aquecimento deixam dezessete escolhas para livre/desempate nessa data editorial. Esgotar esse conjunto impede novos votos nos três modos até a próxima data, mas preserva as dez escolhas diárias. Os nomes históricos `freeChoices` e `FREE_CHOICE_LIMIT` identificam esse conjunto compartilhado na API; não prometem vinte escolhas adicionais em quatro cartas. Os limites numéricos e snapshots anteriores permanecem inalterados.

A cota total é 30. A edição diária usa exatamente seus `opensAt` e `closesAt` persistidos; os modos não diários calculam a mesma janela no relógio injetado pela aplicação. Apenas o bucket de minuto usa `now()` do PostgreSQL.

Na migração da cota antiga por dia UTC, os buckets legados que se sobrepõem ao dia editorial são somados conservadoramente ao contador total v2, limitado a 30. A aproximação pode bloquear cedo, mas nunca concede uma segunda franquia de 30 escolhas durante o deploy.

A cota de jogos novos por rede usa a mesma janela das cotas por jogador: começa à meia-noite de São Paulo e o `Retry-After` da recusa conta os segundos até a próxima meia-noite, não 24 horas fixas. Na troca da janela antiga por dia UTC, o contador legado que se sobrepõe ao dia editorial é herdado, limitado a 3, para o dia do deploy não abrir uma segunda franquia para a mesma rede.

O login Google não consome a cota de jogos novos por rede, de propósito: ele é a saída para quem compartilha a rede com muita gente (CGNAT de operadora, Wi-Fi de escola ou escritório) e encontrou o limite anônimo esgotado. A identidade Google continua ligada a um único jogador por `provider + subject`, e as cotas por jogador valem igualmente para essa sessão. O smoke `back/scripts/vote-abuse-smoke.mjs` prova que um subject novo sem token entra mesmo com a rede esgotada, sem criar nem alterar contador de rede. Fechar essa saída, ou dar a ela uma cota própria, exige nova decisão versionada.

As recusas de criação de jogador são contadas na tabela agregada `quota_rejections_daily` (`day`, `scope`, `code`, `count`), fora da transação revertida. Ela não guarda IP, pseudônimo de rede, jogador nem token, e é retida por 400 dias para comparar períodos; os contadores por rede continuam sendo apagados depois de 8 dias.

O pseudônimo de rede é `HMAC-SHA-256(identidade de rede normalizada, VOTER_NETWORK_SECRET)`. IPv4 usa o endereço canônico; IPv6 usa o prefixo `/64`, para que endereços temporários da mesma rede não multipliquem cotas. Entradas de proxy que não sejam IP válidos caem numa identidade comum e não podem fabricar pseudônimos arbitrários. A cota de emissão por rede não é usada sozinha: ela limita a multiplicação de tokens, enquanto as cotas persistentes por jogador limitam a escrita. O segredo deve ser próprio do ambiente de produção e não pode ser versionado.

Alterar qualquer número exige nova decisão versionada, teste e registro no handoff; não é ajuste operacional silencioso. A revisão do limite de 3 jogos novos por rede é a decisão Q4 da issue #277 e continua pendente; a versão 3 muda só a janela e a contagem das recusas.

## Resposta de pesquisa por foto

A versão 4 acrescenta a pesquisa por foto ([ICM 68] #324). Ela não muda nenhum número das seções acima.

- A resposta de uma pesquisa é uma por identidade e por pesquisa. Identidade é o jogador mais os jogadores anônimos incorporados a ele no login Google. (Versão 6: uma por identidade, por pesquisa e por rodada. Ver "Rodadas da pesquisa por foto", abaixo.)
- O banco garante uma linha por jogador e pesquisa. Uma identidade pode acabar com mais de uma linha quando dois jogadores que já tinham respondido são ligados depois. Nesse caso vale a mais antiga, e qualquer contagem futura precisa contar por identidade, não por linha. (Versão 6: isto descreve a rodada 1. As rodadas seguintes ficam em tabelas próprias, com uma linha por jogador, pesquisa e rodada.)
- O servidor emite o sorteio das cartas uma vez por jogador e pesquisa. A resposta só é aceita se bater com esse sorteio: cada escolha na tela em que a carta foi mostrada, e a escolhida final entre as escolhidas. As cartas mostradas nunca vêm do cliente. (Versão 6: o sorteio é emitido uma vez por jogador, pesquisa e rodada, e a resposta é conferida contra o sorteio da rodada dela.)
- Repetir a mesma resposta é uma recuperação idempotente e devolve o recibo original. Outra escolha depois da primeira é recusada com HTTP 409, `PHOTO_SURVEY_ALREADY_ANSWERED`, e não regrava. (Versão 6: as duas regras valem por rodada.)
- Sorteio e resposta são gravados em tabelas próprias, imutáveis como os votos. Não há troca depois de confirmar.
- A resposta não consome a cota de 30 escolhas, não entra no limite de 8 escolhas por minuto e não altera o ranking nem o Elo. A emissão do sorteio também não consome cota.
- Fora da janela da pesquisa, sorteio novo e resposta são recusados com HTTP 409, `PHOTO_SURVEY_CLOSED`. (Versão 6: o pedido de rodada nova fora da janela não é erro: devolve a última rodada respondida e não emite outra.)
- Quem apaga os dados do aparelho vira outro jogador e pode responder de novo. O que limita isso é a cota de 3 jogos novos por rede descrita acima. O cadastro por CPF, previsto na decisão 0001, é o que fecha essa porta, e não faz parte desta versão. (Versão 5: essa porta fecha na pesquisa por foto. Ver "Cadastro com CPF", abaixo.)
- Um jogador anônimo que recebeu o sorteio de uma pesquisa, com ou sem resposta, e depois entra numa conta Google já existente é ligado à conta mesmo sem ter escolhas no jogo. A chave anônima deixa de valer, então uma aba aberta com ela não grava outra resposta. Nesse caso nada do jogo é somado: ranking, versão e Chromas da conta ficam como estavam.
- O recibo (`answerId`) é único entre todas as respostas. Um recibo já usado por outra pessoa é recusado com HTTP 400, mesmo em requisições simultâneas. (Versão 6: único entre as respostas de todas as rodadas; o recibo de uma rodada também não serve para outra rodada da mesma pessoa.)
- Nenhuma rota devolve soma de respostas. O [gate de publicação agregada](../legal/AGGREGATE_PUBLICATION_GATE.md) continua valendo.
- As rotas da pesquisa nascem desligadas. Só `PHOTO_SURVEYS_ENABLED=true` no ambiente da API as liga; sem isso respondem HTTP 404, `PHOTO_SURVEYS_DISABLED`, e nada é gravado.

## Cadastro com CPF

A versão 5 acrescenta o cadastro obrigatório ([ICM 71] #336, decisão 0004). Ela não muda nenhum número das seções acima.

- O sorteio e a resposta de uma pesquisa por foto só valem para a sessão de uma conta Google que tenha cadastro com CPF. Sem sessão: HTTP 401. Com chave de visitante anônimo, ou com conta sem cadastro: HTTP 403, `CPF_REGISTRATION_REQUIRED`, e nada é emitido nem gravado. A recusa vale também para ler a resposta já dada.
- A definição pública de cada pesquisa continua aberta a qualquer visitante.
- O cadastro (`POST /api/registration`) só é aceito com sessão de conta Google. Com chave de visitante anônimo: HTTP 403, `GOOGLE_ACCOUNT_REQUIRED`.
- Um CPF por conta e uma conta por CPF. Um CPF já cadastrado em outra conta é recusado com HTTP 409, `CPF_ALREADY_REGISTERED`, também em pedidos simultâneos. A mesma conta repetindo o próprio CPF recebe o cadastro existente; com outro CPF, HTTP 409, `REGISTRATION_EXISTS`.
- O CPF é conferido pelos dois dígitos verificadores (HTTP 400, `CPF_INVALID`). Isso não prova que o CPF existe na Receita Federal nem que pertence a quem digitou: a identidade continua sendo a da conta Google, e o CPF limita uma conta por número.
- O número do CPF não é persistido nem entra em log ou em resposta. O banco guarda `HMAC-SHA-256(CPF em onze dígitos, chave)`, em que a chave é `HMAC-SHA-256(VOTER_NETWORK_SECRET, "polimatch:cpf-registration:v1")`. O mesmo texto não produz o mesmo código que o pseudônimo de rede.
- O código protege o número num vazamento só do banco. Ele não é anonimização: existem cerca de um bilhão de CPFs com dígitos válidos, e quem tem o banco e o segredo juntos consegue testar todos contra os códigos. O cadastro continua sendo dado pessoal.
- Trocar `VOTER_NETWORK_SECRET` muda todos os códigos e desfaz a unicidade do CPF. A troca passa a exigir migração dos cadastros e nova decisão versionada.
- Cada conta pode fazer 5 pedidos de cadastro por dia editorial de São Paulo. O sexto é recusado com HTTP 429, `REGISTRATION_ATTEMPT_LIMIT`, com `Retry-After` até a meia-noite de São Paulo. O limite existe para que uma conta não sirva para descobrir quais CPFs já estão cadastrados. Pedido malformado e repetição do próprio cadastro não consomem tentativa.
- O cadastro pertence à conta (`provider + subject`), não ao jogador ativo: quando dois históricos são reunidos e o jogador ativo muda, o cadastro acompanha a conta.
- O cadastro guarda faixa de idade, gênero, estado, a versão do texto de consentimento aceito e o instante do aceite. O consentimento é obrigatório (HTTP 400, `CONSENT_REQUIRED`), e um texto desatualizado é recusado (HTTP 400, `CONSENT_VERSION_MISMATCH`). (Versão 15: o cadastro guarda também a cidade; o texto anterior ao atual ainda é aceito, sem cidade; e cada aceite fica num histórico. Ver "Cidade no cadastro e aceite novo", abaixo.)
- As respostas dadas por visitantes anônimos antes desta versão continuam no banco, imutáveis. Só voltam a ser lidas quando a pessoa entra com Google a partir do mesmo aparelho, o que liga o histórico à conta, e faz o cadastro.
- O login Google não consome a cota de jogos novos por rede (versão 3). Com o cadastro obrigatório, o que limita a multiplicação de respostas na pesquisa por foto é um CPF por conta; a cota de rede segue valendo para o jogo anterior. (Versão 6: uma conta passa a poder ter várias respostas na mesma pesquisa, uma por rodada. Elas contam como uma pessoa só; o que limita o número de pessoas continua sendo um CPF por conta.)
- O smoke `back/scripts/cpf-registration-smoke.mjs` prova estas regras num PostgreSQL de verdade.

## Rodadas da pesquisa por foto

A versão 6 acrescenta as rodadas ([ICM 75] #350, decisão 0007). Ela não muda nenhum número das seções acima.

- Depois de responder, a pessoa pode jogar rodadas novas da mesma pesquisa enquanto houver confronto que ela ainda não viu. Confronto é uma dupla de cartas que apareceu junta numa tela de uma rodada respondida: uma tela de voto ou a final. Continuar é opcional.
- A resposta é uma por identidade, por pesquisa e por rodada. Uma rodada só começa depois de a anterior ser respondida, e só com a pesquisa dentro da janela.
- A rodada 1 é o sorteio e a resposta que já existiam, nas mesmas tabelas e com a mesma regra de identidade: o jogador mais os anônimos incorporados a ele, valendo a resposta mais antiga. As respostas gravadas antes desta versão valem como rodada 1.
- As rodadas 2 em diante seguem a mesma regra de identidade: são procuradas no jogador e nos incorporados a ele. Se o jogador ativo da conta muda quando dois históricos são reunidos, as rodadas respondidas pelo anterior continuam valendo, a rodada aberta continua a mesma (da rodada 2 em diante; a rodada 1 emitida e sem resposta é a do próprio jogador, como antes desta versão) e a conta não ganha uma segunda resposta para a mesma rodada. Quando dois jogadores reunidos depois já tinham a mesma rodada, vale a respondida mais antiga; as outras linhas continuam gravadas.
- O servidor monta cada rodada nova com prioridade para as duplas que a pessoa ainda não viu. Enquanto houver dupla por ver, a rodada nova traz pelo menos uma numa tela de voto. Entre montagens equivalentes decide o sorteio, com a mesma fonte de acaso do servidor. As cartas mostradas nunca vêm do cliente, em rodada nenhuma.
- Qualquer contagem futura conta por pessoa, com todas as rodadas dela, e não por rodada: uma pessoa, um peso. Ela precisa reunir as rodadas por identidade, como o servidor faz ao montar a rodada nova. Nenhuma soma é calculada nesta versão.
- O sorteio e a resposta devolvem o progresso da própria pessoa: quantas rodadas ela respondeu e quantos confrontos já viu. Nenhuma rota devolve soma de respostas.
- Repetir a mesma resposta da mesma rodada é uma recuperação idempotente e devolve o recibo original daquela rodada. Outra escolha para uma rodada já respondida é recusada com HTTP 409, `PHOTO_SURVEY_ALREADY_ANSWERED`. Resposta para uma rodada que não existe é recusada com HTTP 400, `PHOTO_SURVEY_RESPONSE_INVALID`.
- O recibo (`answerId`) é único entre todas as respostas, de todas as rodadas e de todas as pessoas, também em requisições simultâneas. O recibo de uma rodada não serve para outra rodada da mesma pessoa.
- O cadastro com CPF vale em toda rodada: sem sessão ou sem cadastro não há sorteio nem resposta, e a recusa é a mesma da versão 5.
- Fora da janela não há rodada nova. A rodada emitida e ainda não respondida quando a pesquisa fecha continua visível e não aceita resposta (HTTP 409, `PHOTO_SURVEY_CLOSED`).
- Um aplicativo que não conhece rodadas, e por isso não pede a rodada seguinte nem diz a rodada da resposta, tem o comportamento de antes desta versão, inclusive a recusa ao tentar responder de novo. Uma resposta que não diz a rodada é sempre da rodada 1, mesmo com uma rodada nova aberta: ela nunca é gravada numa rodada cujas telas a pessoa não viu naquele aplicativo. Consequência: uma aba com o aplicativo antigo, usada enquanto a pessoa tem uma rodada nova aberta, mostra as telas dessa rodada e recebe a recusa ao confirmar.
- As rodadas 2 em diante são gravadas em duas tabelas novas, imutáveis como as da rodada 1. As tabelas e as linhas que já existiam não são alteradas.
- A resposta e o sorteio de uma rodada nova, como os da rodada 1, não consomem cota e não alteram o ranking nem o Elo.
- O smoke `back/scripts/photo-survey-smoke.mjs` prova estas regras num PostgreSQL de verdade.

## Perfil público (versão 7)

A versão 7 acrescenta o resultado da pessoa e o perfil público ([ICM 76] #354, decisão 0008). Ela não muda nenhum número das seções acima.

- O resultado (`GET /api/photo-surveys/:surveyId/result`) é só da própria pessoa, calculado com as mesmas rodadas respondidas que o progresso usa. Tem as mesmas recusas do sorteio e não grava nada.
- O perfil pertence à conta (`provider + subject`), como o cadastro. Nasce desligado. Só conta com cadastro com CPF liga o perfil ou muda marcações (HTTP 403, `CPF_REGISTRATION_REQUIRED`). Sem cadastro, a conta só pode desligar: o pedido de desligar não grava marcações nem cria perfil.
- Ligar exige o aceite do perfil na versão atual (HTTP 400, `PROFILE_CONSENT_REQUIRED`) e um nome de perfil válido (HTTP 400, `PROFILE_INVALID`) e livre (HTTP 409, `PROFILE_HANDLE_TAKEN`, também em pedidos simultâneos de contas diferentes). O banco guarda a versão e o instante do aceite. Depois de gravado, o nome de perfil não muda (HTTP 400, `PROFILE_INVALID`, motivo `handle-locked`) e não volta a ficar livre enquanto a conta existir: um link antigo nunca mostra as escolhas de outra pessoa.
- Desligar não exige aceite nem cadastro, só a conta, e vale na hora: a leitura pública confere se o perfil está ligado a cada pedido. Nome, aceite e marcações ficam guardados com o perfil desligado.
- O perfil público (`GET /api/profiles/:handle`) só mostra o nome de perfil e, para cada pesquisa marcada em que a pessoa tem rodada respondida, o assunto, a pergunta e a carta em primeiro lugar dela. Não mostra nome da conta, foto, CPF, faixa de idade, gênero, estado nem contagem de rodadas. Responde sem cache.
- Perfil desligado, nome inexistente e nome inválido recebem a mesma resposta: HTTP 404, `PROFILE_NOT_FOUND`.
- Nenhuma rota devolve soma de respostas nem contagem de outras pessoas. O [gate de publicação agregada](../legal/AGGREGATE_PUBLICATION_GATE.md) continua valendo.
- As quatro rotas seguem `PHOTO_SURVEYS_ENABLED`, como as rotas da pesquisa.
- O smoke `back/scripts/profile-smoke.mjs` prova estas regras num PostgreSQL de verdade.

## Parte social (versão 8)

A versão 8 acrescenta a parte social do protótipo ([ICM 80] #358, decisão 0010). Ela não muda nenhum número das seções acima nem as regras das pesquisas do site. Por decisão do Stefan, o site é protótipo e a revisão jurídica fica para depois; os pontos abaixo que mudam o que a versão 7 dizia estão marcados.

- Todas as rotas sociais (`/api/social/*` e `GET /api/feed`) pedem sessão, seguem `PHOTO_SURVEYS_ENABLED` e respondem sem cache, também nas recusas. Seguir, aceitar pedido e fixar pedem cadastro com CPF e perfil ligado (HTTP 403, `SOCIAL_PROFILE_REQUIRED`). Enviar foto, criar e responder pesquisa criada pedem cadastro com CPF (HTTP 403, `CPF_REGISTRATION_REQUIRED`). Deixar de seguir, recusar pedido e apagar a própria pesquisa pedem só a conta Google.
- **Perfil privado.** Perfil público ganha seguidor na hora; privado recebe pedido. Sem aceite, só o cabeçalho (nome de perfil, foto do Google e os números de seguidores e seguindo) aparece. O perfil público da versão 7 (`GET /api/profiles/:handle`) passa a responder 404 para perfil privado, igual a desligado.
- **Muda a versão 7:** o perfil social mostra a foto da conta Google e os números de seguidores, seguindo e pesquisas (desenho 8 da decisão 0010). A busca, as sugestões, o feed e a atividade mostram nome de perfil e foto. Nada disso mostra nome da conta, CPF, faixa de idade, gênero ou estado.
- **Pesquisa criada.** De 4 a 20 fotos, cada uma de até 2 MB, só JPEG, PNG ou WebP. O tipo declarado precisa bater com o tipo lido nos primeiros bytes (HTTP 415, `SOCIAL_PHOTO_TYPE_INVALID`); acima de 2 MB, HTTP 413. A sessão e o cadastro são conferidos antes de o corpo ser lido. Limites por conta: 40 fotos esperando pesquisa, 120 fotos em 24 horas e 20 pesquisas em 24 horas (HTTP 429). Foto sem pesquisa sai depois de 24 horas. A foto é servida com o tipo gravado, `nosniff`, `sandbox` e sem cache.
- **Responder a criada** usa o sorteio, as rodadas, a validação da chave, o recibo único e a imutabilidade das pesquisas do site, nas mesmas tabelas, com o id da pesquisa criada. Só responde quem vê a pesquisa: perfil de quem criou ligado e, se privado, seguido. Quem criou não responde a própria (HTTP 403, `SOCIAL_ANSWER_OWN`); a versão 11 tirou essa recusa. As respostas não consomem cota nem tocam ranking e Elo.
- **Muda a versão 7: insights com soma.** Quem criou vê quantas pessoas responderam, quantas rodadas e o ranking somado da pesquisa dela. O ranking só conta pessoas em blocos de 5, pela ordem da primeira resposta, e cada bloco é congelado quando fecha: entram só as rodadas respondidas até a primeira resposta da quinta pessoa do bloco. Com menos de 5 pessoas, o ranking vem vazio. Uma rodada nova de quem já está no ranking muda a contagem de rodadas e não muda o ranking, então duas leituras seguidas não isolam a escolha de uma pessoa. Ninguém além de quem criou vê essa soma. As pesquisas do site continuam sem soma, e o [gate de publicação agregada](../legal/AGGREGATE_PUBLICATION_GATE.md) continua valendo para elas.
- A atividade de quem criou diz quem respondeu (nome de perfil, se o perfil estiver ligado), nunca o que respondeu.
- Denúncia: uma por conta e pesquisa. A equipe tira do ar pelo script `back/scripts/social-takedown.mjs`, sem rota na API. Apagar remove as fotos do banco; as respostas imutáveis ficam.
- O smoke `back/scripts/social-smoke.mjs` prova estas regras num PostgreSQL de verdade.

## Resultado final (versão 9)

A versão 9 acrescenta o resultado geral das pesquisas do site encerradas ([ICM 82] #362, decisão 0011). Ela não muda nenhum número das seções acima.

- **Muda a versão 7 e a 8:** com a pesquisa do site encerrada (depois de `closesAt`), `GET /api/photo-surveys/:surveyId/result` devolve também `overall`: pessoas que responderam, pessoas somadas, votos e o ranking somado por carta (pontos e votos). Aberta ou agendada, `overall` não sai.
- Cada pessoa pesa igual: os pontos dela são divididos pelo número de rodadas respondidas. Os votos somam sem peso.
- Só contam pessoas em blocos completos de 5, pela ordem da primeira resposta. Com menos de 5, o ranking vem vazio.
- Só contam respostas e ligações de jogadores anteriores a `closesAt`. Como a pesquisa encerrada não aceita sorteio nem resposta, o geral é o mesmo em toda leitura.
- Quem vê: qualquer conta com cadastro com CPF, tenha respondido ou não. As recusas são as do resultado da pessoa.
- O geral não traz jogador, rodada nem resposta de ninguém. Risco aceito: com exatamente 5 pessoas, 4 contas combinadas descobrem a escolha da quinta.
- A pesquisa criada não encerra e não tem geral.
- O smoke `back/scripts/photo-survey-smoke.mjs` prova estas regras num PostgreSQL de verdade.

## Duelo de duas fotos (versão 10)

A versão 10 troca as telas de quatro cartas e a final pelo duelo de duas fotos ([ICM 83] #367, decisão 0012). Vale para as pesquisas do site e para as criadas.

- **Muda a versão 6:** uma rodada passa a ser um lote de duelos. O sorteio da rodada é lido em duplas, na ordem em que foi emitido (16 cartas, 8 duelos). A resposta do lote é uma só e vai de uma vez.
- A resposta traz `pickIds`, com uma entrada por duelo na ordem do sorteio: a carta escolhida ou `""` no duelo pulado. O servidor recusa com HTTP 400, `PHOTO_SURVEY_RESPONSE_INVALID`, a escolha fora da dupla em que a carta foi mostrada e o número errado de entradas.
- `superIds` são as escolhidas com superlike. Só vale superlike em carta escolhida naquele lote, sem repetição; fora disso, HTTP 400. Não há limite de superlikes por lote.
- Pontos: 1 por duelo vencido, 3 com superlike. Duelo pulado não pontua, e a dupla pulada conta como vista: não volta em outro lote.
- Não há campeã: `champion_id` fica vazio. Um aplicativo de antes do duelo que mande `championId` entre as escolhidas tem essa carta gravada como superlike.
- Seguem valendo, por lote, as regras das rodadas: uma resposta por identidade, pesquisa e rodada; repetir a mesma resposta devolve o recibo original; outra resposta depois da primeira é recusada com HTTP 409; o recibo é único.
- As rodadas respondidas antes do duelo ficam gravadas como estão e continuam contando com a regra delas (1 ponto por vitória em tela, 3 pela final). Um sorteio de antes ainda sem resposta é servido em duplas.
- **Muda a versão 9:** no resultado geral, as rodadas de duelo de uma pessoa pesam os pontos delas divididos por 7, o total de uma rodada de antes. Cada pessoa continua pondo o mesmo total.
- **Muda as versões 8 e 9:** os blocos de 5 pessoas, do resultado geral e dos insights de quem criou, passam a ser de quem escolheu ao menos uma foto. Quem só pulou aparece na contagem de quem respondeu e fica fora dos blocos: assim a soma nunca é a escolha de menos de 5 pessoas. Nos insights, a ordem do bloco é a da primeira rodada com escolha de cada pessoa, e o bloco fecha nesse instante.
- Banco: migração só de acréscimo, `2026-12-04-photo-survey-duels-v1`, com a coluna `super_ids` em `photo_survey_responses` e `photo_survey_round_responses`.
- Os smokes `back/scripts/photo-survey-smoke.mjs`, `cpf-registration-smoke.mjs`, `profile-smoke.mjs` e `social-smoke.mjs` provam estas regras num PostgreSQL de verdade.


## Quem criou responde a própria pesquisa (versão 11)

A versão 11 deixa quem criou responder a pesquisa dela ([ICM 84] #369, decisão 0013).

- **Muda a versão 8:** a recusa HTTP 403, `SOCIAL_ANSWER_OWN`, sai. Quem criou sorteia, responde e lê o próprio resultado com as mesmas regras de quem responde a pesquisa de outra pessoa: sessão, cadastro com CPF, sorteio do servidor, recibo único, uma resposta por lote. A pesquisa tirada do ar segue sem voto para todos.
- **Os insights não contam quem criou.** A contagem de pessoas, a de rodadas e o ranking somado deixam de fora as respostas de quem criou, pela identidade dela (o jogador e os incorporados a ele). O bloco de 5 continua sendo de 5 outras pessoas.
- **A ordem do feed também não.** As respostas das últimas 24 horas que fazem a pesquisa subir no feed de quem segue e nas indicações não contam as de quem criou.
- A resposta de quem criou não gera item na atividade dela.
- O smoke `back/scripts/social-smoke.mjs` prova estas regras num PostgreSQL de verdade.

## Duelo esperto (versão 12)

A versão 12 faz a pesquisa em duelo perguntar só o que as respostas da pessoa ainda não ordenam ([ICM 85] #371, decisão 0014). Vale para as pesquisas do site e para as criadas, inclusive para quem já estava no meio de uma.

- **Muda a versão 10:** o lote seguinte deixa de trazer qualquer dupla ainda não vista. O servidor deduz a ordem pelas respostas da pessoa (escolheu A contra B e B contra C: A fica acima de C) e sorteia primeiro as duplas ainda sem ordem, das cartas de situação mais parecida, cada carta no máximo uma vez por lote. As vagas que sobram vão para os duelos de prova. O lote tem até metade do sorteio em duelos e pode vir menor.
- **A prova.** Antes de a pesquisa terminar, cada carta que ainda não tem 3 derrotas diretas enfrenta a carta mais próxima acima dela que ainda não enfrentou, e a que não tem 3 vitórias diretas, a mais próxima abaixo.
- **Muda a versão 6:** a pesquisa termina para a pessoa quando todas as duplas têm ordem e não há carta por provar, e não mais quando ela viu todas as duplas. Nenhuma carta sai da pesquisa, e nenhum duelo se repete.
- A resposta direta vale mais que a dedução. O duelo pulado conta como visto, não entra na dedução e não volta.
- Quando as respostas se contradizem, a dupla sem resposta direta fica com a carta de melhor situação fora da contradição; no empate, com a de melhor saldo de duelos diretos; com os dois iguais, a dupla é perguntada.
- **Muda os pontos da versão 10:** nas rodadas de duelo, a carta ganha 1 ponto por carta que a pessoa deixou atrás dela, por duelo ou por dedução, e mais 2 por superlike. Para quem viu todas as duplas, é a conta de antes. Os pontos de quem já tinha respondido em duelo são recalculados por esta regra na leitura; nada gravado muda. As rodadas de antes do duelo seguem com a regra delas; as duplas vistas nelas não voltam, não contam como duelo vencido e só ganham ordem se os duelos novos a derem por dedução.
- No resultado geral e nos insights de quem criou, cada pessoa continua pondo o mesmo peso (versões 9 e 10), e os blocos de 5 não mudam. A soma é dos resultados de cada pessoa, porque a dedução é de cada uma.
- O progresso que a API devolve ganha `answeredDuels` (duplas que a pessoa já viu) e `remainingDuels` (estimativa de quantos duelos faltam; zero só no fim). `seenPairs` passa a contar as duplas resolvidas e fica abaixo de `totalPairs` enquanto houver duelo a fazer.
- O que não muda: uma resposta por identidade, pesquisa e rodada; o servidor confere cada escolha contra o sorteio que ele emitiu; recibo único; superlike só em carta escolhida no lote. Sem migração de banco.
- As regras ficam em `shared/duel-order.js`. Os smokes `back/scripts/photo-survey-smoke.mjs`, `profile-smoke.mjs` e `social-smoke.mjs` provam estas regras num PostgreSQL de verdade.

## Tempo de decisão e aviso do duelo (versão 13)

A versão 13 guarda o tempo de decisão de cada duelo e manda, junto do lote, o motivo de cada dupla ([ICM 86] #373, decisão 0015). Não muda quais duelos aparecem, a ordem, a prova nem os pontos da versão 12.

- **Tempo.** O pedido de resposta de um lote de duelos aceita `duelMs`: um inteiro por duelo, em milissegundos, alinhado a `pickIds`. O servidor arredonda, corta em 600000 (10 minutos) e grava em `duel_ms`.
- **O tempo é dado declarado pelo aplicativo.** O servidor não tem como conferi-lo. Por isso ele não entra em ponto, ordem, prova, fim da pesquisa nem no sorteio dos próximos duelos, e não aparece em nenhuma leitura pública: resultado da pessoa, resultado geral, insights, perfil ou feed.
- **Resposta sem tempo vale.** Lista ausente, de outro tamanho ou com valor que não é número finito e não negativo: a resposta é aceita e o tempo fica vazio. É o caso do aplicativo em cache, de antes desta versão.
- **Reenvio.** O tempo não entra na comparação do reenvio da mesma resposta: vale o que foi gravado na primeira vez.
- **Motivo do duelo.** Toda entrega de um lote de duelos leva `reasons`, um texto por duelo: `tiebreak` quando as respostas da pessoa põem cada carta da dupla acima da outra (contradição), `proof` quando só uma está acima, por dedução, e vazio quando nenhuma resposta ordena a dupla. O motivo sai das rodadas já respondidas e não é gravado; o lote reaberto leva os mesmos motivos. Ele só explica a dupla na tela ("Tira-teima", "Confirmando").
- **Banco.** Uma coluna nova, `duel_ms`, com padrão vazio, em `photo_survey_responses` e em `photo_survey_round_responses`; as respostas de antes ficam como estão.
- **Limite conhecido.** O aceite do cadastro (versão de 16/11/2026) não cita o tempo de decisão; a decisão 0015 registra isso para a revisão do aceite.
- O que não muda: uma resposta por identidade, pesquisa e rodada; o servidor confere cada escolha contra o sorteio que ele emitiu; recibo único. O smoke `back/scripts/photo-survey-smoke.mjs` prova o tempo gravado e a resposta sem tempo num PostgreSQL de verdade.

## Toque em sugestão (versão 14)

A versão 14 guarda o toque numa sugestão da faixa "A seguir", embaixo do duelo ([ICM 87] #375, decisão 0016). O toque é dado de interesse, não é voto: não muda ponto, ordem, prova, feed, insights nem nenhuma leitura pública.

- **Rota.** `POST /api/social/suggestion-taps`, com a sessão de quem entrou com Google e fez o cadastro com CPF, como as rotas sociais de responder: só essa pessoa chega a um duelo. Sem sessão, ou com sessão que o servidor não conhece: 401. Sessão de visitante, ou conta sem o cadastro: 403, código `CPF_REGISTRATION_REQUIRED`, e nada é gravado. Corpo `{ fromSurveyId, toSurveyId, shownIds, position }`: de qual pesquisa a pessoa saiu, para qual foi, os ids da faixa na ordem em que estavam e a posição tocada, a partir de 0. Resposta `{ ok: true }`.
- **O que é guardado.** Uma linha por toque em `survey_suggestion_taps`: o jogador ativo na hora do toque, as duas pesquisas, a lista mostrada, a posição e a hora, que é a do servidor. O que foi mostrado sem toque não é guardado.
- **Conferência.** `validateSuggestionTap`, em `shared/social.js`: as duas pesquisas são ids no formato das do site ou das criadas, e diferentes entre si; `shownIds` tem de 1 a 12 ids, sem repetição, e não contém a pesquisa de onde a pessoa saiu; `position` é inteiro e `shownIds[position]` é a pesquisa de destino. O servidor ainda exige que as duas pesquisas existam, do site ou criadas, em qualquer estado. Fora disso: 400, código `SOCIAL_SUGGESTION_INVALID`, e nada é gravado. Os demais ids de `shownIds` só passam pela conferência de formato.
- **O toque é dado declarado pelo aplicativo.** O servidor não tem como conferir que a faixa mostrou aquela lista nem que houve toque. Por isso há um teto: no máximo 200 toques guardados por jogador a cada 24 horas. Acima dele a rota responde `{ ok: true }` e não grava, para o aplicativo não ter o que tratar.
- **Nada público lê.** Nenhuma rota, tela ou resposta pública lê esta tabela. Desde a versão 16 quem lê é o painel interno (estágio 89): o total de toques no resumo e os toques de cada pessoa com o cadastro em dia.
- **Banco.** Uma tabela nova, com índice em `(player_id, tapped_at)`; migração `2026-12-05-survey-suggestion-taps-v1`. Nenhuma tabela de antes muda.
- **Aplicativo de antes e servidor de antes.** O aplicativo em cache não manda toque. O aplicativo novo com o servidor de antes recebe 404 nesse envio, que ele não espera nem mostra: a troca de pesquisa acontece igual.
- **Limite conhecido.** O aceite do cadastro (versão de 16/11/2026) não cita o toque em sugestão; a decisão 0016 registra isso para a revisão do aceite, junto do tempo de decisão.
- O smoke `back/scripts/social-smoke.mjs` prova o toque gravado, o toque recusado de quem não tem o cadastro, o toque inválido e o teto por jogador num PostgreSQL de verdade.

## Cidade no cadastro e aceite novo (versão 15)

A versão 15 põe a cidade no cadastro e troca o texto do aceite ([ICM 88] #377, decisão 0017). Ela não muda sorteio, resposta, ponto, ordem nem nenhuma leitura pública.

- **Texto e versão.** O aceite atual é o de `2026-12-05`. Ele cita a cidade, o tempo de cada escolha, as pesquisas que a pessoa abre e a leitura por pessoa, com nome, pela equipe. O texto de cada versão fica em `shared/registration.js`; o de `2026-11-16` continua lá, como a versão anterior.
- **Cadastro novo (muda a versão 5).** `POST /api/registration` com a versão atual pede `city`: o código do município no IBGE, um inteiro, de um município do estado informado. Cidade ausente, em texto, fora da lista ou de outro estado: HTTP 400, `REGISTRATION_INVALID`, com `current.field` igual a `city`. Com a versão anterior o pedido é conferido como antes, sem cidade, e o que vier em `city` é ignorado: é o aplicativo que ficou em cache. Qualquer outra versão: HTTP 400, `CONSENT_VERSION_MISMATCH`. As demais regras da versão 5 não mudam: um CPF por conta, uma conta por CPF, só o código do CPF guardado, cinco tentativas por dia.
- **Atualização.** `POST /api/registration/update`, com a sessão de quem já se cadastrou e o corpo `{ state, city, consent, consentVersion }`, grava o estado, a cidade, a versão atual do aceite e a hora, e responde `{ updated: true }`. Só a versão atual serve. As recusas usam os códigos do cadastro (`REGISTRATION_INVALID`, `CONSENT_REQUIRED`, `CONSENT_VERSION_MISMATCH`). Conta sem cadastro: HTTP 403, `CPF_REGISTRATION_REQUIRED`, e nada é gravado. A rota não recebe CPF, não toca o código do CPF, a idade, o gênero nem a data do cadastro, e não consome tentativa de cadastro.
- **Uma vez por versão.** Com o cadastro já em dia (versão atual aceita e cidade informada), a atualização responde `{ updated: true }` sem mudar nada e sem novo registro no histórico, mesmo que venha outra cidade. Dois pedidos ao mesmo tempo da mesma conta gravam uma vez.
- **Histórico de aceites.** A tabela `cpf_consent_events` guarda um registro por aceite, com a versão e a hora: o do cadastro e o de cada atualização. Cada conta tem no máximo um registro por versão. O aceite anterior não é apagado nem alterado. Antes de trocar a versão e a hora que estão na linha do cadastro, a atualização põe no histórico o aceite que a linha tinha, com a versão e a hora dela; quase sempre ele já está lá e nada é gravado. Falta quando a linha foi escrita por um servidor de antes depois da migração e a pessoa atualiza antes da instalação seguinte.
- **O servidor não recusa resposta por aceite antigo.** Quem tem cadastro sorteia e responde, com qualquer das duas versões. A resposta do sorteio, nas pesquisas do site e nas criadas, passa a trazer `registration: { current: true }` ou `{ current: false, state }`, com o estado que a pessoa informou. O aplicativo novo mostra a tela de atualização no lugar do duelo para quem não está em dia; ver o resultado e navegar seguem livres. O aplicativo de antes ignora o campo.
- **A cidade é dado pessoal, e é declarada.** O servidor só confere que o código é de um município do estado informado; ninguém confere onde a pessoa mora. A cidade não aparece em nenhuma leitura pública (resultado, insights, perfil, feed) nem em nenhuma resposta da API fora do painel interno: `registration` nunca traz a cidade nem nada do CPF. A leitura dela é do painel interno do estágio 89 (versão 16).
- **Lista de municípios.** `shared/municipios-data.json`, gerado por `shared/scripts/build-municipios.mjs` a partir da API de localidades do IBGE, lida em 05/12/2026: 5.571 municípios nos 27 estados. O servidor e o aplicativo conferem com a mesma lista; o aplicativo só baixa o arquivo quando o formulário precisa dele.
- **Banco.** Migração só de acréscimo, `2026-12-05-registration-city-consent-v2`: a coluna `city_code` em `cpf_registrations`, nula para quem ainda não informou, e a tabela `cpf_consent_events`. Cada cadastro que já existia ganha o registro do aceite que tinha, com a versão e a hora da linha dele. Esse preenchimento roda a cada instalação e só entra onde falta: quem já tem o registro fica de fora da seleção, e a instalação repetida não gasta número da sequência do histórico. Nenhuma linha é apagada.
- **Aplicativo de antes e servidor de antes.** O aplicativo em cache cadastra com o texto anterior, sem cidade, e responde. O aplicativo novo com o servidor de antes não recebe `registration` no sorteio e trata o cadastro como em dia; o cadastro novo, recusado lá pela versão, mostra o aviso de sempre.
- **Limite conhecido.** Quem ficou com o aceite anterior segue respondendo pelo aplicativo em cache, e o tempo de decisão e o toque em sugestão dessa pessoa continuam sendo guardados (versões 13 e 14) sem o aceite que os cita. A decisão 0017 registra esse risco: no painel do estágio 89 só aparece por pessoa quem aceitou o texto atual.
- O smoke `back/scripts/cpf-registration-smoke.mjs` prova num PostgreSQL de verdade: cadastro novo com cidade; cidade de outro estado recusada; cadastro do aplicativo de antes aceito sem cidade; atualização que grava cidade e versão e deixa o histórico com os dois aceites; atualização repetida sem mudar nada; atualização sem cadastro recusada; cadastro gravado sem registro no histórico e atualizado antes da instalação seguinte, com os dois aceites no histórico e o antigo com a hora da linha; e a migração repetida sem duplicar o histórico nem gastar a sequência.

## Painel interno dos dados (versão 16)

A versão 16 cria o painel interno: uma leitura dos dados já guardados, só para a conta que está numa lista do servidor ([ICM 89] #381, decisão 0018). Ela não muda sorteio, resposta, ponto, ordem nem nada do que o público vê: resultado somado, perfil e insights de quem cria ficam como estão.

- **Quem abre.** A variável de ambiente `POLIMATCH_PANEL_EMAILS` traz os e-mails das contas Google que abrem, separados por vírgula. Vazia ou ausente: o painel está desligado para todos. Na entrada com Google (`POST /api/auth/google`), se o Google diz que o e-mail é conferido (`email_verified` igual a `true`) e ele está na lista, sem diferença de maiúscula e sem espaços em volta, a sessão que nasce ali abre o painel por 12 horas. A permissão é da sessão, não da conta: sair encerra; passadas as 12 horas, a pessoa entra com Google de novo. Uma sessão de antes desta versão, ou criada em outra entrada, não abre.
- **Lista mudada.** A lista é lida a cada pedido. Esvaziada, ninguém abre, na hora, mesmo com sessão marcada. Uma conta tirada da lista deixa de ser marcada na entrada seguinte; a sessão que ela já tinha segue abrindo até completar as 12 horas, ou até a pessoa sair.
- **O e-mail não fica em lugar nenhum.** Ele só existe na memória, na hora da entrada, para ser comparado com a lista. Não é gravado no banco, não vai para log e não volta em resposta. O que o banco guarda é a hora até a qual a sessão abre o painel (`player_sessions.panel_until`).
- **Sinal para o aplicativo.** O único sinal que o servidor dá é o campo `panel: true` na resposta da entrada com Google, quando a sessão que nasce ali abre o painel; quando não abre, o campo não vem. Nenhuma outra rota diz se a sessão abre: `GET /api/me/profile` não leva o campo. Em toda entrada com Google o aplicativo grava ou apaga uma marca no aparelho (a chave `polimatch:v3:panel-mark`, com valor fixo, sem dado nenhum), no mesmo lugar em que guarda a sessão; ao sair da conta, e quando o servidor não reconhece mais a sessão, a marca é apagada junto. O menu mostra o item "Painel" quando a conta é Google e a marca existe, sem pedido nenhum ao servidor. A marca não abre nada: quem decide cada leitura é o servidor. Quem escreve a marca à mão no próprio aparelho só ganha o item no menu e, na página, o aviso das 12 horas no lugar do aviso de página que não existe.
- **Rotas.** Sete, todas `GET`, com `Cache-Control: no-store`: `/api/panel/overview`, `/api/panel/surveys/:surveyId`, `/api/panel/surveys/:surveyId/groups`, `/api/panel/crossings`, `/api/panel/people`, `/api/panel/people/:id` e `/api/panel/access`. O que cada uma devolve está no `README.md`.
- **Sem permissão, a rota não existe.** Sem sessão, com sessão de visitante, com sessão de conta fora da lista, com a permissão vencida ou com a lista vazia, o pedido recebe a mesma resposta de qualquer endereço que o servidor não conhece: o 404 do próprio Express, em HTML, sem `code`. Vale para qualquer método (`GET`, `POST`, `HEAD`, `PUT`, `PATCH`, `DELETE`) e para o caminho com barra no fim: status, cabeçalhos e corpo são os de uma rota desconhecida. O mesmo vale quando o servidor não consegue conferir a permissão (o erro vai para o log como `panel_gate_failed`, só com o `requestId` e a mensagem do erro). Nada é lido nem gravado nesse caso.
- **Só lê.** O painel não tem rota de escrita. A única gravação é o registro de acesso.
- **Registro de acesso.** Cada leitura grava uma linha em `panel_access_events`: o jogador de quem leu, a rota, o alvo (a pesquisa, as duas pesquisas do cruzamento ou a pessoa) e a hora. O alvo só é guardado quando tem o formato certo: o código de uma pesquisa do site ou um identificador em formato de UUID (em minúsculas) para a pesquisa, os dois para o cruzamento, e um identificador em formato de UUID para a pessoa. Qualquer outra coisa que venha no endereço é gravada como `invalido`: texto livre nunca entra na tabela. Formato certo não quer dizer que existe; a tentativa de ler um identificador bem formado que não existe fica com o identificador pedido. O texto da busca de pessoas não é guardado. A linha é gravada antes da leitura: a tentativa fica registrada mesmo quando a resposta é 404 (pesquisa ou pessoa que não existe). `GET /api/panel/access` devolve as 100 últimas, com o primeiro nome de quem leu, e também fica registrada.
- **Por pessoa, só quem aceitou o texto atual.** "Em dia" é quem aceitou o texto de `2026-12-05` e informou a cidade (`registrationIsCurrent`, versão 15). Só essas pessoas aparecem com nome: na lista, nos grupos, em "contra a corrente" e na tela de uma pessoa. Quem está no aceite anterior, ou não fez o cadastro, entra nos totais e nos recortes somados (estado, idade, gênero), com a regra do recorte pequeno abaixo, e nunca aparece com nome nem com identificador; `GET /api/panel/people/:id` de quem não está em dia responde como o de quem não existe, 404 `PANEL_PERSON_NOT_FOUND`.
- **Recorte pequeno.** Por pesquisa, por dimensão (estado, cidade, faixa de idade, gênero) e por valor (inclusive "sem dado"), o servidor conta as pessoas que não estão em dia, têm primeira escolha e têm aquele valor. Se forem de 1 a 4, elas não entram naquele valor: nem na linha do recorte, nem no perfil somado de nenhum grupo. Viram só um número por dimensão, sem carta (`cutsWithheld` na pesquisa, `profileWithheld` em cada grupo), e a tela diz, embaixo do recorte, quantas ficaram fora. Com 5 ou mais no mesmo valor, entram. Quem está em dia sempre entra. O 5 é o mesmo bloco do resultado público (`SMALL_CUT_MIN`, igual a `OVERALL_PEOPLE_BLOCK`). A decisão por valor é uma só por pesquisa e vale igual para o recorte e para os perfis dos grupos; assim, tirar da linha quem tem nome nunca deixa sobrar uma pessoa só do aceite anterior. A cidade só é lida de quem está em dia: a de quem não está é ignorada, mesmo que exista no banco. Os totais por carta, o tamanho de cada grupo, a carta que vem "logo depois", o cruzamento e o tempo das duplas contam todo mundo.
- **O que nunca sai.** O número do CPF não existe no banco. O código gerado a partir dele, o identificador da conta Google e o e-mail não saem em nenhuma rota do painel: as consultas não selecionam essas colunas. O nome é o que o servidor já guarda: o primeiro nome que o Google informa e, quando há, o nome do perfil.
- **Limite de pedidos.** Por processo, em janela de um minuto, pelo mesmo mecanismo dos relatos de erro do navegador: 120 pedidos por sessão que abre e 600 ao todo. Acima disso, 429 `PANEL_RATE_LIMITED`. O limite só conta para quem abre: quem não abre recebe sempre o 404 de rota que não existe.
- **As contas.** Ficam em `shared/panel-analysis.js`, em funções puras. A primeira escolha de cada pessoa é o primeiro lugar do resultado dela (`personalRanking`, o mesmo do "resultado da pessoa"); as duplas são as de `roundPairKeys`; a pessoa é o jogador ativo mais os jogadores incorporados a ele na entrada com Google, como no resultado e nos insights. "Contra a corrente" só usa duplas vistas por pelo menos mais duas pessoas, e dupla empatada entre as outras não conta.
- **Banco.** Migração só de acréscimo, `2026-12-05-panel-v1`, que pode rodar de novo: a coluna `panel_until` em `player_sessions`, nula para toda sessão de antes, e a tabela `panel_access_events`, com um índice pela hora. Nenhuma coluna de antes muda e nenhuma linha é apagada.
- **Tela.** `painel.html`, com `noindex`, fora do mapa do site. Sem permissão e sem a marca no aparelho, ela mostra o aviso de página que não existe, com o link para o início, e não mostra nada do painel. Sem permissão, com conta Google e com a marca (a conta já abriu o painel naquele aparelho), mostra no lugar "A permissão do painel dura 12 horas." e "Saia da conta e entre com Google de novo.", com o mesmo link. Nada do que o painel lê é guardado no aparelho: as respostas ficam na memória da página, o endereço não muda com a aba, a pesquisa ou a pessoa aberta, e o service worker não intercepta pedidos. A única coisa guardada por causa do painel é a marca, e a página do painel nunca a escreve nem a apaga: só a entrada e a saída da conta fazem isso.
- **Aplicativo de antes e servidor de antes.** O aplicativo em cache ignora `panel` e não conhece a marca. O aplicativo novo com o servidor de antes não recebe o campo: a marca nunca é gravada, o menu não mostra o item e `painel.html` mostra o aviso de página que não existe.
- **Limites conhecidos.** A permissão vale enquanto a sessão existir e não passar das 12 horas: quem tem o aparelho destravado com a sessão aberta lê o painel. A marca diz, a quem olha o armazenamento do aparelho, que aquela conta já abriu o painel ali; ela fica até a saída da conta ou a entrada seguinte. A regra do recorte pequeno protege quem não está em dia; quem está em dia entra em qualquer recorte, mesmo sozinho, porque já aparece com nome. Depois de uma fusão de históricos na entrada com Google, uma linha antiga do registro de acesso pode mostrar quem leu como "Sem nome". A busca de pessoas e o identificador viajam no endereço do pedido: o log de um proxy no caminho pode guardar o texto buscado. A página de uma pessoa varre a tabela de respostas sem índice por jogador; serve ao volume de hoje. O resumo e a lista de pessoas leem todas as respostas a cada pedido. O limite de pedidos é por processo e zera quando a API reinicia. O código público do aplicativo cita o painel e o nome das rotas.
- O smoke `back/scripts/panel-smoke.mjs` prova num PostgreSQL de verdade: a sessão de quem está na lista abre e a de quem não está não abre; e-mail não conferido não abre; passadas 12 horas não abre; lista vazia desliga quem já tinha sessão marcada; sem permissão as rotas respondem como rota que não existe; quem está no aceite anterior conta nos totais, não aparece em lista nem em grupo e não abre por identificador; com menos de 5 pessoas do aceite anterior no mesmo valor elas ficam fora do recorte e do perfil dos grupos e viram só contagem, com 5 entram, e a cidade de quem não está em dia é ignorada; cada leitura deixa uma linha no registro de acesso, com o alvo `invalido` quando o endereço não traz um código bem formado; a leitura do perfil da conta nunca leva `panel`; a migração roda duas vezes sem mudar nada; nenhuma resposta, linha de log ou coluna de texto do banco traz o e-mail, o código do CPF ou o identificador do Google.

## Reconhecimento de quem cria (versão 17)

A versão 17 mostra a quem cria pesquisa o que acontece com ela ([ICM 90]
#382, decisão 0019). É só leitura: nada novo é gravado, o banco não muda
e nenhuma regra de voto, ponto, ordem ou feed muda.

- **Perfil (muda a versão 8).** O perfil ganha `counts.responses`: nas
  pesquisas criadas que estão no ar, as pessoas que responderam, somadas.
  Cada pessoa conta uma vez por pesquisa, e quem criou não conta. Perfil
  que não pode ser visto: `null`, como o número de pesquisas. O número é
  público no perfil que pode ser visto.
- **Atividade.** Quando uma pesquisa criada chega a 5, 10, 25, 50, 100,
  250, 500 ou 1.000 avisos de resposta, quem criou vê um item `milestone`
  com o número e a hora do aviso que o completou. O item é montado na
  leitura; pesquisa apagada ou tirada do ar não gera marco.
- **Insights (muda as versões 8 e 14).** Quem criou vê três contagens de
  pessoas a mais, sem escolha de ninguém: `last24h` (a primeira resposta
  nas últimas 24 horas), `fromSuggestions` (as pessoas diferentes que
  tocaram numa sugestão da faixa "A seguir" que levava a esta pesquisa,
  fora quem criou) e `nextMilestone`. A leitura dos insights passa a ler
  a tabela `survey_suggestion_taps`, só para essa contagem; a versão 14
  dizia que nenhuma rota lia a tabela e que o toque não mudava os
  insights.
- **Superlike.** O `superLikes` de cada foto do ranking é o das mesmas
  pessoas e das mesmas rodadas da ordem (os blocos de 5 e o corte): com
  menos de 5 pessoas não há ranking nem superlike, e comparar duas
  leituras não isola ninguém. O servidor já o mandava; agora a tela
  mostra.
- **Limite conhecido.** Quem criou vê na Atividade quem respondeu, com
  nome de perfil e hora. Lendo `fromSuggestions` antes e depois de um
  aviso, pode supor que aquela pessoa chegou pela faixa. Não é escolha de
  foto, mas é um dado de caminho de uma pessoa.
- O smoke `back/scripts/social-smoke.mjs` prova num PostgreSQL de
  verdade: o número "respostas" sem a resposta de quem criou e sem
  pesquisa apagada ou tirada do ar; o marco quando a quinta pessoa
  responde, com a hora dela, e não antes; `last24h`, `fromSuggestions` e
  `nextMilestone`; superlike só dentro dos blocos de 5; e todas as
  tabelas iguais antes e depois das leituras.

## App para iPhone e Android (versão 18)

A versão 18 deixa os apps nativos chamarem a API ([ICM 92] #386, decisão
0020). Os apps levam o mesmo site dentro deles, com o Capacitor, e abrem a
página numa origem fixa do próprio aparelho. Nenhuma regra de voto, cota,
cadastro, ponto ou ordem muda, e o banco não muda.

- **As origens.** `capacitor://localhost` (iPhone) e `https://localhost`
  (Android), as padrão do Capacitor, ficam no código da API
  (`NATIVE_APP_ORIGINS` em `back/src/http-app.js`) e valem sempre: também
  em produção e com `APP_ORIGINS` definida, ao lado das origens do site.
  Trocá-las depois apagaria o que o app guardou no aparelho.
- **Só o texto exato.** Continuam recusadas em produção, com 403
  `CORS_ORIGIN_DENIED` antes das rotas: `http://localhost` sem porta,
  `https://localhost` com qualquer porta, `capacitor://` com outro host ou
  com porta, e toda origem que já era recusada.
- **Por que isso não abre nada.** A sessão vai no cabeçalho
  `Authorization`, não em cookie, e a API não manda cookie nem
  `Access-Control-Allow-Credentials`. Uma página que se apresente com essas
  origens não ganha nada que ela não tenha sem elas: chamar a API sem token
  já era possível para qualquer cliente fora do navegador, e as cotas e as
  exigências de token são as mesmas.
- **Limite conhecido.** A origem não identifica o app: qualquer app de
  aparelho, ou uma página aberta num servidor local na porta 443, pode se
  apresentar com essas origens. Elas servem só para o navegador do aparelho
  deixar o app ler as respostas, como a do site.
- Os testes de unidade de `back/src/http-app.test.js` cobrem as duas
  origens aceitas em produção, com e sem `APP_ORIGINS`, a resposta CORS com
  a origem do app, e cada origem parecida que continua recusada.

## Origem e proxy

- Navegadores só podem chamar a API a partir das origens exatas em `APP_ORIGINS`. A ausência da variável usa apenas `https://polimatch.com.br` em produção. `https://www.polimatch.com.br` fica bloqueada enquanto não for uma origem realmente servida com TLS válido.
- As origens dos apps de iPhone e Android, `capacitor://localhost` e `https://localhost`, são aceitas sempre, também em produção e com `APP_ORIGINS` definida (versão 18). Só o texto exato vale: com outra porta, outro host ou `http://`, a origem continua recusada.
- Origens locais de desenvolvimento só são acrescentadas fora de produção.
- Uma requisição com cabeçalho `Origin` fora da lista é rejeitada com HTTP 403 antes de chegar às rotas, e não apenas privada de cabeçalhos CORS.
- Requisições sem `Origin` continuam possíveis para health checks e clientes não navegador, mas passam pelas mesmas exigências de token e cotas.
- `TRUST_PROXY_HOPS` é obrigatório em produção e deve refletir a quantidade real de proxies confiáveis até a API. Valor ausente ou inválido impede a inicialização. Um número incorreto ainda pode agrupar usuários ou aceitar IP forjado: a configuração só é válida se o container não tiver rota pública direta e o proxy sobrescrever/normalizar `X-Forwarded-For`; essa confirmação é parte do gate de deploy.

## Erros, auditoria e privacidade

- Erros 4xx podem explicar a correção necessária e expor apenas campos de contrato documentados.
- Erros 5xx sempre respondem `erro interno`, código `INTERNAL_ERROR` e um `requestId`; mensagens do PostgreSQL e stack traces ficam somente no log do servidor.
- O mesmo `requestId` é devolvido em `X-Request-Id` e incluído no log estruturado.
- Logs de erro não incluem `Authorization`, corpo da requisição, token ou IP bruto.
- Contadores de cota ficam no PostgreSQL, portanto reinício da API e múltiplas réplicas não reiniciam nem dividem o limite.

## Contrato de confirmação no aplicativo

- Abrir a capa, navegar e entrar nos quizzes não escreve nada na API. O jogador anônimo só é criado na primeira ação que precisa de identidade (jogar a rodada, entrar no duelo ou na arena da corrida); uma chave já salva é apenas lida.
- HTTP 429 com `PLAYER_ISSUANCE_LIMIT` na criação do jogador mostrava mensagem própria na capa do jogo anterior, com `Entrar com Google` e o horário de liberação. A capa atual não cria jogador sem conta ([ICM 71] #336): esse aviso saiu do app, e a recusa continua valendo na API para o jogo anterior.

- `ready`: as quatro cartas estão ativas e nenhuma tentativa está pendente.
- `sending`: rodada, vencedor e quatro IDs ficam congelados; cartas e troca são bloqueadas, sem avanço de contador.
- `confirmed`: rankings, contadores e feedback só mudam depois que a resposta completa do servidor é validada.
- HTTP 401: a rodada permanece intacta e a ação `Restabelecer sessão` pede no máximo uma nova credencial por acionamento. Se a leitura posterior falhar, a credencial já emitida é reutilizada.
- HTTP 429: a interface mostra o tempo de espera, mantém a tentativa original e só libera a repetição depois do prazo.
- HTTP 5xx: a interface mostra apenas `Não foi possível confirmar agora.` e oferece repetição idempotente; detalhes internos nunca entram no DOM.
- Falha de rede ou timeout é tratada como resultado incerto, pois o servidor pode ter confirmado a rodada antes de a resposta se perder.

Em todo estado não confirmado, outra carta e a troca da rodada ficam bloqueadas. Toda repetição usa o mesmo `roundId`, vencedor e conjunto de candidatos; o cliente não cria incrementos locais para compensar respostas ausentes ou incompletas.

## Limites conhecidos

Esta defesa reduz automação oportunista e mutirões a partir da mesma infraestrutura, mas não promete unicidade civil. Redes distribuídas, múltiplas contas Google legítimas ou comprometidas e dispositivos em redes diferentes ainda podem ampliar participação. Se os sinais de auditoria mostrarem abuso distribuído, o próximo degrau é exigir identidade verificada, desafio antiautomação ou excluir tráfego não elegível da publicação; nenhum desses passos deve ser ativado sem nova decisão de produto e privacidade.

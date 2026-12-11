# PoliMatch — Regras de execução ICM

Este repositório usa ICM para mudanças estruturais do produto.

## Regra principal

O fluxo é sempre:

`Issue -> branch -> Pull Request -> CI/testes -> HANDOFF -> Human gate -> Issue fechada -> próxima Issue`

Não pular etapas. Não abrir uma etapa dependente como concluída antes da anterior passar pelo human gate.

## Contrato de cada estágio

Cada estágio ICM vive em `stages/NN_nome/` e precisa conter:

- `CONTEXT.md`: objetivo, entradas, escopo, fora de escopo, critérios de aceite e dependências.
- `output/HANDOFF.md`: o que foi feito, o que falta, riscos, links de PR/commit e próximo passo.
- `output/verification.json`: evidência verificável dos testes executados.
- `references/`: materiais visuais, decisões e referências usadas quando necessário.

## Regras para agentes

1. Ler `CONTEXT.md` da raiz e o `CONTEXT.md` do estágio ativo antes de alterar código.
2. Trabalhar apenas no escopo do estágio atual.
3. Não misturar redesign, backend, autenticação, áudio e deploy em uma mesma Issue se forem estágios distintos.
4. Preservar as decisões aprovadas já documentadas; mudanças de direção exigem atualização explícita do contexto.
5. Código novo deve ter teste proporcional ao risco.
6. Nenhum agente aprova o próprio human gate.
7. CI pode validar estrutura e testes; não pode substituir decisão humana de produto.
8. Antes de encerrar um estágio, atualizar `HANDOFF.md` e `verification.json`.

## Convenção das Issues

Título estável: `[ICM 01] ...` até `[ICM 09] ...`.

O número ICM não depende do número da Issue do GitHub.

Cada Issue deve ter:

- objetivo;
- dependências;
- entregáveis;
- critérios de aceite;
- testes/evidências;
- gate humano.

## Estado atual

Desde 12/11/2026 a direção do produto é a pesquisa de preferência por foto, registrada na issue #318 e em `docs/decisions/0001-pesquisa-de-preferencia-por-foto.md`. Antes de propor ou alterar tela, regra de voto ou cadastro, leia esse registro e a decisão 0002 (`docs/decisions/0002-ordem-de-construcao-e-cartas-com-moldura.md`), de 13/11/2026, que alterou quatro pontos dele. A primeira etapa de produto da direção nova é a [ICM 68] #324, em `stages/68_photo_survey_politics/`. A decisão 0003 (`docs/decisions/0003-a-pesquisa-vira-a-capa.md`), de 14/11/2026, faz da pesquisa a capa do site e tira as páginas do produto anterior: [ICM 69] #331, em `stages/69_survey_home/`. A decisão 0004 (`docs/decisions/0004-cadastro-obrigatorio-com-cpf.md`), de 16/11/2026, torna obrigatórios a entrada com Google e o cadastro com CPF para responder: [ICM 71] #336, em `stages/71_cpf_registration/`; ela altera o item 3 da 0001. A decisão 0005 (`docs/decisions/0005-roupas-antes-de-celebridades.md`), de 23/11/2026, põe roupas à frente de celebridades e influenciadores na ordem de construção: [ICM 73] #345, em `stages/73_clothes_demo/`; ela altera o item 1 da 0002. A decisão 0006 (`docs/decisions/0006-famosos-com-foto-de-licenca-livre.md`), de 24/11/2026, faz as cartas de famosos e influenciadores com fotografia de licença livre, sem retrato gerado por IA: [ICM 74] #348, em `stages/74_celebrity_survey/`; em 24/11/2026 esse estágio estava em construção, sem merge e sem publicação; o código foi mesclado em 26/11/2026 (PR #349). A decisão 0007 (`docs/decisions/0007-rodadas-enquanto-houver-confrontos.md`), de 26/11/2026, deixa a pesquisa aberta para a pessoa, em rodadas novas, enquanto houver confronto entre cartas que ela ainda não viu: [ICM 75] #350, em `stages/75_more_rounds/`; ela altera o item 2 da 0001, e esse estágio foi mesclado e publicado em 26/11/2026 (PR #352). A decisão 0008 (`docs/decisions/0008-rodadas-continuas-resultado-feed-e-perfil.md`), de 26/11/2026, faz as rodadas seguirem sem perguntar, mostra à pessoa o próprio resultado quando ela pede, põe um feed das pesquisas na capa de quem entrou e cria um perfil público, que a pessoa liga, com a primeira colocada dela nas pesquisas que marcar: [ICM 76] #354, em `stages/76_feed_profile/`; ela altera a escolha 2 da 0007 e o que "Como funciona" promete, e em 26/11/2026 esse estágio estava em construção, sem merge e sem publicação. Em 02/12/2026 o [ICM 78] #357, em `stages/78_novas_listas/`, abre duas pesquisas novas de foto, `politica-2026-03` e `famosos-02`, com as listas validadas pelo Stefan, em modo protótipo (sem conferência de licença na origem) e com borda e fundo coloridos, diferentes de carta para carta; as quatro pesquisas de antes ficam como estão. A decisão 0011 (`docs/decisions/0011-resultado-final-geral-e-da-pessoa.md`), de 02/12/2026, mostra, com a pesquisa do site encerrada, o resultado geral somado (uma pessoa um peso, blocos de 5) ao lado do da pessoa: [ICM 82] #362, em `stages/82_resultado_final/`; em 03/12/2026 esse estágio estava em construção, sem merge e sem publicação. A decisão 0012 (`docs/decisions/0012-duelo-de-duas-fotos.md`), de 04/12/2026, troca as telas de quatro cartas e a final pelo duelo de duas fotos, com os botões de voltar, pular, superlike e trocar de pesquisa embaixo, e desliga por padrão a votação misturada: [ICM 83] #367, em `stages/83_duelo_de_duas_fotos/`; ela altera a 0001, a 0007 e a 0009, e esse estágio foi mesclado e publicado em 04/12/2026 (PR #368). A decisão 0013 (`docs/decisions/0013-quem-criou-responde-a-propria-pesquisa.md`), de 04/12/2026, deixa quem criou responder a própria pesquisa, com a resposta dela fora dos insights e da ordem do feed: [ICM 84] #369, em `stages/84_dono_responde_a_propria/`; ela altera a 0010, e esse estágio foi mesclado e publicado em 04/12/2026 (PR #370). A decisão 0014 (`docs/decisions/0014-duelo-esperto.md`), de 04/12/2026, faz a pesquisa em duelo deduzir a ordem pelas respostas da pessoa, perguntar só o que ainda não dá para saber, provar cada carta antes de terminar e mostrar uma linha de andamento sem número no topo; nenhuma carta sai e a ordem inteira continua: [ICM 85] #371, em `stages/85_duelo_esperto/`; ela altera a 0007, a 0009 e a 0012, e esse estágio foi mesclado e publicado em 04/12/2026 (PR #372). A decisão 0015 (`docs/decisions/0015-tempo-de-decisao-e-aviso-do-duelo.md`), de 04/12/2026, guarda o tempo de decisão de cada duelo, só como dado, e põe em cima do duelo o aviso "Tira-teima" ou "Confirmando" quando a dupla aparece para desempatar ou confirmar: [ICM 86] #373, em `stages/86_tempo_e_aviso_do_duelo/`, que também guarda o levantamento das cinco frentes pedidas naquele dia; ela completa a 0014, e esse estágio foi mesclado e publicado em 05/12/2026 (PR #374). A decisão 0016 (`docs/decisions/0016-sugestoes-embaixo-do-duelo.md`), de 04/12/2026, põe embaixo do duelo a faixa "A seguir", com próximas pesquisas na ordem do feed, e guarda no servidor o toque em cada sugestão, só como dado de interesse: [ICM 87] #375, em `stages/87_sugestoes_embaixo_do_duelo/`; ela completa a 0012, e esse estágio foi mesclado e publicado em 05/12/2026 (PR #376). A decisão 0017 (`docs/decisions/0017-cidade-no-cadastro-e-aceite-novo.md`), de 05/12/2026, põe a cidade no cadastro (lista de municípios do IBGE) e troca o texto do aceite pela versão `2026-12-05`, que cobre a cidade, o tempo de decisão, as pesquisas abertas e a leitura por pessoa, com nome, pela equipe; quem já se cadastrou atualiza na visita seguinte: [ICM 88] #377, em `stages/88_cidade_e_aceite_novo/`; ela completa a 0004, e esse estágio foi mesclado e publicado em 05/12/2026 (PR #379). Em 05/12/2026 o [ICM 91] #378, em `stages/91_pesquisa_de_looks/`, abre a pesquisa `looks-01`, com 12 fotos de looks enviadas pelo Stefan, em cartas de foto inteira, com a observação "Fotos feitas com IA." (é o que os próprios arquivos declaram); as seis pesquisas de antes ficam como estão; os números 89 e 90 estão reservados para o painel interno dos dados e para quem cria pesquisa, e esse estágio foi mesclado e publicado em 05/12/2026 (PR #380). A decisão 0018 (`docs/decisions/0018-painel-interno-dos-dados.md`), de 05/12/2026, abre um painel só de leitura, só para as contas Google que estão numa lista do servidor (o e-mail só é comparado na entrada e não é guardado; a permissão é da sessão e dura 12 horas), com as cartas pela primeira escolha e recorte por estado, cidade, idade e gênero, os grupos pelo padrão de voto, o tempo de decisão e, por pessoa, só quem aceitou o texto novo do cadastro: [ICM 89] #381, em `stages/89_painel_interno_dos_dados/`; ela completa a 0017; esse estágio foi mesclado e publicado em 05/12/2026 (PR #383), com o painel desligado até a lista de contas ser posta no servidor. A decisão 0019 (`docs/decisions/0019-reconhecimento-de-quem-cria.md`), de 05/12/2026, dá a quem cria pesquisa o reconhecimento do que ela recebe, só com leituras do que o servidor já guarda (o número "respostas" no perfil, os marcos na Atividade, mais números na página da própria pesquisa e o convite para compartilhar): [ICM 90] #382, em `stages/90_quem_cria_reconhecimento/`; esse estágio foi mesclado e publicado em 05/12/2026 (PR #384). Em 07/12/2026 o Stefan testou no celular os estágios 74 a 91 e, com o sim dele, as issues deles foram fechadas, menos a #362 do [ICM 82]: nenhuma pesquisa do site tinha data de fim, e o resultado geral nunca tinha aparecido no ar. A pedido dele, a pesquisa `politica-2026-02` ("Em quem você confia mais?") passou a ter data de fim, 08/12/2026 à 0h de Brasília, em `shared/photo-survey.js`: fechada, ela sai das listas de pesquisas abertas e mostra o resultado final. A decisão 0020 (`docs/decisions/0020-app-nas-lojas-com-capacitor.md`), de 08/12/2026, leva o PoliMatch às lojas com apps de iPhone e Android que embrulham o mesmo app web com o Capacitor, com o site embutido no app e os projetos nativos em `mobile/`, compilados no CI: [ICM 92] #386, em `stages/92_app_nativo/`, a casca nativa; esse estágio foi mesclado em 08/12/2026 (PR #387), com só a API publicada (ela passou a aceitar as origens do app), e nada foi para as lojas. Os estágios 93 (entrar no app com Google e com Apple), 94 (exigências das lojas) e 95 (atualização da parte web pelo app, assinatura e testes das lojas) vêm depois, e as contas das lojas vão ficar em nome de uma empresa (resposta do Stefan em 08/12/2026). A decisão 0021 (`docs/decisions/0021-uma-pedra-por-pessoa.md`), de 11/12/2026, dá a cada uma das 20 cartas de política uma pedra própria, com a cor tirada da roupa, do cabelo, dos óculos ou da maquiagem da própria foto, sem cor de partido ou de campanha e sem mexer no rosto: [ICM 96] #389, em `stages/96_cores_das_cartas/`. Cada etapa precisa de Issue própria e de gate humano.
Desde 16/11/2026 estão em produção os estágios 70, 71 e 72: duas pesquisas de Política com a capa em lista, o cadastro obrigatório com CPF para responder (decisão 0004) e o compartilhar com imagem. No pacote publicado, a página da pesquisa não pede mais jogador sem conta. O que foi e o que não foi conferido em produção está nos HANDOFF desses estágios. O estágio 73 (pesquisa de roupas de demonstração, com 16 cartas desenhadas por código) foi publicado em 23/11/2026, com API e app no commit `2cfa3e9`; o que foi e o que não foi conferido em produção está no HANDOFF dele. O estágio 74 (pesquisa de famosos e influenciadores, com 20 cartas de fotografia de licença livre e a página de créditos) foi publicado em 26/11/2026, com API e app no commit `6e38d32`; o que foi e o que não foi conferido está no HANDOFF dele. O estágio 75 (rodadas novas enquanto houver confrontos por ver) foi publicado no mesmo dia, mais tarde, com API e app no commit `e0914ae`; o que foi e o que não foi conferido está no HANDOFF dele. Desde 14/11/2026 a pesquisa de Política é a capa do site, em produção, com menu novo e a página "Como funciona"; as páginas do produto anterior saíram do site e o código das páginas saiu de `app/` (o que ficou de resto está no HANDOFF do estágio 69). As rotas do jogo anterior continuam na API. O programa de maturidade (#309) continua ativo e corre em paralelo à etapa 1 da pesquisa por foto; nenhum bloqueio dele foi dispensado. Ninguém de fora é chamado antes de o aplicativo estar testado.

A lista abaixo descreve o programa anterior, a reconstrução do frontend. Desde a troca da capa ela é histórico: não descreve mais o que está no ar. Para as telas novas da pesquisa por foto não valem o tema malaquita na interface nem a descrição curta na carta. As cartas com moldura valem na tela de voto, desde que todas as cartas de uma pesquisa usem o mesmo padrão (decisão 0002).

O programa ICM anterior é a reconstrução do frontend PoliMatch, com foco em:

- UX/UI mobile-first;
- tema claro/porcelana com malaquita estrutural;
- cards com proporção de TCG semelhante às referências aprovadas;
- clique direto na carta para votar;
- descrição curta de quem a pessoa é e o que faz;
- Chromas como foco visual;
- sistema próprio de botões;
- sound design e haptics para reforçar interação, progresso e recompensa sem favorecer candidato específico;
- coleção, ranking e torneio coerentes com o novo design;
- SSO real fica fora desta rodada e será tratado depois.

# PoliMatch — Contexto global ICM

## Entrega consolidada autorizada em 17/09/2026

Stefan solicitou uma única PR sem conflitos com as issues abertas prontas.
O estágio 16 registra o escopo e as decisões desta entrega, incluindo coleção
gratuita, aquecimento/desempate e fechamento pessoal. A autorização permite
consolidar unidades na mesma PR, sem fabricar gates humanos ou mesclar sem revisão.
## Recuperação autorizada em 17/09/2026 — issue #202

Stefan solicitou construir as issues e recolocar o jogo em operação, escolhendo
expressamente restaurar fotografias existentes nas cartas e adiar ilustrações.
O estágio ativo é `stages/15_operation_recovery/CONTEXT.md`. A recuperação pode
publicar um catálogo mínimo de nome/fotografia previamente selecionada, com estado
`restored`; não equivale à aprovação dos textos editoriais, da taxonomia pendente
ou de agregados. Esses conteúdos continuam retidos até suas próprias evidências.

## Integração autorizada em 17/09/2026

O responsável solicitou mesclar as PRs pendentes #191, #194, #195, #199, #200 e
#201. A combinação é documentada em `stages/14_aggregate_publication/CONTEXT.md`.
O código inclui DOM persistente, perfil acessível, taxonomia, gate editorial,
piloto de arte bloqueado e controle de publicação agregada. A mescla não encerra
as validações humanas das issues #166, #167, #171, #173, #176 e #177.
Conteúdo sem aprovação externa e agregados sem autoridade continuam retidos.

## Norte do produto

Desde 12/11/2026, por decisão do Stefan, a direção do PoliMatch é ser uma pesquisa de preferência por foto: a pessoa se diverte escolhendo fotos e disso sai a preferência do público. O registro completo está em `docs/decisions/0001-pesquisa-de-preferencia-por-foto.md`.

Essa direção está no ar desde 14/11/2026: a pesquisa de Política por foto é a capa do site (decisão 0003) e, desde 16/11/2026, está publicado o código que exige entrar com Google e ter o cadastro com CPF para responder (decisão 0004; a recusa não foi exercitada em produção pelo agente, ver o HANDOFF do estágio 71). As páginas do jogo casual de comparação descrito nesta página saíram do site em 14/11/2026; as rotas dele continuam na API. As decisões abaixo ficam como registro desse produto anterior e valem para o que restou dele. Cada etapa nova da direção continua passando pelo gate humano.

Norte anterior, mantido como histórico: "PoliMatch é um jogo casual de comparação entre personalidades públicas. Não é pesquisa eleitoral. O produto deve ser simples de jogar, visualmente próprio, colecionável e agradável no celular." A frase "Não é pesquisa eleitoral" valia, e era exibida, no produto anterior. Ela saiu do site com a capa antiga em 14/11/2026 (decisão 0003): o site novo não exibe enquadramento nenhum. Ela não vale para a direção nova: o texto que a substitui ali depende da revisão jurídica (Q5 da #277), e até lá o repositório não afirma nenhum enquadramento para a pesquisa por foto.

## Direção nova: pesquisa de preferência por foto — issue #318

Em 12/11/2026 Stefan respondeu à Q1 da #277 com um caminho fora das três opções. Estágio `stages/67_photo_survey_direction/CONTEXT.md`. Resumo da decisão:

- Cada pesquisa é um conjunto de fotos e uma pergunta curta, com começo e fim. Só foto e nome, sem texto para ler.
- Qualquer pessoa joga. A escolha só entra na pesquisa com cadastro por CPF. (Alterado pela decisão 0004, de 16/11/2026: só responde quem entrou com Google e tem cadastro com CPF; o cadastro vem antes.)
- Quem jogou vê os cinco primeiros. Só a resposta somada sai do PoliMatch, nunca o dado de uma pessoa.
- Abre com Política, Famosos e influenciadores, e Futebol. A decisão 0002 fixou a ordem das três primeiras construções: política, celebridades e influenciadores, roupas. (Alterado pela decisão 0005, de 23/11/2026: política, roupas, celebridades e influenciadores.)
- Os jogos de leitura e a parte cívica e de notícias ficam no ar sem trabalho novo. (Alterado pela decisão 0003, de 14/11/2026: saem do site quando a pesquisa virar a capa.)
- Telas novas minimalistas: fundo neutro e um único verde. Na hora do voto vale a carta com moldura, no mesmo padrão para todas as cartas da pesquisa (decisão 0002, de 13/11/2026, que alterou o "foto sem moldura" da 0001).

Nada disso está liberado para produção por este registro. A ordem do trabalho era maturidade primeiro (#309); desde a decisão 0002 a etapa 1 da pesquisa ([ICM 68] #324) corre em paralelo, sem dispensar nenhum bloqueio de maturidade. As respostas às Q2, Q3 e Q4, com a proposta para a Q6, estão na #277; nenhuma delas libera produção. Continuam sem resposta a Q5 (controlador de dados e revisão jurídica) e a visibilidade do repositório. A convivência entre o login Google e o CPF foi respondida pela decisão 0004, por delegação. O gate de publicação agregada (#177) e a política de integridade do voto continuam em vigor.

Antes de propor ou alterar tela, regra de voto ou cadastro, ler o registro de decisão: ele lista o que continua valendo e o que deixa de valer para as telas novas.

## Decisões atuais aprovadas

As decisões desta lista descrevem o produto anterior, que saiu do site em 14/11/2026 (decisão 0003): valem como histórico e para o que restou dele na API. A referência para o que não se aplica à direção nova é a tabela do registro de decisão. A marca "Substituída para as telas da pesquisa por foto" aparece só nas principais, como atalho.

- O frontend anterior foi rejeitado e será substituído, não remendado.
- A direção de arte `Malaquita 2026 / Digital First` enviada em 13/09/2026 está aprovada e é a referência visual oficial. Substituída para as telas da pesquisa por foto pela decisão 0001 (#318), com a ressalva da decisão 0002: as cartas com moldura valem nessas telas. Valia para o produto anterior.
- O shell usa malaquita escura; porcelana aparece em placas de nome e superfícies editoriais; ouro indica progresso e raridade.
- Cards têm moldura facetada, fotografia dominante, marca pequena, raridade no canto e placa inferior clara.
- Chromas ampliam luz, cor e materialidade progressivamente; o efeito prismático máximo é reservado à Chroma comemorativa.
- O catálogo mestre tem 125 pessoas reconhecíveis: 100 nomes políticos e 25 influenciadores. Por decisão do usuário em 15/09/2026, os influenciadores com fotografia aprovada também participam da edição principal enquanto a edição independente ainda não existe.
- O núcleo é uma rodada rápida de quatro pessoas: todas aparecem com a mesma exposição, um toque confirma uma única preferida e a rodada seguinte traz quatro novas opções.
- Cada escolha gera três comparações auditáveis para o ranking — a escolhida vence as outras três — mas conta como uma única rodada para o jogador e para os indicadores de uso.
- O menu de assuntos nasce pronto para expansão, mas somente `Eleições 2026` estará ativo na primeira edição; ela reúne todos os perfis com fotografia aprovada.
- `Influenciadores` poderá ser uma edição independente futura, sem retirar essas personalidades da edição principal atual.
- Escândalos e acontecimentos serão curadorias independentes, começando posteriormente por casos como Banco Master, Mensalão, INSS e 8 de Janeiro.
- Cada pessoa terá perfil educativo, fontes e contexto suficientes para uma escolha informada. Substituída para as telas da pesquisa por foto pela decisão 0001 (#318); valia para o produto anterior.
- Existirão ranking da edição e ranking pessoal. Ranking geral entre assuntos só será exibido quando houver mais de um assunto ativo. Substituída para as telas da pesquisa por foto pela decisão 0001 (#318); valia para o produto anterior.
- Cards e Chromas são colecionáveis; Chromas são obtidas por sorte e não determinam o ranking.
- Duelos usam carta padrão por default. Apenas o próprio jogador pode aplicar uma Chroma possuída àquela pessoa.
- Novos debates e discussões podem lançar novas Chromas versionadas sem alterar votos ou rankings anteriores.
- A suspensão temporária da Coleção em 15/09/2026 é substituída pela entrega da #183 autorizada em 17/09/2026: a navegação mostra `Início`, `Duelo`, `Coleção` e `Ranking` quando a coleção está habilitada. A entrada abre inventário real adquirido gratuitamente; a antiga galeria de demonstração sai do fluxo.
- As fotografias serão curadas e tratadas com padrão profissional, sem alterar a identidade da pessoa.
- A aprovação visual dos retratos começa por um lote de dez pessoas antes da escala fotográfica completa.
- O app continua online-only: nenhuma escolha é confirmada antes do servidor.
- A identidade sonora usa impactos graves, atrito curto e brilho metálico discreto, sintetizados localmente após interação do usuário; nunca varia por pessoa e oferece controle persistente para desligar.
- O resultado da rodada permanece por um instante nas quatro cartas: a escolhida sobe e acende, as outras três descem e perdem saturação, sempre com os deltas reais de Elo e sem cobrir os rostos. Substituída para as telas da pesquisa por foto pela decisão 0001 (#318); valia para o produto anterior.
- Faixas de Elo e eventos de ultrapassagem, subida, queda e baixa pontuação recebem respostas visuais, sonoras e hápticas próprias. O texto pode provocar com humor leve, mas nunca julga ideologia ou dignidade da pessoa.
- Por decisão do usuário em 15/09/2026, o acesso com Google entra como opção simples para salvar e recuperar progresso; jogar anonimamente continua permitido. (Para a pesquisa por foto, alterado pela decisão 0004, de 16/11/2026: só responde quem entrou com Google e tem cadastro com CPF.) Publicação automática permanece fora do primeiro corte e compartilhamento será iniciado pelo usuário.

## Referências visuais aprovadas

- `stages/10_rebuild_eleicoes_2026/references/approved-art-direction/01_duelo_mobile.jpeg`
- `stages/10_rebuild_eleicoes_2026/references/approved-art-direction/02_sistema_raridades.jpeg`
- `stages/10_rebuild_eleicoes_2026/references/approved-art-direction/03_chroma_comemorativa.jpeg`

Essas peças definem direção de arte, não dimensões literais da interface. A implementação deve preservar leitura, toque e as quatro cartas completas na mesma tela: grade 2 × 2 no celular e uma fileira de quatro no desktop.

As explorações posteriores estão documentadas em `stages/10_rebuild_eleicoes_2026/references/ART_DIRECTION.md`. Elas podem fornecer textura editorial e inspiração para a revelação, mas não substituem a fonte de verdade.

## Estado técnico atual

- Frontend: Vite/JavaScript.
- PWA e frontend consolidados em `app/`; o diretório duplicado `front/` foi removido nesta reconstrução.
- Backend/API e ranking agregado já existem.
- Produção usa Dokploy e o autodeploy não tem se mostrado confiável; publicação precisa ser confirmada manualmente.
- Houve regressão anterior em que o PWA redirecionava para Ranking quando player-sync falhava; hotfix já foi aplicado.
- O redesign anterior foi parcial e sofreu com cascata CSS; esta rodada deve evitar overlays intermináveis e consolidar componentes novos.

## Objetivo deste programa ICM

Construir do zero um frontend coerente e testável para `Eleições 2026`, preservando somente contratos sólidos do backend e removendo as camadas visuais anteriores.

## Fora de escopo desta rodada

- Outros provedores de identidade além do acesso opcional com Google aprovado na etapa 11.
- Migração de banco motivada apenas por autenticação.
- Construção das edições independentes `Influenciadores` e `Escândalos`.
- Manipulação de ranking para favorecer qualquer pessoa.
- Reescrita desnecessária do backend que não seja exigida pelo frontend.

## Gate final

O programa só é considerado concluído quando:

1. O usuário escolhe `Eleições 2026` e chega à primeira rodada de quatro sem ambiguidade.
2. As quatro cartas aparecem juntas, com a mesma exposição, sem exigir rolagem para decidir em iPhone e desktop.
3. A pessoa pode entender quem é cada participante sem perder a rodada atual.
4. O voto só produz resultado depois de confirmado pelo servidor.
5. Ranking da edição, ranking pessoal e coleção têm papéis claramente separados.
6. Cards básicos e revelação de Chroma passam por gate visual humano.
7. O catálogo mestre contém exatamente 125 pessoas e cada assunto público expõe apenas perfis e fotografias aprovados para aquela curadoria.
8. Testes críticos, build, deploy e QA pós-deploy são confirmados.

## Duas escolhas ordenadas — issue #239
A decisão posterior de Stefan substitui a escolha única no núcleo de quatro cartas: primeira preferência recebe mais pontos que segunda; as duas restantes recebem a mesma penalização. O estágio ativo é stages/19_ordered_two_choices/CONTEXT.md. Histórico e modos binários permanecem compatíveis. Substituída para as telas da pesquisa por foto pela decisão 0001 (#318); valia para o produto anterior.

## Quem disse isso? — issue #244
Novo modo de conhecimento aprovado por Stefan, independente do ranking político. Estágio stages/20_quote_quiz/CONTEXT.md. Layout: duas cartas clicáveis, nome uma vez, frase real e revelação com fonte.

## Edição presidencial — issue #246
Stefan aprovou o resultado do estágio 20 e definiu novo recorte editorial, com vozes misturadas e propostas oficiais. Estágio ativo: stages/21_presidential_quiz/CONTEXT.md. Preservar autoria real e distinguir resumo de plano de citação literal.

## Duelos da corrida e Chroma — issue #249
Em 21/10/2026 Stefan solicitou duelos com todas as categorias de apoiadores
consolidadas na conversa e uma nova camada visual de cartas TCG. Estágio ativo:
`stages/22_presidential_chroma_duels/CONTEXT.md`. Esta curadoria tem temas próprios,
não substitui snapshots históricos e exclui Michelle, Jair, Eduardo Bolsonaro e
Romeu Zema. As regras de duas escolhas e confirmação online permanecem vigentes.

## Correção do menu da corrida — issue #255
Em 23/10/2026 Stefan apontou a navegação sobreposta às cartas no celular.
Estágio 25: faixa inferior em linha própria, conteúdo rolável separado, sem
mudar jogo ou pontuação. As Chromas especiais Lula 13 e Flávio 22 são artes
do estágio 26, apresentadas para avaliação e ainda fora do runtime.

## Completar menu principal — issue #259
Em 23/10/2026 Stefan mostrou que a página principal ainda conserva outro menu
flutuante. Estágio 27 aplica a mesma faixa separada também ao shell de Início,
Duelo, Coleção e Ranking, preservando navegação cívica e controles existentes.

## Capa presidencial — issue #261
Em 23/10/2026 Stefan pediu Flávio, Lula, Nikolas e Janja na capa principal.
Estágio 28 usa as artes especiais existentes Flávio azul/22 e Lula vermelha/13
somente na capa, preservando jogos, inventário e as Malaquitas de Nikolas/Janja.
Substituída para as telas da pesquisa por foto pela decisão 0001 (#318); valia
para o produto anterior.

## Vinte Chromas Políticos — issue #263
Em 23/10/2026 Stefan solicitou refinar todas as Chromas da seção política.
Estágio 29 renova as vinte artes da categoria politicos na corrida, com masters,
fontes, prompts e derivados rastreáveis. Preserva capa, demais categorias e regras.

## Rodada diária com Chromas e encaixe no iPhone — issue #265
Em 24/10/2026 Stefan reportou que a raiz ainda não ativava as novas artes e
pediu reduzir a escala no iPhone 17 Pro Max. Estágio 30 aplica as edições
existentes aos slots persistentes diários/livres/pares, mantendo a foto documental
como reserva. A grade móvel usa o espaço restante real do shell. Sem mudar
sessão diária, escolhas, ranking ou propriedade de itens da Coleção.
Substituída para as telas da pesquisa por foto pela decisão 0001 (#318); valia
para o produto anterior.

## Fato ou fake — issue #267
Em 24/10/2026 Stefan solicitou jogo com falas pragmáticas do debate da Globo
de 23/10/2026. Estágio 31 inclui autoria, revelação explicada e documentos
consultáveis. Selecionar apenas verdadeiro/falso claros; não converter
qualificações editoriais ou promessas em falsidade. Jogos e ranking preservados.

## Capa dos duelos — issue #269
Stefan pediu Flávio e Lula no lugar de Marçal e Erika na vitrine da arena
independente. Estágio 32 reutiliza as artes especiais e preserva Nikolas/Janja.

## Quiz combinado e Chromas — issue #271
Stefan pediu juntar autoria e checagem no Quem disse isso, com selo grande e
resposta livre, e usar as artes novas nas cartas. Estágio 33 preserva edições
anteriores, fontes e separação entre erro de autoria e falsidade do conteúdo.

## Checagem documental — issue #273
Stefan autorizou validar a pauta do Mentiras do Lula contra documentos e dados
originais e incorporar as conclusões sustentadas. Estágio 34 registra 13 itens
do debate e oito anteriores; edição 4 preserva versões/progresso e restringe
o selo aos recortes verificáveis. Sem transformar ausência de prova em falso.

## Proteger o banco — issue #279
A auditoria de 30/10/2026 apontou falta de backup externo e de restauração
provada. Estágio 37: reset da edição só em banco vazio, smokes restritos a
banco descartável e fora da imagem, backup com manifesto, ensaio de
restauração e docs/ops. Painéis, bucket e ensaio com dump real ficam com Stefan.

## Primeira visita sem jogador — issue #282
Auditoria de maturidade de 30/10/2026, bloqueio B4. Estágio 40: capa,
navegação e quizzes abrem sem escrita no servidor; o jogador anônimo nasce na
primeira jogada. A recusa da cota de jogos novos por rede tem aviso próprio,
com login Google e horário de liberação, e a janela passa ao dia editorial.
O limite de 3 por rede continua até a decisão Q4 da #277.

## Saber qual commit está no ar e CI em main — issue #287
Auditoria de maturidade de 30/10/2026. Estágio 45: o build do app grava o SHA
do commit em `/version.json` e na meta `polimatch-release`, os retratos usam o
hash do conteúdo como versão e o `ci.yml` roda em todo PR e em todo push para
`main`, com o check único `ci-gate`. O ruleset de `main` foi aplicado em
13/11/2026. A chegada do SHA ao build do Dokploy fica com Stefan
(docs/ops/RELEASE.md).

## Pesquisa por foto, etapa 1 — issue #324
Decisão 0002, de 13/11/2026: a construção começa pela política que já funciona,
no formato novo e com as cartas de moldura que já existem; depois celebridades
e influenciadores; depois roupas com imagens próprias. (Ordem alterada pela
decisão 0005, de 23/11/2026: roupas antes de celebridades.) Estágio
`stages/68_photo_survey_politics/CONTEXT.md`: 16 cartas em 4 telas de 4, final
e confirmação, em página própria ao lado do jogo atual. Sem CPF, sem resultado
público e sem mudança no jogo que está no ar. Ninguém de fora é chamado antes
de o aplicativo estar testado.

## A pesquisa vira a capa — issue #331
Decisão 0003, de 14/11/2026: `polimatch.com.br` passa a abrir direto na
pesquisa aberta, com menu no padrão novo, e as páginas do produto anterior
saem do site. Estágio `stages/69_survey_home/CONTEXT.md`. Nada muda no
servidor nem no banco. A troca foi publicada em 14/11/2026: as seções acima
sobre a capa, a rodada diária, os quizzes e o visual do jogo passam a ser
histórico. O código dessas páginas saiu de `app/` na entrega 69d.

## Capa com várias pesquisas — issue #334
Avaliação do Stefan em 14/11/2026: a capa nova estava simples demais. Estágio
`stages/70_more_surveys/CONTEXT.md`: uma segunda pesquisa de política (outra
pergunta sobre as mesmas 20 cartas), a capa com a pesquisa em destaque, as
outras e as que vêm, as escolhas que a pessoa já fez e o compartilhamento da
escolha. Sem resultado somado e sem rota nova no servidor. Publicado em
16/11/2026, com API e app no commit `59ca9a1`.

## Cadastro obrigatório com CPF — issue #336
Instrução do Stefan em 16/11/2026: "cria o login obrigatório para cpf para
poder entrar e jogar. sem esse cadastro a pessoa não pode entrar e dar voto."
Registro em `docs/decisions/0004-cadastro-obrigatorio-com-cpf.md`; estágio
`stages/71_cpf_registration/CONTEXT.md`. Só responde uma pesquisa quem entrou
com Google e fez o cadastro (CPF, faixa de idade, gênero, estado e
consentimento), uma vez por conta. O servidor recusa sorteio e resposta sem o
cadastro e não guarda o número do CPF, só um código gerado a partir dele. A
capa continua aberta a qualquer visitante. Isso altera o item 3 da decisão
0001 ("a pessoa joga primeiro e se cadastra depois") e responde, por
delegação, à pendência "Login Google e CPF". A revisão jurídica do tratamento
de CPF com preferência política (#283) continua aberta, e publicar com ela
aberta é decisão do Stefan. Publicado em 16/11/2026, com API e app no commit
`28fd962`, por instrução dele ("Sim, os dois").

## Compartilhar com imagem — issue #338
Avaliação do Stefan em 16/11/2026, com o estágio 70 no ar: "Compartilhar:
Deve gerar uma imagem com minhas escolhas, não apenas o link." Estágio
`stages/72_share_image/CONTEXT.md`: a imagem leva a escolhida e as
finalistas; o toque só tem dois destinos, o compartilhamento do aparelho só
com a imagem ou a prévia na tela com "Baixar imagem"; o link só vai se a
pessoa pedir. Só o app muda. Publicado em 16/11/2026, com o app no commit
`28fd962`. O ajuste de texto pedido depois ("Também na final" no lugar de
"Minhas finalistas", #342) foi publicado em 23/11/2026, com o app no commit
`0e99eae`.

## Pesquisa de roupas de demonstração — issue #345
Em 23/11/2026, à pergunta do agente sobre passar a demonstração de roupas à
frente da pesquisa de famosos, o Stefan respondeu: "Sim, roupas antes"
(decisão 0005, que altera a ordem de construção da decisão 0002). Estágio
`stages/73_clothes_demo/CONTEXT.md`: uma terceira pesquisa, `roupas-demo-01`,
"Qual você usaria?", com 16 cartas de roupa desenhadas por código no próprio
repositório, sem foto, pessoa, preço nem marca de terceiros. A entrada da
pesquisa diz que as peças são de demonstração. As regras e o cadastro não
mudam. A pesquisa de roupas vem depois das duas de Política: quem já
respondeu as duas passa a vê-la em destaque na capa. "Roupas" sai de "Em
breve". Publicado em 23/11/2026, com API e app no commit `2cfa3e9`.

## Pesquisa de famosos e influenciadores — issue #348
Em 24/11/2026 o Stefan respondeu "Sim, começa" e, depois, "Sim, baixa" à
proposta de fazer as cartas com fotografia de licença livre da Wikimedia
Commons dentro de uma moldura desenhada por código (decisão 0006). Estágio
`stages/74_celebrity_survey/CONTEXT.md`: uma quarta pesquisa, `famosos-01`,
"De quem você é mais fã?", com 20 cartas e sorteio de 16. A página nova
"Créditos das fotos" lista autor, licença e origem de cada foto, e a imagem
do compartilhar leva o crédito. Nenhum retrato é gerado ou editado por IA. A
pesquisa de famosos vem depois das duas de Política e antes da de roupas.
"Em breve" fica sem itens. A licença livre trata do direito de quem fez a
foto, não do direito da pessoa retratada; como o agente lê a resposta à Q3
da #277 para estas fotos é uma das escolhas listadas na decisão 0006.
Publicado em 26/11/2026, com API e app no commit `6e38d32`.

## Rodadas novas enquanto houver confrontos por ver — issue #350
Em 26/11/2026 o Stefan pediu que a pesquisa fique aberta para votar enquanto
houver confrontos que a pessoa ainda não votou, e respondeu "É isso." à
leitura do agente: rodadas novas da mesma pesquisa, com grupos diferentes,
até cada carta ter enfrentado todas as outras (decisão 0007, que altera o
item 2 da decisão 0001). O resto é escolha do agente, listada na decisão
0007 e detalhada em `stages/75_more_rounds/CONTEXT.md`: uma resposta por
rodada; o servidor monta as rodadas seguintes com prioridade para as duplas
que a pessoa ainda não viu; as respostas já gravadas valem como primeira
rodada, e as rodadas seguintes vão para tabelas novas; no resultado, cada
pessoa vale uma só, com todas as rodadas dela. Nenhuma soma é calculada
neste estágio. Mesclado e publicado em 26/11/2026, com API e app no commit
`e0914ae`.

## Rodadas contínuas, resultado da pessoa, feed e perfil — issue #354
Em 26/11/2026 o Stefan pediu que as rodadas sigam sem a pergunta "Mais uma
rodada", que a pessoa veja o resultado prévio quando pedir, um feed das
pesquisas na página inicial de quem entrou e um perfil como no Instagram,
com a foto da primeira colocada nas escolhas da pessoa em cada pesquisa. O
resultado prévio é o da própria pessoa; o perfil é visível a outras pessoas
e só depois de a pessoa ligar (decisão 0008, com as respostas dele). O resto
é escolha do agente, listada na decisão: como se chega ao primeiro lugar,
aceite próprio, pesquisas marcadas uma a uma, nome de perfil escolhido, perfil
só pelo link. Estágio `stages/76_feed_profile/`. Em 26/11/2026 o estágio estava
em construção, sem merge e sem publicação; publicar o perfil depende da
revisão jurídica que o Stefan decidir.

## Pesquisas novas de Política e Famosos — issue #357
Em 26/11/2026 o Stefan validou as listas ("Sim, ficam"); em 01/12/2026
pediu "Pesquisas novas" e autorizou o download das fotos; em 02/12/2026
fechou a lista de Política, pôs o estágio em modo protótipo (sem conferência
de licença na origem) e pediu cartas com borda e fundo coloridos, diferentes
de carta para carta. Estágio `stages/78_novas_listas/CONTEXT.md`: duas
pesquisas, `politica-2026-03` ("Política 2026", "De quem você gosta mais?") e
`famosos-02` ("Famosos 2026", "Quem você mais curte?"), com 20 cartas de foto
cada e sorteio de 16, no fim da ordem da capa. As quatro de antes não mudam.
Em construção, sem merge e sem publicação.


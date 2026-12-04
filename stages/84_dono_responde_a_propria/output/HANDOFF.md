# HANDOFF — ICM 84 (#369) — Quem criou responde a própria pesquisa

Branch `icm-84-dono-responde-a-propria-pesquisa`, base `main` em `479d491`.
Decisão 0013. Sem migração de banco.

## O que foi feito

- **Servidor (`back/src/social-store.js`):** a recusa `SOCIAL_ANSWER_OWN` saiu
  de `createdSurveyEngine`. Quem criou sorteia, responde e lê o próprio
  resultado com as regras de todo mundo. A pesquisa tirada do ar segue sem
  voto.
- **Insights:** `surveyInsights` passa a identidade de quem criou a
  `surveyPeople` (`back/src/photo-survey-store.js`, parâmetro novo
  `exceptPlayerId`), que a deixa de fora da contagem de pessoas, das rodadas e
  do ranking somado.
- **Feed:** `responsesSince` não conta as respostas de quem criou nas
  respostas das últimas 24 h.
- **App:** rota `?c=<id>&ver=responder` (`social-routes.js`); botão
  "Responder" e a linha "Sua resposta não entra nos insights" na tela da
  própria pesquisa (`social-page.js`); no duelo dela, "Ver insights" no lugar
  de "Denunciar", e no resultado, no lugar de "Próxima pesquisa"
  (`photo-survey-page.js`).
- **Ajustes de tela achados no caminho:** o link com cara de botão herdava a
  cor do texto e sumia no fundo escuro (`.sp-main a.sp-btn--primary`); o nome
  de quem criou, sobre a entrada, saía no azul padrão de link.
- **Testes:** `social-smoke.mjs` (quem criou responde; insights e ordem do
  feed não mudam com as respostas dela; as dos outros seguem contando);
  `social.test.js` (rota nova); `social.mjs` com dois cenários novos.

## Escolhas novas do agente

1. A resposta de quem criou fica fora dos insights: o bloco segue sendo de 5
   outras pessoas.
2. Ela também não conta na ordem do feed de quem segue nem nas indicações.
3. "Responder" fica no topo dos insights; o endereço do duelo é
   `?c=<id>&ver=responder`.
4. Na própria pesquisa, "Ver insights" entra no lugar de "Denunciar" e de
   "Próxima pesquisa".
5. Quem criou sem nome de perfil vê "Sua pesquisa" no lugar do "@nome".

## Revisão independente

Um agente só de leitura revisou o diff. Nada grave; o SQL novo foi conferido
contra as chaves de `player_identities` e `player_history_links`.

- **Corrigido:** quem criou sem nome de perfil via "@" vazio e um link para
  perfil inexistente no duelo. Agora "Sua pesquisa", com cenário no
  `social.mjs`.
- **Corrigido:** trocar de conta com o formulário de cadastro na tela, numa
  pesquisa criada, seguia com a visão da conta anterior. A página reabre com
  a conta atual, como já fazia fora do cadastro.
- **Reforçado:** o smoke do feed agora tem uma pesquisa com respostas de quem
  criou e de outras pessoas.
- **Ficou como está:** se a equipe tira a pesquisa do ar com quem criou no
  meio do duelo, a tela de "não disponível" não traz "Ver insights";
  recarregar leva aos insights com o aviso certo.
- **Sem teste:** quem criou com jogador incorporado depois de responder
  (`player_history_links`). Conferido só por leitura.

## Ordem de publicação

API antes do app: o app novo mostra "Responder", e a API de antes recusaria o
sorteio de quem criou.

## Não conferido

- Nenhum voto em produção; o botão real do Google não foi usado.
- Celular de verdade.

## Depende do Stefan

- Testar no celular: abrir uma pesquisa sua, tocar em "Responder", jogar, e
  conferir que os insights não contam a sua resposta.
- Rever as escolhas 1 a 5 acima.

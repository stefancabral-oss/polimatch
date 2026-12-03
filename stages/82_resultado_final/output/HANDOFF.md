# HANDOFF — ICM 82 (#362) — Resultado final: o geral e o da pessoa

Base: `main` em `9a37672`. Nada foi mesclado nem publicado.

## O que foi feito

- **Shared:** `overallResult(survey, people)` em `shared/photo-survey.js`:
  soma por carta, uma pessoa um peso, blocos de 5, desempate fixo.
- **Back (só leitura, sem tabela nova):** `GET /api/photo-surveys/:id/result`
  passa a trazer `status` e, com a pesquisa encerrada, `overall`
  (`people`, `rankedPeople`, `votes`, `ranking: [{cardId, points, votes}]`).
  `surveyPeople` lê as pessoas e rodadas de uma pesquisa (identidade = jogador
  mais os ligados no login) e é usada pelo geral e pelos insights da ICM 80,
  que continuam iguais. O perfil leva o `status` de cada pesquisa respondida.
- **App:** tela "Resultado final" com abas "Geral" e "Você" (lista de abas
  com setas, Home e End), primeira colocada, até 4 seguintes com votos e
  pontos, o total de votos e quantas pessoas foram somadas. "Fechada" virou
  "Encerrada". A tela de encerrada tem "Ver resultado final" para quem entrou
  e o convite para entrar para quem não entrou. No feed, a encerrada aparece
  com "Encerrada" e "Ver resultado final" (`?p=<id>&ver=resultado`); na grade
  do perfil, com a marca "Encerrada".
- **Pesquisa criada:** não encerra, então só tem "Você" (o resultado da
  pessoa). Nada muda nela.
- **Testes:** unitários novos em shared, app e back; cenários novos em
  `photo-survey.mjs` (29 e 30) e `site-shell.mjs` (47); o smoke
  `test:photo-survey` prova o geral no PostgreSQL, inclusive que uma ligação
  feita depois do fechamento não muda o geral.

## Escolhas novas do agente

1. Uma pessoa, um peso: os pontos de cada pessoa são divididos pelo número de
   rodadas dela (cada pessoa soma o mesmo total, o de uma rodada). Os votos somam sem peso.
2. Votos de uma carta = vitórias em tela + vitórias na final.
3. Piso: só pessoas em blocos completos de 5, pela ordem da primeira
   resposta; com menos de 5, ranking vazio e a tela explica.
4. Foto do fechamento: só respostas e ligações de jogadores anteriores a
   `closesAt`.
5. Desempate: pontos arredondados a uma casa (como aparecem), votos,
   vitórias na final, ordem da carta.
6. `overall` só sai com status `closed`, calculado com o relógio do servidor.
7. Vê o geral toda conta com cadastro com CPF, mesmo sem ter respondido. Sem
   cadastro: a tela de encerrada com "O resultado final aparece para quem fez
   o cadastro com CPF.", sem o botão (que só repetiria a recusa). Sem conta:
   "Entre com Google para ver o resultado final."
8. A tela abre no "Geral" quando há geral para mostrar; senão no "Você".
9. Compartilhar só no "Você".
10. No feed, toda encerrada mostra "Ver resultado final", respondida ou não.
11. Na grade do perfil, a pesquisa do site encerrada leva a marca
    "Encerrada" e abre o resultado final.
12. Geral com gente somada mas nenhuma carta conhecida pelo app: "Geral
    indisponível". Servidor antigo sem `overall`: também "Geral indisponível".
13. Abas com 44 px de altura (toque).

## Revisão independente

Um subagente só de leitura revisou o diff: sem XSS, sem erro de conta, a
refatoração dos insights mantém o congelamento por bloco, servidor e app
concordam no formato.

Corrigido:
- Ligação de jogadores feita depois do fechamento mudava quem entrava na soma
  (duas leituras subtraídas podiam isolar uma pessoa): agora vale a foto do
  `closesAt`.
- Conta sem cadastro voltava sempre ao mesmo botão que dava a mesma recusa.
- Texto contraditório quando o app não conhece nenhuma carta do geral.
- Ordem com pontos que aparecem iguais na tela: desempata por votos.
- Abas abaixo de 44 px.

Aceito e registrado (decisão 0011, "Riscos aceitos"):
- Com exatamente 5 pessoas, 4 contas combinadas descobrem a escolha da quinta.

## Não verificado

- Celular de verdade e botão real do Google.
- API publicada: hoje nenhuma pesquisa do site tem `closesAt`, então em
  produção nenhuma aparece encerrada e o geral fica sem uso até uma ganhar
  data de fechamento.

## Publicação

API antes do app: o app lê `status` e `overall` da rota de resultado. O app
aguenta servidor antigo (usa o status da pesquisa e mostra "Geral
indisponível"), mas a ordem certa é API primeiro.

## Gate humano

Merge e publicação pedem o sim do Stefan.

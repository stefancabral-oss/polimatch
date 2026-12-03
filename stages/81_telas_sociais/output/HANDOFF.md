# HANDOFF — ICM 81 (#360) com ICM 79 (#359) — Telas sociais e perfil igual ao Instagram

Base: `main` em `1c9ba86`. As duas issues foram feitas juntas neste estágio
(ver `CONTEXT.md`). Nada foi mesclado nem publicado.

## O que foi feito

- **Rodapé** (desenho 9): Início, Buscar, Criar (+), Atividade e Perfil, só
  com conta Google; o botão da tela atual fica marcado (traço mais grosso,
  sem cor nova). As telas trocam sem recarregar (`?v=buscar`, `?v=criar`,
  `?v=atividade`, `?v=perfil`, `?u=<nome>`, `?c=<pesquisa>`), e voltar do
  navegador funciona.
- **Perfil** (desenho 8, #359): foto, nome, "pesquisas", "seguidores" e
  "seguindo"; "Editar perfil" e "Compartilhar"; abas "Pesquisas" (grade de 3
  colunas, peças quadradas) e "Criadas"; até 3 fixadas no topo, com
  alfinete. Perfil de outra pessoa: Seguir, Solicitado, Seguindo, "Seguir de
  volta" e "Segue você". Privado fechado: só o cabeçalho e o cadeado.
- **Editar perfil**: a página `meu-perfil.html` de antes, com a opção de
  conta privada (só com o perfil ligado).
- **Início**: o feed de `GET /api/feed` (de quem a pessoa segue, "Sugerido
  para você", "Patrocinado" = pesquisa do PoliMatch, "Você está em dia") com
  as pesquisas do site e o voto delas como estavam.
- **Buscar**: por nome de perfil, com sugestões para seguir.
- **Criar**: pergunta e de 4 a 20 fotos da galeria, reduzidas no aparelho
  (JPEG, lado maior até 1600 px, até 2 MB), enviadas uma a uma com
  progresso; uma falha mantém as que subiram e deixa tentar de novo.
- **Pesquisa criada**: o mesmo voto das pesquisas do site, com as fotos
  pelo Blob; quem criou vê os insights (pessoas, rodadas, ranking em blocos
  de 5 e o aviso com menos de 5), fixar, compartilhar e apagar.
- **Atividade**: pedidos (aceitar, recusar), seguidores novos, respostas às
  pesquisas dela e pesquisas novas de quem ela segue, com "Ver mais".
- **Denunciar** a pesquisa criada de outra pessoa, com o motivo numa lista.
- Back: `GET /api/social/surveys/:id/result`, com as mesmas recusas do
  sorteio (sessão, cadastro, quem vê, quem criou), no smoke social.

## Escolhas novas do agente, além das da decisão 0010

1. "Você está em dia" só aparece depois de ao menos uma pesquisa de quem a
   pessoa segue; sem nenhuma, a frase não aparece.
2. No Início, as pesquisas do site ficam entre "Você está em dia" e as
   sugestões que sobraram, com o rótulo "Pesquisas do PoliMatch" quando há
   pesquisa criada no feed.
3. A grade do perfil mostra as pesquisas do site só se marcadas no perfil; no
   próprio perfil, uma nota diz quantas respondidas não estão nele e leva a
   Editar perfil.
4. Na grade, as criadas vêm antes das do site (da mais nova para a mais
   antiga), depois das fixadas.
5. A pesquisa criada não entra na votação misturada.
6. O link de compartilhar a pesquisa criada é `https://polimatch.com.br/?c=<id>`;
   o do perfil continua `perfil.html?u=<nome>`.
7. Quem entrou e abre `perfil.html?u=` vai para o perfil social (`./?u=`).
8. Quem criou, ao abrir a própria pesquisa, vê os insights, não o voto.
9. Rota nova no back: `GET /api/social/surveys/:id/result`.
10. Redução no aparelho: lado maior 1600 px e qualidade 0,85; se passar de
    2 MB, desce em passos até 800 px e 0,65; sempre JPEG.
11. Apagar pede dois toques ("Apagar pesquisa" e depois "Apagar").
12. Na tela, a denúncia sempre leva um dos 5 motivos (o servidor aceita sem).
13. Tocar em "Seguindo" ou "Solicitado" deixa de seguir na hora, sem tela de
    confirmar.
14. A opção de conta privada só aparece com o perfil ligado.
15. Ao trocar ou sair da conta noutra aba, a pesquisa criada fecha e as
    fotos são soltas, mesmo antes do primeiro toque.
16. O envio da foto manda os bytes lidos do Blob (o WebKit não deixa o teste
    ver um Blob como corpo).
17. Quando há post social no topo do Início, o feed começa nele; o título
    da página ("Início") fica só para o leitor de tela, e "Suas pesquisas"
    vira o cabeçalho da seção "Pesquisas do PoliMatch". Sem post no topo, o
    Início fica como antes.
18. A grade do perfil é só a imagem, como no Instagram; o título fica no
    rótulo do link (e aparece só quando a peça não tem imagem).
19. No post do feed, o nome fica na cor do texto e "Responder ›" na mesma
    cor do "Começar ›" das pesquisas do PoliMatch.

## Revisão independente

Um subagente só de leitura revisou o diff. Ele não encontrou XSS, vazamento
da sessão nem diferença entre o que o app espera e o que o servidor responde.

Corrigido:
- As fotos da pesquisa criada continuavam depois de a conta sair.
- A troca de conta noutra aba antes do primeiro toque não era notada.
- O dono da tela social ficava preso depois de sair.
- O feed era apagado na releitura, e "Ver mais" podia juntar páginas de
  leituras diferentes.
- A caixa de conta privada mostrava uma troca que não tinha sido gravada.

Ficou como está: as fotos na fila de uma tela que já fechou não chegam a ser
buscadas e as promessas delas não terminam (sem efeito na tela). Também
ficou como está o registro local de progresso de cada pesquisa criada jogada.

## Não verificado

- Celular de verdade (iPhone e Android), galeria de fotos real, HEIC e fotos
  grandes de câmera. Nos testes, os PNGs foram gerados pelo roteiro.
- O botão real do Google.
- A API publicada: os testes de tela usam a API simulada. Só o smoke social
  roda o servidor de verdade, num banco descartável.
- No WebKit, um pedido de foto cancelado porque a página foi trocada aparece
  como erro da página no teste. O roteiro `social.mjs` espera as fotos
  chegarem antes de trocar de página. Não vi efeito na tela.

## Publicação

A API vai antes do app, porque o app chama a rota nova de resultado. Merge e
publicação pedem o sim do Stefan.

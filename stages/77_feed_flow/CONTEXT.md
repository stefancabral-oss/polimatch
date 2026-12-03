# ICM 77 — Voto sem confirmação, feed dinâmico, perfil como no Instagram — #356

Base: `main` em `40380e3`.
Ler o contexto raiz, o `AGENTS.md`, as decisões 0008 e 0009 e o HANDOFF do
estágio 76.

## Objetivo

Decisão 0009: votar sem a tela de confirmar; feed em que se troca de
pesquisa rápido; "Meu perfil" é o próprio perfil, com os controles nele; e
um rodapé com botões rápidos.

## O que muda (só `app/`; o servidor não muda)

1. **Voto.** A tela "Confirmar" sai. O toque na carta da final manda a
   resposta (`POST …/response`, como a confirmação mandava) e mostra
   "Rodada registrada" e a rodada seguinte. Antes da final, voltar e trocar
   continua. Falhas de rede no envio: a escolha da final fica marcada e a
   tela oferece tentar de novo, sem perder as escolhas; recusas do servidor
   seguem as mensagens de hoje.
2. **Feed sem recarregar.** Tocar num cartão do feed abre a pesquisa dentro
   da mesma página (troca de visão, com `history.pushState` e `?p=<id>`);
   voltar (rodapé "Início" ou o voltar do navegador/celular) mostra o feed
   onde estava, sem nova leitura se nada mudou. A capa continua sem gravar
   nada nem emitir rodada sem toque.
3. **Meu perfil.** `meu-perfil.html` mostra o perfil como o público
   (nome de perfil e grade de cartas das pesquisas marcadas e respondidas)
   e, na mesma tela, os controles: ligar e desligar, marcar pesquisas, o
   aceite para ligar. Sai "Ver como os outros veem". "Copiar link" fica.
4. **Rodapé.** Barra fixa embaixo, só para quem entrou com Google, com
   "Início" e "Perfil" (ícone e texto), marcando onde a pessoa está. Respeita
   a área segura do celular. Não cobre botões: as telas ganham espaço
   embaixo.
5. **"Como funciona".** Item 4 passa de "Dá para voltar e trocar até
   confirmar." para "Dá para voltar e trocar até a final." e o item 3 diz
   que a escolha da final registra a rodada, cabendo em 360×640 com fonte
   larga.

## Critérios de aceite

- Nenhuma tela "Confirmar" no fluxo; o toque na final grava uma resposta só,
  mesmo com toques repetidos.
- Feed → pesquisa → feed sem recarregar a página, mantendo a rolagem.
- Meu perfil sem "Ver como os outros veem", com a grade igual à pública.
- Rodapé só com conta, sem cobrir conteúdo em 320×568 e 360×640.
- Os roteiros de navegador passam, ajustados onde a tela mudou de propósito.

## Gate humano

Merge e publicação pedem o sim do Stefan, um a um. A pergunta do merge leva
as escolhas 1 a 3 da decisão 0009 por extenso.

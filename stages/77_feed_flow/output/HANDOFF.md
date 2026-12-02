# HANDOFF — ICM 77 (#356)

## O que foi feito (só `app/`; o servidor não mudou)

- **Voto sem confirmar.** O toque na carta da final grava a rodada e mostra
  "Rodada registrada" e a rodada seguinte. Antes da final dá para voltar e
  trocar. Falha de rede deixa a escolha marcada e oferece tentar de novo.
- **Feed sem recarregar.** Tocar num cartão abre a pesquisa na mesma página
  (`history.pushState`, `?p=<id>`); voltar (rodapé ou gesto do celular)
  devolve o feed no ponto da rolagem.
- **Meu perfil** mostra o perfil como os outros o veem, com os controles na
  mesma tela; saiu "Ver como os outros veem".
- **Rodapé** fixo com "Início" e "Perfil", só para quem entrou; as telas
  ganham espaço embaixo e respeitam a área segura.
- **"Como funciona"**: itens 3 e 4 dizem que a escolha da final registra a
  rodada e que dá para trocar até a final.
- Roteiros de navegador ajustados onde a tela mudou de propósito.

## Verificação

Ver `verification.json`: testes de unidade e roteiros de navegador em
Chromium e WebKit passaram na máquina local em 02/12/2026.

## O que falta

- CI do PR, leitura independente, sim do Stefan para o merge e para a
  publicação.
- Teste dele no celular.

## Próximo passo

O ICM 79 (#359, perfil igual ao Instagram) começa deste estágio mesclado.
O ICM 80 (#358, servidor social) e o ICM 78 (#357) correm em paralelo.

// Ordem deduzida dos duelos (ICM 85, #371, decisão 0014). Funções puras, que
// tratam as cartas pelo índice: nada aqui conhece pesquisa, relógio, banco ou
// rede. Quem chama (shared/photo-survey.js) traduz as rodadas da pessoa.
//
// A ideia: se a pessoa escolheu A contra B e B contra C, a ordem entre A e C
// já está dada e esse duelo não precisa ser perguntado. A pesquisa pergunta só
// o que ainda não dá para saber, entre cartas de situação parecida, e termina
// quando a ordem inteira está fechada, da primeira à última. Nenhuma carta
// sai. Antes de terminar vem a prova: nenhuma carta fica embaixo por um toque
// só, nem em cima por um toque só.

// Quantas derrotas diretas (e quantas vitórias diretas) uma carta precisa ter
// antes de a ordem dela valer, quando há cartas para isso.
export const PROOF_DUELS = 3;

const WON = 1;
const LOST = -1;
// Duelo pulado: a dupla foi vista, a pessoa não quis escolher. Não volta e não
// ganha ordem, nem por dedução.
const SKIPPED = 2;
// Dupla vista numa tela de antes do duelo (quatro cartas). Não volta; se os
// duelos da pessoa a ordenarem por dedução, a ordem vale.
const OLD = 3;

function checkedRandom(randomInt, limit) {
  const value = randomInt(limit);
  if (!Number.isInteger(value) || value < 0 || value >= limit) {
    throw new RangeError("randomInt devolveu valor fora do intervalo");
  }
  return value;
}

function shuffled(list, randomInt) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = checkedRandom(randomInt, index + 1);
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

/**
 * O que os duelos de uma pessoa dizem sobre `count` cartas.
 *
 * - `duels`: `[a, b, winner]` em índices, na ordem em que foram respondidos;
 *   `winner` é `a`, `b` ou qualquer outra coisa no duelo pulado. Se a mesma
 *   dupla aparecer duas vezes, vale a resposta mais nova.
 * - `seen`: duplas `[a, b]` já vistas sem resultado de duelo (telas de antes
 *   do duelo). Não são perguntadas de novo; ganham ordem só se os duelos a
 *   derem por dedução.
 *
 * Devolve, por carta: `wins` e `losses` (duelos diretos), `down` (quantas
 * cartas ela deixou para trás, direto ou por dedução) e `up` (quantas estão à
 * frente dela); e, no todo, `faced` (duplas que a pessoa já viu), `settled`
 * (duplas resolvidas, vistas ou deduzidas) e `total`. `reach` é o fecho das
 * vitórias diretas (`reach[a][b]`: há um caminho de vitórias de `a` até `b`),
 * de onde sai o motivo de um duelo (ver duelReason).
 *
 * Regras:
 * - A resposta direta vale mais que a dedução: se a pessoa escolheu B contra
 *   A, B está acima de A, digam o que disserem as outras respostas. Dupla
 *   pulada não dá ponto a ninguém, nem por dedução. Dupla vista numa tela de
 *   antes do duelo não tem resposta direta: vale a dedução, se houver.
 * - Sem resposta direta, A está acima de B quando há um caminho de vitórias
 *   de A até B e nenhum de B até A.
 * - Com caminho nos dois sentidos (a pessoa se contradisse), fica acima a
 *   carta de melhor situação fora da contradição: cartas que ela tem abaixo
 *   menos cartas que tem acima, contando só as duplas das duas regras de
 *   cima. No empate, vale o saldo dos duelos diretos, vitórias menos
 *   derrotas. Só com os dois iguais a dupla fica sem ordem, até ser
 *   perguntada. Assim uma resposta que contradiz as outras não reabre todas
 *   as duplas do meio do caminho (simulação em stages/85_duelo_esperto).
 */
export function duelOrder(count, duels = [], seen = []) {
  const valid = (index) => Number.isInteger(index) && index >= 0 && index < count;
  const direct = Array.from({ length: count }, () => new Int8Array(count));
  for (const pair of Array.isArray(seen) ? seen : []) {
    const [a, b] = Array.isArray(pair) ? pair : [];
    if (valid(a) && valid(b) && a !== b && !direct[a][b]) { direct[a][b] = OLD; direct[b][a] = OLD; }
  }
  for (const duel of Array.isArray(duels) ? duels : []) {
    const [a, b, winner] = Array.isArray(duel) ? duel : [];
    if (!valid(a) || !valid(b) || a === b) continue;
    if (winner === a) { direct[a][b] = WON; direct[b][a] = LOST; } else if (winner === b) { direct[a][b] = LOST; direct[b][a] = WON; } else { direct[a][b] = SKIPPED; direct[b][a] = SKIPPED; }
  }
  // Fecho transitivo das vitórias diretas.
  const reach = Array.from({ length: count }, (_row, a) => Uint8Array.from(direct[a], (value) => (value === WON ? 1 : 0)));
  for (let via = 0; via < count; via += 1) {
    for (let from = 0; from < count; from += 1) {
      if (!reach[from][via]) continue;
      for (let to = 0; to < count; to += 1) if (reach[via][to]) reach[from][to] = 1;
    }
  }
  const wins = new Array(count).fill(0);
  const losses = new Array(count).fill(0);
  let faced = 0;
  for (let a = 0; a < count; a += 1) {
    for (let b = a + 1; b < count; b += 1) {
      if (direct[a][b]) faced += 1;
      if (direct[a][b] === WON) { wins[a] += 1; losses[b] += 1; } else if (direct[a][b] === LOST) { wins[b] += 1; losses[a] += 1; }
    }
  }
  // above[a][b]: a está acima de b para esta pessoa.
  const above = Array.from({ length: count }, () => new Uint8Array(count));
  const down = new Array(count).fill(0);
  const up = new Array(count).fill(0);
  let settled = 0;
  const place = (a, b) => { above[a][b] = 1; down[a] += 1; up[b] += 1; settled += 1; };
  const contradicted = [];
  for (let a = 0; a < count; a += 1) {
    for (let b = a + 1; b < count; b += 1) {
      const answer = direct[a][b];
      if (answer === SKIPPED) settled += 1;
      else if (answer === WON || answer === LOST) place(...(answer === WON ? [a, b] : [b, a]));
      else if (reach[a][b] !== reach[b][a]) place(...(reach[a][b] ? [a, b] : [b, a]));
      else if (reach[a][b]) contradicted.push([a, b]);
      // Vista numa tela de antes e sem dedução: fica sem ordem e não volta.
      else if (answer === OLD) settled += 1;
    }
  }
  // As duplas em contradição são decididas todas com os números de antes delas.
  const position = down.map((value, card) => value - up[card]);
  for (const [a, b] of contradicted) {
    const gap = (position[a] - position[b]) || ((wins[a] - losses[a]) - (wins[b] - losses[b]));
    if (gap) place(...(gap > 0 ? [a, b] : [b, a]));
    else if (direct[a][b] === OLD) settled += 1;
  }
  return { count, direct, reach, above, wins, losses, down, up, faced, settled, total: count > 1 ? (count * (count - 1)) / 2 : 0 };
}

/** A dupla tem ordem (ou foi vista): não precisa de duelo. */
export function isSettled(state, a, b) {
  return state.direct[a][b] !== 0 || state.above[a][b] === 1 || state.above[b][a] === 1;
}

/** A carta `a` está acima da `b` para esta pessoa. */
export function isAbove(state, a, b) {
  return state.above[a][b] === 1;
}

/**
 * Por que o duelo entre `a` e `b` aparece para esta pessoa (ICM 86, #373,
 * decisão 0015), pelo que as respostas dela já dizem das duas cartas:
 * - "tiebreak": as respostas põem `a` acima de `b` e `b` acima de `a` ao mesmo
 *   tempo (há caminho de vitórias nos dois sentidos). É o tira-teima.
 * - "proof": só um dos lados está acima, por dedução. O duelo confirma a
 *   posição (a prova da decisão 0014).
 * - "": nenhuma resposta ordena a dupla. É o duelo comum.
 * O motivo é de um duelo que ainda vai aparecer. Dupla que a pessoa já viu
 * (respondida, pulada ou de uma tela de antes do duelo) não volta como duelo:
 * fica sem motivo, digam o que disserem as outras respostas.
 * Só lê o estado: não muda quais duelos saem, a ordem deles nem os pontos.
 * Índice de fora, ou a carta contra ela mesma, vale como sem motivo.
 */
export function duelReason(state, a, b) {
  const valid = (index) => Number.isInteger(index) && index >= 0 && index < state.count;
  if (!valid(a) || !valid(b) || a === b) return "";
  if (state.direct[a][b] !== 0) return "";
  const forward = state.reach[a][b] === 1;
  const backward = state.reach[b][a] === 1;
  if (forward && backward) return "tiebreak";
  return forward || backward ? "proof" : "";
}

/**
 * As cartas da melhor para a pior, pelo que já se sabe: mais cartas deixadas
 * para trás, depois menos cartas à frente, depois mais vitórias diretas,
 * depois a ordem das cartas.
 */
export function orderedCards(state) {
  return [...Array(state.count).keys()].sort((left, right) => state.down[right] - state.down[left]
    || state.up[left] - state.up[right]
    || state.wins[right] - state.wins[left]
    || left - right);
}

function disjoint(pairs, limit) {
  const used = new Set();
  const chosen = [];
  for (const [a, b] of pairs) {
    if (chosen.length >= limit) break;
    if (used.has(a) || used.has(b)) continue;
    used.add(a);
    used.add(b);
    chosen.push([a, b]);
  }
  return chosen;
}

// As duplas ainda sem ordem, das cartas de situação mais parecida para as
// mais distantes. A situação de uma carta é o saldo dela: cartas que deixou
// para trás menos cartas que estão à frente. `randomInt` desempata.
function openPairs(state, randomInt) {
  const pairs = [];
  for (let a = 0; a < state.count; a += 1) {
    for (let b = a + 1; b < state.count; b += 1) if (!isSettled(state, a, b)) pairs.push([a, b]);
  }
  const balance = (card) => state.down[card] - state.up[card];
  const gap = ([a, b]) => Math.abs(balance(a) - balance(b));
  return (randomInt ? shuffled(pairs, randomInt) : pairs)
    .map((pair) => ({ pair, gap: gap(pair) }))
    .sort((left, right) => left.gap - right.gap)
    .map((entry) => entry.pair);
}

// A prova. Pela ordem que se tem, cada carta que ainda não tem PROOF_DUELS
// derrotas diretas enfrenta a carta mais próxima acima dela que ainda não
// enfrentou; a que não tem PROOF_DUELS vitórias diretas enfrenta a mais
// próxima abaixo. Se a carta vence quem estava acima, sobe (a resposta direta
// vale mais que a dedução) e continua sendo provada.
function proofPairs(state) {
  const order = orderedCards(state);
  const place = new Array(state.count);
  order.forEach((card, index) => { place[card] = index; });
  const pairs = [];
  for (const card of order) {
    if (state.losses[card] < PROOF_DUELS) {
      for (let index = place[card] - 1; index >= 0; index -= 1) {
        if (state.direct[card][order[index]] === 0) { pairs.push([card, order[index]]); break; }
      }
    }
    if (state.wins[card] < PROOF_DUELS) {
      for (let index = place[card] + 1; index < state.count; index += 1) {
        if (state.direct[card][order[index]] === 0) { pairs.push([card, order[index]]); break; }
      }
    }
  }
  return pairs;
}

/** Ainda há duelo a fazer: dupla sem ordem, ou carta por provar. */
export function hasPendingDuels(state) {
  if (state.settled < state.total) return true;
  return proofPairs(state).length > 0;
}

/**
 * Os próximos duelos da pessoa, até `limit`, cada carta no máximo uma vez:
 * primeiro as duplas sem ordem, das cartas de situação mais parecida; as vagas
 * que sobram no lote, e o lote inteiro com a ordem fechada, vão para os
 * duelos de prova. Assim o fim da pesquisa não vira uma fila de lotes de um
 * duelo só. Lista vazia: a pesquisa terminou para ela. A ordem dos duelos e o
 * lado de cada carta saem de `randomInt`.
 */
export function nextDuels(state, limit, randomInt) {
  const open = state.settled < state.total ? openPairs(state, randomInt) : [];
  const chosen = disjoint([...open, ...proofPairs(state)], limit);
  return shuffled(chosen, randomInt).map(([a, b]) => (checkedRandom(randomInt, 2) ? [b, a] : [a, b]));
}

/**
 * Estimativa de quantos duelos ainda faltam, para a barra de progresso. Joga
 * a pesquisa até o fim, em lotes de até `limit` duelos, supondo que a pessoa
 * siga respondendo de acordo com a ordem que as respostas dela já mostram.
 * Não usa sorteio: a mesma situação dá sempre a mesma estimativa. É zero só
 * quando não há mais duelo; quem se contradiz ou pula faz mais duelos do que
 * a estimativa dizia.
 */
export function remainingDuels(state, limit) {
  const place = new Array(state.count);
  orderedCards(state).forEach((card, index) => { place[card] = index; });
  const duels = [];
  const seen = [];
  for (let a = 0; a < state.count; a += 1) {
    for (let b = a + 1; b < state.count; b += 1) {
      const answer = state.direct[a][b];
      if (answer === OLD) seen.push([a, b]);
      else if (answer) duels.push([a, b, answer === WON ? a : answer === LOST ? b : -1]);
    }
  }
  const fixed = () => 0;
  let current = state;
  let count = 0;
  // Cada lote traz ao menos um duelo que a pessoa ainda não fez: o laço acaba.
  for (let lot = 0; lot <= state.total; lot += 1) {
    const next = nextDuels(current, limit, fixed);
    if (!next.length) break;
    for (const [a, b] of next) duels.push([a, b, place[a] < place[b] ? a : b]);
    count += next.length;
    current = duelOrder(state.count, duels, seen);
  }
  return count;
}

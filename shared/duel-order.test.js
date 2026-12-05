import assert from "node:assert/strict";
import test from "node:test";
import { PROOF_DUELS, duelOrder, duelReason, hasPendingDuels, isAbove, isSettled, nextDuels, orderedCards, remainingDuels } from "./duel-order.js";

// Gerador com semente (mulberry32), como em photo-survey.test.js.
function seededRandomInt(seed) {
  let state = seed >>> 0;
  return (limit) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return Math.floor((((value ^ (value >>> 14)) >>> 0) / 4294967296) * limit);
  };
}

const [A, B, C, D, E] = [0, 1, 2, 3, 4];
const SKIP = -1;

test("dedução: quem venceu B, que venceu C, está acima de C sem duelo", () => {
  const state = duelOrder(3, [[A, B, A], [B, C, B]]);
  assert.equal(isAbove(state, A, C), true);
  assert.equal(isAbove(state, C, A), false);
  assert.equal(isSettled(state, A, C), true);
  assert.deepEqual([state.settled, state.total], [3, 3]);
  assert.deepEqual(state.down, [2, 1, 0], "cartas deixadas para trás");
  assert.deepEqual(state.up, [0, 1, 2], "cartas à frente");
  assert.deepEqual(state.wins, [1, 1, 0], "só duelos diretos");
  assert.deepEqual(state.losses, [0, 1, 1]);
  assert.deepEqual(orderedCards(state), [A, B, C]);
});

test("sem resposta, nada está resolvido; duas respostas soltas não ordenam as outras duplas", () => {
  const empty = duelOrder(4);
  assert.deepEqual([empty.settled, empty.total], [0, 6]);
  const loose = duelOrder(4, [[A, B, A], [C, D, C]]);
  assert.equal(loose.settled, 2);
  for (const [a, b] of [[A, C], [A, D], [B, C], [B, D]]) assert.equal(isSettled(loose, a, b), false, `${a} x ${b}`);
});

test("a resposta direta vale mais que a dedução", () => {
  // A venceu B, B venceu C, e num duelo direto C venceu A.
  const state = duelOrder(3, [[A, B, A], [B, C, B], [C, A, C]]);
  assert.equal(isAbove(state, C, A), true);
  assert.equal(isAbove(state, A, C), false);
  assert.equal(state.settled, 3);
  assert.deepEqual(state.down, [1, 1, 1], "cada uma só deixa para trás quem venceu no duelo");
});

test("quando a pessoa se contradiz e o saldo empata, a dupla sem duelo fica sem ordem até ser perguntada", () => {
  // A > B > C > D > A: A e C, B e D nunca se enfrentaram, e há caminho nos dois sentidos.
  const cycle = [[A, B, A], [B, C, B], [C, D, C], [D, A, D]];
  const state = duelOrder(4, cycle);
  assert.equal(isSettled(state, A, C), false);
  assert.equal(isSettled(state, B, D), false);
  assert.equal(isAbove(state, A, C), false);
  assert.equal(isAbove(state, C, A), false);
  assert.equal(state.settled, 4);
  assert.equal(hasPendingDuels(state), true);
  const next = nextDuels(state, 2, seededRandomInt(1)).map((pair) => [...pair].sort());
  assert.deepEqual(next.sort(), [[A, C], [B, D]]);
});

test("contradição: fica acima a carta de melhor situação fora dela; no empate, o saldo dos duelos diretos", () => {
  // A > B > C > D > A, e A também venceu E. Fora da contradição: A +1 (tem E abaixo), B, C e D 0.
  const state = duelOrder(5, [[A, B, A], [B, C, B], [C, D, C], [D, A, D], [A, E, A]]);
  assert.equal(isAbove(state, A, C), true, "caminho nos dois sentidos: A está em melhor situação");
  assert.equal(isAbove(state, C, A), false);
  assert.equal(isAbove(state, D, A), true, "a resposta direta segue valendo");
  assert.equal(isSettled(state, B, D), false, "tudo igual: pergunta");
  // E só perdeu: está abaixo de todas, por dedução.
  for (const card of [B, C, D]) assert.equal(isAbove(state, card, E), true);
  assert.equal(state.settled, 9);
  assert.deepEqual(state.down, [3, 2, 2, 2, 0]);
  assert.deepEqual(nextDuels(state, 1, seededRandomInt(2)).map((pair) => [...pair].sort()), [[B, D]]);
  // A vaga que sobra no lote vai para um duelo de prova: uma dupla que a pessoa ainda não fez.
  const filled = nextDuels(state, 2, seededRandomInt(2)).map((pair) => [...pair].sort());
  assert.equal(filled.length, 2);
  assert.ok(filled.some(([a, b]) => a === B && b === D));
  for (const [a, b] of filled) assert.equal(state.direct[a][b], 0, "nenhum duelo se repete");
  assert.equal(new Set(filled.flat()).size, 4, "cada carta uma vez por lote");
  // Uma zebra (a última vence a primeira) não reabre todas as duplas do meio.
  const duels = [];
  for (let card = 0; card < 9; card += 1) duels.push([card, card + 1, card]);
  for (let card = 0; card < 8; card += 1) duels.push([card, card + 2, card]);
  assert.equal(duelOrder(10, duels).settled, 45);
  const upset = duelOrder(10, [...duels, [9, 0, 9]]);
  assert.equal(isAbove(upset, 9, 0), true);
  assert.equal(isAbove(upset, 0, 5), true, "a primeira segue acima das do meio");
  assert.equal(isAbove(upset, 5, 9), true, "e as do meio seguem acima da última");
  assert.equal(upset.settled, 39, "ficam sem ordem só as seis duplas do meio que estão em tudo iguais");
});

test("duelo pulado: a dupla foi vista, não volta e não dá ponto a ninguém, nem por dedução", () => {
  const state = duelOrder(3, [[A, C, SKIP], [A, B, A], [B, C, B]]);
  assert.equal(isSettled(state, A, C), true);
  assert.equal(isAbove(state, A, C), false, "pulou: não escolheu");
  assert.deepEqual(state.down, [1, 1, 0]);
  assert.deepEqual(state.up, [0, 1, 1]);
  assert.equal(state.settled, 3);
  // Qualquer coisa que não seja uma das duas cartas vale como pulado.
  assert.deepEqual(duelOrder(2, [[A, B, undefined]]).down, [0, 0]);
  assert.deepEqual(duelOrder(2, [[A, B, 7]]).settled, 1);
});

test("dupla vista antes do duelo: não volta, não dá vitória a ninguém, e ganha ordem só por dedução ou por um duelo de verdade", () => {
  const seen = duelOrder(3, [[A, B, A]], [[B, C]]);
  assert.equal(isSettled(seen, B, C), true);
  assert.equal(isAbove(seen, B, C), false);
  assert.equal(isSettled(seen, A, C), false, "vista sem resultado não ordena A e C");
  assert.equal(seen.faced, 2);
  assert.equal(seen.settled, 2);
  const dueled = duelOrder(3, [[A, B, A], [B, C, B]], [[B, C]]);
  assert.equal(isAbove(dueled, B, C), true);
  assert.equal(isAbove(dueled, A, C), true);
  // A e C foram vistas numa tela de antes; os duelos A > B e B > C ordenam as duas.
  const deduced = duelOrder(3, [[A, B, A], [B, C, B]], [[A, C]]);
  assert.equal(isAbove(deduced, A, C), true, "a dedução vale para a dupla de antes");
  assert.deepEqual(deduced.down, [2, 1, 0]);
  assert.deepEqual([deduced.wins, deduced.losses], [[1, 1, 0], [0, 1, 1]], "sem vitória direta pela tela de antes");
  assert.equal(deduced.settled, 3);
  assert.equal(hasPendingDuels(deduced), false, "três cartas: não há mais quem enfrentar");
  assert.equal(remainingDuels(deduced, 2), 0);
  // Em contradição e em tudo iguais, a dupla de antes fica sem ordem e não volta.
  const tied = duelOrder(4, [[A, B, A], [B, C, B], [C, D, C], [D, A, D]], [[A, C], [B, D]]);
  assert.equal(isAbove(tied, A, C), false);
  assert.equal(isAbove(tied, C, A), false);
  assert.equal(tied.settled, 6);
  assert.deepEqual(nextDuels(tied, 2, seededRandomInt(3)), [], "não há dupla que ela ainda não tenha visto");
});

test("a mesma dupla respondida duas vezes: vale a resposta mais nova", () => {
  const state = duelOrder(2, [[A, B, A], [B, A, B]]);
  assert.equal(isAbove(state, B, A), true);
  assert.deepEqual([state.wins, state.losses], [[0, 1], [1, 0]]);
  assert.equal(state.settled, 1);
});

test("entrada estranha não derruba a conta: índice de fora, carta contra ela mesma, lista que não é lista", () => {
  const state = duelOrder(3, [[A, A, A], [A, 9, A], [-1, B, B], "x", null, [A, B, A]], [[C, C], [0.5, 1], null]);
  assert.equal(state.settled, 1);
  assert.equal(isAbove(state, A, B), true);
  assert.deepEqual(duelOrder(0).total, 0);
  assert.equal(hasPendingDuels(duelOrder(1)), false);
  assert.deepEqual(nextDuels(duelOrder(1), 4, seededRandomInt(2)), []);
});

test("os próximos duelos são só de duplas sem ordem, entre cartas de situação parecida, cada carta uma vez", () => {
  // A venceu B e C venceu D: as duas vencedoras se enfrentam, e as duas vencidas também.
  const state = duelOrder(4, [[A, B, A], [C, D, C]]);
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const next = nextDuels(state, 2, seededRandomInt(seed));
    assert.deepEqual(next.map((pair) => [...pair].sort()).sort(), [[A, C], [B, D]], `semente ${seed}`);
  }
  // O limite corta, e o lado de cada carta e a ordem dos duelos variam com o sorteio.
  assert.equal(nextDuels(state, 1, seededRandomInt(7)).length, 1);
  const sides = new Set();
  for (let seed = 1; seed <= 40; seed += 1) sides.add(JSON.stringify(nextDuels(state, 2, seededRandomInt(seed))));
  assert.ok(sides.size >= 4, `${sides.size} arranjos`);
  // Com 8 cartas e nada respondido, um lote de 4 usa as 8, sem repetir carta.
  const fresh = nextDuels(duelOrder(8), 4, seededRandomInt(8));
  assert.equal(fresh.length, 4);
  assert.equal(new Set(fresh.flat()).size, 8);
});

test("prova: com a ordem fechada, quem tem menos de 3 derrotas ou vitórias diretas enfrenta a carta mais próxima que ainda não enfrentou", () => {
  assert.equal(PROOF_DUELS, 3);
  // A > B > C > D > E por quatro duelos: tudo o mais sai por dedução.
  const chain = [[A, B, A], [B, C, B], [C, D, C], [D, E, D]];
  const state = duelOrder(5, chain);
  assert.equal(state.settled, 10);
  assert.equal(hasPendingDuels(state), true, "falta provar");
  const proof = nextDuels(state, 5, seededRandomInt(3));
  assert.ok(proof.length >= 1);
  assert.equal(new Set(proof.flat()).size, proof.length * 2, "cada carta uma vez");
  for (const [a, b] of proof) {
    assert.equal(state.direct[a][b], 0, "só contra quem ainda não enfrentou");
    assert.equal(Math.abs(orderedCards(state).indexOf(a) - orderedCards(state).indexOf(b)), 2, "a mais próxima ainda não enfrentada está a duas posições");
  }
  // Quem venceu a prova contra uma carta que estava acima passa à frente dela.
  const upset = duelOrder(5, [...chain, [C, A, C]]);
  assert.equal(isAbove(upset, C, A), true);
  assert.equal(isAbove(upset, B, C), true, "o que foi respondido direto continua valendo");
});

test("depois de todos os duelos possíveis, não há mais nada a fazer", () => {
  const all = [];
  for (let a = 0; a < 5; a += 1) for (let b = a + 1; b < 5; b += 1) all.push([a, b, a]);
  const state = duelOrder(5, all);
  assert.equal(hasPendingDuels(state), false);
  assert.deepEqual(nextDuels(state, 5, seededRandomInt(4)), []);
  assert.deepEqual(state.down, [4, 3, 2, 1, 0]);
});

// Uma pessoa responde até o fim. `choose(a, b)` devolve a escolhida ou SKIP.
function play(count, limit, randomInt, choose) {
  const duels = [];
  const asked = new Set();
  let lots = 0;
  for (;;) {
    const state = duelOrder(count, duels);
    const next = nextDuels(state, limit, randomInt);
    assert.equal(next.length > 0, hasPendingDuels(state), "há lote enquanto há duelo a fazer");
    if (!next.length) return { state, duels: duels.length, lots };
    lots += 1;
    assert.ok(next.length <= limit);
    assert.equal(new Set(next.flat()).size, next.length * 2, "cada carta no máximo uma vez por lote");
    for (const [a, b] of next) {
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      assert.equal(asked.has(key), false, `duelo repetido: ${key}`);
      asked.add(key);
      duels.push([a, b, choose(a, b)]);
    }
    assert.ok(duels.length <= state.total, "nunca mais duelos que duplas");
  }
}

test("simulação: quem responde de forma coerente fecha a ordem inteira, da primeira à última, com bem menos duelos", () => {
  // O gosto da pessoa é a ordem dos índices: prefere sempre o menor.
  const taste = (a, b) => Math.min(a, b);
  const limits = { 4: 6, 5: 10, 6: 15, 8: 24, 10: 34, 12: 44, 16: 64, 20: 86 };
  for (const [count, most] of Object.entries(limits).map(([key, value]) => [Number(key), value])) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { state, duels } = play(count, Math.floor(count / 2), seededRandomInt(count * 100 + seed), taste);
      assert.deepEqual(orderedCards(state), [...Array(count).keys()], `${count} cartas, semente ${seed}`);
      assert.deepEqual(state.down, [...Array(count).keys()].reverse(), "a primeira deixa todas para trás, a última nenhuma");
      assert.equal(state.settled, state.total);
      assert.ok(duels <= most, `${count} cartas: ${duels} duelos (limite ${most}, todas as duplas seriam ${state.total})`);
      // A prova: cada carta tem 3 derrotas diretas, ou já enfrentou todas as que estão acima; e o mesmo para as vitórias.
      for (let card = 0; card < count; card += 1) {
        const above = [...Array(card).keys()];
        const below = [...Array(count).keys()].slice(card + 1);
        assert.ok(state.losses[card] >= PROOF_DUELS || above.every((other) => state.direct[card][other] !== 0), `carta ${card} sem prova para cima`);
        assert.ok(state.wins[card] >= PROOF_DUELS || below.every((other) => state.direct[card][other] !== 0), `carta ${card} sem prova para baixo`);
      }
    }
  }
});

test("simulação: um toque errado no começo não derruba a preferida", () => {
  // No primeiro duelo da carta 0 (a preferida), a pessoa toca na outra por engano.
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    let slipped = false;
    const { state } = play(12, 6, seededRandomInt(seed), (a, b) => {
      if (!slipped && (a === 0 || b === 0)) { slipped = true; return Math.max(a, b); }
      return Math.min(a, b);
    });
    assert.ok(orderedCards(state).indexOf(0) <= 1, `semente ${seed}: a preferida ficou em ${orderedCards(state).indexOf(0) + 1}º`);
    assert.equal(state.wins[0] >= PROOF_DUELS, true);
  }
});

test("simulação: respostas ao acaso e duelos pulados também terminam, sem repetir duelo", () => {
  for (const seed of [21, 22, 23]) {
    const randomInt = seededRandomInt(seed);
    const random = play(10, 5, randomInt, (a, b) => (randomInt(2) ? a : b));
    assert.equal(hasPendingDuels(random.state), false);
    assert.ok(random.duels <= 45);
    const skipper = play(10, 5, randomInt, (a, b) => (randomInt(3) === 0 ? SKIP : Math.min(a, b)));
    assert.equal(hasPendingDuels(skipper.state), false);
    const onlySkips = play(6, 3, randomInt, () => SKIP);
    assert.equal(onlySkips.duels, 15, "quem pula tudo vê todas as duplas");
    assert.deepEqual(onlySkips.state.down, [0, 0, 0, 0, 0, 0]);
  }
});

test("os próximos duelos recusam gerador que devolve valor fora do intervalo", () => {
  assert.throws(() => nextDuels(duelOrder(6), 3, () => 999), RangeError);
  assert.throws(() => nextDuels(duelOrder(6), 3, () => -1), RangeError);
  assert.throws(() => nextDuels(duelOrder(6), 3, () => 0.5), RangeError);
});

test("estimativa de duelos que faltam: sem sorteio, perto do que acontece, zero só no fim", () => {
  const empty = duelOrder(20);
  const first = remainingDuels(empty, 8);
  assert.equal(first, remainingDuels(empty, 8), "a mesma situação dá a mesma estimativa");
  assert.ok(first >= 55 && first <= 95, `${first} duelos para 20 cartas`);
  assert.equal(remainingDuels(duelOrder(0), 8), 0);
  assert.equal(remainingDuels(duelOrder(1), 8), 0);
  assert.equal(remainingDuels(duelOrder(2, [[A, B, A]]), 8), 0);
  for (const seed of [1, 2, 3]) {
    const random = seededRandomInt(8700 + seed);
    const duels = [];
    const estimates = [];
    let state = duelOrder(20);
    for (;;) {
      const estimate = remainingDuels(state, 8);
      assert.equal(estimate > 0, hasPendingDuels(state), "zero só quando não há mais duelo");
      estimates.push([duels.length, estimate]);
      const next = nextDuels(state, 8, random);
      if (!next.length) break;
      // O gosto da pessoa é a ordem das cartas.
      for (const [a, b] of next) duels.push([a, b, Math.min(a, b)]);
      state = duelOrder(20, duels);
    }
    for (const [done, estimate] of estimates) {
      assert.ok(Math.abs(done + estimate - duels.length) <= 15, `com ${done} duelos feitos, estimou mais ${estimate}; foram ${duels.length}`);
    }
  }
  // Duplas vistas sem resultado (pulos, telas de antes) entram na conta.
  const seen = duelOrder(4, [[A, B, SKIP]], [[C, D]]);
  assert.ok(remainingDuels(seen, 2) >= 3);
});

// --- Motivo do duelo (ICM 86, #373, decisão 0015) ---

test("motivo do duelo: tira-teima na contradição, prova na dedução, vazio quando nada ordena a dupla", () => {
  // Sem resposta nenhuma, e com duas respostas soltas: duelo comum.
  assert.equal(duelReason(duelOrder(3), A, B), "");
  const loose = duelOrder(4, [[A, B, A], [C, D, C]]);
  for (const [a, b] of [[A, C], [A, D], [B, C], [B, D]]) assert.equal(duelReason(loose, a, b), "", `${a} x ${b}`);
  // A > B > C: A e C nunca se enfrentaram, e só A está acima, por dedução.
  const chain = duelOrder(3, [[A, B, A], [B, C, B]]);
  assert.equal(duelReason(chain, A, C), "proof");
  assert.equal(duelReason(chain, C, A), "proof", "o lado de cada carta no duelo não muda o motivo");
  // A > B > C > D > A: entre A e C, e entre B e D, há caminho nos dois sentidos.
  const cycle = duelOrder(4, [[A, B, A], [B, C, B], [C, D, C], [D, A, D]]);
  assert.equal(isSettled(cycle, A, C), false);
  assert.equal(duelReason(cycle, A, C), "tiebreak");
  assert.equal(duelReason(cycle, D, B), "tiebreak");
  // A contradição que a regra do saldo já decide (A acima de C) segue sendo
  // tira-teima: as respostas continuam cruzadas. Fora do ciclo, é prova.
  const leaning = duelOrder(5, [[A, B, A], [B, C, B], [C, D, C], [D, A, D], [A, E, A]]);
  assert.equal(isAbove(leaning, A, C), true);
  assert.equal(duelReason(leaning, A, C), "tiebreak");
  assert.equal(duelReason(leaning, B, D), "tiebreak");
  for (const card of [B, C, D]) assert.equal(duelReason(leaning, card, E), "proof", `${card} x E`);
  // Duelo pulado e dupla vista numa tela de antes do duelo não ordenam ninguém.
  assert.equal(duelReason(duelOrder(3, [[A, B, SKIP]]), A, B), "");
  assert.equal(duelReason(duelOrder(3, [[A, B, A]], [[B, C]]), B, C), "");
  // Entrada torta vale como sem motivo.
  for (const [a, b] of [[A, A], [-1, B], [A, 9], [0.5, B], [undefined, B], ["0", B]]) assert.equal(duelReason(chain, a, b), "", `${a} x ${b}`);
});

test("motivo do duelo: dupla que a pessoa já viu (respondida, pulada ou de antes do duelo) fica sem motivo", () => {
  const chain = duelOrder(3, [[A, B, A], [B, C, B]]);
  const cycle = duelOrder(4, [[A, B, A], [B, C, B], [C, D, C], [D, A, D]]);
  // Dupla que a pessoa já viu não volta como duelo: fica sem motivo, mesmo
  // quando as outras respostas ordenam as duas cartas ou se cruzam nelas.
  // Respondida direto: A > B e B > C.
  assert.equal(duelReason(chain, A, B), "");
  assert.equal(duelReason(chain, B, A), "");
  assert.equal(duelReason(chain, C, B), "");
  // Pulada: A > B, B > C e A x C pulado. A dedução põe A acima de C, e a dupla não volta.
  const skipped = duelOrder(3, [[A, B, A], [B, C, B], [A, C, SKIP]]);
  assert.equal(skipped.reach[A][C], 1, "a dedução existe");
  assert.equal(duelReason(skipped, A, C), "");
  assert.equal(duelReason(skipped, C, A), "");
  // Vista numa tela de antes do duelo, com a dedução dos duelos novos.
  const old = duelOrder(3, [[A, B, A], [B, C, B]], [[A, C]]);
  assert.equal(isAbove(old, A, C), true, "a dedução vale para a ordem");
  assert.equal(duelReason(old, A, C), "", "e a dupla de antes não volta como duelo");
  // Respondida dentro de um ciclo (A > B > C > D > A): as respostas se cruzam em toda dupla, e as já respondidas ficam sem motivo.
  for (const [a, b] of [[A, B], [B, C], [C, D], [D, A]]) {
    assert.equal(cycle.reach[a][b] && cycle.reach[b][a], 1, `${a} x ${b}: caminho nos dois sentidos`);
    assert.equal(duelReason(cycle, a, b), "", `${a} x ${b}`);
  }
  // Pulada dentro do ciclo: também sem motivo.
  assert.equal(duelReason(duelOrder(4, [[A, B, A], [B, C, B], [C, D, C], [D, A, D], [A, C, SKIP]]), A, C), "");
  // E a dupla ainda não vista, nos mesmos estados, segue com o motivo dela.
  assert.equal(duelReason(chain, A, C), "proof");
  assert.equal(duelReason(cycle, A, C), "tiebreak");
});

test("motivo do duelo: só lê; com a ordem fechada todo duelo é de prova, e quem não se contradiz não vê tira-teima", () => {
  const taste = (a, b) => Math.min(a, b);
  for (const seed of [1, 2, 3]) {
    const randomInt = seededRandomInt(8600 + seed);
    const duels = [];
    const counts = { "": 0, proof: 0, tiebreak: 0 };
    for (let lot = 0; ; lot += 1) {
      const state = duelOrder(12, duels);
      // O mesmo estado dá o mesmo lote antes e depois da leitura dos motivos.
      const twin = seededRandomInt(9000 + seed * 100 + lot);
      const again = seededRandomInt(9000 + seed * 100 + lot);
      const expected = nextDuels(state, 6, twin);
      for (const [a, b] of expected) duelReason(state, a, b);
      assert.deepEqual(nextDuels(state, 6, again), expected, "ler o motivo não muda o sorteio");
      const next = nextDuels(state, 6, randomInt);
      if (!next.length) break;
      for (const [a, b] of next) {
        const reason = duelReason(state, a, b);
        counts[reason] += 1;
        if (!lot) assert.equal(reason, "", "no primeiro lote nada está ordenado");
        if (state.settled === state.total) assert.equal(reason, "proof", "ordem fechada: o duelo confirma uma posição deduzida");
        // Com motivo, a dupla nunca foi enfrentada: o motivo vem das outras respostas.
        assert.equal(state.direct[a][b], 0);
        duels.push([a, b, taste(a, b)]);
      }
    }
    assert.equal(counts.tiebreak, 0, "respostas coerentes não se cruzam");
    assert.ok(counts.proof > 0 && counts[""] > 0, JSON.stringify(counts));
  }
  // No ciclo A > B > C > D > A, as duas duplas que sobram saem como tira-teima.
  const cycle = duelOrder(4, [[A, B, A], [B, C, B], [C, D, C], [D, A, D]]);
  const crossed = nextDuels(cycle, 2, seededRandomInt(1));
  assert.equal(crossed.length, 2);
  for (const [a, b] of crossed) assert.equal(duelReason(cycle, a, b), "tiebreak", `${a} x ${b}`);
  // Quem responde ao acaso se contradiz: em várias pessoas, aparece tira-teima.
  let tiebreaks = 0;
  for (const seed of [8691, 8692, 8693, 8694, 8695]) {
    const randomInt = seededRandomInt(seed);
    const duels = [];
    for (;;) {
      const state = duelOrder(20, duels);
      const next = nextDuels(state, 8, randomInt);
      if (!next.length) break;
      for (const [a, b] of next) {
        if (duelReason(state, a, b) === "tiebreak") tiebreaks += 1;
        duels.push([a, b, randomInt(2) ? a : b]);
      }
    }
  }
  assert.ok(tiebreaks > 0, "respostas ao acaso se cruzam");
});

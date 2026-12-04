// Simulação do duelo esperto (ICM 85, #371, decisão 0014). Usa as regras de
// verdade, de shared/duel-order.js. Rodar na raiz do repositório:
//   node stages/85_duelo_esperto/references/simulacao.mjs
// Gosto verdadeiro: a carta 0 é a preferida, a 1 a segunda, e assim por
// diante. Cada linha é um jeito de responder. Para cada um: quantos duelos a
// pessoa faz até a pesquisa terminar, o erro médio de posição da ordem final
// (0 = ordem exata) e em quantas simulações a primeira colocada saiu certa.
// "todas as duplas" é a regra de antes: os 190 duelos, ordem por vitórias.
import { duelOrder, nextDuels, orderedCards } from "../../../shared/duel-order.js";

const CARDS = 20;
const LOT = 8;
const RUNS = 600;

// Gerador fixo: a mesma semente dá sempre a mesma simulação.
function rng(seed) {
  let x = seed >>> 0;
  return (limit) => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return Math.floor((x / 4294967296) * limit);
  };
}

const better = (a, b) => Math.min(a, b);
const worse = (a, b) => Math.max(a, b);
const wrongTap = (perThousand) => (a, b, random) => (random(1000) < perThousand ? worse(a, b) : better(a, b));
// Quanto mais parecidas as cartas, mais perto de meio a meio a escolha.
const undecided = (scale) => (a, b, random) => (random(100000) / 100000 < 1 / (1 + Math.exp(-Math.abs(a - b) / scale)) ? better(a, b) : worse(a, b));

const people = {
  "coerente": better,
  "toque errado em 2%": wrongTap(20),
  "toque errado em 5%": wrongTap(50),
  "toque errado em 10%": wrongTap(100),
  "indecisa entre vizinhas": undecided(1),
  "indecisa entre parecidas": undecided(2),
  "muito indecisa": undecided(4),
  "ao acaso": (a, b, random) => (random(2) ? a : b),
  "pula 1 em cada 5": (a, b, random) => (random(5) ? better(a, b) : -1),
};

function smart(count, lot, pick, seed) {
  const random = rng(seed);
  const duels = [];
  let state = duelOrder(count, duels);
  for (;;) {
    const next = nextDuels(state, lot, random);
    if (!next.length) break;
    for (const [a, b] of next) duels.push([a, b, pick(a, b, random)]);
    state = duelOrder(count, duels);
  }
  return { duels: duels.length, order: orderedCards(state) };
}

function everyPair(count, pick, seed) {
  const random = rng(seed);
  const wins = new Array(count).fill(0);
  for (let a = 0; a < count; a += 1) {
    for (let b = a + 1; b < count; b += 1) {
      const winner = pick(a, b, random);
      if (winner >= 0) wins[winner] += 1;
    }
  }
  return { duels: (count * (count - 1)) / 2, order: [...Array(count).keys()].sort((left, right) => wins[right] - wins[left] || left - right) };
}

function summary(results) {
  const duels = results.map((result) => result.duels).sort((a, b) => a - b);
  const error = results.map((result) => result.order.reduce((sum, card, place) => sum + Math.abs(card - place), 0) / result.order.length);
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const first = results.filter((result) => result.order[0] === 0).length;
  return `${mean(duels).toFixed(0).padStart(4)} duelos (95% até ${duels[Math.floor(duels.length * 0.95)]}, máximo ${duels.at(-1)}) · erro ${mean(error).toFixed(2)} · 1ª certa ${Math.round((100 * first) / results.length)}%`;
}

console.log(`${CARDS} cartas, lotes de ${LOT} duelos, ${RUNS} simulações por linha\n`);
for (const [name, pick] of Object.entries(people)) {
  const runs = [...Array(RUNS).keys()];
  console.log(name);
  console.log(`  duelo esperto   ${summary(runs.map((run) => smart(CARDS, LOT, pick, 1000 + run)))}`);
  console.log(`  todas as duplas ${summary(runs.map((run) => everyPair(CARDS, pick, 1000 + run)))}`);
}

console.log("\nPessoa coerente, por tamanho da pesquisa (duelos: esperto / todas as duplas)");
for (const count of [4, 6, 8, 10, 12, 16, 20]) {
  const lot = Math.max(1, Math.floor(Math.min(count, 16) / 2));
  const results = [...Array(200).keys()].map((run) => smart(count, lot, better, 5000 + run).duels);
  const mean = results.reduce((sum, value) => sum + value, 0) / results.length;
  console.log(`  ${String(count).padStart(2)} cartas: ${mean.toFixed(0).padStart(3)} / ${(count * (count - 1)) / 2}`);
}

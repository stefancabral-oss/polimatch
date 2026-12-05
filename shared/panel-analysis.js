import { DUEL_GROUP_SIZE, drawGroups, pairKey, personalRanking, roundGroupSize, roundPairKeys } from "./photo-survey.js";

// As contas do painel interno (ICM 89, #381, decisão 0018). Funções puras: o
// store do servidor (back/src/panel-store.js) entrega as respostas já lidas do
// banco e elas devolvem os números. Nada aqui conhece nome, e-mail, código do
// CPF nem identificador do Google.
//
// Fica em shared/ para o servidor simulado do roteiro de navegador
// (app/e2e/panel.mjs) fazer as mesmas contas do servidor de verdade. O
// aplicativo não importa este arquivo: ele não entra no que vai para o aparelho.
//
// "Lote" é uma rodada respondida de uma pessoa numa pesquisa, com
// `shownIds`, `pickIds`, `championId`, `superIds` e `duelMs`, como está em
// photo_survey_responses e photo_survey_round_responses.
// "Pessoa" é `{ id, lots }`, com os lotes na ordem em que foram respondidos.

/** Quantas respostas com tempo uma dupla precisa para entrar nas mais demoradas. */
export const SLOW_PAIR_MIN_TIMED = 3;
/** Quantas duplas a lista das mais demoradas traz. */
export const SLOW_PAIRS_MAX = 10;
/** Quantas cartas "logo depois" cada grupo mostra. */
export const GROUP_NEXT_MAX = 3;
/** Quantas outras pessoas precisam ter visto a dupla para ela entrar em "contra a corrente". */
export const CURRENT_MIN_OTHERS = 2;
/**
 * O recorte pequeno. Quem não está em dia com o aceite só entra num valor de
 * um recorte (um estado, uma faixa de idade, um gênero, "sem dado") quando há
 * pelo menos este número de pessoas não em dia com o mesmo valor, na mesma
 * pesquisa. É o mesmo bloco do resultado público (`OVERALL_PEOPLE_BLOCK`).
 */
export const SMALL_CUT_MIN = 5;

const list = (value) => (Array.isArray(value) ? value : []);

/** A mediana de uma lista de números, arredondada; `null` sem número. */
export function median(values) {
  const sorted = list(values).filter((value) => Number.isFinite(value)).sort((left, right) => left - right);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * As telas de um lote, na ordem em que apareceram: as cartas, a escolhida
 * (texto vazio no duelo pulado), se foi superlike e o tempo em milissegundos
 * (`null` sem tempo gravado). No lote de duelos cada tela é uma dupla. No
 * lote de antes do duelo as telas tinham quatro cartas e havia uma final
 * entre as escolhidas: a final sai por último, com `final: true`.
 */
export function lotScreens(survey, lot) {
  const shown = list(lot?.shownIds);
  const picks = list(lot?.pickIds);
  const supers = new Set(list(lot?.superIds));
  const times = Array.isArray(lot?.duelMs) && lot.duelMs.length === picks.length ? lot.duelMs : null;
  const championId = typeof lot?.championId === "string" ? lot.championId : "";
  const size = roundGroupSize(survey, shown, picks, championId);
  const screens = [];
  drawGroups(shown, size).forEach((cardIds, index) => {
    // Carta sem par no fim do sorteio não é tela.
    if (cardIds.length < DUEL_GROUP_SIZE) return;
    const chosenId = typeof picks[index] === "string" && cardIds.includes(picks[index]) ? picks[index] : "";
    const ms = times && Number.isFinite(times[index]) ? Number(times[index]) : null;
    screens.push({ cardIds: [...cardIds], chosenId, superLike: chosenId !== "" && supers.has(chosenId), ms });
  });
  if (size > DUEL_GROUP_SIZE) {
    const finalists = [...new Set(picks.filter((id) => typeof id === "string" && id !== ""))];
    if (finalists.length >= DUEL_GROUP_SIZE) {
      screens.push({ cardIds: finalists, chosenId: finalists.includes(championId) ? championId : "", superLike: false, ms: null, final: true });
    }
  }
  return screens;
}

/**
 * As duplas que um lote mostrou, com quem ganhou cada uma. As duplas são as
 * de `roundPairKeys`: carta que saiu da pesquisa não entra. `chosenId` é a
 * carta da dupla que foi escolhida na tela, ou texto vazio (duelo pulado, ou
 * as duas perderam para outra carta da tela de quatro). O tempo só existe na
 * tela de duas cartas.
 */
export function lotPairs(survey, lot) {
  const keys = roundPairKeys(survey, lot?.shownIds, lot?.pickIds, typeof lot?.championId === "string" ? lot.championId : "");
  const seen = new Set();
  const pairs = [];
  for (const screen of lotScreens(survey, lot)) {
    for (let left = 0; left < screen.cardIds.length; left += 1) {
      for (let right = left + 1; right < screen.cardIds.length; right += 1) {
        const first = screen.cardIds[left];
        const second = screen.cardIds[right];
        if (first === second) continue;
        const key = pairKey(first, second);
        if (!keys.has(key) || seen.has(key)) continue;
        seen.add(key);
        pairs.push({
          key,
          chosenId: screen.chosenId === first || screen.chosenId === second ? screen.chosenId : "",
          ms: screen.cardIds.length === DUEL_GROUP_SIZE ? screen.ms : null,
        });
      }
    }
  }
  return pairs;
}

/** O resultado da pessoa na pesquisa, pela conta que o site já mostra. */
export const personRanking = (survey, person) => personalRanking(survey, list(person?.lots));

/** A primeira escolha da pessoa: o primeiro lugar do resultado dela; `null` para quem só pulou. */
export function firstChoice(survey, person) {
  return personRanking(survey, person)[0]?.cardId ?? null;
}

const bump = (map, key, by = 1) => map.set(key, (map.get(key) || 0) + by);
const byCount = (left, right) => right.people - left.people || (left.key < right.key ? -1 : left.key > right.key ? 1 : 0);
const cardCounts = (map, position) => [...map.entries()]
  .map(([cardId, people]) => ({ cardId, people }))
  .sort((left, right) => right.people - left.people || position.get(left.cardId) - position.get(right.cardId));

/** As dimensões dos recortes. A cidade vale pelo código do município. */
export const CUT_DIMENSIONS = Object.freeze(["state", "city", "ageRange", "gender"]);
/** As dimensões do perfil somado de um grupo: as que o aceite antigo já cobria. */
export const GROUP_PROFILE_DIMENSIONS = Object.freeze(["state", "ageRange", "gender"]);

const isCurrent = (profile) => profile?.current === true;
const cutKey = (profile, dimension) => {
  if (!profile) return "";
  if (dimension === "city") {
    // A cidade só vale de quem está em dia: o aceite antigo não a cobria.
    if (!isCurrent(profile) || profile.cityCode === null || profile.cityCode === undefined) return "";
    return String(profile.cityCode);
  }
  return typeof profile[dimension] === "string" ? profile[dimension] : "";
};

/**
 * A decisão do recorte pequeno, uma só por pesquisa: vale igual para os
 * recortes e para o perfil somado dos grupos. `profileOf(id)` devolve
 * `{ current, state, cityCode, ageRange, gender }` de quem tem cadastro, ou
 * nada; `current` diz se a pessoa está em dia com o aceite.
 *
 * Por dimensão e por valor (a chave vazia também é um valor), conta as pessoas
 * NÃO em dia que têm primeira escolha. De 1 a 4, elas ficam fora daquele
 * valor: não entram na linha do recorte nem no perfil de grupo nenhum, e viram
 * só um número. Com 5 ou mais, entram. Quem está em dia sempre entra.
 *
 * Devolve `voters` (quem tem primeira escolha, com o resultado, o perfil e
 * `current`) e `withheld(voter, dimension)`.
 */
export function smallCutPlan(survey, people, profileOf = () => null) {
  const voters = [];
  const outside = new Map(CUT_DIMENSIONS.map((dimension) => [dimension, new Map()]));
  for (const person of list(people)) {
    const ranking = personRanking(survey, person);
    if (!ranking.length) continue;
    const profile = profileOf(person.id) || null;
    const current = isCurrent(profile);
    voters.push({ id: person.id, ranking, profile, current });
    if (current) continue;
    for (const dimension of CUT_DIMENSIONS) bump(outside.get(dimension), cutKey(profile, dimension));
  }
  const held = new Map(CUT_DIMENSIONS.map((dimension) => [dimension, new Set(
    [...outside.get(dimension)].filter(([, total]) => total < SMALL_CUT_MIN).map(([key]) => key),
  )]));
  return {
    voters,
    withheld: (voter, dimension) => !voter.current && held.get(dimension).has(cutKey(voter.profile, dimension)),
  };
}

/**
 * A leitura de uma pesquisa. `people` são as pessoas que responderam e
 * `profileOf(id)` devolve `{ current, state, cityCode, ageRange, gender }` de
 * quem tem cadastro, ou nada. Devolve:
 * - `people`, `lots`, `duels` (as telas respondidas);
 * - `cards`: por carta da pesquisa, `inDuels` (as duplas em que apareceu),
 *   `chosen` (as duplas em que foi a escolhida) e `firstChoices` (as pessoas
 *   que a têm em primeiro), na ordem das primeiras escolhas. Conta todo mundo;
 * - `cuts`: a primeira escolha por estado, cidade, faixa de idade e gênero.
 *   A chave vazia junta quem não tem o dado (sem cadastro; sem cidade). Vale
 *   a regra do recorte pequeno (`smallCutPlan`);
 * - `cutsWithheld`: por dimensão, quantas pessoas ficaram fora das linhas
 *   pela regra do recorte pequeno. Só o número, sem carta;
 * - `pairs`: por dupla, quantas vezes apareceu, quantas com tempo e a
 *   mediana do tempo. Conta todo mundo;
 * - `slowestPairs`: as mais demoradas, com 3 respostas com tempo ou mais.
 */
export function surveyReading(survey, people, profileOf = () => null) {
  const position = new Map(survey.cardIds.map((id, index) => [id, index]));
  const cards = new Map(survey.cardIds.map((cardId) => [cardId, { cardId, inDuels: 0, chosen: 0, firstChoices: 0 }]));
  const pairs = new Map();
  const cuts = new Map(CUT_DIMENSIONS.map((dimension) => [dimension, new Map()]));
  const cutsWithheld = Object.fromEntries(CUT_DIMENSIONS.map((dimension) => [dimension, 0]));
  let lots = 0;
  let duels = 0;
  for (const person of list(people)) {
    for (const lot of list(person.lots)) {
      lots += 1;
      duels += lotScreens(survey, lot).length;
      for (const pair of lotPairs(survey, lot)) {
        const [first, second] = pair.key.split("|");
        if (!pairs.has(pair.key)) pairs.set(pair.key, { cardIds: [first, second], seen: 0, times: [] });
        const entry = pairs.get(pair.key);
        entry.seen += 1;
        if (pair.ms !== null) entry.times.push(pair.ms);
        cards.get(first).inDuels += 1;
        cards.get(second).inDuels += 1;
        if (pair.chosenId) cards.get(pair.chosenId).chosen += 1;
      }
    }
  }
  const plan = smallCutPlan(survey, people, profileOf);
  for (const voter of plan.voters) {
    const first = voter.ranking[0].cardId;
    cards.get(first).firstChoices += 1;
    for (const dimension of CUT_DIMENSIONS) {
      if (plan.withheld(voter, dimension)) {
        cutsWithheld[dimension] += 1;
        continue;
      }
      const key = cutKey(voter.profile, dimension);
      const cut = cuts.get(dimension);
      if (!cut.has(key)) cut.set(key, { key, people: 0, cards: new Map() });
      const row = cut.get(key);
      row.people += 1;
      bump(row.cards, first);
    }
  }
  const pairRows = [...pairs.values()]
    .map((entry) => ({ cardIds: entry.cardIds, seen: entry.seen, timed: entry.times.length, medianMs: median(entry.times) }))
    .sort((left, right) => right.seen - left.seen
      || position.get(left.cardIds[0]) - position.get(right.cardIds[0])
      || position.get(left.cardIds[1]) - position.get(right.cardIds[1]));
  return {
    people: list(people).length,
    withChoice: plan.voters.length,
    lots,
    duels,
    cards: [...cards.values()].sort((left, right) => right.firstChoices - left.firstChoices
      || right.chosen - left.chosen
      || position.get(left.cardId) - position.get(right.cardId)),
    cuts: Object.fromEntries(CUT_DIMENSIONS.map((dimension) => [dimension, [...cuts.get(dimension).values()]
      .map((row) => ({ key: row.key, people: row.people, cards: cardCounts(row.cards, position) }))
      .sort(byCount)])),
    cutsWithheld,
    pairs: pairRows,
    slowestPairs: pairRows
      .filter((pair) => pair.timed >= SLOW_PAIR_MIN_TIMED)
      .sort((left, right) => right.medianMs - left.medianMs || right.timed - left.timed)
      .slice(0, SLOW_PAIRS_MAX),
  };
}

/**
 * Os grupos pelo padrão de voto. Um grupo por carta posta em primeiro, do
 * maior para o menor: o tamanho, as três cartas que o grupo mais põe logo
 * depois (o segundo lugar de cada pessoa), o perfil somado (estado, idade,
 * gênero) e `memberIds`, para o store pôr o nome de quem está em dia.
 *
 * O tamanho e o "logo depois" contam todo mundo. O perfil somado segue a
 * regra do recorte pequeno, pela mesma decisão dos recortes da pesquisa
 * (`smallCutPlan`): `profileWithheld` diz, por dimensão, quantas pessoas do
 * grupo ficaram fora do perfil.
 */
export function firstChoiceGroups(survey, people, profileOf = () => null) {
  const position = new Map(survey.cardIds.map((id, index) => [id, index]));
  const groups = new Map();
  const plan = smallCutPlan(survey, people, profileOf);
  for (const voter of plan.voters) {
    const cardId = voter.ranking[0].cardId;
    if (!groups.has(cardId)) {
      groups.set(cardId, {
        cardId,
        memberIds: [],
        next: new Map(),
        profile: new Map(GROUP_PROFILE_DIMENSIONS.map((dimension) => [dimension, new Map()])),
        profileWithheld: Object.fromEntries(GROUP_PROFILE_DIMENSIONS.map((dimension) => [dimension, 0])),
      });
    }
    const group = groups.get(cardId);
    group.memberIds.push(voter.id);
    if (voter.ranking[1]) bump(group.next, voter.ranking[1].cardId);
    for (const dimension of GROUP_PROFILE_DIMENSIONS) {
      if (plan.withheld(voter, dimension)) group.profileWithheld[dimension] += 1;
      else bump(group.profile.get(dimension), cutKey(voter.profile, dimension));
    }
  }
  return [...groups.values()]
    .map((group) => ({
      cardId: group.cardId,
      size: group.memberIds.length,
      next: cardCounts(group.next, position).slice(0, GROUP_NEXT_MAX),
      profile: Object.fromEntries(GROUP_PROFILE_DIMENSIONS.map((dimension) => [dimension, [...group.profile.get(dimension).entries()]
        .map(([key, count]) => ({ key, people: count }))
        .sort(byCount)])),
      profileWithheld: group.profileWithheld,
      memberIds: group.memberIds,
    }))
    .sort((left, right) => right.size - left.size || position.get(left.cardId) - position.get(right.cardId));
}

/**
 * "Contra a corrente": para cada pessoa, em quantos duelos ela escolheu a
 * mesma carta que a maioria das OUTRAS pessoas que escolheram na mesma dupla.
 * Só entram duplas em que pelo menos duas outras pessoas escolheram e em que
 * há maioria entre elas (empate não conta). De cada pessoa vale a primeira
 * escolha que ela fez na dupla. Devolve `{ id, compared, withMajority, share }`
 * de quem tem ao menos um duelo comparável, de quem menos acompanha a maioria
 * para quem mais acompanha.
 */
export function againstCurrent(survey, people) {
  const choices = new Map();
  for (const person of list(people)) {
    for (const lot of list(person.lots)) {
      for (const pair of lotPairs(survey, lot)) {
        if (!pair.chosenId) continue;
        if (!choices.has(pair.key)) choices.set(pair.key, new Map());
        const byPerson = choices.get(pair.key);
        if (!byPerson.has(person.id)) byPerson.set(person.id, pair.chosenId);
      }
    }
  }
  const rows = new Map();
  for (const [key, byPerson] of choices) {
    const [first, second] = key.split("|");
    let firstVotes = 0;
    for (const chosen of byPerson.values()) if (chosen === first) firstVotes += 1;
    const secondVotes = byPerson.size - firstVotes;
    for (const [personId, chosen] of byPerson) {
      const othersFirst = firstVotes - (chosen === first ? 1 : 0);
      const othersSecond = secondVotes - (chosen === second ? 1 : 0);
      if (othersFirst + othersSecond < CURRENT_MIN_OTHERS || othersFirst === othersSecond) continue;
      const majority = othersFirst > othersSecond ? first : second;
      if (!rows.has(personId)) rows.set(personId, { id: personId, compared: 0, withMajority: 0 });
      const row = rows.get(personId);
      row.compared += 1;
      if (chosen === majority) row.withMajority += 1;
    }
  }
  return [...rows.values()]
    .map((row) => ({ ...row, share: row.withMajority / row.compared }))
    .sort((left, right) => left.share - right.share || right.compared - left.compared || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

/**
 * O cruzamento da primeira escolha entre duas pesquisas: de quem respondeu
 * as duas e tem primeira escolha nas duas, quantas pessoas em cada par
 * (carta de A, carta de B), do par com mais gente para o com menos.
 */
export function firstChoiceCrossing(surveyA, peopleA, surveyB, peopleB) {
  const positionA = new Map(surveyA.cardIds.map((id, index) => [id, index]));
  const positionB = new Map(surveyB.cardIds.map((id, index) => [id, index]));
  const firstOfA = new Map();
  for (const person of list(peopleA)) {
    const first = firstChoice(surveyA, person);
    if (first) firstOfA.set(person.id, first);
  }
  const cells = new Map();
  let both = 0;
  let people = 0;
  const answeredA = new Set(list(peopleA).map((person) => person.id));
  for (const person of list(peopleB)) {
    if (answeredA.has(person.id)) both += 1;
    const a = firstOfA.get(person.id);
    const b = a ? firstChoice(surveyB, person) : null;
    if (!a || !b) continue;
    people += 1;
    const key = `${a}|${b}`;
    if (!cells.has(key)) cells.set(key, { a, b, people: 0 });
    cells.get(key).people += 1;
  }
  return {
    answeredBoth: both,
    people,
    cells: [...cells.values()].sort((left, right) => right.people - left.people
      || positionA.get(left.a) - positionA.get(right.a)
      || positionB.get(left.b) - positionB.get(right.b)),
  };
}

/**
 * O que os lotes de uma pessoa somam, sobre todas as pesquisas: quantas
 * telas respondeu e os tempos dos duelos. `survey` nulo (pesquisa que saiu da
 * lista) conta uma tela por escolha gravada.
 */
export function lotTotals(survey, lot) {
  if (!survey) {
    const picks = list(lot?.pickIds);
    const times = Array.isArray(lot?.duelMs) && lot.duelMs.length === picks.length ? lot.duelMs.filter((value) => Number.isFinite(value)).map(Number) : [];
    return { duels: picks.length, times };
  }
  const screens = lotScreens(survey, lot);
  return { duels: screens.length, times: screens.filter((screen) => screen.ms !== null).map((screen) => screen.ms) };
}

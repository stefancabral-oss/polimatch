import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import test from "node:test";
import {
  PHOTO_SURVEYS,
  definePhotoSurvey,
  drawCards,
  drawGroups,
  drawRound,
  pairKey,
  photoSurveyById,
  photoSurveyStatus,
  publicPhotoSurvey,
  roundPairKeys,
  seenPairKeys,
  surveyProgress,
  totalPairCount,
  validateBracket,
} from "./photo-survey.js";

// A primeira pesquisa, como está no ar: duelos de 2 cartas (ICM 83, #367).
const DUEL = photoSurveyById("politica-2026-01");
// A mesma pesquisa com 4 cartas por tela e final, como era antes do duelo: as
// rodadas gravadas nesse formato continuam valendo, e as regras dele seguem
// testadas aqui.
const SURVEY = Object.freeze({ ...DUEL, groupSize: 4 });

// Gerador com semente (mulberry32): o teste de uniformidade precisa ser
// reproduzível.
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

function validBracket(shownIds) {
  const groups = drawGroups(shownIds, SURVEY.groupSize);
  const pickIds = groups.map((group, index) => group[index % group.length]);
  return { groups, pickIds, championId: pickIds[2] };
}

test("a primeira pesquisa tem 20 cartas de política, sorteio de 16 e duelos de 2", () => {
  assert.equal(PHOTO_SURVEYS[0], DUEL);
  assert.equal(SURVEY.id, "politica-2026-01");
  assert.equal(SURVEY.subject, "Política");
  assert.equal(SURVEY.question, "Quem você prefere?");
  assert.equal(SURVEY.note, "", "as pesquisas de política não têm observação");
  assert.equal(SURVEY.people, true, "as cartas de política são pessoas");
  assert.equal(SURVEY.cardIds.length, 20);
  assert.equal(new Set(SURVEY.cardIds).size, 20);
  assert.deepEqual(SURVEY.cardIds, [...SURVEY.cardIds].sort());
  assert.equal(SURVEY.drawSize, 16);
  assert.equal(DUEL.groupSize, 2);
  assert.ok(PHOTO_SURVEYS.every((survey) => survey.groupSize === 2), "toda pesquisa do site é de duelo");
  assert.ok(Object.isFrozen(DUEL) && Object.isFrozen(DUEL.cardIds));
  assert.equal(photoSurveyById("nao-existe"), null);
  assert.equal(photoSurveyById(undefined), null);
});

test("a segunda pesquisa faz outra pergunta sobre as mesmas 20 cartas", () => {
  const second = photoSurveyById("politica-2026-02");
  assert.equal(PHOTO_SURVEYS[1], second);
  assert.equal(second.subject, "Política");
  assert.equal(second.question, "Em quem você confia mais?");
  assert.equal(second.note, "");
  assert.equal(second.people, true);
  assert.deepEqual(second.cardIds, SURVEY.cardIds);
  assert.equal(second.drawSize, 16);
  assert.equal(second.groupSize, 2);
  assert.equal(second.opensAt, null);
  assert.equal(second.closesAt, null);
  assert.ok(Object.isFrozen(second) && Object.isFrozen(second.cardIds));
});

test("a terceira pesquisa é a de famosos, com 20 cartas de pessoas e sorteio de 16", () => {
  const celebrities = photoSurveyById("famosos-01");
  assert.equal(PHOTO_SURVEYS.length, 6);
  assert.deepEqual(PHOTO_SURVEYS.map((survey) => survey.id), ["politica-2026-01", "politica-2026-02", "famosos-01", "roupas-demo-01", "politica-2026-03", "famosos-02"], "a ordem é a da capa; as duas do ICM 78 vêm no fim");
  assert.equal(PHOTO_SURVEYS[2], celebrities, "depois das duas de política e antes da de roupas");
  assert.equal(celebrities.subject, "Famosos");
  assert.equal(celebrities.question, "De quem você é mais fã?");
  assert.equal(celebrities.note, "Fotos de licença livre.");
  assert.equal(celebrities.people, true, "as cartas de famosos são pessoas");
  // Quem está na lista pode mudar; o que não muda é a forma dela.
  assert.equal(celebrities.cardIds.length, 20);
  assert.equal(new Set(celebrities.cardIds).size, 20, "nenhuma carta repetida");
  assert.deepEqual(celebrities.cardIds, [...celebrities.cardIds].sort());
  for (const id of celebrities.cardIds) assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, id);
  assert.equal(celebrities.drawSize, 16);
  assert.equal(celebrities.groupSize, 2);
  assert.equal(celebrities.opensAt, null);
  assert.equal(celebrities.closesAt, null, "sem data para fechar");
  assert.ok(Object.isFrozen(celebrities) && Object.isFrozen(celebrities.cardIds));
  for (const other of PHOTO_SURVEYS.filter((survey) => survey !== celebrities)) {
    assert.ok(celebrities.cardIds.every((id) => !other.cardIds.includes(id)), `nenhuma carta em comum com ${other.id}`);
  }

  // Sorteio de 16 em 20, como na política. Vale também com o gerador que o servidor usa.
  for (const generator of [seededRandomInt(74), (limit) => randomInt(limit)]) {
    const shown = drawCards(celebrities, generator);
    assert.equal(shown.length, 16);
    assert.equal(new Set(shown).size, 16);
    assert.ok(shown.every((id) => celebrities.cardIds.includes(id)));
    const groups = drawGroups(shown, celebrities.groupSize);
    assert.deepEqual(groups.map((group) => group.length), [2, 2, 2, 2, 2, 2, 2, 2]);
    const pickIds = groups.map((group) => group[1]);
    assert.equal(validateBracket(celebrities, shown, { pickIds, championId: pickIds[0] }).ok, true);
    // Uma carta de outra pesquisa não entra numa resposta desta.
    const foreign = [SURVEY.cardIds[0], ...pickIds.slice(1)];
    assert.equal(validateBracket(celebrities, shown, { pickIds: foreign, championId: pickIds[1] }).reason, "pick-outside-group");
  }
  // Em muitos sorteios, as 20 cartas aparecem: nenhuma fica sempre de fora.
  const generator = seededRandomInt(2026);
  const seen = new Set();
  for (let round = 0; round < 200; round += 1) for (const id of drawCards(celebrities, generator)) seen.add(id);
  assert.equal(seen.size, 20);
});

test("a quarta pesquisa é a demonstração de roupas, com 16 cartas que todo mundo vê", () => {
  const clothes = photoSurveyById("roupas-demo-01");
  assert.equal(PHOTO_SURVEYS[3], clothes, "depois das de política e da de famosos: a ordem é a da capa");
  assert.equal(clothes.subject, "Roupas");
  assert.equal(clothes.question, "Qual você usaria?");
  assert.equal(clothes.note, "Peças de demonstração, desenhadas com IA pelo PoliMatch.");
  assert.equal(clothes.people, false, "as cartas de roupa não são pessoas");
  assert.deepEqual(clothes.cardIds, [
    "camiseta-cacto", "camiseta-chama", "camiseta-flor", "camiseta-montanha", "camiseta-olho", "camiseta-onda",
    "camiseta-pipa", "camiseta-planeta", "camiseta-raio", "camiseta-sem-pressa", "camiseta-sol", "camiseta-xadrez",
    "moletom-arco", "moletom-estrela", "moletom-folha", "moletom-lua",
  ]);
  assert.equal(clothes.drawSize, 16);
  assert.equal(clothes.groupSize, 2);
  assert.equal(clothes.opensAt, null);
  assert.equal(clothes.closesAt, null);
  assert.ok(Object.isFrozen(clothes) && Object.isFrozen(clothes.cardIds));
  assert.ok(clothes.cardIds.every((id) => !SURVEY.cardIds.includes(id)), "nenhuma carta em comum com as de política");

  // Sorteio de 16 em 16: só embaralha. Vale também com o gerador que o servidor usa.
  for (const generator of [seededRandomInt(73), (limit) => randomInt(limit)]) {
    const shown = drawCards(clothes, generator);
    assert.deepEqual([...shown].sort(), clothes.cardIds, "todas as cartas aparecem, uma vez cada");
    const groups = drawGroups(shown, clothes.groupSize);
    assert.equal(groups.length, 8);
    const pickIds = groups.map((group) => group[1]);
    assert.equal(validateBracket(clothes, shown, { pickIds, championId: pickIds[3] }).ok, true);
  }
});

test("a definição diz se as cartas são pessoas: verdadeiro em política e famosos, falso em roupas", () => {
  assert.deepEqual(
    PHOTO_SURVEYS.map((survey) => [survey.id, survey.people]),
    [["politica-2026-01", true], ["politica-2026-02", true], ["famosos-01", true], ["roupas-demo-01", false], ["politica-2026-03", true], ["famosos-02", true]],
  );
  const base = { id: "teste-01", subject: "Teste", question: "Qual?", cardIds: ["a", "b", "c", "d"], drawSize: 4, groupSize: 4 };
  // Sem dizer nada, as cartas não são pessoas.
  const plain = definePhotoSurvey(base);
  assert.equal(plain.people, false);
  assert.equal(plain.note, "");
  assert.ok(Object.isFrozen(plain));
  assert.equal(definePhotoSurvey({ ...base, people: true }).people, true);
  assert.equal(definePhotoSurvey({ ...base, people: false }).people, false);
  // Só verdadeiro ou falso: um texto ou um número não viram "pessoas" por engano.
  for (const value of ["sim", "true", 1, 0, null, {}, []]) {
    assert.throws(() => definePhotoSurvey({ ...base, people: value }), /pesquisa teste-01: "people" precisa ser verdadeiro ou falso/, JSON.stringify(value));
  }
  // As outras conferências da definição continuam valendo.
  assert.throws(() => definePhotoSurvey({ ...base, note: 7 }), /a observação precisa ser texto/);
  assert.throws(() => definePhotoSurvey({ ...base, cardIds: ["a", "a", "b", "c"] }), /carta repetida/);
  assert.throws(() => definePhotoSurvey({ ...base, drawSize: 3 }), /não fecha em telas de 4/);
  assert.throws(() => definePhotoSurvey({ ...base, question: "" }), /falta o assunto ou a pergunta/);
});

test("as duas pesquisas do ICM 78 têm 20 cartas de pessoas, sorteio de 16 e duelos de 2", () => {
  const politics = photoSurveyById("politica-2026-03");
  const celebrities = photoSurveyById("famosos-02");
  assert.deepEqual([politics.subject, politics.question], ["Política 2026", "De quem você gosta mais?"]);
  assert.deepEqual([celebrities.subject, celebrities.question], ["Famosos 2026", "Quem você mais curte?"]);
  for (const survey of [politics, celebrities]) {
    assert.equal(survey.cardIds.length, 20, survey.id);
    assert.deepEqual([survey.drawSize, survey.groupSize, survey.people, survey.note], [16, 2, true, "Fotos de licença livre."], survey.id);
    assert.deepEqual([survey.opensAt, survey.closesAt], [null, null], survey.id);
    assert.ok(Object.isFrozen(survey) && Object.isFrozen(survey.cardIds), survey.id);
    for (const generator of [seededRandomInt(78), (limit) => randomInt(limit)]) {
      const shown = drawCards(survey, generator);
      assert.equal(new Set(shown).size, 16, survey.id);
      const groups = drawGroups(shown, survey.groupSize);
      const pickIds = groups.map((group) => group[0]);
      assert.equal(validateBracket(survey, shown, { pickIds, championId: pickIds[2] }).ok, true, survey.id);
    }
    assert.equal(totalPairCount(survey), 190, survey.id);
  }
  // O código leva o prefixo da pesquisa: nenhuma carta das novas está em outra pesquisa, nem a de quem já tinha carta.
  assert.ok(politics.cardIds.every((id) => id.startsWith("p26-")));
  assert.ok(celebrities.cardIds.every((id) => id.startsWith("f26-")));
  for (const survey of [politics, celebrities]) {
    for (const other of PHOTO_SURVEYS.filter((item) => item !== survey)) {
      assert.ok(survey.cardIds.every((id) => !other.cardIds.includes(id)), `${survey.id} e ${other.id}`);
    }
  }
});

test("cada pesquisa tem código, assunto e pergunta próprios", () => {
  assert.equal(new Set(PHOTO_SURVEYS.map((survey) => survey.id)).size, PHOTO_SURVEYS.length);
  assert.equal(new Set(PHOTO_SURVEYS.map((survey) => survey.question)).size, PHOTO_SURVEYS.length);
  for (const survey of PHOTO_SURVEYS) {
    assert.match(survey.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, survey.id);
    assert.ok(survey.subject.length > 0 && survey.question.endsWith("?"), survey.id);
    assert.equal(typeof survey.note, "string", survey.id);
    assert.equal(typeof survey.people, "boolean", survey.id);
  }
});

test("o sorteio devolve 16 cartas únicas do conjunto e não altera a definição", () => {
  const before = [...SURVEY.cardIds];
  const shown = drawCards(SURVEY, () => 0);
  assert.equal(shown.length, 16);
  assert.equal(new Set(shown).size, 16);
  assert.ok(shown.every((id) => SURVEY.cardIds.includes(id)));
  assert.deepEqual(SURVEY.cardIds, before);
  assert.deepEqual(shown, SURVEY.cardIds.slice(0, 16), "randomInt sempre 0 mantém a ordem do conjunto");
});

test("o sorteio é uniforme: cada carta entra e ocupa cada posição com a mesma frequência", () => {
  const randomInt = seededRandomInt(20261113);
  const rounds = 20000;
  const entered = new Map(SURVEY.cardIds.map((id) => [id, 0]));
  const position = new Map(SURVEY.cardIds.map((id) => [id, Array(SURVEY.drawSize).fill(0)]));
  for (let round = 0; round < rounds; round += 1) {
    drawCards(SURVEY, randomInt).forEach((id, index) => {
      entered.set(id, entered.get(id) + 1);
      position.get(id)[index] += 1;
    });
  }
  for (const id of SURVEY.cardIds) {
    const share = entered.get(id) / rounds;
    assert.ok(share > 0.78 && share < 0.82, `${id} entrou em ${share}`);
    for (const [index, count] of position.get(id).entries()) {
      const slotShare = count / rounds;
      assert.ok(slotShare > 0.04 && slotShare < 0.06, `${id} na posição ${index}: ${slotShare}`);
    }
  }
});

// As frequências por carta e por posição, sozinhas, aceitariam um sorteio com
// padrão fixo (rodar o conjunto ordenado, por exemplo). Pares e vizinhos não.
test("o sorteio não tem padrão fixo: pares de cartas e as duas primeiras posições variam", () => {
  const randomInt = seededRandomInt(424242);
  const rounds = 20000;
  const together = new Map();
  const firstTwo = new Map();
  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  for (let round = 0; round < rounds; round += 1) {
    const shown = drawCards(SURVEY, randomInt);
    bump(firstTwo, `${shown[0]}>${shown[1]}`);
    const sorted = [...shown].sort();
    for (let left = 0; left < sorted.length; left += 1) {
      for (let right = left + 1; right < sorted.length; right += 1) bump(together, `${sorted[left]}|${sorted[right]}`);
    }
  }
  // Duas cartas quaisquer saem juntas com probabilidade (16·15)/(20·19) ≈ 0,632.
  assert.equal(together.size, 190, "todos os pares de cartas aparecem juntos");
  for (const [pair, count] of together) {
    const share = count / rounds;
    assert.ok(share > 0.6 && share < 0.665, `${pair} juntas em ${share}`);
  }
  // As 380 ordens possíveis para as duas primeiras posições aparecem, cada uma perto de 1/380.
  assert.equal(firstTwo.size, 380, "todas as ordens das duas primeiras posições aparecem");
  for (const [order, count] of firstTwo) {
    assert.ok(count > 20 && count < 95, `${order} apareceu ${count} vezes`);
  }
});

test("o sorteio recusa gerador que devolve valor fora do intervalo", () => {
  assert.throws(() => drawCards(SURVEY, () => 99), RangeError);
  assert.throws(() => drawCards(SURVEY, () => -1), RangeError);
  assert.throws(() => drawCards(SURVEY, () => 0.5), RangeError);
});

test("as telas são fatias de quatro na ordem do sorteio", () => {
  const shown = drawCards(SURVEY, seededRandomInt(7));
  const groups = drawGroups(shown, SURVEY.groupSize);
  assert.equal(groups.length, 4);
  assert.ok(groups.every((group) => group.length === 4));
  assert.deepEqual(groups.flat(), shown);
});

test("uma chave válida é aceita e devolvida normalizada", () => {
  const shown = drawCards(SURVEY, seededRandomInt(11));
  const { pickIds, championId } = validBracket(shown);
  assert.deepEqual(validateBracket(SURVEY, shown, { pickIds, championId }), { ok: true, pickIds, championId, superIds: [] });
});

test("chave forjada é recusada com o motivo", () => {
  const shown = drawCards(SURVEY, seededRandomInt(13));
  const { groups, pickIds, championId } = validBracket(shown);
  const outside = SURVEY.cardIds.find((id) => !shown.includes(id));
  const reason = (shownIds, body) => validateBracket(SURVEY, shownIds, body).reason;

  assert.equal(reason(shown.slice(0, 15), { pickIds, championId }), "shown");
  assert.equal(reason([...shown.slice(0, 15), shown[0]], { pickIds, championId }), "shown");
  assert.equal(reason("abc", { pickIds, championId }), "shown");

  assert.equal(reason(shown, { pickIds: pickIds.slice(0, 3), championId }), "picks");
  assert.equal(reason(shown, { pickIds: "abcd", championId }), "picks");
  assert.equal(reason(shown, { pickIds: [pickIds[0], pickIds[1], pickIds[2], 7], championId }), "picks");
  assert.equal(reason(shown, undefined), "picks");

  // Escolha que existe no sorteio, mas pertence a outra tela.
  const swapped = [groups[1][0], pickIds[1], pickIds[2], pickIds[3]];
  assert.equal(reason(shown, { pickIds: swapped, championId: swapped[1] }), "pick-outside-group");
  assert.equal(reason(shown, { pickIds: [outside, pickIds[1], pickIds[2], pickIds[3]], championId }), "pick-outside-group");

  const notPicked = groups[0].find((id) => id !== pickIds[0]);
  assert.equal(reason(shown, { pickIds, championId: notPicked }), "champion");
  assert.equal(reason(shown, { pickIds, championId: undefined }), "champion");
});

test("a chave é validada contra o sorteio gravado, não contra o conjunto atual", () => {
  const shown = drawCards(SURVEY, seededRandomInt(17));
  const { pickIds, championId } = validBracket(shown);
  const withoutChampion = { ...SURVEY, cardIds: SURVEY.cardIds.filter((id) => id !== championId) };
  assert.equal(validateBracket(withoutChampion, shown, { pickIds, championId }).ok, true);
});

test("a janela define se a pesquisa está agendada, aberta ou fechada", () => {
  const windowed = { ...SURVEY, opensAt: "2026-11-20T03:00:00.000Z", closesAt: "2026-11-27T03:00:00.000Z" };
  assert.equal(photoSurveyStatus(windowed, new Date("2026-11-20T02:59:59.999Z")), "scheduled");
  assert.equal(photoSurveyStatus(windowed, new Date("2026-11-20T03:00:00.000Z")), "open");
  assert.equal(photoSurveyStatus(windowed, new Date("2026-11-27T02:59:59.999Z")), "open");
  assert.equal(photoSurveyStatus(windowed, new Date("2026-11-27T03:00:00.000Z")), "closed");
  assert.equal(photoSurveyStatus({ ...SURVEY, opensAt: null, closesAt: null }, new Date("2030-01-01T00:00:00Z")), "open");
  assert.throws(() => photoSurveyStatus(windowed, new Date("data inválida")), TypeError);
});

test("a visão pública traz só a definição e o estado, sem contagem de respostas", () => {
  const view = publicPhotoSurvey(SURVEY, new Date("2026-11-13T12:00:00Z"));
  assert.deepEqual(Object.keys(view).sort(), [
    "cardIds", "closesAt", "drawSize", "groupSize", "id", "note", "opensAt", "question", "screens", "status", "subject",
  ]);
  assert.equal(view.subject, "Política");
  assert.equal(view.note, "");
  assert.equal(publicPhotoSurvey(photoSurveyById("roupas-demo-01"), new Date("2026-11-23T12:00:00Z")).note, "Peças de demonstração, desenhadas com IA pelo PoliMatch.");
  const celebrities = publicPhotoSurvey(photoSurveyById("famosos-01"), new Date("2026-11-24T12:00:00Z"));
  assert.equal(celebrities.note, "Fotos de licença livre.");
  assert.deepEqual([celebrities.subject, celebrities.cardIds.length, celebrities.drawSize, celebrities.screens, celebrities.status], ["Famosos", 20, 16, 8, "open"]);
  // `people` fica na definição: a visão pública não muda de formato por causa dele.
  assert.deepEqual(Object.keys(celebrities).sort(), Object.keys(view).sort());
  assert.ok(!("people" in view) && !("people" in celebrities));
  // Uma definição montada à mão, sem observação, sai com a observação vazia.
  assert.equal(publicPhotoSurvey({ ...SURVEY, note: undefined }, new Date("2026-11-13T12:00:00Z")).note, "");
  assert.equal(view.screens, 4);
  assert.deepEqual(view.cardIds, SURVEY.cardIds);
  assert.notEqual(view.cardIds, SURVEY.cardIds, "a lista devolvida é uma cópia");
});

// --- Rodadas (ICM 75, #350) ---

const CLOTHES = Object.freeze({ ...photoSurveyById("roupas-demo-01"), groupSize: 4 });
const FIRST_SCREEN_PAIRS = 6; // quatro cartas numa tela: seis duplas

// Duplas ainda não vistas dentro das telas de voto de um sorteio.
function newPairsInScreens(survey, shownIds, seen) {
  let count = 0;
  for (const group of drawGroups(shownIds, survey.groupSize)) {
    for (let left = 0; left < group.length; left += 1) {
      for (let right = left + 1; right < group.length; right += 1) {
        if (!seen.has(pairKey(group[left], group[right]))) count += 1;
      }
    }
  }
  return count;
}

const allPairKeys = (survey) => survey.cardIds.flatMap((a, index) => survey.cardIds.slice(index + 1).map((b) => pairKey(a, b)));

// Uma pessoa responde todas as rodadas até não sobrar confronto. `choose`
// devolve a carta escolhida de uma tela. Confere, a cada rodada nova, o
// formato do sorteio e a dupla nova que ela precisa trazer.
function playToTheEnd(survey, randomInt, choose) {
  const total = totalPairCount(survey);
  const rounds = [];
  let seen = new Set();
  while (seen.size < total) {
    const shownIds = rounds.length === 0 ? drawCards(survey, randomInt) : drawRound(survey, seen, randomInt);
    assert.equal(shownIds.length, survey.drawSize);
    assert.equal(new Set(shownIds).size, survey.drawSize, "nenhuma carta repetida na rodada");
    assert.ok(shownIds.every((id) => survey.cardIds.includes(id)), "só cartas da pesquisa");
    if (rounds.length > 0) assert.ok(newPairsInScreens(survey, shownIds, seen) >= 1, `rodada ${rounds.length + 1} sem dupla nova numa tela`);
    const pickIds = drawGroups(shownIds, survey.groupSize).map((group) => choose(group));
    assert.equal(validateBracket(survey, shownIds, { pickIds, championId: pickIds[0] }).ok, true);
    rounds.push({ shownIds, pickIds });
    const before = seen.size;
    seen = seenPairKeys(survey, rounds);
    assert.ok(seen.size > before, "toda rodada respondida aumenta o que a pessoa já viu");
    assert.ok(rounds.length <= total, "a pesquisa termina");
  }
  assert.equal(seen.size, total);
  const progress = surveyProgress(survey, rounds, "open");
  assert.deepEqual(progress, { answeredRounds: rounds.length, seenPairs: total, totalPairs: total, canContinue: false });
  return rounds.length;
}

function roundCounts(survey, seeds, chooserFor) {
  const counts = [];
  for (let seed = 1; seed <= seeds; seed += 1) {
    const randomInt = seededRandomInt(seed);
    counts.push(playToTheEnd(survey, randomInt, chooserFor(survey, randomInt)));
  }
  counts.sort((left, right) => left - right);
  return { min: counts[0], median: counts[Math.floor(counts.length / 2)], max: counts.at(-1) };
}

// Escolha ao acaso em cada tela.
const randomChooser = (_survey, randomInt) => (group) => group[randomInt(group.length)];
// Uma pessoa com gosto fixo: escolhe sempre a carta de que mais gosta entre
// as quatro. As mesmas cartas voltam à final, que então traz menos duplas novas.
function fixedTasteChooser(survey, randomInt) {
  const order = drawCards({ ...survey, drawSize: survey.cardIds.length }, randomInt);
  const rank = new Map(order.map((id, index) => [id, index]));
  return (group) => group.reduce((best, id) => (rank.get(id) < rank.get(best) ? id : best));
}

test("a chave da dupla não depende da ordem das cartas", () => {
  assert.equal(pairKey("anitta", "xuxa"), pairKey("xuxa", "anitta"));
  assert.equal(pairKey("anitta", "xuxa"), "anitta|xuxa");
  assert.notEqual(pairKey("anitta", "xuxa"), pairKey("anitta", "iza"));
  for (const survey of PHOTO_SURVEYS) {
    assert.equal(new Set(allPairKeys(survey)).size, totalPairCount(survey), `${survey.id}: cada dupla tem a sua chave`);
  }
});

test("o total de confrontos é o de duplas das cartas atuais: 190 com 20 cartas, 120 com 16", () => {
  assert.equal(totalPairCount(SURVEY), 190);
  assert.equal(totalPairCount(photoSurveyById("famosos-01")), 190);
  assert.equal(totalPairCount(CLOTHES), 120);
  assert.equal(totalPairCount({ ...SURVEY, cardIds: SURVEY.cardIds.slice(1) }), 171, "uma carta a menos, 19 duplas a menos");
});

test("uma rodada respondida mostra as duplas de cada tela e as da final", () => {
  const shown = drawCards(SURVEY, seededRandomInt(75));
  const groups = drawGroups(shown, SURVEY.groupSize);
  const pickIds = groups.map((group, index) => group[index]);
  const keys = roundPairKeys(SURVEY, shown, pickIds);
  assert.ok(keys instanceof Set);
  // Quatro telas de seis duplas, mais as seis duplas da final, que são de telas diferentes.
  assert.equal(keys.size, 4 * FIRST_SCREEN_PAIRS + 6);
  for (const group of groups) {
    for (const a of group) for (const b of group) if (a !== b) assert.ok(keys.has(pairKey(a, b)), `${a} e ${b} estiveram na mesma tela`);
  }
  for (const a of pickIds) for (const b of pickIds) if (a !== b) assert.ok(keys.has(pairKey(a, b)), `${a} e ${b} estiveram na final`);
  // Cartas de telas diferentes que não foram à final juntas não se enfrentaram.
  const notPicked = groups.map((group, index) => group[(index + 1) % group.length]);
  assert.equal(keys.has(pairKey(notPicked[0], notPicked[1])), false);
  assert.equal(keys.has(pairKey(pickIds[0], notPicked[1])), false);
  // Não importa quem ganhou a final: as duplas são as mesmas.
  assert.deepEqual([...roundPairKeys(SURVEY, shown, [...pickIds].reverse())].sort(), [...keys].sort());
  // Sem as escolhidas, ficam só as telas. Entrada que não é lista não gera dupla.
  assert.equal(roundPairKeys(SURVEY, shown, []).size, 24);
  assert.equal(roundPairKeys(SURVEY, shown, undefined).size, 24);
  assert.equal(roundPairKeys(SURVEY, null, null).size, 0);
});

test("dupla com carta que saiu da pesquisa não conta, nem como vista nem no total", () => {
  const shown = drawCards(SURVEY, seededRandomInt(751));
  const groups = drawGroups(shown, SURVEY.groupSize);
  const pickIds = groups.map((group) => group[0]);
  // Sai uma carta que foi à final: perde as 3 duplas da tela dela e as 3 da final.
  const gone = pickIds[0];
  const smaller = { ...SURVEY, cardIds: SURVEY.cardIds.filter((id) => id !== gone) };
  const keys = roundPairKeys(smaller, shown, pickIds);
  assert.equal(keys.size, 30 - 6);
  assert.ok([...keys].every((key) => !key.split("|").includes(gone)));
  assert.equal(totalPairCount(smaller), 171);
  assert.deepEqual(surveyProgress(smaller, [{ shownIds: shown, pickIds }], "open"), { answeredRounds: 1, seenPairs: 24, totalPairs: 171, canContinue: true });
  // Uma carta de outra pesquisa numa lista não gera dupla.
  assert.equal(roundPairKeys(SURVEY, [...shown.slice(0, 15), "camiseta-sol"], pickIds.slice(0, 3)).size <= 30, true);
  assert.ok([...roundPairKeys(SURVEY, [...shown.slice(0, 15), "camiseta-sol"], [])].every((key) => !key.includes("camiseta-sol")));
});

test("o que a pessoa já viu é a união das rodadas respondidas", () => {
  assert.equal(seenPairKeys(SURVEY, []).size, 0);
  const randomInt = seededRandomInt(752);
  const first = drawCards(SURVEY, randomInt);
  const firstPicks = drawGroups(first, 4).map((group) => group[1]);
  const second = drawCards(SURVEY, randomInt);
  const secondPicks = drawGroups(second, 4).map((group) => group[2]);
  const one = roundPairKeys(SURVEY, first, firstPicks);
  const two = roundPairKeys(SURVEY, second, secondPicks);
  const both = seenPairKeys(SURVEY, [{ shownIds: first, pickIds: firstPicks }, { shownIds: second, pickIds: secondPicks }]);
  assert.deepEqual([...both].sort(), [...new Set([...one, ...two])].sort());
  assert.ok(both.size <= one.size + two.size);
  // A mesma rodada duas vezes não soma nada.
  assert.equal(seenPairKeys(SURVEY, [{ shownIds: first, pickIds: firstPicks }, { shownIds: first, pickIds: firstPicks }]).size, one.size);
});

test("o progresso diz quantas rodadas, quantos confrontos e se cabe rodada nova", () => {
  assert.deepEqual(surveyProgress(SURVEY, [], "open"), { answeredRounds: 0, seenPairs: 0, totalPairs: 190, canContinue: false }, "sem rodada respondida não há o que continuar");
  const shown = drawCards(SURVEY, seededRandomInt(753));
  const round = { shownIds: shown, pickIds: drawGroups(shown, 4).map((group) => group[3]) };
  assert.deepEqual(surveyProgress(SURVEY, [round], "open"), { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: true });
  // Fora da janela não há rodada nova, mas o que foi visto continua contado.
  for (const status of ["closed", "scheduled", undefined]) {
    assert.deepEqual(surveyProgress(SURVEY, [round], status), { answeredRounds: 1, seenPairs: 30, totalPairs: 190, canContinue: false }, String(status));
  }
  // Com 16 cartas todo mundo vê todas, mas não todas as duplas: 30 de 120.
  const clothesShown = drawCards(CLOTHES, seededRandomInt(754));
  const clothesRound = { shownIds: clothesShown, pickIds: drawGroups(clothesShown, 4).map((group) => group[0]) };
  assert.deepEqual(surveyProgress(CLOTHES, [clothesRound], "open"), { answeredRounds: 1, seenPairs: 30, totalPairs: 120, canContinue: true });
});

test("a rodada nova tem o formato de um sorteio e não altera a definição nem o que foi visto", () => {
  for (const survey of [SURVEY, CLOTHES]) {
    const randomInt = seededRandomInt(755);
    const first = drawCards(survey, randomInt);
    const seen = seenPairKeys(survey, [{ shownIds: first, pickIds: drawGroups(first, 4).map((group) => group[0]) }]);
    const seenBefore = [...seen].sort();
    const cardsBefore = [...survey.cardIds];
    const shown = drawRound(survey, seen, randomInt);
    assert.equal(shown.length, survey.drawSize, survey.id);
    assert.equal(new Set(shown).size, survey.drawSize, survey.id);
    assert.ok(shown.every((id) => survey.cardIds.includes(id)), survey.id);
    assert.deepEqual(drawGroups(shown, survey.groupSize).map((group) => group.length), [4, 4, 4, 4], survey.id);
    assert.deepEqual([...seen].sort(), seenBefore, "o conjunto de duplas vistas não é alterado");
    assert.deepEqual(survey.cardIds, cardsBefore);
    // As duplas vistas também podem chegar como lista.
    const fromList = drawRound(survey, [...seen], seededRandomInt(756));
    assert.deepEqual(fromList, drawRound(survey, seen, seededRandomInt(756)));
    // Vale com o gerador que o servidor usa.
    const real = drawRound(survey, seen, (limit) => randomInt(limit));
    assert.equal(new Set(real).size, survey.drawSize);
    assert.ok(newPairsInScreens(survey, real, seen) >= 1);
  }
});

test("a segunda rodada dá prioridade às duplas novas: quase todas as duplas das telas são novas", () => {
  for (const survey of [SURVEY, CLOTHES]) {
    let plain = 0;
    let assembled = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const randomInt = seededRandomInt(seed);
      const first = drawCards(survey, randomInt);
      const seen = seenPairKeys(survey, [{ shownIds: first, pickIds: drawGroups(first, 4).map((group) => group[randomInt(4)]) }]);
      const fresh = newPairsInScreens(survey, drawRound(survey, seen, randomInt), seen);
      // Das 24 duplas das telas, o sorteio simples traz em média perto de 20 novas (20 cartas) ou 18 (16 cartas).
      assert.ok(fresh >= 22, `${survey.id}, semente ${seed}: ${fresh} duplas novas`);
      assembled += fresh;
      plain += newPairsInScreens(survey, drawCards(survey, randomInt), seen);
    }
    assert.ok(assembled > plain, `${survey.id}: a rodada montada traz mais duplas novas que o sorteio simples`);
  }
});

test("enquanto sobra uma dupla por ver, a rodada nova a coloca numa tela", () => {
  for (const survey of [SURVEY, CLOTHES]) {
    const keys = allPairKeys(survey);
    for (const missing of [keys[0], keys[37], keys.at(-1)]) {
      const seen = new Set(keys.filter((key) => key !== missing));
      for (let seed = 1; seed <= 25; seed += 1) {
        const shown = drawRound(survey, seen, seededRandomInt(seed));
        const [a, b] = missing.split("|");
        const together = drawGroups(shown, survey.groupSize).some((group) => group.includes(a) && group.includes(b));
        assert.ok(together, `${survey.id}: ${missing} ficou fora das telas com a semente ${seed}`);
        assert.equal(new Set(shown).size, survey.drawSize);
      }
    }
  }
});

// A garantia não depende da sorte: vale para qualquer gerador, inclusive um
// que devolve sempre o primeiro ou sempre o último valor, e para qualquer
// dupla que tenha sobrado.
test("a dupla que falta entra numa tela com qualquer gerador, para todas as duplas", () => {
  for (const survey of [SURVEY, CLOTHES]) {
    const keys = allPairKeys(survey);
    for (const [label, generator] of [["sempre zero", () => 0], ["sempre o último", (limit) => limit - 1]]) {
      for (const missing of keys) {
        const seen = new Set(keys);
        seen.delete(missing);
        const shown = drawRound(survey, seen, generator);
        const [a, b] = missing.split("|");
        const together = drawGroups(shown, survey.groupSize).some((group) => group.includes(a) && group.includes(b));
        assert.ok(together, `${survey.id}, gerador ${label}: ${missing} ficou fora das telas`);
        assert.equal(new Set(shown).size, survey.drawSize);
      }
    }
  }
  // Com várias duplas por ver, a rodada continua trazendo pelo menos uma.
  const keys = allPairKeys(SURVEY);
  for (let left = 0; left < keys.length; left += 7) {
    const seen = new Set(keys);
    for (const missing of [keys[left], keys[(left + 61) % keys.length], keys[(left + 122) % keys.length]]) seen.delete(missing);
    for (const generator of [() => 0, (limit) => limit - 1]) {
      assert.ok(newPairsInScreens(SURVEY, drawRound(SURVEY, seen, generator), seen) >= 1);
    }
  }
});

test("sem dupla por ver, a rodada nova é o sorteio simples", () => {
  for (const survey of [SURVEY, CLOTHES]) {
    const everything = new Set(allPairKeys(survey));
    assert.deepEqual(drawRound(survey, everything, seededRandomInt(757)), drawCards(survey, seededRandomInt(757)), survey.id);
  }
  // Duplas de cartas que saíram da pesquisa não contam como por ver.
  const smaller = { ...SURVEY, cardIds: SURVEY.cardIds.slice(0, 16) };
  const seen = new Set(allPairKeys(smaller));
  assert.deepEqual(drawRound(smaller, seen, seededRandomInt(758)), drawCards(smaller, seededRandomInt(758)));
});

test("a rodada nova recusa gerador que devolve valor fora do intervalo", () => {
  const seen = new Set();
  for (const bad of [() => 99, () => -1, () => 0.5, () => "0", () => Number.NaN]) {
    assert.throws(() => drawRound(SURVEY, seen, bad), RangeError);
    assert.throws(() => drawRound(SURVEY, new Set(allPairKeys(SURVEY)), bad), RangeError, "também no sorteio simples");
  }
});

// Simulação do critério de aceite: quem responde todas as rodadas vê todos os
// confrontos, em poucas rodadas. Os limites são o máximo medido em 500
// sementes mais duas rodadas de folga. Medido: com 20 cartas, de 8 a 10
// rodadas (mediana 9) escolhendo ao acaso e de 9 a 10 (mediana 10) com gosto
// fixo; com 16 cartas, de 5 a 7 (mediana 6) nos dois casos.
const SIMULATION_SEEDS = 500;
const ROUND_LIMITS = Object.freeze({ "politica-2026-01": 12, "roupas-demo-01": 9 });

for (const [label, chooserFor] of [["escolhendo ao acaso", randomChooser], ["com gosto fixo", fixedTasteChooser]]) {
  for (const survey of [SURVEY, CLOTHES]) {
    const shape = `${survey.cardIds.length} cartas, sorteio de ${survey.drawSize}`;
    test(`simulação, ${shape}, ${label}: toda pessoa vê todos os confrontos em poucas rodadas`, (t) => {
      const { min, median, max } = roundCounts(survey, SIMULATION_SEEDS, chooserFor);
      t.diagnostic(`${shape}, ${label}, ${SIMULATION_SEEDS} sementes: mínimo ${min}, mediana ${median}, máximo ${max} rodadas`);
      assert.ok(max <= ROUND_LIMITS[survey.id], `máximo de ${max} rodadas passa do limite de ${ROUND_LIMITS[survey.id]}`);
      // Trinta duplas por rodada é o teto: menos que isso de rodadas é impossível.
      assert.ok(min >= Math.ceil(totalPairCount(survey) / 30));
    });
  }
}

test("resultado da pessoa: 3 pontos pela final, 1 por tela, desempates em ordem", async () => {
  const { personalRanking } = await import("./photo-survey.js");
  const survey = { cardIds: ["a", "b", "c", "d", "e", "f", "g", "h"] };
  assert.deepEqual(personalRanking(survey, []), []);
  assert.deepEqual(personalRanking(survey, undefined), []);
  const rounds = [
    { pickIds: ["a", "c", "e", "g"], championId: "c" },
    { pickIds: ["b", "c", "e", "h"], championId: "e" },
    { pickIds: ["a", "d", "f", "g"], championId: "a" },
  ];
  assert.deepEqual(personalRanking(survey, rounds).map(({ cardId, points, finalWins, screenWins }) => [cardId, points, finalWins, screenWins]), [
    ["a", 5, 1, 2],
    ["c", 5, 1, 2],
    ["e", 5, 1, 2],
    ["g", 2, 0, 2],
    ["b", 1, 0, 1],
    ["d", 1, 0, 1],
    ["f", 1, 0, 1],
    ["h", 1, 0, 1],
  ]);
  // Empate em pontos: decide quem venceu mais finais.
  const tie = personalRanking(survey, [
    { pickIds: ["a", "b", "c", "d"], championId: "b" },
    { pickIds: ["a", "e", "f", "g"], championId: "e" },
    { pickIds: ["a", "e", "f", "h"], championId: "f" },
    { pickIds: ["a", "c", "d", "h"], championId: "c" },
  ]);
  // c, e e f: 5 pontos, 1 final e 2 telas cada; decide a ordem das cartas.
  // b e a: 4 pontos; b venceu uma final, a não. d e h: 2; g: 1.
  assert.deepEqual(tie.map((entry) => [entry.cardId, entry.points]), [
    ["c", 5], ["e", 5], ["f", 5], ["b", 4], ["a", 4], ["d", 2], ["h", 2], ["g", 1],
  ]);
});

test("resultado da pessoa: carta que saiu da pesquisa e campeã fora das escolhidas não contam", async () => {
  const { personalRanking } = await import("./photo-survey.js");
  const survey = { cardIds: ["a", "b", "c", "d"] };
  const ranking = personalRanking(survey, [
    { pickIds: ["a", "saiu", "b", "b"], championId: "saiu" },
    { pickIds: ["a", "b", "c", "d"], championId: "z" },
  ]);
  assert.deepEqual(ranking.map(({ cardId, points }) => [cardId, points]), [["a", 2], ["b", 2], ["c", 1], ["d", 1]]);
});

// Resultado geral (ICM 82, #362).
const round = (pickIds, championId) => ({ pickIds, championId });
const OVERALL_SURVEY = { cardIds: ["a", "b", "c", "d", "e", "f", "g", "h"] };

test("resultado geral: com menos de 5 pessoas o ranking sai vazio, sem votos", async () => {
  const { overallResult, OVERALL_PEOPLE_BLOCK } = await import("./photo-survey.js");
  assert.equal(OVERALL_PEOPLE_BLOCK, 5);
  const four = Array.from({ length: 4 }, () => ({ rounds: [round(["a", "b", "c", "d"], "a")] }));
  assert.deepEqual(overallResult(OVERALL_SURVEY, four), { people: 4, rankedPeople: 0, votes: 0, ranking: [] });
  assert.deepEqual(overallResult(OVERALL_SURVEY, []), { people: 0, rankedPeople: 0, votes: 0, ranking: [] });
  assert.deepEqual(overallResult(OVERALL_SURVEY, undefined), { people: 0, rankedPeople: 0, votes: 0, ranking: [] });
  // Pessoa sem rodada respondida não conta nem como pessoa.
  const withEmpty = [...four, { rounds: [] }, null];
  assert.deepEqual(overallResult(OVERALL_SURVEY, withEmpty).people, 4);
});

test("resultado geral: uma pessoa, um peso, e os votos contados sem peso", async () => {
  const { overallResult } = await import("./photo-survey.js");
  // A primeira pessoa joga três rodadas, sempre com "e" campeã; as outras
  // quatro jogam uma rodada cada, com "a" campeã.
  const heavy = { rounds: [0, 1, 2].map(() => round(["e", "f", "g", "h"], "e")) };
  const others = Array.from({ length: 4 }, () => ({ rounds: [round(["a", "b", "c", "d"], "a")] }));
  const result = overallResult(OVERALL_SURVEY, [heavy, ...others]);
  assert.equal(result.people, 5);
  assert.equal(result.rankedPeople, 5);
  // Cinco votos por rodada: quatro telas e a final.
  assert.equal(result.votes, 7 * 5);
  assert.deepEqual(result.ranking.map(({ cardId, points, votes }) => [cardId, points, votes]), [
    ["a", 16, 8],
    // "e" tem 4 pontos, como b, c e d, apesar das três rodadas; desempata pelos votos.
    ["e", 4, 6],
    ["b", 4, 4],
    ["c", 4, 4],
    ["d", 4, 4],
    ["f", 1, 3],
    ["g", 1, 3],
    ["h", 1, 3],
  ]);
  // Cada pessoa põe 7 pontos no total.
  assert.equal(result.ranking.reduce((sum, entry) => sum + entry.points, 0), 35);
});

test("resultado geral: pontos com uma casa e só as pessoas dos blocos de 5, pela ordem da primeira resposta", async () => {
  const { overallResult } = await import("./photo-survey.js");
  const split = { rounds: [round(["a", "b", "c", "d"], "a"), round(["a", "e", "f", "g"], "e")] };
  const four = Array.from({ length: 4 }, () => ({ rounds: [round(["h", "b", "c", "d"], "h")] }));
  // Duas pessoas a mais, depois do bloco: não entram.
  const late = Array.from({ length: 2 }, () => ({ rounds: [round(["g", "f", "e", "a"], "g")] }));
  const result = overallResult(OVERALL_SURVEY, [split, ...four, ...late]);
  assert.deepEqual([result.people, result.rankedPeople, result.votes], [7, 5, 6 * 5]);
  const points = Object.fromEntries(result.ranking.map(({ cardId, points: value }) => [cardId, value]));
  // "a": 1 + 3 + 1 pontos em 2 rodadas = 2,5; "h": 4 de cada uma das quatro.
  assert.deepEqual(points, { h: 16, b: 4.5, c: 4.5, d: 4.5, a: 2.5, e: 2, f: 0.5, g: 0.5 });
  assert.equal(result.ranking[0].cardId, "h");
  // b, c e d empatam em pontos e votos: decide a ordem das cartas.
  assert.deepEqual(result.ranking.slice(1, 4).map((entry) => entry.cardId), ["b", "c", "d"]);
  // Com as 7 a soma é a mesma até a décima pessoa: só muda em blocos de 5.
  const nine = overallResult(OVERALL_SURVEY, [split, ...four, ...late, ...late]);
  assert.deepEqual(nine.ranking, result.ranking);
  // Carta que saiu da pesquisa não entra.
  const gone = overallResult({ cardIds: ["a", "b", "c"] }, Array.from({ length: 5 }, () => ({ rounds: [round(["a", "b", "c", "saiu"], "saiu")] })));
  assert.deepEqual(gone.ranking.map(({ cardId, points: value, votes }) => [cardId, value, votes]), [["a", 5, 5], ["b", 5, 5], ["c", 5, 5]]);
  assert.equal(gone.votes, 15);
});

// Duelo (ICM 83, #367, decisão 0012) ----------------------------------------

test("duelo: escolha, duelo pulado e superlike são aceitos e voltam normalizados", async () => {
  const { validateDuels, isDuelSurvey, DUEL_GROUP_SIZE } = await import("./photo-survey.js");
  assert.equal(DUEL_GROUP_SIZE, 2);
  assert.equal(isDuelSurvey(DUEL), true);
  assert.equal(isDuelSurvey(SURVEY), false);
  const shown = drawCards(DUEL, seededRandomInt(83));
  const groups = drawGroups(shown, 2);
  assert.equal(groups.length, 8);
  // Escolhe a primeira de cada duelo, pula o terceiro e o último.
  const pickIds = groups.map((group, index) => (index === 2 || index === 7 ? "" : group[0]));
  const superIds = [pickIds[4], pickIds[0]];
  const answer = validateBracket(DUEL, shown, { pickIds, superIds });
  assert.deepEqual(answer, { ok: true, pickIds, championId: "", superIds: [pickIds[0], pickIds[4]] }, "sem campeã; superlikes na ordem dos duelos");
  assert.deepEqual(validateDuels(shown, { pickIds, superIds }), answer);
  // Sem superlike, e tudo pulado: valem.
  assert.deepEqual(validateBracket(DUEL, shown, { pickIds }).superIds, []);
  assert.deepEqual(validateBracket(DUEL, shown, { pickIds, championId: "", superIds: [] }).ok, true);
  assert.deepEqual(validateBracket(DUEL, shown, { pickIds, championId: null, superIds: null }).ok, true);
  assert.equal(validateBracket(DUEL, shown, { pickIds: groups.map(() => "") }).ok, true);
  // Um aplicativo de antes do duelo manda uma campeã: conta como superlike.
  assert.deepEqual(validateBracket(DUEL, shown, { pickIds, championId: pickIds[1] }).superIds, [pickIds[1]]);
  assert.deepEqual(validateBracket(DUEL, shown, { pickIds, championId: pickIds[1], superIds: [pickIds[1], pickIds[3]] }).superIds, [pickIds[1], pickIds[3]]);
});

test("duelo: resposta forjada é recusada com o motivo", () => {
  const shown = drawCards(DUEL, seededRandomInt(831));
  const groups = drawGroups(shown, 2);
  const pickIds = groups.map((group) => group[1]);
  const outside = DUEL.cardIds.find((id) => !shown.includes(id));
  const reason = (shownIds, body) => validateBracket(DUEL, shownIds, body).reason;
  assert.equal(reason(shown.slice(0, 15), { pickIds }), "picks", "com número ímpar de cartas a última fica sem par: são sete duelos");
  assert.equal(reason(shown.slice(0, 1), { pickIds: [] }), "shown", "uma carta só não faz duelo");
  assert.equal(reason([...shown.slice(0, 15), shown[0]], { pickIds }), "shown", "carta repetida");
  assert.equal(reason([], { pickIds: [] }), "shown");
  assert.equal(reason("abc", { pickIds }), "shown");
  assert.equal(reason(shown, { pickIds: pickIds.slice(0, 7) }), "picks");
  assert.equal(reason(shown, { pickIds: [...pickIds.slice(0, 7), null] }), "picks", "o pulado é texto vazio, não nulo");
  assert.equal(reason(shown, { pickIds: "abc" }), "picks");
  assert.equal(reason(shown, {}), "picks");
  assert.equal(reason(shown, { pickIds: [groups[1][0], ...pickIds.slice(1)] }), "pick-outside-group", "carta de outro duelo");
  assert.equal(reason(shown, { pickIds: [outside, ...pickIds.slice(1)] }), "pick-outside-group", "carta fora do sorteio");
  assert.equal(reason(shown, { pickIds, superIds: [groups[0][0]] }), "supers", "superlike em quem perdeu o duelo");
  assert.equal(reason(shown, { pickIds, superIds: [pickIds[0], pickIds[0]] }), "supers", "superlike repetido");
  assert.equal(reason(shown, { pickIds, superIds: [""] }), "supers");
  assert.equal(reason(shown, { pickIds, superIds: "abc" }), "supers");
  assert.equal(reason(shown, { pickIds, championId: groups[0][0] }), "champion");
  assert.equal(reason(shown, { pickIds, championId: 7 }), "champion");
});

test("duelo: o sorteio gravado vale no tamanho que tiver, em pares", () => {
  // Rodada curta do fim da pesquisa, e sorteio de uma criada de antes do duelo.
  for (const size of [2, 4, 12]) {
    const shown = DUEL.cardIds.slice(0, size);
    const pickIds = drawGroups(shown, 2).map((group) => group[0]);
    assert.equal(validateBracket(DUEL, shown, { pickIds }).ok, true, String(size));
  }
});

test("duelo: a rodada mostra só as duplas dos duelos, pulados também; a rodada de antes segue com as dela", async () => {
  const { roundGroupSize } = await import("./photo-survey.js");
  const shown = drawCards(DUEL, seededRandomInt(832));
  const groups = drawGroups(shown, 2);
  const pickIds = groups.map((group, index) => (index % 3 === 0 ? "" : group[0]));
  assert.equal(roundGroupSize(DUEL, shown, pickIds), 2);
  const keys = roundPairKeys(DUEL, shown, pickIds);
  assert.deepEqual([...keys].sort(), groups.map(([a, b]) => pairKey(a, b)).sort(), "8 duelos, 8 duplas, sem final");
  // Uma rodada de antes do duelo (4 escolhas em 16 cartas) guardada na mesma
  // pesquisa: 24 duplas das telas e 6 da final, como era.
  const old = drawGroups(shown, 4).map((group) => group[0]);
  assert.equal(roundGroupSize(DUEL, shown, old), 4);
  assert.equal(roundPairKeys(DUEL, shown, old).size, 30);
  assert.equal(seenPairKeys(DUEL, [{ shownIds: shown, pickIds: old }, { shownIds: shown, pickIds }]).size, 30 + [...keys].filter((key) => !roundPairKeys(DUEL, shown, old).has(key)).length);
  // Sem conta que feche, vale o formato atual da pesquisa.
  assert.equal(roundGroupSize(DUEL, shown, []), 2);
  assert.equal(roundGroupSize(SURVEY, shown, undefined), 4);
  assert.equal(roundGroupSize(DUEL, shown, pickIds.slice(0, 5)), 2);
  assert.deepEqual(surveyProgress(DUEL, [{ shownIds: shown, pickIds }], "open"), { answeredRounds: 1, seenPairs: 8, totalPairs: 190, canContinue: true });
});

test("duelo: a rodada nova só traz duelos que a pessoa não viu, cada carta uma vez", () => {
  for (const generator of [seededRandomInt(833), (limit) => randomInt(limit)]) {
    const first = drawCards(DUEL, generator);
    const seen = roundPairKeys(DUEL, first, drawGroups(first, 2).map((group) => group[0]));
    const before = new Set(seen);
    const shown = drawRound(DUEL, seen, generator);
    assert.deepEqual(seen, before, "o que foi visto não muda");
    assert.equal(shown.length, 16);
    assert.equal(new Set(shown).size, 16);
    assert.ok(shown.every((id) => DUEL.cardIds.includes(id)));
    for (const [a, b] of drawGroups(shown, 2)) assert.equal(seen.has(pairKey(a, b)), false, `${a} x ${b}`);
  }
});

test("duelo: perto do fim a rodada encurta e nenhum duelo se repete; sem duelo por ver, sorteio simples", () => {
  const all = [];
  for (let left = 0; left < DUEL.cardIds.length; left += 1) {
    for (let right = left + 1; right < DUEL.cardIds.length; right += 1) all.push(pairKey(DUEL.cardIds[left], DUEL.cardIds[right]));
  }
  // Falta uma dupla: a rodada é ela, e só ela.
  for (const missing of [all[0], all[97], all.at(-1)]) {
    const shown = drawRound(DUEL, new Set(all.filter((key) => key !== missing)), seededRandomInt(834));
    assert.equal(shown.length, 2);
    assert.equal(pairKey(shown[0], shown[1]), missing);
  }
  // Faltam três duplas com a mesma carta: uma por rodada.
  const [hub, ...rest] = DUEL.cardIds;
  const three = rest.slice(0, 3).map((id) => pairKey(hub, id));
  const shown = drawRound(DUEL, new Set(all.filter((key) => !three.includes(key))), seededRandomInt(835));
  assert.equal(shown.length, 2);
  assert.ok(three.includes(pairKey(shown[0], shown[1])));
  assert.equal(drawRound(DUEL, new Set(all), seededRandomInt(836)).length, 16, "sem dupla por ver, o sorteio simples");
  assert.throws(() => drawRound(DUEL, new Set(), () => 999), RangeError);
});

test("duelo, simulação: a pessoa vê os 190 confrontos sem repetir nenhum", () => {
  for (const seed of [1, 2, 3]) {
    const generator = seededRandomInt(8300 + seed);
    const rounds = [];
    let duels = 0;
    const played = new Set();
    for (let round = 1; round <= 200; round += 1) {
      const seen = seenPairKeys(DUEL, rounds);
      if (seen.size >= totalPairCount(DUEL)) break;
      const shown = round === 1 ? drawCards(DUEL, generator) : drawRound(DUEL, seen, generator);
      const groups = drawGroups(shown, 2);
      for (const [a, b] of groups) {
        assert.equal(played.has(pairKey(a, b)), false, `duelo repetido na rodada ${round}`);
        played.add(pairKey(a, b));
      }
      duels += groups.length;
      rounds.push({ shownIds: shown, pickIds: groups.map((group) => (generator(4) === 0 ? "" : group[generator(2)])) });
    }
    assert.equal(seenPairKeys(DUEL, rounds).size, 190);
    assert.equal(duels, 190, "190 duelos, nenhum a mais");
    assert.ok(rounds.length <= 60, `${rounds.length} rodadas`);
  }
});

test("duelo: 1 ponto por duelo vencido, 3 com superlike; o pulado não pontua", async () => {
  const { personalRanking, SUPER_LIKE_BONUS } = await import("./photo-survey.js");
  assert.equal(SUPER_LIKE_BONUS, 2);
  const survey = { cardIds: ["a", "b", "c", "d", "e", "f", "g", "h"] };
  const ranking = personalRanking(survey, [
    { pickIds: ["a", "", "e", "g"], championId: "", superIds: ["e"] },
    { pickIds: ["a", "c", "", "g"], championId: "", superIds: [] },
    { pickIds: ["b", "c", "e", ""], championId: "" },
  ]);
  assert.deepEqual(ranking, [
    { cardId: "e", points: 4, finalWins: 0, screenWins: 2, superLikes: 1 },
    { cardId: "a", points: 2, finalWins: 0, screenWins: 2, superLikes: 0 },
    { cardId: "c", points: 2, finalWins: 0, screenWins: 2, superLikes: 0 },
    { cardId: "g", points: 2, finalWins: 0, screenWins: 2, superLikes: 0 },
    { cardId: "b", points: 1, finalWins: 0, screenWins: 1, superLikes: 0 },
  ]);
  // Superlike em carta que não venceu o duelo, repetido ou de fora: não conta.
  assert.deepEqual(personalRanking(survey, [{ pickIds: ["a", "c"], championId: "", superIds: ["b", "a", "a", "saiu"] }]).map(({ cardId, points, superLikes }) => [cardId, points, superLikes]), [["a", 3, 1], ["c", 1, 0]]);
  // Empate em pontos: o superlike vem antes de quem só venceu duelos.
  const tie = personalRanking(survey, [
    { pickIds: ["a", "b"], championId: "", superIds: ["b"] },
    { pickIds: ["a", "c"], championId: "" },
    { pickIds: ["a", "d"], championId: "" },
  ]);
  assert.deepEqual(tie.map((entry) => entry.cardId), ["b", "a", "c", "d"]);
  // Só pulou: sem ranking.
  assert.deepEqual(personalRanking(survey, [{ pickIds: ["", "", "", ""], championId: "", superIds: [] }]), []);
});

test("duelo no resultado geral: cada pessoa põe 7 pontos, pule ou dê superlike; quem só pulou não soma nem entra no bloco", async () => {
  const { overallResult, PERSON_POINTS } = await import("./photo-survey.js");
  assert.equal(PERSON_POINTS, 7);
  const duel = (pickIds, superIds = []) => ({ pickIds, championId: "", superIds });
  // Uma pessoa de duelos com superlike em "a": a 3, b 1, c 1 => 5 pontos, que viram 7.
  const fan = { rounds: [duel(["a", "b", "c", ""], ["a"])] };
  // Uma pessoa com muitas rodadas de duelo, sempre "e" e "f".
  const heavy = { rounds: Array.from({ length: 6 }, () => duel(["e", "f"])) };
  // Uma pessoa com uma rodada de antes do duelo e uma de duelos.
  const mixed = { rounds: [round(["a", "b", "c", "d"], "a"), duel(["g", "h", "", ""], ["g"])] };
  // Uma pessoa que só pulou e duas só com rodada de antes.
  const skipper = { rounds: [duel(["", "", "", ""])] };
  const old = { rounds: [round(["a", "b", "c", "d"], "d")] };
  const result = overallResult(OVERALL_SURVEY, [fan, heavy, mixed, skipper, old, old]);
  // Seis responderam; o bloco de 5 é de quem escolheu, sem quem só pulou.
  assert.deepEqual([result.people, result.rankedPeople], [6, 5]);
  const points = Object.fromEntries(result.ranking.map(({ cardId, points: value }) => [cardId, value]));
  // fan: a 4,2 b 1,4 c 1,4. heavy: e 3,5 f 3,5. mixed (peso 1 + 4/7): a 2,5 b,c,d 0,6 g 1,9 h 0,6. Cada old: d 4, a b c 1.
  assert.deepEqual(points, { a: 8.7, d: 8.6, b: 4, c: 4, e: 3.5, f: 3.5, g: 1.9, h: 0.6 });
  // Cinco pessoas com pontos, 7 de cada uma (o arredondamento a uma casa mexe em décimos).
  assert.ok(Math.abs(result.ranking.reduce((sum, entry) => sum + entry.points, 0) - 35) < 0.5);
  // Votos: duelos vencidos, sem peso; o superlike não é voto a mais.
  assert.equal(result.votes, 3 + 12 + (5 + 2) + 5 + 5);
});

test("duelo: sorteio de número ímpar, de pesquisa criada antes do duelo, vale em pares e a última carta fica de fora", async () => {
  const { duelGroups, roundGroupSize, validateDuels } = await import("./photo-survey.js");
  const shown = DUEL.cardIds.slice(0, 5);
  assert.deepEqual(duelGroups(shown), [[shown[0], shown[1]], [shown[2], shown[3]]]);
  assert.deepEqual(validateDuels(shown, { pickIds: [shown[1], ""], superIds: [shown[1]] }), {
    ok: true, pickIds: [shown[1], ""], championId: "", superIds: [shown[1]],
  });
  assert.deepEqual(validateDuels(shown, { pickIds: [shown[1], shown[4]] }), { ok: false, reason: "pick-outside-group" });
  assert.deepEqual(validateDuels(shown, { pickIds: [shown[1], "", shown[4]] }), { ok: false, reason: "picks" });
  assert.deepEqual(validateDuels(shown.slice(0, 1), { pickIds: [] }), { ok: false, reason: "shown" });
  // O tamanho da tela de uma rodada gravada, quando a última tela era incompleta.
  assert.equal(roundGroupSize(DUEL, shown, [shown[1], ""]), 2);
  assert.equal(roundGroupSize(DUEL, shown, [shown[0], shown[4]], shown[0]), 4, "com campeã, a rodada é de antes do duelo: telas de 4 e de 1");
  assert.equal(roundGroupSize(DUEL, DUEL.cardIds.slice(0, 16), DUEL.cardIds.slice(0, 4), DUEL.cardIds[0]), 4);
  assert.equal(roundGroupSize(DUEL, DUEL.cardIds.slice(0, 16), DUEL.cardIds.slice(0, 8)), 2);
  assert.deepEqual([...roundPairKeys(DUEL, shown, [shown[1], ""])].sort(), [pairKey(shown[0], shown[1]), pairKey(shown[2], shown[3])].sort());
});

test("resultado geral: quem só pulou conta em quem respondeu e fica fora dos blocos de 5 (ICM 83)", async () => {
  const { overallResult, roundHasChoice } = await import("./photo-survey.js");
  const skipped = { rounds: [{ pickIds: ["", "", "", ""], championId: "", superIds: [] }] };
  const chose = (id) => ({ rounds: [{ pickIds: [id, "", "", ""], championId: "", superIds: [] }] });
  assert.equal(roundHasChoice(OVERALL_SURVEY, skipped.rounds[0]), false);
  assert.equal(roundHasChoice(OVERALL_SURVEY, chose("a").rounds[0]), true);
  assert.equal(roundHasChoice(OVERALL_SURVEY, { pickIds: ["fora"] }), false, "carta que não é da pesquisa não conta");
  assert.equal(roundHasChoice(OVERALL_SURVEY, round(["a", "b", "c", "d"], "a")), true, "rodada de antes do duelo sempre tem escolha");
  for (const empty of [null, undefined, {}, { pickIds: "abcd" }]) assert.equal(roundHasChoice(OVERALL_SURVEY, empty), false);
  // Quatro que só pularam e uma que escolheu: o geral não pode ser a escolha dessa uma.
  assert.deepEqual(overallResult(OVERALL_SURVEY, [skipped, skipped, chose("a"), skipped, skipped]), { people: 5, rankedPeople: 0, votes: 0, ranking: [] });
  // Cinco que escolheram no meio de três que só pularam: o bloco é das cinco.
  const mixed = [skipped, chose("a"), chose("a"), skipped, chose("b"), chose("a"), chose("c"), skipped];
  const result = overallResult(OVERALL_SURVEY, mixed);
  assert.deepEqual([result.people, result.rankedPeople, result.votes], [8, 5, 5]);
  assert.deepEqual(result.ranking.map(({ cardId, votes }) => [cardId, votes]), [["a", 3], ["b", 1], ["c", 1]]);
  // A sexta pessoa com escolha fica de fora do bloco, como antes.
  assert.equal(overallResult(OVERALL_SURVEY, [...mixed, chose("d")]).rankedPeople, 5);
});

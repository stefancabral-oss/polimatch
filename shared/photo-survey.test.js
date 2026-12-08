import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import test from "node:test";
import {
  LOOKS_CARD_IDS,
  PHOTO_SURVEYS,
  definePhotoSurvey,
  drawCards,
  drawDuels,
  drawGroups,
  drawRound,
  duelState,
  pairKey,
  photoSurveyById,
  photoSurveyStatus,
  publicPhotoSurvey,
  roundPairKeys,
  seenPairKeys,
  surveyFinished,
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
  // Encerrada à meia-noite de 08/12/2026 em Brasília (ICM 82, #362).
  assert.equal(second.closesAt, "2026-12-08T03:00:00.000Z");
  assert.equal(photoSurveyStatus(second, new Date("2026-12-08T02:59:59.999Z")), "open");
  assert.equal(photoSurveyStatus(second, new Date("2026-12-08T03:00:00.000Z")), "closed");
  assert.ok(Object.isFrozen(second) && Object.isFrozen(second.cardIds));
});

test("a terceira pesquisa é a de famosos, com 20 cartas de pessoas e sorteio de 16", () => {
  const celebrities = photoSurveyById("famosos-01");
  assert.equal(PHOTO_SURVEYS.length, 7);
  assert.deepEqual(PHOTO_SURVEYS.map((survey) => survey.id), ["politica-2026-01", "politica-2026-02", "famosos-01", "roupas-demo-01", "politica-2026-03", "famosos-02", "looks-01"], "a ordem é a da capa; as duas do ICM 78 e a do ICM 91 vêm no fim");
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

test("a definição diz se as cartas são pessoas: verdadeiro em política e famosos, falso em roupas e em looks", () => {
  assert.deepEqual(
    PHOTO_SURVEYS.map((survey) => [survey.id, survey.people]),
    [["politica-2026-01", true], ["politica-2026-02", true], ["famosos-01", true], ["roupas-demo-01", false], ["politica-2026-03", true], ["famosos-02", true], ["looks-01", false]],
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

test("a pesquisa do ICM 91 é a de looks, com 12 cartas que todo mundo vê, em duelos de 2", () => {
  const looks = photoSurveyById("looks-01");
  assert.equal(PHOTO_SURVEYS.at(-1), looks, "entra no fim da ordem da capa");
  assert.deepEqual([looks.subject, looks.question], ["Looks", "Qual look você prefere?"]);
  assert.equal(looks.note, "Fotos feitas com IA.", "a observação diz como as fotos foram feitas");
  assert.equal(looks.people, false, "a carta é a roupa, não a pessoa");
  assert.deepEqual([looks.drawSize, looks.groupSize], [12, 2]);
  assert.deepEqual([looks.opensAt, looks.closesAt], [null, null]);
  assert.ok(Object.isFrozen(looks) && Object.isFrozen(looks.cardIds));
  // A lista exportada guarda a ordem em que as fotos chegaram; a definição a guarda em ordem alfabética.
  assert.deepEqual([...LOOKS_CARD_IDS], [
    "look-noiva", "look-longo-preto", "look-couro-preto", "look-conjunto-vinho", "look-jaqueta-marrom", "look-cargo",
    "look-couro-e-bege", "look-treino", "look-longo-verde", "look-casaco-e-botas", "look-casaco-e-calca", "look-franjas",
  ]);
  assert.ok(Object.isFrozen(LOOKS_CARD_IDS));
  assert.deepEqual(looks.cardIds, [...LOOKS_CARD_IDS].sort());
  assert.ok(looks.cardIds.every((id) => id.startsWith("look-")));
  for (const other of PHOTO_SURVEYS.filter((survey) => survey !== looks)) {
    assert.ok(looks.cardIds.every((id) => !other.cardIds.includes(id)), `nenhuma carta em comum com ${other.id}`);
  }
  assert.equal(totalPairCount(looks), 66, "12 cartas: 66 duplas");

  // Sorteio de 12 em 12: só embaralha. Vale também com o gerador que o servidor usa.
  for (const generator of [seededRandomInt(91), (limit) => randomInt(limit)]) {
    const shown = drawCards(looks, generator);
    assert.deepEqual([...shown].sort(), looks.cardIds, "todas as cartas aparecem, uma vez cada");
    const groups = drawGroups(shown, looks.groupSize);
    assert.deepEqual(groups.map((group) => group.length), [2, 2, 2, 2, 2, 2]);
    const pickIds = groups.map((group) => group[1]);
    assert.equal(validateBracket(looks, shown, { pickIds, championId: "" }).ok, true);
    // Uma carta de outra pesquisa não entra numa resposta desta.
    const foreign = ["camiseta-onda", ...pickIds.slice(1)];
    assert.equal(validateBracket(looks, shown, { pickIds: foreign, championId: "" }).ok, false);
  }
  const view = publicPhotoSurvey(looks, new Date("2026-12-05T12:00:00Z"));
  assert.deepEqual([view.id, view.subject, view.question, view.note, view.drawSize, view.groupSize, view.screens, view.status], ["looks-01", "Looks", "Qual look você prefere?", "Fotos feitas com IA.", 12, 2, 6, "open"]);
  assert.deepEqual(view.cardIds, looks.cardIds);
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
  assert.deepEqual(validateBracket(SURVEY, shown, { pickIds, championId }), { ok: true, pickIds, championId, superIds: [], duelMs: [] });
  // Fora do duelo não há tempo de decisão: o que vier é ignorado (ICM 86).
  assert.deepEqual(validateBracket(SURVEY, shown, { pickIds, championId, duelMs: pickIds.map(() => 900) }).duelMs, []);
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
  assert.deepEqual(answer, { ok: true, pickIds, championId: "", superIds: [pickIds[0], pickIds[4]], duelMs: [] }, "sem campeã; superlikes na ordem dos duelos; sem tempo");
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
  const progress = surveyProgress(DUEL, [{ shownIds: shown, pickIds }], "open");
  assert.deepEqual(coreProgress(progress), { answeredRounds: 1, seenPairs: 8, totalPairs: 190, canContinue: true });
  assert.equal(progress.answeredDuels, 8, "os duelos que ela já fez");
  assert.ok(progress.remainingDuels >= 40 && progress.remainingDuels <= 90, `${progress.remainingDuels} duelos por fazer`);
});

// Duelo esperto (ICM 85, #371): as regras por índice estão testadas em
// duel-order.test.js; aqui, a ligação delas com as rodadas da pesquisa.

// O progresso sem os números da barra (answeredDuels e remainingDuels).
const coreProgress = ({ answeredRounds, seenPairs, totalPairs, canContinue }) => ({ answeredRounds, seenPairs, totalPairs, canContinue });

// Uma pessoa responde a pesquisa de duelo até o fim. `choose(a, b)` devolve a
// carta escolhida ou "" (pulou). Confere cada lote e o progresso.
function playDuels(survey, generator, choose) {
  const rounds = [];
  const played = new Set();
  let duels = 0;
  for (;;) {
    const shown = rounds.length === 0 ? drawCards(survey, generator) : drawDuels(survey, rounds, generator);
    if (!shown.length) break;
    assert.equal(shown.length % 2, 0, "em pares");
    assert.ok(shown.length <= survey.drawSize);
    assert.equal(new Set(shown).size, shown.length, "cada carta uma vez por lote");
    assert.ok(shown.every((id) => survey.cardIds.includes(id)));
    const groups = drawGroups(shown, 2);
    for (const [a, b] of groups) {
      assert.equal(played.has(pairKey(a, b)), false, `duelo repetido no lote ${rounds.length + 1}`);
      played.add(pairKey(a, b));
    }
    const pickIds = groups.map(([a, b]) => choose(a, b));
    assert.equal(validateBracket(survey, shown, { pickIds }).ok, true);
    duels += groups.length;
    rounds.push({ shownIds: shown, pickIds, championId: "", superIds: [] });
    const progress = surveyProgress(survey, rounds, "open");
    // Toda dupla que a pessoa já fez está resolvida. Enquanto há duelo, a
    // conta de resolvidas não passa do total menos uma; uma resposta que
    // contradiz as outras pode reabrir duplas deduzidas, nunca as feitas.
    assert.ok(progress.seenPairs >= Math.min(duels, progress.totalPairs - 1), `resolvidas ${progress.seenPairs}, feitas ${duels}`);
    assert.ok(progress.seenPairs <= progress.totalPairs);
    assert.equal(progress.canContinue, progress.seenPairs < progress.totalPairs, "o número só chega ao total quando não há mais duelo");
    assert.equal(progress.answeredDuels, duels);
    assert.equal(progress.remainingDuels > 0, progress.canContinue, "a estimativa é zero só no fim");
    assert.equal(surveyFinished(survey, rounds), !progress.canContinue);
    assert.ok(rounds.length <= totalPairCount(survey), "a pesquisa termina");
  }
  assert.deepEqual(surveyProgress(survey, rounds, "open"), { answeredRounds: rounds.length, seenPairs: totalPairCount(survey), totalPairs: totalPairCount(survey), canContinue: false, answeredDuels: duels, remainingDuels: 0 });
  return { rounds, duels };
}

test("duelo: a rodada nova só traz duplas que as respostas ainda não ordenam, cada carta uma vez", () => {
  for (const generator of [seededRandomInt(833), (limit) => randomInt(limit)]) {
    const first = drawCards(DUEL, generator);
    const rounds = [{ shownIds: first, pickIds: drawGroups(first, 2).map((group) => group[0]), championId: "", superIds: [] }];
    const copy = JSON.stringify(rounds);
    const shown = drawDuels(DUEL, rounds, generator);
    assert.equal(JSON.stringify(rounds), copy, "as rodadas não mudam");
    assert.equal(shown.length, 16);
    assert.equal(new Set(shown).size, 16);
    assert.ok(shown.every((id) => DUEL.cardIds.includes(id)));
    const state = duelState(DUEL, rounds);
    const index = (id) => DUEL.cardIds.indexOf(id);
    for (const [a, b] of drawGroups(shown, 2)) {
      assert.equal(state.direct[index(a)][index(b)], 0, `${a} x ${b} já foi visto`);
      assert.equal(state.above[index(a)][index(b)] + state.above[index(b)][index(a)], 0, `${a} x ${b} já tem ordem`);
    }
  }
  assert.throws(() => drawDuels(DUEL, [], () => 999), RangeError);
});

test("duelo: o que as respostas já ordenam não é perguntado, e conta como resolvido", () => {
  const [a, b, c, d] = DUEL.cardIds;
  // a venceu b, e b venceu c: a contra c já tem ordem.
  const rounds = [
    { shownIds: [a, b], pickIds: [a], championId: "", superIds: [] },
    { shownIds: [b, c], pickIds: [b], championId: "", superIds: [] },
  ];
  assert.equal(seenPairKeys(DUEL, rounds).size, 2, "a pessoa viu duas duplas");
  assert.deepEqual(coreProgress(surveyProgress(DUEL, rounds, "open")), { answeredRounds: 2, seenPairs: 3, totalPairs: 190, canContinue: true }, "e três estão resolvidas");
  assert.equal(surveyProgress(DUEL, rounds, "open").answeredDuels, 2);
  for (let seed = 1; seed <= 30; seed += 1) {
    const shown = drawDuels(DUEL, rounds, seededRandomInt(8500 + seed));
    for (const pair of drawGroups(shown, 2)) assert.notEqual(pairKey(...pair), pairKey(a, c), "a contra c não volta");
  }
  // Duelo pulado e rodada de antes do duelo: vistos, não voltam, e não ordenam mais nada.
  const skipped = [...rounds, { shownIds: [c, d], pickIds: [""], championId: "", superIds: [] }];
  assert.equal(surveyProgress(DUEL, skipped, "open").seenPairs, 4);
  const old = drawCards(SURVEY, seededRandomInt(851));
  const oldRound = { shownIds: old, pickIds: drawGroups(old, 4).map((group) => group[0]), championId: drawGroups(old, 4)[0][0] };
  assert.equal(surveyProgress(DUEL, [oldRound], "open").seenPairs, 30, "as 30 duplas da rodada de antes");
  assert.equal(duelState(DUEL, [oldRound]).wins.reduce((sum, value) => sum + value, 0), 0, "rodada de antes não entra na dedução");
  // Fora da janela não cabe rodada nova; sem rodada respondida, também não.
  assert.equal(surveyProgress(DUEL, rounds, "closed").canContinue, false);
  const empty = surveyProgress(DUEL, [], "open");
  assert.deepEqual(coreProgress(empty), { answeredRounds: 0, seenPairs: 0, totalPairs: 190, canContinue: false });
  assert.equal(empty.answeredDuels, 0);
  assert.ok(empty.remainingDuels >= 55 && empty.remainingDuels <= 95, `${empty.remainingDuels} duelos do começo ao fim`);
  assert.deepEqual(surveyProgress(DUEL, [], "open"), empty, "a estimativa não muda de uma chamada para outra");
  // Pesquisa de antes do duelo: sem os números da barra.
  assert.equal("remainingDuels" in surveyProgress(SURVEY, [], "open"), false);
  assert.equal(surveyFinished(DUEL, []), false);
  assert.equal(surveyFinished(DUEL, rounds), false);
});

test("duelo, simulação: quem responde de forma coerente termina com a ordem inteira em bem menos de 190 duelos", async () => {
  const { personalRanking } = await import("./photo-survey.js");
  for (const seed of [1, 2, 3, 4]) {
    const generator = seededRandomInt(8500 + seed);
    // O gosto da pessoa: uma ordem sorteada das 20 cartas.
    const taste = drawCards({ ...DUEL, drawSize: DUEL.cardIds.length }, generator);
    const rank = new Map(taste.map((id, index) => [id, index]));
    const { rounds, duels } = playDuels(DUEL, generator, (a, b) => (rank.get(a) < rank.get(b) ? a : b));
    assert.ok(duels <= 90, `${duels} duelos`);
    assert.ok(rounds.length <= 24, `${rounds.length} lotes`);
    const ranking = personalRanking(DUEL, rounds);
    // Da primeira à penúltima, na ordem do gosto: 19, 18, ... 1 ponto. A última não deixou ninguém para trás.
    assert.deepEqual(ranking.map((entry) => entry.cardId), taste.slice(0, 19));
    assert.deepEqual(ranking.map((entry) => entry.points), Array.from({ length: 19 }, (_value, index) => 19 - index));
    assert.equal(ranking.reduce((sum, entry) => sum + entry.screenWins, 0), duels, "os votos são os duelos vencidos");
  }
});

test("duelo, simulação: respostas ao acaso e duelos pulados terminam sem repetir duelo; a pesquisa de 16 cartas também", () => {
  for (const survey of [DUEL, photoSurveyById("roupas-demo-01")]) {
    const generator = seededRandomInt(8600 + survey.cardIds.length);
    const { duels } = playDuels(survey, generator, (a, b) => (generator(4) === 0 ? "" : generator(2) ? a : b));
    assert.ok(duels <= totalPairCount(survey), `${survey.id}: ${duels} duelos`);
  }
  // Quem pula tudo vê todas as duplas, como antes.
  const small = definePhotoSurvey({ id: "pequena", subject: "Teste", question: "Qual?", cardIds: ["a", "b", "c", "d", "e", "f"], drawSize: 6, groupSize: 2 });
  assert.equal(playDuels(small, seededRandomInt(861), () => "").duels, 15);
});

test("duelo: carta que saiu da pesquisa não entra na dedução nem no total", () => {
  const [a, b, c, gone] = DUEL.cardIds;
  const smaller = Object.freeze({ ...DUEL, cardIds: DUEL.cardIds.filter((id) => id !== gone) });
  // a venceu a que saiu, e a que saiu venceu c: sem ela, a e c seguem sem ordem.
  const rounds = [
    { shownIds: [a, gone], pickIds: [a], championId: "", superIds: [] },
    { shownIds: [gone, c], pickIds: [gone], championId: "", superIds: [] },
    { shownIds: [a, b], pickIds: [a], championId: "", superIds: [] },
  ];
  assert.deepEqual(coreProgress(surveyProgress(smaller, rounds, "open")), { answeredRounds: 3, seenPairs: 1, totalPairs: 171, canContinue: true });
  assert.equal(surveyProgress(smaller, rounds, "open").answeredDuels, 1);
  assert.equal(surveyProgress(DUEL, rounds, "open").seenPairs, 4, "com a carta, a contra c sai por dedução");
});

test("duelo: 1 ponto por carta deixada para trás, direto ou por dedução; a resposta direta vale mais; o pulado não pontua", async () => {
  const { personalRanking, sumRankings } = await import("./photo-survey.js");
  const survey = definePhotoSurvey({ id: "letras", subject: "Teste", question: "Qual?", cardIds: ["a", "b", "c", "d"], drawSize: 4, groupSize: 2 });
  const duel = (shownIds, pickIds, superIds = []) => ({ shownIds, pickIds, championId: "", superIds });
  const points = (rounds) => personalRanking(survey, rounds).map((entry) => [entry.cardId, entry.points, entry.screenWins, entry.superLikes]);
  // a venceu b e c venceu d: 1 ponto cada.
  const first = duel(["a", "b", "c", "d"], ["a", "c"]);
  assert.deepEqual(points([first]), [["a", 1, 1, 0], ["c", 1, 1, 0]]);
  // a venceu c: a deixa também d para trás, por dedução. Os votos seguem sendo os duelos vencidos.
  const second = duel(["a", "c", "b", "d"], ["a", ""]);
  assert.deepEqual(points([first, second]), [["a", 3, 2, 0], ["c", 1, 1, 0]]);
  // b e d pulado: nenhum ponto para as duas, mesmo quando b vence c depois e d sairia por dedução.
  const third = duel(["b", "c"], ["b"], ["b"]);
  assert.deepEqual(points([first, second, third]), [["b", 3, 1, 1], ["a", 3, 2, 0], ["c", 1, 1, 0]], "b: c por vitória e 2 do superlike; d não entra, a dupla foi pulada");
  // Resposta direta contra a dedução: d vence a num duelo. d fica com esse
  // ponto, e a perde o de d. c, que venceu d, passa a ter b para trás por
  // dedução (c, d, a, b); a contra c segue com a, que venceu o duelo.
  const upset = duel(["d", "a"], ["d"]);
  assert.deepEqual(points([first, second, upset]), [["a", 2, 2, 0], ["c", 2, 1, 0], ["d", 1, 1, 0]]);
  // Quem viu todas as duplas tem a conta de antes: 1 ponto por duelo vencido.
  const all = [duel(["a", "b", "c", "d"], ["a", "c"]), duel(["a", "c", "b", "d"], ["a", "b"]), duel(["a", "d", "b", "c"], ["a", "c"])];
  const withOrder = personalRanking(survey, all);
  const noOrder = personalRanking(survey, all.map(({ pickIds, championId, superIds }) => ({ pickIds, championId, superIds })));
  assert.deepEqual(withOrder, noOrder);
  assert.deepEqual(withOrder.map((entry) => [entry.cardId, entry.points]), [["a", 3], ["c", 2], ["b", 1]]);
  // Rodada de antes do duelo junto: os pontos dela seguem a regra dela, sem dedução entre as duas.
  const before = { shownIds: ["a", "b", "c", "d"], pickIds: ["d"], championId: "d" };
  assert.deepEqual(points([before, duel(["a", "b"], ["a"])]), [["d", 4, 1, 0], ["a", 1, 1, 0]]);
  // A soma de duas pessoas é a soma dos resultados de cada uma, não o resultado das rodadas juntas.
  const one = [duel(["a", "b"], ["a"])];
  const other = [duel(["b", "c"], ["b"])];
  assert.deepEqual(sumRankings(survey, [personalRanking(survey, one), personalRanking(survey, other)]).map((entry) => [entry.cardId, entry.points]), [["a", 1], ["b", 1]]);
  assert.deepEqual(personalRanking(survey, [...one, ...other]).map((entry) => [entry.cardId, entry.points]), [["a", 2], ["b", 1]], "de uma pessoa só, a dedução vale");
  assert.deepEqual(sumRankings(survey, [null, [{ cardId: "saiu", points: 3 }], personalRanking(survey, one)]).map((entry) => entry.cardId), ["a"]);
  assert.deepEqual(sumRankings(survey, undefined), []);
});

test("duelo no resultado geral: com a dedução, quem só fez duelos segue pondo 7 pontos", async () => {
  const { overallResult } = await import("./photo-survey.js");
  const survey = definePhotoSurvey({ id: "letras", subject: "Teste", question: "Qual?", cardIds: ["a", "b", "c", "d"], drawSize: 4, groupSize: 2 });
  const duel = (shownIds, pickIds, superIds = []) => ({ shownIds, pickIds, championId: "", superIds });
  const byCard = (result) => Object.fromEntries(result.ranking.map((entry) => [entry.cardId, entry.points]));
  // a, b, c, d por três duelos: a 3 (b direto, c e d por dedução), b 2, c 1 = 6 pontos, que viram 7.
  const chain = { rounds: [duel(["a", "b", "c", "d"], ["a", "c"]), duel(["b", "c"], ["b"])] };
  const pure = overallResult(survey, [chain, chain, chain, chain, chain]);
  assert.deepEqual([pure.people, pure.rankedPeople, pure.votes], [5, 5, 15]);
  assert.deepEqual(byCard(pure), { a: 17.5, b: 11.7, c: 5.8 }, "35 pontos de 5 pessoas");
  // Uma rodada de antes do duelo (aqui 4 pontos, da campeã d; peso 1) e um
  // duelo depois (1 ponto, peso 1/7): os pontos da pessoa são divididos por
  // 1 + 1/7. A rodada de antes não entra na dedução.
  const mixed = { rounds: [{ shownIds: ["a", "b", "c", "d"], pickIds: ["d"], championId: "d" }, duel(["a", "b"], ["a"])] };
  const result = overallResult(survey, [chain, chain, chain, chain, mixed]);
  assert.deepEqual([result.people, result.rankedPeople], [5, 5]);
  assert.deepEqual(byCard(result), { a: 14.9, b: 9.3, c: 4.7, d: 3.5 });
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
    ok: true, pickIds: [shown[1], ""], championId: "", superIds: [shown[1]], duelMs: [],
  });
  assert.deepEqual(validateDuels(shown, { pickIds: [shown[1], ""], duelMs: [800, 1200] }).duelMs, [800, 1200], "um tempo por duelo; a carta sem par não tem");
  assert.deepEqual(validateDuels(shown, { pickIds: [shown[1], ""], duelMs: [800, 1200, 50] }).duelMs, []);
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

// Tempo de decisão e motivo do duelo (ICM 86, #373, decisão 0015) -----------

test("tempo do duelo: um inteiro por duelo, arredondado e cortado em 10 minutos", async () => {
  const { DUEL_MS_MAX, validateDuels } = await import("./photo-survey.js");
  assert.equal(DUEL_MS_MAX, 600000);
  const shown = drawCards(DUEL, seededRandomInt(86));
  const groups = drawGroups(shown, 2);
  // Escolhe a primeira de cada duelo e pula o quarto: o pulo também tem tempo.
  const pickIds = groups.map((group, index) => (index === 3 ? "" : group[0]));
  const duelMs = [0, 1, 1499.4, 1499.5, 599999.6, 600000, 600001, 86400000];
  const answer = validateBracket(DUEL, shown, { pickIds, duelMs });
  assert.equal(answer.ok, true);
  assert.deepEqual(answer.duelMs, [0, 1, 1499, 1500, 600000, 600000, 600000, 600000]);
  assert.ok(answer.duelMs.every((value) => Number.isInteger(value) && value >= 0 && value <= DUEL_MS_MAX));
  assert.deepEqual(validateDuels(shown, { pickIds, duelMs }), answer);
  // O tempo não mexe no resto da resposta, e a lista de quem chamou não é alterada.
  const { duelMs: ignored, ...rest } = answer;
  const { duelMs: none, ...plain } = validateBracket(DUEL, shown, { pickIds });
  assert.deepEqual(rest, plain);
  assert.deepEqual(none, []);
  assert.deepEqual(duelMs, [0, 1, 1499.4, 1499.5, 599999.6, 600000, 600001, 86400000]);
  assert.notEqual(answer.duelMs, duelMs);
  // Menos zero vira zero, sem sinal: o banco guarda inteiro.
  assert.ok(Object.is(validateBracket(DUEL, shown, { pickIds, duelMs: [-0, 0.2, 0, 0, 0, 0, 0, 0] }).duelMs[0], 0));
  assert.ok(Object.is(validateBracket(DUEL, shown, { pickIds, duelMs: [-0, 0.2, 0, 0, 0, 0, 0, 0] }).duelMs[1], 0));
});

test("tempo do duelo: lista ausente, de outro tamanho ou com valor torto fica vazia e a resposta vale", () => {
  const shown = drawCards(DUEL, seededRandomInt(861));
  const groups = drawGroups(shown, 2);
  const pickIds = groups.map((group) => group[1]);
  const superIds = [pickIds[2]];
  const good = groups.map((_, index) => 700 + index);
  const expected = validateBracket(DUEL, shown, { pickIds, superIds });
  assert.deepEqual(expected.duelMs, []);
  const crooked = [
    undefined,
    null,
    [],
    good.slice(0, 7),
    [...good, 5],
    "12345678",
    { length: 8 },
    7,
    [...good.slice(0, 7), -1],
    [...good.slice(0, 7), -0.001],
    [...good.slice(0, 7), Number.NaN],
    [...good.slice(0, 7), Number.POSITIVE_INFINITY],
    [...good.slice(0, 7), "700"],
    [...good.slice(0, 7), null],
    [...good.slice(0, 7), undefined],
    [...good.slice(0, 7), [700]],
    [...good.slice(0, 7), true],
    [...good.slice(0, 7), 700n],
  ];
  for (const duelMs of crooked) {
    assert.deepEqual(validateBracket(DUEL, shown, { pickIds, superIds, duelMs }), expected, String(duelMs));
  }
  // Tempo bom não salva resposta forjada.
  assert.deepEqual(validateBracket(DUEL, shown, { pickIds: pickIds.slice(0, 7), duelMs: good.slice(0, 7) }), { ok: false, reason: "picks" });
  assert.deepEqual(validateBracket(DUEL, shown, { pickIds, superIds: [groups[0][0]], duelMs: good }), { ok: false, reason: "supers" });
});

test("motivos do lote: um por duelo, pelas rodadas respondidas antes; fora do duelo, lista vazia", async () => {
  const { duelGroups, duelReasons } = await import("./photo-survey.js");
  const letters = definePhotoSurvey({ id: "letras", subject: "Teste", question: "Qual?", cardIds: ["a", "b", "c", "d", "e", "f"], drawSize: 4, groupSize: 2 });
  const duel = (shownIds, pickIds, superIds = []) => ({ shownIds, pickIds, championId: "", superIds });
  // Primeiro lote: nada respondido, nenhum motivo.
  assert.deepEqual(duelReasons(letters, [], ["a", "b", "c", "d"]), ["", ""]);
  assert.deepEqual(duelReasons(letters, undefined, ["a", "b", "c", "d"]), ["", ""]);
  // a > b e b > c: a x c confirma uma dedução; d x e é duelo comum.
  const chain = [duel(["a", "b", "c", "d"], ["a", "c"]), duel(["b", "c"], ["b"])];
  assert.deepEqual(duelReasons(letters, chain, ["a", "c", "d", "e"]), ["proof", ""]);
  assert.deepEqual(duelReasons(letters, chain, ["c", "a"]), ["proof"], "o lado da carta não muda o motivo");
  // a > b, b > c, c > d, d > a: as respostas se cruzaram entre a e c e entre b e d.
  const cycle = [duel(["a", "b", "c", "d"], ["a", "c"]), duel(["b", "c", "d", "a"], ["b", "d"])];
  assert.deepEqual(duelReasons(letters, cycle, ["a", "c", "b", "d"]), ["tiebreak", "tiebreak"]);
  assert.deepEqual(duelReasons(letters, cycle, ["a", "c", "e", "f"]), ["tiebreak", ""]);
  // Dupla que a pessoa já respondeu não volta como duelo: sem motivo, mesmo com as respostas cruzadas nela.
  assert.deepEqual(duelReasons(letters, chain, ["a", "b", "c", "b"]), ["", ""]);
  assert.deepEqual(duelReasons(letters, cycle, ["a", "b", "d", "c", "a", "d"]), ["", "", ""]);
  // O superlike e o duelo pulado não criam motivo.
  assert.deepEqual(duelReasons(letters, [duel(["a", "b", "c", "d"], ["a", ""], ["a"])], ["a", "c", "b", "d"]), ["", ""]);
  // Carta sem par no fim não é duelo; carta que saiu da pesquisa fica sem motivo.
  assert.deepEqual(duelReasons(letters, chain, ["a", "c", "e"]), ["proof"]);
  assert.deepEqual(duelReasons(letters, chain, ["a", "saiu", "c", "a"]), ["", "proof"]);
  assert.deepEqual(duelReasons(letters, chain, []), []);
  assert.deepEqual(duelReasons(letters, chain, undefined), []);
  // Rodada de antes do duelo (telas de 4, com campeã) não ordena ninguém aqui.
  const before = { shownIds: ["a", "b", "c", "d"], pickIds: ["a"], championId: "a" };
  assert.deepEqual(duelReasons(letters, [before], ["a", "b", "c", "d"]), ["", ""]);
  // Pesquisa que não é de duelo: lista vazia, com ou sem rodadas.
  assert.deepEqual(duelReasons(SURVEY, [], drawCards(SURVEY, seededRandomInt(862))), []);
  assert.deepEqual(duelReasons({ ...letters, groupSize: 4 }, chain, ["a", "c", "d", "e"]), []);
  // Sempre um motivo por duelo do lote.
  assert.equal(duelReasons(letters, chain, ["a", "c", "d", "e"]).length, duelGroups(["a", "c", "d", "e"]).length);
});

test("motivos do lote: a pesquisa inteira leva só motivos conhecidos, e ler o motivo não muda o sorteio", async () => {
  const { duelReasons } = await import("./photo-survey.js");
  const rank = new Map(DUEL.cardIds.map((id, index) => [id, index]));
  // Uma pessoa joga a pesquisa inteira, com as rodadas e o sorteio só dela.
  // Com `read`, os motivos de cada lote são lidos entre um sorteio e o
  // seguinte, como o servidor faz ao entregar o lote.
  const play = (seed, choose, { read }) => {
    const generator = seededRandomInt(seed);
    const rounds = [];
    const lots = [];
    const counts = { "": 0, proof: 0, tiebreak: 0 };
    for (;;) {
      const shown = rounds.length === 0 ? drawCards(DUEL, generator) : drawDuels(DUEL, rounds, generator);
      if (!shown.length) return { counts, lots, rounds };
      lots.push([...shown]);
      const groups = drawGroups(shown, 2);
      if (read) {
        const reasons = duelReasons(DUEL, rounds, shown);
        assert.equal(reasons.length, groups.length);
        if (!rounds.length) assert.ok(reasons.every((reason) => reason === ""), "primeiro lote sem motivo");
        for (const reason of reasons) {
          assert.ok(reason in counts, reason);
          counts[reason] += 1;
        }
      }
      const pickIds = groups.map(([a, b]) => choose(a, b));
      rounds.push({ shownIds: shown, pickIds, championId: "", superIds: [] });
    }
  };
  // Quem responde sempre pelo mesmo gosto nunca vê tira-teima, e vê a prova.
  const taste = (a, b) => (rank.get(a) < rank.get(b) ? a : b);
  const coherent = play(8601, taste, { read: true });
  assert.equal(coherent.counts.tiebreak, 0);
  assert.ok(coherent.counts.proof > 0 && coherent.counts[""] > 0, JSON.stringify(coherent.counts));
  // A mesma pessoa, com a mesma semente, sem ninguém ler os motivos: os mesmos
  // lotes, na mesma ordem, e as mesmas rodadas. Ler o motivo não muda o
  // sorteio nem mexe nas rodadas que recebe.
  const unread = play(8601, taste, { read: false });
  assert.ok(coherent.lots.length > 1);
  assert.deepEqual(coherent.lots, unread.lots);
  assert.deepEqual(coherent.rounds, unread.rounds);
  // O mesmo com quem se contradiz (escolhe pela posição na tela, lote sim, lote não).
  const flip = () => {
    let turn = 0;
    return (a, b) => ((turn++ >> 3) % 2 ? a : b);
  };
  const crossed = play(8602, flip(), { read: true });
  const crossedUnread = play(8602, flip(), { read: false });
  assert.ok(crossed.counts.tiebreak + crossed.counts.proof > 0, JSON.stringify(crossed.counts));
  assert.deepEqual(crossed.lots, crossedUnread.lots);
  assert.deepEqual(crossed.rounds, crossedUnread.rounds);
});

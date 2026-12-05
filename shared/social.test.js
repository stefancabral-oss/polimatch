import assert from "node:assert/strict";
import test from "node:test";
import { drawCards, drawGroups, personalRanking, validateBracket } from "./photo-survey.js";
import {
  CREATED_SURVEY_MAX_PHOTOS,
  FEED_HOURS_PER_DOUBLING,
  INSIGHTS_PEOPLE_BLOCK,
  MILESTONES,
  SUGGESTION_SHOWN_MAX,
  buildFeed,
  createdPhotoSurvey,
  createdSurveyDrawSize,
  creatorInsights,
  feedScore,
  insightsSummary,
  nextMilestone,
  normalizeSearch,
  orderFollowing,
  reachedMilestones,
  sniffImageType,
  validateCreatedSurvey,
  validateSuggestionTap,
} from "./social.js";

const uuid = (index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const photos = (count) => Array.from({ length: count }, (_, index) => uuid(index + 1));
const NOW = new Date("2026-12-02T12:00:00.000Z");
const hoursAgo = (hours) => new Date(NOW.getTime() - hours * 3600 * 1000).toISOString();

test("o tipo da foto sai dos primeiros bytes", () => {
  assert.equal(sniffImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), "image/png");
  assert.equal(sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  assert.equal(sniffImageType(new TextEncoder().encode("GIF89a.......")), null);
  assert.equal(sniffImageType(new TextEncoder().encode("<svg xmlns=")), null);
  assert.equal(sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WAVE")), null);
  assert.equal(sniffImageType(Uint8Array.from([0xff, 0xd8])), null);
  assert.equal(sniffImageType(null), null);
});

test("pesquisa criada: título de 1 a 80 e de 4 a 20 fotos sem repetir", () => {
  assert.deepEqual(validateCreatedSurvey({ title: "  Qual   look? ", photoIds: photos(4) }), { ok: true, value: { title: "Qual look?", photoIds: photos(4) } });
  assert.deepEqual(validateCreatedSurvey({ title: "x", photoIds: photos(4).map((id) => id.toUpperCase()) }).value.photoIds, photos(4));
  assert.equal(validateCreatedSurvey({ title: "a".repeat(80), photoIds: photos(20) }).ok, true);
  for (const [input, reason] of [
    [{ title: "", photoIds: photos(4) }, "title"],
    [{ title: "   ", photoIds: photos(4) }, "title"],
    [{ title: "a".repeat(81), photoIds: photos(4) }, "title"],
    [{ title: "linha\nnova", photoIds: photos(4) }, "title"],
    [{ title: 3, photoIds: photos(4) }, "title"],
    [{ title: "ok", photoIds: photos(3) }, "photo-count"],
    [{ title: "ok", photoIds: photos(CREATED_SURVEY_MAX_PHOTOS + 1) }, "photo-count"],
    [{ title: "ok", photoIds: [...photos(3), uuid(1)] }, "photos"],
    [{ title: "ok", photoIds: [...photos(3), "nao-e-uuid"] }, "photos"],
    [{ title: "ok", photoIds: "x" }, "photos"],
    [{}, "title"],
  ]) {
    assert.deepEqual(validateCreatedSurvey(input), { ok: false, reason }, JSON.stringify(input));
  }
});

test("o sorteio da criada é o total arredondado para baixo a número par, em duelos de 2", () => {
  assert.deepEqual([4, 5, 7, 8, 11, 12, 19, 20].map(createdSurveyDrawSize), [4, 4, 6, 8, 10, 12, 18, 20]);
  for (let count = 4; count <= 20; count += 1) {
    const survey = createdPhotoSurvey({ id: uuid(99), title: "Qual?", photoIds: photos(count) });
    assert.equal(survey.groupSize, 2);
    assert.equal(survey.drawSize, createdSurveyDrawSize(count));
    assert.equal(survey.question, "Qual?");
    assert.deepEqual([...survey.cardIds], [...photos(count)].sort());
    // O sorteio e a validação são os do site.
    let seed = count;
    const shown = drawCards(survey, (limit) => (seed += 7) % limit);
    assert.equal(shown.length, survey.drawSize);
    const picks = drawGroups(shown, 2).map((group) => group[0]);
    assert.equal(validateBracket(survey, shown, { pickIds: picks, superIds: [picks.at(-1)] }).ok, true);
  }
});

test("nota do feed: mais nova sobe; cada vez que as respostas de 24 h dobram vale 6 horas", () => {
  assert.equal(feedScore({ createdAt: hoursAgo(10) }, NOW), 10);
  assert.equal(feedScore({ createdAt: hoursAgo(10), responses24h: 1 }, NOW), 10 - FEED_HOURS_PER_DOUBLING);
  assert.equal(feedScore({ createdAt: hoursAgo(10), responses24h: 3 }, NOW), 10 - 2 * FEED_HOURS_PER_DOUBLING);
  assert.equal(feedScore({ createdAt: new Date(NOW.getTime() + 3600e3).toISOString() }, NOW), 0, "relógio adiantado não passa na frente");
  const ordered = orderFollowing([
    { id: "a", createdAt: hoursAgo(1), responses24h: 0 },
    { id: "b", createdAt: hoursAgo(10), responses24h: 7 },
    { id: "c", createdAt: hoursAgo(5), responses24h: 0 },
    { id: "d", createdAt: hoursAgo(5), responses24h: 0 },
    { id: "e", createdAt: hoursAgo(30), responses24h: 1 },
  ], NOW);
  // b: 10 - 18 = -8; a: 1; c e d: 5 (empate, id); e: 24.
  assert.deepEqual(ordered.map((survey) => survey.id), ["b", "a", "c", "d", "e"]);
});

const followingList = (count) => Array.from({ length: count }, (_, index) => ({ id: `f${index + 1}`, createdAt: hoursAgo(index + 1), responses24h: 0 }));
const named = (prefix, count) => Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index + 1}` }));
const labels = (items) => items.map((item) => (item.kind === "caughtUp" ? "--" : item.survey.id));

test("feed: seguidos, uma indicação a cada 4, um patrocinado a cada 8, em dia e as indicações", () => {
  const feed = buildFeed({ following: followingList(9), suggested: named("s", 4), sponsored: named("p", 3), now: NOW });
  assert.deepEqual(labels(feed), [
    "f1", "f2", "f3", "f4", "s1", "f5", "f6", "f7", "f8", "s2", "p1", "f9",
    "--", "s3", "s4",
  ]);
  assert.deepEqual([...new Set(feed.map((item) => item.kind))], ["following", "suggested", "sponsored", "caughtUp"]);
});

test("feed: sem quem seguir, em dia no topo e as indicações com patrocinado a cada 8", () => {
  const feed = buildFeed({ following: [], suggested: named("s", 17), sponsored: named("p", 2), now: NOW });
  assert.deepEqual(labels(feed), ["--", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "p1", "s9", "s10", "s11", "s12", "s13", "s14", "s15", "s16", "p2", "s17"]);
});

test("feed curto: o primeiro patrocinado vai no fim; cada item aparece uma vez", () => {
  assert.deepEqual(labels(buildFeed({ following: followingList(2), suggested: named("s", 1), sponsored: named("p", 2), now: NOW })), ["f1", "f2", "--", "s1", "p1"]);
  assert.deepEqual(labels(buildFeed({ now: NOW })), ["--"]);
  const long = buildFeed({ following: followingList(40), suggested: named("s", 3), sponsored: named("p", 2), now: NOW });
  const ids = long.filter((item) => item.kind !== "caughtUp").map((item) => item.survey.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(long.filter((item) => item.kind === "sponsored").length, 2);
  assert.equal(long.filter((item) => item.kind === "suggested").length, 3);
});

test("insights: pessoas e rodadas sempre; ranking somado só em blocos de 5 pessoas", () => {
  const survey = createdPhotoSurvey({ id: uuid(50), title: "Qual?", photoIds: photos(8) });
  const [a, b, c, d, e, f, g, h] = survey.cardIds;
  let clock = 0;
  const round = (pickIds, championId) => ({ respondedAt: ++clock, pickIds, championId });
  const person = (...rounds) => ({ first: rounds[0].respondedAt, rounds });
  const people = [
    person(round([a, e], a), round([b, f], b)),
    person(round([a, f], f)),
    person(round([c, e], c)),
    person(round([a, g], a)),
    person(round([d, h], h), round([a, e], e)),
    person(round([b, h], b)),
    person(round([c, g], g)),
  ];
  assert.deepEqual(insightsSummary(survey, people.slice(0, 4)), { people: 4, rounds: 5, rankedPeople: 0, ranking: [] });
  const summary = insightsSummary(survey, people);
  assert.equal(INSIGHTS_PEOPLE_BLOCK, 5);
  assert.deepEqual([summary.people, summary.rounds, summary.rankedPeople], [7, 9, 5]);
  assert.equal(summary.ranking[0].cardId, a);
  assert.deepEqual(Object.keys(summary).sort(), ["people", "rankedPeople", "ranking", "rounds"]);
  for (const entry of summary.ranking) assert.deepEqual(Object.keys(entry), ["cardId", "points", "finalWins", "screenWins", "superLikes"]);
  assert.deepEqual(insightsSummary(survey, []), { people: 0, rounds: 0, rankedPeople: 0, ranking: [] });

  // O bloco congela quando fecha: uma rodada nova de quem já está no ranking
  // muda a contagem de rodadas e não muda o ranking.
  const later = people.map((entry) => ({ ...entry, rounds: [...entry.rounds] }));
  later[1].rounds.push(round([h, g], h), round([h, f], h));
  const again = insightsSummary(survey, later);
  assert.equal(again.rounds, summary.rounds + 2);
  assert.deepEqual(again.ranking, summary.ranking);
  // Rodada da 5ª pessoa respondida depois da primeira dela também fica de fora.
  assert.deepEqual(summary.ranking, personalRanking(survey, [...people.slice(0, 4).flatMap((entry) => entry.rounds), people[4].rounds[0]]));
});

test("busca: o que um nome de perfil aceita, sem @", () => {
  assert.equal(normalizeSearch(" @Ana_1 "), "ana_1");
  assert.equal(normalizeSearch("a"), "a");
  for (const bad of ["", "   ", "ana%", "a b", "x".repeat(21), "ána", undefined, 7]) assert.equal(normalizeSearch(bad), null, String(bad));
});

test("insights: quem só pulou não entra no bloco de 5; quem pula e depois escolhe entra pela primeira escolha (ICM 83)", () => {
  const survey = createdPhotoSurvey({ id: uuid(51), title: "Qual?", photoIds: photos(8) });
  const [a, b, c, d] = survey.cardIds;
  let clock = 0;
  const duel = (pickIds) => ({ respondedAt: ++clock, pickIds, championId: "", superIds: [] });
  const person = (...rounds) => ({ first: rounds[0].respondedAt, rounds });
  const skipped = () => person(duel(["", "", "", ""]));
  // Quatro que só pularam e uma que escolheu: sem ranking, com as contagens.
  const lonely = [skipped(), skipped(), person(duel([a, "", "", ""])), skipped(), skipped()];
  assert.deepEqual(insightsSummary(survey, lonely), { people: 5, rounds: 5, rankedPeople: 0, ranking: [] });
  // Quem pulou tudo na primeira rodada e escolheu na segunda entra pela segunda.
  clock = 0;
  const late = person(duel(["", "", "", ""]));
  const others = [person(duel([a, "", "", ""])), person(duel([b, "", "", ""])), person(duel([a, "", "", ""])), person(duel([c, "", "", ""]))];
  assert.equal(insightsSummary(survey, [late, ...others]).rankedPeople, 0, "quatro escolheram, uma só pulou");
  late.rounds.push(duel([d, "", "", ""]));
  const closed = insightsSummary(survey, [late, ...others]);
  assert.deepEqual([closed.people, closed.rounds, closed.rankedPeople], [5, 6, 5]);
  assert.deepEqual(closed.ranking.map(({ cardId, points }) => [cardId, points]), [[a, 2], [b, 1], [c, 1], [d, 1]]);
  // O bloco fecha na primeira escolha da quinta pessoa: rodada depois disso não muda o ranking.
  others[0].rounds.push(duel([b, "", "", ""]));
  assert.deepEqual(insightsSummary(survey, [late, ...others]).ranking, closed.ranking);
});

test("toque em sugestão (ICM 87): de onde saiu, para onde foi, o que havia na faixa e a posição tocada", () => {
  const site = "politica-2026-01";
  const created = uuid(7);
  const shown = [created, "famosos-01", "roupas-demo-01"];
  const tap = { fromSurveyId: site, toSurveyId: "famosos-01", shownIds: shown, position: 1 };
  assert.deepEqual(validateSuggestionTap(tap), { ok: true, value: tap });
  // O que volta é só o contrato, numa lista nova: campo a mais não passa.
  const checked = validateSuggestionTap({ ...tap, playerId: "x", extra: 1 });
  assert.deepEqual(Object.keys(checked.value).sort(), ["fromSurveyId", "position", "shownIds", "toSurveyId"]);
  assert.notEqual(checked.value.shownIds, shown);
  // De uma criada para uma do site, e para outra criada; a primeira e a última posição.
  assert.equal(validateSuggestionTap({ fromSurveyId: created, toSurveyId: site, shownIds: [site], position: 0 }).ok, true);
  assert.equal(validateSuggestionTap({ fromSurveyId: site, toSurveyId: created, shownIds: shown, position: 0 }).ok, true);
  assert.equal(validateSuggestionTap({ ...tap, toSurveyId: "roupas-demo-01", position: 2 }).ok, true);
  const full = Array.from({ length: SUGGESTION_SHOWN_MAX }, (_, index) => uuid(index + 100));
  assert.equal(validateSuggestionTap({ fromSurveyId: site, toSurveyId: full.at(-1), shownIds: full, position: SUGGESTION_SHOWN_MAX - 1 }).ok, true);

  for (const [change, reason] of [
    [{ fromSurveyId: undefined }, "from"],
    [{ fromSurveyId: 7 }, "from"],
    [{ fromSurveyId: "" }, "from"],
    [{ fromSurveyId: "Politica 2026" }, "from"],
    [{ fromSurveyId: "a".repeat(65) }, "from"],
    [{ fromSurveyId: "ABCDEF00-0000-4000-8000-000000000001" }, "from"],
    [{ toSurveyId: null }, "to"],
    [{ toSurveyId: "../famosos-01" }, "to"],
    [{ toSurveyId: site }, "to"],
    [{ shownIds: "famosos-01" }, "shown"],
    [{ shownIds: [] }, "shown"],
    [{ shownIds: [...full, "famosos-01"], position: SUGGESTION_SHOWN_MAX }, "shown"],
    [{ shownIds: ["famosos-01", "famosos-01"], position: 0 }, "shown"],
    [{ shownIds: ["famosos-01", 3], position: 0 }, "shown"],
    [{ shownIds: ["famosos-01", "com espaço"], position: 0 }, "shown"],
    [{ shownIds: ["famosos-01", site], position: 0 }, "shown"],
    [{ position: 0 }, "position"],
    [{ position: 3 }, "position"],
    [{ position: -1 }, "position"],
    [{ position: 1.5 }, "position"],
    [{ position: "1" }, "position"],
    [{ position: undefined }, "position"],
    [{ toSurveyId: "politica-2026-02" }, "position"],
  ]) {
    assert.deepEqual(validateSuggestionTap({ ...tap, ...change }), { ok: false, reason }, JSON.stringify(change));
  }
  for (const bad of [undefined, null, "texto", 7, []]) assert.deepEqual(validateSuggestionTap(bad), { ok: false, reason: "from" }, String(bad));
});

test("marcos (ICM 90): 5, 10, 25, 50, 100, 250, 500 e 1.000; o próximo, e nada depois do último", () => {
  assert.deepEqual([...MILESTONES], [5, 10, 25, 50, 100, 250, 500, 1000]);
  assert.equal(Object.isFrozen(MILESTONES), true);
  for (const [people, next] of [[0, 5], [4, 5], [5, 10], [9, 10], [10, 25], [24, 25], [25, 50], [99, 100], [100, 250], [499, 500], [500, 1000], [999, 1000]]) {
    assert.equal(nextMilestone(people), next, String(people));
  }
  for (const people of [1000, 1001, 50000]) assert.equal(nextMilestone(people), null, String(people));
  for (const bad of [undefined, null, NaN, -3, "7"]) assert.equal(nextMilestone(bad), 5, String(bad));
});

test("marcos alcançados (ICM 90): cada um com a hora do aviso que completou o número", () => {
  const times = (count) => Array.from({ length: count }, (_, index) => `t${index + 1}`);
  assert.deepEqual(reachedMilestones([]), []);
  assert.deepEqual(reachedMilestones(times(4)), [], "com 4 pessoas ainda não há marco");
  assert.deepEqual(reachedMilestones(times(5)), [{ count: 5, at: "t5" }]);
  assert.deepEqual(reachedMilestones(times(9)), [{ count: 5, at: "t5" }]);
  assert.deepEqual(reachedMilestones(times(27)), [{ count: 5, at: "t5" }, { count: 10, at: "t10" }, { count: 25, at: "t25" }]);
  assert.deepEqual(reachedMilestones(times(1200)).map((mark) => mark.count), [...MILESTONES]);
  assert.equal(reachedMilestones(times(1200)).at(-1).at, "t1000");
  for (const bad of [undefined, null, "texto", 7]) assert.deepEqual(reachedMilestones(bad), [], String(bad));
});

test("insights de quem criou (ICM 90): os de sempre, mais últimas 24 horas, vindos da faixa e o próximo marco", () => {
  const survey = createdPhotoSurvey({ id: uuid(52), title: "Qual?", photoIds: photos(8) });
  const [a, b] = survey.cardIds;
  const now = NOW.getTime();
  const hour = 3600 * 1000;
  const person = (first, ...later) => ({ first, rounds: [first, ...later].map((respondedAt) => ({ respondedAt, pickIds: [a, b], championId: a })) });
  const people = [
    person(now - 72 * hour, now - hour), // voltou hoje, mas a primeira resposta é de três dias atrás
    person(now - 30 * hour),
    person(now - 24 * hour), // exatamente 24 horas: fora
    person(now - 24 * hour + 1), // um instante depois: dentro
    person(now - 2 * hour),
    person(now - 60 * 1000),
  ];
  const base = insightsSummary(survey, people);
  const full = creatorInsights(survey, people, { now: NOW, fromSuggestions: 2 });
  assert.deepEqual(Object.keys(full), ["people", "rounds", "rankedPeople", "ranking", "last24h", "fromSuggestions", "nextMilestone"]);
  // O que já existia sai igual: os campos novos não mexem na conta de antes.
  assert.deepEqual({ people: full.people, rounds: full.rounds, rankedPeople: full.rankedPeople, ranking: full.ranking }, base);
  assert.deepEqual([full.people, full.rounds, full.last24h, full.fromSuggestions, full.nextMilestone], [6, 7, 3, 2, 10]);
  // O instante em ms vale o mesmo que o Date.
  assert.deepEqual(creatorInsights(survey, people, { now, fromSuggestions: 2 }), full);
  // Sem ninguém: tudo zero e o primeiro marco.
  assert.deepEqual(creatorInsights(survey, [], { now: NOW }), { people: 0, rounds: 0, rankedPeople: 0, ranking: [], last24h: 0, fromSuggestions: 0, nextMilestone: 5 });
  // Sem a hora, ninguém entra nas 24 horas; contagem torta da faixa vira zero.
  assert.equal(creatorInsights(survey, people).last24h, 0);
  for (const bad of [-1, 1.5, "3", null, NaN]) assert.equal(creatorInsights(survey, people, { now: NOW, fromSuggestions: bad }).fromSuggestions, 0, String(bad));
  // Depois de 1.000 pessoas não há próximo marco.
  const crowd = Array.from({ length: 1000 }, (_, index) => person(now - 48 * hour - index));
  assert.equal(creatorInsights(survey, crowd, { now: NOW }).nextMilestone, null);
  // As três contagens são números: nenhuma carrega pessoa nem escolha.
  for (const field of ["last24h", "fromSuggestions"]) assert.equal(Number.isInteger(full[field]), true, field);
});

test("superlike por foto (ICM 90): só das pessoas e das rodadas que entram na ordem; fora do bloco de 5 e depois do corte não aparece", () => {
  const survey = createdPhotoSurvey({ id: uuid(53), title: "Qual?", photoIds: photos(8) });
  const [a, b, c, d, e, f] = survey.cardIds;
  let clock = 0;
  const round = (pickIds, superIds = []) => ({ respondedAt: ++clock, pickIds, championId: "", superIds });
  const person = (...rounds) => ({ first: rounds[0].respondedAt, rounds });
  const supers = (summary) => Object.fromEntries(summary.ranking.filter((row) => row.superLikes > 0).map((row) => [row.cardId, row.superLikes]));
  const people = [
    person(round([a, c], [a])),
    person(round([a, d], [a])),
    person(round([b, c], [c])),
    person(round([a, e])),
  ];
  // Quatro pessoas, três superlikes dados: sem ordem e sem superlike nenhum.
  const four = creatorInsights(survey, people, { now: clock });
  assert.deepEqual([four.rankedPeople, four.ranking], [0, []]);
  assert.equal(JSON.stringify(four).includes("superLikes"), false);
  // A quinta fecha o bloco: os superlikes das cinco, até a primeira escolha da quinta.
  people.push(person(round([b, f], [b])));
  const five = creatorInsights(survey, people, { now: clock });
  assert.equal(five.rankedPeople, 5);
  assert.deepEqual(supers(five), { [a]: 2, [b]: 1, [c]: 1 });
  // Superlike de quem já está no bloco, dado depois do corte: não entra.
  people[0].rounds.push(round([d, e], [d]));
  // A sexta à nona pessoa, com superlike: fora do bloco até a décima chegar.
  for (let index = 0; index < 4; index += 1) people.push(person(round([e, f], [e])));
  const nine = creatorInsights(survey, people, { now: clock });
  assert.equal(nine.people, 9);
  assert.equal(nine.rankedPeople, 5);
  assert.deepEqual(nine.ranking, five.ranking, "entre um bloco e outro a ordem e os superlikes não mudam");
  // A décima fecha o segundo bloco: agora entram os das dez, até o corte novo.
  people.push(person(round([a, f], [f])));
  const ten = creatorInsights(survey, people, { now: clock });
  assert.equal(ten.rankedPeople, 10);
  assert.deepEqual(supers(ten), { [a]: 2, [b]: 1, [c]: 1, [d]: 1, [e]: 4, [f]: 1 });
  // Superlike numa foto que a pessoa não escolheu não conta (a regra de personalRanking).
  const loose = [0, 1, 2, 3, 4].map(() => person(round([a, c], [b])));
  assert.deepEqual(supers(creatorInsights(survey, loose, { now: clock })), {});
});

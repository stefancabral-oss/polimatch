import { duelOrder, duelReason, hasPendingDuels, nextDuels, remainingDuels } from "./duel-order.js";

// Regras da pesquisa por foto (ICM 68, #324). Funções puras, usadas pelo
// servidor e pela tela: definição das pesquisas, sorteio, telas, validação
// da chave e rodadas. Nada aqui lê relógio, banco ou rede.

// Duelo (ICM 83, #367, decisão 0012). Desde 04/12/2026 toda pesquisa mostra
// duas cartas por tela: a pessoa toca na que prefere, pula o duelo ou dá
// superlike. Não há final. Uma rodada é um lote de duelos entre cartas
// diferentes, registrado de uma vez. As rodadas de antes (4 cartas por tela e
// final) continuam valendo como foram gravadas: o formato de cada rodada sai
// dos próprios dados dela (`roundGroupSize`).
export const DUEL_GROUP_SIZE = 2;
// O superlike vale o voto do duelo mais este bônus: 3 pontos ao todo.
export const SUPER_LIKE_BONUS = 2;
// Os pontos que cada pessoa põe no resultado geral: os de uma rodada de antes
// (1 a cada uma das quatro vencedoras de tela e 3 à campeã).
export const PERSON_POINTS = 7;

export const isDuelSurvey = (survey) => survey?.groupSize === DUEL_GROUP_SIZE;

// `note` é opcional: uma linha que a entrada da pesquisa mostra abaixo da pergunta.
// `people` é opcional e diz se as cartas são pessoas: a tela usa isso para
// perguntar "quem" ou "qual" (ICM 74, #348).
export function definePhotoSurvey({ id, subject, question, note = "", people = false, cardIds, drawSize, groupSize, opensAt = null, closesAt = null }) {
  if (!subject || !question) throw new Error(`pesquisa ${id}: falta o assunto ou a pergunta`);
  if (typeof note !== "string") throw new Error(`pesquisa ${id}: a observação precisa ser texto`);
  if (typeof people !== "boolean") throw new Error(`pesquisa ${id}: "people" precisa ser verdadeiro ou falso`);
  const cards = Object.freeze([...cardIds].sort());
  if (new Set(cards).size !== cards.length) throw new Error(`pesquisa ${id}: carta repetida`);
  if (drawSize > cards.length || drawSize % groupSize !== 0) {
    throw new Error(`pesquisa ${id}: sorteio de ${drawSize} não fecha em telas de ${groupSize}`);
  }
  return Object.freeze({ id, subject, question, note, people, cardIds: cards, drawSize, groupSize, opensAt, closesAt });
}

// As 20 cartas "Políticos 2026", todas com a mesma moldura
// (app/public/chromas/politicos). Cada jogador recebe 16 por sorteio.
const POLITICS_CARD_IDS = Object.freeze([
  "andre-janones", "bruno-zambelli", "cabo-gilberto-silva", "carlos-bolsonaro", "deltan-dallagnol",
  "erika-hilton", "fernando-haddad", "geraldo-alckmin", "guilherme-boulos", "guilherme-derrite",
  "gustavo-gayer", "jeffrey-chiquini", "joao-campos", "lindbergh-farias", "lucas-pavanato",
  "marina-silva", "nikolas-ferreira", "samia-bonfim", "sergio-moro", "simone-tebet",
]);

// As 16 peças da demonstração de roupas (ICM 73, #345), criadas pelo PoliMatch
// e todas no mesmo padrão de carta (app/public/chromas/roupas). O sorteio é
// de 16: todo mundo vê todas, só a ordem muda.
const CLOTHES_CARD_IDS = Object.freeze([
  "camiseta-onda", "camiseta-sol", "camiseta-raio", "camiseta-cacto", "camiseta-planeta", "camiseta-olho",
  "camiseta-chama", "camiseta-montanha", "camiseta-pipa", "camiseta-flor", "camiseta-xadrez", "camiseta-sem-pressa",
  "moletom-estrela", "moletom-arco", "moletom-folha", "moletom-lua",
]);

// As 20 cartas de famosos e influenciadores (ICM 74, #348), todas no mesmo
// padrão de carta (app/public/chromas/famosos), com foto de licença livre e o
// crédito na carta. Cada pessoa recebe 16 por sorteio, como na política.
const CELEBRITY_CARD_IDS = Object.freeze([
  "anitta", "ivete-sangalo", "ludmilla", "luisa-sonza", "xuxa",
  "tata-werneck", "ana-maria-braga", "juliette", "bruna-marquezine", "iza",
  "pabllo-vittar", "gusttavo-lima", "rodrigo-santoro", "alok", "selton-mello",
  "whindersson-nunes", "felipe-neto", "casimiro", "wagner-moura", "gil-do-vigor",
]);

// As duas pesquisas novas do ICM 78 (#357), com as listas que o Stefan
// validou em 26/11/2026 e fechou em 02/12/2026. Todas as cartas são de foto,
// na moldura das de famosos do estágio 74, mas com borda e fundo coloridos,
// diferentes de carta para carta (app/public/chromas/listas-78). O código
// leva o prefixo da pesquisa ("p26-" e "f26-") porque várias dessas pessoas
// já têm carta, com outro desenho, nas pesquisas de antes: o código da carta
// é único entre todas as pesquisas.
// Em ordem alfabética do nome.
const POLITICS_2026_CARD_IDS = Object.freeze([
  "p26-andre-do-prado", "p26-andre-fernandes", "p26-augusto-cury", "p26-cleitinho", "p26-erika-hilton",
  "p26-fernando-haddad", "p26-flavio-bolsonaro", "p26-geraldo-alckmin", "p26-guilherme-derrite", "p26-jair-bolsonaro",
  "p26-jeronimo-rodrigues", "p26-lula", "p26-marilia-campos", "p26-nikolas-ferreira", "p26-ronaldo-caiado",
  "p26-rui-costa", "p26-samia-bomfim", "p26-sergio-moro", "p26-tabata-amaral", "p26-tarcisio-de-freitas",
]);

// As cinco primeiras usam as mesmas fotos das cartas do estágio 74, refeitas
// na moldura colorida; as outras quinze são pessoas novas.
const CELEBRITY_2026_CARD_IDS = Object.freeze([
  "f26-anitta", "f26-ivete-sangalo", "f26-luisa-sonza", "f26-gusttavo-lima", "f26-alok",
  "f26-maisa", "f26-fatima-bernardes", "f26-caetano-veloso", "f26-gilberto-gil", "f26-zeze-di-camargo",
  "f26-leonardo", "f26-ratinho", "f26-ana-castela", "f26-mc-mirella", "f26-amado-batista",
  "f26-virginia-fonseca", "f26-larissa-manoela", "f26-marina-ruy-barbosa", "f26-wesley-safadao", "f26-paolla-oliveira",
]);

// As 12 cartas da pesquisa de looks (ICM 91, #378), na ordem em que as fotos
// chegaram em 05/12/2026. Cada carta é a foto inteira, sem moldura e sem nome
// desenhado (app/public/chromas/looks): o nome da carta é o da roupa e só
// aparece no texto da tela. O sorteio é de 12: todo mundo vê todas.
export const LOOKS_CARD_IDS = Object.freeze([
  "look-noiva", "look-longo-preto", "look-couro-preto", "look-conjunto-vinho", "look-jaqueta-marrom", "look-cargo",
  "look-couro-e-bege", "look-treino", "look-longo-verde", "look-casaco-e-botas", "look-casaco-e-calca", "look-franjas",
]);

// A ordem é a da capa: a primeira pesquisa aberta sem resposta fica em destaque.
export const PHOTO_SURVEYS = Object.freeze([
  definePhotoSurvey({
    id: "politica-2026-01",
    subject: "Política",
    question: "Quem você prefere?",
    cardIds: POLITICS_CARD_IDS,
    drawSize: 16,
    groupSize: DUEL_GROUP_SIZE,
    people: true,
  }),
  // Segunda pergunta sobre as mesmas cartas (ICM 70, #334). Sorteio e resposta
  // são por pesquisa: responder uma não responde a outra.
  // Encerrada à meia-noite de 08/12/2026 em Brasília, a pedido do Stefan em
  // 07/12/2026, para o resultado geral (ICM 82, #362) aparecer no ar. Fechada,
  // ela sai das listas de pesquisas abertas e mostra o resultado final.
  definePhotoSurvey({
    id: "politica-2026-02",
    subject: "Política",
    question: "Em quem você confia mais?",
    cardIds: POLITICS_CARD_IDS,
    drawSize: 16,
    groupSize: DUEL_GROUP_SIZE,
    people: true,
    closesAt: "2026-12-08T03:00:00.000Z",
  }),
  // Famosos e influenciadores (ICM 74, #348). Vem depois das de política e
  // antes da de roupas na ordem da capa.
  definePhotoSurvey({
    id: "famosos-01",
    subject: "Famosos",
    question: "De quem você é mais fã?",
    note: "Fotos de licença livre.",
    cardIds: CELEBRITY_CARD_IDS,
    drawSize: 16,
    groupSize: DUEL_GROUP_SIZE,
    people: true,
  }),
  // Demonstração de roupas (ICM 73, #345). Vem depois das de política e da de
  // famosos na ordem da capa.
  definePhotoSurvey({
    id: "roupas-demo-01",
    subject: "Roupas",
    question: "Qual você usaria?",
    note: "Peças de demonstração, desenhadas com IA pelo PoliMatch.",
    cardIds: CLOTHES_CARD_IDS,
    drawSize: 16,
    groupSize: DUEL_GROUP_SIZE,
  }),
  // As duas novas (ICM 78, #357) entram no fim da ordem: as quatro de antes
  // ficam onde estavam. O assunto leva o ano para separar estas das
  // pesquisas de Política e de Famosos que já existem, e a pergunta é outra,
  // porque cada pesquisa tem pergunta própria; com o assunto, a entrada da
  // de Política mostra as próprias cartas de foto, e não as da lista de
  // entrada das pesquisas "Política".
  definePhotoSurvey({
    id: "politica-2026-03",
    subject: "Política 2026",
    question: "De quem você gosta mais?",
    note: "Fotos de licença livre.",
    cardIds: POLITICS_2026_CARD_IDS,
    drawSize: 16,
    groupSize: DUEL_GROUP_SIZE,
    people: true,
  }),
  definePhotoSurvey({
    id: "famosos-02",
    subject: "Famosos 2026",
    question: "Quem você mais curte?",
    note: "Fotos de licença livre.",
    cardIds: CELEBRITY_2026_CARD_IDS,
    drawSize: 16,
    groupSize: DUEL_GROUP_SIZE,
    people: true,
  }),
  // Looks (ICM 91, #378): 12 fotos enviadas pelo Stefan em 05/12/2026. Entra
  // no fim da ordem, como as do estágio 78. Não tem `people`: a carta é a
  // roupa, não a pessoa. A observação diz que as fotos são feitas com IA: é o
  // que 11 dos 12 arquivos declaram nas credenciais de conteúdo que trazem
  // embutidas, e o 12º é da mesma série (CREDITS.md, "Cartas de looks").
  definePhotoSurvey({
    id: "looks-01",
    subject: "Looks",
    question: "Qual look você prefere?",
    note: "Fotos feitas com IA.",
    cardIds: LOOKS_CARD_IDS,
    drawSize: 12,
    groupSize: DUEL_GROUP_SIZE,
  }),
]);

export function photoSurveyById(id, surveys = PHOTO_SURVEYS) {
  return surveys.find((survey) => survey.id === id) || null;
}

// `opensAt` é inclusivo e `closesAt` exclusivo, como na edição diária.
export function photoSurveyStatus(survey, now) {
  const instant = now instanceof Date ? now.getTime() : Number.NaN;
  if (!Number.isFinite(instant)) throw new TypeError("instante inválido");
  if (survey.opensAt && instant < Date.parse(survey.opensAt)) return "scheduled";
  if (survey.closesAt && instant >= Date.parse(survey.closesAt)) return "closed";
  return "open";
}

// `people` não sai daqui: a tela lê esse campo da definição que ela mesma importa.
export function publicPhotoSurvey(survey, now) {
  return {
    id: survey.id,
    subject: survey.subject,
    question: survey.question,
    note: survey.note ?? "",
    cardIds: [...survey.cardIds],
    drawSize: survey.drawSize,
    groupSize: survey.groupSize,
    screens: survey.drawSize / survey.groupSize,
    opensAt: survey.opensAt,
    closesAt: survey.closesAt,
    status: photoSurveyStatus(survey, now),
  };
}

// Fisher–Yates parcial: cada carta tem a mesma chance de entrar e de ocupar
// cada posição. `randomInt(n)` devolve um inteiro em [0, n).
export function drawCards(survey, randomInt) {
  const deck = [...survey.cardIds];
  for (let index = 0; index < survey.drawSize; index += 1) {
    const remaining = deck.length - index;
    const offset = randomInt(remaining);
    if (!Number.isInteger(offset) || offset < 0 || offset >= remaining) {
      throw new RangeError("randomInt devolveu valor fora do intervalo");
    }
    [deck[index], deck[index + offset]] = [deck[index + offset], deck[index]];
  }
  return deck.slice(0, survey.drawSize);
}

export function drawGroups(shownIds, groupSize) {
  const groups = [];
  for (let start = 0; start < shownIds.length; start += groupSize) {
    groups.push(shownIds.slice(start, start + groupSize));
  }
  return groups;
}

/** Os duelos de um sorteio: as cartas em pares, na ordem. Carta sem par no fim não entra. */
export function duelGroups(shownIds) {
  return drawGroups(Array.isArray(shownIds) ? shownIds : [], DUEL_GROUP_SIZE).filter((group) => group.length === DUEL_GROUP_SIZE);
}

const isCardIdList = (value, length) => Array.isArray(value)
  && value.length === length
  && value.every((id) => typeof id === "string" && id !== "")
  && new Set(value).size === length;

// Tempo de decisão de cada duelo (ICM 86, #373, decisão 0015). É dado
// declarado pelo aplicativo: só é guardado. Não muda ponto, ordem, prova nem
// os próximos duelos, e não aparece em nenhuma leitura pública.
/** O teto do tempo de um duelo, em milissegundos: 10 minutos. */
export const DUEL_MS_MAX = 600000;

// `duelMs` conferido contra o lote: um tempo por duelo, em milissegundos
// inteiros, de 0 a DUEL_MS_MAX. Lista ausente, de outro tamanho ou com valor
// que não é número finito e não negativo: tempo vazio. A resposta vale do
// mesmo jeito (o aplicativo de antes não manda tempo).
function duelTimes(duelMs, duels) {
  if (!Array.isArray(duelMs) || duelMs.length !== duels) return [];
  if (duelMs.some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0)) return [];
  return duelMs.map((value) => Math.max(0, Math.min(DUEL_MS_MAX, Math.round(value))));
}

// A chave é conferida contra o sorteio gravado (`shownIds`), não contra o
// conjunto atual: uma carta retirada depois não invalida quem já a recebeu.
// Numa pesquisa de duelo vale validateDuels. Fora do duelo não há tempo:
// `duelMs` volta sempre vazio.
export function validateBracket(survey, shownIds, { pickIds, championId, superIds, duelMs } = {}) {
  if (isDuelSurvey(survey)) return validateDuels(shownIds, { pickIds, championId, superIds, duelMs });
  if (!isCardIdList(shownIds, survey.drawSize)) return { ok: false, reason: "shown" };
  const groups = drawGroups(shownIds, survey.groupSize);
  if (!isCardIdList(pickIds, groups.length)) return { ok: false, reason: "picks" };
  if (pickIds.some((id, index) => !groups[index].includes(id))) return { ok: false, reason: "pick-outside-group" };
  if (typeof championId !== "string" || !pickIds.includes(championId)) return { ok: false, reason: "champion" };
  return { ok: true, pickIds: [...pickIds], championId, superIds: [], duelMs: [] };
}

// A resposta de uma rodada de duelos (ICM 83, #367). `pickIds` tem uma
// entrada por duelo, na ordem do sorteio: a carta escolhida, ou "" no duelo
// pulado. `superIds` são as escolhidas com superlike. Não há campeã: o que
// volta é sempre `championId: ""`. O sorteio pode ser mais curto que
// `drawSize` (as últimas rodadas só trazem duelos novos) e, numa pesquisa
// criada antes do duelo, ter outro tamanho: vale o que foi gravado, em pares
// (num sorteio de número ímpar, a última carta fica sem par e não entra).
// Um aplicativo de antes do duelo manda uma campeã: ela conta como superlike.
// `duelMs` é o tempo de cada duelo, alinhado a `pickIds` (ICM 86): volta
// arredondado e cortado em DUEL_MS_MAX, ou vazio quando não veio ou veio
// torto. Tempo torto nunca recusa a resposta.
export function validateDuels(shownIds, { pickIds, championId, superIds, duelMs } = {}) {
  const shownOk = Array.isArray(shownIds) && shownIds.length >= DUEL_GROUP_SIZE && isCardIdList(shownIds, shownIds.length);
  if (!shownOk) return { ok: false, reason: "shown" };
  const groups = duelGroups(shownIds);
  if (!Array.isArray(pickIds) || pickIds.length !== groups.length || pickIds.some((id) => typeof id !== "string")) {
    return { ok: false, reason: "picks" };
  }
  if (pickIds.some((id, index) => id !== "" && !groups[index].includes(id))) return { ok: false, reason: "pick-outside-group" };
  if (championId !== undefined && championId !== null && typeof championId !== "string") return { ok: false, reason: "champion" };
  if (championId && !pickIds.includes(championId)) return { ok: false, reason: "champion" };
  const supers = superIds === undefined || superIds === null ? [] : superIds;
  if (!isCardIdList(supers, Array.isArray(supers) ? supers.length : -1) || supers.some((id) => !pickIds.includes(id))) {
    return { ok: false, reason: "supers" };
  }
  const marked = new Set(championId ? [...supers, championId] : supers);
  // Na ordem dos duelos: duas respostas iguais ficam gravadas iguais.
  return {
    ok: true,
    pickIds: [...pickIds],
    championId: "",
    superIds: pickIds.filter((id) => marked.has(id)),
    duelMs: duelTimes(duelMs, groups.length),
  };
}

// Rodadas (ICM 75, #350). Uma pessoa pode jogar rodadas novas da mesma
// pesquisa enquanto houver confronto que ela ainda não viu. Confronto é uma
// dupla de cartas que apareceu junta numa tela de uma rodada respondida: uma
// das telas de voto ou a final. Não importa qual das duas foi escolhida.

// A dupla não tem ordem: (a, b) e (b, a) dão a mesma chave. Os códigos das
// cartas são slugs, sem "|".
export function pairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function addPairs(keys, cards, current) {
  const present = cards.filter((id) => current.has(id));
  for (let left = 0; left < present.length; left += 1) {
    for (let right = left + 1; right < present.length; right += 1) {
      if (present[left] !== present[right]) keys.add(pairKey(present[left], present[right]));
    }
  }
}

// As telas de antes do duelo tinham quatro cartas.
export const LEGACY_GROUP_SIZE = 4;

// Quantas cartas por tela teve uma rodada gravada. Sai dos dados dela: uma
// escolha por tela, então é o total de cartas dividido pelo de escolhas (4 nas
// rodadas de antes do duelo, 2 nas de duelo). Quando a conta não fecha, a
// última tela era incompleta: com campeã (`championId`), a rodada é de antes
// do duelo, com telas de quatro; sem campeã, é de duelos, com uma carta sem
// par no fim. Fora disso, vale o formato atual da pesquisa.
export function roundGroupSize(survey, shownIds, pickIds, championId = "") {
  const shown = Array.isArray(shownIds) ? shownIds.length : 0;
  const picks = Array.isArray(pickIds) ? pickIds.length : 0;
  if (!picks) return survey.groupSize;
  if (shown % picks === 0 && shown / picks >= DUEL_GROUP_SIZE) return shown / picks;
  if (championId && Math.ceil(shown / LEGACY_GROUP_SIZE) === picks) return LEGACY_GROUP_SIZE;
  if (Math.floor(shown / DUEL_GROUP_SIZE) === picks) return DUEL_GROUP_SIZE;
  if (Math.ceil(shown / LEGACY_GROUP_SIZE) === picks) return LEGACY_GROUP_SIZE;
  return survey.groupSize;
}

// As duplas que uma rodada respondida mostrou: as de dentro de cada tela de
// voto e, nas rodadas com final (as de antes do duelo), as da final, entre as
// escolhidas. Duelo pulado também foi visto. Dupla com carta que saiu da
// pesquisa não entra. Devolve um Set de chaves.
export function roundPairKeys(survey, shownIds, pickIds, championId = "") {
  const current = new Set(survey.cardIds);
  const keys = new Set();
  const size = roundGroupSize(survey, shownIds, pickIds, championId);
  for (const group of drawGroups(Array.isArray(shownIds) ? shownIds : [], size)) addPairs(keys, group, current);
  if (size > DUEL_GROUP_SIZE) addPairs(keys, Array.isArray(pickIds) ? pickIds : [], current);
  return keys;
}

// `rounds` são as rodadas respondidas, cada uma com `shownIds` e `pickIds`.
// Rodada com sorteio e sem resposta não entra nesta lista.
export function seenPairKeys(survey, rounds) {
  const keys = new Set();
  for (const round of rounds) {
    for (const key of roundPairKeys(survey, round.shownIds, round.pickIds, round.championId)) keys.add(key);
  }
  return keys;
}

// Todas as duplas das cartas atuais: 190 com 20 cartas, 120 com 16.
export function totalPairCount(survey) {
  return (survey.cardIds.length * (survey.cardIds.length - 1)) / 2;
}

// Duelo esperto (ICM 85, #371, decisão 0014). A ordem que as respostas de uma
// pessoa já dão sai de shared/duel-order.js. Aqui as rodadas dela viram a
// entrada daquelas regras.

// A rodada é de duelos: sem campeã e com o sorteio gravado em pares.
function isDuelRound(survey, round) {
  return !round?.championId
    && Array.isArray(round?.shownIds)
    && Array.isArray(round?.pickIds)
    && round.pickIds.length > 0
    && roundGroupSize(survey, round.shownIds, round.pickIds, "") === DUEL_GROUP_SIZE;
}

// Quantos duelos cabem num lote: o sorteio da pesquisa, em pares. Um sorteio
// de número ímpar (pesquisa criada antes do duelo) deixa a carta sem par fora.
const duelLot = (survey) => Math.max(1, Math.floor(survey.drawSize / DUEL_GROUP_SIZE));

/**
 * O que os duelos da pessoa dizem sobre as cartas atuais da pesquisa (ver
 * duelOrder). As rodadas de antes do duelo entram só como duplas já vistas:
 * não são perguntadas de novo, seguem pontuando pela regra delas e só ganham
 * ordem aqui se os duelos a derem por dedução.
 * Os índices são os de `survey.cardIds`.
 */
export function duelState(survey, rounds) {
  const index = new Map(survey.cardIds.map((id, position) => [id, position]));
  const duels = [];
  const seen = [];
  for (const round of Array.isArray(rounds) ? rounds : []) {
    if (isDuelRound(survey, round)) {
      duelGroups(round.shownIds).forEach(([first, second], duel) => {
        if (!index.has(first) || !index.has(second)) return;
        const pick = round.pickIds[duel];
        duels.push([index.get(first), index.get(second), pick === first || pick === second ? index.get(pick) : -1]);
      });
    } else {
      for (const key of roundPairKeys(survey, round?.shownIds, round?.pickIds, round?.championId)) {
        const [first, second] = key.split("|");
        seen.push([index.get(first), index.get(second)]);
      }
    }
  }
  return duelOrder(survey.cardIds.length, duels, seen);
}

/**
 * Por que cada duelo de um lote apareceu (ICM 86, #373, decisão 0015): um
 * motivo por duelo de `shownIds`, na ordem (ver duelReason). `rounds` são as
 * rodadas respondidas antes do lote. Os motivos saem delas a cada leitura,
 * não são gravados: o lote reaberto leva os mesmos. Dupla com carta que saiu
 * da pesquisa fica sem motivo. Em pesquisa que não é de duelo, lista vazia.
 */
export function duelReasons(survey, rounds, shownIds) {
  if (!isDuelSurvey(survey)) return [];
  const index = new Map(survey.cardIds.map((id, position) => [id, position]));
  const state = duelState(survey, rounds);
  return duelGroups(shownIds).map(([first, second]) => (
    index.has(first) && index.has(second) ? duelReason(state, index.get(first), index.get(second)) : ""
  ));
}

/**
 * A pesquisa terminou para a pessoa. No duelo: todas as duplas têm ordem e
 * não há carta por provar. Nas pesquisas de antes do duelo: ela viu todas as
 * duplas.
 */
export function surveyFinished(survey, rounds) {
  const list = Array.isArray(rounds) ? rounds : [];
  if (!list.length) return false;
  if (isDuelSurvey(survey)) return !hasPendingDuels(duelState(survey, list));
  return seenPairKeys(survey, list).size >= totalPairCount(survey);
}

// O que a pessoa já resolveu e se ainda cabe rodada nova. `status` é o da
// janela da pesquisa. Quem chama precisa conferir, à parte, se há rodada com
// sorteio e sem resposta: uma rodada só começa depois de a anterior ser
// respondida.
// No duelo (ICM 85) `seenPairs` conta as duplas resolvidas: as que a pessoa
// viu e as que as respostas dela já ordenam por dedução. Enquanto houver
// duelo a fazer (dupla sem ordem ou carta por provar), o número fica abaixo
// do total: a barra da tela só enche no fim, e um aplicativo de antes, que
// compara os dois números, continua pedindo a rodada seguinte.
// `answeredDuels` são as duplas que ela já viu e `remainingDuels` a
// estimativa de quantos duelos faltam (ver remainingDuels): é com os dois que
// a tela desenha a barra. A estimativa é zero só quando não há mais duelo.
export function surveyProgress(survey, rounds, status) {
  const totalPairs = totalPairCount(survey);
  if (isDuelSurvey(survey)) {
    const state = duelState(survey, rounds);
    const left = remainingDuels(state, duelLot(survey));
    return {
      answeredRounds: rounds.length,
      seenPairs: left ? Math.min(state.settled, totalPairs - 1) : state.settled,
      totalPairs,
      canContinue: rounds.length > 0 && left > 0 && status === "open",
      answeredDuels: state.faced,
      remainingDuels: left,
    };
  }
  const seenPairs = seenPairKeys(survey, rounds).size;
  return {
    answeredRounds: rounds.length,
    seenPairs,
    totalPairs,
    canContinue: rounds.length > 0 && seenPairs < totalPairs && status === "open",
  };
}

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

// Uma montagem. Cada tela recebe, a cada passo, a carta livre que traz mais
// duplas novas para ela. Quando nenhuma carta traz dupla nova (é o caso da
// tela ainda vazia) e cabem duas, entra uma dupla ainda não vista de cartas
// livres, se existir: por isso a primeira tela começa sempre por uma dupla
// nova enquanto houver alguma. Empate é decidido pelo sorteio.
// As cartas são tratadas pelo índice em `cardIds`; `fresh[a][b]` diz se a
// dupla ainda não foi vista.
function assembleRound(survey, fresh, randomInt) {
  const free = survey.cardIds.map((_id, index) => index);
  const take = (card) => free.splice(free.indexOf(card), 1)[0];
  const pick = (list) => list[checkedRandom(randomInt, list.length)];
  const freshPairsAmongFree = () => {
    const pairs = [];
    for (let left = 0; left < free.length; left += 1) {
      for (let right = left + 1; right < free.length; right += 1) {
        if (fresh[free[left]][free[right]]) pairs.push([free[left], free[right]]);
      }
    }
    return pairs;
  };
  const groups = [];
  let covered = 0;
  for (let screen = 0; screen < survey.drawSize / survey.groupSize; screen += 1) {
    const group = [];
    while (group.length < survey.groupSize) {
      let best = -1;
      let tied = [];
      for (const card of free) {
        const gain = group.reduce((sum, member) => sum + (fresh[card][member] ? 1 : 0), 0);
        if (gain > best) { best = gain; tied = [card]; } else if (gain === best) tied.push(card);
      }
      if (best === 0 && survey.groupSize - group.length >= 2) {
        const pairs = freshPairsAmongFree();
        if (pairs.length) {
          const [first, second] = pick(pairs);
          group.push(take(first), take(second));
          covered += 1;
          continue;
        }
      }
      group.push(take(pick(tied)));
      covered += best;
    }
    groups.push(group);
  }
  return { groups, covered };
}

const ROUND_ATTEMPTS = 12;

/**
 * Rodada nova de duelos (ICM 85, #371): os próximos duelos da pessoa, pelo
 * que as respostas dela já dizem. Primeiro as duplas ainda sem ordem, das
 * cartas de situação parecida; as vagas que sobram, e o lote inteiro com a
 * ordem fechada, vão para os duelos de prova.
 * Cada carta no máximo uma vez, até `drawSize / 2` duelos, e nenhum duelo se
 * repete. `rounds` são as rodadas respondidas. Devolve as cartas na ordem das
 * telas, em pares; lista vazia quando a pesquisa terminou para a pessoa.
 */
export function drawDuels(survey, rounds, randomInt) {
  const state = duelState(survey, rounds);
  return nextDuels(state, duelLot(survey), randomInt).flat().map((card) => survey.cardIds[card]);
}

// Sorteio de uma rodada nova (da segunda em diante) nas pesquisas de antes do
// duelo, com telas de quatro. Numa pesquisa de duelo vale drawDuels.
// `seenKeys` são as chaves das duplas que a pessoa já viu. Devolve `drawSize`
// cartas na ordem das telas, como `drawCards`. Enquanto houver dupla não
// vista, a rodada traz pelo menos uma dentro de uma tela de voto: a primeira
// tela de cada montagem começa por uma. Entre algumas montagens fica a que
// cobre mais duplas novas; a ordem das telas e das cartas em cada tela é
// embaralhada no fim. Sem dupla por ver, vale o sorteio simples.
export function drawRound(survey, seenKeys, randomInt) {
  const seen = seenKeys instanceof Set ? seenKeys : new Set(seenKeys);
  const cards = survey.cardIds;
  const fresh = cards.map((a) => cards.map((b) => a !== b && !seen.has(pairKey(a, b))));
  if (!fresh.some((row) => row.includes(true))) return drawCards(survey, randomInt);
  let best = null;
  for (let attempt = 0; attempt < ROUND_ATTEMPTS; attempt += 1) {
    const candidate = assembleRound(survey, fresh, randomInt);
    if (!best || candidate.covered > best.covered) best = candidate;
  }
  return shuffled(best.groups.map((group) => shuffled(group, randomInt)), randomInt).flat().map((card) => cards[card]);
}

// Resultado da pessoa (ICM 76, #354, decisão 0008). Numa rodada de antes do
// duelo, a campeã da final ganha 3 pontos e cada vencedora de tela (as cartas
// de `pickIds`) ganha 1; a campeã ganha os dois.
// Nas rodadas de duelos (ICM 85, #371) a carta ganha 1 ponto por carta que a
// pessoa deixou atrás dela: as que ela venceu num duelo e as que ficam atrás
// por dedução (venceu B, e B venceu C). A resposta direta vale mais que a
// dedução, e duelo pulado ("" em `pickIds`) não dá ponto a nenhuma das duas.
// Cada superlike soma mais SUPER_LIKE_BONUS. Para quem viu todas as duplas, é
// a conta de antes: 1 ponto por duelo vencido, 3 com superlike.
// Rodada de duelos que chega sem o sorteio (`shownIds`) não tem como entrar
// na dedução: vale 1 ponto por duelo vencido.
// Ordem: pontos, vitórias na final, superlikes, vitórias em tela, ordem das
// cartas na pesquisa. Só entram cartas atuais da pesquisa com ao menos 1
// ponto. `rounds` são as rodadas respondidas de UMA pessoa, cada uma com
// `shownIds`, `pickIds`, `championId` e, nas de duelo, `superIds`.
export function personalRanking(survey, rounds) {
  const list = Array.isArray(rounds) ? rounds : [];
  const position = new Map(survey.cardIds.map((id, index) => [id, index]));
  const scores = new Map();
  const score = (id) => {
    if (!scores.has(id)) scores.set(id, { cardId: id, points: 0, finalWins: 0, screenWins: 0, superLikes: 0 });
    return scores.get(id);
  };
  let deduced = false;
  for (const round of list) {
    const duels = isDuelRound(survey, round);
    deduced = deduced || duels;
    const picks = Array.isArray(round?.pickIds) ? [...new Set(round.pickIds)] : [];
    for (const id of picks) {
      if (!position.has(id)) continue;
      const entry = score(id);
      // No duelo, o ponto de cada vitória sai da ordem deduzida, abaixo.
      if (!duels) entry.points += 1;
      entry.screenWins += 1;
    }
    if (position.has(round?.championId) && picks.includes(round.championId)) {
      const entry = score(round.championId);
      entry.points += 3;
      entry.finalWins += 1;
    }
    for (const id of Array.isArray(round?.superIds) ? new Set(round.superIds) : []) {
      if (!position.has(id) || !picks.includes(id)) continue;
      const entry = score(id);
      entry.points += SUPER_LIKE_BONUS;
      entry.superLikes += 1;
    }
  }
  if (deduced) {
    const state = duelState(survey, list);
    survey.cardIds.forEach((id, index) => {
      if (state.down[index] > 0) score(id).points += state.down[index];
    });
  }
  return [...scores.values()].filter((entry) => entry.points > 0).sort(compareRanking(position));
}

// A ordem de um ranking de pontos: pontos, vitórias na final, superlikes,
// vitórias em tela, ordem das cartas na pesquisa.
const compareRanking = (position) => (left, right) => right.points - left.points
  || right.finalWins - left.finalWins
  || right.superLikes - left.superLikes
  || right.screenWins - left.screenWins
  || position.get(left.cardId) - position.get(right.cardId);

/**
 * A soma dos resultados de várias pessoas, carta a carta, na ordem de
 * personalRanking. `rankings` é uma lista de resultados de personalRanking,
 * um por pessoa. A dedução é de cada pessoa: por isso a soma é dos
 * resultados, e não o resultado das rodadas de todo mundo juntas.
 */
export function sumRankings(survey, rankings) {
  const position = new Map(survey.cardIds.map((id, index) => [id, index]));
  const totals = new Map();
  for (const ranking of Array.isArray(rankings) ? rankings : []) {
    for (const entry of Array.isArray(ranking) ? ranking : []) {
      if (!position.has(entry?.cardId)) continue;
      if (!totals.has(entry.cardId)) totals.set(entry.cardId, { cardId: entry.cardId, points: 0, finalWins: 0, screenWins: 0, superLikes: 0 });
      const total = totals.get(entry.cardId);
      total.points += entry.points;
      total.finalWins += entry.finalWins;
      total.screenWins += entry.screenWins;
      total.superLikes += entry.superLikes;
    }
  }
  return [...totals.values()].sort(compareRanking(position));
}

// Resultado geral (ICM 82, #362): a soma de todas as pessoas, só para a
// pesquisa fechada. Quem chama confere o fechamento; aqui só a conta.
//
// - Uma pessoa, um peso (decisão 0007, escolha 3): os pontos de cada pessoa
//   (os de personalRanking) são divididos pelo peso dela. Cada rodada de antes
//   do duelo pesa 1: ela dá 7 pontos (1 a cada uma das quatro vencedoras de
//   tela e 3 à campeã), então quem só tem dessas põe 7 pontos no total, jogue
//   uma rodada ou dez. As rodadas de duelo (ICM 83, #367) dão um número de
//   pontos que varia com o que a pessoa pulou, com os superlikes e com o que
//   as respostas dela já ordenam por dedução (ICM 85, #371): juntas,
//   pesam os pontos delas divididos por PERSON_POINTS (7), e assim também
//   põem 7 pontos no total. Quem só pulou não tem ponto para repartir: conta
//   em `people` (quem respondeu) e fica fora dos blocos de 5. A ordem é por
//   esses pontos.
// - Votos: cada toque numa carta, nas telas e na final, como no resultado da
//   pessoa (vitórias em tela mais vitórias na final), somados sem peso. Por
//   isso uma carta pode ter mais votos e ficar abaixo de outra.
// - Piso (como os insights do ICM 80): só entram pessoas em blocos de 5, pela
//   ordem da primeira resposta, e só quem escolheu ao menos uma carta. Com
//   menos de 5, o ranking sai vazio. Assim o geral nunca é a escolha de uma
//   pessoa só.
// - Empate: pontos, votos, vitórias na final, ordem das cartas na pesquisa.
//
// `people`: as pessoas que responderam, na ordem da primeira resposta, cada
// uma com `rounds` (as rodadas respondidas, com `pickIds` e `championId`).
// Devolve `people` (quantas responderam), `rankedPeople` (quantas entram),
// `votes` (os votos de quem entra) e `ranking` ({ cardId, points, votes }),
// com os pontos arredondados a uma casa.
export const OVERALL_PEOPLE_BLOCK = 5;
const POINTS_EPSILON = 1e-9;

/**
 * A rodada tem ao menos uma escolha que pontua. Um lote de duelos todo pulado
 * não tem: quem só pulou não entra nos blocos de 5 do geral nem dos insights,
 * senão a soma poderia ser a escolha de menos de 5 pessoas.
 */
export function roundHasChoice(survey, round) {
  return Array.isArray(round?.pickIds) && round.pickIds.some((id) => survey.cardIds.includes(id));
}

export function overallResult(survey, people) {
  const answered = Array.isArray(people) ? people.filter((person) => Array.isArray(person?.rounds) && person.rounds.length > 0) : [];
  // Os blocos de 5 são de quem escolheu ao menos uma carta (ICM 83, #367).
  const list = answered.filter((person) => person.rounds.some((round) => roundHasChoice(survey, round)));
  const rankedPeople = Math.floor(list.length / OVERALL_PEOPLE_BLOCK) * OVERALL_PEOPLE_BLOCK;
  const position = new Map(survey.cardIds.map((id, index) => [id, index]));
  const totals = new Map();
  let votes = 0;
  for (const person of list.slice(0, rankedPeople)) {
    // Rodada de antes do duelo é a que tem campeã. Os pontos dos duelos são
    // o que sobra do resultado da pessoa tirando os dessas rodadas: a
    // dedução (ICM 85) é feita uma vez, sobre todas as rodadas dela.
    const before = person.rounds.filter((round) => round?.championId);
    const personal = personalRanking(survey, person.rounds);
    const total = (ranking) => ranking.reduce((sum, entry) => sum + entry.points, 0);
    const duelPoints = total(personal) - total(personalRanking(survey, before));
    const weight = before.length + duelPoints / PERSON_POINTS;
    for (const entry of weight > 0 ? personal : []) {
      const total = totals.get(entry.cardId) || { cardId: entry.cardId, points: 0, votes: 0, finalWins: 0 };
      total.points += entry.points / weight;
      total.votes += entry.screenWins + entry.finalWins;
      total.finalWins += entry.finalWins;
      totals.set(entry.cardId, total);
      votes += entry.screenWins + entry.finalWins;
    }
  }
  // A ordem segue os pontos que aparecem (uma casa decimal): dois números
  // iguais na tela desempatam por votos.
  const ranking = [...totals.values()]
    .map((total) => ({ ...total, points: Math.round(total.points * 10) / 10 }))
    .sort((left, right) => (Math.abs(right.points - left.points) > POINTS_EPSILON ? right.points - left.points : 0)
      || right.votes - left.votes
      || right.finalWins - left.finalWins
      || position.get(left.cardId) - position.get(right.cardId))
    .map(({ cardId, points, votes: cardVotes }) => ({ cardId, points, votes: cardVotes }));
  return { people: answered.length, rankedPeople, votes, ranking };
}

import { cityKey } from "../../shared/city-search.js";
import { citiesOfState } from "../../shared/municipios.js";
import {
  againstCurrent,
  firstChoiceCrossing,
  firstChoiceGroups,
  lotScreens,
  lotTotals,
  median,
  personRanking,
  surveyReading,
} from "../../shared/panel-analysis.js";
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { STATES } from "../../shared/registration.js";
import { createdPhotoSurvey, isUuid } from "../../shared/social.js";
import { editorialDateKey } from "./daily-session.js";
import { registrationIsCurrent } from "./registration-store.js";

// Painel interno dos dados (ICM 89, #381, decisão 0018). Só lê: a única
// gravação é o registro de acesso, uma linha por leitura. Nenhuma leitura
// devolve e-mail (que o banco nem guarda), o código gerado a partir do CPF
// nem o identificador da conta Google: as consultas não selecionam essas
// colunas.
//
// A pessoa é o jogador ativo mais os jogadores incorporados a ele na entrada
// com Google, como no resultado e nos insights; em cada rodada vale a
// resposta mais antiga. Por pessoa, com nome, só quem está em dia (aceite
// atual e cidade, `registrationIsCurrent`). Quem não está em dia entra nos
// totais e nunca aparece com nome nem identificador; nos recortes somados e
// no perfil dos grupos só entra quando há 5 ou mais não em dia com o mesmo
// valor na pesquisa (`SMALL_CUT_MIN`, em shared/panel-analysis.js), e a
// cidade dela nunca entra.

export const PANEL_MIGRATION_ID = "2026-12-05-panel-v1";
/** Pessoas por página da lista. */
export const PANEL_PEOPLE_PAGE = 50;
/** Registros de acesso que a leitura devolve. */
export const PANEL_ACCESS_PAGE = 100;
/** Dias do movimento, contando hoje. */
export const PANEL_DAYS = 14;
/** Toques em sugestão que a tela de uma pessoa traz, dos mais novos. */
export const PANEL_TAPS_MAX = 200;
/** Nomes que um grupo traz, e linhas de "contra a corrente". O total vem junto. */
export const PANEL_NAMES_MAX = 200;
const SEARCH_MAX = 60;
const TARGET_MAX = 120;
/** O que o registro de acesso guarda quando o alvo pedido não tem o formato certo. */
export const PANEL_INVALID_TARGET = "invalido";
const SURVEY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const CURSOR_PATTERN = /^(\d{1,15})\.(\d{1,15})\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** As rotas, como ficam no registro de acesso. */
export const PANEL_ROUTES = Object.freeze({
  overview: "/api/panel/overview",
  survey: "/api/panel/surveys/:surveyId",
  groups: "/api/panel/surveys/:surveyId/groups",
  crossings: "/api/panel/crossings",
  people: "/api/panel/people",
  person: "/api/panel/people/:id",
  access: "/api/panel/access",
});

function panelError(message, status, code) {
  return Object.assign(new Error(message), { status, code });
}
const surveyNotFound = () => panelError("pesquisa não encontrada", 404, "PANEL_SURVEY_NOT_FOUND");
const personNotFound = () => panelError("pessoa não encontrada", 404, "PANEL_PERSON_NOT_FOUND");

/**
 * Migração aditiva, que pode rodar de novo: a sessão ganha `panel_until`
 * (nula: a sessão não abre o painel) e nasce a tabela do registro de acesso.
 * Nenhuma coluna de antes muda e nenhuma linha é apagada. O índice serve à
 * leitura dos últimos registros.
 */
export async function installPanelSchema(client) {
  await client.query(`
    ALTER TABLE player_sessions ADD COLUMN IF NOT EXISTS panel_until timestamptz;

    CREATE TABLE IF NOT EXISTS panel_access_events (
      id bigserial PRIMARY KEY,
      player_id uuid NOT NULL,
      route text NOT NULL,
      target text NOT NULL DEFAULT '',
      at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS panel_access_events_at_idx ON panel_access_events (at DESC, id DESC);

    INSERT INTO schema_migrations(id) VALUES ('${PANEL_MIGRATION_ID}') ON CONFLICT DO NOTHING;
  `);
}

const iso = (value) => (value === null || value === undefined ? null : new Date(value).toISOString());
const ms = (value) => (value === null || value === undefined ? 0 : new Date(value).getTime());

// O nome do município pelo código do IBGE. Montado no primeiro uso.
let cityIndex = null;
function cityOf(code) {
  if (!cityIndex) {
    cityIndex = new Map();
    for (const state of STATES) for (const city of citiesOfState(state)) cityIndex.set(city.code, { name: city.name, state });
  }
  return cityIndex.get(code) || null;
}

// Uma linha de player_identities com o cadastro e o nome do perfil, sem o
// identificador do Google e sem o código do CPF (as consultas não os pedem).
function profileFromRow(row) {
  const registered = row.registered_at !== null && row.registered_at !== undefined;
  const current = registered && registrationIsCurrent(row);
  // A cidade só sai do banco para quem está em dia: o aceite antigo não a cobria.
  const cityCode = current && row.city_code !== null && row.city_code !== undefined ? Number(row.city_code) : null;
  return {
    id: row.id,
    name: String(row.display_name || ""),
    handle: row.handle || null,
    registered,
    current,
    ageRange: registered ? String(row.age_range) : null,
    gender: registered ? String(row.gender) : null,
    state: registered ? String(row.state).trim() : null,
    cityCode,
    city: cityCode === null ? null : cityOf(cityCode)?.name || null,
    consentedAt: registered ? iso(row.consented_at) : null,
    registeredAt: registered ? iso(row.registered_at) : null,
  };
}

const PROFILE_SQL = `SELECT i.player_id AS id, i.display_name, s.handle,
    g.age_range, g.gender, g.state, g.city_code, g.consent_version, g.consented_at, g.registered_at
  FROM player_identities i
  LEFT JOIN cpf_registrations g ON g.provider = i.provider AND g.subject = i.subject
  LEFT JOIN profile_settings s ON s.provider = i.provider AND s.subject = i.subject
  WHERE i.provider = 'google'`;

const ANSWER_COLUMNS = "r.responded_at, r.answer_id, r.shown_ids, r.pick_ids, r.champion_id, r.super_ids, r.duel_ms";
// Todas as respostas, ou só as das pesquisas dadas, já com a pessoa: o
// jogador ativo de quem foi incorporado. A ordem põe primeiro a resposta
// mais antiga de cada rodada.
const ANSWERS_SQL = `SELECT COALESCE(l.player_id, r.player_id) AS person, r.survey_id, 1 AS round, ${ANSWER_COLUMNS}
    FROM photo_survey_responses r LEFT JOIN player_history_links l ON l.source_player_id = r.player_id
    WHERE ($1::text[] IS NULL OR r.survey_id = ANY($1::text[]))
  UNION ALL
  SELECT COALESCE(l.player_id, r.player_id), r.survey_id, r.round, ${ANSWER_COLUMNS}
    FROM photo_survey_round_responses r LEFT JOIN player_history_links l ON l.source_player_id = r.player_id
    WHERE ($1::text[] IS NULL OR r.survey_id = ANY($1::text[]))
  ORDER BY responded_at, answer_id`;
const IDENTITY = "SELECT $1::uuid UNION ALL SELECT source_player_id FROM player_history_links WHERE player_id = $1";
const PERSON_ANSWERS_SQL = `SELECT $1::uuid AS person, r.survey_id, 1 AS round, ${ANSWER_COLUMNS}
    FROM photo_survey_responses r WHERE r.player_id IN (${IDENTITY})
  UNION ALL
  SELECT $1::uuid, r.survey_id, r.round, ${ANSWER_COLUMNS}
    FROM photo_survey_round_responses r WHERE r.player_id IN (${IDENTITY})
  ORDER BY responded_at, answer_id`;

// As respostas agrupadas: pesquisa -> pessoas, cada uma com os lotes na ordem
// em que respondeu. Em cada rodada vale a resposta mais antiga.
function groupAnswers(rows) {
  const bySurvey = new Map();
  for (const row of rows) {
    if (!bySurvey.has(row.survey_id)) bySurvey.set(row.survey_id, new Map());
    const people = bySurvey.get(row.survey_id);
    if (!people.has(row.person)) people.set(row.person, { id: row.person, rounds: new Set(), lots: [] });
    const person = people.get(row.person);
    const round = Number(row.round);
    if (person.rounds.has(round)) continue;
    person.rounds.add(round);
    person.lots.push({
      round,
      respondedAt: new Date(row.responded_at).getTime(),
      shownIds: row.shown_ids || [],
      pickIds: row.pick_ids || [],
      championId: row.champion_id || "",
      superIds: row.super_ids || [],
      duelMs: row.duel_ms || [],
    });
  }
  const result = new Map();
  for (const [surveyId, people] of bySurvey) result.set(surveyId, [...people.values()].map(({ id, lots }) => ({ id, lots })));
  return result;
}

/**
 * O alvo que vai para o registro de acesso. Só é guardado quando tem o formato
 * certo: o código de uma pesquisa do site, ou um identificador no formato das
 * pesquisas criadas e das pessoas (UUID em minúsculas); no cruzamento, os dois.
 * Texto livre posto no endereço nunca é guardado: a linha fica, com o alvo
 * `invalido`. Formato certo não quer dizer que existe: a tentativa de abrir o
 * que não existe fica registrada com o identificador pedido.
 */
export function panelAccessTargets(siteSurveyIds) {
  const site = new Set(siteSurveyIds);
  const survey = (id) => (typeof id === "string" && (site.has(id) || isUuid(id)) ? id : null);
  const person = (id) => (typeof id === "string" && isUuid(id) ? id : null);
  const join = (...parts) => (parts.every((part) => part !== null) ? parts.join(",") : PANEL_INVALID_TARGET);
  return Object.freeze({
    survey: (id) => join(survey(id)),
    crossing: (a, b) => join(survey(a), survey(b)),
    person: (id) => join(person(id)),
  });
}

export function panelStore({ pool, clock = () => new Date(), surveys = PHOTO_SURVEYS, sessionHash }) {
  const instant = (now) => (now instanceof Date ? now : clock());

  // Uma foto só do banco para a leitura inteira, e sem poder escrever.
  async function reading(fn) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  // O registro de acesso é gravado antes da leitura, fora da transação dela:
  // a tentativa fica registrada mesmo quando a leitura responde 404.
  async function record(readerId, route, target, at) {
    await pool.query(
      "INSERT INTO panel_access_events (player_id, route, target, at) VALUES ($1, $2, $3, $4)",
      [readerId, route, String(target ?? "").slice(0, TARGET_MAX), at],
    );
  }

  const targets = panelAccessTargets(surveys.map((survey) => survey.id));

  // O que as contas veem de uma pessoa: se está em dia, estado, idade, gênero
  // e, só de quem está em dia, a cidade. Sem nome e sem identificador a mais.
  const cutProfileOf = (profiles) => (id) => {
    const profile = profiles.get(id);
    if (!profile) return null;
    return { current: profile.current, state: profile.state, cityCode: profile.current ? profile.cityCode : null, ageRange: profile.ageRange, gender: profile.gender };
  };

  async function loadProfiles(client) {
    const result = await client.query(PROFILE_SQL);
    return new Map(result.rows.map((row) => [row.id, profileFromRow(row)]));
  }

  // As pesquisas: as do site, na ordem da capa, e as criadas, em qualquer
  // estado (a resposta dada continua contando depois de a pesquisa sair).
  async function loadCatalog(client, createdIds = null) {
    const catalog = new Map();
    for (const survey of surveys) {
      catalog.set(survey.id, { id: survey.id, kind: "site", name: survey.question, theme: survey.subject, status: null, definition: survey, cardIds: [...survey.cardIds] });
    }
    const wanted = createdIds === null ? null : createdIds.filter((id) => isUuid(id) && !catalog.has(id));
    if (wanted !== null && !wanted.length) return catalog;
    const created = wanted === null
      ? await client.query("SELECT id, title, photo_ids, status FROM created_surveys ORDER BY created_at DESC, id")
      : await client.query("SELECT id, title, photo_ids, status FROM created_surveys WHERE id = ANY($1::uuid[])", [wanted]);
    for (const row of created.rows) {
      let definition;
      try {
        definition = createdPhotoSurvey({ id: row.id, title: row.title, photoIds: row.photo_ids });
      } catch {
        continue;
      }
      // As cartas da criada são as fotos, na ordem em que quem criou as pôs.
      catalog.set(row.id, { id: row.id, kind: "created", name: row.title, theme: null, status: row.status, definition, cardIds: [...row.photo_ids] });
    }
    return catalog;
  }

  // `theme` é o assunto da pesquisa do site ("Política", "Famosos"). O nome do
  // campo não é `subject` para não se confundir com o identificador do Google.
  const summary = (entry) => ({ id: entry.id, name: entry.name, kind: entry.kind, theme: entry.theme, status: entry.status });
  const detail = (entry) => ({ ...summary(entry), cardIds: entry.cardIds });
  // Pesquisa que saiu da lista do site: a resposta continua contando.
  const unlisted = (id) => ({ id, name: id, kind: "other", theme: null, status: null, definition: null, cardIds: [] });

  async function surveyEntry(client, surveyId) {
    if (typeof surveyId !== "string" || !SURVEY_ID_PATTERN.test(surveyId)) throw surveyNotFound();
    const catalog = await loadCatalog(client, [surveyId]);
    const entry = catalog.get(surveyId);
    if (!entry) throw surveyNotFound();
    return entry;
  }

  async function surveyPeople(client, surveyIds) {
    return groupAnswers((await client.query(ANSWERS_SQL, [surveyIds])).rows);
  }

  // Quem está em dia, no formato da lista: sem nada do CPF e sem o
  // identificador do Google. `stats` é o que as respostas somam.
  function personHeader(profile, stats) {
    return {
      id: profile.id,
      name: profile.name,
      handle: profile.handle,
      ageRange: profile.ageRange,
      gender: profile.gender,
      state: profile.state,
      city: profile.city,
      surveys: stats ? stats.surveys.size : 0,
      duels: stats ? stats.duels : 0,
      medianMs: stats ? median(stats.times) : null,
      lastResponseAt: stats && stats.last ? iso(stats.last) : null,
    };
  }

  function addStats(stats, personId, surveyId, definition, lots) {
    if (!stats.has(personId)) stats.set(personId, { surveys: new Set(), duels: 0, times: [], last: 0 });
    const entry = stats.get(personId);
    entry.surveys.add(surveyId);
    for (const lot of lots) {
      const totals = lotTotals(definition, lot);
      entry.duels += totals.duels;
      for (const value of totals.times) entry.times.push(value);
      if (lot.respondedAt > entry.last) entry.last = lot.respondedAt;
    }
  }

  const named = (profile) => ({ id: profile.id, name: profile.name, handle: profile.handle });

  return {
    /**
     * A sessão abre o painel agora: `{ playerId }`, ou `null`. Vale a marca
     * gravada na entrada com Google, até a hora dela. Chave que não é de
     * sessão Google, sessão encerrada ou vencida: `null`, sem erro. Quem
     * chama confere antes se a lista de contas não está vazia.
     */
    async panelSession(token, now) {
      const hash = typeof sessionHash === "function" ? sessionHash(token) : null;
      if (!hash) return null;
      const found = await pool.query(
        "SELECT player_id FROM player_sessions WHERE session_hash = $1 AND expires_at > now() AND panel_until > $2",
        [hash, instant(now)],
      );
      return found.rowCount ? { playerId: found.rows[0].player_id } : null;
    },

    /** Totais, a lista de pesquisas e o movimento dos últimos 14 dias. */
    async panelOverview({ readerId, now } = {}) {
      const at = instant(now);
      await record(readerId, PANEL_ROUTES.overview, "", at);
      return reading(async (client) => {
        const catalog = await loadCatalog(client);
        const profiles = await loadProfiles(client);
        const answers = await surveyPeople(client, null);
        const taps = Number((await client.query("SELECT count(*)::integer AS total FROM survey_suggestion_taps")).rows[0].total);

        // Os dias, pelo calendário de São Paulo, do mais novo para o mais antigo.
        const days = new Map();
        const today = editorialDateKey(at);
        const [year, month, day] = today.split("-").map(Number);
        for (let back = 0; back < PANEL_DAYS; back += 1) {
          const date = new Date(Date.UTC(year, month - 1, day - back));
          const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
          days.set(key, { day: key, registrations: 0, people: new Set(), lots: 0 });
        }
        // Folga de um dia para o fuso: só o que pode cair na janela é datado.
        const since = at.getTime() - (PANEL_DAYS + 1) * 24 * 60 * 60 * 1000;
        const dayOf = (instantMs) => (instantMs >= since ? days.get(editorialDateKey(new Date(instantMs))) : undefined);

        let registrations = 0;
        let current = 0;
        for (const profile of profiles.values()) {
          if (!profile.registered) continue;
          registrations += 1;
          if (profile.current) current += 1;
          const bucket = dayOf(ms(profile.registeredAt));
          if (bucket) bucket.registrations += 1;
        }

        const respondents = new Set();
        let lots = 0;
        let duels = 0;
        const rows = [];
        for (const [surveyId, people] of answers) {
          const entry = catalog.get(surveyId) || unlisted(surveyId);
          let surveyLots = 0;
          let surveyDuels = 0;
          for (const person of people) {
            respondents.add(person.id);
            for (const lot of person.lots) {
              surveyLots += 1;
              surveyDuels += lotTotals(entry.definition, lot).duels;
              const bucket = dayOf(lot.respondedAt);
              if (bucket) {
                bucket.lots += 1;
                bucket.people.add(person.id);
              }
            }
          }
          lots += surveyLots;
          duels += surveyDuels;
          rows.push({ ...summary(entry), people: people.length, lots: surveyLots, duels: surveyDuels });
        }
        // As do site aparecem sempre, na ordem da capa, mesmo sem resposta;
        // depois as criadas e as que saíram da lista, da mais respondida.
        const answered = new Map(rows.map((row) => [row.id, row]));
        const site = surveys.map((survey) => answered.get(survey.id) || { ...summary(catalog.get(survey.id)), people: 0, lots: 0, duels: 0 });
        const others = rows
          .filter((row) => row.kind !== "site")
          .sort((left, right) => right.people - left.people || right.lots - left.lots || (left.id < right.id ? -1 : 1));

        return {
          generatedAt: at.toISOString(),
          totals: {
            accounts: profiles.size,
            registrations,
            currentRegistrations: current,
            oldConsentRegistrations: registrations - current,
            respondents: respondents.size,
            lots,
            duels,
            suggestionTaps: taps,
          },
          surveys: [...site, ...others],
          days: [...days.values()].map((bucket) => ({ day: bucket.day, registrations: bucket.registrations, people: bucket.people.size, lots: bucket.lots })),
        };
      });
    },

    /**
     * Uma pesquisa: as cartas, os recortes da primeira escolha e o tempo por
     * dupla. Nos recortes vale a regra do recorte pequeno: `cutsWithheld` diz
     * quantas pessoas ficaram fora das linhas, por dimensão.
     */
    async panelSurvey({ readerId, surveyId, now } = {}) {
      await record(readerId, PANEL_ROUTES.survey, targets.survey(surveyId), instant(now));
      return reading(async (client) => {
        const entry = await surveyEntry(client, surveyId);
        const people = (await surveyPeople(client, [entry.id])).get(entry.id) || [];
        const profiles = await loadProfiles(client);
        const read = surveyReading(entry.definition, people, cutProfileOf(profiles));
        // A cidade sai com o nome do município e o estado dele.
        const city = read.cuts.city.map((row) => {
          const found = row.key ? cityOf(Number(row.key)) : null;
          return { ...row, name: found?.name || null, state: found?.state || null };
        });
        return { survey: detail(entry), ...read, cuts: { ...read.cuts, city } };
      });
    },

    /**
     * Os grupos pela primeira escolha e a lista "contra a corrente", com nome
     * só de quem está em dia. O perfil somado de cada grupo segue a mesma
     * regra do recorte pequeno da pesquisa (`profileWithheld`).
     */
    async panelGroups({ readerId, surveyId, now } = {}) {
      await record(readerId, PANEL_ROUTES.groups, targets.survey(surveyId), instant(now));
      return reading(async (client) => {
        const entry = await surveyEntry(client, surveyId);
        const people = (await surveyPeople(client, [entry.id])).get(entry.id) || [];
        const profiles = await loadProfiles(client);
        const isCurrent = (id) => profiles.get(id)?.current === true;
        const groups = firstChoiceGroups(entry.definition, people, cutProfileOf(profiles)).map(({ memberIds, ...group }) => {
          const members = memberIds.filter(isCurrent);
          return { ...group, names: members.slice(0, PANEL_NAMES_MAX).map((id) => named(profiles.get(id))), named: members.length, unnamed: memberIds.length - members.length };
        });
        const rows = againstCurrent(entry.definition, people);
        const listed = rows.filter((row) => isCurrent(row.id));
        return {
          survey: detail(entry),
          people: people.length,
          groups,
          againstCurrent: {
            rows: listed.slice(0, PANEL_NAMES_MAX).map((row) => ({ ...named(profiles.get(row.id)), compared: row.compared, withMajority: row.withMajority, share: row.share })),
            named: listed.length,
            unnamed: rows.length - listed.length,
          },
        };
      });
    },

    /** De quem respondeu as duas pesquisas, a primeira escolha numa contra a primeira escolha na outra. */
    async panelCrossing({ readerId, a, b, now } = {}) {
      await record(readerId, PANEL_ROUTES.crossings, targets.crossing(a, b), instant(now));
      return reading(async (client) => {
        const first = await surveyEntry(client, a);
        const second = await surveyEntry(client, b);
        if (first.id === second.id) throw panelError("escolha duas pesquisas diferentes", 400, "PANEL_CROSSING_INVALID");
        const answers = await surveyPeople(client, [first.id, second.id]);
        const crossing = firstChoiceCrossing(first.definition, answers.get(first.id) || [], second.definition, answers.get(second.id) || []);
        return { a: detail(first), b: detail(second), ...crossing };
      });
    },

    /**
     * As pessoas em dia, de quem respondeu por último para quem respondeu há
     * mais tempo (quem nunca respondeu vem no fim, do cadastro mais novo para
     * o mais antigo), 50 por página. `q` procura no nome, no nome do perfil e
     * na cidade, sem olhar acento nem maiúscula.
     */
    async panelPeople({ readerId, q, cursor, now } = {}) {
      await record(readerId, PANEL_ROUTES.people, "", instant(now));
      let after = null;
      if (cursor !== undefined && cursor !== null && cursor !== "") {
        const match = typeof cursor === "string" ? CURSOR_PATTERN.exec(cursor) : null;
        if (!match) throw panelError("página inválida", 400, "PANEL_CURSOR_INVALID");
        after = { last: Number(match[1]), registered: Number(match[2]), id: match[3].toLowerCase() };
      }
      const wanted = cityKey(typeof q === "string" ? q.slice(0, SEARCH_MAX) : "");
      return reading(async (client) => {
        const catalog = await loadCatalog(client);
        const profiles = await loadProfiles(client);
        const answers = await surveyPeople(client, null);
        const stats = new Map();
        for (const [surveyId, people] of answers) {
          const definition = catalog.get(surveyId)?.definition || null;
          for (const person of people) if (profiles.get(person.id)?.current) addStats(stats, person.id, surveyId, definition, person.lots);
        }
        const order = (left, right) => right.last - left.last || right.registered - left.registered || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
        const rows = [...profiles.values()]
          .filter((profile) => profile.current)
          .filter((profile) => !wanted || cityKey(profile.name).includes(wanted) || cityKey(profile.city || "").includes(wanted) || (profile.handle || "").includes(wanted))
          .map((profile) => ({ profile, last: stats.get(profile.id)?.last || 0, registered: ms(profile.registeredAt), id: profile.id }))
          .sort(order);
        const from = after ? rows.findIndex((row) => order(after, row) < 0) : 0;
        const page = from < 0 ? [] : rows.slice(from, from + PANEL_PEOPLE_PAGE);
        const more = from >= 0 && from + PANEL_PEOPLE_PAGE < rows.length;
        const lastRow = page[page.length - 1];
        return {
          people: page.map((row) => personHeader(row.profile, stats.get(row.id))),
          total: rows.length,
          nextCursor: more ? `${lastRow.last}.${lastRow.registered}.${lastRow.id}` : null,
        };
      });
    },

    /**
     * Uma pessoa em dia: o cabeçalho da lista, a hora do aceite e, por
     * pesquisa respondida, a ordem dela, os duelos de cada lote na ordem em
     * que apareceram e os toques em sugestão. Quem não está em dia, ou não
     * existe, responde o mesmo 404.
     */
    async panelPerson({ readerId, personId, now } = {}) {
      await record(readerId, PANEL_ROUTES.person, targets.person(personId), instant(now));
      if (!isUuid(personId)) throw personNotFound();
      return reading(async (client) => {
        const found = await client.query(`${PROFILE_SQL} AND i.player_id = $1`, [personId]);
        const profile = found.rowCount ? profileFromRow(found.rows[0]) : null;
        if (!profile?.current) throw personNotFound();
        const answers = groupAnswers((await client.query(PERSON_ANSWERS_SQL, [profile.id])).rows);
        const taps = await client.query(`SELECT from_survey_id, to_survey_id, tapped_at FROM survey_suggestion_taps
          WHERE player_id IN (${IDENTITY}) ORDER BY tapped_at DESC, id DESC LIMIT ${PANEL_TAPS_MAX}`, [profile.id]);
        const ids = new Set(answers.keys());
        for (const tap of taps.rows) {
          ids.add(tap.from_survey_id);
          ids.add(tap.to_survey_id);
        }
        const catalog = await loadCatalog(client, [...ids]);
        const entryOf = (id) => catalog.get(id) || unlisted(id);
        const stats = new Map();
        const answered = [];
        for (const [surveyId, people] of answers) {
          const entry = entryOf(surveyId);
          const person = people[0];
          addStats(stats, profile.id, surveyId, entry.definition, person.lots);
          answered.push({
            survey: detail(entry),
            lastResponseAt: iso(person.lots[person.lots.length - 1].respondedAt),
            ranking: entry.definition ? personRanking(entry.definition, person).map(({ cardId, points }) => ({ cardId, points })) : [],
            lots: person.lots.map((lot) => ({
              round: lot.round,
              respondedAt: iso(lot.respondedAt),
              duels: entry.definition ? lotScreens(entry.definition, lot) : [],
            })),
          });
        }
        answered.sort((left, right) => (left.lastResponseAt < right.lastResponseAt ? 1 : left.lastResponseAt > right.lastResponseAt ? -1 : 0));
        return {
          person: { ...personHeader(profile, stats.get(profile.id)), consentedAt: profile.consentedAt, registeredAt: profile.registeredAt },
          surveys: answered,
          taps: taps.rows.map((tap) => ({ from: summary(entryOf(tap.from_survey_id)), to: summary(entryOf(tap.to_survey_id)), at: iso(tap.tapped_at) })),
        };
      });
    },

    /** Os últimos 100 registros de acesso, do mais novo para o mais antigo: quem leu, a rota e o alvo. */
    async panelAccessLog({ readerId, now } = {}) {
      await record(readerId, PANEL_ROUTES.access, "", instant(now));
      return reading(async (client) => {
        const result = await client.query(`SELECT e.route, e.target, e.at, i.display_name
          FROM panel_access_events e
          LEFT JOIN player_identities i ON i.provider = 'google' AND i.player_id = e.player_id
          ORDER BY e.at DESC, e.id DESC LIMIT ${PANEL_ACCESS_PAGE}`);
        return { events: result.rows.map((row) => ({ at: iso(row.at), route: row.route, target: row.target, reader: row.display_name || null })) };
      });
    },
  };
}

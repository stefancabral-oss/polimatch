import { randomInt as cryptoRandomInt, randomUUID } from "node:crypto";
import { PHOTO_SURVEYS, photoSurveyById, photoSurveyStatus } from "../../shared/photo-survey.js";
import { isValidHandle, normalizeHandle } from "../../shared/profile.js";
import {
  CREATED_SURVEY_GROUP_SIZE,
  MILESTONES,
  PIN_LIMIT,
  REPORT_REASONS,
  SOCIAL_PHOTO_MAX_BYTES,
  SOCIAL_PHOTO_TYPES,
  buildFeed,
  createdPhotoSurvey,
  createdSurveyDrawSize,
  creatorInsights,
  isUuid,
  normalizeSearch,
  sniffImageType,
  validateCreatedSurvey,
  validateSuggestionTap,
} from "../../shared/social.js";
import { personResult, photoSurveyStore, surveyPeople } from "./photo-survey-store.js";
import { cpfRegistrationStatus, hasCpfRegistration, registrationRequiredError } from "./registration-store.js";

// Parte social do protótipo (ICM 80, #358, decisão 0010): seguir, pesquisas
// criadas pela pessoa com fotos dela, denúncia, feed, insights, atividade,
// sugestões, busca e pesquisas fixadas.
//
// - Tudo pertence à conta (provider + subject), como o cadastro e o perfil:
//   quando o jogador ativo da conta muda, nada se perde.
// - Seguir e ser seguido exige perfil ligado (decisão 0008). Perfil privado
//   recebe pedido; público, seguidor na hora (escolha 1).
// - Criar pesquisa exige cadastro com CPF (escolha 2). Responder também, como
//   nas pesquisas do site, e só quem vê a pesquisa responde (escolha 3).
// - As respostas das pesquisas criadas vão para as mesmas tabelas imutáveis
//   das pesquisas do site, com o id da pesquisa criada. Sorteio, rodadas e
//   validação são os de shared/photo-survey.js, pelo photoSurveyStore.
// - Insights só para quem criou, só contagens e ranking somado em blocos de
//   5 pessoas (escolha 4). Nenhuma rota devolve a escolha de uma pessoa.
// - Reconhecimento de quem cria (ICM 90, #382, decisão 0019): o número
//   "respostas" do perfil, os marcos na atividade e as contagens novas dos
//   insights são só leitura do que já estava guardado. Nada novo é gravado e
//   o banco não muda.

export const SOCIAL_MIGRATION_ID = "2026-12-02-social-v1";
// Fotos enviadas e ainda sem pesquisa, por conta. Passadas 24 h, saem.
export const PENDING_PHOTO_LIMIT = 40;
export const PENDING_PHOTO_TTL_HOURS = 24;
// Pesquisas criadas por conta em 24 h.
export const CREATED_SURVEYS_PER_DAY = 20;
// Fotos por conta em 24 h, contando as que esperam e as que entraram em
// pesquisa criada nas últimas 24 h (até cerca de 240 MB por dia).
export const PHOTOS_PER_DAY = 120;
export const FEED_PAGE_DEFAULT = 20;
export const FEED_PAGE_MAX = 50;
// Toque em sugestão da faixa "A seguir" (ICM 87, #375, decisão 0016): tabela
// nova, só de escrita. O toque vem do aplicativo e não dá para conferir, por
// isso há um teto por jogador a cada 24 h; acima dele a rota responde como
// sempre e não grava.
export const SUGGESTION_TAPS_MIGRATION_ID = "2026-12-05-survey-suggestion-taps-v1";
export const SUGGESTION_TAPS_DAILY_MAX = 200;
const FEED_FOLLOWING_MAX = 200;
const FEED_SUGGESTED_MAX = 60;
const ACTIVITY_PAGE = 50;
const LIST_MAX = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

function socialError(message, status, code, current) {
  const error = Object.assign(new Error(message), { status, code });
  if (current !== undefined) error.current = current;
  return error;
}

const googleAccountRequired = () => socialError("entre com Google para usar esta parte", 403, "GOOGLE_ACCOUNT_REQUIRED");
const profileRequired = () => socialError("ligue o seu perfil para seguir e fixar", 403, "SOCIAL_PROFILE_REQUIRED");
const profileNotFound = () => socialError("perfil não encontrado", 404, "PROFILE_NOT_FOUND");
const privateProfile = () => socialError("perfil privado", 403, "SOCIAL_PROFILE_PRIVATE");
const surveyNotFound = () => socialError("pesquisa não encontrada", 404, "SOCIAL_SURVEY_NOT_FOUND");
const photoNotFound = () => socialError("foto não encontrada", 404, "SOCIAL_PHOTO_NOT_FOUND");
const invalidSurvey = (reason) => socialError("pesquisa inválida", 400, "SOCIAL_SURVEY_INVALID", { reason });
const invalidSuggestion = (reason) => socialError("toque em sugestão inválido", 400, "SOCIAL_SUGGESTION_INVALID", { reason });

const httpsUrl = (value) => (typeof value === "string" && value.startsWith("https://") ? value : null);
const iso = (value) => new Date(value).toISOString();
const sameAccount = (left, right) => Boolean(left && right) && left.provider === right.provider && left.subject === right.subject;
const accountLock = (prefix, account) => `${prefix}:${account.provider}:${account.subject}`;

// Migração aditiva. Duas colunas novas em tabelas do perfil (privacidade e
// fixar), com valor padrão que mantém o comportamento de antes; o resto são
// tabelas novas.
export async function installSocialSchema(client) {
  await client.query(`
    ALTER TABLE profile_settings ADD COLUMN IF NOT EXISTS private boolean NOT NULL DEFAULT false;
    ALTER TABLE profile_surveys ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;
    ALTER TABLE profile_surveys ADD COLUMN IF NOT EXISTS pinned_at timestamptz;

    -- Até ${PIN_LIMIT} fixadas por conta, também fora do store.
    CREATE OR REPLACE FUNCTION social_pin_limit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.pinned AND (SELECT count(*) FROM profile_surveys
          WHERE provider = NEW.provider AND subject = NEW.subject AND pinned
            AND survey_id <> NEW.survey_id) >= ${PIN_LIMIT} THEN
        RAISE EXCEPTION 'limite de pesquisas fixadas' USING ERRCODE = 'check_violation', CONSTRAINT = 'social_pin_limit';
      END IF;
      RETURN NEW;
    END $$;
    DROP TRIGGER IF EXISTS profile_surveys_pin_limit ON profile_surveys;
    CREATE TRIGGER profile_surveys_pin_limit
      BEFORE INSERT OR UPDATE OF pinned ON profile_surveys
      FOR EACH ROW EXECUTE FUNCTION social_pin_limit();

    CREATE TABLE IF NOT EXISTS social_follows (
      follower_provider text NOT NULL,
      follower_subject text NOT NULL,
      followee_provider text NOT NULL,
      followee_subject text NOT NULL,
      status text NOT NULL CHECK (status IN ('pending', 'accepted')),
      requested_at timestamptz NOT NULL,
      accepted_at timestamptz,
      PRIMARY KEY (follower_provider, follower_subject, followee_provider, followee_subject),
      FOREIGN KEY (follower_provider, follower_subject) REFERENCES profile_settings (provider, subject) ON DELETE CASCADE,
      FOREIGN KEY (followee_provider, followee_subject) REFERENCES profile_settings (provider, subject) ON DELETE CASCADE,
      CHECK (NOT (follower_provider = followee_provider AND follower_subject = followee_subject)),
      CHECK ((status = 'accepted') = (accepted_at IS NOT NULL))
    );
    CREATE INDEX IF NOT EXISTS social_follows_followee_idx ON social_follows (followee_provider, followee_subject, status);

    CREATE TABLE IF NOT EXISTS created_surveys (
      id uuid PRIMARY KEY,
      provider text NOT NULL,
      subject text NOT NULL,
      title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
      photo_ids uuid[] NOT NULL CHECK (cardinality(photo_ids) BETWEEN 4 AND 20),
      status text NOT NULL CHECK (status IN ('active', 'deleted', 'removed')),
      created_at timestamptz NOT NULL,
      status_changed_at timestamptz NOT NULL,
      FOREIGN KEY (provider, subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS created_surveys_owner_idx ON created_surveys (provider, subject, created_at DESC);
    CREATE INDEX IF NOT EXISTS created_surveys_active_idx ON created_surveys (created_at DESC) WHERE status = 'active';

    -- As fotos ficam no banco, já reduzidas no aparelho: até 2 MB, só JPEG,
    -- PNG ou WebP. Enviada e sem pesquisa, a foto é só de quem enviou.
    CREATE TABLE IF NOT EXISTS social_photos (
      id uuid PRIMARY KEY,
      provider text NOT NULL,
      subject text NOT NULL,
      mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
      bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND ${SOCIAL_PHOTO_MAX_BYTES}),
      uploaded_at timestamptz NOT NULL,
      survey_id uuid REFERENCES created_surveys (id) ON DELETE CASCADE,
      position smallint CHECK (position BETWEEN 0 AND 19),
      CHECK ((survey_id IS NULL) = (position IS NULL)),
      FOREIGN KEY (provider, subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS social_photos_pending_idx ON social_photos (provider, subject) WHERE survey_id IS NULL;
    CREATE INDEX IF NOT EXISTS social_photos_pending_age_idx ON social_photos (uploaded_at) WHERE survey_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS social_photos_position_idx ON social_photos (survey_id, position) WHERE survey_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS social_reports (
      survey_id uuid NOT NULL REFERENCES created_surveys (id) ON DELETE CASCADE,
      provider text NOT NULL,
      subject text NOT NULL,
      reason text NOT NULL CHECK (reason IN ('spam', 'ofensiva', 'nudez', 'falsa', 'outro')),
      reported_at timestamptz NOT NULL,
      PRIMARY KEY (survey_id, provider, subject),
      FOREIGN KEY (provider, subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE
    );

    -- Atividade: quem seguiu, quem pediu, quem aceitou, quem respondeu. As
    -- pesquisas novas de quem a pessoa segue saem de created_surveys na leitura.
    CREATE TABLE IF NOT EXISTS social_events (
      id bigserial PRIMARY KEY,
      recipient_provider text NOT NULL,
      recipient_subject text NOT NULL,
      kind text NOT NULL CHECK (kind IN ('follow', 'follow_request', 'follow_accepted', 'answer')),
      actor_provider text NOT NULL,
      actor_subject text NOT NULL,
      survey_id uuid REFERENCES created_surveys (id) ON DELETE CASCADE,
      created_at timestamptz NOT NULL,
      CHECK ((kind = 'answer') = (survey_id IS NOT NULL)),
      FOREIGN KEY (recipient_provider, recipient_subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE,
      FOREIGN KEY (actor_provider, actor_subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS social_events_recipient_idx ON social_events (recipient_provider, recipient_subject, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS social_events_answer_once_idx ON social_events (survey_id, actor_provider, actor_subject) WHERE kind = 'answer';

    INSERT INTO schema_migrations(id) VALUES ('${SOCIAL_MIGRATION_ID}') ON CONFLICT DO NOTHING;

    -- Toque em sugestão (ICM 87, #375): quem tocou, de qual pesquisa saiu,
    -- para qual foi, o que havia na faixa "A seguir", na ordem, e a posição
    -- tocada. Tabela nova; nenhuma tabela de antes muda. O jogador é o ativo
    -- na hora do toque, com a mesma chave de photo_survey_responses. Só é
    -- gravada: nenhuma rota lê esta tabela.
    CREATE TABLE IF NOT EXISTS survey_suggestion_taps (
      id bigserial PRIMARY KEY,
      player_id uuid NOT NULL REFERENCES anonymous_players(id),
      from_survey_id text NOT NULL,
      to_survey_id text NOT NULL,
      shown_ids text[] NOT NULL,
      position smallint NOT NULL,
      tapped_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS survey_suggestion_taps_player_idx ON survey_suggestion_taps (player_id, tapped_at);

    INSERT INTO schema_migrations(id) VALUES ('${SUGGESTION_TAPS_MIGRATION_ID}') ON CONFLICT DO NOTHING;
  `);
}

/** Confere o pedido de envio de foto sem tocar o banco: tipo declarado, tipo pelos bytes e tamanho. */
export function checkPhotoUpload({ type, bytes } = {}) {
  const typeError = () => socialError("a foto precisa ser JPEG, PNG ou WebP", 415, "SOCIAL_PHOTO_TYPE_INVALID");
  const declared = typeof type === "string" ? type.split(";")[0].trim().toLowerCase() : "";
  if (!SOCIAL_PHOTO_TYPES.includes(declared)) throw typeError();
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw socialError("foto vazia", 400, "SOCIAL_PHOTO_EMPTY");
  if (bytes.length > SOCIAL_PHOTO_MAX_BYTES) throw socialError("foto maior que 2 MB", 413, "SOCIAL_PHOTO_TOO_LARGE");
  const sniffed = sniffImageType(bytes);
  if (sniffed !== declared) {
    throw typeError();
  }
  return { type: sniffed, bytes };
}

const surveySummary = (row) => ({
  id: row.id,
  title: row.title,
  owner: { handle: row.handle ?? null, avatarUrl: httpsUrl(row.avatar_url) },
  photoCount: row.photo_ids.length,
  coverPhotoId: row.photo_ids[0],
  createdAt: iso(row.created_at),
});

// As colunas que surveySummary e a visibilidade usam.
const SURVEY_COLUMNS = `c.id, c.title, c.photo_ids, c.status, c.created_at, c.provider, c.subject,
  s.handle, s.enabled, s.private, i.avatar_url`;
const SURVEY_JOINS = `FROM created_surveys c
  JOIN player_identities i ON i.provider = c.provider AND i.subject = c.subject
  LEFT JOIN profile_settings s ON s.provider = c.provider AND s.subject = c.subject`;
const IDENTITY = "SELECT $2::uuid UNION ALL SELECT source_player_id FROM player_history_links WHERE player_id = $2";

export function socialStore({
  pool,
  findPlayer,
  clock = () => new Date(),
  surveys = PHOTO_SURVEYS,
  randomInt = cryptoRandomInt,
  hasRegistration = hasCpfRegistration,
  // O que o sorteio da pesquisa criada diz do cadastro (ICM 88, #377): `null`
  // sem cadastro. Quem troca `hasRegistration` num teste troca este junto.
  registrationStatus = cpfRegistrationStatus,
}) {
  const instant = (now) => (now instanceof Date ? now : clock());

  async function withClient(fn) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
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

  // A conta Google do jogador, ou null.
  async function accountOf(client, playerId) {
    const result = await client.query(
      "SELECT provider, subject FROM player_identities WHERE provider = 'google' AND player_id = $1",
      [playerId],
    );
    return result.rows[0] || null;
  }

  // Sessão; com `account`, conta Google; com `registered`, cadastro com CPF.
  async function actor(client, recoveryKey, { account = false, registered = false } = {}) {
    const player = await findPlayer(client, recoveryKey);
    if (registered && !(await hasRegistration(client, player.id))) throw registrationRequiredError();
    const found = await accountOf(client, player.id);
    if ((account || registered) && !found) throw (registered ? registrationRequiredError() : googleAccountRequired());
    return { player, account: found };
  }

  async function settingsOf(client, account) {
    if (!account) return null;
    const result = await client.query(
      "SELECT handle, enabled, private FROM profile_settings WHERE provider = $1 AND subject = $2",
      [account.provider, account.subject],
    );
    return result.rows[0] || null;
  }

  // Para seguir, aceitar e fixar: cadastro e perfil ligado.
  async function activeProfile(client, recoveryKey) {
    const who = await actor(client, recoveryKey, { registered: true });
    const settings = await settingsOf(client, who.account);
    if (!settings?.enabled) throw profileRequired();
    return { ...who, settings };
  }

  // O perfil pelo nome. Desligado só aparece para a própria conta, ou com `any`.
  async function profileByHandle(client, handleParam, { viewer = null, any = false } = {}) {
    const handle = normalizeHandle(handleParam);
    if (!isValidHandle(handle)) throw profileNotFound();
    const result = await client.query(`SELECT s.provider, s.subject, s.handle, s.enabled, s.private, i.player_id, i.avatar_url
      FROM profile_settings s
      JOIN player_identities i ON i.provider = s.provider AND i.subject = s.subject
      WHERE lower(s.handle) = $1`, [handle]);
    const row = result.rows[0];
    if (!row || (!row.enabled && !any && !sameAccount(row, viewer))) throw profileNotFound();
    return row;
  }

  async function followRow(client, follower, followee) {
    if (!follower || !followee) return null;
    const result = await client.query(`SELECT status FROM social_follows
      WHERE follower_provider = $1 AND follower_subject = $2 AND followee_provider = $3 AND followee_subject = $4`,
    [follower.provider, follower.subject, followee.provider, followee.subject]);
    return result.rows[0] || null;
  }

  async function relationOf(client, viewer, target) {
    if (sameAccount(viewer, target)) return "self";
    const row = await followRow(client, viewer, target);
    if (!row) return "none";
    return row.status === "accepted" ? "following" : "requested";
  }

  // Quem vê o conteúdo de um perfil: a própria conta; com perfil ligado, todo
  // mundo se for público, só seguidor aceito se for privado.
  const canSee = (target, relation) => relation === "self" || (target.enabled && (!target.private || relation === "following"));

  async function addEvent(client, { recipient, kind, actorAccount, surveyId = null, at }) {
    await client.query(`INSERT INTO social_events
        (recipient_provider, recipient_subject, kind, actor_provider, actor_subject, survey_id, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [recipient.provider, recipient.subject, kind, actorAccount.provider, actorAccount.subject, surveyId, at]);
  }

  async function dropRequestEvent(client, requester, target) {
    await client.query(`DELETE FROM social_events WHERE kind = 'follow_request'
      AND recipient_provider = $1 AND recipient_subject = $2 AND actor_provider = $3 AND actor_subject = $4`,
    [target.provider, target.subject, requester.provider, requester.subject]);
  }

  // A pesquisa criada, com dono e perfil dele. Apagada ou inexistente: 404.
  async function createdSurveyRow(client, surveyId) {
    if (!isUuid(surveyId)) throw surveyNotFound();
    const result = await client.query(`SELECT ${SURVEY_COLUMNS} ${SURVEY_JOINS} WHERE c.id = $1`, [surveyId]);
    const row = result.rows[0];
    if (!row || row.status === "deleted") throw surveyNotFound();
    return row;
  }

  // Quem vê a pesquisa criada: quem criou (ativa ou tirada do ar); os demais,
  // só ativa, com o perfil de quem criou ligado e, se privado, seguido.
  async function visibleSurvey(client, viewer, surveyId) {
    const row = await createdSurveyRow(client, surveyId);
    if (sameAccount(row, viewer)) return { row, mine: true };
    if (row.status !== "active" || !row.enabled) throw surveyNotFound();
    if (row.private && (await relationOf(client, viewer, row)) !== "following") throw privateProfile();
    return { row, mine: false };
  }

  const surveyView = (row, mine) => ({
    ...surveySummary(row),
    photoIds: [...row.photo_ids],
    drawSize: createdSurveyDrawSize(row.photo_ids.length),
    groupSize: CREATED_SURVEY_GROUP_SIZE,
    status: row.status,
    mine,
  });

  // As fixadas que valem: pesquisa do site da lista atual ou criada ativa da
  // própria conta. Com `clean`, as outras perdem o alfinete, para não ocupar
  // vaga do limite.
  async function pinnedOf(client, account, { clean = false } = {}) {
    const valid = `(survey_id = ANY($3::text[]) OR survey_id IN (SELECT id::text FROM created_surveys
      WHERE provider = $1 AND subject = $2 AND status = 'active'))`;
    const values = [account.provider, account.subject, surveys.map((survey) => survey.id)];
    if (clean) {
      await client.query(`UPDATE profile_surveys SET pinned = false, pinned_at = NULL
        WHERE provider = $1 AND subject = $2 AND pinned AND NOT ${valid}`, values);
    }
    const result = await client.query(`SELECT survey_id FROM profile_surveys
      WHERE provider = $1 AND subject = $2 AND pinned AND ${valid} ORDER BY pinned_at, survey_id`, values);
    return result.rows.map((row) => row.survey_id);
  }

  // As pesquisas do site que a pessoa respondeu (rodada 1 em diante) entre as dadas.
  async function answeredBy(client, playerId, surveyIds) {
    if (!surveyIds.length) return new Set();
    const result = await client.query(`SELECT DISTINCT survey_id FROM photo_survey_responses
      WHERE survey_id = ANY($1::text[]) AND player_id IN (${IDENTITY})`, [surveyIds, playerId]);
    return new Set(result.rows.map((row) => row.survey_id));
  }

  async function responsesSince(client, surveyIds, since) {
    if (!surveyIds.length) return new Map();
    // As respostas de quem criou não contam (ICM 84, #369): responder a
    // própria pesquisa não a faz subir no feed de quem segue.
    const result = await client.query(`SELECT a.survey_id, count(*)::integer AS total FROM (
        SELECT survey_id, player_id FROM photo_survey_responses WHERE survey_id = ANY($1::text[]) AND responded_at > $2
        UNION ALL
        SELECT survey_id, player_id FROM photo_survey_round_responses WHERE survey_id = ANY($1::text[]) AND responded_at > $2
      ) a
      JOIN created_surveys c ON c.id::text = a.survey_id
      LEFT JOIN player_history_links l ON l.source_player_id = a.player_id
      LEFT JOIN player_identities i ON i.player_id = COALESCE(l.player_id, a.player_id) AND i.provider = c.provider AND i.subject = c.subject
      WHERE i.player_id IS NULL
      GROUP BY a.survey_id`, [surveyIds, since]);
    return new Map(result.rows.map((row) => [row.survey_id, Number(row.total)]));
  }

  async function countsOf(client, target) {
    const result = await client.query(`SELECT
        (SELECT count(*)::integer FROM social_follows f JOIN profile_settings p ON p.provider = f.follower_provider AND p.subject = f.follower_subject
          WHERE f.followee_provider = $1 AND f.followee_subject = $2 AND f.status = 'accepted' AND p.enabled) AS followers,
        (SELECT count(*)::integer FROM social_follows f JOIN profile_settings p ON p.provider = f.followee_provider AND p.subject = f.followee_subject
          WHERE f.follower_provider = $1 AND f.follower_subject = $2 AND f.status = 'accepted' AND p.enabled) AS following`,
    [target.provider, target.subject]);
    return { followers: Number(result.rows[0].followers), following: Number(result.rows[0].following) };
  }

  // As respostas recebidas (ICM 90, #382): em cada pesquisa dada, as pessoas
  // que responderam, somadas. Cada pessoa é a identidade (o jogador mais os
  // incorporados a ele) e conta uma vez por pesquisa; quem criou não conta.
  // É a mesma conta de `people` nos insights de cada pesquisa (`surveyPeople`
  // sem quem criou). Só lê.
  async function responsesTo(client, surveyIds, ownerPlayerId) {
    if (!surveyIds.length) return 0;
    const result = await client.query(`SELECT count(*)::integer AS total FROM (
        SELECT DISTINCT a.survey_id, COALESCE(l.player_id, a.player_id) AS person
        FROM (
          SELECT survey_id, player_id FROM photo_survey_responses WHERE survey_id = ANY($1::text[])
          UNION ALL
          SELECT survey_id, player_id FROM photo_survey_round_responses WHERE survey_id = ANY($1::text[])
        ) a
        LEFT JOIN player_history_links l ON l.source_player_id = a.player_id
        WHERE COALESCE(l.player_id, a.player_id) <> $2::uuid
      ) people`, [surveyIds, ownerPlayerId]);
    return Number(result.rows[0].total);
  }

  // O perfil como o do Instagram (desenho 8). Sem acesso ao conteúdo, só o
  // cabeçalho e os números.
  async function profileView(client, viewer, target) {
    const relation = await relationOf(client, viewer, target);
    const visible = canSee(target, relation);
    const self = relation === "self";
    const marks = await client.query("SELECT survey_id, pinned FROM profile_surveys WHERE provider = $1 AND subject = $2", [target.provider, target.subject]);
    const marked = new Map(marks.rows.map((row) => [row.survey_id, row.pinned]));
    const answered = [];
    for (const survey of surveys) {
      if (!marked.has(survey.id)) continue;
      const { ranking } = await personResult(client, survey, target.player_id);
      // `status` (ICM 82, #362): a grade marca "Encerrada" e leva ao resultado final.
      if (ranking.length) answered.push({ surveyId: survey.id, subject: survey.subject, question: survey.question, cardId: ranking[0].cardId, pinned: marked.get(survey.id), status: photoSurveyStatus(survey, clock()) });
    }
    const createdRows = await client.query(`SELECT ${SURVEY_COLUMNS} ${SURVEY_JOINS}
      WHERE c.provider = $1 AND c.subject = $2 AND c.status = ANY($3::text[])
      ORDER BY c.created_at DESC, c.id`, [target.provider, target.subject, self ? ["active", "removed"] : ["active"]]);
    const created = createdRows.rows.map((row) => ({
      ...surveySummary(row),
      status: row.status,
      pinned: Boolean(marked.get(row.id)),
    }));
    const pinnedIds = (await pinnedOf(client, target)).filter((id) => answered.some((entry) => entry.surveyId === id) || created.some((entry) => entry.id === id));
    const follows = viewer && !self ? await followRow(client, target, viewer) : null;
    // "respostas" (ICM 90, #382): só das pesquisas criadas que estão no ar.
    // Apagada não entra na lista; tirada do ar, que quem criou ainda vê, não conta.
    const onAir = createdRows.rows.filter((row) => row.status === "active").map((row) => row.id);
    return {
      handle: target.handle,
      avatarUrl: httpsUrl(target.avatar_url),
      enabled: Boolean(target.enabled),
      private: Boolean(target.private),
      relation,
      followsYou: follows?.status === "accepted",
      // Perfil fechado para quem vê: só seguidores e seguindo, como no Instagram
      // sem o número de pesquisas, que diria quantas a pessoa marcou e respondeu.
      // O número de respostas recebidas segue a mesma regra.
      counts: {
        surveys: visible ? answered.length + created.length : null,
        responses: visible ? await responsesTo(client, onAir, target.player_id) : null,
        ...(await countsOf(client, target)),
      },
      visible,
      pinned: visible ? pinnedIds : [],
      answered: visible ? answered : [],
      created: visible ? created : [],
    };
  }

  // O store das pesquisas do site, com a pesquisa criada como única pesquisa
  // e a conferência de quem pode responder dentro da mesma transação.
  async function createdSurveyEngine(surveyId) {
    const row = await withClient((client) => createdSurveyRow(client, surveyId));
    if (row.status !== "active") throw surveyNotFound();
    const definition = createdPhotoSurvey({ id: row.id, title: row.title, photoIds: row.photo_ids });
    const engine = photoSurveyStore({
      pool,
      findPlayer,
      clock,
      surveys: [definition],
      randomInt,
      requireRegistration: async (client, playerId) => {
        const registration = await registrationStatus(client, playerId);
        if (!registration) throw registrationRequiredError();
        const viewer = await accountOf(client, playerId);
        // Quem criou também responde (ICM 84, #369), com as mesmas regras. As
        // respostas dela ficam fora dos insights e das respostas das últimas
        // 24 h do feed: ver `surveyInsights` e `responsesSince`.
        const { row: current } = await visibleSurvey(client, viewer, surveyId);
        if (current.status !== "active") throw surveyNotFound();
        // Segue para o sorteio, que diz se o cadastro está em dia (ICM 88, #377).
        return registration;
      },
    });
    return { row, engine };
  }

  async function recordAnswer(recoveryKey, row, at) {
    await withClient(async (client) => {
      const { account } = await actor(client, recoveryKey);
      if (!account || sameAccount(account, row)) return;
      await client.query(`INSERT INTO social_events
          (recipient_provider, recipient_subject, kind, actor_provider, actor_subject, survey_id, created_at)
        VALUES ($1, $2, 'answer', $3, $4, $5, $6)
        ON CONFLICT (survey_id, actor_provider, actor_subject) WHERE kind = 'answer' DO NOTHING`,
      [row.provider, row.subject, account.provider, account.subject, row.id, at]);
    });
  }

  const profileCard = (row) => ({ handle: row.handle, avatarUrl: httpsUrl(row.avatar_url), private: Boolean(row.private) });

  return {
    // --- Seguir (escolha 1) ---

    /** Seguir: público vira seguidor na hora; privado recebe pedido. Repetir não muda nada. */
    async follow({ recoveryKey, handle, now } = {}) {
      const at = instant(now);
      return withClient(async (client) => {
        const me = await activeProfile(client, recoveryKey);
        const target = await profileByHandle(client, handle);
        if (!target.enabled) throw profileNotFound();
        if (sameAccount(target, me.account)) throw socialError("não dá para seguir o próprio perfil", 400, "SOCIAL_FOLLOW_SELF");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [accountLock("social", target)]);
        const fresh = await profileByHandle(client, handle);
        const existing = await followRow(client, me.account, fresh);
        if (existing) return { handle: fresh.handle, status: existing.status === "accepted" ? "following" : "requested" };
        const pending = Boolean(fresh.private);
        await client.query(`INSERT INTO social_follows
            (follower_provider, follower_subject, followee_provider, followee_subject, status, requested_at, accepted_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [me.account.provider, me.account.subject, fresh.provider, fresh.subject, pending ? "pending" : "accepted", at, pending ? null : at]);
        await addEvent(client, { recipient: fresh, kind: pending ? "follow_request" : "follow", actorAccount: me.account, at });
        return { handle: fresh.handle, status: pending ? "requested" : "following" };
      });
    },

    /** Deixar de seguir ou cancelar o pedido. Só a conta: nada impede desfazer. */
    async unfollow({ recoveryKey, handle } = {}) {
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        const target = await profileByHandle(client, handle, { any: true });
        await client.query(`DELETE FROM social_follows
          WHERE follower_provider = $1 AND follower_subject = $2 AND followee_provider = $3 AND followee_subject = $4`,
        [account.provider, account.subject, target.provider, target.subject]);
        await dropRequestEvent(client, account, target);
        // Seguir de novo não repete o aviso: o aviso antigo sai com o seguir.
        await client.query(`DELETE FROM social_events WHERE kind = 'follow'
          AND recipient_provider = $1 AND recipient_subject = $2 AND actor_provider = $3 AND actor_subject = $4`,
        [target.provider, target.subject, account.provider, account.subject]);
        return { handle: target.handle, status: "none" };
      });
    },

    /** Pedidos de seguir esperando o aceite da própria conta. */
    async followRequests(recoveryKey) {
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        const result = await client.query(`SELECT s.handle, i.avatar_url, f.requested_at
          FROM social_follows f
          JOIN profile_settings s ON s.provider = f.follower_provider AND s.subject = f.follower_subject
          JOIN player_identities i ON i.provider = f.follower_provider AND i.subject = f.follower_subject
          WHERE f.followee_provider = $1 AND f.followee_subject = $2 AND f.status = 'pending' AND s.enabled
          ORDER BY f.requested_at DESC, s.handle LIMIT 200`, [account.provider, account.subject]);
        return { requests: result.rows.map((row) => ({ handle: row.handle, avatarUrl: httpsUrl(row.avatar_url), requestedAt: iso(row.requested_at) })) };
      });
    },

    /** Aceitar ou recusar um pedido. `accept` verdadeiro aceita. */
    async answerFollowRequest({ recoveryKey, handle, accept, now } = {}) {
      const at = instant(now);
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        const requester = await profileByHandle(client, handle, { any: true });
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [accountLock("social", account)]);
        const row = await followRow(client, requester, account);
        if (row?.status !== "pending") throw socialError("pedido não encontrado", 404, "SOCIAL_REQUEST_NOT_FOUND");
        const keys = [requester.provider, requester.subject, account.provider, account.subject];
        await dropRequestEvent(client, requester, account);
        if (!accept) {
          await client.query(`DELETE FROM social_follows
            WHERE follower_provider = $1 AND follower_subject = $2 AND followee_provider = $3 AND followee_subject = $4`, keys);
          return { handle: requester.handle, status: "declined" };
        }
        await client.query(`UPDATE social_follows SET status = 'accepted', accepted_at = $5
          WHERE follower_provider = $1 AND follower_subject = $2 AND followee_provider = $3 AND followee_subject = $4`, [...keys, at]);
        await addEvent(client, { recipient: account, kind: "follow", actorAccount: requester, at });
        await addEvent(client, { recipient: requester, kind: "follow_accepted", actorAccount: account, at });
        return { handle: requester.handle, status: "accepted" };
      });
    },

    /** Perfil público ou privado. Voltar a público aceita os pedidos que esperavam. */
    async setPrivacy({ recoveryKey, private: isPrivate, now } = {}) {
      if (typeof isPrivate !== "boolean") throw socialError("privacidade inválida", 400, "SOCIAL_PRIVACY_INVALID");
      const at = instant(now);
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [accountLock("social", account)]);
        const settings = await settingsOf(client, account);
        if (!settings?.handle) throw profileRequired();
        await client.query("UPDATE profile_settings SET private = $3 WHERE provider = $1 AND subject = $2", [account.provider, account.subject, isPrivate]);
        let accepted = 0;
        if (!isPrivate) {
          const waiting = await client.query(`UPDATE social_follows SET status = 'accepted', accepted_at = $3
            WHERE followee_provider = $1 AND followee_subject = $2 AND status = 'pending'
            RETURNING follower_provider AS provider, follower_subject AS subject`, [account.provider, account.subject, at]);
          accepted = waiting.rowCount;
          for (const requester of waiting.rows) {
            await dropRequestEvent(client, requester, account);
            await addEvent(client, { recipient: account, kind: "follow", actorAccount: requester, at });
            await addEvent(client, { recipient: requester, kind: "follow_accepted", actorAccount: account, at });
          }
        }
        return { private: isPrivate, accepted };
      });
    },

    // --- Perfil social, busca e sugestões ---

    /** O perfil de alguém pelo nome, como o Instagram mostra. */
    async socialProfile(recoveryKey, handle) {
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey);
        const target = await profileByHandle(client, handle, { viewer: account });
        return profileView(client, account, target);
      });
    },

    /** O próprio perfil social, também sem nome de perfil ainda. */
    async mySocialProfile(recoveryKey) {
      return withClient(async (client) => {
        const { player, account } = await actor(client, recoveryKey, { account: true });
        const settings = await settingsOf(client, account);
        const identity = await client.query("SELECT avatar_url FROM player_identities WHERE provider = $1 AND subject = $2", [account.provider, account.subject]);
        return profileView(client, account, {
          ...account,
          handle: settings?.handle ?? null,
          enabled: Boolean(settings?.enabled),
          private: Boolean(settings?.private),
          player_id: player.id,
          avatar_url: identity.rows[0]?.avatar_url,
        });
      });
    },

    /** Busca por nome de perfil: perfis ligados cujo nome começa pelo texto. */
    async searchProfiles(recoveryKey, query) {
      const text = normalizeSearch(query);
      if (!text) throw socialError("busca inválida", 400, "SOCIAL_SEARCH_INVALID");
      return withClient(async (client) => {
        await actor(client, recoveryKey);
        const prefix = `${text.replace(/_/g, "\\_")}%`;
        const result = await client.query(`SELECT s.handle, s.private, i.avatar_url
          FROM profile_settings s
          JOIN player_identities i ON i.provider = s.provider AND i.subject = s.subject
          WHERE s.enabled AND lower(s.handle) LIKE $1
          ORDER BY (lower(s.handle) = $2) DESC, char_length(s.handle), s.handle
          LIMIT ${LIST_MAX}`, [prefix, text]);
        return { profiles: result.rows.map(profileCard) };
      });
    },

    /**
     * Quem seguir: perfis ligados e públicos que a pessoa ainda não segue nem
     * pediu. Primeiro os seguidos por quem ela segue, depois os mais seguidos,
     * depois os com mais pesquisas ativas.
     */
    async followSuggestions(recoveryKey) {
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey);
        const me = account || { provider: "", subject: "" };
        const result = await client.query(`SELECT s.handle, i.avatar_url,
            (SELECT count(*)::integer FROM social_follows mine
               JOIN social_follows theirs ON theirs.follower_provider = mine.followee_provider AND theirs.follower_subject = mine.followee_subject
               WHERE mine.follower_provider = $1 AND mine.follower_subject = $2 AND mine.status = 'accepted'
                 AND theirs.followee_provider = s.provider AND theirs.followee_subject = s.subject AND theirs.status = 'accepted') AS mutual,
            (SELECT count(*)::integer FROM social_follows f WHERE f.followee_provider = s.provider AND f.followee_subject = s.subject AND f.status = 'accepted') AS followers,
            (SELECT count(*)::integer FROM created_surveys c WHERE c.provider = s.provider AND c.subject = s.subject AND c.status = 'active') AS surveys
          FROM profile_settings s
          JOIN player_identities i ON i.provider = s.provider AND i.subject = s.subject
          WHERE s.enabled AND NOT s.private
            AND NOT (s.provider = $1 AND s.subject = $2)
            AND NOT EXISTS (SELECT 1 FROM social_follows f WHERE f.follower_provider = $1 AND f.follower_subject = $2
              AND f.followee_provider = s.provider AND f.followee_subject = s.subject)
          ORDER BY mutual DESC, followers DESC, surveys DESC, s.handle
          LIMIT ${LIST_MAX}`, [me.provider, me.subject]);
        return {
          profiles: result.rows.map((row) => ({
            handle: row.handle,
            avatarUrl: httpsUrl(row.avatar_url),
            mutual: Number(row.mutual),
            followers: Number(row.followers),
            surveys: Number(row.surveys),
          })),
        };
      });
    },

    // --- Fixar (desenho 8) ---

    /** Fixa uma pesquisa do site marcada no perfil ou uma criada pela pessoa. Até 3. */
    async pinSurvey({ recoveryKey, surveyId, now } = {}) {
      const at = instant(now);
      return withClient(async (client) => {
        const { account } = await activeProfile(client, recoveryKey);
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [accountLock("profile", account)]);
        const id = typeof surveyId === "string" ? surveyId.toLowerCase() : "";
        if (isUuid(id)) {
          const row = await createdSurveyRow(client, id);
          if (!sameAccount(row, account) || row.status !== "active") throw surveyNotFound();
        } else {
          if (!photoSurveyById(id, surveys)) throw socialError("pesquisa não encontrada", 404, "SOCIAL_SURVEY_NOT_FOUND");
          const marked = await client.query("SELECT 1 FROM profile_surveys WHERE provider = $1 AND subject = $2 AND survey_id = $3", [account.provider, account.subject, id]);
          if (!marked.rowCount) throw socialError("marque a pesquisa no perfil antes de fixar", 400, "SOCIAL_PIN_INVALID", { reason: "not-marked" });
        }
        const pinned = await pinnedOf(client, account, { clean: true });
        if (!pinned.includes(id)) {
          if (pinned.length >= PIN_LIMIT) throw socialError("até 3 pesquisas fixadas", 409, "SOCIAL_PIN_LIMIT", { pinned });
          await client.query(`INSERT INTO profile_surveys (provider, subject, survey_id, pinned, pinned_at)
            VALUES ($1, $2, $3, true, $4)
            ON CONFLICT (provider, subject, survey_id) DO UPDATE SET pinned = true, pinned_at = EXCLUDED.pinned_at`,
          [account.provider, account.subject, id, at]);
        }
        return { pinned: await pinnedOf(client, account) };
      });
    },

    /** Desafixa. A pesquisa do site continua marcada. */
    async unpinSurvey({ recoveryKey, surveyId } = {}) {
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [accountLock("profile", account)]);
        const id = typeof surveyId === "string" ? surveyId.toLowerCase() : "";
        if (isUuid(id)) {
          await client.query("DELETE FROM profile_surveys WHERE provider = $1 AND subject = $2 AND survey_id = $3", [account.provider, account.subject, id]);
        } else {
          await client.query("UPDATE profile_surveys SET pinned = false, pinned_at = NULL WHERE provider = $1 AND subject = $2 AND survey_id = $3", [account.provider, account.subject, id]);
        }
        return { pinned: await pinnedOf(client, account) };
      });
    },

    // --- Pesquisas criadas (escolhas 2, 3 e 5) ---

    /** Antes de ler a foto: sessão válida e cadastro com CPF. Só lê. */
    async checkUploader(recoveryKey) {
      await withClient((client) => actor(client, recoveryKey, { registered: true }));
    },

    /** Envia uma foto. Ela fica da pessoa até entrar numa pesquisa; sem pesquisa, sai em 24 h. */
    async uploadPhoto({ recoveryKey, type, bytes, now } = {}) {
      const photo = checkPhotoUpload({ type, bytes });
      const at = instant(now);
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { registered: true });
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [accountLock("social-photos", account)]);
        // As fotos esperando há mais de 24 h saem, de todas as contas.
        await client.query("DELETE FROM social_photos WHERE survey_id IS NULL AND uploaded_at < $1",
          [new Date(at.getTime() - PENDING_PHOTO_TTL_HOURS * 60 * 60 * 1000)]);
        const pending = await client.query("SELECT count(*)::integer AS total FROM social_photos WHERE provider = $1 AND subject = $2 AND survey_id IS NULL",
          [account.provider, account.subject]);
        if (Number(pending.rows[0].total) >= PENDING_PHOTO_LIMIT) {
          throw socialError("fotos demais esperando pesquisa; crie a pesquisa ou espere", 429, "SOCIAL_UPLOAD_LIMIT");
        }
        const used = await client.query(`SELECT COALESCE(sum(cardinality(photo_ids)), 0)::integer AS total FROM created_surveys
          WHERE provider = $1 AND subject = $2 AND created_at > $3`, [account.provider, account.subject, new Date(at.getTime() - DAY_MS)]);
        if (Number(pending.rows[0].total) + Number(used.rows[0].total) >= PHOTOS_PER_DAY) {
          throw socialError("fotos demais em 24 horas", 429, "SOCIAL_UPLOAD_DAILY_LIMIT");
        }
        const id = randomUUID();
        await client.query("INSERT INTO social_photos (id, provider, subject, mime, bytes, uploaded_at) VALUES ($1, $2, $3, $4, $5, $6)",
          [id, account.provider, account.subject, photo.type, photo.bytes, at]);
        return { photoId: id, type: photo.type, bytes: photo.bytes.length };
      });
    },

    /** Cria a pesquisa com o título e as fotos enviadas pela própria conta, na ordem dada. */
    async createSurvey({ recoveryKey, title, photoIds, now } = {}) {
      const checked = validateCreatedSurvey({ title, photoIds });
      if (!checked.ok) throw invalidSurvey(checked.reason);
      const at = instant(now);
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { registered: true });
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [accountLock("social-photos", account)]);
        const recent = await client.query("SELECT count(*)::integer AS total FROM created_surveys WHERE provider = $1 AND subject = $2 AND created_at > $3",
          [account.provider, account.subject, new Date(at.getTime() - DAY_MS)]);
        if (Number(recent.rows[0].total) >= CREATED_SURVEYS_PER_DAY) {
          throw socialError("pesquisas demais em 24 horas", 429, "SOCIAL_CREATE_LIMIT");
        }
        const { photoIds: ids, title: clean } = checked.value;
        const own = await client.query(`SELECT id FROM social_photos
          WHERE id = ANY($1::uuid[]) AND provider = $2 AND subject = $3 AND survey_id IS NULL FOR UPDATE`,
        [ids, account.provider, account.subject]);
        if (own.rowCount !== ids.length) throw invalidSurvey("photos");
        const id = randomUUID();
        await client.query(`INSERT INTO created_surveys (id, provider, subject, title, photo_ids, status, created_at, status_changed_at)
          VALUES ($1, $2, $3, $4, $5, 'active', $6, $6)`, [id, account.provider, account.subject, clean, ids, at]);
        await client.query(`UPDATE social_photos p SET survey_id = $1, position = list.position - 1
          FROM unnest($2::uuid[]) WITH ORDINALITY AS list(photo_id, position)
          WHERE p.id = list.photo_id`, [id, ids]);
        return surveyView((await createdSurveyRow(client, id)), true);
      });
    },

    /** A pesquisa criada, para quem a vê. */
    async createdSurvey(recoveryKey, surveyId) {
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey);
        const { row, mine } = await visibleSurvey(client, account, surveyId);
        return surveyView(row, mine);
      });
    },

    /** Quem criou apaga: some de todo lugar, as fotos saem do banco e as respostas ficam como estão. */
    async deleteSurvey({ recoveryKey, surveyId, now } = {}) {
      const at = instant(now);
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        const row = await createdSurveyRow(client, surveyId);
        if (!sameAccount(row, account)) throw surveyNotFound();
        await client.query("UPDATE created_surveys SET status = 'deleted', status_changed_at = $2 WHERE id = $1", [row.id, at]);
        await client.query("DELETE FROM social_photos WHERE survey_id = $1", [row.id]);
        await client.query("DELETE FROM profile_surveys WHERE survey_id = $1", [row.id]);
        return { id: row.id, status: "deleted" };
      });
    },

    /** Qualquer conta que vê a pesquisa denuncia, uma vez. Repetir não muda nada. */
    async reportSurvey({ recoveryKey, surveyId, reason, now } = {}) {
      const why = reason === undefined ? "outro" : reason;
      if (!REPORT_REASONS.includes(why)) throw socialError("motivo inválido", 400, "SOCIAL_REPORT_INVALID", { reason: "reason" });
      const at = instant(now);
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        const { row, mine } = await visibleSurvey(client, account, surveyId);
        if (mine) throw socialError("não dá para denunciar a própria pesquisa", 400, "SOCIAL_REPORT_INVALID", { reason: "own" });
        await client.query(`INSERT INTO social_reports (survey_id, provider, subject, reason, reported_at)
          VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`, [row.id, account.provider, account.subject, why, at]);
        return { id: row.id, reported: true };
      });
    },

    /** Para a equipe (script, sem rota): as denunciadas ainda no ar, com quantas denúncias. */
    async reportedSurveys() {
      const result = await pool.query(`SELECT c.id, c.title, c.status, count(r.*)::integer AS reports, max(r.reported_at) AS last_report
        FROM created_surveys c JOIN social_reports r ON r.survey_id = c.id
        WHERE c.status = 'active'
        GROUP BY c.id ORDER BY reports DESC, last_report DESC`);
      return result.rows.map((row) => ({ id: row.id, title: row.title, reports: Number(row.reports), lastReport: iso(row.last_report) }));
    },

    /** Para a equipe (script, sem rota): tira do ar. Quem criou ainda vê, marcada como tirada do ar. */
    async takeDownSurvey(surveyId, { now } = {}) {
      if (!isUuid(surveyId)) throw surveyNotFound();
      return withClient(async (client) => {
        const result = await client.query(`UPDATE created_surveys SET status = 'removed', status_changed_at = $2
          WHERE id = $1 AND status = 'active' RETURNING id`, [surveyId, instant(now)]);
        if (!result.rowCount) throw surveyNotFound();
        await client.query("DELETE FROM profile_surveys WHERE survey_id = $1", [surveyId]);
        return { id: surveyId, status: "removed" };
      });
    },

    /** A foto, para quem vê a pesquisa dela; enviada e sem pesquisa, só para quem enviou. */
    async socialPhoto(recoveryKey, photoId) {
      if (!isUuid(photoId)) throw photoNotFound();
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey);
        const result = await client.query("SELECT provider, subject, mime, bytes, survey_id FROM social_photos WHERE id = $1", [photoId]);
        const row = result.rows[0];
        if (!row) throw photoNotFound();
        if (row.survey_id) {
          try {
            await visibleSurvey(client, account, row.survey_id);
          } catch {
            throw photoNotFound();
          }
        } else if (!sameAccount(row, account)) {
          throw photoNotFound();
        }
        return { type: row.mime, bytes: row.bytes };
      });
    },

    /** Sorteio da pesquisa criada: o mesmo do site, em duelos de 2 fotos. */
    async createdSurveyDraw(recoveryKey, surveyId, { now, next } = {}) {
      const { row, engine } = await createdSurveyEngine(surveyId);
      return engine.photoSurveyDraw(recoveryKey, row.id, { now: instant(now), ...(next === undefined ? {} : { next }) });
    },

    /**
     * Resposta da pesquisa criada: a mesma validação do site. A primeira avisa quem criou.
     * `duelMs` (ICM 86, #373), o tempo de cada duelo, segue como veio: é só guardado.
     */
    async createdSurveyRespond({ recoveryKey, surveyId, answerId, pickIds, championId, superIds, duelMs, round, now } = {}) {
      const at = instant(now);
      const { row, engine } = await createdSurveyEngine(surveyId);
      const result = await engine.photoSurveyRespond({
        recoveryKey, surveyId: row.id, answerId, pickIds, championId, now: at,
        ...(superIds === undefined ? {} : { superIds }), ...(duelMs === undefined ? {} : { duelMs }), ...(round === undefined ? {} : { round }),
      });
      if (result.status === "created" && result.round === 1) await recordAnswer(recoveryKey, row, at);
      return result;
    },

    /**
     * O resultado da própria pessoa na pesquisa criada (ICM 81, #360): o mesmo
     * de `GET /api/photo-surveys/:id/result`, só com as escolhas dela. As
     * recusas são as do sorteio (sessão, cadastro, quem vê). Quem criou
     * também tem o dela (ICM 84, #369).
     */
    async createdSurveyResult(recoveryKey, surveyId) {
      const { row, engine } = await createdSurveyEngine(surveyId);
      return engine.photoSurveyResult(recoveryKey, row.id);
    },

    /**
     * Insights de quem criou (escolha 4): pessoas, rodadas e ranking somado em
     * blocos de 5 pessoas. Cada pessoa é a identidade (jogador mais os
     * incorporados a ele), e em cada rodada vale a resposta mais antiga. As
     * respostas de quem criou ficam de fora (ICM 84, #369): ela as conhece, e
     * com elas o bloco de 5 seria a soma de 4 outras pessoas.
     *
     * Com o reconhecimento (ICM 90, #382), três contagens de pessoas a mais,
     * sem escolha de ninguém: `last24h` (a primeira resposta nas últimas 24
     * horas), `fromSuggestions` (quem tocou numa sugestão da faixa "A seguir"
     * que levava a esta pesquisa, fora quem criou) e `nextMilestone`. O
     * superlike de cada foto já vem no ranking, das mesmas pessoas e rodadas.
     * Só lê.
     */
    async surveyInsights(recoveryKey, surveyId, { now } = {}) {
      const at = instant(now);
      return withClient(async (client) => {
        const { player, account } = await actor(client, recoveryKey, { account: true });
        const row = await createdSurveyRow(client, surveyId);
        if (!sameAccount(row, account)) throw surveyNotFound();
        const people = await surveyPeople(client, row.id, null, player.id);
        const definition = createdPhotoSurvey({ id: row.id, title: row.title, photoIds: row.photo_ids });
        // Pessoas diferentes, pela identidade, como em `surveyPeople`. O toque
        // é de quem estava num duelo: tocar não quer dizer que respondeu.
        const taps = await client.query(`SELECT count(DISTINCT COALESCE(l.player_id, t.player_id))::integer AS total
          FROM survey_suggestion_taps t
          LEFT JOIN player_history_links l ON l.source_player_id = t.player_id
          WHERE t.to_survey_id = $1 AND COALESCE(l.player_id, t.player_id) <> $2::uuid`, [row.id, player.id]);
        const summary = creatorInsights(definition, people, { now: at, fromSuggestions: Number(taps.rows[0].total) });
        return { surveyId: row.id, status: row.status, ...summary };
      });
    },

    // --- Feed (escolha 7) e atividade (desenho 10) ---

    /** O feed da pessoa, paginado por posição. */
    async feed(recoveryKey, { cursor, limit, now } = {}) {
      const start = cursor === undefined ? 0 : Number(cursor);
      const size = limit === undefined ? FEED_PAGE_DEFAULT : Number(limit);
      if (!Number.isSafeInteger(start) || start < 0) throw socialError("cursor inválido", 400, "SOCIAL_FEED_INVALID", { reason: "cursor" });
      if (!Number.isSafeInteger(size) || size < 1 || size > FEED_PAGE_MAX) throw socialError("limite inválido", 400, "SOCIAL_FEED_INVALID", { reason: "limit" });
      const at = instant(now);
      return withClient(async (client) => {
        const { player, account } = await actor(client, recoveryKey);
        const me = account || { provider: "", subject: "" };
        const followed = await client.query(`SELECT ${SURVEY_COLUMNS} ${SURVEY_JOINS}
          JOIN social_follows f ON f.followee_provider = c.provider AND f.followee_subject = c.subject
          WHERE f.follower_provider = $1 AND f.follower_subject = $2 AND f.status = 'accepted'
            AND c.status = 'active' AND s.enabled
            AND NOT EXISTS (SELECT 1 FROM photo_survey_responses r WHERE r.survey_id = c.id::text
              AND r.player_id IN (SELECT $3::uuid UNION ALL SELECT source_player_id FROM player_history_links WHERE player_id = $3))
          ORDER BY c.created_at DESC, c.id LIMIT ${FEED_FOLLOWING_MAX}`, [me.provider, me.subject, player.id]);
        const suggested = await client.query(`SELECT ${SURVEY_COLUMNS} ${SURVEY_JOINS}
          WHERE c.status = 'active' AND s.enabled AND NOT s.private
            AND NOT (c.provider = $1 AND c.subject = $2)
            AND NOT EXISTS (SELECT 1 FROM social_follows f WHERE f.follower_provider = $1 AND f.follower_subject = $2
              AND f.followee_provider = c.provider AND f.followee_subject = c.subject AND f.status = 'accepted')
            AND NOT EXISTS (SELECT 1 FROM photo_survey_responses r WHERE r.survey_id = c.id::text
              AND r.player_id IN (SELECT $3::uuid UNION ALL SELECT source_player_id FROM player_history_links WHERE player_id = $3))
          ORDER BY c.created_at DESC, c.id LIMIT ${FEED_SUGGESTED_MAX * 3}`, [me.provider, me.subject, player.id]);
        const createdIds = [...followed.rows, ...suggested.rows].map((row) => row.id);
        const answered = await answeredBy(client, player.id, surveys.map((survey) => survey.id));
        const recent = await responsesSince(client, createdIds, new Date(at.getTime() - DAY_MS));
        const following = followed.rows
          .map((row) => ({ ...surveySummary(row), responses24h: recent.get(row.id) || 0 }));
        const suggestions = suggested.rows
          .map((row) => ({ row, recent: recent.get(row.id) || 0 }))
          .sort((left, right) => right.recent - left.recent
            || new Date(right.row.created_at) - new Date(left.row.created_at)
            || (left.row.id < right.row.id ? -1 : 1))
          .slice(0, FEED_SUGGESTED_MAX)
          .map(({ row }) => surveySummary(row));
        // Escolha 6: sem anunciante, o patrocinado é pesquisa do próprio
        // PoliMatch, primeiro as que a pessoa ainda não respondeu.
        const open = surveys.filter((survey) => photoSurveyStatus(survey, at) === "open");
        const sponsored = [...open.filter((survey) => !answered.has(survey.id)), ...open.filter((survey) => answered.has(survey.id))]
          .map((survey) => ({ surveyId: survey.id, subject: survey.subject, question: survey.question, note: survey.note ?? "" }));
        const items = buildFeed({ following, suggested: suggestions, sponsored, now: at })
          .map((item) => (item.kind === "following" ? { kind: item.kind, survey: stripScore(item.survey) } : item));
        const page = items.slice(start, start + size);
        return { items: page, nextCursor: start + size < items.length ? String(start + size) : null };
      });
    },

    /**
     * Atividade (desenho 10): quem começou a seguir, quem pediu, quem aceitou,
     * quem respondeu a pesquisa da pessoa e pesquisas novas de quem ela segue.
     * Quem não tem perfil ligado aparece sem nome. `before` pagina pelo tempo.
     *
     * Marcos (ICM 90, #382): quando uma pesquisa criada pela pessoa, no ar,
     * chega a um dos números de `MILESTONES`, entra um item `milestone`, com
     * `count` e a hora do aviso de resposta que completou o número. Ele é
     * montado aqui, na leitura, dos avisos `answer` (um por pessoa por
     * pesquisa); nada é gravado.
     */
    async activity(recoveryKey, { before } = {}) {
      const until = before === undefined ? null : new Date(String(before));
      if (until && Number.isNaN(until.getTime())) throw socialError("cursor inválido", 400, "SOCIAL_ACTIVITY_INVALID", { reason: "before" });
      return withClient(async (client) => {
        const { account } = await actor(client, recoveryKey, { account: true });
        const limitAt = until || new Date("9999-12-31T00:00:00.000Z");
        const events = await client.query(`SELECT e.kind, e.created_at, e.survey_id, a.handle, a.enabled, ai.avatar_url, c.title, c.status
          FROM social_events e
          LEFT JOIN profile_settings a ON a.provider = e.actor_provider AND a.subject = e.actor_subject
          LEFT JOIN player_identities ai ON ai.provider = e.actor_provider AND ai.subject = e.actor_subject
          LEFT JOIN created_surveys c ON c.id = e.survey_id
          WHERE e.recipient_provider = $1 AND e.recipient_subject = $2 AND e.created_at < $3
          ORDER BY e.created_at DESC, e.id DESC LIMIT ${ACTIVITY_PAGE}`, [account.provider, account.subject, limitAt]);
        const fresh = await client.query(`SELECT ${SURVEY_COLUMNS} ${SURVEY_JOINS}
          JOIN social_follows f ON f.followee_provider = c.provider AND f.followee_subject = c.subject
          WHERE f.follower_provider = $1 AND f.follower_subject = $2 AND f.status = 'accepted'
            AND c.status = 'active' AND s.enabled AND c.created_at < $3
          ORDER BY c.created_at DESC, c.id LIMIT ${ACTIVITY_PAGE}`, [account.provider, account.subject, limitAt]);
        // O número de ordem de cada aviso de resposta dentro da pesquisa dele;
        // os que caem num marco viram item. Pesquisa apagada ou tirada do ar
        // não gera marco.
        const reached = await client.query(`SELECT m.survey_id, m.reached, m.created_at, c.title
          FROM (
            SELECT e.survey_id, e.created_at,
              row_number() OVER (PARTITION BY e.survey_id ORDER BY e.created_at, e.id) AS reached
            FROM social_events e
            WHERE e.recipient_provider = $1 AND e.recipient_subject = $2 AND e.kind = 'answer'
              -- Só os avisos antes da página: a ordem é pela hora, então a
              -- numeração dos mais antigos não muda.
              AND e.created_at < $3
          ) m
          JOIN created_surveys c ON c.id = m.survey_id
          WHERE m.reached = ANY($4::bigint[]) AND m.created_at < $3
            AND c.status = 'active' AND c.provider = $1 AND c.subject = $2
          ORDER BY m.created_at DESC, m.survey_id LIMIT ${ACTIVITY_PAGE}`, [account.provider, account.subject, limitAt, [...MILESTONES]]);
        // O marco vem antes do aviso que o completou (a mesma hora): na lista,
        // da mais nova para a mais antiga, ele fica logo acima desse aviso.
        const all = [
          ...reached.rows.map((row) => ({
            kind: "milestone",
            actor: null,
            survey: { id: row.survey_id, title: row.title },
            at: iso(row.created_at),
            count: Number(row.reached),
          })),
          ...events.rows.map((row) => ({
            kind: row.kind,
            actor: row.enabled ? { handle: row.handle, avatarUrl: httpsUrl(row.avatar_url) } : null,
            survey: row.survey_id && row.status && row.status !== "deleted" ? { id: row.survey_id, title: row.title } : null,
            at: iso(row.created_at),
          })),
          ...fresh.rows.map((row) => ({
            kind: "new_survey",
            actor: { handle: row.handle, avatarUrl: httpsUrl(row.avatar_url) },
            survey: { id: row.id, title: row.title },
            at: iso(row.created_at),
          })),
        ].sort((left, right) => Date.parse(right.at) - Date.parse(left.at));
        // A página fecha em ACTIVITY_PAGE itens, sem separar itens da mesma
        // hora: o marco e o aviso que o completou ficam na mesma página (a
        // seguinte começa antes dessa hora, e o que ficasse para trás se perderia).
        let size = Math.min(all.length, ACTIVITY_PAGE);
        while (size < all.length && all[size].at === all[size - 1].at) size += 1;
        const items = all.slice(0, size);
        return { items, nextBefore: items.length >= ACTIVITY_PAGE ? items.at(-1).at : null };
      });
    },

    // --- Toque em sugestão (ICM 87, decisão 0016) ---

    /**
     * Guarda o toque numa sugestão da faixa "A seguir": de qual pesquisa a
     * pessoa saiu, para qual foi, o que havia na faixa e a posição tocada. É
     * dado de interesse, não é voto: nada aqui muda ponto, ordem, feed ou
     * insights, e nenhuma rota lê o que foi guardado.
     *
     * Só quem entrou com Google e fez o cadastro com CPF chega a um duelo:
     * a rota pede o mesmo, e a sessão de visitante não grava toque. As duas
     * pesquisas precisam existir: uma do site, ou uma criada, em qualquer
     * estado (quem toca pode estar saindo de uma pesquisa que acabou de ser
     * apagada). Passado o teto do dia, responde igual e não grava.
     */
    async suggestionTap({ recoveryKey, fromSurveyId, toSurveyId, shownIds, position, now } = {}) {
      const checked = validateSuggestionTap({ fromSurveyId, toSurveyId, shownIds, position });
      if (!checked.ok) throw invalidSuggestion(checked.reason);
      const tap = checked.value;
      const at = instant(now);
      return withClient(async (client) => {
        const { player } = await actor(client, recoveryKey, { registered: true });
        const ends = [["from", tap.fromSurveyId], ["to", tap.toSurveyId]];
        const createdIds = ends.map(([, id]) => id).filter((id) => !photoSurveyById(id, surveys) && isUuid(id));
        const created = createdIds.length
          ? new Set((await client.query("SELECT id FROM created_surveys WHERE id = ANY($1::uuid[])", [createdIds])).rows.map((row) => row.id))
          : new Set();
        for (const [reason, id] of ends) {
          if (!photoSurveyById(id, surveys) && !created.has(id)) throw invalidSuggestion(reason);
        }
        // A trava por jogador de findPlayer vale até o fim desta transação:
        // dois toques do mesmo jogador não contam o dia ao mesmo tempo.
        const recent = await client.query("SELECT count(*)::integer AS total FROM survey_suggestion_taps WHERE player_id = $1 AND tapped_at > $2",
          [player.id, new Date(at.getTime() - DAY_MS)]);
        if (Number(recent.rows[0].total) < SUGGESTION_TAPS_DAILY_MAX) {
          await client.query(`INSERT INTO survey_suggestion_taps (player_id, from_survey_id, to_survey_id, shown_ids, position, tapped_at)
            VALUES ($1, $2, $3, $4, $5, $6)`, [player.id, tap.fromSurveyId, tap.toSurveyId, tap.shownIds, tap.position, at]);
        }
        return { ok: true };
      });
    },
  };
}

// `responses24h` serve só para ordenar: não sai no feed.
function stripScore({ responses24h: _ignored, ...survey }) {
  return survey;
}

import { createHmac } from "node:crypto";
import { isCityOfState } from "../../shared/municipios.js";
import { AGE_RANGES, CONSENT_VERSION, CONSENT_VERSION_PREVIOUS, GENDERS, STATES } from "../../shared/registration.js";
import { editionWindow, editorialDateKey } from "./daily-session.js";

// Cadastro com CPF (ICM 71, #336). Quem responde uma pesquisa por foto
// precisa de conta Google com cadastro. Este módulo nunca recebe o número do
// CPF: a rota entrega o código já calculado, e só ele é guardado.
//
// Desde a ICM 88 (#377, decisão 0017) o cadastro guarda a cidade (o código do
// município no IBGE) e cada aceite fica num histórico, com a versão do texto
// e a hora: o do cadastro e o de cada atualização. Quem já tinha cadastro
// atualiza o estado, a cidade e o aceite sem informar o CPF de novo. O
// cadastro com o texto de antes, sem cidade, continua aceito: é o do
// aplicativo que ficou em cache.

export const REGISTRATION_CITY_MIGRATION_ID = "2026-12-05-registration-city-consent-v2";

const CPF_KEY_LABEL = "polimatch:cpf-registration:v1";
const CPF_HASH_PATTERN = /^[0-9a-f]{64}$/;

/** Pedidos de cadastro por conta em cada dia editorial de São Paulo. */
export const REGISTRATION_ATTEMPTS_PER_DAY = 5;

/**
 * O código que representa um CPF no banco. A chave é derivada do segredo do
 * servidor com um rótulo próprio, para o mesmo texto não dar o mesmo código
 * que o pseudônimo de rede. Trocar o segredo muda todos os códigos: antes de
 * trocar é preciso migrar os cadastros.
 */
export function cpfPseudonym(digits, secret) {
  if (!secret) throw new Error("VOTER_NETWORK_SECRET é obrigatório");
  if (typeof digits !== "string" || !/^\d{11}$/.test(digits)) throw new Error("CPF deve chegar com onze dígitos");
  const key = createHmac("sha256", String(secret)).update(CPF_KEY_LABEL).digest();
  return createHmac("sha256", key).update(digits).digest("hex");
}

function registrationError(message, status, code, extra = {}) {
  return Object.assign(new Error(message), { status, code }, extra);
}

export const registrationRequiredError = () => registrationError(
  "cadastro com CPF obrigatório para responder",
  403,
  "CPF_REGISTRATION_REQUIRED",
);

// Migração aditiva: só cria tabelas e uma coluna. O cadastro pertence à conta
// (provider + subject), não ao jogador ativo, que pode mudar quando dois
// históricos são reunidos.
//
// ICM 88 (#377): `city_code` nasce nula para quem ainda não informou a
// cidade. `cpf_consent_events` guarda um registro por aceite; cada conta tem
// no máximo um por versão do texto. Cada cadastro que já existia ganha o
// registro do aceite que tinha, com a versão e a hora que estão na linha
// dele. Esse preenchimento roda a cada instalação e só entra onde falta: um
// cadastro gravado por um servidor de antes, depois da migração, ganha o
// registro dele na instalação seguinte. O `WHERE NOT EXISTS` deixa de fora
// quem já tem o registro, e assim a instalação repetida não gasta um número
// da sequência por cadastro; o índice único continua segurando a repetição
// de dois servidores que sobem ao mesmo tempo.
// Nenhuma coluna de antes muda e nenhuma linha é apagada.
export async function installRegistrationSchema(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS cpf_registrations (
      provider text NOT NULL,
      subject text NOT NULL,
      cpf_hmac char(64) NOT NULL UNIQUE CHECK (cpf_hmac ~ '^[0-9a-f]{64}$'),
      age_range text NOT NULL CHECK (age_range <> ''),
      gender text NOT NULL CHECK (gender <> ''),
      state char(2) NOT NULL CHECK (state ~ '^[A-Z]{2}$'),
      consent_version text NOT NULL CHECK (consent_version <> ''),
      consented_at timestamptz NOT NULL,
      registered_at timestamptz NOT NULL,
      PRIMARY KEY (provider, subject),
      FOREIGN KEY (provider, subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cpf_registration_attempts (
      provider text NOT NULL,
      subject text NOT NULL,
      day date NOT NULL,
      used integer NOT NULL DEFAULT 0 CHECK (used >= 0),
      PRIMARY KEY (provider, subject, day)
    );

    INSERT INTO schema_migrations(id) VALUES ('2026-11-16-cpf-registration-v1') ON CONFLICT DO NOTHING;

    ALTER TABLE cpf_registrations ADD COLUMN IF NOT EXISTS city_code integer
      CHECK (city_code IS NULL OR city_code BETWEEN 1000000 AND 9999999);

    CREATE TABLE IF NOT EXISTS cpf_consent_events (
      id bigserial PRIMARY KEY,
      provider text NOT NULL,
      subject text NOT NULL,
      consent_version text NOT NULL CHECK (consent_version <> ''),
      accepted_at timestamptz NOT NULL,
      UNIQUE (provider, subject, consent_version),
      FOREIGN KEY (provider, subject) REFERENCES player_identities (provider, subject) ON DELETE CASCADE
    );

    INSERT INTO cpf_consent_events (provider, subject, consent_version, accepted_at)
    SELECT registration.provider, registration.subject, registration.consent_version, registration.consented_at
    FROM cpf_registrations registration
    WHERE NOT EXISTS (
      SELECT 1 FROM cpf_consent_events recorded
      WHERE recorded.provider = registration.provider
        AND recorded.subject = registration.subject
        AND recorded.consent_version = registration.consent_version
    )
    ORDER BY registration.registered_at, registration.provider, registration.subject
    ON CONFLICT (provider, subject, consent_version) DO NOTHING;

    INSERT INTO schema_migrations(id) VALUES ('${REGISTRATION_CITY_MIGRATION_ID}') ON CONFLICT DO NOTHING;
  `);
}

/** A conta Google do jogador tem cadastro com CPF. */
export async function hasCpfRegistration(client, playerId) {
  const result = await client.query(`SELECT 1 FROM cpf_registrations registration
    JOIN player_identities identity
      ON identity.provider = registration.provider AND identity.subject = registration.subject
    WHERE identity.player_id = $1`, [playerId]);
  return result.rowCount > 0;
}

/**
 * O cadastro está em dia (ICM 88, #377): a versão aceita é a atual e há cidade.
 * É a única regra de "em dia": a leitura do sorteio e a rota de atualização
 * usam esta função.
 */
export const registrationIsCurrent = (row) => row?.consent_version === CONSENT_VERSION
  && row.city_code !== null && row.city_code !== undefined;

/**
 * O que o sorteio diz à pessoa sobre o cadastro dela: `{ current: true }`, ou
 * `{ current: false, state }` com o estado que ela informou, para a tela de
 * atualização já abrir com ele. `null` sem cadastro. Nada do CPF e nada da
 * cidade saem daqui.
 */
export async function cpfRegistrationStatus(client, playerId) {
  const result = await client.query(`SELECT registration.state, registration.city_code, registration.consent_version
    FROM cpf_registrations registration
    JOIN player_identities identity
      ON identity.provider = registration.provider AND identity.subject = registration.subject
    WHERE identity.player_id = $1`, [playerId]);
  if (!result.rowCount) return null;
  const row = result.rows[0];
  return registrationIsCurrent(row) ? { current: true } : { current: false, state: String(row.state) };
}

/**
 * Para as rotas que só valem para quem tem cadastro. Roda dentro da transação
 * de quem chama. Devolve o que `cpfRegistrationStatus` diz do cadastro, para
 * quem quiser mandar junto da resposta sem ler o banco de novo.
 */
export async function requireCpfRegistration(client, playerId) {
  const status = await cpfRegistrationStatus(client, playerId);
  if (!status) throw registrationRequiredError();
  return status;
}

// Um registro por aceite. A conta só tem um por versão: repetir não grava.
async function recordConsent(client, { provider, subject, consentVersion, at }) {
  await client.query(`INSERT INTO cpf_consent_events (provider, subject, consent_version, accepted_at)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (provider, subject, consent_version) DO NOTHING`, [provider, subject, consentVersion, at]);
}

const listed = (list, value) => typeof value === "string" && list.some((item) => item.id === value);

export function registrationStore({ pool, findPlayer, clock = () => new Date() }) {
  return {
    /**
     * Grava o cadastro da conta. Devolve `created`, ou `alreadyRegistered`
     * quando a conta repete o próprio CPF. As recusas saem como erro, depois
     * de a tentativa ter sido contada.
     */
    async registerCpf({ recoveryKey, cpfHash, ageRange, gender, state, cityCode = null, consentVersion, now } = {}) {
      // A rota já conferiu tudo com as regras de shared/; aqui é a última barreira.
      if (typeof cpfHash !== "string" || !CPF_HASH_PATTERN.test(cpfHash)) throw registrationError("cadastro inválido", 400, "CPF_INVALID");
      if (!listed(AGE_RANGES, ageRange) || !listed(GENDERS, gender) || !STATES.includes(state)) {
        throw registrationError("cadastro inválido", 400, "REGISTRATION_INVALID");
      }
      // Só duas versões entram: a atual, com a cidade do estado, e a de antes
      // (o aplicativo em cache), sem cidade.
      if (consentVersion !== CONSENT_VERSION && consentVersion !== CONSENT_VERSION_PREVIOUS) {
        throw registrationError("texto de consentimento desatualizado", 400, "CONSENT_VERSION_MISMATCH");
      }
      if (consentVersion === CONSENT_VERSION ? !isCityOfState(state, cityCode) : cityCode !== null) {
        throw registrationError("cadastro inválido", 400, "REGISTRATION_INVALID");
      }
      const at = now instanceof Date ? now : clock();
      const day = editorialDateKey(at);
      const client = await pool.connect();
      let refusal = null;
      let result = null;
      try {
        await client.query("BEGIN");
        // findPlayer trava `player:<id>`: dois pedidos da mesma conta entram em fila.
        const player = await findPlayer(client, recoveryKey);
        const identity = await client.query(
          "SELECT provider, subject FROM player_identities WHERE provider = 'google' AND player_id = $1",
          [player.id],
        );
        if (!identity.rowCount) throw registrationError("entre com Google para se cadastrar", 403, "GOOGLE_ACCOUNT_REQUIRED");
        const { provider, subject } = identity.rows[0];
        const mine = await client.query(
          "SELECT cpf_hmac, registered_at FROM cpf_registrations WHERE provider = $1 AND subject = $2",
          [provider, subject],
        );
        if (mine.rowCount) {
          if (mine.rows[0].cpf_hmac !== cpfHash) throw registrationError("esta conta já tem cadastro", 409, "REGISTRATION_EXISTS");
          result = { status: "alreadyRegistered", registeredAt: new Date(mine.rows[0].registered_at).toISOString() };
        } else {
          const attempt = await client.query(`INSERT INTO cpf_registration_attempts (provider, subject, day, used)
            VALUES ($1, $2, $3::date, 1)
            ON CONFLICT (provider, subject, day) DO UPDATE SET used = cpf_registration_attempts.used + 1
            RETURNING used`, [provider, subject, day]);
          if (Number(attempt.rows[0].used) > REGISTRATION_ATTEMPTS_PER_DAY) {
            const retryAfterSeconds = Math.max(1, Math.ceil((Date.parse(editionWindow(day).closesAt) - at.getTime()) / 1000));
            throw registrationError("muitas tentativas de cadastro hoje", 429, "REGISTRATION_ATTEMPT_LIMIT", { retryAfterSeconds });
          }
          // Se outra conta gravar o mesmo CPF ao mesmo tempo, o índice único
          // segura este pedido até ela terminar, e aqui nada é gravado.
          const inserted = await client.query(`INSERT INTO cpf_registrations
              (provider, subject, cpf_hmac, age_range, gender, state, consent_version, consented_at, registered_at, city_code)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9)
            ON CONFLICT (cpf_hmac) DO NOTHING
            RETURNING registered_at`, [provider, subject, cpfHash, ageRange, gender, state, consentVersion, at, cityCode]);
          if (inserted.rowCount) {
            // O aceite do cadastro entra no histórico, na mesma transação.
            await recordConsent(client, { provider, subject, consentVersion, at });
            result = { status: "created", registeredAt: new Date(inserted.rows[0].registered_at).toISOString() };
          }
          // A tentativa fica contada: a recusa só sai depois do COMMIT.
          else refusal = registrationError("este CPF já tem cadastro em outra conta", 409, "CPF_ALREADY_REGISTERED");
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
      if (refusal) throw refusal;
      return result;
    },

    /**
     * Atualização do cadastro de quem já se cadastrou (ICM 88, #377): grava o
     * estado, a cidade, a versão atual do aceite e a hora, e põe o aceite no
     * histórico. O CPF não entra. Vale uma vez por versão do aceite: com o
     * cadastro já em dia, responde igual e não muda nada. Sem cadastro, a
     * recusa de sempre.
     *
     * O aceite que a linha tinha vai para o histórico antes de ser trocado,
     * com a versão e a hora dela. Quase sempre ele já está lá e nada é
     * gravado. Falta quando a linha foi escrita por um servidor de antes
     * depois da migração e a pessoa atualiza antes da instalação seguinte:
     * sem isso, a troca apagaria o único registro do aceite antigo.
     */
    async updateRegistration({ recoveryKey, state, cityCode, consentVersion, now } = {}) {
      // A rota já conferiu tudo com as regras de shared/; aqui é a última barreira.
      if (consentVersion !== CONSENT_VERSION) throw registrationError("texto de consentimento desatualizado", 400, "CONSENT_VERSION_MISMATCH");
      if (!STATES.includes(state) || !isCityOfState(state, cityCode)) throw registrationError("cadastro inválido", 400, "REGISTRATION_INVALID");
      const at = now instanceof Date ? now : clock();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        // findPlayer trava `player:<id>`: dois pedidos da mesma conta entram em fila.
        const player = await findPlayer(client, recoveryKey);
        const mine = await client.query(`SELECT registration.provider, registration.subject, registration.city_code, registration.consent_version, registration.consented_at
          FROM cpf_registrations registration
          JOIN player_identities identity
            ON identity.provider = registration.provider AND identity.subject = registration.subject
          WHERE identity.player_id = $1
          FOR UPDATE OF registration`, [player.id]);
        if (!mine.rowCount) throw registrationRequiredError();
        const row = mine.rows[0];
        if (!registrationIsCurrent(row)) {
          await recordConsent(client, { provider: row.provider, subject: row.subject, consentVersion: row.consent_version, at: row.consented_at });
          await client.query(`UPDATE cpf_registrations
            SET state = $3, city_code = $4, consent_version = $5, consented_at = $6
            WHERE provider = $1 AND subject = $2`, [row.provider, row.subject, state, cityCode, consentVersion, at]);
          await recordConsent(client, { provider: row.provider, subject: row.subject, consentVersion, at });
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
      return { updated: true };
    },
  };
}

import assert from "node:assert/strict";
import test from "node:test";
import { CONSENT_VERSION, CONSENT_VERSION_PREVIOUS } from "../../shared/registration.js";
import {
  REGISTRATION_CITY_MIGRATION_ID,
  cpfRegistrationStatus,
  hasCpfRegistration,
  installRegistrationSchema,
  registrationIsCurrent,
  registrationStore,
  requireCpfRegistration,
} from "./registration-store.js";

// O store do cadastro sobre um banco em memória que só conhece as consultas
// dele (ICM 88, #377). O que depende do PostgreSQL (a migração, o índice
// único, pedidos simultâneos) é provado em
// back/scripts/cpf-registration-smoke.mjs.

const NOW = new Date("2026-12-05T15:00:00.000Z");
const LATER = new Date("2026-12-06T09:30:00.000Z");
// Códigos do IBGE: 3550308 é de SP, 3304557 é do RJ, 3106200 é de MG.
const SP_CITY = 3550308;
const RJ_CITY = 3304557;
const MG_CITY = 3106200;
const HASH = "a".repeat(64);
const OTHER_HASH = "b".repeat(64);

const squash = (text) => text.replace(/\s+/g, " ").trim();
const rows = (list) => ({ rows: list, rowCount: list.length });

function memoryDb() {
  const players = new Map();
  let tables = { identities: [], registrations: [], attempts: [], events: [] };
  let snapshot = null;
  const statements = [];
  const mine = (playerId) => tables.registrations.filter((row) => tables.identities.some((identity) => (
    identity.player_id === playerId && identity.provider === row.provider && identity.subject === row.subject)));

  function run(sql, values) {
    if (sql.startsWith("SELECT provider, subject FROM player_identities WHERE provider = 'google' AND player_id = $1")) {
      return rows(tables.identities.filter((row) => row.player_id === values[0]).map(({ provider, subject }) => ({ provider, subject })));
    }
    if (sql.startsWith("SELECT cpf_hmac, registered_at FROM cpf_registrations WHERE provider = $1 AND subject = $2")) {
      return rows(tables.registrations.filter((row) => row.provider === values[0] && row.subject === values[1]));
    }
    if (sql.startsWith("INSERT INTO cpf_registration_attempts")) {
      const [provider, subject, day] = values;
      let row = tables.attempts.find((entry) => entry.provider === provider && entry.subject === subject && entry.day === day);
      if (!row) tables.attempts.push(row = { provider, subject, day, used: 0 });
      row.used += 1;
      return rows([{ used: row.used }]);
    }
    if (sql.startsWith("INSERT INTO cpf_registrations (provider, subject, cpf_hmac, age_range, gender, state, consent_version, consented_at, registered_at, city_code)")) {
      const [provider, subject, cpfHash, ageRange, gender, state, consentVersion, at, cityCode] = values;
      if (tables.registrations.some((row) => row.cpf_hmac === cpfHash)) return rows([]);
      tables.registrations.push({
        provider, subject, cpf_hmac: cpfHash, age_range: ageRange, gender, state,
        consent_version: consentVersion, consented_at: at, registered_at: at, city_code: cityCode,
      });
      return rows([{ registered_at: at }]);
    }
    if (sql.startsWith("INSERT INTO cpf_consent_events (provider, subject, consent_version, accepted_at) VALUES ($1, $2, $3, $4) ON CONFLICT (provider, subject, consent_version) DO NOTHING")) {
      const [provider, subject, consentVersion, at] = values;
      const repeated = tables.events.some((row) => row.provider === provider && row.subject === subject && row.consent_version === consentVersion);
      if (!repeated) tables.events.push({ provider, subject, consent_version: consentVersion, accepted_at: at });
      return rows([]);
    }
    if (sql.startsWith("SELECT registration.provider, registration.subject, registration.city_code, registration.consent_version, registration.consented_at FROM cpf_registrations registration")) {
      assert.ok(sql.endsWith("FOR UPDATE OF registration"), "a atualização trava a linha do cadastro");
      return rows(mine(values[0]));
    }
    if (sql.startsWith("UPDATE cpf_registrations SET state = $3, city_code = $4, consent_version = $5, consented_at = $6 WHERE provider = $1 AND subject = $2")) {
      const [provider, subject, state, cityCode, consentVersion, at] = values;
      const row = tables.registrations.find((entry) => entry.provider === provider && entry.subject === subject);
      Object.assign(row, { state, city_code: cityCode, consent_version: consentVersion, consented_at: at });
      return rows([]);
    }
    if (sql.startsWith("SELECT registration.state, registration.city_code, registration.consent_version FROM cpf_registrations registration")) {
      return rows(mine(values[0]));
    }
    if (sql.startsWith("SELECT 1 FROM cpf_registrations registration")) return rows(mine(values[0]));
    throw new Error(`consulta não esperada: ${sql}`);
  }

  const client = {
    async query(text, values = []) {
      const sql = squash(text);
      statements.push(sql);
      if (sql === "BEGIN") { snapshot = structuredClone(tables); return rows([]); }
      if (sql === "COMMIT") { snapshot = null; return rows([]); }
      if (sql === "ROLLBACK") { if (snapshot) tables = snapshot; snapshot = null; return rows([]); }
      return run(sql, values);
    },
    release() {},
  };

  return {
    client,
    statements,
    pool: { connect: async () => client },
    async findPlayer(_client, key) {
      const player = players.get(key);
      if (!player) throw Object.assign(new Error("sessão não encontrada ou expirada"), { status: 401 });
      return { id: player.id };
    },
    // `account: false` é um visitante anônimo, sem conta Google.
    addPlayer(name, { account = true } = {}) {
      const player = { id: `jogador-${name}`, key: `pms_${name}`, subject: account ? `google-${name}` : null };
      players.set(player.key, player);
      if (account) tables.identities.push({ provider: "google", subject: player.subject, player_id: player.id });
      return player;
    },
    // Um cadastro como o servidor de antes gravava: a linha, sem cidade e sem
    // registro no histórico de aceites.
    addOldRegistration(player, { cpfHash, state = "SP", at }) {
      tables.registrations.push({
        provider: "google", subject: player.subject, cpf_hmac: cpfHash, age_range: "25-34", gender: "mulher", state,
        consent_version: CONSENT_VERSION_PREVIOUS, consented_at: at, registered_at: at, city_code: null,
      });
    },
    registration: (player) => tables.registrations.find((row) => row.subject === player.subject) || null,
    events: (player) => tables.events.filter((row) => row.subject === player.subject)
      .map(({ consent_version: version, accepted_at: at }) => [version, at.toISOString()]),
    counts: () => ({ registrations: tables.registrations.length, events: tables.events.length }),
  };
}

function setup() {
  const db = memoryDb();
  const clock = { now: NOW };
  const store = registrationStore({ pool: db.pool, findPlayer: db.findPlayer, clock: () => clock.now });
  return { db, clock, store };
}

const rejectsWith = (promise, status, code) => assert.rejects(promise, (error) => {
  assert.deepEqual([error.status, error.code], [status, code], error.message);
  return true;
});

const NEW = { cpfHash: HASH, ageRange: "25-34", gender: "mulher", state: "SP", cityCode: SP_CITY, consentVersion: CONSENT_VERSION };
const OLD = { cpfHash: HASH, ageRange: "25-34", gender: "mulher", state: "SP", consentVersion: CONSENT_VERSION_PREVIOUS };
const UPDATE = { state: "MG", cityCode: MG_CITY, consentVersion: CONSENT_VERSION };

test("em dia: só com a versão atual do aceite e com cidade", () => {
  assert.equal(registrationIsCurrent({ consent_version: CONSENT_VERSION, city_code: SP_CITY }), true);
  assert.equal(registrationIsCurrent({ consent_version: CONSENT_VERSION, city_code: null }), false);
  assert.equal(registrationIsCurrent({ consent_version: CONSENT_VERSION }), false);
  assert.equal(registrationIsCurrent({ consent_version: CONSENT_VERSION_PREVIOUS, city_code: SP_CITY }), false);
  assert.equal(registrationIsCurrent({ consent_version: CONSENT_VERSION_PREVIOUS, city_code: null }), false);
  assert.equal(registrationIsCurrent(null), false);
  assert.equal(registrationIsCurrent(undefined), false);
});

test("a migração só acrescenta: uma coluna, uma tabela, o histórico de quem já tinha cadastro e o registro dela", async () => {
  const sent = [];
  await installRegistrationSchema({ query: async (text) => { sent.push(text); } });
  assert.equal(sent.length, 1);
  const sql = squash(sent[0]);
  assert.match(sql, /ALTER TABLE cpf_registrations ADD COLUMN IF NOT EXISTS city_code integer/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS cpf_consent_events \( id bigserial PRIMARY KEY, provider text NOT NULL, subject text NOT NULL, consent_version text NOT NULL[^,]*, accepted_at timestamptz NOT NULL,/);
  // Cada cadastro que já existia ganha o aceite que tinha. Quem já tem o
  // registro fica de fora da seleção (repetir a instalação não gasta número
  // da sequência), e o índice único segura a repetição que sobrar.
  assert.match(sql, /INSERT INTO cpf_consent_events \(provider, subject, consent_version, accepted_at\) SELECT registration\.provider, registration\.subject, registration\.consent_version, registration\.consented_at FROM cpf_registrations registration WHERE NOT EXISTS \( SELECT 1 FROM cpf_consent_events recorded WHERE recorded\.provider = registration\.provider AND recorded\.subject = registration\.subject AND recorded\.consent_version = registration\.consent_version \) ORDER BY registration\.registered_at, registration\.provider, registration\.subject ON CONFLICT \(provider, subject, consent_version\) DO NOTHING;/);
  assert.equal(REGISTRATION_CITY_MIGRATION_ID, "2026-12-05-registration-city-consent-v2");
  assert.ok(sql.includes(`INSERT INTO schema_migrations(id) VALUES ('${REGISTRATION_CITY_MIGRATION_ID}') ON CONFLICT DO NOTHING;`));
  // Nada destrutivo: nenhuma coluna de antes muda e nenhuma linha é apagada.
  // ("ON DELETE CASCADE" é a regra da chave estrangeira, não um comando.)
  assert.doesNotMatch(sql, /\b(DROP|DELETE FROM|TRUNCATE|ALTER COLUMN|RENAME|UPDATE)\b/i);
});

test("cadastro novo: grava a cidade e o aceite dele entra no histórico", async () => {
  const { db, store } = setup();
  const ana = db.addPlayer("ana");
  assert.deepEqual(await store.registerCpf({ recoveryKey: ana.key, ...NEW }), { status: "created", registeredAt: NOW.toISOString() });
  const row = db.registration(ana);
  assert.deepEqual(
    [row.state, row.city_code, row.consent_version, row.consented_at, row.registered_at],
    ["SP", SP_CITY, CONSENT_VERSION, NOW, NOW],
  );
  assert.deepEqual(db.events(ana), [[CONSENT_VERSION, NOW.toISOString()]]);
  assert.deepEqual(await cpfRegistrationStatus(db.client, ana.id), { current: true });
  assert.deepEqual(await requireCpfRegistration(db.client, ana.id), { current: true });
  assert.equal(await hasCpfRegistration(db.client, ana.id), true);
});

test("cadastro repetido pela mesma conta: nada novo no cadastro nem no histórico", async () => {
  const { db, clock, store } = setup();
  const ana = db.addPlayer("ana");
  await store.registerCpf({ recoveryKey: ana.key, ...NEW });
  clock.now = LATER;
  assert.deepEqual(await store.registerCpf({ recoveryKey: ana.key, ...NEW }), { status: "alreadyRegistered", registeredAt: NOW.toISOString() });
  assert.deepEqual(db.counts(), { registrations: 1, events: 1 });
  assert.deepEqual(db.events(ana), [[CONSENT_VERSION, NOW.toISOString()]]);
});

test("CPF de outra conta: recusado, sem cadastro e sem aceite no histórico", async () => {
  const { db, store } = setup();
  const ana = db.addPlayer("ana");
  const bia = db.addPlayer("bia");
  await store.registerCpf({ recoveryKey: ana.key, ...NEW });
  await rejectsWith(store.registerCpf({ recoveryKey: bia.key, ...NEW }), 409, "CPF_ALREADY_REGISTERED");
  assert.equal(db.registration(bia), null);
  assert.deepEqual(db.events(bia), []);
  assert.deepEqual(db.counts(), { registrations: 1, events: 1 });
});

test("cadastro do aplicativo de antes: aceito sem cidade, com o aceite da versão anterior no histórico", async () => {
  const { db, store } = setup();
  const ana = db.addPlayer("ana");
  assert.equal((await store.registerCpf({ recoveryKey: ana.key, ...OLD })).status, "created");
  const row = db.registration(ana);
  assert.deepEqual([row.state, row.city_code, row.consent_version], ["SP", null, CONSENT_VERSION_PREVIOUS]);
  assert.deepEqual(db.events(ana), [[CONSENT_VERSION_PREVIOUS, NOW.toISOString()]]);
  assert.deepEqual(await cpfRegistrationStatus(db.client, ana.id), { current: false, state: "SP" });
  assert.deepEqual(await requireCpfRegistration(db.client, ana.id), { current: false, state: "SP" });
});

test("última barreira do cadastro: cidade e versão conferidas antes de abrir o banco", async () => {
  const { db, store } = setup();
  const ana = db.addPlayer("ana");
  const refused = [
    [{ ...NEW, cityCode: RJ_CITY }, "REGISTRATION_INVALID"],
    [{ ...NEW, cityCode: null }, "REGISTRATION_INVALID"],
    [{ ...NEW, cityCode: undefined }, "REGISTRATION_INVALID"],
    [{ ...NEW, cityCode: String(SP_CITY) }, "REGISTRATION_INVALID"],
    [{ ...NEW, cityCode: 3599999 }, "REGISTRATION_INVALID"],
    [{ ...NEW, state: "RJ" }, "REGISTRATION_INVALID"],
    // Com o texto anterior não entra cidade nenhuma.
    [{ ...OLD, cityCode: SP_CITY }, "REGISTRATION_INVALID"],
    [{ ...NEW, consentVersion: "2020-01-01" }, "CONSENT_VERSION_MISMATCH"],
    [{ ...NEW, consentVersion: undefined }, "CONSENT_VERSION_MISMATCH"],
  ];
  for (const [input, code] of refused) {
    await rejectsWith(store.registerCpf({ recoveryKey: ana.key, ...input }), 400, code);
  }
  assert.deepEqual(db.statements, [], "nenhuma consulta chegou ao banco");
  assert.deepEqual(db.counts(), { registrations: 0, events: 0 });
});

test("sem cadastro: a leitura devolve null e a exigência recusa", async () => {
  const { db } = setup();
  const ana = db.addPlayer("ana");
  assert.equal(await cpfRegistrationStatus(db.client, ana.id), null);
  assert.equal(await hasCpfRegistration(db.client, ana.id), false);
  await rejectsWith(requireCpfRegistration(db.client, ana.id), 403, "CPF_REGISTRATION_REQUIRED");
});

test("atualização: grava estado, cidade, versão e hora, e o histórico fica com os dois aceites", async () => {
  const { db, clock, store } = setup();
  const ana = db.addPlayer("ana");
  await store.registerCpf({ recoveryKey: ana.key, ...OLD });
  clock.now = LATER;
  assert.deepEqual(await store.updateRegistration({ recoveryKey: ana.key, ...UPDATE }), { updated: true });
  const row = db.registration(ana);
  assert.deepEqual(
    [row.state, row.city_code, row.consent_version, row.consented_at, row.registered_at],
    ["MG", MG_CITY, CONSENT_VERSION, LATER, NOW],
  );
  // O que a atualização não toca: o código do CPF, a idade e o gênero.
  assert.deepEqual([row.cpf_hmac, row.age_range, row.gender], [HASH, "25-34", "mulher"]);
  assert.deepEqual(db.events(ana), [
    [CONSENT_VERSION_PREVIOUS, NOW.toISOString()],
    [CONSENT_VERSION, LATER.toISOString()],
  ]);
  assert.deepEqual(await cpfRegistrationStatus(db.client, ana.id), { current: true });
});

test("atualização de um cadastro sem aceite no histórico: o aceite antigo entra com a versão e a hora da linha, antes do novo", async () => {
  // A linha foi gravada por um servidor de antes, depois da migração, e a
  // pessoa atualiza antes da instalação seguinte: o histórico está vazio.
  const { db, clock, store } = setup();
  const ana = db.addPlayer("ana");
  db.addOldRegistration(ana, { cpfHash: HASH, at: NOW });
  assert.deepEqual(db.events(ana), []);
  clock.now = LATER;
  assert.deepEqual(await store.updateRegistration({ recoveryKey: ana.key, ...UPDATE }), { updated: true });
  const row = db.registration(ana);
  assert.deepEqual([row.state, row.city_code, row.consent_version, row.consented_at], ["MG", MG_CITY, CONSENT_VERSION, LATER]);
  assert.deepEqual(db.events(ana), [
    [CONSENT_VERSION_PREVIOUS, NOW.toISOString()],
    [CONSENT_VERSION, LATER.toISOString()],
  ]);
  // O aceite antigo é gravado antes de a linha ser trocada.
  const writes = db.statements.filter((sql) => /^(INSERT INTO cpf_consent_events|UPDATE cpf_registrations)/.test(sql)).map((sql) => sql.split(" ", 3).join(" "));
  assert.deepEqual(writes, ["INSERT INTO cpf_consent_events", "UPDATE cpf_registrations SET", "INSERT INTO cpf_consent_events"]);
});

test("atualização vale uma vez por versão: repetida, responde igual e não muda nada", async () => {
  const { db, clock, store } = setup();
  const ana = db.addPlayer("ana");
  await store.registerCpf({ recoveryKey: ana.key, ...OLD });
  clock.now = LATER;
  await store.updateRegistration({ recoveryKey: ana.key, ...UPDATE });
  const before = structuredClone(db.registration(ana));
  clock.now = new Date("2026-12-07T12:00:00.000Z");
  // Outra cidade na repetição: o cadastro já está em dia e fica como está.
  assert.deepEqual(await store.updateRegistration({ recoveryKey: ana.key, state: "SP", cityCode: SP_CITY, consentVersion: CONSENT_VERSION }), { updated: true });
  assert.deepEqual(db.registration(ana), before);
  assert.equal(db.events(ana).length, 2);
});

test("atualização de quem se cadastrou já com o texto atual: nada muda", async () => {
  const { db, clock, store } = setup();
  const ana = db.addPlayer("ana");
  await store.registerCpf({ recoveryKey: ana.key, ...NEW });
  const before = structuredClone(db.registration(ana));
  clock.now = LATER;
  assert.deepEqual(await store.updateRegistration({ recoveryKey: ana.key, ...UPDATE }), { updated: true });
  assert.deepEqual(db.registration(ana), before);
  assert.deepEqual(db.events(ana), [[CONSENT_VERSION, NOW.toISOString()]]);
});

test("atualização sem cadastro: a recusa de sempre, com ou sem conta Google", async () => {
  const { db, store } = setup();
  const ana = db.addPlayer("ana");
  const visitor = db.addPlayer("visitante", { account: false });
  await rejectsWith(store.updateRegistration({ recoveryKey: ana.key, ...UPDATE }), 403, "CPF_REGISTRATION_REQUIRED");
  await rejectsWith(store.updateRegistration({ recoveryKey: visitor.key, ...UPDATE }), 403, "CPF_REGISTRATION_REQUIRED");
  await assert.rejects(store.updateRegistration({ recoveryKey: "pms_ninguem", ...UPDATE }), (error) => error.status === 401);
  assert.deepEqual(db.counts(), { registrations: 0, events: 0 });
});

test("atualização só mexe no cadastro da própria conta", async () => {
  const { db, clock, store } = setup();
  const ana = db.addPlayer("ana");
  const bia = db.addPlayer("bia");
  await store.registerCpf({ recoveryKey: ana.key, ...OLD });
  await store.registerCpf({ recoveryKey: bia.key, ...OLD, cpfHash: OTHER_HASH });
  const untouched = structuredClone(db.registration(bia));
  clock.now = LATER;
  await store.updateRegistration({ recoveryKey: ana.key, ...UPDATE });
  assert.deepEqual(db.registration(bia), untouched);
  assert.equal(db.events(bia).length, 1);
  assert.deepEqual(await cpfRegistrationStatus(db.client, bia.id), { current: false, state: "SP" });
});

test("última barreira da atualização: estado, cidade e versão conferidos antes de abrir o banco", async () => {
  const { db, store } = setup();
  const ana = db.addPlayer("ana");
  const refused = [
    [{ ...UPDATE, cityCode: SP_CITY }, "REGISTRATION_INVALID"],
    [{ ...UPDATE, cityCode: null }, "REGISTRATION_INVALID"],
    [{ ...UPDATE, cityCode: String(MG_CITY) }, "REGISTRATION_INVALID"],
    [{ ...UPDATE, state: "mg" }, "REGISTRATION_INVALID"],
    [{ ...UPDATE, state: undefined }, "REGISTRATION_INVALID"],
    [{ ...UPDATE, consentVersion: CONSENT_VERSION_PREVIOUS }, "CONSENT_VERSION_MISMATCH"],
    [{ ...UPDATE, consentVersion: undefined }, "CONSENT_VERSION_MISMATCH"],
  ];
  for (const [input, code] of refused) {
    await rejectsWith(store.updateRegistration({ recoveryKey: ana.key, ...input }), 400, code);
  }
  assert.deepEqual(db.statements, []);
});

test("falha no meio da atualização: a transação é desfeita e nada fica pela metade", async () => {
  const { db, clock, store } = setup();
  const ana = db.addPlayer("ana");
  await store.registerCpf({ recoveryKey: ana.key, ...OLD });
  const before = structuredClone(db.registration(ana));
  const query = db.client.query;
  db.client.query = async (text, values) => {
    if (squash(text).startsWith("INSERT INTO cpf_consent_events")) throw new Error("banco fora do ar");
    return query(text, values);
  };
  clock.now = LATER;
  await assert.rejects(store.updateRegistration({ recoveryKey: ana.key, ...UPDATE }), /banco fora do ar/);
  db.client.query = query;
  assert.deepEqual(db.registration(ana), before);
  assert.equal(db.events(ana).length, 1);
  assert.equal(db.statements.at(-1), "ROLLBACK");
});

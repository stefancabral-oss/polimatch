import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  ApiError,
  drawPhotoSurvey,
  loadDailyPredictionResults,
  loadMyProfile,
  loadPanel,
  loadPhotoSurvey,
  loadPhotoSurveyResult,
  loadPublicProfile,
  requestJson,
  respondPhotoSurvey,
  saveMyProfile,
  submitDailyPrediction,
  submitDailyVote,
  submitRoundVote,
} from "./api.js";

async function withFetch(fakeFetch, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("requestJson accepts a successful 204 without trying to parse JSON", async () => {
  await withFetch(
    async () => ({
      ok: true,
      status: 204,
      json: async () => { throw new Error("204 não tem corpo"); },
    }),
    async () => assert.equal(await requestJson("/api/auth/logout"), null),
  );
});

test("requestJson preserves HTTP status, code and body", async () => {
  const body = { error: "ranking desatualizado", code: "PLAYER_VERSION_CONFLICT", current: 0 };
  await withFetch(
    async () => ({ ok: false, status: 409, json: async () => body }),
    async () => assert.rejects(
      requestJson("/api/round-vote"),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 409);
        assert.equal(error.code, "PLAYER_VERSION_CONFLICT");
        assert.deepEqual(error.body, body);
        assert.equal(error.unreachable, false);
        return true;
      },
    ),
  );
});

test("requestJson preserves the 429 retry delay from body or header", async () => {
  await withFetch(
    async () => ({
      ok: false,
      status: 429,
      headers: { get: () => "120" },
      json: async () => ({ error: "limite", code: "VOTE_RATE_LIMITED", retryAfterSeconds: 60 }),
    }),
    async () => assert.rejects(requestJson("/api/round-vote"), (error) => {
      assert.equal(error.retryAfterSeconds, 60);
      return true;
    }),
  );
  await withFetch(
    async () => ({ ok: false, status: 429, headers: { get: () => "120" }, json: async () => ({ error: "limite" }) }),
    async () => assert.rejects(requestJson("/api/round-vote"), (error) => {
      assert.equal(error.retryAfterSeconds, 120);
      return true;
    }),
  );
});

test("requestJson distinguishes malformed success payloads from network failures", async () => {
  await withFetch(
    async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("JSON inválido"); } }),
    async () => assert.rejects(
      requestJson("/api/ranking"),
      (error) => {
        assert.equal(error.status, 200);
        assert.equal(error.code, "BAD_PAYLOAD");
        assert.equal(error.unreachable, false);
        return true;
      },
    ),
  );

  await withFetch(
    async () => { throw new TypeError("fetch failed"); },
    async () => assert.rejects(
      requestJson("/api/ranking"),
      (error) => {
        assert.equal(error.status, 0);
        assert.equal(error.code, "NETWORK");
        assert.equal(error.unreachable, true);
        return true;
      },
    ),
  );
});

test("an aborted response body remains a timeout, not BAD_PAYLOAD", async () => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = (callback) => {
    callback();
    return 1;
  };
  globalThis.clearTimeout = () => {};
  globalThis.fetch = async (_url, { signal }) => ({
    ok: true,
    status: 200,
    json: async () => { throw signal.reason || new DOMException("aborted", "AbortError"); },
  });

  try {
    await assert.rejects(
      requestJson("/api/round-vote"),
      (error) => {
        assert.equal(error.status, 0);
        assert.equal(error.code, "TIMEOUT");
        assert.equal(error.unreachable, true);
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test("a supplied round id survives every retry request", async () => {
  const payloads = [];
  await withFetch(async (_url, options) => {
    payloads.push(JSON.parse(options.body));
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  }, async () => {
    const player = { recoveryKey: "pm2_test", version: 4 };
    await submitRoundVote("stable-round-id", "winner", ["winner", "b", "c", "d"], "eleicoes-2026", player);
    await submitRoundVote("stable-round-id", "winner", ["winner", "b", "c", "d"], "eleicoes-2026", player);
  });

  assert.equal(payloads.length, 2);
  assert.deepEqual(payloads.map(({ roundId }) => roundId), ["stable-round-id", "stable-round-id"]);
  assert.deepEqual(payloads.map(({ playerVersion }) => playerVersion), [4, 4]);
});

test("daily vote requests omit prediction capability by default and never send a client candidate list", async () => {
  const requests = [];
  await withFetch(
    async (_url, options) => {
      requests.push(options);
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
    async () => {
      await submitDailyVote(
        "550e8400-e29b-41d4-a716-446655440000",
        "edition-1",
        4,
        "lula",
        "eleicoes-2026",
        { recoveryKey: "pm2_player", version: 3 },
      );
      await submitDailyVote(
        "550e8400-e29b-41d4-a716-446655440001",
        "edition-1",
        5,
        "lula",
        "eleicoes-2026",
        { recoveryKey: "pm2_player", version: 4, predictionEnabled: true },
      );
    },
  );
  assert.deepEqual(JSON.parse(requests[0].body), {
    answerId: "550e8400-e29b-41d4-a716-446655440000",
    editionId: "edition-1",
    slot: 4,
    winnerId: "lula",
    topicId: "eleicoes-2026",
    playerVersion: 3,
  });
  assert.equal(JSON.parse(requests[1].body).predictionContractVersion, 1);
  assert.equal(Object.hasOwn(JSON.parse(requests[0].body), "candidateIds"), false);
  assert.equal(Object.hasOwn(JSON.parse(requests[1].body), "candidateIds"), false);
});

test("daily predictions have a separate idempotent contract and explicit skip", async () => {
  const requests = [];
  const predictionId = "650e8400-e29b-41d4-a716-446655440000";
  await withFetch(
    async (_url, options) => {
      requests.push({ url: _url, options, body: JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
    async () => {
      await submitDailyPrediction(predictionId, "edition-1", 2, "candidate-8", "eleicoes-2026", {
        recoveryKey: "pm2_private",
      });
      await submitDailyPrediction(predictionId, "edition-1", 2, null, "eleicoes-2026", {
        recoveryKey: "pm2_private",
      });
    },
  );
  assert.deepEqual(requests.map(({ body }) => body), [{
    predictionId,
    editionId: "edition-1",
    slot: 2,
    decision: "predict",
    candidateId: "candidate-8",
    topicId: "eleicoes-2026",
  }, {
    predictionId,
    editionId: "edition-1",
    slot: 2,
    decision: "skip",
    candidateId: null,
    topicId: "eleicoes-2026",
  }]);
  assert.ok(requests.every(({ options }) => options.headers.Authorization === "Bearer pm2_private"));
});

test("prediction results are loaded only in the player's bearer scope", async () => {
  let request;
  await withFetch(
    async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({ baselinePercent: 25, score: {}, sessions: [] }) };
    },
    async () => loadDailyPredictionResults("pm2_private", "eleicoes-2026"),
  );
  assert.match(request.url, /daily-prediction-results/);
  assert.equal(request.options.headers.Authorization, "Bearer pm2_private");
});

test("a definição da pesquisa por foto é lida sem identidade e sem corpo", async () => {
  let request;
  await withFetch(
    async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({ id: "politica-2026-01", status: "open" }) };
    },
    async () => assert.deepEqual(await loadPhotoSurvey("politica 2026/01"), { id: "politica-2026-01", status: "open" }),
  );
  assert.match(request.url, /\/api\/photo-surveys\/politica%202026%2F01$/);
  assert.equal(request.options.method, undefined);
  assert.equal(request.options.headers, undefined);
  assert.equal(request.options.body, undefined);
});

test("o sorteio da pesquisa vai com a identidade e não leva carta nenhuma", async () => {
  let request;
  await withFetch(
    async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({ draw: { groups: [] }, response: null }) };
    },
    async () => drawPhotoSurvey("politica-2026-01", "pm2_private"),
  );
  assert.match(request.url, /\/api\/photo-surveys\/politica-2026-01\/draw$/);
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.Authorization, "Bearer pm2_private");
  assert.deepEqual(JSON.parse(request.options.body), {});
});

test("o sorteio só pede a rodada seguinte quando quem chama pede, com verdadeiro", async () => {
  const bodies = [];
  await withFetch(
    async (_url, options) => {
      bodies.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({ draw: { groups: [] }, response: null }) };
    },
    async () => {
      await drawPhotoSurvey("politica-2026-01", "pms_private", { next: true });
      for (const next of [false, undefined, null, "true", 1, {}]) await drawPhotoSurvey("politica-2026-01", "pms_private", { next });
      await drawPhotoSurvey("politica-2026-01", "pms_private", {});
      await drawPhotoSurvey("politica-2026-01", "pms_private", { next: true, cardIds: ["forjado"] });
    },
  );
  assert.deepEqual(bodies, [{ next: true }, {}, {}, {}, {}, {}, {}, {}, { next: true }]);
});

test("a resposta da pesquisa leva o recibo recebido, as escolhas e a escolhida, e mais nada", async () => {
  const requests = [];
  const answer = {
    answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11",
    pickIds: ["a", "b", "c", "d"],
    championId: "c",
    shownIds: ["forjado"],
    groups: [["forjado"]],
    step: 5,
  };
  await withFetch(
    async (url, options) => {
      requests.push({ url, options, body: JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => ({ status: "created" }) };
    },
    async () => respondPhotoSurvey("politica-2026-01", "pm2_private", answer),
  );
  assert.equal(requests.length, 1);
  for (const request of requests) {
    assert.match(request.url, /\/api\/photo-surveys\/politica-2026-01\/response$/);
    assert.equal(request.options.method, "POST");
    assert.equal(request.options.headers.Authorization, "Bearer pm2_private");
    assert.equal(request.options.headers["Content-Type"], "application/json");
    assert.deepEqual(request.body, { answerId: answer.answerId, pickIds: ["a", "b", "c", "d"], championId: "c" });
  }
});

test("a resposta leva a rodada quando ela é um número de rodada, e só então", async () => {
  const bodies = [];
  const answer = { answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11", pickIds: ["a", "b", "c", "d"], championId: "c" };
  await withFetch(
    async (_url, options) => {
      bodies.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({ status: "created" }) };
    },
    async () => {
      for (const round of [1, 2, 11]) await respondPhotoSurvey("politica-2026-01", "pms_private", { ...answer, round });
      for (const round of [0, -1, 1.5, "2", null, undefined]) await respondPhotoSurvey("politica-2026-01", "pms_private", { ...answer, round });
    },
  );
  assert.deepEqual(bodies.slice(0, 3), [{ ...answer, round: 1 }, { ...answer, round: 2 }, { ...answer, round: 11 }]);
  for (const body of bodies.slice(3)) assert.deepEqual(body, answer);
});

// ICM 83 (#367): a rodada de duelos manda os superlikes no lugar da campeã.
test("a resposta de duelos leva superIds, com o pulo como texto vazio, e não leva campeã", async () => {
  const bodies = [];
  const answer = { answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11", pickIds: ["a", "", "c", "d"], superIds: ["c"] };
  await withFetch(
    async (_url, options) => {
      bodies.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({ status: "created" }) };
    },
    async () => {
      await respondPhotoSurvey("politica-2026-01", "pms_private", { ...answer, championId: "c", round: 3 });
      await respondPhotoSurvey("politica-2026-01", "pms_private", { ...answer, superIds: [] });
    },
  );
  assert.deepEqual(bodies, [{ ...answer, round: 3 }, { ...answer, superIds: [] }]);
  for (const body of bodies) assert.equal("championId" in body, false);
});

// ICM 86 (#373): o tempo de cada duelo vai junto das escolhas do lote.
test("a resposta de duelos leva duelMs quando o tempo foi medido, e só então", async () => {
  const bodies = [];
  const answer = { answerId: "5f0c2c0e-8a55-4a52-9d6c-0d2b8a1f3c11", pickIds: ["a", "", "c", "d"], superIds: ["c"] };
  await withFetch(
    async (_url, options) => {
      bodies.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({ status: "created" }) };
    },
    async () => {
      await respondPhotoSurvey("politica-2026-01", "pms_private", { ...answer, duelMs: [1200, 800, 4100, 950], round: 2 });
      await respondPhotoSurvey("politica-2026-01", "pms_private", { ...answer, duelMs: [] });
      for (const duelMs of [undefined, null, "1200", 1200, { 0: 1200 }]) await respondPhotoSurvey("politica-2026-01", "pms_private", { ...answer, duelMs });
      await respondPhotoSurvey("politica-2026-01", "pms_private", answer);
    },
  );
  assert.deepEqual(bodies.slice(0, 2), [{ ...answer, duelMs: [1200, 800, 4100, 950], round: 2 }, { ...answer, duelMs: [] }]);
  for (const body of bodies.slice(2)) assert.deepEqual(body, answer, "sem tempo medido, o corpo é o de antes");
});

// ICM 76 (#354): resultado da pessoa, perfil da conta e perfil público.
async function captured(callback, json = {}) {
  const requests = [];
  await withFetch(
    async (url, options = {}) => {
      requests.push({ url, options, body: options.body === undefined ? undefined : JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => json };
    },
    callback,
  );
  return requests;
}

test("o resultado da pessoa é uma leitura com a sessão, sem corpo", async () => {
  const [request] = await captured(() => loadPhotoSurveyResult("politica 2026/01", "pms_private"));
  assert.match(request.url, /\/api\/photo-surveys\/politica%202026%2F01\/result$/);
  assert.equal(request.options.method, undefined);
  assert.equal(request.options.headers.Authorization, "Bearer pms_private");
  assert.equal(request.body, undefined);
});

test("o perfil da conta é lido com a sessão, sem corpo", async () => {
  const [request] = await captured(() => loadMyProfile("pms_private"));
  assert.match(request.url, /\/api\/me\/profile$/);
  assert.equal(request.options.method, undefined);
  assert.equal(request.options.headers.Authorization, "Bearer pms_private");
  assert.equal(request.body, undefined);
});

// ICM 89 (#381): o sinal do painel interno vem só na resposta da entrada com
// Google. A leitura do perfil é a de antes e não tem nada a ver com o painel.
test("a leitura do perfil devolve a resposta como veio e o módulo da API não conhece a marca do painel", async () => {
  let profile;
  await captured(async () => { profile = await loadMyProfile("pms_private"); }, { enabled: false, panel: true });
  assert.deepEqual(profile, { enabled: false, panel: true });
  const source = readFileSync(new URL("./api.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /panel-signal|PanelMark|safeStorage|localStorage/);
});

test("as leituras do painel vão com a sessão, sem corpo e pedindo para não guardar", async () => {
  const requests = await captured(async () => {
    await loadPanel("overview", "pms_private");
    await loadPanel("people?q=ana&cursor=1.2.3", "pms_private");
  });
  assert.match(requests[0].url, /\/api\/panel\/overview$/);
  assert.match(requests[1].url, /\/api\/panel\/people\?q=ana&cursor=1\.2\.3$/);
  for (const request of requests) {
    assert.equal(request.options.method, undefined);
    assert.equal(request.options.headers.Authorization, "Bearer pms_private");
    assert.equal(request.options.cache, "no-store");
    assert.equal(request.body, undefined);
  }
});

test("sem permissão, a leitura do painel falha como uma rota que não existe: 404 sem código", async () => {
  await withFetch(
    // O 404 do Express é uma página, não JSON.
    async () => ({ ok: false, status: 404, headers: { get: () => null }, json: async () => { throw new SyntaxError("Unexpected token <"); } }),
    async () => {
      await assert.rejects(loadPanel("overview", "pms_private"), (error) => {
        assert.ok(error instanceof ApiError);
        assert.deepEqual([error.status, error.code, error.body], [404, "", null]);
        return true;
      });
    },
  );
});

test("salvar o perfil manda só os campos do contrato", async () => {
  const requests = await captured(async () => {
    await saveMyProfile("pms_private", { enabled: true, handle: "bia_23", surveys: ["politica-2026-01", 7], consentVersion: "2026-11-26", cpf: "123" });
    await saveMyProfile("pms_private", { enabled: false });
    await saveMyProfile("pms_private", { enabled: "true", consentVersion: "" });
  });
  for (const request of requests) {
    assert.match(request.url, /\/api\/me\/profile$/);
    assert.equal(request.options.method, "PUT");
    assert.equal(request.options.headers.Authorization, "Bearer pms_private");
    assert.equal(request.options.headers["Content-Type"], "application/json");
  }
  assert.deepEqual(requests.map((request) => request.body), [
    { enabled: true, handle: "bia_23", surveys: ["politica-2026-01"], consentVersion: "2026-11-26" },
    { enabled: false },
    { enabled: false },
  ]);
});

test("o perfil público é lido sem sessão, com o nome no endereço escapado", async () => {
  const [request] = await captured(() => loadPublicProfile("bia/../x"));
  assert.match(request.url, /\/api\/profiles\/bia%2F\.\.%2Fx$/);
  assert.equal(request.options.method, undefined);
  assert.equal(request.options.headers, undefined);
});

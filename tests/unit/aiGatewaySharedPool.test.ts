import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import {
  createGenerationServer,
  tokenAuthenticator,
  GenerationRepository,
  PrivateAssetStore,
  PersistentGenerationWorker,
} from "../../src/features/generation-server/index.ts";
import {
  AccountPool,
  Scheduler,
  GatewayRuntime,
  normalizeHttpFailure,
  readGatewayPreferences,
  writeGatewayPreferences,
  textRoutePlan,
} from "../../src/features/ai-gateway/index.ts";
import type { ChannelAdapter } from "../../src/features/ai-gateway/channels/adapter.ts";
import { createTestChannelRegistry } from "../support/gatewayFixture.ts";

const limited = {
  errorClass: "RATE_LIMITED" as const,
  httpStatus: 429,
  retryable: true,
  cooldownMs: 10,
};
const request = {
  model: "model",
  operation: "chat",
  input: { model: "model", prompt: "test", attachments: [] },
  idempotencyKey: "shared",
  resolveSecret: async (ref?: string) => ref,
};
function fixture(submit: ChannelAdapter["submit"], options = {}) {
  const adapter: ChannelAdapter = {
    provider: "offline",
    kind: "openai_compatible",
    resolveModel: (_, model) => model,
    submit,
    poll: async () => ({ status: "pending" }),
    probe: async () => ({ ok: true }),
    normalizeError: () => limited,
  };
  const pool = new AccountPool("pool.main", ["account.a", "account.b"], {
    random: () => 0,
  });
  const registry = createTestChannelRegistry([
    {
      id: "channel.main",
      adapter,
      kind: "openai_compatible",
      enabled: true,
      priority: 100,
      weight: 10,
      baseUrl: "https://offline.invalid/v1",
      credentialRef: "pool.main",
      capabilities: {
        modalities: ["text"],
        operations: ["chat"],
        async: false,
      },
      modelMapping: { model: "model", fallback: "fallback" },
      timeoutMs: 1000,
    },
  ]);
  return {
    pool,
    registry,
    scheduler: new Scheduler(registry, {
      random: () => 0,
      accountPools: { "channel.main": pool },
      ...options,
    }),
  };
}

test("cooldown wait never retries an account already attempted by this dispatch", async () => {
  const calls: string[] = [];
  const { scheduler } = fixture(
    async (_, __, ctx) => {
      calls.push((await ctx.resolveSecret())!);
      throw Object.assign(new Error("limited"), { normalized: limited });
    },
    { coolingWaitLimitMs: 30 },
  );
  await assert.rejects(scheduler.dispatch(request));
  assert.deepEqual(calls, ["account.a", "account.b"]);
});

test("external health reports participate in cooldown waiting for unpooled channels", async () => {
  let now = 1000;
  let calls = 0;
  const { scheduler } = fixture(
    async () => {
      calls++;
      return { kind: "text", text: "ok" };
    },
    { accountPools: {}, now: () => now, coolingWaitLimitMs: 100 },
  );
  scheduler.reportAccountFailure("pool.main", { ...limited, cooldownMs: 10 });
  setTimeout(() => {
    now = 1100;
  }, 0);
  const result = await scheduler.dispatch(request);
  assert.equal(result.kind, "text");
  assert.equal(calls, 1);
});

test("pool never resolves its container reference after all credentials entered cooldown", async () => {
  const calls: (string | undefined)[] = [];
  const { scheduler, pool } = fixture(
    async (_, __, ctx) => {
      calls.push(await ctx.resolveSecret());
      return { kind: "text", text: "ok" };
    },
    { coolingWaitLimitMs: 0 },
  );
  pool.record429("account.a", 60_000);
  pool.record429("account.b", 60_000);
  await assert.rejects(scheduler.dispatch(request));
  assert.deepEqual(calls, []);
});

test("non-retryable 429 stops before a second pool credential", async () => {
  const calls: string[] = [];
  const { scheduler } = fixture(async (_, __, ctx) => {
    calls.push((await ctx.resolveSecret())!);
    throw Object.assign(new Error("denied"), {
      normalized: { ...limited, retryable: false },
    });
  });
  await assert.rejects(scheduler.dispatch(request));
  assert.deepEqual(calls, ["account.a"]);
});

test("direct and pooled dispatch share per-account leases and global concurrency quota", async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const calls: string[] = [];
  const { scheduler } = fixture(
    async (_, __, ctx) => {
      const ref = (await ctx.resolveSecret())!;
      calls.push(ref);
      if (ref === "account.a") await pending;
      return { kind: "text", text: ref };
    },
    { maxConcurrency: 2, accountConcurrency: 1 },
  );
  const first = scheduler.dispatch({
    ...request,
    routeMode: "direct",
    channelId: "channel.main",
  });
  try {
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(scheduler.quota().inFlight, 1);
    const second = await scheduler.dispatch({
      ...request,
      routeMode: "pooled",
    });
    assert.equal(second.kind === "text" && second.text, "account.b");
    assert.deepEqual(calls, ["account.a", "account.b"]);
  } finally {
    finish();
    await first;
  }
  assert.equal(scheduler.quota().inFlight, 0);
});

test("first delta prevents failover without a caller-supplied streamStarted callback", async () => {
  const calls: string[] = [];
  const { scheduler } = fixture(async (_, __, ctx) => {
    calls.push((await ctx.resolveSecret())!);
    await ctx.onTextDelta?.("first");
    throw Object.assign(new Error("late"), { normalized: limited });
  });
  await assert.rejects(
    scheduler.dispatch({ ...request, onTextDelta: async () => {} }),
  );
  assert.deepEqual(calls, ["account.a"]);
  assert.equal(scheduler.quota().inFlight, 0);
});

test("external leases share the same quota, reject cooling accounts, and release idempotently", () => {
  const { scheduler } = fixture(async () => ({ kind: "text", text: "ok" }), {
    maxConcurrency: 1,
  });
  const release = scheduler.acquireLease("account.a");
  assert.deepEqual(scheduler.quota(), { limit: 1, inFlight: 1, available: 0 });
  assert.throws(
    () => scheduler.acquireLease("account.b"),
    /GATEWAY_LEASE_BUSY/,
  );
  release();
  release();
  assert.deepEqual(scheduler.quota(), { limit: 1, inFlight: 0, available: 1 });
  scheduler.reportAccountFailure("account.a", {
    ...limited,
    cooldownMs: 60_000,
  });
  assert.throws(
    () => scheduler.acquireLease("account.a"),
    /GATEWAY_LEASE_BUSY/,
  );
  assert.equal(scheduler.quota().inFlight, 0);
});

test("a non-retryable downgrade failure stops the remaining downgrade chain", async () => {
  const calls: string[] = [];
  const { scheduler, pool, registry } = fixture(async (_, __, ctx) => {
    const ref = (await ctx.resolveSecret())!;
    calls.push(ref);
    if (ref === "fallback.a")
      throw Object.assign(new Error("blocked"), {
        normalized: {
          errorClass: "CONTENT_BLOCKED",
          httpStatus: 400,
          retryable: false,
        },
      });
    if (ref === "later.a") return { kind: "text", text: "must not run" };
    throw Object.assign(new Error("limited"), {
      normalized: { ...limited, cooldownMs: 60_000 },
    });
  });
  const primary = registry.snapshot().registrations[0]!;
  pool.setDowngradeChain(["fallback", "later"]);
  registry.replace({
    registrations: [
      { ...primary, modelMapping: { model: "model" } },
      {
        ...primary,
        id: "fallback",
        credentialRef: "fallback.a",
        modelMapping: { fallback: "fallback" },
      },
      {
        ...primary,
        id: "later",
        credentialRef: "later.a",
        modelMapping: { later: "later" },
      },
    ],
    states: new Map(),
  });
  await assert.rejects(
    scheduler.dispatch({
      ...request,
      fallbackPolicy: {
        id: "pool-downgrade",
        allowedModels: ["fallback", "later"],
        allowModelSubstitution: true,
      },
    }),
    /blocked/,
  );
  assert.deepEqual(calls, ["account.a", "account.b", "fallback.a"]);
  assert.equal(scheduler.quota().inFlight, 0);
});

test("cancelled stream releases its shared lease without poisoning account health", async () => {
  const controller = new AbortController();
  const { scheduler } = fixture(async (_, __, ctx) => {
    await ctx.onTextDelta?.("first");
    controller.abort(new Error("stream-cancelled"));
    ctx.signal!.throwIfAborted();
    return { kind: "text", text: "unreachable" };
  });
  await assert.rejects(
    scheduler.dispatch({
      ...request,
      signal: controller.signal,
      onTextDelta: async () => {},
    }),
    /stream-cancelled/,
  );
  assert.equal(scheduler.quota().inFlight, 0);
  assert.equal(
    scheduler.accountStatus().find((row) => row.credentialRef === "account.a")!
      .healthScore,
    100,
  );
});

test("direct route never switches away from its cooling account, pooled uses another account", async () => {
  const calls: string[] = [];
  const { scheduler, pool } = fixture(async (_, __, ctx) => {
    calls.push((await ctx.resolveSecret())!);
    return { kind: "text", text: "ok" };
  });
  pool.record429("account.a", 60_000);
  await assert.rejects(scheduler.dispatch({ ...request, routeMode: "direct" }));
  assert.deepEqual(calls, []);
  await scheduler.dispatch({ ...request, routeMode: "pooled" });
  assert.deepEqual(calls, ["account.b"]);
});

test("runtime routing settings govern other callers using the same injected scheduler", async () => {
  const calls: string[] = [];
  const { scheduler } = fixture(async (_, __, ctx) => {
    const ref = (await ctx.resolveSecret())!;
    calls.push(ref);
    if (ref === "account.a")
      throw Object.assign(new Error("limited"), {
        normalized: { ...limited, cooldownMs: 60_000 },
      });
    return { kind: "text", text: "ok" };
  });
  const runtime = new GatewayRuntime(scheduler, request.resolveSecret);
  runtime.configure({ routeMode: "direct" });
  await assert.rejects(scheduler.dispatch(request));
  assert.deepEqual(calls, ["account.a"]);
  runtime.configure({ routeMode: "pooled" });
  await scheduler.dispatch(request);
  assert.deepEqual(calls, ["account.a", "account.b"]);
});

test(
  "real loopback HTTP and in-process dispatch share leases and 429 cooldown",
  { timeout: 15_000 },
  async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let ready!: () => void;
    const started = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const calls: string[] = [];
    const { scheduler } = fixture(async (_, __, context) => {
      const ref = (await context.resolveSecret())!;
      calls.push(ref);
      if (ref === "account.a") {
        ready();
        await pending;
      }
      return { kind: "text", text: ref };
    });
    const runtime = new GatewayRuntime(scheduler, request.resolveSecret);
    runtime.configure({ routeMode: "pooled", maxConcurrency: 2 });
    const repository = new GenerationRepository(":memory:");
    const assets = new PrivateAssetStore(
      join(process.cwd(), ".tmp", "unused-chat-assets"),
    );
    const worker = new PersistentGenerationWorker(repository, assets, () => {
      throw new Error("chat test cannot generate assets");
    });
    const server = createGenerationServer({
      repository,
      assets,
      worker,
      authenticate: tokenAuthenticator([
        { token: "synthetic-client-token", principal: { ownerId: "isolated" } },
      ]),
      webhookSecret: async () => undefined,
      chat: { scheduler, resolveSecret: request.resolveSecret },
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const port = (server.address() as { port: number }).port;
    const first = runtime.dispatch({ ...request, routeMode: "direct" });
    const post = () =>
      fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer synthetic-client-token",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          model: "model",
          messages: [{ role: "user", content: "test" }],
        }),
      });
    try {
      await started;
      const response = await post();
      assert.equal(response.status, 200);
      assert.equal(
        (await response.json()).choices[0].message.content,
        "account.b",
      );
      scheduler.reportAccountFailure("account.a", {
        ...limited,
        cooldownMs: 60_000,
      });
      finish();
      await first;
      const next = await post();
      assert.equal(next.status, 200);
      assert.equal((await next.json()).choices[0].message.content, "account.b");
      assert.deepEqual(calls, ["account.a", "account.b", "account.b"]);
      assert.equal(scheduler.quota().inFlight, 0);
    } finally {
      finish();
      await first;
      await worker.stop();
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      repository.close();
    }
  },
);

test("a concurrent late success cannot clear a newer shared 429 cooldown", async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let ready!: () => void;
  const started = new Promise<void>((resolve) => {
    ready = resolve;
  });
  const { scheduler } = fixture(async () => {
    ready();
    await pending;
    return { kind: "text", text: "ok" };
  });
  const call = scheduler.dispatch({ ...request, routeMode: "direct" });
  await started;
  scheduler.reportAccountFailure("account.a", {
    ...limited,
    cooldownMs: 60_000,
  });
  finish();
  await call;
  assert.ok(
    scheduler
      .accountStatus()
      .find((entry) => entry.credentialRef === "account.a")!.retryAfterMs >
      50_000,
  );
});

test("vendor retryAfterMs string is milliseconds and local cooldown never shrinks", () => {
  assert.equal(
    normalizeHttpFailure({ status: 429, body: { retryAfterMs: "1234" } })
      .cooldownMs,
    1234,
  );
  const pool = new AccountPool("p", ["account.a"], { now: () => 1000 });
  pool.record429("account.a", 60_000);
  pool.record429("account.a", 10);
  pool.recordSuccess("account.a");
  assert.equal(pool.entries()[0]!.cooldownUntil, 61_000);
});

test("pooled conversations keep account affinity until that account cools", async () => {
  const calls: string[] = [];
  const { scheduler, pool } = fixture(async (_, __, ctx) => {
    calls.push((await ctx.resolveSecret())!);
    return { kind: "text", text: "ok" };
  });
  await scheduler.dispatch({
    ...request,
    sessionId: "sticky",
    routing: { mode: "rotate", cursor: 1 },
  });
  await scheduler.dispatch({
    ...request,
    sessionId: "sticky",
    routing: { mode: "rotate", cursor: 0 },
  });
  pool.record429("account.b", 60_000);
  await scheduler.dispatch({ ...request, sessionId: "sticky" });
  assert.deepEqual(calls, ["account.b", "account.b", "account.a"]);
});

test("zero health accounts become probe candidates after cooldown expires", () => {
  let now = 1000;
  const pool = new AccountPool("pool", ["account.a"], { now: () => now });
  for (let i = 0; i < 3; i++) pool.record429("account.a", 10);
  assert.equal(pool.pickRouted("smart"), undefined);
  now = 1011;
  assert.equal(pool.pickRouted("smart")?.credentialRef, "account.a");
});

test("preferences keep the old key, reject secrets, and pooled text routes never forward the upstream reference", () => {
  const rows = new Map<string, string>();
  const storage = {
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => {
      rows.set(key, value);
    },
  };
  assert.equal(
    writeGatewayPreferences(
      {
        mode: "order",
        maskOutbound: true,
        cursor: 3,
        routeMode: "pooled",
        gatewayUrl: "http://127.0.0.1:4318/v1",
        maxConcurrency: 4,
      },
      storage,
    ),
    true,
  );
  const prefs = readGatewayPreferences(storage)!;
  writeGatewayPreferences(
    { mode: "rotate", cursor: 4, maskOutbound: false },
    storage,
  );
  assert.equal(
    readGatewayPreferences(storage)!.routeMode,
    "pooled",
    "legacy writers must preserve new routing settings",
  );
  const target = {
    model: "model",
    providerBaseUrl: "https://upstream.invalid/v1",
    credentialRef: "upstream.key",
  };
  assert.deepEqual(textRoutePlan(target, prefs), [
    {
      model: "model",
      providerBaseUrl: "http://127.0.0.1:4318/v1",
      protocol: "openai-chat",
      authMode: "none",
      credentialRef: undefined,
    },
  ]);
  assert.deepEqual(textRoutePlan(target, { ...prefs, routeMode: "direct" }), [
    target,
  ]);
  assert.throws(() =>
    writeGatewayPreferences(
      { ...prefs, gatewayCredentialRef: "sk-" + "x".repeat(32) },
      storage,
    ),
  );
  assert.throws(() =>
    writeGatewayPreferences(
      { ...prefs, gatewayUrl: "https://remote.invalid/v1" },
      storage,
    ),
  );
});

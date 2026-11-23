import assert from "node:assert/strict";
import test from "node:test";
import {
  addCustomModel,
  setDefaultModel,
  setModelEnabled,
  saveCatalogPreferences,
} from "../../src/features/models/modelCatalogStore.ts";
import {
  aggregateCapabilityEntries,
  resolveAutoRoutingChannel,
} from "../../src/features/models/capabilityAggregation.ts";
import { generateImages } from "../../src/features/creation/imageGeneration.ts";
import { setSessionApiKey } from "../../src/features/creation/providerCredentials.ts";
import {
  assertSubmissionConnection,
  reserveProviderSubmission,
  reserveProviderSubmissionAsync,
} from "../../src/features/creation/providerSubmission.ts";
import {
  connectionFromModelProfile,
  writeProviderConnections,
  readProviderConnections,
  markProviderConnectionFailure,
} from "../../src/features/creation/providerRegistry.ts";

test("a connection uses only enabled models, including a manually added default", (t) => {
  const storage = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), { localStorage }),
  });
  t.after(() => {
    saveCatalogPreferences({});
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const connection = connectionFromModelProfile({
    version: 1,
    name: "fixture",
    baseUrl: "https://example.test/v1",
    model: "old-image",
  });
  writeProviderConnections([connection]);
  const binding = {
    id: connection.id,
    credentialRef: connection.credentialRef,
    baseUrl: connection.baseUrl,
    referenceCount: 0,
    kind: "image" as const,
  };
  addCustomModel(connection.id, { id: "future-42", kind: "image" });
  setDefaultModel(connection.id, "future-42");
  setModelEnabled(connection.id, "old-image", false);
  assert.throws(
    () => assertSubmissionConnection({ ...binding, model: "old-image" }),
    /停用|启用|禁用/,
  );
  assert.throws(() =>
    assertSubmissionConnection({ ...binding, model: "nonexistent" }),
  );
  assert.equal(
    assertSubmissionConnection({ ...binding, model: "future-42" }).id,
    connection.id,
  );
  const options = { capability: "image" as const, connections: [connection] };
  assert.equal(resolveAutoRoutingChannel(options).model, "future-42");
  assert.equal(
    resolveAutoRoutingChannel({ ...options, targetModel: "old-image" }).reason,
    "NO_CAPABLE_CHANNEL",
  );
  const entries = aggregateCapabilityEntries(options);
  assert.ok(entries.some((entry) => entry.selection?.model === "future-42"));
  assert.ok(!entries.some((entry) => entry.selection?.model === "old-image"));
  setModelEnabled(connection.id, "future-42", false);
  assert.equal(resolveAutoRoutingChannel(options).reason, "NO_CAPABLE_CHANNEL");
});

test("submission gates preserve identity, capacity and health across reserve/release", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    },
  });
  try {
    const connection = connectionFromModelProfile({
      version: 1,
      name: "fixture",
      baseUrl: "https://example.test/v1",
      model: "image-test",
    });
    const binding = {
      id: connection.id,
      baseUrl: connection.baseUrl,
      credentialRef: connection.credentialRef,
      referenceCount: 0,
    };
    for (const state of [
      "cooldown",
      "quarantined",
      "disabled",
      "degraded",
    ] as const) {
      writeProviderConnections([
        {
          ...connection,
          state,
          cooldownUntil: state === "cooldown" ? Date.now() + 60000 : undefined,
        },
      ]);
      assert.throws(() => reserveProviderSubmission(binding));
      assert.equal(readProviderConnections()[0].activeJobs, undefined);
    }
    writeProviderConnections([
      { ...connection, concurrencyLimit: 1, activeJobs: 1 },
    ]);
    assert.throws(() => reserveProviderSubmission(binding));
    assert.equal(readProviderConnections()[0].activeJobs, 1);
    writeProviderConnections([{ ...connection, concurrencyLimit: 1 }]);
    const lease = reserveProviderSubmission(binding);
    assert.equal(readProviderConnections()[0].activeJobs, 1);
    assert.throws(() => reserveProviderSubmission(binding));
    lease.assertCurrent();
    writeProviderConnections([
      { ...readProviderConnections()[0], state: "quarantined" },
    ]);
    assert.throws(() => lease.assertCurrent());
    lease.release();
    lease.release();
    assert.equal(readProviderConnections()[0].activeJobs, 0);
    assert.equal(readProviderConnections()[0].state, "quarantined");
    assert.equal(lease.healthUnchanged(), false);
    markProviderConnectionFailure(connection.id, { kind: "network" });
    assert.equal(readProviderConnections()[0].state, "quarantined");
    writeProviderConnections([{ ...connection, state: "degraded" }]);
    const retry = reserveProviderSubmission(binding, { explicitRetry: true });
    assert.equal(readProviderConnections()[0].state, "degraded");
    retry.release();
    t.mock.timers.enable({ apis: ["Date"], now: 2000000000000 });
    markProviderConnectionFailure(connection.id, { kind: "network" });
    const sameMillisecond = reserveProviderSubmission(binding, {
      explicitRetry: true,
    });
    markProviderConnectionFailure(connection.id, { kind: "network" });
    assert.equal(sameMillisecond.healthUnchanged(), false);
    sameMillisecond.release();
    writeProviderConnections([connection]);
    markProviderConnectionFailure(connection.id, {
      kind: "rate_limited",
      retryAfterSeconds: 5.0001,
    });
    assert.equal(readProviderConnections()[0].cooldownUntil, Date.now() + 5001);
    t.mock.timers.reset();
    writeProviderConnections([
      { ...connection, baseUrl: "https://different.test/v1" },
    ]);
    assert.throws(() => assertSubmissionConnection(binding));
    writeProviderConnections([]);
    assert.throws(() => assertSubmissionConnection(binding));
    writeProviderConnections([
      {
        ...connection,
        capabilities: { ...connection.capabilities, operations: ["generate"] },
      },
    ]);
    assert.throws(() =>
      assertSubmissionConnection({ ...binding, referenceCount: 1 }),
    );
    writeProviderConnections([connection]);
    const before = Date.now();
    markProviderConnectionFailure(connection.id, {
      kind: "rate_limited",
      retryAfterSeconds: 3600,
    });
    assert.ok(readProviderConnections()[0].cooldownUntil! >= before + 3600000);
    markProviderConnectionFailure(connection.id, { kind: "network" });
    assert.equal(readProviderConnections()[0].state, "cooldown");
    const deadline = readProviderConnections()[0].cooldownUntil;
    markProviderConnectionFailure(connection.id, {
      kind: "rate_limited",
      retryAfterSeconds: 5,
    });
    assert.equal(readProviderConnections()[0].cooldownUntil, deadline);
    writeProviderConnections([connection]);
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: () => {
            throw new Error("quota");
          },
        },
      },
    });
    assert.throws(() => reserveProviderSubmission(binding), /占用状态/);
    assert.equal(readProviderConnections()[0].activeJobs, undefined);
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("stale leases cannot release a connection re-added with the same id", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    },
  });
  try {
    const connection = connectionFromModelProfile({
      version: 1,
      name: "readd",
      baseUrl: "https://readd.example.test/v1",
      model: "image-test",
    });
    const binding = {
      id: connection.id,
      baseUrl: connection.baseUrl,
      credentialRef: connection.credentialRef,
      referenceCount: 0,
    };
    writeProviderConnections([connection]);
    const stale = reserveProviderSubmission(binding);
    writeProviderConnections([]);
    writeProviderConnections([{ ...connection, activeJobs: 1 }]);
    stale.release();
    assert.equal(readProviderConnections()[0].activeJobs, 1);
    assert.throws(() => stale.assertCurrent(), /占用已失效/);
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("coordinated reservations serialize browser windows and reclaim orphaned leases", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    },
  });
  const tails = new Map<string, Promise<void>>();
  const held = new Set<string>();
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      locks: {
        request: async <T>(
          name: string,
          _options: { mode: "exclusive" },
          callback: () => Promise<T>,
        ) => {
          const previous = tails.get(name) ?? Promise.resolve();
          const run = previous.then(async () => {
            held.add(name);
            try {
              return await callback();
            } finally {
              held.delete(name);
            }
          });
          tails.set(
            name,
            run.then(
              () => undefined,
              () => undefined,
            ),
          );
          return run;
        },
        query: async () => ({ held: [...held].map((name) => ({ name })) }),
      },
    },
  });
  try {
    const connection = connectionFromModelProfile({
      version: 1,
      name: "coordinated",
      baseUrl: "https://coordinated.example.test/v1",
      model: "image-test",
    });
    const binding = {
      id: connection.id,
      baseUrl: connection.baseUrl,
      credentialRef: connection.credentialRef,
      referenceCount: 0,
    };
    writeProviderConnections([{ ...connection, concurrencyLimit: 1 }]);
    const results = await Promise.allSettled([
      reserveProviderSubmissionAsync(binding),
      reserveProviderSubmissionAsync(binding),
    ]);
    assert.equal(
      results.filter((item) => item.status === "fulfilled").length,
      1,
    );
    assert.equal(
      results.filter((item) => item.status === "rejected").length,
      1,
    );
    const lease = results.find((item) => item.status === "fulfilled")!;
    if (lease.status === "fulfilled") await lease.value.release();
    assert.equal(readProviderConnections()[0].activeJobs, 0);

    writeProviderConnections([
      {
        ...connection,
        concurrencyLimit: 1,
        activeJobs: 1,
        activeLeaseIds: ["crashed-tab-lease"],
      },
    ]);
    const recovered = await reserveProviderSubmissionAsync(binding);
    assert.equal(readProviderConnections()[0].activeJobs, 1);
    assert.equal(
      readProviderConnections()[0].activeLeaseIds?.includes(
        "crashed-tab-lease",
      ),
      false,
    );
    await recovered.release();
    assert.equal(readProviderConnections()[0].activeJobs, 0);
  } finally {
    if (originalWindow)
      Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (originalNavigator)
      Object.defineProperty(globalThis, "navigator", originalNavigator);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});

test("batch rechecks the bound connection before the next HTTP request and retains completed results", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );
  const originalFetch = globalThis.fetch;
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { protocol: "https:", hostname: "fixture.invalid" },
      setTimeout,
      clearTimeout,
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { onLine: true },
  });
  const connection = connectionFromModelProfile({
    version: 1,
    name: "chunk",
    baseUrl: "https://batch.example.test/v1",
    model: "image-test",
  });
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return new Response(
      JSON.stringify({
        data: Array.from({ length: 10 }, () => ({ b64_json: "aGVsbG8=" })),
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  setSessionApiKey(
    "fixture-key",
    connection.baseUrl!,
    connection.credentialRef,
  );
  try {
    writeProviderConnections([connection]);
    const binding = {
      id: connection.id,
      baseUrl: connection.baseUrl,
      credentialRef: connection.credentialRef,
      referenceCount: 0,
    };
    const lease = reserveProviderSubmission(binding);
    const result = await generateImages({
      prompt: "fixture",
      model: "image-test",
      attachments: [],
      signal: new AbortController().signal,
      providerBaseUrl: connection.baseUrl,
      credentialRef: connection.credentialRef,
      count: 16,
      beforeRequest: lease.assertCurrent,
      onChunk: async () => {
        markProviderConnectionFailure(connection.id, { kind: "forbidden" });
      },
    });
    assert.equal(requests, 1);
    assert.equal(result.sources.length, 10);
    assert.match(result.failure!.message, /隔离/);
    assert.equal(lease.healthUnchanged(), false);
    lease.release();
    assert.equal(readProviderConnections()[0].state, "quarantined");
    assert.equal(readProviderConnections()[0].activeJobs, 0);
    writeProviderConnections([connection]);
    const clearLease = reserveProviderSubmission(binding);
    const cleared = await generateImages({
      prompt: "fixture",
      model: "image-test",
      attachments: [],
      signal: new AbortController().signal,
      providerBaseUrl: connection.baseUrl,
      credentialRef: connection.credentialRef,
      count: 16,
      beforeRequest: clearLease.assertCurrent,
      onChunk: async () => {
        setSessionApiKey("", connection.baseUrl!, connection.credentialRef);
      },
    });
    assert.equal(requests, 2);
    assert.equal(cleared.sources.length, 10);
    assert.match(cleared.failure!.message, /密钥已清除/);
    clearLease.release();

    writeProviderConnections([{ ...connection, concurrencyLimit: 3 }]);
    setSessionApiKey(
      "fixture-key",
      connection.baseUrl!,
      connection.credentialRef,
    );
    const firstLease = reserveProviderSubmission(binding);
    const otherLease = reserveProviderSubmission(binding);
    const singleChunkLease = reserveProviderSubmission(binding);
    const first429 = Promise.withResolvers<void>();
    const finishOther = Promise.withResolvers<void>();
    const calls: string[] = [];
    const sentAt = new Map<string, number>();
    const controller = new AbortController();
    globalThis.fetch = async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      const requestKey = headers["Idempotency-Key"];
      const firstAttempt = !calls.includes(requestKey);
      calls.push(requestKey);
      sentAt.set(requestKey, Date.now());
      if (requestKey === "first-part-1" && firstAttempt) {
        await first429.promise;
        return new Response("{}", {
          status: 429,
          headers: { "Retry-After": "0.2" },
        });
      }
      if (requestKey === "other-part-1") await finishOther.promise;
      const { n } = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          data: Array.from({ length: n }, () => ({ b64_json: "aGVsbG8=" })),
        }),
      );
    };
    const cooldownStarted = Promise.withResolvers<void>();
    const waiting: string[] = [];
    const batch = (id: string, beforeRequest: () => unknown, count = 11) =>
      generateImages({
        prompt: "fixture",
        model: "image-test",
        attachments: [],
        signal: controller.signal,
        providerBaseUrl: connection.baseUrl,
        credentialRef: connection.credentialRef,
        count,
        idempotencyKey: id,
        beforeRequest,
        batch: {
          concurrency: 1,
          onRateLimit: () => {
            const cooldownUntil = Date.now() + 750;
            writeProviderConnections([
              {
                ...readProviderConnections()[0],
                state: "cooldown",
                cooldownUntil,
              },
            ]);
            cooldownStarted.resolve();
            return cooldownUntil;
          },
          onChunkState: (offset, _count, status) => {
            if (status === "waiting") waiting.push(id + ":" + offset);
          },
        },
      });
    const firstBatch = batch("first", firstLease.assertCurrent);
    const otherBatch = batch("other", otherLease.assertCurrent);
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.deepEqual(calls, ["first-part-1", "other-part-1"]);
      first429.resolve();
      await cooldownStarted.promise;
      const deadline = readProviderConnections()[0].cooldownUntil!;
      const singleChunk = batch("single", singleChunkLease.assertCurrent, 4);
      finishOther.resolve();
      const [firstResult, otherResult, singleResult] = await Promise.all([
        firstBatch,
        otherBatch,
        singleChunk,
      ]);
      assert.ok(
        waiting.includes("other:10"),
        "second batch's unsent output stays queued",
      );
      assert.equal(firstResult.sources.length, 11);
      assert.equal(otherResult.sources.length, 11);
      assert.equal(otherResult.failure, undefined);
      assert.equal(singleResult.failure, undefined);
      assert.equal(singleResult.sources.length, 4);
      assert.ok(waiting.includes("single:0"));
      assert.equal(calls.filter((key) => key === "single-part-1").length, 1);
      assert.equal(calls.filter((key) => key === "first-part-1").length, 2);
      assert.equal(calls.filter((key) => key === "other-part-2").length, 1);
      assert.ok(sentAt.get("single-part-1")! >= deadline);
      assert.ok(sentAt.get("other-part-2")! >= deadline);

      writeProviderConnections([
        { ...readProviderConnections()[0], cooldownUntil: Date.now() + 5000 },
      ]);
      const cancelled = batch("cancelled", singleChunkLease.assertCurrent, 4);
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.ok(waiting.includes("cancelled:0"));
      const cancellation = new Error("cancelled during cooldown");
      controller.abort(cancellation);
      await assert.rejects(cancelled, (error) => error === cancellation);
      assert.equal(calls.includes("cancelled-part-1"), false);
    } finally {
      controller.abort();
      first429.resolve();
      finishOther.resolve();
      await Promise.allSettled([firstBatch, otherBatch]);
      firstLease.release();
      otherLease.release();
      singleChunkLease.release();
    }
  } finally {
    setSessionApiKey("", connection.baseUrl!, connection.credentialRef);
    globalThis.fetch = originalFetch;
    if (originalWindow)
      Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (originalNavigator)
      Object.defineProperty(globalThis, "navigator", originalNavigator);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});

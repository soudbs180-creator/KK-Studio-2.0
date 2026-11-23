import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { CapabilityManifest } from "../../src/domain/providerConnections.ts";
import type { ChannelAdapter } from "../../src/features/ai-gateway/channels/adapter.ts";
import { readChatStream } from "../../src/features/ai-gateway/channels/chatStream.ts";
import { doubaoAdapter } from "../../src/features/ai-gateway/channels/doubao.ts";
import {
  ChannelRegistry,
  type ChannelRegistration,
} from "../../src/features/ai-gateway/channels/registry.ts";
import {
  AccountPool,
  buildResponsesTransportPayload,
  ConfigOwnershipLedgerManager,
  extractVerifiedFinalResponseId,
  ForeignReasoningSanitizer,
  GatewayToolSafetyGuard,
  isWithinNormalizedDataRoot,
  runReversibleStop,
  Scheduler,
  StageTrace,
  toPublicRoutePlan,
  TransportCapabilityTracker,
} from "../../src/features/ai-gateway/index.ts";

const chatCapabilities: CapabilityManifest = {
  modalities: ["text"],
  operations: ["chat"],
  async: false,
};

function makeReg(
  id: string,
  adapter: ChannelAdapter,
  overrides: Partial<ChannelRegistration> = {},
): ChannelRegistration {
  return {
    id,
    adapter,
    kind: "official_api",
    enabled: true,
    priority: 100,
    weight: 10,
    baseUrl: "https://api.example.com/v1",
    credentialRef: `cred_${id}`,
    capabilities: chatCapabilities,
    modelMapping: { "gpt-4o": "gpt-4o" },
    timeoutMs: 10_000,
    ...overrides,
  };
}

test("T3: previewRoutePlan has zero side effects and toPublicRoutePlan strips secrets", () => {
  const now = 1_700_000_000_000;
  let randomCalls = 0;
  const registry = new ChannelRegistry();
  const okAdapter: ChannelAdapter = {
    ...doubaoAdapter,
    provider: "mock-ok",
    async submit() {
      return { kind: "text", text: "ok" };
    },
  };
  registry.registerAdapter(okAdapter);
  registry.replace({
    registrations: [makeReg("ch-1", okAdapter)],
    states: new Map(),
  });

  const pool = new AccountPool(
    "ch-1",
    [
      { id: "acc-a", credentialRef: "cred_a", weight: 50 },
      { id: "acc-b", credentialRef: "cred_b", weight: 50 },
    ],
    {
      now: () => now,
      random: () => {
        randomCalls += 1;
        return 0.5;
      },
    },
  );
  const scheduler = new Scheduler(registry, {
    now: () => now,
    random: () => {
      randomCalls += 1;
      return 0.5;
    },
    accountPools: { "ch-1": pool },
  });

  const beforeEntries = JSON.stringify(pool.entries());
  const plan1 = scheduler.previewRoutePlan({
    model: "gpt-4o",
    operation: "chat",
    sessionId: "sess-1",
    routeMode: "pooled",
  });
  const plan2 = scheduler.previewRoutePlan({
    model: "gpt-4o",
    operation: "chat",
    sessionId: "sess-1",
    routeMode: "pooled",
  });

  assert.equal(plan1.registryRevision, plan2.registryRevision);
  assert.equal(plan1.selectedChannelId, "ch-1");
  assert.equal(randomCalls, 0);
  assert.equal(JSON.stringify(pool.entries()), beforeEntries);
  assert.equal(scheduler.stickiness().recall("sess-1"), undefined);

  const pub = toPublicRoutePlan(plan1);
  assert.equal("credentialRef" in pub, false);
  assert.ok(!JSON.stringify(pub).includes("cred_"));
});

test("T4: registry.replace bumps revisions and dispatch rejects stale expectedPlan before submit", async () => {
  let submits = 0;
  const countingAdapter: ChannelAdapter = {
    ...doubaoAdapter,
    provider: "mock-count",
    async submit() {
      submits += 1;
      return { kind: "text", text: "ok" };
    },
  };
  const registry = new ChannelRegistry();
  registry.registerAdapter(countingAdapter);
  registry.replace({
    registrations: [makeReg("ch-1", countingAdapter)],
    states: new Map(),
  });

  const scheduler = new Scheduler(registry);
  const preview = scheduler.previewRoutePlan({
    model: "gpt-4o",
    operation: "chat",
    routeMode: "pooled",
  });

  registry.replace({
    registrations: [makeReg("ch-1", countingAdapter, { priority: 200 })],
    states: new Map(),
  });

  await assert.rejects(
    () =>
      scheduler.dispatch({
        model: "gpt-4o",
        operation: "chat",
        input: { model: "gpt-4o", prompt: "hi", attachments: [] },
        idempotencyKey: "req-stale",
        resolveSecret: async () => "sk-test",
        expectedPlan: preview,
      }),
    (err: unknown) =>
      err instanceof Error &&
      (err as { code?: string }).code === "STALE_ROUTE_PLAN",
  );
  assert.equal(submits, 0);
});

test("T5: SSE heartbeat & pre-first-delta error fail over cleanly, while post-first-delta error aborts retry", async () => {
  // Part A: pre-first-meaningful-event error fails over cleanly using real readChatStream
  let firstStreamCompletedMeta: string | undefined;
  const encoder = new TextEncoder();
  const ssePreError = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(": ping\n\n"));
      controller.enqueue(
        encoder.encode(
          'data: {"error":{"status":429,"message":"rate limit"}}\n\n',
        ),
      );
      controller.close();
    },
  });
  const sseSuccess = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          'data: {"id":"resp_upstream_999","choices":[{"delta":{"content":"hello"},"finish_reason":null}]}\n\n',
        ),
      );
      controller.enqueue(
        encoder.encode(
          'data: {"id":"resp_upstream_999","choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}\n\n',
        ),
      );
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });

  const adapter: ChannelAdapter = {
    ...doubaoAdapter,
    provider: "mock-sse",
    async submit(ctx, _input, req) {
      const resp = new Response(
        ctx.channelId === "ch-1" ? ssePreError : sseSuccess,
        {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        },
      );
      return await readChatStream(resp, {
        channelId: ctx.channelId,
        signal: req.signal,
        onTextDelta: (d) => req.onTextDelta?.(d),
        onStreamMeta: (meta) => {
          firstStreamCompletedMeta = meta.finalResponseId;
        },
      });
    },
  };

  const registry = new ChannelRegistry();
  registry.registerAdapter(adapter);
  registry.replace({
    registrations: [
      makeReg("ch-1", adapter, { priority: 200 }),
      makeReg("ch-2", adapter, { priority: 100 }),
    ],
    states: new Map(),
  });

  const scheduler = new Scheduler(registry);
  const deltas: string[] = [];
  const outcome = await scheduler.dispatch({
    model: "gpt-4o",
    operation: "chat",
    input: { model: "gpt-4o", prompt: "hi", attachments: [] },
    idempotencyKey: "req-stream-1",
    resolveSecret: async () => "sk-test",
    onTextDelta: (d) => {
      deltas.push(d);
    },
  });

  assert.equal(outcome.channelId, "ch-2");
  assert.equal(outcome.kind, "text");
  assert.deepEqual(deltas, ["hello"]);
  assert.equal(firstStreamCompletedMeta, "resp_upstream_999");

  // Part B: post-first-delta error must NOT failover
  let secondAttempts = 0;
  const postDeltaAdapter: ChannelAdapter = {
    ...doubaoAdapter,
    provider: "mock-post-delta",
    async submit(_ctx, _input, req) {
      secondAttempts += 1;
      await req.onTextDelta?.("partial ");
      throw Object.assign(new Error("stream reset"), {
        normalized: {
          errorClass: "UPSTREAM_ERROR",
          httpStatus: 502,
          retryable: true,
        },
      });
    },
  };
  registry.registerAdapter(postDeltaAdapter);
  registry.replace({
    registrations: [
      makeReg("ch-a", postDeltaAdapter, { priority: 200 }),
      makeReg("ch-b", postDeltaAdapter, { priority: 100 }),
    ],
    states: new Map(),
  });

  await assert.rejects(() =>
    scheduler.dispatch({
      model: "gpt-4o",
      operation: "chat",
      input: { model: "gpt-4o", prompt: "hi", attachments: [] },
      idempotencyKey: "req-stream-2",
      resolveSecret: async () => "sk-test",
      onTextDelta: () => undefined,
    }),
  );
  assert.equal(secondAttempts, 1);
});

test("T6 & T8: Responses HTTP vs WS payload split & verified final_response_id extraction", () => {
  const fullHistory = [
    { role: "developer" as const, content: "You are concise." },
    { role: "user" as const, content: "Call tool" },
    {
      role: "assistant" as const,
      content: "",
      toolCalls: [{ callId: "call_1", name: "lookup", argumentsJson: "{}" }],
    },
    { role: "tool" as const, callId: "call_1", content: '{"ok":true}' },
    { role: "user" as const, content: "Summarize" },
  ];

  const httpPayload = buildResponsesTransportPayload({
    transport: "http",
    model: "gpt-5",
    provider: "openai",
    accountId: "acc-1",
    developerPrompt: "You are concise.",
    history: fullHistory,
    previousState: {
      responseId: "resp_prev_1",
      model: "gpt-5",
      provider: "openai",
      accountId: "acc-1",
      consumedHistoryCount: 3,
      developerPromptApplied: true,
    },
  });
  assert.equal(httpPayload.mode, "full_http");
  assert.equal(httpPayload.previousResponseId, undefined);
  assert.equal(httpPayload.inputItems.length, 5);

  const wsPayload = buildResponsesTransportPayload({
    transport: "websocket",
    model: "gpt-5",
    provider: "openai",
    accountId: "acc-1",
    developerPrompt: "You are concise.",
    history: fullHistory,
    previousState: {
      responseId: "resp_prev_1",
      model: "gpt-5",
      provider: "openai",
      accountId: "acc-1",
      consumedHistoryCount: 2,
      developerPromptApplied: true,
    },
  });
  assert.equal(wsPayload.mode, "ws_continuation");
  assert.equal(wsPayload.previousResponseId, "resp_prev_1");
  assert.equal(wsPayload.duplicateDeveloperSuppressed, true);
  assert.ok(
    wsPayload.inputItems.some(
      (i) => i.type === "function_call_output" && i.callId === "call_1",
    ),
  );

  // Drift in account/model falls back to full payload instead of reusing stale response id
  const driftedWs = buildResponsesTransportPayload({
    transport: "websocket",
    model: "gpt-5",
    provider: "openai",
    accountId: "acc-2",
    developerPrompt: "You are concise.",
    history: fullHistory,
    previousState: {
      responseId: "resp_prev_1",
      model: "gpt-5",
      provider: "openai",
      accountId: "acc-1",
      consumedHistoryCount: 2,
      developerPromptApplied: true,
    },
  });
  assert.equal(driftedWs.mode, "full_fallback_on_drift");
  assert.equal(driftedWs.previousResponseId, undefined);

  // T8: Verified final response id
  assert.equal(
    extractVerifiedFinalResponseId({
      upstreamResponseId: "resp_real_777",
      localRequestId: "local_req_1",
      completed: true,
      aborted: false,
      streamFailed: false,
      usage: { promptTokens: 10, completionTokens: 5 },
    }),
    "resp_real_777",
  );
  assert.equal(
    extractVerifiedFinalResponseId({
      upstreamResponseId: "resp_real_777",
      localRequestId: "local_req_1",
      completed: false,
      aborted: false,
      streamFailed: true,
      usage: { promptTokens: 10, completionTokens: 5 },
    }),
    undefined,
  );
  assert.equal(
    extractVerifiedFinalResponseId({
      upstreamResponseId: undefined,
      localRequestId: "local_req_1",
      completed: true,
      aborted: false,
      streamFailed: false,
      usage: { promptTokens: 10, completionTokens: 5 },
    }),
    undefined,
  );
});

test("T7: domain-scoped WS->HTTP fallback drains active connection without punishing unrelated models or account health", () => {
  let now = 1_000_000;
  const tracker = new TransportCapabilityTracker(() => now);
  const connId = "ws-conn-1";
  tracker.openConnection(connId);
  tracker.enterLane(connId);

  const scopeA = {
    provider: "openai",
    model: "gpt-5",
    channelKind: "official_api" as const,
    capabilityRevision: 1,
  };
  const scopeB = {
    provider: "openai",
    model: "gpt-4o",
    channelKind: "official_api" as const,
    capabilityRevision: 1,
  };

  tracker.markWsUnsupported(scopeA, {
    connectionId: connId,
    classification: "domain_ws_unsupported",
    cooldownMs: 60_000,
  });

  // Scope A routes to HTTP; scope B still prefers WS; existing lane finishes cleanly while new lanes cannot enter draining conn
  assert.equal(tracker.preferredTransport(scopeA), "http");
  assert.equal(tracker.preferredTransport(scopeB), "websocket");
  assert.equal(tracker.connectionState(connId), "draining");
  assert.equal(tracker.canAcceptNewLane(connId), false);

  tracker.leaveLane(connId);
  assert.equal(tracker.connectionState(connId), "closed");
  now += 61_000;
  assert.equal(tracker.preferredTransport(scopeA), "websocket");
});

test("T12: CLI/Web direct-only, runtimeReady guard, normalized root path boundary, and reversible stop", () => {
  const registry = new ChannelRegistry();
  registry.registerAdapter(doubaoAdapter);
  registry.replace({
    registrations: [
      makeReg("ch-cli", doubaoAdapter, {
        logicalKind: "cli_backend",
        readiness: {
          installed: true,
          authenticated: true,
          runtimeReady: false,
        },
      }),
      makeReg("ch-web", doubaoAdapter, {
        logicalKind: "web_session",
        readiness: { installed: true, authenticated: true, runtimeReady: true },
      }),
    ],
    states: new Map(),
  });

  const scheduler = new Scheduler(registry);
  const plan = scheduler.previewRoutePlan({
    model: "gpt-4o",
    operation: "chat",
    routeMode: "pooled",
  });
  assert.equal(plan.selectedChannelId, undefined);
  assert.equal(plan.noCapableReason, "NO_CAPABLE_CHANNEL");
  assert.ok(
    plan.excludedCandidates.some(
      (c) => c.channelId === "ch-cli" && c.reason === "runtime_not_ready",
    ),
  );
  assert.ok(
    plan.excludedCandidates.some(
      (c) => c.channelId === "ch-web" && c.reason === "direct_only_violation",
    ),
  );

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kk-root-"));
  try {
    const dataRoot = path.join(tmpRoot, "kk-studio");
    fs.mkdirSync(dataRoot, { recursive: true });
    assert.equal(isWithinNormalizedDataRoot("D:/", dataRoot), false);
    assert.equal(
      isWithinNormalizedDataRoot(path.parse(tmpRoot).root, dataRoot),
      false,
    );
    assert.equal(isWithinNormalizedDataRoot("/", dataRoot), false);
    assert.equal(
      isWithinNormalizedDataRoot(
        path.join(tmpRoot, "kk-studio-other"),
        dataRoot,
      ),
      false,
    );
    assert.equal(
      isWithinNormalizedDataRoot(
        path.join(dataRoot, "workers", "p1"),
        dataRoot,
      ),
      true,
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  const prevState = { running: true, pid: 1234 };
  const stopResult = runReversibleStop(prevState, () => {
    throw new Error("EPERM");
  });
  assert.equal(stopResult.stopped, false);
  assert.deepEqual(stopResult.restoredState, prevState);
});

test("T13: ForeignReasoningSanitizer strips cross-provider reasoning & drops unreplayable compaction with scoped 24h cache", () => {
  let now = 1_000_000;
  const sanitizer = new ForeignReasoningSanitizer({ now: () => now });
  const scope = { sessionId: "s1", accountId: "acc1", model: "claude-3-7" };
  sanitizer.cacheThoughtSignature(scope, "msg-1", "sig_abc");
  assert.equal(sanitizer.getCachedSignature(scope, "msg-1"), "sig_abc");
  assert.equal(
    sanitizer.getCachedSignature(
      { sessionId: "s1", accountId: "acc2", model: "claude-3-7" },
      "msg-1",
    ),
    undefined,
  );

  const output = sanitizer.sanitizeMessages(
    [
      {
        id: "m1",
        role: "assistant",
        provider: "anthropic",
        reasoning: "internal",
        thoughtSignature: "sig_abc",
        thinkingBlocks: [{ thinking: "step" }],
        content: "Answer",
      },
      {
        id: "m2",
        role: "system",
        provider: "anthropic",
        type: "compaction",
        content: "encrypted-blob",
      },
    ],
    "openai",
  );

  assert.equal(output.messages.length, 1);
  assert.equal(output.messages[0]?.reasoning, undefined);
  assert.equal(output.messages[0]?.thoughtSignature, undefined);
  assert.equal(output.messages[0]?.thinkingBlocks, undefined);
  assert.equal(output.foreignCompactionDropped, 1);
  assert.ok(output.events.includes("foreign_compaction_dropped"));

  now += 24 * 60 * 60 * 1000 + 1;
  assert.equal(sanitizer.getCachedSignature(scope, "msg-1"), undefined);
});

test("T14: AccountPool scoped 429 cooldown isolates failing (account, channel, model) without blocking healthy model", () => {
  const now = 5_000_000;
  const pool = new AccountPool("pool-1", [{ credentialRef: "cred_main" }], {
    now: () => now,
  });

  pool.recordScoped429("cred_main", "ch-relay", "gpt-4o", 30_000);
  assert.equal(
    pool.isScopedCoolingDown("cred_main", "ch-relay", "gpt-4o"),
    true,
  );
  assert.equal(
    pool.isScopedCoolingDown("cred_main", "ch-relay", "gpt-4o-mini"),
    false,
  );

  const snapshot = pool.peekCandidates(now);
  assert.equal(snapshot[0]?.tier, "ready");
});

test("T15: GatewayToolSafetyGuard enforces truncation gate, fingerprint, commitIntent, breaker & dialect schemas", () => {
  const guard = new GatewayToolSafetyGuard();

  const truncDecision = guard.evaluateToolCall({
    finishReason: "length",
    toolName: "write_file",
    args: { path: "a.ts" },
    replaySafe: false,
  });
  assert.equal(truncDecision.allowed, false);
  assert.equal(truncDecision.reason, "truncated_tool_call_blocked");

  const fp = guard.computeApprovalFingerprint("write_file", {
    path: "a.ts",
    lines: 10,
  });
  assert.equal(
    guard.verifyApprovalFingerprint(fp, "write_file", {
      lines: 10,
      path: "a.ts",
    }),
    true,
  );
  assert.equal(
    guard.verifyApprovalFingerprint(fp, "write_file", {
      lines: 20,
      path: "a.ts",
    }),
    false,
  );

  const intent = guard.recordCommitIntent("call_99", "delete_asset", {
    recordedReplaySafe: false,
  });
  assert.equal(guard.canReplayCommitIntent(intent, true), false);
  assert.equal(
    guard.canReplayCommitIntent({ ...intent, recordedReplaySafe: true }, false),
    false,
  );
  assert.equal(
    guard.canReplayCommitIntent({ ...intent, recordedReplaySafe: true }, true),
    true,
  );

  assert.equal(
    guard.recordToolFailure("fetch_url", "ECONNRESET").tripped,
    false,
  );
  assert.equal(
    guard.recordToolFailure("fetch_url", "ECONNRESET").tripped,
    false,
  );
  assert.equal(
    guard.recordToolFailure("fetch_url", "ECONNRESET").tripped,
    true,
  );
  assert.equal(guard.isBreakerTripped("fetch_url"), true);

  const geminiSchema = guard.sanitizeSchemaForDialect(
    {
      type: "object",
      $schema: "http://json-schema.org/draft-07/schema#",
      additionalProperties: false,
      properties: {
        mode: { enum: ["fast", "slow"], format: "uri" },
      },
    },
    "gemini",
  );
  assert.equal("$schema" in geminiSchema, false);
  assert.equal("additionalProperties" in geminiSchema, false);
  const props = geminiSchema.properties as Record<
    string,
    Record<string, unknown>
  >;
  assert.equal(props.mode?.format, undefined);
  assert.equal(props.mode?.type, "string");

  const errMsg = guard.formatValidationError(
    "fetch_url",
    "Expected string for url",
    geminiSchema,
  );
  assert.ok(errMsg.includes("fetch_url"));
  assert.ok(errMsg.includes("Expected string for url"));
  assert.ok(errMsg.includes('"properties"'));
});

test("ConfigOwnershipLedgerManager & StageTrace preserve user drift and record failure spans safely", () => {
  const manager = new ConfigOwnershipLedgerManager();
  let config: Record<string, unknown> = {
    theme: "dark",
    baseUrl: "https://old.example",
  };
  const ledger = manager.applyManagedFields(config, {
    baseUrl: "https://kk.example",
  });
  config = ledger.nextConfig;
  assert.equal(config.baseUrl, "https://kk.example");

  // User edits managed baseUrl manually
  config = { ...config, baseUrl: "https://user-custom.example" };
  const preview = manager.previewDisconnectRollback(config, ledger.ledger);
  assert.equal(preview.preservedFields.includes("baseUrl"), true);
  assert.equal(preview.driftReasonByField.baseUrl, "user_drift_preserved");
  assert.equal(preview.rolledBackConfig.theme, "dark");

  const trace = new StageTrace();
  trace.startStage("plan", 100);
  trace.endStage("plan", 115);
  trace.startStage("transport", 115);
  trace.finalize(140, new Error("boom"));
  const spans = trace.spans();
  assert.equal(spans.length, 2);
  assert.equal(spans[0]?.durationMs, 15);
  assert.equal(spans[1]?.status, "failed");
});

test("F1-F8 regression guards: enforce CLI/Web readiness, legacy chain isolation, direct channel binding, WS 426 live retry, scoped 429 isolation, and pure preview", async () => {
  const mkAdapter = (
    provider: string,
    submitImpl: ChannelAdapter["submit"],
  ): ChannelAdapter => ({
    ...doubaoAdapter,
    provider,
    submit: submitImpl,
  });

  // F1 + F2: pooled bypass blocked & direct requires positive readiness
  let directCalls = 0;
  const cliAdapter = mkAdapter("mock-cli", async () => {
    directCalls += 1;
    return { kind: "text", text: "cli-ok" };
  });
  const regCli = new ChannelRegistry();
  regCli.registerAdapter(cliAdapter);
  regCli.replace({
    registrations: [
      makeReg("ch-cli-ready", cliAdapter, {
        logicalKind: "cli_backend",
        readiness: { installed: true, authenticated: true, runtimeReady: true },
      }),
      makeReg("ch-web-missing", cliAdapter, {
        logicalKind: "web_session",
      }),
    ],
    states: new Map(),
  });
  const cliScheduler = new Scheduler(regCli, {
    now: () => 1000,
    random: () => 0,
  });
  await assert.rejects(() =>
    cliScheduler.dispatch({
      model: "gpt-4o",
      operation: "chat",
      input: { model: "gpt-4o", prompt: "hi", attachments: [] },
      idempotencyKey: "cli-pooled",
      routeMode: "pooled",
      resolveSecret: async () => "sk",
    }),
  );
  await assert.rejects(() =>
    cliScheduler.dispatch({
      model: "gpt-4o",
      operation: "chat",
      input: { model: "gpt-4o", prompt: "hi", attachments: [] },
      idempotencyKey: "web-unverified",
      routeMode: "direct",
      channelId: "ch-web-missing",
      resolveSecret: async () => "sk",
    }),
  );
  assert.equal(directCalls, 0);

  // F3 + F4: direct channel mismatch invalidates plan; legacy downgradeChain blocked without policy; allowModelSubstitution=false honored
  const fallbackPool = new AccountPool(
    "ch-p1",
    [{ credentialRef: "cred_p1" }],
    {
      now: () => 1000,
      downgradeChain: ["gpt-4o-mini"],
    },
  );
  let subModels: string[] = [];
  const pAdapter = mkAdapter("mock-policy", async (_ctx, input) => {
    subModels.push(input.model);
    throw Object.assign(new Error("429"), {
      normalized: {
        errorClass: "RATE_LIMITED",
        httpStatus: 429,
        retryable: true,
        cooldownMs: 1000,
      },
    });
  });
  const regPol = new ChannelRegistry();
  regPol.registerAdapter(pAdapter);
  regPol.replace({
    registrations: [
      makeReg("ch-p1", pAdapter, { credentialRef: "cred_p1" }),
      makeReg("ch-p2", pAdapter, {
        credentialRef: "cred_p2",
        modelMapping: { "gpt-4o": "gpt-4o", "gpt-4o-mini": "gpt-4o-mini" },
      }),
    ],
    states: new Map(),
  });
  const polScheduler = new Scheduler(regPol, {
    now: () => 1000,
    random: () => 0,
    coolingWaitLimitMs: 0,
    accountPools: { "ch-p1": fallbackPool },
  });
  const pDirect = polScheduler.previewRoutePlan({
    model: "gpt-4o",
    operation: "chat",
    routeMode: "direct",
    channelId: "ch-p1",
  });
  assert.equal(pDirect.directChannelId, "ch-p1");
  await assert.rejects(
    () =>
      polScheduler.dispatch({
        model: "gpt-4o",
        operation: "chat",
        input: { model: "gpt-4o", prompt: "hi", attachments: [] },
        idempotencyKey: "direct-drift",
        routeMode: "direct",
        channelId: "ch-p2",
        expectedPlan: pDirect,
        resolveSecret: async () => "sk",
      }),
    (err: unknown) => (err as { code?: string }).code === "STALE_ROUTE_PLAN",
  );
  await assert.rejects(() =>
    polScheduler.dispatch({
      model: "gpt-4o",
      operation: "chat",
      input: { model: "gpt-4o", prompt: "hi", attachments: [] },
      idempotencyKey: "no-policy-chain",
      resolveSecret: async () => "sk",
    }),
  );
  assert.equal(subModels.includes("gpt-4o-mini"), false);

  subModels = [];
  await assert.rejects(() =>
    polScheduler.dispatch({
      model: "missing-model",
      operation: "chat",
      input: { model: "missing-model", prompt: "hi", attachments: [] },
      idempotencyKey: "deny-sub",
      fallbackPolicy: {
        id: "deny",
        allowedModels: ["gpt-4o"],
        allowModelSubstitution: false,
      },
      resolveSecret: async () => "sk",
    }),
  );
  assert.equal(subModels.length, 0);

  // F5: live WS 426 triggers domain markWsUnsupported & retries same account via HTTP
  let now = 1000;
  const wsTransports: Array<string | undefined> = [];
  const wsAdapter = mkAdapter("mock-ws", async (_ctx, _input, reqCtx) => {
    wsTransports.push(reqCtx.transport);
    if (reqCtx.transport === "websocket") {
      throw Object.assign(new Error("upgrade required"), {
        normalized: {
          errorClass: "UPSTREAM_ERROR",
          httpStatus: 426,
          retryable: true,
        },
        code: "WS_UPGRADE_REJECTED",
      });
    }
    return { kind: "text", text: "http-recovered" };
  });
  const regWs = new ChannelRegistry();
  regWs.registerAdapter(wsAdapter);
  regWs.replace({
    registrations: [
      makeReg("ch-ws", wsAdapter, {
        modelMapping: { "gpt-5": "gpt-5", "gpt-4o": "gpt-4o" },
      }),
    ],
    states: new Map(),
  });
  const wsScheduler = new Scheduler(regWs, {
    now: () => now,
    coolingWaitLimitMs: 0,
  });
  const wsOutcome = await wsScheduler.dispatch({
    model: "gpt-5",
    operation: "chat",
    input: { model: "gpt-5", prompt: "ws test", attachments: [] },
    idempotencyKey: "ws-fallback-1",
    transportPreference: "websocket",
    resolveSecret: async () => "sk",
  });
  assert.equal(wsOutcome.kind === "text" && wsOutcome.text, "http-recovered");
  assert.deepEqual(wsTransports, ["websocket", "http"]);
  assert.equal(
    wsScheduler.transportTracker().preferredTransport({
      provider: "mock-ws",
      model: "gpt-5",
      channelKind: "official_api",
      capabilityRevision: wsScheduler.revisions().capabilityRevision,
    }),
    "http",
  );

  // F6 + F7 + F8: scoped 429 on gpt-5 does not block gpt-4o on same pooled account; preview respects leases & never deletes Map or advances CB
  const sharedPool = new AccountPool(
    "ch-scoped",
    [{ credentialRef: "cred_shared" }],
    {
      now: () => now,
    },
  );
  const scopedAdapter = mkAdapter("mock-scoped", async (_ctx, input) => {
    if (input.model === "gpt-5") {
      throw Object.assign(new Error("429 on gpt-5"), {
        normalized: {
          errorClass: "RATE_LIMITED",
          httpStatus: 429,
          retryable: true,
          cooldownMs: 60_000,
        },
      });
    }
    return { kind: "text", text: `ok-${input.model}` };
  });
  const regScoped = new ChannelRegistry();
  regScoped.registerAdapter(scopedAdapter);
  regScoped.replace({
    registrations: [
      makeReg("ch-scoped", scopedAdapter, {
        credentialRef: "cred_shared",
        modelMapping: { "gpt-5": "gpt-5", "gpt-4o": "gpt-4o" },
      }),
    ],
    states: new Map(),
  });
  const scopedScheduler = new Scheduler(regScoped, {
    now: () => now,
    coolingWaitLimitMs: 0,
    maxConcurrency: 1,
    accountConcurrency: 1,
    accountPools: { "ch-scoped": sharedPool },
  });
  await assert.rejects(() =>
    scopedScheduler.dispatch({
      model: "gpt-5",
      operation: "chat",
      input: { model: "gpt-5", prompt: "hi", attachments: [] },
      idempotencyKey: "scoped-a",
      routeMode: "direct",
      resolveSecret: async () => "sk",
    }),
  );
  const okB = await scopedScheduler.dispatch({
    model: "gpt-4o",
    operation: "chat",
    input: { model: "gpt-4o", prompt: "hi", attachments: [] },
    idempotencyKey: "scoped-b",
    routeMode: "direct",
    resolveSecret: async () => "sk",
  });
  assert.equal(okB.kind === "text" && okB.text, "ok-gpt-4o");

  // F8: lease busy preview exclusion
  const releaseLease = scopedScheduler.acquireLease("cred_shared");
  try {
    const busyPlan = scopedScheduler.previewRoutePlan({
      model: "gpt-4o",
      operation: "chat",
    });
    assert.equal(busyPlan.selectedChannelId, undefined);
    assert.equal(busyPlan.excludedCandidates[0]?.reason, "concurrency_busy");
    assert.equal(busyPlan.excludedCandidates[0]?.stateClass, "Busy");
  } finally {
    releaseLease();
  }

  // F7: preview never deletes expired transport entries
  const expScope = {
    provider: "mock-scoped",
    model: "gpt-4o",
    channelKind: "official_api" as const,
    capabilityRevision: scopedScheduler.revisions().capabilityRevision,
  };
  scopedScheduler
    .transportTracker()
    .markWsUnsupported(expScope, { cooldownMs: 1000 });
  now += 2000;
  const origDelete = Map.prototype.delete;
  const deletes: unknown[] = [];
  Map.prototype.delete = function (k: unknown) {
    deletes.push(k);
    return origDelete.call(this, k);
  };
  try {
    scopedScheduler.previewRoutePlan({ model: "gpt-4o", operation: "chat" });
  } finally {
    Map.prototype.delete = origDelete;
  }
  assert.deepEqual(deletes, []);
});

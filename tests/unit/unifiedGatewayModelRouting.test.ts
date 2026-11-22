import assert from "node:assert/strict";
import test from "node:test";
import type {
  CapabilityManifest,
  ProviderConnection,
} from "../../src/domain/providerConnections.ts";
import { doubaoAdapter } from "../../src/features/ai-gateway/channels/doubao.ts";
import {
  ChannelRegistry,
  type ChannelRegistration,
} from "../../src/features/ai-gateway/channels/registry.ts";
import {
  clampPromptCacheKey,
  Scheduler,
} from "../../src/features/ai-gateway/index.ts";
import {
  resolveAutoRoutingChannel,
  resolveEffectiveContextWindow,
  resolveThinkingVariant,
} from "../../src/features/models/index.ts";

const chatCapabilities: CapabilityManifest = {
  modalities: ["text"],
  operations: ["chat"],
  async: false,
};

function createReg(
  id: string,
  overrides: Partial<ChannelRegistration> = {},
): ChannelRegistration {
  return {
    id,
    adapter: doubaoAdapter,
    kind: "official_api",
    enabled: true,
    priority: 100,
    weight: 10,
    baseUrl: "https://api.example.com/v1",
    capabilities: chatCapabilities,
    modelMapping: { "gpt-4o": "gpt-4o-2024-08-06" },
    timeoutMs: 30_000,
    ...overrides,
  };
}

test("T1: explicit targetModel never silently falls back to a different model on operation match", () => {
  const registry = new ChannelRegistry();
  registry.registerAdapter(doubaoAdapter);
  registry.replace({
    registrations: [
      createReg("ch-openai-only", {
        modelMapping: { "gpt-4o": "gpt-4o-upstream" },
      }),
    ],
    states: new Map(),
  });

  const connections: ProviderConnection[] = [
    {
      id: "conn-fallback-bait",
      provider: "openai",
      kind: "user_byok",
      displayName: "Only GPT-4o",
      priority: 100,
      state: "active",
      concurrencyLimit: 2,
      model: "gpt-4o",
      capabilities: chatCapabilities,
    },
  ];

  const result = resolveAutoRoutingChannel({
    capability: "chat",
    registry,
    scheduler: new Scheduler(registry),
    connections,
    targetModel: "claude-3-7-sonnet",
  });

  assert.equal(result.channel, undefined);
  assert.equal(result.connectionId, undefined);
  assert.equal(result.reason, "NO_CAPABLE_CHANNEL");
  assert.equal(result.requestedModel, "claude-3-7-sonnet");
  assert.equal(result.canonicalModel, "claude-3-7-sonnet");
  assert.equal(result.resolvedProviderModel, undefined);
  assert.ok(
    result.excludedCandidates?.some((c) => c.reason === "model_mismatch"),
  );
});

test("T2: explicit fallbackPolicy allows audited downgrade with preserved four-layer identity", () => {
  const registry = new ChannelRegistry();
  registry.registerAdapter(doubaoAdapter);
  registry.replace({
    registrations: [
      createReg("ch-gpt4o", {
        kind: "openai_compatible",
        logicalKind: "relay_api",
        capabilitySource: "relay_declared",
        modelMapping: { "gpt-4o": "vendor/gpt-4o" },
      }),
    ],
    states: new Map(),
  });

  const result = resolveAutoRoutingChannel({
    capability: "chat",
    registry,
    scheduler: new Scheduler(registry),
    targetModel: "claude-3-7-sonnet",
    fallbackPolicy: {
      id: "policy-sonnet-to-gpt4o",
      allowedModels: ["gpt-4o"],
      allowModelSubstitution: true,
    },
    promptCacheKey: `user_session_${"x".repeat(90)}!@#`,
  });

  assert.equal(result.connectionId, "ch-gpt4o");
  assert.equal(result.requestedModel, "claude-3-7-sonnet");
  assert.equal(result.canonicalModel, "claude-3-7-sonnet");
  assert.equal(result.resolvedProviderModel, "vendor/gpt-4o");
  assert.equal(result.model, "vendor/gpt-4o");
  assert.equal(result.capabilitySource, "relay_declared");
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.fallbackPolicyId, "policy-sonnet-to-gpt4o");
  assert.equal(result.reason, "OK");
  assert.ok(result.promptCacheKey);
  assert.ok(result.promptCacheKey.length <= 64);
  assert.match(result.promptCacheKey, /^[A-Za-z0-9_-]+$/);
});

test("T2b: AUTO routing without explicit model preserves existing automatic selection", () => {
  const registry = new ChannelRegistry();
  registry.registerAdapter(doubaoAdapter);
  registry.replace({
    registrations: [
      createReg("ch-auto", {
        modelMapping: { "deepseek-v3": "deepseek-v3-250324" },
      }),
    ],
    states: new Map(),
  });

  const result = resolveAutoRoutingChannel({
    capability: "chat",
    registry,
  });

  assert.equal(result.connectionId, "ch-auto");
  assert.equal(result.model, "deepseek-v3-250324");
  assert.equal(result.source, "api");
});

test("Virtual model routeReason selects matching reason channel and falls back deterministically", () => {
  const registry = new ChannelRegistry();
  registry.registerAdapter(doubaoAdapter);
  registry.replace({
    registrations: [
      createReg("ch-default-high", {
        priority: 200,
        modelMapping: { "gpt-4o": "gpt-4o" },
      }),
      createReg("ch-compact-fast", {
        priority: 100,
        supportedRouteReasons: ["compact", "Background_SubAgent"],
        modelMapping: { "gpt-4o": "gpt-4o-mini-compact" },
      }),
    ],
    states: new Map(),
  });

  const compactRes = resolveAutoRoutingChannel({
    capability: "chat",
    registry,
    targetModel: "gpt-4o",
    routeReason: "compact",
  });
  assert.equal(compactRes.connectionId, "ch-compact-fast");
  assert.equal(compactRes.resolvedProviderModel, "gpt-4o-mini-compact");

  const defaultRes = resolveAutoRoutingChannel({
    capability: "chat",
    registry,
    targetModel: "gpt-4o",
    routeReason: "search",
  });
  assert.equal(defaultRes.connectionId, "ch-default-high");
});

test("T9: resolveEffectiveContextWindow enforces user override > conservative min official > relay isolation", () => {
  const userOverride = resolveEffectiveContextWindow({
    userDeclaredContextWindow: 64_000,
    officialWindows: [200_000, 128_000],
    relayWindows: [1_000_000],
  });
  assert.equal(userOverride.contextWindow, 64_000);
  assert.equal(userOverride.capabilitySource, "user_declared");

  const allOfficial = resolveEffectiveContextWindow({
    officialWindows: [200_000, 128_000],
    allCandidatesOfficial: true,
  });
  assert.equal(allOfficial.contextWindow, 128_000);
  assert.equal(allOfficial.capabilitySource, "official_catalog");

  const mixedWithRelay = resolveEffectiveContextWindow({
    officialWindows: [200_000],
    relayWindows: [32_000],
    allCandidatesOfficial: false,
  });
  assert.equal(mixedWithRelay.contextWindow, 32_000);
  assert.equal(mixedWithRelay.capabilitySource, "relay_declared");

  const relayUnverified = resolveEffectiveContextWindow({
    officialWindows: [200_000],
    allCandidatesOfficial: false,
    staticFallbackWindow: 16_384,
  });
  assert.equal(relayUnverified.contextWindow, 16_384);
  assert.equal(relayUnverified.capabilitySource, "static_fallback");
});

test("Thinking variant & PromptCacheKey clamping produce safe normalized metadata", () => {
  const variant = resolveThinkingVariant("claude-3-7-sonnet:thinking", {
    thinkingBudgetTokens: 8192,
  });
  assert.equal(variant.baseModel, "claude-3-7-sonnet");
  assert.equal(variant.thinkingEnabled, true);
  assert.equal(variant.reasoningEffort, "high");
  assert.equal(variant.budgetTokens, 8192);

  const key = clampPromptCacheKey("project/abc:turn#42/" + "a".repeat(80));
  assert.equal(key.length, 64);
  assert.match(key, /^[A-Za-z0-9_-]+$/);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  INITIAL_ONBOARDING_CONFIG,
  ONBOARDING_MCP_CLIENT_IDS,
  applyOnboardingTransition,
  assertOnboardingConfigSafe,
  canDisplayConnectionSuccess,
  deriveOnboardingConnectionView,
  evaluateOnboardingGate,
  isConnectionViewUsable,
  selectGlobalMainAgent,
  setInboundMcpIntent,
  summarizeOnboarding,
  transitionOnboarding,
  type OnboardingConfig,
} from "../../src/domain/onboardingState.ts";

const activeVerified = {
  state: "active" as const,
  verificationStatus: "verified" as const,
};

test("initial config: no Agent claimed, no MCP client enabled", () => {
  assertOnboardingConfigSafe(INITIAL_ONBOARDING_CONFIG);
  assert.equal(INITIAL_ONBOARDING_CONFIG.state, "not_started");
  assert.equal(INITIAL_ONBOARDING_CONFIG.globalDefaultMainAgentId, "none");
  assert.deepEqual(INITIAL_ONBOARDING_CONFIG.inboundMcpClientIds, []);
  assert.equal(INITIAL_ONBOARDING_CONFIG.revision, 0);
});

test("config guard: rejects secret material and unknown fields", () => {
  assert.throws(
    () =>
      assertOnboardingConfigSafe({
        ...INITIAL_ONBOARDING_CONFIG,
        apiKey: "should-never-be-stored",
      }),
    /CONFIG_SECRET_OR_INVALID/,
  );
  assert.throws(
    () =>
      assertOnboardingConfigSafe({ ...INITIAL_ONBOARDING_CONFIG, extra: 1 }),
    /ONBOARDING_INVALID_CONFIG/,
  );
  assert.throws(
    () =>
      assertOnboardingConfigSafe({
        ...INITIAL_ONBOARDING_CONFIG,
        revision: -1,
      }),
    /ONBOARDING_INVALID_CONFIG/,
  );
});

test("transition: start, complete and skip", () => {
  assert.deepEqual(transitionOnboarding("not_started", "start"), {
    state: "in_progress",
    changed: true,
    reason: "accepted",
  });
  assert.equal(transitionOnboarding("in_progress", "complete").state, "done");
  assert.equal(transitionOnboarding("not_started", "skip").state, "done");
  assert.equal(transitionOnboarding("in_progress", "skip").state, "done");
});

test("transition: defer is resumable, not a dead end", () => {
  assert.equal(transitionOnboarding("not_started", "defer").state, "deferred");
  assert.equal(transitionOnboarding("deferred", "start").state, "in_progress");
  assert.equal(transitionOnboarding("deferred", "skip").state, "done");
  assert.equal(transitionOnboarding("in_progress", "defer").state, "deferred");
});

test("transition: cancel and connection_failed never advance", () => {
  assert.deepEqual(transitionOnboarding("in_progress", "cancel"), {
    state: "in_progress",
    changed: false,
    reason: "cancelled_step",
  });
  assert.deepEqual(transitionOnboarding("in_progress", "connection_failed"), {
    state: "in_progress",
    changed: false,
    reason: "connection_unhealthy",
  });
});

test("transition: invalid moves are no-ops", () => {
  assert.equal(
    transitionOnboarding("done", "start").reason,
    "invalid_transition",
  );
  assert.equal(transitionOnboarding("done", "start").changed, false);
  assert.equal(
    transitionOnboarding("not_started", "complete").reason,
    "invalid_transition",
  );
});

test("transition: rerun returns to the wizard", () => {
  assert.deepEqual(transitionOnboarding("done", "rerun"), {
    state: "in_progress",
    changed: true,
    reason: "rerun",
  });
});

test("gate: first open and first login converge on the same decision", () => {
  const open = evaluateOnboardingGate("not_started", "first_open");
  const login = evaluateOnboardingGate("not_started", "first_login");
  assert.equal(open.show, login.show);
  assert.equal(open.resume, login.resume);
  assert.equal(open.trigger, "first_open");
  assert.equal(login.trigger, "first_login");
});

test("gate: done is hidden, in_progress resumes", () => {
  assert.equal(evaluateOnboardingGate("done", "first_open").show, false);
  assert.equal(evaluateOnboardingGate("deferred", "first_login").show, true);
  assert.equal(
    evaluateOnboardingGate("in_progress", "first_open").resume,
    true,
  );
});

test("connection view: cancelled, exhausted and probe results", () => {
  assert.equal(
    deriveOnboardingConnectionView({
      detected: true,
      credentialCancelled: true,
      connection: activeVerified,
    }),
    "cancelled",
  );
  assert.equal(
    deriveOnboardingConnectionView({
      detected: true,
      quotaExhausted: true,
      connection: activeVerified,
    }),
    "exhausted",
  );
  assert.equal(
    deriveOnboardingConnectionView({ detected: false }),
    "unavailable",
  );
  assert.equal(deriveOnboardingConnectionView({ detected: true }), "available");
});

test("connection view: failed test and unhealthy states", () => {
  assert.equal(
    deriveOnboardingConnectionView({
      detected: true,
      connection: activeVerified,
      testOk: false,
    }),
    "unhealthy",
  );
  for (const state of ["quarantined", "disabled", "degraded"] as const) {
    assert.equal(
      deriveOnboardingConnectionView({
        detected: true,
        connection: { state, verificationStatus: "verified" },
      }),
      "unhealthy",
    );
  }
});

test("connection view: cooldown expiry permits retry, not a success claim", () => {
  const connection = {
    state: "cooldown" as const,
    cooldownUntil: 2_000,
    verificationStatus: "verified" as const,
  };
  assert.equal(
    deriveOnboardingConnectionView({ detected: true, connection, now: 1_000 }),
    "cooldown",
  );
  // Expiry alone must not display success: a fresh connection test is required.
  assert.equal(
    deriveOnboardingConnectionView({ detected: true, connection, now: 3_000 }),
    "unknown",
  );
  assert.equal(
    deriveOnboardingConnectionView({
      detected: true,
      connection,
      now: 3_000,
      testOk: true,
    }),
    "connected",
  );
});

test("connection view: unverified is never reported as connected", () => {
  const view = deriveOnboardingConnectionView({
    detected: true,
    connection: { state: "active", verificationStatus: "unverified" },
    testOk: true,
  });
  assert.equal(view, "unknown");
  assert.equal(canDisplayConnectionSuccess(view), false);
  assert.equal(isConnectionViewUsable(view), false);
});

test("connection view: verified connection is the only success", () => {
  const view = deriveOnboardingConnectionView({
    detected: true,
    connection: activeVerified,
    testOk: true,
  });
  assert.equal(view, "connected");
  assert.equal(canDisplayConnectionSuccess(view), true);
  assert.equal(isConnectionViewUsable(view), true);
});

test("applyOnboardingTransition: revision increases and input stays immutable", () => {
  const first = applyOnboardingTransition(INITIAL_ONBOARDING_CONFIG, "start");
  assert.equal(first.config.state, "in_progress");
  assert.equal(first.config.revision, 1);
  assert.equal(INITIAL_ONBOARDING_CONFIG.state, "not_started");
  assert.equal(INITIAL_ONBOARDING_CONFIG.revision, 0);
  const second = applyOnboardingTransition(first.config, "complete");
  assert.equal(second.config.state, "done");
  assert.equal(second.config.revision, 2);
});

test("applyOnboardingTransition: failed step does not bump revision", () => {
  const started = applyOnboardingTransition(
    INITIAL_ONBOARDING_CONFIG,
    "start",
  ).config;
  const failed = applyOnboardingTransition(started, "cancel");
  assert.equal(failed.config, started);
  assert.equal(failed.transition.reason, "cancelled_step");
});

test("rerun keeps credentials, selected connection and MCP intents", () => {
  let config: OnboardingConfig = {
    ...INITIAL_ONBOARDING_CONFIG,
    state: "done",
    revision: 4,
    globalDefaultMainAgentId: "codex",
    selectedConnectionId: "conn-42",
    inboundMcpClientIds: ["codex-cli"],
  };
  config = applyOnboardingTransition(config, "rerun").config;
  assert.equal(config.state, "in_progress");
  assert.equal(config.selectedConnectionId, "conn-42");
  assert.deepEqual(config.inboundMcpClientIds, ["codex-cli"]);
  assert.equal(config.globalDefaultMainAgentId, "codex");
  assert.equal(config.revision, 5);
});

test("selectGlobalMainAgent: idempotent, rejects unknown ids", () => {
  const first = selectGlobalMainAgent(INITIAL_ONBOARDING_CONFIG, "codex");
  assert.equal(first.globalDefaultMainAgentId, "codex");
  assert.equal(first.revision, 1);
  assert.equal(selectGlobalMainAgent(first, "codex"), first);
  assert.throws(
    () => selectGlobalMainAgent(first, "unknown-agent" as never),
    /ONBOARDING_UNKNOWN_MAIN_AGENT/,
  );
});

test("setInboundMcpIntent: enable, idempotent, disable, unknown rejected", () => {
  const enabled = setInboundMcpIntent(
    INITIAL_ONBOARDING_CONFIG,
    "claude-code-cli",
    true,
  );
  assert.deepEqual(enabled.inboundMcpClientIds, ["claude-code-cli"]);
  assert.equal(setInboundMcpIntent(enabled, "claude-code-cli", true), enabled);
  const disabled = setInboundMcpIntent(enabled, "claude-code-cli", false);
  assert.deepEqual(disabled.inboundMcpClientIds, []);
  assert.throws(
    () => setInboundMcpIntent(enabled, "unknown-client" as never, true),
    /ONBOARDING_UNKNOWN_MCP_CLIENT/,
  );
});

test("MCP client list matches the seven switches from the reference study", () => {
  assert.equal(ONBOARDING_MCP_CLIENT_IDS.length, 7);
  assert.equal(new Set(ONBOARDING_MCP_CLIENT_IDS).size, 7);
});

test("summary: all candidates unavailable still completes, but reports no success", () => {
  const skipped = applyOnboardingTransition(
    INITIAL_ONBOARDING_CONFIG,
    "skip",
  ).config;
  const summary = summarizeOnboarding(skipped, [
    "unavailable",
    "unavailable",
    "unavailable",
  ]);
  assert.equal(summary.state, "done");
  assert.equal(summary.verifiedConnections, 0);
  assert.equal(summary.canReportConfigurationSuccess, false);
});

test("summary: unverified connection cannot be reported as configured", () => {
  const config: OnboardingConfig = {
    ...INITIAL_ONBOARDING_CONFIG,
    state: "done",
    globalDefaultMainAgentId: "codex",
  };
  const summary = summarizeOnboarding(config, ["connected", "unknown"]);
  assert.equal(summary.verifiedConnections, 1);
  assert.equal(summary.unverifiedConnections, 1);
  assert.equal(summary.canReportConfigurationSuccess, false);
});

test("summary: fully verified setup can report success", () => {
  const config: OnboardingConfig = {
    ...INITIAL_ONBOARDING_CONFIG,
    state: "done",
    globalDefaultMainAgentId: "codex",
    inboundMcpClientIds: ["codex-cli", "claude-desktop"],
  };
  const summary = summarizeOnboarding(config, ["connected", "connected"]);
  assert.equal(summary.verifiedConnections, 2);
  assert.equal(summary.pendingMcpClients, 2);
  assert.equal(summary.canReportConfigurationSuccess, true);
});

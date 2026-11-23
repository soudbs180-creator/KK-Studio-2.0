import assert from "node:assert/strict";
import test from "node:test";
import {
  INITIAL_ONBOARDING_CONFIG,
  applyOnboardingTransition,
  evaluateOnboardingGate,
  type OnboardingConfig,
} from "../../src/domain/onboardingState.ts";
import {
  ONBOARDING_CORRUPT_KEY,
  ONBOARDING_STORAGE_KEY,
  createMemoryOnboardingStore,
  createOnboardingRepository,
  type OnboardingKeyValueStore,
} from "../../src/runtime/onboardingStore.ts";

const doneConfig: OnboardingConfig = {
  ...INITIAL_ONBOARDING_CONFIG,
  state: "done",
  revision: 4,
  globalDefaultMainAgentId: "codex",
  selectedConnectionId: "conn-42",
  inboundMcpClientIds: ["codex-cli"],
};

test("empty store reads as the untouched initial config", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  assert.deepEqual(repo.read(), INITIAL_ONBOARDING_CONFIG);
});

test("write then read round-trips the whole config", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  const result = repo.write(doneConfig);
  assert.equal(result.code, "ok");
  assert.deepEqual(repo.read(), doneConfig);
});

test("optimistic lock: stale revision never overwrites concurrent changes", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  repo.write({ ...doneConfig, revision: 3 });
  const stale = repo.write({ ...doneConfig, state: "in_progress" }, 0);
  assert.equal(stale.code, "revision_conflict");
  assert.equal(stale.config.revision, 3);
  assert.equal(repo.read().revision, 3);
  assert.equal(repo.read().state, "done");
});

test("invalid config: secret material is rejected and never persisted", () => {
  const store = createMemoryOnboardingStore();
  const repo = createOnboardingRepository(store);
  const poisoned = {
    ...doneConfig,
    apiKey: "must-never-be-written",
  } as unknown as OnboardingConfig;
  const result = repo.write(poisoned);
  assert.equal(result.code, "invalid_config");
  assert.equal(store.getItem(ONBOARDING_STORAGE_KEY), null);
});

test("invalid config: unknown fields and negative revisions are rejected", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  assert.equal(
    repo.write({ ...doneConfig, extra: true } as unknown as OnboardingConfig)
      .code,
    "invalid_config",
  );
  assert.equal(
    repo.write({ ...doneConfig, revision: -1 }).code,
    "invalid_config",
  );
  assert.equal(repo.read().revision, 0);
});

test("damaged payload falls back to initial but is preserved, not deleted", () => {
  const store = createMemoryOnboardingStore();
  store.setItem(ONBOARDING_STORAGE_KEY, "{not-json");
  const repo = createOnboardingRepository(store);
  assert.deepEqual(repo.read(), INITIAL_ONBOARDING_CONFIG);
  assert.equal(store.getItem(ONBOARDING_CORRUPT_KEY), "{not-json");
  assert.equal(store.getItem(ONBOARDING_STORAGE_KEY), null);
});

test("reset clears config but keeps the damaged evidence", () => {
  const store = createMemoryOnboardingStore();
  store.setItem(ONBOARDING_STORAGE_KEY, "garbage");
  const repo = createOnboardingRepository(store);
  repo.read();
  repo.write(doneConfig);
  repo.reset();
  assert.equal(store.getItem(ONBOARDING_STORAGE_KEY), null);
  assert.equal(store.getItem(ONBOARDING_CORRUPT_KEY), "garbage");
});

test("storage failure leaves the effective config unchanged", () => {
  const base = createMemoryOnboardingStore();
  const failing: OnboardingKeyValueStore = {
    getItem: base.getItem,
    removeItem: base.removeItem,
    setItem: () => {
      throw new Error("QUOTA_EXCEEDED");
    },
  };
  const repo = createOnboardingRepository(failing);
  const result = repo.write(doneConfig);
  assert.equal(result.code, "storage_error");
  assert.equal(result.config.revision, 0);
  assert.deepEqual(repo.read(), INITIAL_ONBOARDING_CONFIG);
});

test("subscribers fire only on successful writes and can unsubscribe", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  let calls = 0;
  const unsubscribe = repo.subscribe(() => {
    calls += 1;
  });
  assert.equal(repo.write(doneConfig).code, "ok");
  assert.equal(calls, 1);
  assert.equal(
    repo.write({
      ...INITIAL_ONBOARDING_CONFIG,
      extra: 1,
    } as unknown as OnboardingConfig).code,
    "invalid_config",
  );
  assert.equal(calls, 1);
  unsubscribe();
  assert.equal(repo.write({ ...doneConfig, revision: 5 }).code, "ok");
  assert.equal(calls, 1);
});

test("rollback restores the previous snapshot with a fresh revision", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  repo.write({
    ...INITIAL_ONBOARDING_CONFIG,
    state: "in_progress",
    revision: 1,
  });
  repo.write({ ...INITIAL_ONBOARDING_CONFIG, state: "done", revision: 2 }, 1);
  const rolled = repo.rollback();
  assert.equal(rolled.code, "ok");
  assert.equal(rolled.config.state, "in_progress");
  assert.equal(rolled.config.revision, 3);
  assert.equal(repo.read().state, "in_progress");
});

test("rollback without a snapshot is a no-op, not a fabricated config", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  const result = repo.rollback();
  assert.equal(result.code, "invalid_config");
  assert.deepEqual(result.config, INITIAL_ONBOARDING_CONFIG);
});

test("restart resumes an unfinished wizard instead of restarting", () => {
  const store = createMemoryOnboardingStore();
  const first = createOnboardingRepository(store);
  first.write({
    ...INITIAL_ONBOARDING_CONFIG,
    state: "in_progress",
    revision: 1,
  });
  const restarted = createOnboardingRepository(store);
  const state = restarted.read().state;
  assert.equal(state, "in_progress");
  assert.equal(evaluateOnboardingGate(state, "first_open").resume, true);
});

test("end-to-end rerun keeps credentials, connection and MCP intents", () => {
  const repo = createOnboardingRepository(createMemoryOnboardingStore());
  repo.write(doneConfig);
  const { config } = applyOnboardingTransition(repo.read(), "rerun");
  const result = repo.write(config, doneConfig.revision);
  assert.equal(result.code, "ok");
  const stored = repo.read();
  assert.equal(stored.state, "in_progress");
  assert.equal(stored.selectedConnectionId, "conn-42");
  assert.deepEqual(stored.inboundMcpClientIds, ["codex-cli"]);
  assert.equal(stored.globalDefaultMainAgentId, "codex");
  assert.equal(stored.revision, 5);
});

test("persisted payload contains no credential fields", () => {
  const store = createMemoryOnboardingStore();
  const repo = createOnboardingRepository(store);
  repo.write(doneConfig);
  const raw = store.getItem(ONBOARDING_STORAGE_KEY) ?? "";
  assert.ok(!/apiKey|token|password|secret|credential(?!Ref)/i.test(raw));
  assert.ok(raw.includes("selectedConnectionId"));
});

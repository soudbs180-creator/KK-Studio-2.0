import assert from "node:assert/strict";
import { test } from "node:test";
import {
  capabilitySupportSchema,
  deriveConnectionReadiness,
  isVerifiedConnection,
  narrowCapabilitySupport,
} from "../../src/domain/connectionReadiness.ts";
import {
  canDisplayConnectionSuccess,
  deriveOnboardingConnectionView,
} from "../../src/domain/onboardingState.ts";

test("onboarding uses the shared projection and keeps its former signature", () => {
  assert.equal(deriveOnboardingConnectionView, deriveConnectionReadiness);
  assert.equal(canDisplayConnectionSuccess, isVerifiedConnection);
  const testResult = {
    detected: true,
    testOk: true,
    connection: { state: "active" as const },
  };
  assert.equal(deriveConnectionReadiness(testResult), "unknown");
  assert.equal(
    deriveConnectionReadiness({
      ...testResult,
      connection: { ...testResult.connection, verificationStatus: "verified" },
    }),
    "connected",
  );
});

test("durable cooldown and quota remain distinct from health", () => {
  const online = {
    detected: true,
    testOk: true,
    connection: {
      state: "cooldown" as const,
      cooldownUntil: 10_000,
      verificationStatus: "verified" as const,
    },
  };
  assert.equal(
    deriveConnectionReadiness({ ...online, now: 7_000 }),
    "cooldown",
  );
  assert.equal(
    deriveConnectionReadiness({ ...online, now: 7_000, quotaExhausted: true }),
    "exhausted",
  );
  assert.equal(
    deriveConnectionReadiness({ ...online, now: 11_000, testOk: undefined }),
    "unknown",
  );
  assert.equal(
    deriveConnectionReadiness({
      ...online,
      now: 11_000,
      credentialCancelled: true,
    }),
    "cancelled",
  );
});

test("a nested declaration cannot turn upstream unknown or unsupported into support", () => {
  assert.equal(narrowCapabilitySupport(), "unknown");
  assert.equal(narrowCapabilitySupport("supported"), "supported");
  for (const parent of capabilitySupportSchema.options) {
    for (const child of capabilitySupportSchema.options) {
      const result = narrowCapabilitySupport(parent, child);
      assert.ok(
        capabilitySupportSchema.options.indexOf(result) <=
          capabilitySupportSchema.options.indexOf(parent),
      );
      assert.ok(
        capabilitySupportSchema.options.indexOf(result) <=
          capabilitySupportSchema.options.indexOf(child),
      );
    }
  }
  assert.equal(
    narrowCapabilitySupport("supported", "unsupported"),
    "unsupported",
  );
  assert.equal(narrowCapabilitySupport("unknown", "supported"), "unknown");
  assert.equal(
    narrowCapabilitySupport("unsupported", "supported"),
    "unsupported",
  );
});

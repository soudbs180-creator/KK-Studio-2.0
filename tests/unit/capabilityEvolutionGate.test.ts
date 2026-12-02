import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateCandidateAdmission,
  pinTaskExecutionVersions,
  rollbackCapabilityVersion,
  type CapabilityEvolutionRecord,
} from "../../src/domain/capabilityEvolutionGate.ts";

function makeRecord(
  overrides: Partial<CapabilityEvolutionRecord> = {},
): CapabilityEvolutionRecord {
  return {
    id: "cap.visual-caption",
    entityKind: "skill",
    name: "Visual Caption Adapter",
    version: "1.0.0",
    sourceTrust: "verified_repo",
    license: "MIT",
    supportedFeatures: ["vision.caption"],
    inputFormat: "image_ref",
    outputFormat: "caption_text",
    qualityScore: 0.9,
    latencyMs: 420,
    costPerCallUsd: 0.004,
    requiredPermissions: ["asset:read"],
    contractCompatible: true,
    securityScanPassed: true,
    permissionEscalation: false,
    requiresUnreviewedInstall: false,
    canaryVerified: true,
    stage: "active",
    pinningSupported: true,
    healthStatus: "healthy",
    ...overrides,
  };
}

test("evaluateCandidateAdmission blocks untrusted, AGPL, permission-escalating, or regressed updates", () => {
  const baseline = makeRecord();

  const agpl = evaluateCandidateAdmission(
    makeRecord({ version: "2.0.0", license: "AGPL-3.0" }),
    baseline,
  );
  assert.equal(agpl.admitted, false);
  assert.equal(agpl.targetStage, "quarantined");

  const unreviewed = evaluateCandidateAdmission(
    makeRecord({ version: "2.0.1", requiresUnreviewedInstall: true }),
    baseline,
  );
  assert.equal(unreviewed.admitted, false);

  const escalated = evaluateCandidateAdmission(
    makeRecord({ version: "2.0.2", permissionEscalation: true }),
    baseline,
  );
  assert.equal(escalated.admitted, false);

  const regressed = evaluateCandidateAdmission(
    makeRecord({ version: "2.0.3", qualityScore: 0.72 }),
    baseline,
  );
  assert.equal(regressed.admitted, false);
  assert.match(regressed.reasons.join("\n"), /质量退化/);

  const canaryPending = evaluateCandidateAdmission(
    makeRecord({ version: "2.1.0", canaryVerified: false, qualityScore: 0.94 }),
    baseline,
  );
  assert.equal(canaryPending.admitted, true);
  assert.equal(canaryPending.targetStage, "security_checked");

  const ready = evaluateCandidateAdmission(
    makeRecord({ version: "2.1.0", canaryVerified: true, qualityScore: 0.94 }),
    baseline,
  );
  assert.equal(ready.admitted, true);
  assert.equal(ready.targetStage, "active");
});

test("pinTaskExecutionVersions pins local capabilities and notes unpinnable external services", () => {
  const snap = pinTaskExecutionVersions("task-100", [
    makeRecord(),
    makeRecord({
      id: "model.external-gen",
      entityKind: "model",
      name: "Hosted Image API",
      version: "2026-12",
      license: "Service-API",
      pinningSupported: false,
      pinnedLimitations: "外部模型服务端可能静默热更新，已记录接口日期标记。",
    }),
  ]);
  assert.equal(snap.entries.length, 2);
  assert.equal(snap.externalDynamicWarnings.length, 1);
  assert.match(snap.externalDynamicWarnings[0], /接口日期标记/);
});

test("rollbackCapabilityVersion restores previous stable version and marks failing version rolled_back", () => {
  const v1 = makeRecord({ version: "1.0.0", stage: "discovered" });
  const v2 = makeRecord({ version: "2.0.0", stage: "active" });
  const { updated, restored } = rollbackCapabilityVersion(
    [v1, v2],
    "cap.visual-caption",
    "2.0.0",
    "1.0.0",
  );
  assert.equal(restored, true);
  assert.equal(updated[0].stage, "active");
  assert.equal(updated[1].stage, "rolled_back");
});

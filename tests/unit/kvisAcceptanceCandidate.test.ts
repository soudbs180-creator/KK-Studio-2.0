import assert from "node:assert/strict";
import test from "node:test";
import { createInitialVisualDnaProfile } from "../../packages/creation-contracts/index.ts";
import { measureVisualWhitespace } from "../../src/domain/measureVisualWhitespace.ts";
import {
  proposeVisualAcceptanceCandidate,
  type MeasuredVisualAcceptance,
} from "../../src/domain/visualAcceptanceCandidate.ts";
import { applyApprovedEvolutionCandidate } from "../../src/domain/visualEvolution.ts";
import { resolveEffectiveVisualDnaRules } from "../../src/domain/visualContextAssembler.ts";

test("only edge-connected uniform space is estimated as whitespace", () => {
  const size = 32;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 8; y < 24; y++)
    for (let x = 8; x < 24; x++)
      data.set([60, 70, 80, 255], (y * size + x) * 4);
  data.set([255, 255, 255, 255], (16 * size + 16) * 4);
  assert.deepEqual(measureVisualWhitespace(data, size, size), {
    status: "measured",
    ratio: 0.75,
    borderAgreement: 1,
  });
  assert.equal(
    measureVisualWhitespace(
      new Uint8ClampedArray(data.length).fill(255),
      size,
      size,
    ).status,
    "unverified",
  );
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size / 2; x++)
      data.set([20, 20, 20, 255], (y * size + x) * 4);
  assert.equal(measureVisualWhitespace(data, size, size).status, "unverified");
});

const sample = (index: number, planId: string): MeasuredVisualAcceptance => ({
  approvedAt: 1795751888322,
  title: "已验收样本",
  reportId: `report-${index}`,
  assetId: `asset-${index.toString().padStart(24, "0")}`,
  productIds: [],
  planId,
  measurement: { status: "measured", ratio: 0.41, borderAgreement: 1 },
});

test("multiple output images from one acceptance are insufficient, and approval stays project scoped", () => {
  const profile = createInitialVisualDnaProfile();
  const one = proposeVisualAcceptanceCandidate("project", profile, [
    sample(1, "plan"),
    sample(2, "plan"),
  ])!;
  assert.equal(one.evaluation.passed, false);
  const two = proposeVisualAcceptanceCandidate("project", profile, [
    sample(1, "plan"),
    sample(2, "other-plan"),
  ])!;
  assert.equal(two.evaluation.passed, true);
  const promoted = applyApprovedEvolutionCandidate(
    profile,
    two.candidate,
    two.approval,
  );
  assert.equal(promoted.revision, 2);
  assert.equal(promoted.rules.at(-1)?.parameters?.minSafeWhitespaceRatio, 0.4);
  assert.equal(promoted.rules.at(-1)?.scopeTargetId, "project");
  assert(
    resolveEffectiveVisualDnaRules(promoted, { projectId: "project" }).some(
      ({ source }) => source === "feedback_evolved",
    ),
  );
  assert(
    !resolveEffectiveVisualDnaRules(promoted, { projectId: "unrelated" }).some(
      ({ source }) => source === "feedback_evolved",
    ),
  );
});

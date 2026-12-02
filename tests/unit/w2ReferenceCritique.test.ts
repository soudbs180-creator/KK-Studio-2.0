import assert from "node:assert/strict";
import test from "node:test";
import {
  agentCapabilitySchemas,
  agentPlugin,
} from "../../src/features/agent/plugin.manifest.ts";
import { PluginHost } from "../../src/features/capabilities/pluginHost.ts";
import {
  BRAND_COPY_BURN_IN_POLICY,
  DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
  analyzeReferenceWithPort,
  buildMultiReferenceMatrix,
  buildTextOverlayInstruction,
  evaluateSingleReference,
  referenceCritiqueReportSchema,
  referenceReplacementBriefSchema,
  requireReferenceVisionAnalyzer,
  resolveConfirmedReferenceSelection,
  type ReferenceCritiqueReport,
  type ReferenceReplacementBrief,
  type ReferenceVisionAnalyzerPort,
  type ReferenceVisionAnalysisRequest,
} from "../../src/features/agent/referenceCritique.ts";

const readyReport = (
  overrides: Partial<ReferenceCritiqueReport> = {},
): ReferenceCritiqueReport => ({
  referenceId: "ref-ready",
  compositionScore: 0.9,
  colorContrastScore: 0.88,
  safeWhitespaceRatio: 0.4,
  whitespaceEnoughForCopy: true,
  styleFitScore: 0.92,
  verdict: "suitable",
  strengths: ["主体居中"],
  risks: [],
  textOverlayStrategy: "editable_text_layer",
  ...overrides,
});

const strictBrief: ReferenceReplacementBrief = {
  requiredCopyBlocks: 3,
  minSafeWhitespaceRatio: 0.3,
  minCompositionScore: 0.8,
  minColorContrastScore: 0.8,
  minStyleFitScore: 0.8,
};

const confirmed = { confirmed: true, actor: "reviewer" } as const;

test("Agent plugin grades verified reports through PluginHost without exposing generation", async () => {
  const host = new PluginHost({
    ports: {},
    events: {},
    schemas: agentCapabilitySchemas,
  });
  const { manifest, factory } = agentPlugin;
  assert.equal((await host.registerPlugin(manifest, factory)).state, "ACTIVE");
  assert.deepEqual(manifest.mcpTools, []);
  const reports = [
    readyReport({ referenceId: "b", whitespaceEnoughForCopy: false }),
    readyReport({ referenceId: "c", verdict: "rejected" }),
    readyReport({ referenceId: "a" }),
  ];
  const run = (reports: ReferenceCritiqueReport[]) =>
    host.runCapability(
      "agent.reference-critique",
      { reports },
      {
        platform: "web",
        modelTraits: [],
        resources: [],
        permissions: [],
        tasks: {
          submit: async () => assert.fail("Critique must not submit a task"),
        },
      },
    );
  await assert.rejects(run([reports[0], reports[0]]), {
    code: "invalid_payload",
  });
  const matrix: ReturnType<typeof buildMultiReferenceMatrix> = JSON.parse(
    await run(reports),
  );
  assert.deepEqual(
    matrix.entries.map(({ referenceId, grade }) => [referenceId, grade]),
    [
      ["a", "A"],
      ["b", "B"],
      ["c", "C"],
    ],
  );
  assert.equal(matrix.requiresUserConfirmation, true);
  assert.equal(matrix.textOverlayPolicy.burnInBrandCopy, false);
});

// ---------------------------------------------------------------------------
// 1. ReferenceCritiqueReport / brief Zod 契约
// ---------------------------------------------------------------------------

test("schema accepts a fully populated report and preserves every field", () => {
  const report = readyReport({ recommendedRemediation: "outpaint_top_15" });
  const parsed = referenceCritiqueReportSchema.parse(report);
  assert.deepEqual(parsed, report);
});

test("schema is strict: unknown fields are rejected", () => {
  assert.equal(
    referenceCritiqueReportSchema.safeParse({
      ...readyReport(),
      modelReply: "hardcoded-vision",
    }).success,
    false,
  );
});

test("schema rejects out-of-range and non-finite scores on every numeric field", () => {
  for (const field of [
    "compositionScore",
    "colorContrastScore",
    "safeWhitespaceRatio",
    "styleFitScore",
  ] as const) {
    for (const value of [-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(
        referenceCritiqueReportSchema.safeParse(readyReport({ [field]: value }))
          .success,
        false,
        `${field}=${value} must be rejected`,
      );
    }
    assert.equal(
      referenceCritiqueReportSchema.safeParse(readyReport({ [field]: 0 }))
        .success,
      true,
    );
    assert.equal(
      referenceCritiqueReportSchema.safeParse(readyReport({ [field]: 1 }))
        .success,
      true,
    );
  }
});

test("schema rejects blank/oversized referenceId and invalid verdict", () => {
  assert.equal(
    referenceCritiqueReportSchema.safeParse(readyReport({ referenceId: "" }))
      .success,
    false,
  );
  assert.equal(
    referenceCritiqueReportSchema.safeParse(readyReport({ referenceId: "   " }))
      .success,
    false,
  );
  assert.equal(
    referenceCritiqueReportSchema.safeParse(
      readyReport({ referenceId: "x".repeat(121) }),
    ).success,
    false,
  );
  assert.equal(
    referenceCritiqueReportSchema.safeParse(
      readyReport({ verdict: "maybe" as never }),
    ).success,
    false,
  );
});

test("schema explicitly refuses burning brand copy into AI pixels", () => {
  assert.equal(
    referenceCritiqueReportSchema.safeParse(
      readyReport({ textOverlayStrategy: "burn_in" as never }),
    ).success,
    false,
  );
  assert.equal(BRAND_COPY_BURN_IN_POLICY.prohibited, true);
  assert.equal(BRAND_COPY_BURN_IN_POLICY.strategy, "editable_text_layer");
  assert.equal(BRAND_COPY_BURN_IN_POLICY.targetStage, "S2");
});

test("schema rejects non-boolean whitespaceEnoughForCopy and malformed lists", () => {
  assert.equal(
    referenceCritiqueReportSchema.safeParse(
      readyReport({ whitespaceEnoughForCopy: "yes" as never }),
    ).success,
    false,
  );
  assert.equal(
    referenceCritiqueReportSchema.safeParse(
      readyReport({ strengths: [1] as never }),
    ).success,
    false,
  );
  assert.equal(
    referenceCritiqueReportSchema.safeParse(readyReport({ risks: [""] }))
      .success,
    false,
  );
  assert.equal(
    referenceCritiqueReportSchema.safeParse(
      readyReport({ risks: Array(33).fill("risk") }),
    ).success,
    false,
  );
});

test("schema accepts all four remediation values but no others", () => {
  for (const value of [
    "none",
    "outpaint_top_15",
    "outpaint_expand",
    "manual_crop",
  ] as const) {
    assert.equal(
      referenceCritiqueReportSchema.safeParse(
        readyReport({ recommendedRemediation: value }),
      ).success,
      true,
    );
  }
  assert.equal(
    referenceCritiqueReportSchema.safeParse(
      readyReport({ recommendedRemediation: "regenerate" as never }),
    ).success,
    false,
  );
});

test("brief schema is strict and bounds copy blocks and thresholds", () => {
  assert.deepEqual(
    referenceReplacementBriefSchema.parse(DEFAULT_REFERENCE_REPLACEMENT_BRIEF),
    DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
  );
  assert.equal(
    referenceReplacementBriefSchema.safeParse({
      ...strictBrief,
      surprise: 1,
    }).success,
    false,
  );
  for (const value of [0, 1.5, 65]) {
    assert.equal(
      referenceReplacementBriefSchema.safeParse({
        ...strictBrief,
        requiredCopyBlocks: value,
      }).success,
      false,
    );
  }
  assert.equal(
    referenceReplacementBriefSchema.safeParse({
      ...strictBrief,
      minSafeWhitespaceRatio: 1.1,
    }).success,
    false,
  );
});

// ---------------------------------------------------------------------------
// 2. evaluateSingleReference
// ---------------------------------------------------------------------------

test("all thresholds met: pass_direct_replace with an editable text layer for S2", () => {
  const evaluation = evaluateSingleReference(
    readyReport(),
    DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
  );
  assert.equal(evaluation.referenceId, "ref-ready");
  assert.equal(evaluation.decision, "pass_direct_replace");
  assert.equal(evaluation.directReplaceApproved, true);
  assert.deepEqual(evaluation.reasons, ["all_thresholds_met"]);
  assert.equal(evaluation.remediation, "none");
  assert.equal(evaluation.warning, null);
  assert.deepEqual(evaluation.textOverlay, {
    strategy: "editable_text_layer",
    targetStage: "S2",
    burnInBrandCopy: false,
    requiredCopyBlocks: 1,
    note: "品牌主文案仅以可编辑文本层在 S2 叠加，禁止烤进 AI 像素。",
  });
});

test("exact threshold equality counts as passing", () => {
  const report = readyReport({
    compositionScore: 0.8,
    colorContrastScore: 0.8,
    safeWhitespaceRatio: 0.3,
    styleFitScore: 0.8,
  });
  const evaluation = evaluateSingleReference(report, strictBrief);
  assert.equal(evaluation.decision, "pass_direct_replace");
  assert.equal(evaluation.textOverlay.requiredCopyBlocks, 3);
});

test("evaluateSingleReference defaults to the shared brief when omitted", () => {
  assert.equal(
    evaluateSingleReference(readyReport()).decision,
    "pass_direct_replace",
  );
});

test("missing copy whitespace: warn_outpaint_margin + top 15% outpaint", () => {
  const evaluation = evaluateSingleReference(
    readyReport({ whitespaceEnoughForCopy: false }),
  );
  assert.equal(evaluation.decision, "warn_outpaint_margin");
  assert.equal(evaluation.directReplaceApproved, false);
  assert.deepEqual(evaluation.reasons, ["insufficient_copy_whitespace"]);
  assert.equal(evaluation.remediation, "outpaint_top_15");
  assert.equal(evaluation.warning?.severity, "warning");
  assert.equal(evaluation.warning?.highlight, true);
  assert.match(evaluation.warning?.message ?? "", /外扩顶部 15% 安全留白/);
  assert.equal(evaluation.textOverlay.burnInBrandCopy, false);
});

test("low safe whitespace ratio alone: warn with full outpaint expansion", () => {
  const evaluation = evaluateSingleReference(
    readyReport({ safeWhitespaceRatio: 0.2 }),
  );
  assert.deepEqual(evaluation.reasons, ["low_safe_whitespace_ratio"]);
  assert.equal(evaluation.remediation, "outpaint_expand");
  assert.match(evaluation.warning?.message ?? "", /整体外扩安全留白/);
});

test("each score below its brief threshold produces its own reason", () => {
  const cases = [
    ["compositionScore", 0.6, "low_composition_score", "manual_crop"],
    ["colorContrastScore", 0.5, "low_color_contrast_score", "outpaint_expand"],
    ["styleFitScore", 0.5, "low_style_fit_score", "outpaint_expand"],
  ] as const;
  for (const [field, value, reason] of cases) {
    const evaluation = evaluateSingleReference(
      readyReport({ [field]: value }),
      DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
    );
    assert.equal(evaluation.decision, "warn_outpaint_margin");
    assert.deepEqual(evaluation.reasons, [reason]);
  }
  assert.equal(
    evaluateSingleReference(readyReport({ compositionScore: 0.6 })).remediation,
    "manual_crop",
  );
});

test("cautious verdict is never auto-approved", () => {
  const evaluation = evaluateSingleReference(
    readyReport({ verdict: "cautious" }),
  );
  assert.equal(evaluation.directReplaceApproved, false);
  assert.deepEqual(evaluation.reasons, ["cautious_verdict"]);
  assert.equal(evaluation.remediation, "manual_crop");
});

test("viewpoint hard fail (rejected verdict) is blocked, never outpainted away", () => {
  const evaluation = evaluateSingleReference(
    readyReport({
      verdict: "rejected",
      recommendedRemediation: "outpaint_top_15",
      whitespaceEnoughForCopy: false,
    }),
  );
  assert.equal(evaluation.decision, "warn_outpaint_margin");
  assert.equal(evaluation.directReplaceApproved, false);
  assert.deepEqual(evaluation.reasons, [
    "insufficient_copy_whitespace",
    "viewpoint_hard_fail",
    "report_recommends_remediation",
  ]);
  assert.equal(evaluation.remediation, "manual_crop");
  assert.match(evaluation.warning?.message ?? "", /视角\/主体硬伤/);
});

test("report's own remediation is honoured when no hard constraint wins", () => {
  const evaluation = evaluateSingleReference(
    readyReport({
      colorContrastScore: 0.4,
      recommendedRemediation: "outpaint_expand",
    }),
  );
  assert.deepEqual(evaluation.reasons, [
    "low_color_contrast_score",
    "report_recommends_remediation",
  ]);
  assert.equal(evaluation.remediation, "outpaint_expand");
});

test("recommendedRemediation 'none' does not add a reason", () => {
  const evaluation = evaluateSingleReference(
    readyReport({
      styleFitScore: 0.5,
      recommendedRemediation: "none",
    }),
  );
  assert.deepEqual(evaluation.reasons, ["low_style_fit_score"]);
});

test("copy whitespace wins over the report's own remediation", () => {
  const evaluation = evaluateSingleReference(
    readyReport({
      whitespaceEnoughForCopy: false,
      recommendedRemediation: "manual_crop",
    }),
  );
  assert.equal(evaluation.remediation, "outpaint_top_15");
});

test("a stricter brief turns the same report into a warning", () => {
  assert.equal(
    evaluateSingleReference(readyReport(), DEFAULT_REFERENCE_REPLACEMENT_BRIEF)
      .decision,
    "pass_direct_replace",
  );
  assert.equal(
    evaluateSingleReference(readyReport({ colorContrastScore: 0.75 }), {
      ...strictBrief,
      minSafeWhitespaceRatio: 0.2,
      minCompositionScore: 0.7,
      minStyleFitScore: 0.7,
      minColorContrastScore: 0.8,
    }).decision,
    "warn_outpaint_margin",
  );
});

test("invalid report or brief is rejected before any decision", () => {
  assert.throws(() => evaluateSingleReference({ referenceId: "x" }));
  assert.throws(() => evaluateSingleReference(readyReport(), { foo: 1 }));
});

test("warning text carries no raw UI values (no hex/RGB/px)", () => {
  const warning = evaluateSingleReference(
    readyReport({ whitespaceEnoughForCopy: false }),
  ).warning;
  assert.ok(warning);
  assert.doesNotMatch(warning.message, /#[0-9a-fA-F]{3,8}\b|rgba?\(|\d+px/);
  assert.equal(buildTextOverlayInstruction(strictBrief).burnInBrandCopy, false);
});

// ---------------------------------------------------------------------------
// 3. buildMultiReferenceMatrix
// ---------------------------------------------------------------------------

test("matrix rejects empty reports and duplicate reference ids", () => {
  assert.throws(() => buildMultiReferenceMatrix([]));
  assert.throws(
    () => buildMultiReferenceMatrix([readyReport(), readyReport()]),
    /REFERENCE_DUPLICATE_ID: ref-ready/,
  );
});

test("matrix grades suitable/cautious/rejected, ranks and orders deterministically", () => {
  const reports = [
    readyReport({
      referenceId: "ref-c",
      verdict: "rejected",
      compositionScore: 0.2,
    }),
    readyReport({
      referenceId: "ref-b",
      verdict: "cautious",
      risks: ["侧视角偏斜"],
    }),
    readyReport({ referenceId: "ref-a" }),
  ];
  const matrix = buildMultiReferenceMatrix(reports);
  assert.deepEqual(
    matrix.entries.map((entry) => entry.grade),
    ["A", "B", "C"],
  );
  assert.deepEqual(
    matrix.entries.map((entry) => entry.rank),
    [1, 2, 3],
  );
  assert.deepEqual(matrix.recommendedOrder, ["ref-a", "ref-b", "ref-c"]);
  assert.deepEqual(matrix.recommendedIds, ["ref-a", "ref-b"]);
  assert.equal(matrix.requiresUserConfirmation, true);
  assert.equal(matrix.burnInBrandCopyProhibited, true);
  assert.equal(matrix.textOverlayPolicy.strategy, "editable_text_layer");
  assert.equal(matrix.textOverlayPolicy.targetStage, "S2");
  assert.equal(matrix.textOverlayPolicy.burnInBrandCopy, false);
});

test("matrix sorts ties by score then by id and computes the weighted score", () => {
  const base = {
    compositionScore: 0.8,
    colorContrastScore: 0.8,
    safeWhitespaceRatio: 0.8,
    styleFitScore: 0.8,
  };
  const low = readyReport({
    referenceId: "ref-low",
    verdict: "cautious",
    ...base,
    compositionScore: 0.4,
  });
  const high = readyReport({
    referenceId: "ref-high",
    verdict: "cautious",
    ...base,
  });
  const equalA = readyReport({
    referenceId: "ref-aaa",
    verdict: "cautious",
    ...base,
  });
  const equalZ = readyReport({
    referenceId: "ref-zzz",
    verdict: "cautious",
    ...base,
  });
  const matrix = buildMultiReferenceMatrix([equalZ, low, equalA, high]);
  assert.deepEqual(matrix.recommendedOrder, [
    "ref-aaa",
    "ref-high",
    "ref-zzz",
    "ref-low",
  ]);
  assert.ok(Math.abs(matrix.entries[0].score - 0.8) < 1e-9);
  assert.ok(Math.abs(matrix.entries[3].score - 0.68) < 1e-9);
});

test("matrix validates every report and the brief", () => {
  assert.throws(() =>
    buildMultiReferenceMatrix([readyReport(), { referenceId: "bad" }]),
  );
  assert.throws(() => buildMultiReferenceMatrix([readyReport()], { foo: 1 }));
});

// ---------------------------------------------------------------------------
// 4. resolveConfirmedReferenceSelection
// ---------------------------------------------------------------------------

const sampleMatrix = () =>
  buildMultiReferenceMatrix([
    readyReport({ referenceId: "ref-a" }),
    readyReport({
      referenceId: "ref-b",
      whitespaceEnoughForCopy: false,
    }),
    readyReport({ referenceId: "ref-c", verdict: "rejected" }),
  ]);

test("no explicit confirmation yields no executable replacement list", () => {
  const matrix = sampleMatrix();
  for (const confirmation of [undefined, { confirmed: false }]) {
    const result = resolveConfirmedReferenceSelection(
      matrix,
      ["ref-a"],
      confirmation,
    );
    assert.equal(result.status, "awaiting_confirmation");
    assert.deepEqual(result.replacements, []);
    assert.equal(result.burnInBrandCopyProhibited, true);
  }
});

test("confirmed selection emits executable replacements in selection order", () => {
  const result = resolveConfirmedReferenceSelection(
    sampleMatrix(),
    ["ref-b", "ref-a"],
    confirmed,
  );
  assert.equal(result.status, "confirmed");
  assert.deepEqual(
    result.replacements.map((item) => item.referenceId),
    ["ref-b", "ref-a"],
  );
  assert.deepEqual(
    result.replacements.map((item) => item.action),
    ["remediate_then_replace", "direct_replace"],
  );
  assert.equal(result.replacements[0].remediation, "outpaint_top_15");
  assert.equal(result.replacements[1].remediation, "none");
  for (const item of result.replacements) {
    assert.equal(item.textOverlay.strategy, "editable_text_layer");
    assert.equal(item.textOverlay.targetStage, "S2");
    assert.equal(item.textOverlay.burnInBrandCopy, false);
  }
  assert.equal(result.burnInBrandCopyProhibited, true);
  assert.match(result.note, /S2/);
});

test("selection validation: empty, duplicate, unknown and rejected ids", () => {
  const matrix = sampleMatrix();
  assert.throws(
    () => resolveConfirmedReferenceSelection(matrix, [], confirmed),
    /REFERENCE_SELECTION_EMPTY/,
  );
  assert.throws(
    () =>
      resolveConfirmedReferenceSelection(matrix, ["ref-a", "ref-a"], confirmed),
    /REFERENCE_SELECTION_DUPLICATE_ID: ref-a/,
  );
  assert.throws(
    () =>
      resolveConfirmedReferenceSelection(matrix, ["ref-missing"], confirmed),
    /REFERENCE_SELECTION_UNKNOWN_ID: ref-missing/,
  );
  assert.throws(
    () =>
      resolveConfirmedReferenceSelection(matrix, ["ref-a", "ref-c"], confirmed),
    /REFERENCE_SELECTION_REJECTED: ref-c/,
  );
});

test("selection refuses a matrix that is not a confirmation-gated candidate", () => {
  assert.throws(
    () =>
      resolveConfirmedReferenceSelection(
        { entries: [] } as never,
        ["ref-a"],
        confirmed,
      ),
    /REFERENCE_MATRIX_INVALID/,
  );
});

// ---------------------------------------------------------------------------
// 5. ReferenceVisionAnalyzerPort
// ---------------------------------------------------------------------------

test("port is mandatory: no built-in or demo vision verdict exists", () => {
  assert.throws(
    () => requireReferenceVisionAnalyzer(undefined),
    /REFERENCE_VISION_ANALYZER_REQUIRED/,
  );
  assert.throws(
    () => requireReferenceVisionAnalyzer({ id: "no-method" } as never),
    /REFERENCE_VISION_ANALYZER_REQUIRED/,
  );
  const port: ReferenceVisionAnalyzerPort = {
    id: "real-vision",
    async analyze() {
      return readyReport();
    },
  };
  assert.equal(requireReferenceVisionAnalyzer(port), port);
});

test("injected analyzer supplies the report and the request is passed through", async () => {
  let captured: ReferenceVisionAnalysisRequest | undefined;
  const port: ReferenceVisionAnalyzerPort = {
    id: "injected-vision",
    async analyze(request) {
      captured = request;
      return readyReport({ referenceId: request.referenceId });
    },
  };
  const request: ReferenceVisionAnalysisRequest = {
    referenceId: "ref-from-port",
    assetRef: "asset-42",
    brief: DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
  };
  const evaluation = await analyzeReferenceWithPort(port, request);
  assert.equal(captured?.assetRef, "asset-42");
  assert.equal(captured?.brief, DEFAULT_REFERENCE_REPLACEMENT_BRIEF);
  assert.equal(evaluation.referenceId, "ref-from-port");
  assert.equal(evaluation.decision, "pass_direct_replace");
});

test("fabricated model replies are rejected, never treated as real vision", async () => {
  const port: ReferenceVisionAnalyzerPort = {
    id: "fake-vision",
    async analyze() {
      return { ...readyReport(), modelReply: "hardcoded-verdict" };
    },
  };
  await assert.rejects(
    analyzeReferenceWithPort(port, {
      referenceId: "ref-fake",
      assetRef: "asset-1",
      brief: DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
    }),
  );
  const burnIn: ReferenceVisionAnalyzerPort = {
    id: "burn-in-vision",
    async analyze() {
      return readyReport({ textOverlayStrategy: "burn_in" as never });
    },
  };
  await assert.rejects(
    analyzeReferenceWithPort(burnIn, {
      referenceId: "ref-burn",
      assetRef: "asset-2",
      brief: DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
    }),
  );
});

test("analyzer failure and missing port propagate instead of falling back", async () => {
  const failing: ReferenceVisionAnalyzerPort = {
    id: "failing-vision",
    async analyze() {
      throw new Error("VISION_UNAVAILABLE");
    },
  };
  const request: ReferenceVisionAnalysisRequest = {
    referenceId: "ref-x",
    assetRef: "asset-x",
    brief: DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
  };
  await assert.rejects(analyzeReferenceWithPort(failing, request), {
    message: "VISION_UNAVAILABLE",
  });
  await assert.rejects(
    analyzeReferenceWithPort(undefined, request),
    /REFERENCE_VISION_ANALYZER_REQUIRED/,
  );
});

test("a valid diagnosis for another reference cannot enter confirmation", async () => {
  await assert.rejects(
    analyzeReferenceWithPort(
      {
        id: "vision",
        analyze: async () => readyReport({ referenceId: "old" }),
      },
      {
        referenceId: "selected",
        assetRef: "asset-new",
        brief: DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
      },
    ),
    /REFERENCE_RESULT_ID_MISMATCH/,
  );
});

test("cancelled analysis cannot start or publish a late valid diagnosis", async () => {
  const request = {
    referenceId: "selected",
    assetRef: "asset-1",
    brief: DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
  };
  const controller = new AbortController();
  let requests = 0;
  const analyzer: ReferenceVisionAnalyzerPort = {
    id: "vision",
    async analyze() {
      requests++;
      controller.abort();
      return readyReport({ referenceId: request.referenceId });
    },
  };
  await assert.rejects(
    analyzeReferenceWithPort(analyzer, request, controller.signal),
    { name: "AbortError" },
  );
  await assert.rejects(
    analyzeReferenceWithPort(analyzer, request, controller.signal),
    { name: "AbortError" },
  );
  assert.equal(requests, 1);
});

test("public agent entry re-exports the W2 contract", async () => {
  const entry = await import("../../src/features/agent/index.ts");
  assert.equal(typeof entry.evaluateSingleReference, "function");
  assert.equal(typeof entry.buildMultiReferenceMatrix, "function");
  assert.equal(typeof entry.resolveConfirmedReferenceSelection, "function");
  assert.equal(typeof entry.analyzeReferenceWithPort, "function");
  assert.equal(entry.BRAND_COPY_BURN_IN_POLICY.prohibited, true);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  canLearnPositiveKnowledge,
  compileDistilledCompositionSvg,
  distillKnowledgeFromEvaluatedAsset,
  findSimilarAestheticMethods,
  revokeKnowledgeByAsset,
} from "../../src/domain/assetKnowledgeDistiller.ts";

const baseAsset = {
  assetId: "asset-aaaaaaaaaaaaaaaaaaaaaaaa",
  sha256: "a".repeat(64),
  originalRef: "archive/ref-car-01.png",
  thumbnailRef: "thumb/ref-car-01.webp",
  mime: "image/png",
  source: "reference" as const,
  tags: ["汽车广告", "高对比"],
  derivedFromIds: [],
};

const baseAnalysis = {
  analysisId: "ana-car-01",
  assetId: baseAsset.assetId,
  sourceCategory: "automotive",
  transferableCategories: ["consumer_electronics", "audio"],
  overallComposition: "低角度三分法偏移构图",
  subjectAreaRatio: 0.42,
  subjectBounds: { x: 0.28, y: 0.22, width: 0.44, height: 0.56 },
  visualFocalPoint: { x: 0.52, y: 0.48 },
  whitespaceRatio: 0.34,
  depthLayers: {
    foreground: "暗调地面倒影",
    midground: "产品主体斜侧切入",
    background: "干净渐变影棚墙面",
  },
  cameraPerspective: "微仰视三点透视",
  focalLengthAndDepth: "85mm 中长焦，f/4 清晰边缘",
  lightingDirectionAndContrast: "双侧硬轮廓光 + 柔和顶散射主光",
  materialExpression: "阳极氧化拉丝金属高光过渡",
  colorSystem: {
    primary: "#141416",
    secondary: "#3E3E44",
    accent: "#21A673",
  },
  typographyHierarchy: "左上 32px 粗体主标配 14px 参数副标",
  iconStyle: "1.5px 线性单色图标",
  sellingPointMethod: "半剖结构配合光束引导视线",
  closeupAndDisassemblyMethod: "微距局部高光放大",
  featureEffectsMethod: "克制气流细线表达风道",
  spatialContinuity: "水平地平线贯穿延伸",
  strengthReasons: ["光影雕刻感极强", "视觉主次明确"],
  inapplicableConditions: ["不适用于强生活化杂乱桌面场景"],
};

test("uploaded or merely liked assets cannot enter positive aesthetic knowledge", () => {
  for (const overallRating of ["unrated", "liked", "disliked"] as const) {
    const gate = canLearnPositiveKnowledge({
      evaluationId: "eval-1",
      assetId: baseAsset.assetId,
      overallRating,
      dimensions: [],
      confirmedByUser: true,
      failureReasons: [],
      evaluatedAt: "2026-12-01T00:00:00.000Z",
    });
    assert.equal(gate.allowed, false);
  }
  const unconfirmed = canLearnPositiveKnowledge({
    evaluationId: "eval-2",
    assetId: baseAsset.assetId,
    overallRating: "exemplar",
    dimensions: [],
    confirmedByUser: false,
    failureReasons: [],
    evaluatedAt: "2026-12-01T00:00:00.000Z",
  });
  assert.equal(unconfirmed.allowed, false);
});

test("partial_exemplar extracts positive composition rules while isolating product_structure flaws as guardrails", () => {
  const result = distillKnowledgeFromEvaluatedAsset({
    assetRef: baseAsset,
    evaluation: {
      evaluationId: "eval-partial-1",
      assetId: baseAsset.assetId,
      overallRating: "partial_exemplar",
      confirmedByUser: true,
      dimensions: [
        {
          dimension: "composition",
          rating: "exemplar",
          note: "留白呼吸感极佳",
        },
        { dimension: "lighting", rating: "exemplar" },
        {
          dimension: "product_structure",
          rating: "negative_exemplar",
          note: "多画了一个不存在的侧面按钮",
        },
      ],
      failureReasons: ["AI 错增了侧面按钮"],
      evaluatedAt: "2026-12-01T00:00:00.000Z",
    },
    analysis: baseAnalysis,
  });

  assert.equal(result.positiveRules.length, 2);
  assert.ok(
    result.positiveRules.every((r) =>
      r.coveredDimensions.every((d) => d !== "product_structure"),
    ),
  );
  assert.equal(result.negativeGuardrails.length, 2);
  assert.match(result.derivedSvgGuide, /data-kk-role="composition-guide"/);

  // Cross-category retrieval transfers automotive lighting/composition to audio
  const transferred = findSimilarAestheticMethods(
    result.positiveRules,
    "audio",
    ["composition"],
  );
  assert.equal(transferred.length, 1);

  // Revocation by source asset invalidates derived rules cleanly
  const revoked = revokeKnowledgeByAsset(
    result.positiveRules,
    baseAsset.assetId,
  );
  assert.ok(revoked.every((r) => r.revoked && r.version === 2));
  assert.equal(
    findSimilarAestheticMethods(revoked, "audio", ["composition"]).length,
    0,
  );
});

test("compileDistilledCompositionSvg produces valid SVG guide", () => {
  const svg = compileDistilledCompositionSvg(baseAnalysis, 1200, 1200);
  assert.match(svg, /^<svg /);
  assert.match(svg, /visual-focal-point/);
  assert.match(svg, /whitespace-safe-zone/);
});

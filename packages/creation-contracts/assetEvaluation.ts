import { z } from "zod";
import {
  PRODUCT_VIEW_ANGLES,
  normalizedBoundsSchema,
} from "./productIdentity.ts";
import { containsCredentialText } from "./securityText.ts";

export const ASSET_OVERALL_RATINGS = [
  "unrated",
  "liked",
  "exemplar",
  "partial_exemplar",
  "disliked",
  "negative_exemplar",
] as const;
export type AssetOverallRating = (typeof ASSET_OVERALL_RATINGS)[number];

export const ASSET_EVALUATION_DIMENSIONS = [
  "composition",
  "color",
  "material",
  "lighting",
  "typography",
  "product_structure",
  "interaction",
  "feature_expression",
] as const;
export type AssetEvaluationDimension =
  (typeof ASSET_EVALUATION_DIMENSIONS)[number];

export const DIMENSION_RATINGS = [
  "exemplar",
  "acceptable",
  "flawed",
  "negative_exemplar",
] as const;
export type DimensionRatingValue = (typeof DIMENSION_RATINGS)[number];

export const KNOWLEDGE_RULE_LAYERS = [
  "universal_design",
  "style_method",
  "category_rule",
  "personal_aesthetic",
  "project_spec",
  "task_ephemeral",
] as const;
export type KnowledgeRuleLayer = (typeof KNOWLEDGE_RULE_LAYERS)[number];

const safeId = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9._:-]+$/);
const safeText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => !containsCredentialText(value),
      "资产与知识内容不得包含密钥或凭据",
    );
const unitRatio = z.number().finite().min(0).max(1);

export const assetStoreRecordRefSchema = z.strictObject({
  assetId: safeId,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  originalRef: safeText(300),
  thumbnailRef: safeText(300).optional(),
  mime: safeText(120),
  source: z.enum(["upload", "provider", "reference"]),
  tags: z.array(safeText(40)).max(32).default([]),
  workspaceId: safeId.optional(),
  projectId: safeId.optional(),
  parentAssetId: safeId.optional(),
  derivedFromIds: z.array(safeId).max(32).default([]),
});
export type AssetStoreRecordRef = z.infer<typeof assetStoreRecordRefSchema>;

export const assetDimensionRatingSchema = z.strictObject({
  dimension: z.enum(ASSET_EVALUATION_DIMENSIONS),
  rating: z.enum(DIMENSION_RATINGS),
  note: safeText(300).optional(),
});
export type AssetDimensionRating = z.infer<typeof assetDimensionRatingSchema>;

export const assetEvaluationRecordSchema = z.strictObject({
  evaluationId: safeId,
  assetId: safeId,
  overallRating: z.enum(ASSET_OVERALL_RATINGS),
  dimensions: z
    .array(assetDimensionRatingSchema)
    .max(8)
    .refine(
      (values) =>
        new Set(values.map((value) => value.dimension)).size === values.length,
      "评价维度重复",
    )
    .default([]),
  confirmedByUser: z.boolean(),
  failureReasons: z.array(safeText(240)).max(16).default([]),
  evaluatedAt: safeText(64),
});
export type AssetEvaluationRecord = z.infer<typeof assetEvaluationRecordSchema>;

export const referenceAestheticAnalysisSchema = z.strictObject({
  analysisId: safeId,
  assetId: safeId,
  sourceCategory: safeText(80),
  transferableCategories: z.array(safeText(80)).min(1).max(16),
  overallComposition: safeText(240),
  subjectAreaRatio: unitRatio,
  subjectBounds: normalizedBoundsSchema,
  visualFocalPoint: z.strictObject({ x: unitRatio, y: unitRatio }),
  whitespaceRatio: unitRatio,
  depthLayers: z.strictObject({
    foreground: safeText(200),
    midground: safeText(200),
    background: safeText(200),
  }),
  cameraPerspective: safeText(200),
  focalLengthAndDepth: safeText(160),
  lightingDirectionAndContrast: safeText(240),
  materialExpression: safeText(200),
  colorSystem: z.strictObject({
    primary: safeText(40),
    secondary: safeText(40),
    accent: safeText(40),
  }),
  typographyHierarchy: safeText(240),
  iconStyle: safeText(160),
  sellingPointMethod: safeText(240),
  closeupAndDisassemblyMethod: safeText(240),
  featureEffectsMethod: safeText(240),
  spatialContinuity: safeText(200),
  strengthReasons: z.array(safeText(200)).min(1).max(12),
  inapplicableConditions: z.array(safeText(200)).max(12).default([]),
});
export type ReferenceAestheticAnalysis = z.infer<
  typeof referenceAestheticAnalysisSchema
>;

export const knowledgeStoreRuleSchema = z.strictObject({
  ruleId: safeId,
  kind: z.enum(["positive_method", "negative_guardrail"]),
  layer: z.enum(KNOWLEDGE_RULE_LAYERS),
  title: safeText(120),
  methodStatement: safeText(1000),
  applicableCategories: z.array(safeText(80)).max(16).default([]),
  coveredDimensions: z.array(z.enum(ASSET_EVALUATION_DIMENSIONS)).max(8),
  sourceAssetId: safeId,
  sourceEvaluationId: safeId,
  sourceAnalysisId: safeId,
  version: z.number().int().min(1),
  revoked: z.boolean().default(false),
  createdAt: safeText(64),
});
export type KnowledgeStoreRule = z.infer<typeof knowledgeStoreRuleSchema>;

export const memoryStorePreferenceRefSchema = z.strictObject({
  preferenceId: safeId,
  scope: z.enum(["user_global", "workspace", "project"]),
  scopeTargetId: safeId.optional(),
  summary: safeText(240),
  linkedAssetIds: z.array(safeId).max(16).default([]),
  linkedKnowledgeRuleIds: z.array(safeId).max(16).default([]),
  confirmedViewAngles: z.array(z.enum(PRODUCT_VIEW_ANGLES)).max(10).default([]),
  confirmedAt: safeText(64),
});
export type MemoryStorePreferenceRef = z.infer<
  typeof memoryStorePreferenceRefSchema
>;

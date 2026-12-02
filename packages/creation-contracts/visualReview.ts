import { z } from "zod";
import { normalizedBoundsSchema } from "./productIdentity.ts";
import { containsCredentialText } from "./securityText.ts";
import { KVIS_CONTRACT_VERSION } from "./visualDna.ts";

export const VISUAL_HARD_CHECK_CATEGORIES = [
  "product_identity_consistency",
  "component_count_and_topology",
  "product_proportion_geometry",
  "human_pose_and_product_usage",
  "requirement_fulfillment",
  "unmasked_content_preservation",
  "protected_marking_integrity",
  "gibberish_text_or_deformation",
] as const;
export type VisualHardCheckCategory =
  (typeof VISUAL_HARD_CHECK_CATEGORIES)[number];

export const VISUAL_SOFT_SCORE_CATEGORIES = [
  "composition_and_whitespace",
  "material_and_lighting_realism",
  "brand_style_consistency",
  "visual_dna_alignment",
] as const;
export type VisualSoftScoreCategory =
  (typeof VISUAL_SOFT_SCORE_CATEGORIES)[number];

export const VISUAL_CHECK_STATUSES = [
  "passed",
  "failed",
  "unverified",
] as const;
export type VisualCheckStatus = (typeof VISUAL_CHECK_STATUSES)[number];

export const VISUAL_REMEDIATION_ACTIONS = [
  "none",
  "localized_inpaint",
  "restore_protected_pixels",
  "outpaint_whitespace",
  "switch_svg_control",
  "replace_editable_text_layer",
  "replan_optics_or_pose",
  "human_takeover",
] as const;
export type VisualRemediationAction =
  (typeof VISUAL_REMEDIATION_ACTIONS)[number];

export const VISUAL_REVIEW_VERDICTS = [
  "approved",
  "needs_targeted_repair",
  "rejected_replan",
  "requires_human_review",
] as const;
export type VisualReviewVerdict = (typeof VISUAL_REVIEW_VERDICTS)[number];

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
      "视觉审核报告不得包含密钥或凭据",
    );
const assetIdSchema = z.string().regex(/^asset-[a-f0-9]{24}$/);
const ratio = z.number().finite().min(0).max(1);

export const visualHardCheckFindingSchema = z.strictObject({
  id: safeId,
  category: z.enum(VISUAL_HARD_CHECK_CATEGORIES),
  status: z.enum(VISUAL_CHECK_STATUSES),
  region: normalizedBoundsSchema.optional(),
  violatedRuleId: safeId,
  referenceAssetId: assetIdSchema.optional(),
  evidenceSummary: safeText(400),
  confidence: ratio,
  remediation: z.enum(VISUAL_REMEDIATION_ACTIONS),
  repairInstruction: safeText(400).optional(),
  requiresHumanJudgment: z.boolean(),
});
export type VisualHardCheckFinding = z.infer<
  typeof visualHardCheckFindingSchema
>;

export const visualSoftScoreFindingSchema = z.strictObject({
  category: z.enum(VISUAL_SOFT_SCORE_CATEGORIES),
  score: ratio,
  status: z.enum(["passed", "needs_polish", "unverified"]),
  region: normalizedBoundsSchema.optional(),
  relatedDnaRuleId: safeId.optional(),
  rationale: safeText(300),
  confidence: ratio,
  suggestion: safeText(300).optional(),
});
export type VisualSoftScoreFinding = z.infer<
  typeof visualSoftScoreFindingSchema
>;

export const visualReviewReportSchema = z
  .strictObject({
    schemaVersion: z.literal(KVIS_CONTRACT_VERSION),
    reportId: safeId,
    planId: safeId,
    candidateAssetId: assetIdSchema,
    reviewedAt: safeText(64),
    verdict: z.enum(VISUAL_REVIEW_VERDICTS),
    hardChecks: z.array(visualHardCheckFindingSchema).min(1).max(32),
    softScores: z.array(visualSoftScoreFindingSchema).min(1).max(16),
    overallSoftScore: ratio,
    requiresHumanJudgment: z.boolean(),
    summary: safeText(500),
  })
  .superRefine((report, ctx) => {
    const anyHardFailed = report.hardChecks.some((c) => c.status === "failed");
    const anyHardUnverified = report.hardChecks.some(
      (c) => c.status === "unverified",
    );
    if (anyHardFailed && report.verdict === "approved") {
      ctx.addIssue({
        code: "custom",
        path: ["verdict"],
        message:
          "HARD_CONSTRAINT_VETO: 存在未通过的硬性产品/内容错误时，即使软性审美得分较高也严禁判定为 approved",
      });
    }
    if (anyHardUnverified && report.verdict === "approved") {
      ctx.addIssue({
        code: "custom",
        path: ["verdict"],
        message:
          "UNVERIFIED_CANNOT_FAKE_PASS: 存在未验证(unverified)硬性检查项时严禁伪造通过，须进入 requires_human_review 或补证",
      });
    }
    if (anyHardUnverified && !report.requiresHumanJudgment) {
      ctx.addIssue({
        code: "custom",
        path: ["requiresHumanJudgment"],
        message: "存在 unverified 细节时 requiresHumanJudgment 必须为 true",
      });
    }
  });
export type VisualReviewReport = z.infer<typeof visualReviewReportSchema>;

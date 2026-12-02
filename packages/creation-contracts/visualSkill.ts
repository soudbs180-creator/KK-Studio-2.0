import { z } from "zod";
import { containsCredentialText } from "./securityText.ts";
import { KVIS_CONTRACT_VERSION } from "./visualDna.ts";

export const VISUAL_SKILL_IDS = [
  "visual.product-structure-analyze",
  "visual.reference-reverse-prompt",
  "visual.prompt-optimize",
  "visual.commercial-photography",
  "visual.composition-plan",
  "visual.lighting-material-plan",
  "visual.svg-composition-control",
  "visual.localized-image-edit",
  "visual.product-consistency-check",
  "visual.brand-adaptation",
  "visual.ecommerce-hero-detail",
  "visual.poster-typography",
  "visual.multi-size-adapt",
  "visual.multi-model-prompt-adapt",
  "visual.image-quality-assess",
] as const;
export type CanonicalVisualSkillId = (typeof VISUAL_SKILL_IDS)[number];

export const visualSkillIdSchema = z
  .string()
  .trim()
  .min(3)
  .max(100)
  .regex(/^visual\.[a-z0-9]+(?:-[a-z0-9]+)*$/, "Visual Skill ID 格式无效");

const semverSchema = z
  .string()
  .trim()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);

const safeText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => !containsCredentialText(value),
      "Skill 声明不得包含密钥或凭据",
    );

export const visualSkillPermissionSchema = z.enum([
  "canvas:read",
  "canvas:write-candidate",
  "asset:read",
  "asset:write",
  "memory:read",
  "product-identity:read",
  "product-identity:write",
  "provider:vision",
  "provider:image",
  "provider:text",
]);
export type VisualSkillPermission = z.infer<typeof visualSkillPermissionSchema>;

export const visualSkillCostTierSchema = z.enum([
  "zero",
  "low",
  "medium",
  "high",
]);
export type VisualSkillCostTier = z.infer<typeof visualSkillCostTierSchema>;

export const visualSkillFailurePolicySchema = z.enum([
  "abort_with_reason",
  "degrade_to_deterministic",
  "mark_unverified_and_continue",
  "request_human_takeover",
]);
export type VisualSkillFailurePolicy = z.infer<
  typeof visualSkillFailurePolicySchema
>;

export const visualSkillDescriptorSchema = z
  .strictObject({
    schemaVersion: z.literal(KVIS_CONTRACT_VERSION),
    id: visualSkillIdSchema,
    version: semverSchema,
    title: safeText(120),
    description: safeText(600),
    domains: z.array(safeText(64)).min(1).max(12),
    triggerKeywords: z.array(safeText(48)).min(1).max(32),
    permissions: z.array(visualSkillPermissionSchema).max(12),
    dependencies: z.array(visualSkillIdSchema).max(8).default([]),
    costInfo: z.strictObject({
      tier: visualSkillCostTierSchema,
      estimatedPromptTokens: z.number().int().min(0).max(64_000),
      requiresPaidMediaGeneration: z.boolean(),
    }),
    inputContractSummary: safeText(300),
    outputContractSummary: safeText(300),
    verificationMethod: safeText(300),
    failurePolicy: visualSkillFailurePolicySchema,
  })
  .superRefine((skill, ctx) => {
    if (skill.dependencies.includes(skill.id)) {
      ctx.addIssue({
        code: "custom",
        path: ["dependencies"],
        message: "Visual Skill 不能依赖自身",
      });
    }
  });
export type VisualSkillDescriptor = z.infer<typeof visualSkillDescriptorSchema>;

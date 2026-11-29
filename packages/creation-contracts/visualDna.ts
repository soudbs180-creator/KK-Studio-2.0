import { z } from "zod";
import { containsCredentialText } from "./securityText.ts";

export const KVIS_CONTRACT_VERSION = 1 as const;

export const VISUAL_DNA_SCOPES = [
  "system_safety",
  "user_global",
  "brand",
  "project",
  "product",
  "task_ephemeral",
] as const;
export type VisualDnaScope = (typeof VISUAL_DNA_SCOPES)[number];

/** Higher rank overrides lower rank within allowed governance boundaries; system_safety is immutable. */
export const VISUAL_DNA_SCOPE_PRECEDENCE: Readonly<
  Record<VisualDnaScope, number>
> = {
  user_global: 10,
  brand: 20,
  project: 30,
  product: 40,
  task_ephemeral: 50,
  system_safety: 100,
};

export const VISUAL_DNA_CATEGORIES = [
  "aesthetic_preference",
  "commercial_design_standard",
  "photography_lens_habit",
  "composition_whitespace_ratio",
  "material_lighting_color",
  "prompt_writing_style",
  "visual_strategy",
  "accepted_case",
  "rejected_case",
  "prohibited_expression",
  "review_calibration",
  "workflow_preference",
] as const;
export type VisualDnaCategory = (typeof VISUAL_DNA_CATEGORIES)[number];

export const VISUAL_DNA_SOURCES = [
  "system_builtin",
  "preset_initial",
  "user_explicit",
  "feedback_evolved",
  "imported",
] as const;
export type VisualDnaSource = (typeof VISUAL_DNA_SOURCES)[number];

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
      "Visual DNA 文本不得包含密钥或凭据",
    );

const assetIdSchema = z.string().regex(/^asset-[a-f0-9]{24}$/);
const unitRatio = z.number().finite().min(0).max(1);

export const visualDnaParametersSchema = z
  .strictObject({
    preferredLensMmRange: z
      .tuple([
        z.number().finite().min(4).max(2000),
        z.number().finite().min(4).max(2000),
      ])
      .refine(([min, max]) => min <= max, "焦段下限不得大于上限")
      .optional(),
    minSafeWhitespaceRatio: unitRatio.optional(),
    subjectAreaRatioRange: z
      .tuple([unitRatio, unitRatio])
      .refine(([min, max]) => min <= max, "主体占比下限不得大于上限")
      .optional(),
    conciseNaturalPrompt: z.boolean().optional(),
    burnInBrandCopyProhibited: z.boolean().optional(),
    restrainedEffects: z.boolean().optional(),
  })
  .optional();
export type VisualDnaParameters = z.infer<typeof visualDnaParametersSchema>;

export const visualDnaRuleSchema = z
  .strictObject({
    id: safeId,
    scope: z.enum(VISUAL_DNA_SCOPES),
    scopeTargetId: safeId.optional(),
    category: z.enum(VISUAL_DNA_CATEGORIES),
    title: safeText(120),
    statement: safeText(1200),
    parameters: visualDnaParametersSchema,
    caseAssetIds: z.array(assetIdSchema).max(32).default([]),
    source: z.enum(VISUAL_DNA_SOURCES),
    sourceRefs: z.array(safeId).max(32).default([]),
    version: z.number().int().min(1).max(1_000_000),
    confidence: unitRatio,
    enabled: z.boolean(),
    revocable: z.boolean(),
    createdAt: safeText(64),
    updatedAt: safeText(64),
    deletedAt: safeText(64).optional(),
  })
  .superRefine((rule, ctx) => {
    const needsTarget =
      rule.scope === "brand" ||
      rule.scope === "project" ||
      rule.scope === "product";
    if (needsTarget && !rule.scopeTargetId) {
      ctx.addIssue({
        code: "custom",
        path: ["scopeTargetId"],
        message: "brand / project / product 作用域必须提供 scopeTargetId",
      });
    }
    if (
      (rule.scope === "system_safety" || rule.scope === "user_global") &&
      rule.scopeTargetId !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["scopeTargetId"],
        message: "system_safety / user_global 作用域不得携带 scopeTargetId",
      });
    }
    if (rule.scope === "system_safety" && rule.revocable) {
      ctx.addIssue({
        code: "custom",
        path: ["revocable"],
        message: "system_safety 规则不可标记为可撤销",
      });
    }
  });
export type VisualDnaRule = z.infer<typeof visualDnaRuleSchema>;

export const visualDnaHistoryEntrySchema = z.strictObject({
  revision: z.number().int().min(1),
  savedAt: safeText(64),
  reason: safeText(200),
  rules: z.array(visualDnaRuleSchema).max(500),
});
export type VisualDnaHistoryEntry = z.infer<typeof visualDnaHistoryEntrySchema>;

export const visualDnaProfileSchema = z
  .strictObject({
    schemaVersion: z.literal(KVIS_CONTRACT_VERSION),
    revision: z.number().int().min(1),
    updatedAt: safeText(64),
    rules: z.array(visualDnaRuleSchema).max(500),
    history: z.array(visualDnaHistoryEntrySchema).max(20).default([]),
  })
  .superRefine((profile, ctx) => {
    const ids = new Set<string>();
    for (let i = 0; i < profile.rules.length; i += 1) {
      const id = profile.rules[i].id;
      if (ids.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", i, "id"],
          message: `重复的 Visual DNA 规则 ID: ${id}`,
        });
      }
      ids.add(id);
    }
  });
export type VisualDnaProfile = z.infer<typeof visualDnaProfileSchema>;

/**
 * Editable initial personal Visual DNA seed (never hardcoded as an uneditable global lock).
 * Users may inspect, edit, disable, delete, or roll back any `preset_initial` rule.
 */
export function createInitialVisualDnaProfile(
  nowIso = "2026-11-26T00:00:00.000Z",
): VisualDnaProfile {
  const base = {
    caseAssetIds: [],
    sourceRefs: ["kvis-seed-v1"],
    version: 1,
    enabled: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return visualDnaProfileSchema.parse({
    schemaVersion: 1,
    revision: 1,
    updatedAt: nowIso,
    history: [],
    rules: [
      {
        ...base,
        id: "sys.brand-copy-editable-layer",
        scope: "system_safety",
        category: "commercial_design_standard",
        title: "品牌主文案分层保护",
        statement:
          "商业海报与主图的品牌主文案默认使用可编辑文字层叠加，禁止直接烤入扩散模型像素以防乱码变形。",
        parameters: { burnInBrandCopyProhibited: true },
        source: "system_builtin",
        confidence: 1,
        revocable: false,
      },
      {
        ...base,
        id: "seed.commercial-photography-realism",
        scope: "user_global",
        category: "aesthetic_preference",
        title: "商业摄影真实质感",
        statement:
          "追求真实商业摄影质感、准确产品结构、合理透视、自然光影、细腻材质、干净背景、主次清晰、克制特效与专业广告表现。",
        parameters: { restrainedEffects: true },
        source: "preset_initial",
        confidence: 0.9,
        revocable: true,
      },
      {
        ...base,
        id: "seed.composition-clean-whitespace",
        scope: "user_global",
        category: "composition_whitespace_ratio",
        title: "主次分明与充分留白",
        statement:
          "保持主体视觉中心清晰、背景干净克制，预留充分安全留白供版式呼吸与文案排布。",
        parameters: {
          minSafeWhitespaceRatio: 0.25,
          subjectAreaRatioRange: [0.22, 0.62],
        },
        source: "preset_initial",
        confidence: 0.88,
        revocable: true,
      },
      {
        ...base,
        id: "seed.optics-natural-perspective",
        scope: "user_global",
        category: "photography_lens_habit",
        title: "中长焦商业静物低畸变习惯",
        statement:
          "商业产品拍摄优先采用 50mm 至 135mm 中长焦平视或微俯机位，避免超广角边缘拉伸导致产品几何变形。",
        parameters: { preferredLensMmRange: [50, 135] },
        source: "preset_initial",
        confidence: 0.85,
        revocable: true,
      },
      {
        ...base,
        id: "seed.prompt-concise-natural-language",
        scope: "user_global",
        category: "prompt_writing_style",
        title: "简洁自然语言提示词规范",
        statement:
          "反推与编写提示词默认使用简洁、准确、可直接复制的自然语言描述，不强制拆分为冗长琐碎的标签模块。",
        parameters: { conciseNaturalPrompt: true },
        source: "preset_initial",
        confidence: 0.92,
        revocable: true,
      },
      {
        ...base,
        id: "seed.prohibited-cheap-ai-slop",
        scope: "user_global",
        category: "prohibited_expression",
        title: "禁止廉价发光与杂乱堆砌",
        statement:
          "禁止紫蓝霓虹廉价渐变、过度炫光烟雾特效、杂乱抢戏道具、错误透视与伪随机乱码文字。",
        parameters: { restrainedEffects: true },
        source: "preset_initial",
        confidence: 0.9,
        revocable: true,
      },
    ],
  });
}

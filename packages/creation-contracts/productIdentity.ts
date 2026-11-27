import { z } from "zod";
import type { CanvasReferenceSlot } from "./identity.ts";
import { containsCredentialText } from "./securityText.ts";
import { KVIS_CONTRACT_VERSION } from "./visualDna.ts";

export const VISUAL_REFERENCE_ROLES = [
  "product_identity",
  "composition",
  "style",
  "material",
  "pose",
  "background",
  "mask",
] as const;
export type VisualReferenceRole = (typeof VISUAL_REFERENCE_ROLES)[number];

export interface ReferenceRoleIsolationRule {
  readonly role: VisualReferenceRole;
  readonly allowedFeatures: readonly string[];
  readonly forbiddenCarryover: readonly string[];
}

export const REFERENCE_ROLE_ISOLATION_POLICY: Readonly<
  Record<VisualReferenceRole, ReferenceRoleIsolationRule>
> = {
  product_identity: {
    role: "product_identity",
    allowedFeatures: [
      "product_silhouette",
      "component_topology",
      "exact_proportions",
      "intrinsic_sku_color_material",
      "logo_and_controls",
    ],
    forbiddenCarryover: [
      "cluttered_capture_background",
      "accidental_snapshot_lighting",
    ],
  },
  composition: {
    role: "composition",
    allowedFeatures: [
      "framing_bounds",
      "camera_elevation",
      "whitespace_distribution",
      "visual_hierarchy",
    ],
    forbiddenCarryover: [
      "competitor_product_identity",
      "competitor_logo_or_copy",
      "reference_subject_color",
    ],
  },
  style: {
    role: "style",
    allowedFeatures: ["color_grading", "tonal_mood", "editorial_atmosphere"],
    forbiddenCarryover: [
      "subject_geometry_mutation",
      "component_addition_or_removal",
      "sku_color_override",
    ],
  },
  material: {
    role: "material",
    allowedFeatures: [
      "micro_surface_texture",
      "roughness_and_specularity",
      "anisotropic_reflection",
    ],
    forbiddenCarryover: ["overall_shape_transfer", "foreign_brand_markings"],
  },
  pose: {
    role: "pose",
    allowedFeatures: [
      "body_posture",
      "hand_grip_articulation",
      "gaze_and_orientation",
    ],
    forbiddenCarryover: ["foreign_held_object_identity", "background_clutter"],
  },
  background: {
    role: "background",
    allowedFeatures: [
      "environment_depth",
      "tabletop_surface",
      "ambient_context",
    ],
    forbiddenCarryover: [
      "foreground_subject_occlusion",
      "product_contour_bleed",
    ],
  },
  mask: {
    role: "mask",
    allowedFeatures: ["editable_region_alpha", "frozen_protection_boundary"],
    forbiddenCarryover: ["pixel_color_content"],
  },
};

export function mapCanvasSlotToReferenceRole(
  slot: CanvasReferenceSlot,
): VisualReferenceRole {
  switch (slot) {
    case "主体":
      return "product_identity";
    case "构图":
      return "composition";
    case "风格":
      return "style";
    case "材质":
      return "material";
    case "Mask":
      return "mask";
  }
}

export function mapReferenceRoleToCanvasSlot(
  role: VisualReferenceRole,
): CanvasReferenceSlot | undefined {
  switch (role) {
    case "product_identity":
      return "主体";
    case "composition":
      return "构图";
    case "style":
      return "风格";
    case "material":
      return "材质";
    case "mask":
      return "Mask";
    case "pose":
    case "background":
      return undefined;
  }
}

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
      "产品档案不得包含密钥或凭据",
    );
const assetIdSchema = z.string().regex(/^asset-[a-f0-9]{24}$/);
const ratio = z.number().finite().min(0).max(1);

export const normalizedBoundsSchema = z
  .strictObject({
    x: ratio,
    y: ratio,
    width: ratio.gt(0),
    height: ratio.gt(0),
  })
  .refine(
    (b) => b.x + b.width <= 1.000001 && b.y + b.height <= 1.000001,
    "NORMALIZED_BOUNDS_OUT_OF_RANGE",
  );
export type NormalizedBounds = z.infer<typeof normalizedBoundsSchema>;

export const typedVisualReferenceSchema = z.strictObject({
  assetId: assetIdSchema,
  role: z.enum(VISUAL_REFERENCE_ROLES),
  weight: ratio.default(1),
  productId: safeId.optional(),
  extractNotes: safeText(300).optional(),
  allowMultiRoleReuse: z.boolean().default(false),
});
export type TypedVisualReference = z.infer<typeof typedVisualReferenceSchema>;

export const CONFIRMED_REFERENCE_FEATURES = {
  product_identity: ["产品结构与固有色"],
  composition: ["主体居中", "主体靠左", "主体靠右", "顶部留白", "右侧留白"],
  style: ["低饱和影调", "清透柔和影调", "高反差影调", "暖色影调", "冷色影调"],
  material: ["细密磨砂", "拉丝纹理", "镜面反光", "哑光表面", "织物纹理"],
  pose: ["单手握持", "双手托举", "手部指向", "站立侧身", "坐姿"],
  background: ["纯色背景", "浅色台面", "暗色台面", "室内远景", "开阔室外"],
} as const;

export const REFERENCE_USE_LABELS = {
  product_identity: "产品主体",
  composition: "构图",
  style: "风格",
  material: "材质",
  pose: "姿态",
  background: "背景",
} satisfies Record<Exclude<VisualReferenceRole, "mask">, string>;

export const confirmedVisualReferenceSchema = typedVisualReferenceSchema
  .pick({ assetId: true })
  .extend({
    role: z.enum([
      "product_identity",
      "composition",
      "style",
      "material",
      "pose",
      "background",
    ]),
    feature: z.string().max(40),
  })
  .refine(
    ({ role, feature }) =>
      CONFIRMED_REFERENCE_FEATURES[role].some((option) => option === feature),
    { path: ["feature"], message: "参考要点须属于所选用途。" },
  );
export type ConfirmedVisualReference = z.infer<
  typeof confirmedVisualReferenceSchema
>;

export const confirmedVisualReferencesSchema = z
  .array(confirmedVisualReferenceSchema)
  .max(6)
  .refine(
    (refs) =>
      new Set(refs.map(({ assetId }) => assetId)).size === refs.length &&
      new Set(refs.map(({ role }) => role)).size === refs.length,
    "每张图只能承担一种用途，每种用途只选择一张参考图。",
  );

/** Prevents silent mixing of product identity with style/composition/background reference images. */
export function validateTypedVisualReferences(
  rawRefs: readonly TypedVisualReference[],
): TypedVisualReference[] {
  const parsed = z.array(typedVisualReferenceSchema).max(16).parse(rawRefs);
  const byAsset = new Map<string, Set<VisualReferenceRole>>();
  for (const ref of parsed) {
    const existing = byAsset.get(ref.assetId) ?? new Set<VisualReferenceRole>();
    if (
      existing.size > 0 &&
      !existing.has(ref.role) &&
      !ref.allowMultiRoleReuse &&
      (existing.has("product_identity") || ref.role === "product_identity")
    ) {
      throw new Error(
        `REFERENCE_IDENTITY_ROLE_CONFLICT: 资产 ${ref.assetId} 不能在未显式确认时混用产品身份与 ${ref.role} 特征`,
      );
    }
    existing.add(ref.role);
    byAsset.set(ref.assetId, existing);
  }
  return parsed;
}

export const PRODUCT_VIEW_ANGLES = [
  "canonical",
  "front",
  "back",
  "left",
  "right",
  "top",
  "bottom",
  "three_quarter",
  "macro_detail",
  "in_use",
] as const;
export type ProductViewAngle = (typeof PRODUCT_VIEW_ANGLES)[number];

export const productComponentSpecSchema = z.strictObject({
  id: safeId,
  name: safeText(120),
  exactCount: z.number().int().min(1).max(256),
  parentComponentId: safeId.optional(),
  relativePosition: safeText(200),
  requiredInAngles: z.array(z.enum(PRODUCT_VIEW_ANGLES)).max(10).default([]),
  critical: z.boolean().default(true),
});
export type ProductComponentSpec = z.infer<typeof productComponentSpecSchema>;

export const productSkuVariantSchema = z.strictObject({
  skuId: safeId,
  name: safeText(120),
  colorName: safeText(80),
  colorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  materialSummary: safeText(240),
  viewAssetIds: z
    .partialRecord(z.enum(PRODUCT_VIEW_ANGLES), assetIdSchema)
    .default({}),
});
export type ProductSkuVariant = z.infer<typeof productSkuVariantSchema>;

export const productFunctionalStateSchema = z.strictObject({
  stateId: safeId,
  name: safeText(100),
  visualIndicators: safeText(300),
  referenceAssetId: assetIdSchema.optional(),
});
export type ProductFunctionalState = z.infer<
  typeof productFunctionalStateSchema
>;

export const productMarkingSpecSchema = z.strictObject({
  id: safeId,
  kind: z.enum(["logo", "text", "button", "port", "indicator"]),
  label: safeText(120),
  exactText: z.string().trim().max(200).optional(),
  bounds: normalizedBoundsSchema,
  viewAngle: z.enum(PRODUCT_VIEW_ANGLES).default("front"),
  preserveStrategy: z
    .enum(["lock_original_pixels", "layered_overlay", "strict_reference"])
    .default("lock_original_pixels"),
});
export type ProductMarkingSpec = z.infer<typeof productMarkingSpecSchema>;

export const productRegionRuleSchema = z.strictObject({
  id: safeId,
  label: safeText(120),
  bounds: normalizedBoundsSchema,
  reason: safeText(240),
});
export type ProductRegionRule = z.infer<typeof productRegionRuleSchema>;

export const productIdentitySchema = z
  .strictObject({
    schemaVersion: z.literal(KVIS_CONTRACT_VERSION),
    productId: safeId,
    projectId: safeId.optional(),
    brandId: safeId.optional(),
    revision: z.number().int().min(1),
    name: safeText(160),
    category: safeText(80),
    canonicalAssetId: assetIdSchema,
    views: z
      .partialRecord(z.enum(PRODUCT_VIEW_ANGLES), assetIdSchema)
      .default({}),
    components: z.array(productComponentSpecSchema).min(1).max(128),
    geometryInvariants: z.strictObject({
      aspectRatioRange: z
        .tuple([
          z.number().finite().gt(0).max(20),
          z.number().finite().gt(0).max(20),
        ])
        .refine(([min, max]) => min <= max, "比例区间无效"),
      silhouetteSummary: safeText(400),
      forbiddenDeformations: z.array(safeText(160)).max(32).default([]),
    }),
    materialsAndColors: z.array(safeText(200)).min(1).max(32),
    skus: z.array(productSkuVariantSchema).min(1).max(64),
    functionalStates: z.array(productFunctionalStateSchema).max(32).default([]),
    markingsAndControls: z.array(productMarkingSpecSchema).max(64).default([]),
    modifiableRegions: z.array(productRegionRuleSchema).max(32).default([]),
    protectedRegions: z.array(productRegionRuleSchema).max(64).default([]),
    knownGenerationErrors: z.array(safeText(240)).max(64).default([]),
    verifiedCorrectAssetIds: z.array(assetIdSchema).max(64).default([]),
    updatedAt: safeText(64),
  })
  .superRefine((profile, ctx) => {
    const compIds = new Set(profile.components.map((c) => c.id));
    if (compIds.size !== profile.components.length) {
      ctx.addIssue({
        code: "custom",
        path: ["components"],
        message: "产品组件 ID 不得重复",
      });
    }
    for (const comp of profile.components) {
      if (comp.parentComponentId && !compIds.has(comp.parentComponentId)) {
        ctx.addIssue({
          code: "custom",
          path: ["components"],
          message: `父组件不存在: ${comp.parentComponentId}`,
        });
      }
    }
    if (
      new Set(profile.skus.map((s) => s.skuId)).size !== profile.skus.length
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["skus"],
        message: "SKU ID 不得重复",
      });
    }
  });
export type ProductIdentityProfile = z.infer<typeof productIdentitySchema>;

export interface ProductIdentityDigest {
  readonly productId: string;
  readonly revision: number;
  readonly name: string;
  readonly selectedSku: ProductSkuVariant;
  readonly selectedState?: ProductFunctionalState;
  readonly primaryReferenceAssetIds: readonly string[];
  readonly criticalComponents: ReadonlyArray<
    Pick<
      ProductComponentSpec,
      "id" | "name" | "exactCount" | "relativePosition"
    >
  >;
  readonly aspectRatioRange: readonly [number, number];
  readonly silhouetteSummary: string;
  readonly markingsToPreserve: readonly ProductMarkingSpec[];
  readonly protectedRegions: readonly ProductRegionRule[];
  readonly knownGenerationErrors: readonly string[];
}

/**
 * Extracts a compact, task-scoped slice of ProductIdentity so prompts/planners
 * never transmit the entire asset library or irrelevant SKUs.
 */
export function extractProductIdentityDigest(
  profile: ProductIdentityProfile,
  options?: {
    skuId?: string;
    stateId?: string;
    preferredAngles?: readonly ProductViewAngle[];
  },
): ProductIdentityDigest {
  const selectedSku =
    (options?.skuId
      ? profile.skus.find((s) => s.skuId === options.skuId)
      : undefined) ?? profile.skus[0];
  if (!selectedSku) {
    throw new Error(`PRODUCT_SKU_NOT_FOUND: ${profile.productId}`);
  }
  const selectedState = options?.stateId
    ? profile.functionalStates.find((st) => st.stateId === options.stateId)
    : profile.functionalStates[0];
  const angles: readonly ProductViewAngle[] = options?.preferredAngles?.length
    ? options.preferredAngles
    : ["canonical", "front", "three_quarter"];

  const refSet = new Set<string>();
  for (const angle of angles) {
    const skuView = selectedSku.viewAssetIds[angle];
    const baseView = profile.views[angle];
    if (skuView) refSet.add(skuView);
    else if (baseView) refSet.add(baseView);
  }
  if (selectedState?.referenceAssetId)
    refSet.add(selectedState.referenceAssetId);
  if (refSet.size === 0) refSet.add(profile.canonicalAssetId);

  return {
    productId: profile.productId,
    revision: profile.revision,
    name: profile.name,
    selectedSku,
    selectedState,
    primaryReferenceAssetIds: [...refSet].slice(0, 4),
    criticalComponents: profile.components
      .filter((c) => c.critical)
      .slice(0, 16)
      .map(({ id, name, exactCount, relativePosition }) => ({
        id,
        name,
        exactCount,
        relativePosition,
      })),
    aspectRatioRange: profile.geometryInvariants.aspectRatioRange,
    silhouetteSummary: profile.geometryInvariants.silhouetteSummary,
    markingsToPreserve: profile.markingsAndControls.slice(0, 16),
    protectedRegions: profile.protectedRegions.slice(0, 16),
    knownGenerationErrors: profile.knownGenerationErrors.slice(0, 12),
  };
}

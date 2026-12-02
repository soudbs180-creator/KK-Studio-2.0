import {
  normalizedBoundsSchema,
  visualPlanSchema,
  type NormalizedBounds,
  type ProductIdentityProfile,
  type VisualPlan,
} from "../../packages/creation-contracts/index.ts";
import { compileVisualPlanPrompt } from "./visualPlanCompiler.ts";

export type VisualPromptFormatStyle = "natural_concise" | "structured_clauses";

export interface ProductStructureAnalysisResult {
  readonly productId: string;
  readonly revision: number;
  readonly componentGuardrails: readonly string[];
  readonly immutableSummary: string;
  readonly aspectRatioRange: readonly [number, number];
}

export function analyzeProductStructureDraft(
  profile: ProductIdentityProfile,
): ProductStructureAnalysisResult {
  const componentGuardrails = profile.components.map(
    (c) => `${c.name}（数量 ${c.exactCount}，位置：${c.relativePosition}）`,
  );
  const immutableCount =
    profile.protectedRegions.length + profile.markingsAndControls.length;
  return {
    productId: profile.productId,
    revision: profile.revision,
    componentGuardrails,
    immutableSummary: `严格锁定 ${profile.components.length} 组结构部件与 ${immutableCount} 处品牌/禁改特征，禁止重排或变形。`,
    aspectRatioRange: profile.geometryInvariants.aspectRatioRange,
  };
}

export function formatReversePromptDescription(
  rawCaption: string,
  style: VisualPromptFormatStyle = "natural_concise",
): string {
  const cleaned = rawCaption
    .replace(
      /^(?:\s*(?:[#*-]+|\d+\.)\s*(?:主体|构图|光影|材质|色彩|提示词|Prompt)[:：]\s*)/gim,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) throw new Error("参考图描述不能为空。");
  if (style === "structured_clauses") {
    const clauses = cleaned
      .split(/[。；;\n]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    return clauses.join("；") + "。";
  }
  return cleaned.endsWith("。") || cleaned.endsWith(".")
    ? cleaned
    : `${cleaned}。`;
}

export function optimizeVisualPrompt(
  plan: VisualPlan,
  style: VisualPromptFormatStyle = "natural_concise",
): { positivePrompt: string; negativePrompt: string } {
  const compiled = compileVisualPlanPrompt(plan);
  const deduped = Array.from(
    new Set(
      compiled.positivePrompt
        .split(/[。；]+/)
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  );
  const positivePrompt =
    style === "structured_clauses"
      ? deduped.join("；") + "。"
      : deduped.join("，") + "。";
  return {
    positivePrompt,
    negativePrompt: compiled.negativePrompt,
  };
}

export function planLightingAndMaterial(
  plan: VisualPlan,
  materials: readonly string[] = [],
): VisualPlan["lightingMaterialColor"] {
  const joined = `${plan.userGoal} ${materials.join(" ")}`;
  const reflective = /玻璃|金属|镜面|黑曜石|镀铬|glass|metal/i.test(joined);
  const softTextured = /织物|皮革|磨砂|哑光|陶瓷|matte|leather|fabric/i.test(
    joined,
  );
  return {
    keyLight: reflective
      ? "大面积柔光屏侧逆主光，克制镜面死白高光"
      : "45 度柔光箱自然主光，过渡柔和",
    fillAndRimLight: reflective
      ? "双侧窄条轮廓光勾勒几何边缘，暗部消反板压制杂光"
      : "漫射辅光抬升暗部细节，轻柔轮廓光分离背景",
    surfaceMaterialFocus:
      materials.length > 0
        ? `重点还原${materials.slice(0, 4).join("、")}真实微观纹理与触感`
        : softTextured
          ? "突出哑光磨砂与织物细腻漫反射颗粒质感"
          : plan.lightingMaterialColor.surfaceMaterialFocus,
    paletteNotes: plan.lightingMaterialColor.paletteNotes,
    backgroundCleanliness: "干净无杂物商业影棚背景，主次边界清晰",
  };
}

export function adaptBrandVisuals(
  plan: VisualPlan,
  brand: {
    readonly brandName: string;
    readonly palette: string;
    readonly tone: string;
  },
): VisualPlan {
  const ruleId = `brand-lock-${brand.brandName.replace(/[^A-Za-z0-9_-]/g, "") || "default"}`;
  const hasRule = plan.hardConstraints.some((c) => c.id === ruleId);
  return visualPlanSchema.parse({
    ...plan,
    visualDirection: {
      ...plan.visualDirection,
      commercialTone: `${brand.brandName} · ${brand.tone}`.slice(0, 200),
    },
    lightingMaterialColor: {
      ...plan.lightingMaterialColor,
      paletteNotes: `品牌色阶：${brand.palette}`.slice(0, 200),
    },
    hardConstraints: hasRule
      ? plan.hardConstraints
      : [
          ...plan.hardConstraints,
          {
            id: ruleId,
            category: "copy_layer_policy",
            rule: `遵循 ${brand.brandName} 视觉规范（${brand.palette}），Logo 与标准字仅由独立矢量层承载。`,
          },
        ].slice(0, 32),
  });
}

export function planEcommerceHeroLayout(
  plan: VisualPlan,
  variant: "hero" | "detail" = "hero",
): VisualPlan {
  const frame: NormalizedBounds =
    variant === "hero"
      ? { x: 0.18, y: 0.16, width: 0.64, height: 0.68 }
      : { x: 0.42, y: 0.12, width: 0.48, height: 0.76 };
  const safeWhitespaceZones: NormalizedBounds[] =
    variant === "hero"
      ? [
          { x: 0, y: 0, width: 1, height: 0.14 },
          { x: 0, y: 0.86, width: 1, height: 0.14 },
        ]
      : [{ x: 0.05, y: 0.1, width: 0.32, height: 0.8 }];
  const area = Number((frame.width * frame.height).toFixed(4));
  return visualPlanSchema.parse({
    ...plan,
    domain: variant === "hero" ? "ecommerce_hero" : "ecommerce_detail",
    subjectPlacement: {
      frame,
      areaRatioRange: [Math.max(0.2, area - 0.06), Math.min(0.85, area + 0.06)],
      orientation:
        variant === "hero"
          ? "电商主图居中高识别构图，上下预留角标安全区"
          : "电商详情页右置主体，左侧预留结构化卖点文案栏",
    },
    compositionAndWhitespace: {
      ...plan.compositionAndWhitespace,
      layoutArchetype:
        variant === "hero" ? "电商主图居中留白" : "详情页左文右图",
      safeWhitespaceZones,
      minWhitespaceRatio: Math.max(
        plan.compositionAndWhitespace.minWhitespaceRatio,
        0.28,
      ),
      editableCopyBlocks: variant === "hero" ? 2 : 3,
    },
  });
}

export interface TypographyZoneSlot {
  readonly role: "headline" | "subhead" | "cta";
  readonly bounds: NormalizedBounds;
}

export function planPosterTypographyZones(
  plan: VisualPlan,
  requestedBlocks = 2,
): { plan: VisualPlan; slots: readonly TypographyZoneSlot[] } {
  const count = Math.min(3, Math.max(1, Math.trunc(requestedBlocks)));
  const primaryZone = plan.compositionAndWhitespace.safeWhitespaceZones[0] ?? {
    x: 0.08,
    y: 0.06,
    width: 0.84,
    height: 0.22,
  };
  const roles: TypographyZoneSlot["role"][] = ["headline", "subhead", "cta"];
  const sliceHeight = Number((primaryZone.height / count).toFixed(4));
  const slots: TypographyZoneSlot[] = roles
    .slice(0, count)
    .map((role, idx) => ({
      role,
      bounds: normalizedBoundsSchema.parse({
        x: primaryZone.x,
        y: Number((primaryZone.y + idx * sliceHeight).toFixed(4)),
        width: primaryZone.width,
        height: Math.max(0.04, Number((sliceHeight * 0.85).toFixed(4))),
      }),
    }));
  const updated = visualPlanSchema.parse({
    ...plan,
    compositionAndWhitespace: {
      ...plan.compositionAndWhitespace,
      burnInBrandCopy: false,
      editableCopyBlocks: count,
    },
    outputSpec: {
      ...plan.outputSpec,
      deliverableFormat: "layered_artboard",
    },
  });
  return { plan: updated, slots };
}

function dimensionsForRatio(ratio: string, baseLongEdge = 1536) {
  const match = /^(\d+):(\d+)$/.exec(ratio.trim());
  if (!match) throw new Error(`无效画幅比例：${ratio}`);
  const rw = Number(match[1]);
  const rh = Number(match[2]);
  if (rw <= 0 || rh <= 0) throw new Error(`无效画幅比例：${ratio}`);
  if (rw >= rh) {
    return {
      width: baseLongEdge,
      height: Math.max(64, Math.round((baseLongEdge * rh) / rw)),
    };
  }
  return {
    width: Math.max(64, Math.round((baseLongEdge * rw) / rh)),
    height: baseLongEdge,
  };
}

export function adaptVisualPlanSizes(
  plan: VisualPlan,
  ratios: readonly string[],
): VisualPlan[] {
  const unique = [...new Set(ratios.map((r) => r.trim()).filter(Boolean))];
  if (unique.length === 0) throw new Error("至少需要一个目标画幅比例。");
  const baseLongEdge = Math.max(plan.outputSpec.width, plan.outputSpec.height);
  return unique.map((ratio, index) => {
    const { width, height } = dimensionsForRatio(ratio, baseLongEdge);
    const wide = width / height >= 1.35;
    const minWs = plan.compositionAndWhitespace.minWhitespaceRatio;
    const safeWhitespaceZones: NormalizedBounds[] = wide
      ? [{ x: 0, y: 0, width: Math.max(0.22, minWs), height: 1 }]
      : [{ x: 0, y: 0, width: 1, height: Math.max(0.22, minWs) }];
    const frame: NormalizedBounds = wide
      ? {
          x: Math.min(0.65, Math.max(0.24, minWs + 0.04)),
          y: 0.14,
          width: Math.max(0.28, 0.9 - Math.max(0.24, minWs + 0.04)),
          height: 0.72,
        }
      : {
          x: 0.16,
          y: Math.min(0.65, Math.max(0.24, minWs + 0.04)),
          width: 0.68,
          height: Math.max(0.28, 0.9 - Math.max(0.24, minWs + 0.04)),
        };
    const area = Number((frame.width * frame.height).toFixed(4));
    return visualPlanSchema.parse({
      ...plan,
      planId: `${plan.planId}-r${index + 1}`,
      subjectPlacement: {
        frame,
        areaRatioRange: [area, area],
        orientation: wide
          ? "横版右置主体，左侧安全留白"
          : "竖版下置主体，顶部安全留白",
      },
      compositionAndWhitespace: {
        ...plan.compositionAndWhitespace,
        layoutArchetype: wide ? "横版多尺寸延展" : "竖版多尺寸延展",
        safeWhitespaceZones,
      },
      outputSpec: {
        ...plan.outputSpec,
        width,
        height,
        ratio,
      },
    });
  });
}

export function adaptPromptForModelFamily(
  basePrompt: string,
  plan: VisualPlan,
  targetModelId: string,
): {
  readonly modelFamily: "flux_natural" | "sdxl_comfy" | "general_commercial";
  readonly prompt: string;
  readonly negativePrompt: string;
} {
  const optimized = optimizeVisualPrompt(plan);
  const core = basePrompt.trim() || optimized.positivePrompt;
  const id = targetModelId.toLowerCase();
  if (/sdxl|comfy|realisticvision|juggernaut/.test(id)) {
    return {
      modelFamily: "sdxl_comfy",
      prompt: `${core}, commercial studio photography, ${plan.optics.lensMm}mm, ${plan.optics.aperture}, crisp material fidelity`,
      negativePrompt: `${optimized.negativePrompt}, watermark, deformed geometry, gibberish text, oversaturated glow`,
    };
  }
  if (/flux|gpt-image|imagen|banana|gemini/.test(id)) {
    return {
      modelFamily: "flux_natural",
      prompt: `${core} 采用 ${plan.optics.lensMm}mm ${plan.optics.aperture} 商业实拍质感，${plan.lightingMaterialColor.keyLight}，背景干净且不生成任何画面内嵌文字。`,
      negativePrompt: optimized.negativePrompt,
    };
  }
  return {
    modelFamily: "general_commercial",
    prompt: core,
    negativePrompt: optimized.negativePrompt,
  };
}

export interface SeriesConsistencyAudit {
  readonly consistent: boolean;
  readonly issues: readonly string[];
}

export function evaluateSeriesVisualConsistency(
  plans: readonly VisualPlan[],
): SeriesConsistencyAudit {
  if (plans.length < 2) return { consistent: true, issues: [] };
  const issues: string[] = [];
  const base = plans[0];
  const baseProduct = base.assetBindings.products[0];
  for (let i = 1; i < plans.length; i += 1) {
    const item = plans[i];
    const prod = item.assetBindings.products[0];
    if (
      baseProduct &&
      (!prod ||
        prod.productId !== baseProduct.productId ||
        prod.revision !== baseProduct.revision)
    ) {
      issues.push(
        `第 ${i + 1} 张方案未绑定同一产品档案版本（${baseProduct.productId}@v${baseProduct.revision}）。`,
      );
    }
    if (
      item.lightingMaterialColor.paletteNotes !==
      base.lightingMaterialColor.paletteNotes
    ) {
      issues.push(`第 ${i + 1} 张方案色彩规范与系列基准不一致。`);
    }
    if (
      Math.abs(
        item.compositionAndWhitespace.minWhitespaceRatio -
          base.compositionAndWhitespace.minWhitespaceRatio,
      ) > 0.12
    ) {
      issues.push(`第 ${i + 1} 张方案最小留白比例偏离系列基准超过 12%。`);
    }
  }
  return { consistent: issues.length === 0, issues };
}

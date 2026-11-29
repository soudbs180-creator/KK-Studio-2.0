import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
  productIdentitySchema,
  visualPlanSchema,
} from "../../../packages/creation-contracts/index.ts";

const visualPromptStyleSchema = z.enum([
  "natural_concise",
  "structured_clauses",
]);
import { compileVisualPlanToSvgGuide } from "../../domain/visualPlanCompiler.ts";
import {
  adaptBrandVisuals,
  adaptPromptForModelFamily,
  adaptVisualPlanSizes,
  analyzeProductStructureDraft,
  formatReversePromptDescription,
  optimizeVisualPrompt,
  planEcommerceHeroLayout,
  planLightingAndMaterial,
  planPosterTypographyZones,
} from "../../domain/visualSkillOperators.ts";
import {
  CapabilityRegistryError,
  type CapabilityParser,
  type PluginFactory,
} from "../capabilities/index.ts";

export const VISUAL_CAPTION_PORT = "visual-intelligence.caption";
export const visualCaptionInput = z.strictObject({
  assetId: z.string().min(1).max(160),
  connectionId: z.string().min(1).max(160),
});
const captionResult = z.strictObject({
  text: z.string().trim().min(1),
  adapter: z.enum(["codex", "qwen-vl", "provider-api"]),
});

export type VisualIntelligencePorts = {
  [VISUAL_CAPTION_PORT]: (
    input: z.infer<typeof visualCaptionInput>,
    signal?: AbortSignal,
  ) => Promise<z.infer<typeof captionResult>>;
};

function localCapability(
  id: string,
  title: string,
  input: string,
  output: string,
  card = "docs/features/feat-030-agent-orchestration.md",
) {
  return capabilityManifestSchema.parse({
    id,
    title,
    version: "1.0.0",
    kind: "plugin",
    input,
    output,
    requires: { permissions: [] },
    adapters: [
      { id: `${id}/local`, kind: "local-algo", priority: 0, compat: "^1.0.0" },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["desktop", "web"],
    card,
    degrade: "依赖已校验的 KVIS 结构化契约与确定性本地编译器。",
  });
}

export const visualCaptionCapability = capabilityManifestSchema.parse({
  id: "vision.caption",
  title: "使用指定视觉连接分析原图，发送前由用户确认",
  version: "1.0.0",
  kind: "plugin",
  input: "vision.caption.input",
  output: "vision.caption.result",
  requires: { permissions: ["canvas:read", "asset:read"] },
  adapters: [
    {
      id: "vision.caption/provider-api",
      kind: "provider-api",
      priority: 0,
      compat: "^1.0.0",
    },
  ],
  task: { progress: false, cancellable: true, resumable: false },
  lineage: { inputRoles: ["base"], relation: "derivedFrom" },
  platforms: ["desktop", "web"],
  card: "docs/features/feat-045-reverse-prompt-flow.md",
  degrade: "需要可读取的原图、视觉连接和用户发送确认。",
});

export const visualGuideCapability = localCapability(
  "visual.svg-composition-control",
  "编译视觉方案的本地构图示意",
  "visual.svg-composition-control.plan",
  "visual.svg-composition-control.svg",
);

export const visualPromptOptimizeCapability = localCapability(
  "visual.prompt-optimize",
  "按视觉基因优化精炼提示词",
  "visual.prompt-optimize.input",
  "visual.prompt-optimize.output",
);

export const visualMultiSizeCapability = localCapability(
  "visual.multi-size-adapt",
  "多尺寸自适应重排视觉方案",
  "visual.multi-size-adapt.input",
  "visual.multi-size-adapt.output",
);

export const visualMultiModelPromptCapability = localCapability(
  "visual.multi-model-prompt-adapt",
  "按目标模型家族转换提示词",
  "visual.multi-model-prompt-adapt.input",
  "visual.multi-model-prompt-adapt.output",
);

export const visualPosterTypographyCapability = localCapability(
  "visual.poster-typography",
  "规划海报可编辑排版安全区",
  "visual.poster-typography.input",
  "visual.poster-typography.output",
);

export const visualEcommerceLayoutCapability = localCapability(
  "visual.ecommerce-hero-detail",
  "规划电商主图与详情页版式",
  "visual.ecommerce-hero-detail.input",
  "visual.ecommerce-hero-detail.output",
);

export const visualLightingMaterialCapability = localCapability(
  "visual.lighting-material-plan",
  "规划商业光影与材质表现",
  "visual.lighting-material-plan.input",
  "visual.lighting-material-plan.output",
);

export const visualBrandAdaptationCapability = localCapability(
  "visual.brand-adaptation",
  "注入品牌色阶与调性约束",
  "visual.brand-adaptation.input",
  "visual.brand-adaptation.output",
);

export const visualProductStructureCapability = localCapability(
  "visual.product-structure-analyze",
  "分析产品结构与禁改区域约束",
  "visual.product-structure-analyze.input",
  "visual.product-structure-analyze.output",
);

export const visualReversePromptFormatCapability = localCapability(
  "visual.reference-reverse-prompt",
  "格式化参考图自然语言反推描述",
  "visual.reference-reverse-prompt.input",
  "visual.reference-reverse-prompt.output",
  "docs/features/feat-045-reverse-prompt-flow.md",
);

const promptOptimizeInput = z.strictObject({
  plan: visualPlanSchema,
  style: visualPromptStyleSchema.default("natural_concise"),
});
const multiSizeInput = z.strictObject({
  plan: visualPlanSchema,
  ratios: z
    .array(z.string().regex(/^\d+:\d+$/))
    .min(1)
    .max(8),
});
const multiModelInput = z.strictObject({
  basePrompt: z.string().max(4000).default(""),
  plan: visualPlanSchema,
  targetModelId: z.string().min(1).max(160),
});
const posterInput = z.strictObject({
  plan: visualPlanSchema,
  blocks: z.number().int().min(1).max(3).default(2),
});
const ecommerceInput = z.strictObject({
  plan: visualPlanSchema,
  variant: z.enum(["hero", "detail"]).default("hero"),
});
const lightingInput = z.strictObject({
  plan: visualPlanSchema,
  materials: z.array(z.string().min(1).max(80)).max(8).default([]),
});
const brandInput = z.strictObject({
  plan: visualPlanSchema,
  brandName: z.string().min(1).max(80),
  palette: z.string().min(1).max(120),
  tone: z.string().min(1).max(120),
});
const reverseFormatInput = z.strictObject({
  rawCaption: z.string().min(1).max(4000),
  style: visualPromptStyleSchema.default("natural_concise"),
});

export const visualIntelligenceCapabilitySchemas = new Map<
  string,
  CapabilityParser
>([
  [visualCaptionCapability.input, visualCaptionInput],
  [visualCaptionCapability.output, z.string().min(1)],
  [visualGuideCapability.input, visualPlanSchema],
  [visualGuideCapability.output, z.string().startsWith("<svg ")],
  [visualPromptOptimizeCapability.input, promptOptimizeInput],
  [visualPromptOptimizeCapability.output, z.string().min(1)],
  [visualMultiSizeCapability.input, multiSizeInput],
  [visualMultiSizeCapability.output, z.array(visualPlanSchema).min(1)],
  [visualMultiModelPromptCapability.input, multiModelInput],
  [visualMultiModelPromptCapability.output, z.string().min(1)],
  [visualPosterTypographyCapability.input, posterInput],
  [visualPosterTypographyCapability.output, z.string().min(1)],
  [visualEcommerceLayoutCapability.input, ecommerceInput],
  [visualEcommerceLayoutCapability.output, visualPlanSchema],
  [visualLightingMaterialCapability.input, lightingInput],
  [visualLightingMaterialCapability.output, z.string().min(1)],
  [visualBrandAdaptationCapability.input, brandInput],
  [visualBrandAdaptationCapability.output, visualPlanSchema],
  [visualProductStructureCapability.input, productIdentitySchema],
  [visualProductStructureCapability.output, z.string().min(1)],
  [visualReversePromptFormatCapability.input, reverseFormatInput],
  [visualReversePromptFormatCapability.output, z.string().min(1)],
]);

const manifest = kernelPluginManifestSchema.parse({
  id: "kk.visual-intelligence",
  title: "KVIS 视觉智能",
  version: "1.0.0",
  kind: "plugin",
  contractRange: "^1.0.0",
  provides: [
    visualCaptionCapability,
    visualGuideCapability,
    visualPromptOptimizeCapability,
    visualMultiSizeCapability,
    visualMultiModelPromptCapability,
    visualPosterTypographyCapability,
    visualEcommerceLayoutCapability,
    visualLightingMaterialCapability,
    visualBrandAdaptationCapability,
    visualProductStructureCapability,
    visualReversePromptFormatCapability,
  ],
  requires: [VISUAL_CAPTION_PORT],
  events: { publishes: [], subscribes: [] },
  uiSlots: [],
  settingsSchema: { type: "object", additionalProperties: false },
  mcpTools: [],
  storageNamespace: "kk.visual-intelligence",
});

const factory: PluginFactory<Record<never, never>, VisualIntelligencePorts> = (
  context,
) => ({
  capabilities: {
    [visualGuideCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      return compileVisualPlanToSvgGuide(visualPlanSchema.parse(input)).svg;
    },
    [visualCaptionCapability.id]: async (input, { signal }) => {
      try {
        signal?.throwIfAborted();
        const result = await context.getPort(VISUAL_CAPTION_PORT)(
          visualCaptionInput.parse(input),
          signal,
        );
        signal?.throwIfAborted();
        return JSON.stringify(captionResult.parse(result));
      } catch (error) {
        throw new CapabilityRegistryError(
          "execution_rejected",
          error instanceof Error ? error.message : "视觉分析未完成。",
          { cause: error },
        );
      }
    },
    [visualPromptOptimizeCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = promptOptimizeInput.parse(input);
      return JSON.stringify(optimizeVisualPrompt(parsed.plan, parsed.style));
    },
    [visualMultiSizeCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = multiSizeInput.parse(input);
      return adaptVisualPlanSizes(parsed.plan, parsed.ratios);
    },
    [visualMultiModelPromptCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = multiModelInput.parse(input);
      return JSON.stringify(
        adaptPromptForModelFamily(
          parsed.basePrompt,
          parsed.plan,
          parsed.targetModelId,
        ),
      );
    },
    [visualPosterTypographyCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = posterInput.parse(input);
      return JSON.stringify(
        planPosterTypographyZones(parsed.plan, parsed.blocks),
      );
    },
    [visualEcommerceLayoutCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = ecommerceInput.parse(input);
      return planEcommerceHeroLayout(parsed.plan, parsed.variant);
    },
    [visualLightingMaterialCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = lightingInput.parse(input);
      return JSON.stringify(
        planLightingAndMaterial(parsed.plan, parsed.materials),
      );
    },
    [visualBrandAdaptationCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = brandInput.parse(input);
      return adaptBrandVisuals(parsed.plan, {
        brandName: parsed.brandName,
        palette: parsed.palette,
        tone: parsed.tone,
      });
    },
    [visualProductStructureCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      return JSON.stringify(
        analyzeProductStructureDraft(productIdentitySchema.parse(input)),
      );
    },
    [visualReversePromptFormatCapability.id]: async (input, { signal }) => {
      signal?.throwIfAborted();
      const parsed = reverseFormatInput.parse(input);
      return formatReversePromptDescription(parsed.rawCaption, parsed.style);
    },
  },
});

export const visualIntelligencePlugin = { manifest, factory } as const;

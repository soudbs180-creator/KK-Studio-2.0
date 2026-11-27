import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
  visualPlanSchema,
} from "../../../packages/creation-contracts/index.ts";
import { compileVisualPlanToSvgGuide } from "../../domain/visualPlanCompiler.ts";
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

export const visualGuideCapability = capabilityManifestSchema.parse({
  id: "visual.svg-composition-control",
  title: "编译视觉方案的本地构图示意",
  version: "1.0.0",
  kind: "plugin",
  input: "visual.svg-composition-control.plan",
  output: "visual.svg-composition-control.svg",
  requires: { permissions: [] },
  adapters: [
    {
      id: "visual.svg-composition-control/local",
      kind: "local-algo",
      priority: 0,
      compat: "^1.0.0",
    },
  ],
  task: { progress: false, cancellable: false, resumable: false },
  lineage: { inputRoles: [], relation: "derivedFrom" },
  platforms: ["desktop", "web"],
  card: "docs/features/feat-030-agent-orchestration.md",
  degrade: "需要已保存的视觉方案和本地构图编译器。",
});

export const visualIntelligenceCapabilitySchemas = new Map<
  string,
  CapabilityParser
>([
  [visualCaptionCapability.input, visualCaptionInput],
  [visualCaptionCapability.output, z.string().min(1)],
  [visualGuideCapability.input, visualPlanSchema],
  [visualGuideCapability.output, z.string().startsWith("<svg ")],
]);

const manifest = kernelPluginManifestSchema.parse({
  id: "kk.visual-intelligence",
  title: "KVIS 视觉智能",
  version: "1.0.0",
  kind: "plugin",
  contractRange: "^1.0.0",
  provides: [visualCaptionCapability, visualGuideCapability],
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
  },
});

export const visualIntelligencePlugin = { manifest, factory } as const;

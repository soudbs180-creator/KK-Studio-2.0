import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { capabilityManifestSchema } from "../../packages/creation-contracts/index.ts";
import {
  autoInsertConverterSteps,
  CapabilityRegistry,
  checkCapabilityCompositionCompatibility,
  executeCapabilityComposition,
  PluginHost,
  type CapabilityConversionRule,
  type CapabilityExecutionContext,
} from "../../src/features/capabilities/index.ts";
import {
  VISUAL_CAPTION_PORT,
  visualIntelligenceCapabilitySchemas,
  visualIntelligencePlugin,
} from "../../src/features/visual-intelligence/index.ts";
import { step, visualPlan } from "../support/kvisPlanFixture.ts";

function makeContext(
  overrides: Partial<CapabilityExecutionContext> = {},
): CapabilityExecutionContext {
  return {
    platform: "desktop",
    permissions: ["canvas:read", "asset:read", "ai:generate"],
    modelTraits: [],
    resources: [],
    tasks: { submit: async (_id, task) => task },
    ...overrides,
  };
}

test("PluginHost runCapabilityStructured and CapabilityComposer execute 1, 1+1, 1+1+1, and N workflows", async () => {
  const host = new PluginHost<
    Record<never, never>,
    {
      [VISUAL_CAPTION_PORT]: {
        version: "1.0.0";
        (input: { assetId: string; connectionId: string }): Promise<{
          text: string;
          adapter: "provider-api";
        }>;
      };
    }
  >({
    ports: {
      [VISUAL_CAPTION_PORT]: Object.assign(
        async () => ({
          text: "极简磨砂冷风风扇，右上留白，柔和侧逆光。",
          adapter: "provider-api" as const,
        }),
        { version: "1.0.0" as const },
      ),
    },
    events: {},
    schemas: visualIntelligenceCapabilitySchemas,
  });

  const status = await host.registerPlugin(
    visualIntelligencePlugin.manifest,
    visualIntelligencePlugin.factory,
  );
  assert.equal(status.state, "ACTIVE");

  const basePlan = visualPlan([step("gen", "generate", "visual_designer")]);
  const ctx = makeContext();

  // 1: independent structured capability
  const singleResult = await executeCapabilityComposition(
    host,
    {
      id: "comp.single",
      title: "单能力构图",
      mode: "single",
      steps: [
        {
          stepId: "layout",
          capabilityId: "visual.ecommerce-hero-detail",
          dependsOn: [],
          inputBindings: {
            plan: { kind: "initial", key: "plan" },
            variant: { kind: "literal", value: "hero" },
          },
          allowPartialRetry: true,
        },
      ],
    },
    { plan: basePlan },
    ctx,
  );
  assert.deepEqual(singleResult.executedSteps, ["layout"]);
  assert.equal(
    (singleResult.stepOutputs.layout as { domain: string }).domain,
    "ecommerce_hero",
  );

  // 1+1+1 & N: chained + parallel waves (ecommerce layout -> brand adapt -> parallel svg + prompt + multi-size)
  const workflowResult = await executeCapabilityComposition(
    host,
    {
      id: "comp.workflow",
      title: "商业视觉多能力组合",
      mode: "workflow",
      steps: [
        {
          stepId: "layout",
          capabilityId: "visual.ecommerce-hero-detail",
          dependsOn: [],
          inputBindings: {
            plan: { kind: "initial", key: "plan" },
            variant: { kind: "literal", value: "hero" },
          },
          allowPartialRetry: true,
        },
        {
          stepId: "brand",
          capabilityId: "visual.brand-adaptation",
          dependsOn: ["layout"],
          inputBindings: {
            plan: { kind: "step_output", stepId: "layout" },
            brandName: { kind: "literal", value: "KK Studio" },
            palette: { kind: "literal", value: "#0A0A0A / #21A673" },
            tone: { kind: "literal", value: "克制专业" },
          },
          allowPartialRetry: true,
        },
        {
          stepId: "svg",
          capabilityId: "visual.svg-composition-control",
          dependsOn: ["brand"],
          directInput: { kind: "step_output", stepId: "brand" },
          inputBindings: {},
          allowPartialRetry: true,
        },
        {
          stepId: "prompt",
          capabilityId: "visual.prompt-optimize",
          dependsOn: ["brand"],
          inputBindings: {
            plan: { kind: "step_output", stepId: "brand" },
            style: { kind: "literal", value: "natural_concise" },
          },
          allowPartialRetry: true,
        },
        {
          stepId: "sizes",
          capabilityId: "visual.multi-size-adapt",
          dependsOn: ["brand"],
          inputBindings: {
            plan: { kind: "step_output", stepId: "brand" },
            ratios: { kind: "literal", value: ["1:1", "21:9"] },
          },
          allowPartialRetry: true,
        },
      ],
    },
    { plan: basePlan },
    ctx,
  );
  assert.equal(workflowResult.waves.length, 3);
  assert.deepEqual(workflowResult.waves[2].sort(), ["prompt", "sizes", "svg"]);
  assert.match(String(workflowResult.stepOutputs.svg), /^<svg /);
  assert.equal((workflowResult.stepOutputs.sizes as unknown[]).length, 2);

  // Partial retry reuses completed steps without re-invoking
  const retryResult = await executeCapabilityComposition(
    host,
    {
      id: "comp.pair.retry",
      title: "局部恢复",
      mode: "pair",
      steps: [
        {
          stepId: "layout",
          capabilityId: "visual.ecommerce-hero-detail",
          dependsOn: [],
          inputBindings: {
            plan: { kind: "initial", key: "plan" },
            variant: { kind: "literal", value: "detail" },
          },
          allowPartialRetry: true,
        },
        {
          stepId: "svg",
          capabilityId: "visual.svg-composition-control",
          dependsOn: ["layout"],
          directInput: { kind: "step_output", stepId: "layout" },
          inputBindings: {},
          allowPartialRetry: true,
        },
      ],
    },
    { plan: basePlan },
    ctx,
    {
      priorStepOutputs: {
        layout: workflowResult.stepOutputs.layout,
      },
    },
  );
  assert.deepEqual(retryResult.reusedSteps, ["layout"]);
  assert.deepEqual(retryResult.executedSteps, ["svg"]);
});

test("compatibility check detects schema mismatch and autoInsertConverterSteps repairs the chain", async () => {
  const schemas = new Map<string, { parse: (v: unknown) => unknown }>([
    ["raw.input", z.strictObject({ text: z.string() })],
    ["raw.output", z.strictObject({ summary: z.string() })],
    ["converted.prompt", z.strictObject({ prompt: z.string() })],
    ["final.result", z.strictObject({ ok: z.boolean() })],
  ]);
  const registry = new CapabilityRegistry(schemas);
  const baseMeta = {
    version: "1.0.0",
    kind: "builtin" as const,
    requires: { permissions: [] },
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" as const },
    platforms: ["desktop" as const, "web" as const],
    card: "docs/features/feat-030-agent-orchestration.md",
    degrade: "Requires local test capability.",
  };

  registry.register(
    capabilityManifestSchema.parse({
      ...baseMeta,
      id: "test.analyze",
      title: "Analyze",
      input: "raw.input",
      output: "raw.output",
      adapters: [
        {
          id: "test.analyze/local",
          kind: "local-algo",
          priority: 1,
          compat: "^1.0.0",
        },
      ],
    }),
    async (input) => ({
      summary: (input as { text: string }).text.toUpperCase(),
    }),
  );
  registry.register(
    capabilityManifestSchema.parse({
      ...baseMeta,
      id: "test.convert",
      title: "Convert",
      input: "raw.output",
      output: "converted.prompt",
      adapters: [
        {
          id: "test.convert/local",
          kind: "local-algo",
          priority: 1,
          compat: "^1.0.0",
        },
      ],
    }),
    async (input) => ({
      prompt: `PROMPT:${(input as { summary: string }).summary}`,
    }),
  );
  registry.register(
    capabilityManifestSchema.parse({
      ...baseMeta,
      id: "test.render",
      title: "Render",
      input: "converted.prompt",
      output: "final.result",
      adapters: [
        {
          id: "test.render/local",
          kind: "local-algo",
          priority: 1,
          compat: "^1.0.0",
        },
      ],
    }),
    async (input) => ({
      ok: (input as { prompt: string }).prompt === "PROMPT:HELLO",
    }),
  );

  const incompatibleSpec = {
    id: "comp.mismatch",
    title: "Needs Converter",
    mode: "pair" as const,
    steps: [
      {
        stepId: "analyze",
        capabilityId: "test.analyze",
        dependsOn: [],
        inputBindings: { text: { kind: "initial" as const, key: "text" } },
        allowPartialRetry: true,
      },
      {
        stepId: "render",
        capabilityId: "test.render",
        dependsOn: ["analyze"],
        directInput: { kind: "step_output" as const, stepId: "analyze" },
        inputBindings: {},
        allowPartialRetry: true,
      },
    ],
  };

  const converters: CapabilityConversionRule[] = [
    {
      fromSchema: "raw.output",
      toSchema: "converted.prompt",
      converterCapabilityId: "test.convert",
      description: "将分析摘要转换为生图提示词结构",
    },
  ];

  const report = checkCapabilityCompositionCompatibility(
    registry,
    incompatibleSpec,
    makeContext(),
    converters,
  );
  assert.equal(report.compatible, false);
  assert.equal(report.issues[0].code, "schema_mismatch");
  assert.equal(report.issues[0].suggestedConverterCapabilityId, "test.convert");

  const repairedSpec = autoInsertConverterSteps(
    incompatibleSpec,
    report,
    converters,
  );
  const exec = await executeCapabilityComposition(
    registry,
    repairedSpec,
    { text: "hello" },
    makeContext(),
    { converters },
  );
  assert.deepEqual(exec.stepOutputs.render, { ok: true });
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  planContinuousMasterCanvas,
  reflowMasterCanvasForViewport,
  resolveLightweightWorkspacePreset,
} from "../../src/domain/continuousMasterCanvas.ts";
import {
  executeCapabilityComposition,
  PluginHost,
} from "../../src/features/capabilities/index.ts";
import {
  VISUAL_CAPTION_PORT,
  visualIntelligenceCapabilitySchemas,
  visualIntelligencePlugin,
} from "../../src/features/visual-intelligence/index.ts";

test("planContinuousMasterCanvas builds master artboard, 21:9 / seamless slices, and responsive reflow without distortion", () => {
  const seamlessPkg = planContinuousMasterCanvas({
    canvasId: "master-aplus-1",
    title: "AeroCool 连续 A+",
    continuityMode: "seamless",
    aspectPreset: "21:9",
    productName: "AeroCool Pro",
    backgroundAssetRef: "asset-bbbbbbbbbbbbbbbbbbbbbbbb",
    subjectAssetRef: "asset-aaaaaaaaaaaaaaaaaaaaaaaa",
    paletteHex: "#141416",
    textColorHex: "#F4F5F7",
    keyLightDirection: "左上方 45 度柔光主光",
    horizonYRatio: 0.62,
    seamOverlapPx: 64,
    platformAllowsGapless: false,
    modules: [
      {
        moduleId: "mod-1",
        title: "首屏品牌氛围",
        headline: "静谧风感，重塑空间呼吸",
        subhead: "22dB 图书馆级低噪",
        sellingPoint: "超静音无叶循环风道",
        width: 2520,
        height: 1080,
        subjectAnchorX: 0.65,
      },
      {
        moduleId: "mod-2",
        title: "结构与声学拆解",
        headline: "双涡轮声学降噪舱",
        subhead: "",
        sellingPoint: "精密风道与 35W 低功耗电机",
        width: 2520,
        height: 1080,
        subjectAnchorX: 0.35,
      },
    ],
  });

  assert.equal(seamlessPkg.totalWidth, 2520);
  assert.equal(seamlessPkg.totalHeight, 2160);
  assert.equal(seamlessPkg.modules.length, 2);
  assert.equal(seamlessPkg.modules[0].overlapBottomPx, 64);
  assert.equal(seamlessPkg.modules[1].overlapTopPx, 64);
  assert.match(seamlessPkg.masterSvgGuide, /data-continuity="seamless"/);
  assert.match(seamlessPkg.platformBoundaryNotice, /固有间距或裁切/);

  const mobileReflow = reflowMasterCanvasForViewport(seamlessPkg, 390);
  assert.equal(mobileReflow.totalWidth, 390);
  assert.ok(mobileReflow.modules[0].height >= 420);
  assert.equal(mobileReflow.modules[0].editableTextLayers[0].frame.width, 0.84);
  assert.ok(
    mobileReflow.modules[0].edgeContinuityChecks.some((c) =>
      /未做比例拉伸裁切/.test(c),
    ),
  );

  const preset = resolveLightweightWorkspacePreset("ecommerce_design");
  assert.equal(preset.defaultCreativeMode, "follow_aesthetic");
  assert.ok(
    preset.recommendedCapabilities.includes("visual.continuous-aplus-plan"),
  );
});

test("CapabilityComposer runs end-to-end commercial visual pipeline (sheet -> identity guard -> continuous A+)", async () => {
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
          text: "商业影棚构图",
          adapter: "provider-api" as const,
        }),
        { version: "1.0.0" as const },
      ),
    },
    events: {},
    schemas: visualIntelligenceCapabilitySchemas,
  });
  await host.registerPlugin(
    visualIntelligencePlugin.manifest,
    visualIntelligencePlugin.factory,
  );

  const exec = await executeCapabilityComposition(
    host,
    {
      id: "comp.commercial.aplus",
      title: "商业需求到连续 A+ 规划",
      mode: "workflow",
      steps: [
        {
          stepId: "parseSheet",
          capabilityId: "visual.requirement-sheet-parse",
          dependsOn: [],
          inputBindings: {
            rows: { kind: "initial", key: "rows" },
            sheetName: { kind: "literal", value: "brief.xlsx" },
          },
          allowPartialRetry: true,
        },
        {
          stepId: "guardProduct",
          capabilityId: "visual.product-identity-guard",
          dependsOn: ["parseSheet"],
          inputBindings: {
            productName: { kind: "literal", value: "AeroCool Pro" },
            category: { kind: "literal", value: "家电" },
            confirmedViews: { kind: "literal", value: ["front"] },
            mandatorySpecs: {
              kind: "step_output",
              stepId: "parseSheet",
              field: "mandatoryProductSpecs",
            },
            referenceAssetIds: {
              kind: "literal",
              value: ["asset-aaaaaaaaaaaaaaaaaaaaaaaa"],
            },
          },
          allowPartialRetry: true,
        },
        {
          stepId: "planAplus",
          capabilityId: "visual.continuous-aplus-plan",
          dependsOn: ["guardProduct"],
          inputBindings: {
            canvasId: { kind: "literal", value: "aplus-run-1" },
            title: { kind: "literal", value: "AeroCool 连续 A+" },
            continuityMode: { kind: "literal", value: "spatial" },
            productName: {
              kind: "step_output",
              stepId: "guardProduct",
              field: "productName",
            },
            backgroundAssetRef: {
              kind: "literal",
              value: "asset-bbbbbbbbbbbbbbbbbbbbbbbb",
            },
            subjectAssetRef: {
              kind: "literal",
              value: "asset-aaaaaaaaaaaaaaaaaaaaaaaa",
            },
            modules: { kind: "initial", key: "modules" },
          },
          allowPartialRetry: true,
        },
      ],
    },
    {
      rows: [
        ["页面类型", "主标题", "卖点", "产品参数"],
        ["连续 A+", "全屋静音空气循环", "无叶安全", "功率 35W"],
      ],
      modules: [
        {
          moduleId: "m1",
          title: "核心静谧",
          headline: "22dB 静谧风",
          sellingPoint: "35W 节能静音",
        },
        {
          moduleId: "m2",
          title: "远距送风",
          headline: "8米广域循环",
          sellingPoint: "整屋立体送风",
        },
      ],
    },
    {
      platform: "desktop",
      permissions: ["canvas:read", "asset:read", "ai:generate"],
      modelTraits: [],
      resources: [],
      tasks: { submit: async (_id, t) => t },
    },
  );

  assert.deepEqual(exec.executedSteps, [
    "parseSheet",
    "guardProduct",
    "planAplus",
  ]);
  const aplus = exec.stepOutputs.planAplus as {
    continuityMode: string;
    modules: unknown[];
  };
  assert.equal(aplus.continuityMode, "spatial");
  assert.equal(aplus.modules.length, 2);
});

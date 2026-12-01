import { isTauri } from "@tauri-apps/api/core";
import type {
  CommercialGuide,
  CreationAttachment,
} from "../../packages/creation-contracts/index.ts";
import type {
  CommercialRequirementPlan,
  GuardedProductIdentityBrief,
} from "../domain/commercialRequirementParser.ts";
import type { MasterCanvasDeliverablePackage } from "../domain/continuousMasterCanvas.ts";
import { createVisualLayoutDraft } from "../domain/projectVisualInputs.ts";
import { sanitizeExternalContextPayload } from "../domain/contextFirewall.ts";
import {
  executeCapabilityComposition,
  type CapabilityComposerTarget,
  type CapabilityExecutionContext,
} from "../features/capabilities/index.ts";
import { storeGeneratedAsset } from "../features/creation/index.ts";
import { decodeImage } from "../features/image-edit/index.ts";
import { calculateAdaptiveResize } from "../domain/mediaAlpha.ts";

type Guide = Omit<CommercialGuide, "assetId"> & { svg: string };

async function archiveGuide({
  svg,
  width,
  height,
  title,
  prompt,
  slices,
  productAssetIds,
}: Guide): Promise<CommercialGuide> {
  const size = calculateAdaptiveResize(width, height, 2048);
  const root = new DOMParser().parseFromString(
    svg,
    "image/svg+xml",
  ).documentElement;
  if (root.localName !== "svg") throw Error("构图示意无法读取。");
  root.setAttribute("width", String(Math.max(1, size.width)));
  root.setAttribute("height", String(Math.max(1, size.height)));
  const png = await decodeImage(
    "data:image/svg+xml," + encodeURIComponent(root.outerHTML),
  );
  const asset = await storeGeneratedAsset({
    source: png.toDataURL("image/png"),
    sourceKind: "upload",
    isAiGenerated: false,
    tags: ["KVIS 构图示意"],
  });
  return {
    title,
    width,
    height,
    prompt,
    slices,
    productAssetIds,
    assetId: asset.assetId,
  };
}

export async function compileCommercialSheet(
  host: CapabilityComposerTarget,
  rows: string[][],
  sheet: CreationAttachment,
  references: CreationAttachment[],
  archive = archiveGuide,
) {
  const context: CapabilityExecutionContext = {
    platform: isTauri() ? "desktop" : "web",
    permissions: [],
    resources: [],
    modelTraits: [],
    tasks: {
      submit: async () => {
        throw Error("构图步骤不能提交模型任务。");
      },
    },
  };
  const source = references.find(
    (ref) => ref.mime.startsWith("image/") && ref.assetId,
  );
  if (!source?.assetId || !sheet.assetId)
    throw Error("需求表与产品参考图需要归档原件。");
  const referenceAssetIds = references.flatMap((ref) =>
    ref.assetId && ref.mime.startsWith("image/") ? [ref.assetId] : [],
  );
  const parsed = await executeCapabilityComposition(
    host,
    {
      id: "commercial.brief",
      title: "解析需求与产品身份锁",
      mode: "pair",
      steps: [
        {
          stepId: "sheet",
          capabilityId: "visual.requirement-sheet-parse",
          dependsOn: [],
          allowPartialRetry: true,
          inputBindings: {
            rows: { kind: "initial", key: "rows" },
            sheetName: { kind: "initial", key: "sheetName" },
          },
        },
        {
          stepId: "identity",
          capabilityId: "visual.product-identity-guard",
          dependsOn: ["sheet"],
          allowPartialRetry: true,
          inputBindings: {
            productName: { kind: "literal", value: "所附产品" },
            category: { kind: "literal", value: "以实物为准" },
            confirmedViews: { kind: "literal", value: [] },
            mandatorySpecs: {
              kind: "step_output",
              stepId: "sheet",
              field: "mandatoryProductSpecs",
            },
            referenceAssetIds: { kind: "initial", key: "referenceAssetIds" },
          },
        },
      ],
    },
    {
      rows: rows.map((row) =>
        row.map(
          (cell) => sanitizeExternalContextPayload("需求表", cell).cleanText,
        ),
      ),
      sheetName: sheet.name,
      referenceAssetIds,
    },
    context,
  );
  const plan = parsed.stepOutputs.sheet as CommercialRequirementPlan;
  const identity = parsed.stepOutputs.identity as GuardedProductIdentityBrief;
  const first = plan.shots[0];
  if (!first) throw Error("需求表缺少要制作的画面。");
  const layout = createVisualLayoutDraft(sheet.assetId, first.title);
  const heroLayout = {
    ...layout,
    outputSpec: {
      ...layout.outputSpec,
      width: first.width,
      height: first.height,
      ratio: first.aspectRatio,
    },
  };
  const modules = plan.shots
    .filter((shot) => ["a_plus", "continuous_a_plus"].includes(shot.pageType))
    .map((shot) => ({
      moduleId: "shot-" + shot.shotIndex,
      title: shot.title,
      headline: shot.headline || shot.title,
      subhead: shot.subhead,
      sellingPoint:
        shot.sellingPoints.join("、") || shot.visualBrief || shot.title,
      width: shot.width,
      height: shot.height,
    }));
  const output = await executeCapabilityComposition(
    host,
    {
      id: "commercial.layout",
      title: "编译首图构图与连续母画布",
      mode: "workflow",
      steps: [
        {
          stepId: "hero",
          capabilityId: "visual.svg-composition-control",
          directInput: { kind: "initial", key: "layout" },
          dependsOn: [],
          allowPartialRetry: true,
          inputBindings: {},
        },
        ...(modules.length >= 2
          ? [
              {
                stepId: "master",
                capabilityId: "visual.continuous-aplus-plan",
                directInput: { kind: "initial" as const, key: "master" },
                dependsOn: ["hero"],
                allowPartialRetry: true,
                inputBindings: {},
              },
            ]
          : []),
      ],
    },
    {
      layout: heroLayout,
      master: {
        canvasId: sheet.assetId,
        title: sheet.name,
        continuityMode: "spatial",
        productName: identity.productName,
        backgroundAssetRef: "layout-background",
        subjectAssetRef: source.assetId,
        modules,
      },
    },
    context,
  );
  const guides: Guide[] = [
    {
      title: "首图构图示意",
      svg: output.stepOutputs.hero as string,
      width: first.width,
      height: first.height,
      prompt: first.visualBrief || first.title,
    },
  ];
  const master = output.stepOutputs.master as
    MasterCanvasDeliverablePackage | undefined;
  if (master)
    guides.push(
      {
        title: "连续 A+ 母画布构图",
        svg: master.masterSvgGuide,
        width: master.totalWidth,
        height: master.totalHeight,
        slices: master.modules.map(({ title, y, width, height }) => ({
          title,
          y,
          width,
          height,
        })),
        productAssetIds: referenceAssetIds,
        prompt: [
          ...identity.hardAcceptanceConstraints,
          ...master.sharedVisualSystem.continuityRules,
          ...master.modules.map((mod) => mod.imagePrompt),
        ].join("\n"),
      },
      ...master.modules.map((mod) => ({
        title: mod.title + " · 切片构图",
        svg: mod.svgGuide,
        width: mod.width,
        height: mod.height,
        prompt: mod.imagePrompt,
      })),
    );
  const archived: CommercialGuide[] = [];
  for (const guide of guides) archived.push(await archive(guide));
  return {
    guides: archived,
    instructions: [
      ...identity.hardAcceptanceConstraints,
      "首图构图：" +
        first.title +
        "，" +
        first.aspectRatio +
        "，主体位于中央，保留可编辑文案空间。",
      ...(master
        ? [
            ...master.sharedVisualSystem.continuityRules,
            "连续 A+ 成品母图尺寸 " +
              master.totalWidth +
              "×" +
              master.totalHeight +
              "。使用对应母画布构图节点提交供应商生成，成品回写后自动裁切归档。",
          ]
        : []),
    ].join("\n"),
  };
}

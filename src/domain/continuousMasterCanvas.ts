import { z } from "zod";
import {
  layeredArtboardSchema,
  type EditableTextLayer,
  type LayeredArtboard,
} from "./layeredSceneModel.ts";

export const CONTINUITY_MODES = ["tonal", "spatial", "seamless"] as const;
export type ContinuityMode = (typeof CONTINUITY_MODES)[number];

export const LIGHTWEIGHT_WORKSPACE_KINDS = [
  "ecommerce_design",
  "creative_exploration",
  "video_production",
  "ui_design",
  "personal_knowledge",
] as const;
export type LightweightWorkspaceKind =
  (typeof LIGHTWEIGHT_WORKSPACE_KINDS)[number];

export interface LightweightWorkspacePreset {
  readonly kind: LightweightWorkspaceKind;
  readonly label: string;
  readonly defaultCreativeMode: "smart" | "follow_aesthetic" | "fresh_creative";
  readonly recommendedCapabilities: readonly string[];
  readonly memoryScope: "workspace" | "project";
}

export const LIGHTWEIGHT_WORKSPACE_PRESETS: Readonly<
  Record<LightweightWorkspaceKind, LightweightWorkspacePreset>
> = {
  ecommerce_design: {
    kind: "ecommerce_design",
    label: "电商设计",
    defaultCreativeMode: "follow_aesthetic",
    recommendedCapabilities: [
      "visual.requirement-sheet-parse",
      "visual.product-identity-guard",
      "visual.ecommerce-hero-detail",
      "visual.continuous-aplus-plan",
    ],
    memoryScope: "workspace",
  },
  creative_exploration: {
    kind: "creative_exploration",
    label: "创意探索",
    defaultCreativeMode: "fresh_creative",
    recommendedCapabilities: [
      "visual.aesthetic-distill",
      "visual.svg-composition-control",
      "visual.prompt-optimize",
    ],
    memoryScope: "project",
  },
  video_production: {
    kind: "video_production",
    label: "视频制作",
    defaultCreativeMode: "smart",
    recommendedCapabilities: [
      "visual.lighting-material-plan",
      "visual.multi-size-adapt",
    ],
    memoryScope: "workspace",
  },
  ui_design: {
    kind: "ui_design",
    label: "UI 设计",
    defaultCreativeMode: "follow_aesthetic",
    recommendedCapabilities: [
      "visual.poster-typography",
      "visual.brand-adaptation",
    ],
    memoryScope: "workspace",
  },
  personal_knowledge: {
    kind: "personal_knowledge",
    label: "个人知识",
    defaultCreativeMode: "smart",
    recommendedCapabilities: [
      "visual.aesthetic-distill",
      "visual.reference-reverse-prompt",
    ],
    memoryScope: "workspace",
  },
};

export function resolveLightweightWorkspacePreset(
  kind: LightweightWorkspaceKind,
): LightweightWorkspacePreset {
  return LIGHTWEIGHT_WORKSPACE_PRESETS[kind];
}

export const masterModuleInputSchema = z.strictObject({
  moduleId: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  headline: z.string().trim().min(1).max(200),
  subhead: z.string().trim().max(240).default(""),
  sellingPoint: z.string().trim().min(1).max(300),
  width: z.number().int().min(320).max(4096).default(1464),
  height: z.number().int().min(200).max(4096).default(600),
  subjectAnchorX: z.number().finite().min(0.1).max(0.9).default(0.5),
});
export type MasterModuleInput = z.infer<typeof masterModuleInputSchema>;

export const continuousMasterCanvasInputSchema = z.strictObject({
  canvasId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(160),
  continuityMode: z.enum(CONTINUITY_MODES),
  aspectPreset: z
    .enum(["21:9", "amazon_aplus", "custom"])
    .default("amazon_aplus"),
  productName: z.string().trim().min(1).max(160),
  backgroundAssetRef: z.string().trim().min(1).max(160),
  subjectAssetRef: z.string().trim().min(1).max(160),
  paletteHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#1D1D20"),
  textColorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#F4F5F7"),
  keyLightDirection: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .default("左上方 45 度柔光主光"),
  horizonYRatio: z.number().finite().min(0.1).max(0.9).default(0.62),
  seamOverlapPx: z.number().int().min(0).max(240).default(48),
  platformAllowsGapless: z.boolean().default(false),
  modules: z.array(masterModuleInputSchema).min(2).max(12),
});
export type ContinuousMasterCanvasInput = z.infer<
  typeof continuousMasterCanvasInputSchema
>;

export interface MasterCanvasModuleSlice {
  readonly moduleId: string;
  readonly index: number;
  readonly title: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly overlapTopPx: number;
  readonly overlapBottomPx: number;
  readonly svgGuide: string;
  readonly imagePrompt: string;
  readonly editableTextLayers: EditableTextLayer[];
  readonly edgeContinuityChecks: string[];
}

export interface MasterCanvasDeliverablePackage {
  readonly canvasId: string;
  readonly continuityMode: ContinuityMode;
  readonly totalWidth: number;
  readonly totalHeight: number;
  readonly aspectLabel: string;
  readonly sharedVisualSystem: {
    readonly keyLightDirection: string;
    readonly horizonYRatio: number;
    readonly paletteHex: string;
    readonly textColorHex: string;
    readonly continuityRules: string[];
  };
  readonly masterArtboard: LayeredArtboard;
  readonly masterSvgGuide: string;
  readonly modules: MasterCanvasModuleSlice[];
  readonly platformBoundaryNotice: string;
}

function xmlAttribute(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function buildModuleSvgGuide(
  mod: MasterModuleInput,
  index: number,
  paletteHex: string,
  horizonYRatio: number,
): string {
  const subjW = Math.round(mod.width * 0.34);
  const subjH = Math.round(mod.height * 0.68);
  const subjX = Math.max(
    16,
    Math.min(
      mod.width - subjW - 16,
      Math.round(mod.width * mod.subjectAnchorX - subjW / 2),
    ),
  );
  const subjY = Math.round((mod.height - subjH) / 2);
  const horizonY = Math.round(mod.height * horizonYRatio);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${mod.width} ${mod.height}" width="${mod.width}" height="${mod.height}" data-module-id="${xmlAttribute(mod.moduleId)}" data-slice-index="${index}">`,
    `  <rect x="0" y="0" width="${mod.width}" height="${mod.height}" fill="${paletteHex}" fill-opacity="0.16" />`,
    `  <line x1="0" y1="${horizonY}" x2="${mod.width}" y2="${horizonY}" stroke="#7fd6b2" stroke-dasharray="6 4" stroke-width="2" />`,
    `  <rect x="${subjX}" y="${subjY}" width="${subjW}" height="${subjH}" rx="10" fill="#21a673" fill-opacity="0.18" stroke="#21a673" stroke-width="2" />`,
    `</svg>`,
  ].join("\n");
}

function continuityRulesForMode(
  mode: ContinuityMode,
  input: ContinuousMasterCanvasInput,
): string[] {
  const base = [
    `统一主光源：${input.keyLightDirection}`,
    `统一基调色板：${input.paletteHex} / 文字 ${input.textColorHex}`,
  ];
  if (mode === "tonal") {
    return [...base, "调性连续：跨模块保持相同色温、对比度与材质反射质感"];
  }
  if (mode === "spatial") {
    return [
      ...base,
      `空间连续：共享透视地平线比例 ${input.horizonYRatio} 与连续环境纵深`,
    ];
  }
  return [
    ...base,
    `无缝连续：共享母画布坐标、视点与背景动线，相邻模块预留 ${input.seamOverlapPx}px 重叠过渡带`,
  ];
}

function buildModulePrompt(
  mod: MasterModuleInput,
  input: ContinuousMasterCanvasInput,
  index: number,
  total: number,
): string {
  const modeNote =
    input.continuityMode === "seamless"
      ? `无缝连续母画布第 ${index + 1}/${total} 段，上下边缘预留 ${input.seamOverlapPx}px 自然延续过渡区`
      : input.continuityMode === "spatial"
        ? `连续空间叙事第 ${index + 1}/${total} 幕，沿用同一地面透视线与背景空间`
        : `统一调性系列第 ${index + 1}/${total} 屏`;
  return `${input.productName}，${mod.title}，展示卖点「${mod.sellingPoint}」。${modeNote}；光源保持${input.keyLightDirection}；商业影棚真实质感，文字留白区保持干净不烤入文字。`;
}

/**
 * Plans a continuous A+ master canvas first (visual system, shared scene, master artboard,
 * and global SVG guide), then slices individual deliverable modules with edge continuity checks.
 */
export function planContinuousMasterCanvas(
  rawInput: ContinuousMasterCanvasInput,
): MasterCanvasDeliverablePackage {
  const input = continuousMasterCanvasInputSchema.parse(rawInput);
  const firstMod = input.modules[0];
  const totalWidth =
    input.aspectPreset === "21:9"
      ? Math.max(firstMod.width, 2520)
      : Math.max(...input.modules.map((m) => m.width));
  const overlap = input.continuityMode === "seamless" ? input.seamOverlapPx : 0;

  let cursorY = 0;
  const slices: MasterCanvasModuleSlice[] = [];
  const textLayers: EditableTextLayer[] = [];

  for (let i = 0; i < input.modules.length; i += 1) {
    const mod = input.modules[i];
    const width = input.aspectPreset === "21:9" ? totalWidth : mod.width;
    const height =
      input.aspectPreset === "21:9"
        ? Math.round((totalWidth * 9) / 21)
        : mod.height;
    const overlapTopPx = i > 0 ? overlap : 0;
    const overlapBottomPx = i < input.modules.length - 1 ? overlap : 0;
    slices.push({
      moduleId: mod.moduleId,
      index: i + 1,
      title: mod.title,
      x: 0,
      y: cursorY,
      width,
      height,
      overlapTopPx,
      overlapBottomPx,
      svgGuide: buildModuleSvgGuide(
        { ...mod, width, height },
        i + 1,
        input.paletteHex,
        input.horizonYRatio,
      ),
      imagePrompt: buildModulePrompt(mod, input, i, input.modules.length),
      editableTextLayers: [],
      edgeContinuityChecks: [
        ...(i > 0
          ? [
              `检查与上模块 ${input.modules[i - 1].moduleId} 边缘色温、光影与地平线无缝衔接`,
            ]
          : []),
        `核验 ${mod.width}×${mod.height} 尺寸比例及产品主体真实比例一致`,
      ],
    });
    cursorY += height;
  }

  const totalHeight = Math.max(1, cursorY);
  const hydratedSlices = slices.map((slice) => {
    const mod = input.modules[slice.index - 1];
    const headlineLayer: EditableTextLayer = {
      id: `${mod.moduleId}_headline`,
      kind: "EditableText",
      frame: {
        x: 0.06,
        y: Number(((slice.y + slice.height * 0.14) / totalHeight).toFixed(4)),
        width: 0.42,
        height: Number(((slice.height * 0.18) / totalHeight).toFixed(4)),
      },
      locked: false,
      visible: true,
      opacity: 1,
      text: mod.headline,
      role: "brand_copy",
      typography: {
        fontFamily: "Noto Sans SC",
        fontSize: 36,
        fontWeight: 700,
        lineHeight: 1.3,
        letterSpacing: 0,
        align: "left",
        color: input.textColorHex,
      },
    };
    textLayers.push(headlineLayer);
    return { ...slice, editableTextLayers: [headlineLayer] };
  });

  const masterArtboard = layeredArtboardSchema.parse({
    id: input.canvasId,
    width: totalWidth,
    height: totalHeight,
    layers: [
      {
        id: `${input.canvasId}_bg`,
        kind: "Background",
        assetRef: input.backgroundAssetRef,
        frame: { x: 0, y: 0, width: 1, height: 1 },
        locked: true,
        visible: true,
        opacity: 1,
      },
      {
        id: `${input.canvasId}_subject`,
        kind: "SubjectForeground",
        assetRef: input.subjectAssetRef,
        frame: { x: 0.25, y: 0.12, width: 0.5, height: 0.76 },
        locked: false,
        visible: true,
        opacity: 1,
      },
      ...textLayers,
    ],
    workflowAttachments: [],
  });

  const masterSvgGuide = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" data-master-canvas="${xmlAttribute(input.canvasId)}" data-continuity="${input.continuityMode}">`,
    ...hydratedSlices.map(
      (s) =>
        `  <g id="slice-${xmlAttribute(s.moduleId)}" transform="translate(0,${s.y})">${s.svgGuide}\n    <rect width="${s.width}" height="${s.height}" fill="none" stroke="#3e3e44" stroke-width="2" />\n  </g>`,
    ),
    `</svg>`,
  ].join("\n");

  return {
    canvasId: input.canvasId,
    continuityMode: input.continuityMode,
    totalWidth,
    totalHeight,
    aspectLabel:
      input.aspectPreset === "21:9"
        ? "21:9 超宽母画布"
        : `${totalWidth}×${totalHeight}`,
    sharedVisualSystem: {
      keyLightDirection: input.keyLightDirection,
      horizonYRatio: input.horizonYRatio,
      paletteHex: input.paletteHex,
      textColorHex: input.textColorHex,
      continuityRules: continuityRulesForMode(input.continuityMode, input),
    },
    masterArtboard,
    masterSvgGuide,
    modules: hydratedSlices,
    platformBoundaryNotice: input.platformAllowsGapless
      ? "目标平台支持连续拼贴展示，仍须按相邻边缘重叠带做衔接复核。"
      : "目标平台模块间可能存在固有间距或裁切，已按安全重排输出而非承诺绝对无隙。",
  };
}

/**
 * Reflows module slices and typography zones for a narrower viewport (e.g. mobile 600px
 * or 390px) without stretching or distorting product geometry.
 */
export function reflowMasterCanvasForViewport(
  pkg: MasterCanvasDeliverablePackage,
  targetWidth: number,
): MasterCanvasDeliverablePackage {
  const clampedWidth = Math.max(320, Math.round(targetWidth));
  const isCompact = clampedWidth < 768;
  let cursorY = 0;
  const reflowedModules: MasterCanvasModuleSlice[] = [];

  for (const mod of pkg.modules) {
    const scale = clampedWidth / mod.width;
    const height = isCompact
      ? Math.max(Math.round(mod.height * scale * 1.35), 420)
      : Math.round(mod.height * scale);
    reflowedModules.push({
      ...mod,
      x: 0,
      y: cursorY,
      width: clampedWidth,
      height,
      editableTextLayers: mod.editableTextLayers.map((layer) => ({
        ...layer,
        frame: isCompact
          ? {
              x: 0.08,
              y: layer.frame.y,
              width: 0.84,
              height: Math.max(layer.frame.height, 0.08),
            }
          : layer.frame,
        typography: {
          ...layer.typography,
          fontSize: isCompact
            ? Math.max(20, Math.round(layer.typography.fontSize * 0.72))
            : layer.typography.fontSize,
        },
      })),
      edgeContinuityChecks: [
        ...mod.edgeContinuityChecks,
        `已按 ${clampedWidth}px 视口重新排版文字与留白，未做比例拉伸裁切`,
      ],
    });
    cursorY += height;
  }

  return {
    ...pkg,
    totalWidth: clampedWidth,
    totalHeight: Math.max(1, cursorY),
    modules: reflowedModules,
  };
}

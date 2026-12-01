import { z } from "zod";
import {
  PRODUCT_VIEW_ANGLES,
  type ProductViewAngle,
} from "../../packages/creation-contracts/index.ts";

export const COMMERCIAL_PAGE_TYPES = [
  "hero",
  "feature_main",
  "detail_closeup",
  "lifestyle_scene",
  "comparison",
  "brand_kv",
  "a_plus",
  "continuous_a_plus",
] as const;
export type CommercialPageType = (typeof COMMERCIAL_PAGE_TYPES)[number];

export const commercialPlannedShotSchema = z.strictObject({
  shotIndex: z.number().int().min(1),
  pageType: z.enum(COMMERCIAL_PAGE_TYPES),
  title: z.string().trim().min(1).max(160),
  headline: z.string().trim().max(200).default(""),
  subhead: z.string().trim().max(240).default(""),
  sellingPoints: z.array(z.string().trim().min(1).max(200)).max(16),
  mandatorySpecs: z.array(z.string().trim().min(1).max(200)).max(24),
  marketLanguage: z.string().trim().min(1).max(40).default("zh-CN"),
  aspectRatio: z.string().trim().min(3).max(16).default("1:1"),
  width: z.number().int().positive().max(8192).default(1200),
  height: z.number().int().positive().max(8192).default(1200),
  quantity: z.number().int().min(1).max(16).default(1),
  visualBrief: z.string().trim().max(1000).default(""),
});
export type CommercialPlannedShot = z.infer<typeof commercialPlannedShotSchema>;

export interface CommercialRequirementPlan {
  readonly sheetName: string;
  readonly marketLanguage: string;
  readonly totalRequestedImages: number;
  readonly narrativeSequence: CommercialPageType[];
  readonly mandatoryProductSpecs: string[];
  readonly shots: CommercialPlannedShot[];
}

const PAGE_TYPE_ALIASES: ReadonlyArray<[RegExp, CommercialPageType]> = [
  [/连续\s*a\+|continuous[\s_-]*a\+/i, "continuous_a_plus"],
  [/a\+|详情模块/i, "a_plus"],
  [/首图|主图一|hero/i, "hero"],
  [/功能主图|核心卖点|feature/i, "feature_main"],
  [/细节|特写|拆解|detail|closeup/i, "detail_closeup"],
  [/场景|应用|lifestyle|scene/i, "lifestyle_scene"],
  [/对比|comparison|vs/i, "comparison"],
  [/kv|海报|品牌/i, "brand_kv"],
];

function classifyPageType(raw: string): CommercialPageType {
  for (const [pattern, type] of PAGE_TYPE_ALIASES) {
    if (pattern.test(raw)) return type;
  }
  return "feature_main";
}

function parseDimensions(raw: string): {
  aspectRatio: string;
  width: number;
  height: number;
} {
  const pixelMatch = /(\d{3,4})\s*[*×xX]\s*(\d{3,4})/.exec(raw);
  if (pixelMatch) {
    const width = Math.min(8192, Math.max(200, Number(pixelMatch[1])));
    const height = Math.min(8192, Math.max(200, Number(pixelMatch[2])));
    return { aspectRatio: `${width}:${height}`, width, height };
  }
  const ratioMatch = /(\d+)\s*:\s*(\d+)/.exec(raw);
  if (ratioMatch) {
    const rw = Number(ratioMatch[1]);
    const rh = Number(ratioMatch[2]);
    if (rw === 21 && rh === 9) {
      return { aspectRatio: "21:9", width: 2520, height: 1080 };
    }
    if (rw === 16 && rh === 9) {
      return { aspectRatio: "16:9", width: 1920, height: 1080 };
    }
    if (rw === 3 && rh === 4) {
      return { aspectRatio: "3:4", width: 1200, height: 1600 };
    }
    return { aspectRatio: `${rw}:${rh}`, width: 1200, height: 1200 };
  }
  return { aspectRatio: "1:1", width: 1200, height: 1200 };
}

function splitListField(raw: string): string[] {
  return raw
    .split(/[;；\n|]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

type ColumnKey =
  | "pageType"
  | "title"
  | "headline"
  | "subhead"
  | "sellingPoints"
  | "mandatorySpecs"
  | "marketLanguage"
  | "size"
  | "quantity"
  | "visualBrief";

const HEADER_RULES: ReadonlyArray<[RegExp, ColumnKey]> = [
  [/页面类型|图片类型|类型|page\s*type|type/i, "pageType"],
  [/副标题|子文案|subhead|subtitle/i, "subhead"],
  [/主标题|标题|headline|title/i, "headline"],
  [/名称|主题|画面名称|shot/i, "title"],
  [/卖点|核心卖点|selling\s*points?|benefits?/i, "sellingPoints"],
  [/参数|产品参数|规格|specs?|parameters?/i, "mandatorySpecs"],
  [/语言|市场|language|market|locale/i, "marketLanguage"],
  [/尺寸|比例|画幅|size|dimensions?|ratio/i, "size"],
  [/数量|张数|count|qty|quantity/i, "quantity"],
  [/需求|要求|描述|构图|brief|notes?|prompt/i, "visualBrief"],
];

function mapHeaders(headerRow: readonly string[]): Map<number, ColumnKey> {
  const mapping = new Map<number, ColumnKey>();
  headerRow.forEach((cell, idx) => {
    const trimmed = cell.trim();
    if (!trimmed) return;
    for (const [pattern, key] of HEADER_RULES) {
      if (pattern.test(trimmed)) {
        mapping.set(idx, key);
        break;
      }
    }
  });
  return mapping;
}

function rowToShot(
  row: readonly string[],
  headers: ReadonlyMap<number, ColumnKey>,
  shotIndex: number,
): CommercialPlannedShot {
  const fields: Partial<Record<ColumnKey, string>> = {};
  row.forEach((cell, idx) => {
    const key = headers.get(idx);
    if (key && cell.trim()) fields[key] = cell.trim();
  });
  const typeText = fields.pageType ?? fields.title ?? "功能主图";
  const pageType = classifyPageType(typeText);
  const dims = parseDimensions(fields.size ?? "1:1");
  const qty = Number.parseInt(fields.quantity ?? "1", 10);
  const quantity = Number.isFinite(qty) && qty >= 1 ? Math.min(16, qty) : 1;
  return commercialPlannedShotSchema.parse({
    shotIndex,
    pageType,
    title: fields.title ?? fields.headline ?? `${typeText} #${shotIndex}`,
    headline: fields.headline ?? "",
    subhead: fields.subhead ?? "",
    sellingPoints: splitListField(fields.sellingPoints ?? ""),
    mandatorySpecs: splitListField(fields.mandatorySpecs ?? ""),
    marketLanguage: fields.marketLanguage ?? "zh-CN",
    aspectRatio: dims.aspectRatio,
    width: dims.width,
    height: dims.height,
    quantity,
    visualBrief: fields.visualBrief ?? "",
  });
}

/**
 * Parses CSV or XLSX table rows into a structured commercial visual narrative plan,
 * retaining mandatory product specifications as hard verification constraints.
 */
export function parseCommercialRequirementRows(
  rawRows: readonly (readonly string[])[],
  sheetName = "requirements",
): CommercialRequirementPlan {
  const nonEmpty = rawRows
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some(Boolean));
  if (nonEmpty.length === 0) {
    throw new Error("需求表没有任何可解析的有效行。");
  }

  const headerMap = mapHeaders(nonEmpty[0]);
  const dataRows = headerMap.size >= 2 ? nonEmpty.slice(1) : nonEmpty;
  if (headerMap.size < 2) {
    headerMap.clear();
    headerMap.set(0, "pageType");
    if (nonEmpty[0].length > 1) headerMap.set(1, "headline");
    if (nonEmpty[0].length > 2) headerMap.set(2, "sellingPoints");
    if (nonEmpty[0].length > 3) headerMap.set(3, "mandatorySpecs");
  }

  const shots = dataRows.map((row, idx) => rowToShot(row, headerMap, idx + 1));
  const specsSet = new Set<string>();
  for (const shot of shots) {
    for (const spec of shot.mandatorySpecs) specsSet.add(spec);
  }

  return {
    sheetName,
    marketLanguage: shots[0]?.marketLanguage ?? "zh-CN",
    totalRequestedImages: shots.reduce((sum, s) => sum + s.quantity, 0),
    narrativeSequence: shots.map((s) => s.pageType),
    mandatoryProductSpecs: [...specsSet],
    shots,
  };
}

export interface GuardedProductIdentityBrief {
  readonly productName: string;
  readonly category: string;
  readonly confirmedViewAngles: ProductViewAngle[];
  readonly unknownViewpoints: ProductViewAngle[];
  readonly singleImageMode: boolean;
  readonly referenceAssetIds: string[];
  readonly mandatorySpecs: string[];
  readonly hardAcceptanceConstraints: string[];
}

/**
 * Builds a strict product identity lock from confirmed views and specs.
 * When only a single product image is available, unseen viewpoints are explicitly marked
 * unknown and locked against model hallucination or competitor structure transfer.
 */
export function buildGuardedProductIdentityBrief(input: {
  readonly productName: string;
  readonly category: string;
  readonly confirmedViews: readonly ProductViewAngle[];
  readonly mandatorySpecs: readonly string[];
  readonly referenceAssetIds: readonly string[];
}): GuardedProductIdentityBrief {
  const confirmed = [...new Set(input.confirmedViews)];
  const unknownViewpoints = PRODUCT_VIEW_ANGLES.filter(
    (angle) =>
      angle !== "canonical" && angle !== "in_use" && !confirmed.includes(angle),
  );
  const singleImageMode = new Set(input.referenceAssetIds).size === 1;
  const hardAcceptanceConstraints = [
    `产品名称与品类锁定：${input.productName}（${input.category}）`,
    ...input.mandatorySpecs.map((spec) => `强制参数核验：${spec}`),
    ...(unknownViewpoints.length > 0
      ? [
          `未知视角禁编造锁：未提供 ${unknownViewpoints.join("、")} 视角实拍，严禁编造未确认的开孔、接口、按键或背部丝印。`,
        ]
      : []),
    "审美与产品身份严格隔离：禁止将审美参考图中的其他产品结构、Logo 或尺寸比例迁移到当前产品。",
  ];

  return {
    productName: input.productName.trim(),
    category: input.category.trim(),
    confirmedViewAngles: confirmed,
    unknownViewpoints,
    singleImageMode,
    referenceAssetIds: [...new Set(input.referenceAssetIds)],
    mandatorySpecs: [...input.mandatorySpecs],
    hardAcceptanceConstraints,
  };
}

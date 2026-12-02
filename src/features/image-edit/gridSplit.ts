import type { EditCrop } from "../../domain/imageEdit.ts";
import { cropImage } from "./imageProcessing.ts";

export const DEFAULT_MAX_GRID_CELLS = 64;

export interface GridMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface GridGutter {
  x: number;
  y: number;
}

export type GridOuterMarginInput = number | Partial<GridMargin>;
export type GridGutterInput = number | Partial<GridGutter>;
export type GridSplitRectangle = Pick<EditCrop, "x" | "y" | "width" | "height">;

export interface GridSplitLineage {
  /** Upstream grid sheet asset identifier when provided. */
  derivedFrom?: string;
  /** Explicit alias kept alongside `derivedFrom` for callers using asset IDs. */
  derivedFromAssetId?: string;
  /** 1-based `#1..#N` index in row-major order. */
  gridIndex: number;
  /** Formatted slice marker (`#1`..`#N`). */
  label: `#${number}`;
  gridShape: {
    rows: number;
    cols: number;
    total: number;
  };
}

export interface GridSplitInput {
  width: number;
  height: number;
  rows: number;
  cols: number;
  /** Outer margin to trim from edges before slicing (non-negative integers). */
  outerMarginPx?: GridOuterMarginInput;
  /** Divider/gutter thickness trimmed between neighboring cells (non-negative integers). */
  gutterPx?: GridGutterInput;
  /** Optional asset ID of the source grid sheet for lineage tracking. */
  derivedFromAssetId?: string;
  /** Optional upper guard on `rows * cols` (defaults to 64). */
  maxCells?: number;
  /** Optional rectangles in source pixels, keyed by 1-based cell index. */
  adjustments?: Readonly<Partial<Record<number, GridSplitRectangle>>>;
}

export interface GridSplitCell {
  index: number;
  row: number;
  col: number;
  label: `#${number}`;
  crop: EditCrop;
  lineage: GridSplitLineage;
}

export interface GridSplitPlan {
  sourceWidth: number;
  sourceHeight: number;
  rows: number;
  cols: number;
  total: number;
  margin: GridMargin;
  gutter: GridGutter;
  cells: GridSplitCell[];
}

export type GridSplitImageOptions = Omit<GridSplitInput, "width" | "height">;

export interface GridSplitCanvasSlice extends GridSplitCell {
  canvas: HTMLCanvasElement;
}

export interface GridSplitImageResult extends GridSplitPlan {
  slices: GridSplitCanvasSlice[];
}

function assertPositiveInt(value: number, label: string): number {
  if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} 必须为大于 0 的整数。`);
  }
  return value;
}

function assertNonNegativeInt(value: number, label: string): number {
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new Error(`${label} 必须为大于或等于 0 的整数。`);
  }
  return value;
}

function normalizeMargin(input?: GridOuterMarginInput): GridMargin {
  if (input === undefined) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  if (typeof input === "number") {
    const px = assertNonNegativeInt(input, "外边距 outerMarginPx");
    return { top: px, right: px, bottom: px, left: px };
  }
  if (typeof input !== "object" || input === null) {
    throw new Error("外边距 outerMarginPx 格式无效。");
  }
  return {
    top: assertNonNegativeInt(input.top ?? 0, "外边距 outerMarginPx.top"),
    right: assertNonNegativeInt(input.right ?? 0, "外边距 outerMarginPx.right"),
    bottom: assertNonNegativeInt(
      input.bottom ?? 0,
      "外边距 outerMarginPx.bottom",
    ),
    left: assertNonNegativeInt(input.left ?? 0, "外边距 outerMarginPx.left"),
  };
}

function normalizeGutter(input?: GridGutterInput): GridGutter {
  if (input === undefined) {
    return { x: 0, y: 0 };
  }
  if (typeof input === "number") {
    const px = assertNonNegativeInt(input, "分割线宽度 gutterPx");
    return { x: px, y: px };
  }
  if (typeof input !== "object" || input === null) {
    throw new Error("分割线宽度 gutterPx 格式无效。");
  }
  return {
    x: assertNonNegativeInt(input.x ?? 0, "分割线宽度 gutterPx.x"),
    y: assertNonNegativeInt(input.y ?? 0, "分割线宽度 gutterPx.y"),
  };
}

function normalizeDerivedFrom(value?: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error("derivedFromAssetId 必须为字符串。");
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("derivedFromAssetId 不能为空字符串。");
  }
  return trimmed;
}

interface AxisSegment {
  offset: number;
  size: number;
}

function computeAxisSegments(
  totalSpan: number,
  count: number,
  startMargin: number,
  endMargin: number,
  gutter: number,
  axisLabel: string,
): AxisSegment[] {
  const usable = totalSpan - startMargin - endMargin - gutter * (count - 1);
  if (usable < count) {
    throw new Error(
      `网格${axisLabel}可用像素不足：边框或分割线过宽，导致单格尺寸小于 1px。`,
    );
  }
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor((index * usable) / count);
    const end = Math.floor(((index + 1) * usable) / count);
    return {
      offset: startMargin + start + index * gutter,
      size: end - start,
    };
  });
}

/**
 * Computes deterministic, non-overlapping crop rectangles (`#1..#N`) and
 * asset lineage metadata for a rectangular grid sheet in pure math (no DOM).
 */
export function computeGridSplitCells(input: GridSplitInput): GridSplitPlan {
  if (!input || typeof input !== "object") {
    throw new Error("宫格切分输入参数缺失。");
  }
  const sourceWidth = assertPositiveInt(input.width, "图片宽度 width");
  const sourceHeight = assertPositiveInt(input.height, "图片高度 height");
  const rows = assertPositiveInt(input.rows, "行数 rows");
  const cols = assertPositiveInt(input.cols, "列数 cols");
  const maxCells = assertPositiveInt(
    input.maxCells ?? DEFAULT_MAX_GRID_CELLS,
    "最大切分格数 maxCells",
  );
  const total = rows * cols;
  if (total > maxCells) {
    throw new Error(`宫格总数 ${total} 超出单次切分上限 ${maxCells}。`);
  }

  const margin = normalizeMargin(input.outerMarginPx);
  const gutter = normalizeGutter(input.gutterPx);
  const derivedFrom = normalizeDerivedFrom(input.derivedFromAssetId);

  const colSegments = computeAxisSegments(
    sourceWidth,
    cols,
    margin.left,
    margin.right,
    gutter.x,
    "宽度",
  );
  const rowSegments = computeAxisSegments(
    sourceHeight,
    rows,
    margin.top,
    margin.bottom,
    gutter.y,
    "高度",
  );

  const cells: GridSplitCell[] = [];
  for (let row = 0; row < rows; row += 1) {
    const ySegment = rowSegments[row];
    for (let col = 0; col < cols; col += 1) {
      const xSegment = colSegments[col];
      const index = row * cols + col + 1;
      const label = `#${index}` as `#${number}`;
      cells.push({
        index,
        row,
        col,
        label,
        crop: {
          x: xSegment.offset,
          y: ySegment.offset,
          width: xSegment.size,
          height: ySegment.size,
          regionIds: [`grid-${index}`],
        },
        lineage: {
          ...(derivedFrom
            ? { derivedFrom, derivedFromAssetId: derivedFrom }
            : {}),
          gridIndex: index,
          label,
          gridShape: { rows, cols, total },
        },
      });
    }
  }

  if (input.adjustments) {
    applyAdjustments(cells, input.adjustments, sourceWidth, sourceHeight);
  }
  return {
    sourceWidth,
    sourceHeight,
    rows,
    cols,
    total,
    margin,
    gutter,
    cells,
  };
}

function applyAdjustments(
  cells: GridSplitCell[],
  adjustments: NonNullable<GridSplitInput["adjustments"]>,
  width: number,
  height: number,
) {
  for (const [key, rect] of Object.entries(adjustments)) {
    const cell = cells[Number(key) - 1];
    if (!cell || key !== String(cell.index) || !rect)
      throw new Error("切片编号无效。");
    const { x, y, width: w, height: h } = rect;
    if (
      ![x, y, w, h].every(Number.isSafeInteger) ||
      x < 0 ||
      y < 0 ||
      w < 1 ||
      h < 1 ||
      x + w > width ||
      y + h > height
    )
      throw new Error(
        `切片 ${cell.label} 的矩形必须在原图内，宽高至少 1 像素。`,
      );
    cell.crop = { x, y, width: w, height: h, regionIds: cell.crop.regionIds };
  }
  for (const [index, { crop: a, label }] of cells.entries()) {
    const overlap = cells
      .slice(index + 1)
      .find(
        ({ crop: b }) =>
          a.x < b.x + b.width &&
          b.x < a.x + a.width &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height,
      );
    if (overlap)
      throw new Error(`切片 ${label} 与 ${overlap.label} 重叠，请调整矩形。`);
  }
}

/**
 * Slices an in-memory HTMLCanvasElement grid sheet into `#1..#N` sub-canvases
 * reusing `cropImage`. Only intended for browser/renderer runtimes.
 */
export function splitGridImage(
  source: HTMLCanvasElement,
  options: GridSplitImageOptions,
): GridSplitImageResult {
  const plan = computeGridSplitCells({
    ...options,
    width: source.width,
    height: source.height,
  });
  return {
    ...plan,
    slices: plan.cells.map((cell) => ({
      ...cell,
      canvas: cropImage(
        source,
        cell.crop,
        Math.max(cell.crop.width, cell.crop.height),
      ),
    })),
  };
}

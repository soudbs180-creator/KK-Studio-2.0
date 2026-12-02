import type { CanvasCollectionItem } from "./canvasItems.ts";
import type { Point, ViewportRect } from "./canvasViewport.ts";

export interface CanvasConnection {
  id: string;
  source: string;
  target: string;
  /** Result edges describe provenance; reference edges consume model slots. */
  kind?: "reference" | "result";
  compareInput?: "A" | "B";
}

export function comparisonPortOffset(
  input?: CanvasConnection["compareInput"],
): number {
  return input === "A" ? 1 / 3 : input === "B" ? 2 / 3 : 1 / 2;
}
export const INITIAL_CONNECTIONS: CanvasConnection[] = [
  { id: "connector-video1", source: "image", target: "video1" },
  { id: "connector-video2", source: "image", target: "video2" },
];

export function isEmptyMediaCard(item: CanvasCollectionItem): boolean {
  return (
    item.kind !== "text" &&
    item.kind !== "file" &&
    !item.preview &&
    !item.assetId &&
    !item.result &&
    !item.plugin &&
    !item.comfyWorkflow &&
    !(item.generationStatus && item.generationIndex !== undefined)
  );
}

export function isEmptyImageCard(item: CanvasCollectionItem): boolean {
  return item.kind === "image" && isEmptyMediaCard(item);
}

/** Original Pen 03 media bodies; toolbar/editor belong to screen coordinates. */
export const CANVAS_MEDIA_METRICS = {
  empty: { width: 320, height: 180, top: 28, source: "l6JR4" },
  image: { width: 520, height: 220, top: 34, source: "PwdAj" },
  video: { width: 460, height: 220, top: 32, source: "ZrUy7" },
  audio: { width: 320, height: 112, top: 28, source: "QBdP4" },
  text: { width: 280, height: 156, top: 28, source: "xbkrQ" },
  file: { width: 280, height: 160, top: 28, source: "tbZIJ" },
} as const;

/** Visible card body, excluding labels, upload buttons and the optional composer. */
export function cardVisualBounds(item: CanvasCollectionItem): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (item.canvasPresentation?.width || item.canvasPresentation?.height) {
    const base = { ...item, canvasPresentation: undefined };
    const bounds = cardVisualBounds(base),
      layout = cardLayout(base);
    const sx = (item.canvasPresentation.width ?? layout.width) / layout.width;
    const sy =
      (item.canvasPresentation.height ?? layout.height) / layout.height;
    return {
      x: bounds.x * sx,
      y: bounds.y * sy,
      width: bounds.width * sx,
      height: bounds.height * sy,
    };
  }
  if (item.comfyWorkflow)
    return {
      x: 0,
      y: 0,
      width: 380,
      height: item.comfyWorkflow.parametersOpen ? 560 : 268,
    };
  if (item.plugin)
    return {
      x: 0,
      y: 0,
      width: item.plugin.width ?? 380,
      height: item.plugin.height ?? 300,
    };
  const metrics =
    CANVAS_MEDIA_METRICS[isEmptyMediaCard(item) ? "empty" : item.kind];
  return { x: 0, y: metrics.top, width: metrics.width, height: metrics.height };
}

export function cardLayout(item: CanvasCollectionItem): {
  width: number;
  height: number;
  left: number;
  collapsedHeight: number;
  anchor: Point;
} {
  if (item.canvasPresentation?.width || item.canvasPresentation?.height) {
    const base = cardLayout({ ...item, canvasPresentation: undefined });
    const width = item.canvasPresentation.width ?? base.width;
    const height = item.canvasPresentation.height ?? base.height;
    const sx = width / base.width,
      sy = height / base.height;
    return {
      width,
      height,
      left: base.left * sx,
      collapsedHeight: base.collapsedHeight * sy,
      anchor: { x: base.anchor.x * sx, y: base.anchor.y * sy },
    };
  }
  const visual = cardVisualBounds(item);
  const anchor = {
    x: visual.x + visual.width,
    y: visual.y + visual.height / 2,
  };
  if (item.comfyWorkflow)
    return {
      width: 380,
      height: visual.height,
      left: 0,
      collapsedHeight: visual.height,
      anchor,
    };
  if (item.plugin)
    return {
      width: visual.width,
      height: visual.height,
      left: 0,
      collapsedHeight: visual.height,
      anchor,
    };
  return {
    width: visual.width,
    height: visual.y + visual.height,
    left: 0,
    collapsedHeight: visual.y + visual.height,
    anchor,
  };
}

/** Screen-space editors never enlarge a selected node's world-space bounds. */
export function cardSelectionLayout(
  item: CanvasCollectionItem,
): ReturnType<typeof cardLayout> {
  return cardLayout(item);
}

function connectionBend(start: Point, end: Point): number {
  const distance = end.x - start.x;
  return distance > 0 ? distance * 0.45 : Math.max(48, -distance * 0.45);
}

export function connectionPath(start: Point, end: Point): string {
  const bend = connectionBend(start, end);
  return `M ${start.x} ${start.y} C ${start.x + bend} ${start.y}, ${end.x - bend} ${end.y}, ${end.x} ${end.y}`;
}

function connectionCurve(
  edge: CanvasConnection,
  nodes: Record<string, Point>,
  items: CanvasCollectionItem[] | Map<string, CanvasCollectionItem>,
) {
  const isMap = items instanceof Map;
  const a = isMap
    ? items.get(edge.source)
    : items.find((item) => item.id === edge.source);
  const b = isMap
    ? items.get(edge.target)
    : items.find((item) => item.id === edge.target);
  const from = nodes[edge.source];
  const to = nodes[edge.target];
  if (!a || !b || !from || !to) return null;
  const anchor = cardLayout(a).anchor;
  const target = cardVisualBounds(b);
  const start = { x: from.x + anchor.x, y: from.y + anchor.y };
  const end = {
    x: to.x + target.x,
    y:
      to.y + target.y + target.height * comparisonPortOffset(edge.compareInput),
  };
  const bend = connectionBend(start, end);
  return { start, end, bend };
}

export function connectionRenderBounds(
  edge: CanvasConnection,
  nodes: Record<string, Point>,
  items: Map<string, CanvasCollectionItem>,
): ViewportRect | null {
  const curve = connectionCurve(edge, nodes, items);
  if (!curve) return null;
  const { start, end, bend } = curve;
  const x = Math.min(start.x, end.x - bend, end.x);
  return {
    x,
    y: Math.min(start.y, end.y),
    width: Math.max(start.x, start.x + bend, end.x) - x,
    height: Math.abs(start.y - end.y),
  };
}

export function connectionGeometry(
  edge: CanvasConnection,
  nodes: Record<string, Point>,
  items: CanvasCollectionItem[] | Map<string, CanvasCollectionItem>,
): { path: string; start: Point; end: Point; midpoint: Point } | null {
  const curve = connectionCurve(edge, nodes, items);
  if (!curve) return null;
  const { start, end } = curve;
  return {
    start,
    end,
    midpoint: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    path: connectionPath(start, end),
  };
}

export function deleteConnection(
  edges: CanvasConnection[],
  id: string,
): CanvasConnection[] {
  return edges.filter((edge) => edge.id !== id);
}
export function restoreConnection(
  edges: CanvasConnection[],
  edge: CanvasConnection,
  items: CanvasCollectionItem[],
): CanvasConnection[] {
  const ids = new Set(items.map((item) => item.id));
  return !ids.has(edge.source) ||
    !ids.has(edge.target) ||
    edges.some((current) => current.id === edge.id)
    ? edges
    : [...edges, edge];
}

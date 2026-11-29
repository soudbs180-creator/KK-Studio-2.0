import type { CanvasCollectionItem } from "./canvasItems.ts";
import type { Point, ViewportRect } from "./canvasViewport.ts";
import { aspectRatioForDimensions } from "./mediaDimensions.ts";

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

function resultCardHeight(item: CanvasCollectionItem): number {
  const ratio = aspectRatioForDimensions(
    item.mediaWidth ?? 1,
    item.mediaHeight ?? 1,
  );
  // The 380px result body has a 1px border and no inner padding.
  return 2 + 378 / ratio;
}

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
  if (item.kind === "image" && item.result) {
    return {
      x: 0,
      y: 0,
      width: 380,
      height: resultCardHeight(item),
    };
  }
  if (
    item.result ||
    (item.generationStatus && item.generationIndex !== undefined) ||
    item.kind === "audio" ||
    item.kind === "text"
  )
    return { x: 0, y: 0, width: 380, height: 380 };
  /* Keep the label/upload slot outside this visual bound so connection
     endpoints land on the 400px Figma card rather than its controls. */
  if (item.kind === "image")
    return {
      x: 94,
      y: 58,
      width: 400,
      height:
        400 /
        aspectRatioForDimensions(item.mediaWidth ?? 1, item.mediaHeight ?? 1),
    };
  /* Both Figma video modules use a 16px label slot before the 208px body. */
  return { x: 0, y: 16, width: 370, height: 208 };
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
  if (item.referenceOnly)
    return {
      width: 590,
      height: visual.y + visual.height,
      left: 0,
      collapsedHeight: visual.y + visual.height,
      anchor,
    };
  if (
    item.result ||
    (item.generationStatus && item.generationIndex !== undefined)
  ) {
    const hasReferenceComposer = Boolean(
      item.result &&
      !item.referenceOnly &&
      (item.kind === "image" || item.kind === "video"),
    );
    return {
      width: hasReferenceComposer ? 652 : 380,
      height: hasReferenceComposer ? visual.height + 172 : visual.height,
      left: hasReferenceComposer ? (visual.width - 652) / 2 : 0,
      collapsedHeight: visual.height,
      anchor,
    };
  }
  if (item.kind === "audio" || item.kind === "text")
    return {
      width: 590,
      height: 627,
      left: -105,
      collapsedHeight: 380,
      anchor,
    };
  if (item.kind === "image")
    return {
      width: 590,
      height: visual.y + visual.height,
      left: 0,
      collapsedHeight: visual.y + visual.height,
      anchor,
    };
  return {
    width: 370,
    height: 224,
    left: 0,
    collapsedHeight: 224,
    anchor,
  };
}

/** Bounds used to reveal a selected node, including its optional editor. */
export function cardSelectionLayout(
  item: CanvasCollectionItem,
): ReturnType<typeof cardLayout> {
  if (item.canvasPresentation?.width || item.canvasPresentation?.height) {
    const baseItem = { ...item, canvasPresentation: undefined },
      base = cardLayout(baseItem),
      selection = cardSelectionLayout(baseItem);
    const sx = (item.canvasPresentation.width ?? base.width) / base.width,
      sy = (item.canvasPresentation.height ?? base.height) / base.height;
    return {
      width: selection.width * sx,
      height: selection.height * sy,
      collapsedHeight: selection.collapsedHeight * sy,
      left: selection.left * sx,
      anchor: { x: selection.anchor.x * sx, y: selection.anchor.y * sy },
    };
  }
  const layout = cardLayout(item);
  if (
    item.kind === "image" &&
    !item.comfyWorkflow &&
    !item.plugin &&
    !item.referenceOnly &&
    !item.result &&
    !(item.generationStatus && item.generationIndex !== undefined)
  ) {
    const visual = cardVisualBounds(item);
    return {
      ...layout,
      width: 652,
      height: visual.y + visual.height + 172,
      left: visual.x + (visual.width - 652) / 2,
    };
  }
  if (
    item.kind === "video" &&
    !item.plugin &&
    !item.referenceOnly &&
    !item.result &&
    !(item.generationStatus && item.generationIndex !== undefined)
  ) {
    // Reserve the shared 652×156 editor plus its 16px media gap.
    return { ...layout, width: 652, height: 396, left: -141 };
  }
  return layout;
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

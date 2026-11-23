import type {
  ViewportRect,
  ViewTransform,
} from "../../domain/canvasViewport.ts";

export interface CanvasRenderEntry {
  id: string;
  bounds?: ViewportRect | null;
}

const OVERSCAN_CSS_PX = 160;

function finiteRect(rect: ViewportRect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    Number.isFinite(rect.x + rect.width) &&
    Number.isFinite(rect.y + rect.height) &&
    rect.width >= 0 &&
    rect.height >= 0
  );
}

/** Selects from ordered world-space bounds using a logical CSS-pixel viewport. */
export function computeCanvasRenderVisibility({
  transform,
  viewport,
  nodes,
  edges,
  pinnedNodeIds,
  pinnedEdgeIds,
}: {
  transform: ViewTransform;
  viewport: ViewportRect | null;
  nodes: readonly CanvasRenderEntry[];
  edges: readonly CanvasRenderEntry[];
  pinnedNodeIds?: ReadonlySet<string>;
  pinnedEdgeIds?: ReadonlySet<string>;
}): {
  visibleNodeIds: ReadonlySet<string>;
  visibleEdgeIds: ReadonlySet<string>;
} {
  const { x, y, scale } = transform;
  if (
    !viewport ||
    !finiteRect(viewport) ||
    viewport.width === 0 ||
    viewport.height === 0 ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(scale) ||
    scale <= 0
  ) {
    return {
      visibleNodeIds: new Set(nodes.map(({ id }) => id)),
      visibleEdgeIds: new Set(edges.map(({ id }) => id)),
    };
  }

  const left = (viewport.x - OVERSCAN_CSS_PX - x) / scale;
  const top = (viewport.y - OVERSCAN_CSS_PX - y) / scale;
  const right = (viewport.x + viewport.width + OVERSCAN_CSS_PX - x) / scale;
  const bottom = (viewport.y + viewport.height + OVERSCAN_CSS_PX - y) / scale;
  const canCull =
    [left, top, right, bottom].every(Number.isFinite) &&
    left < right &&
    top < bottom;

  function visibleIds(
    entries: readonly CanvasRenderEntry[],
    pinnedIds: ReadonlySet<string> | undefined,
  ): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const { id, bounds } of entries) {
      if (
        !canCull ||
        pinnedIds?.has(id) ||
        !bounds ||
        !finiteRect(bounds) ||
        (bounds.x <= right &&
          bounds.y <= bottom &&
          bounds.x + bounds.width >= left &&
          bounds.y + bounds.height >= top)
      ) {
        ids.add(id);
      }
    }
    return ids;
  }

  return {
    visibleNodeIds: visibleIds(nodes, pinnedNodeIds),
    visibleEdgeIds: visibleIds(edges, pinnedEdgeIds),
  };
}

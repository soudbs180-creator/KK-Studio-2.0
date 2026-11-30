import type { CanvasCollectionItem } from "./canvasItems.ts";
import { cardLayout } from "./canvasGraph.ts";
import type { Point, ViewportRect } from "./canvasViewport.ts";

// Reuse the reference-card spacing; floating screen controls do not occupy world space.
export const CANVAS_CARD_GAP = 32;

export function freeCanvasPosition(
  preferred: Point,
  size: { width: number; height: number },
  occupied: ViewportRect[],
): Point {
  const gap = CANVAS_CARD_GAP;
  const candidates = [
    preferred,
    ...occupied.flatMap((rect) => {
      const left = rect.x - size.width - gap;
      const right = rect.x + rect.width + gap;
      const above = rect.y - size.height - gap;
      const below = rect.y + rect.height + gap;
      return [
        { x: left, y: preferred.y },
        { x: right, y: preferred.y },
        { x: preferred.x, y: above },
        { x: preferred.x, y: below },
        { x: left, y: above },
        { x: right, y: above },
        { x: left, y: below },
        { x: right, y: below },
      ];
    }),
  ];
  candidates.sort(
    (a, b) =>
      Math.hypot(a.x - preferred.x, a.y - preferred.y) -
      Math.hypot(b.x - preferred.x, b.y - preferred.y),
  );
  return (
    candidates.find((point) =>
      occupied.every(
        (rect) =>
          point.x + size.width + gap <= rect.x ||
          rect.x + rect.width + gap <= point.x ||
          point.y + size.height + gap <= rect.y ||
          rect.y + rect.height + gap <= point.y,
      ),
    ) ?? preferred
  );
}

export function placeGeneratedCanvasResults(
  origin: Point,
  results: CanvasCollectionItem[],
  occupied: ViewportRect[],
): Point[] {
  const bounds = [...occupied];
  const layouts = results.map(cardLayout);
  const firstColumnWidth = Math.max(
    0,
    ...layouts.filter((_, index) => index % 2 === 0).map(({ width }) => width),
  );
  let y = origin.y;
  let rowBottom = y;
  return layouts.map((layout, index) => {
    const secondColumn = index % 2 === 1;
    const point = freeCanvasPosition(
      {
        x: origin.x + (secondColumn ? firstColumnWidth + CANVAS_CARD_GAP : 0),
        y,
      },
      layout,
      bounds,
    );
    bounds.push({ ...point, width: layout.width, height: layout.height });
    rowBottom = Math.max(rowBottom, Math.max(y, point.y) + layout.height);
    if (secondColumn) y = rowBottom + CANVAS_CARD_GAP;
    return { x: point.x - layout.left, y: point.y };
  });
}

/** Arrange using original media bounds; preserve every locked node's coordinates. */
export function arrangeCanvasPositions(
  items: CanvasCollectionItem[],
  nodes: Record<string, Point>,
  columns: number,
): Record<string, Point> {
  const occupied = items
    .filter((item) => item.canvasPresentation?.locked && nodes[item.id])
    .map((item) => {
      const layout = cardLayout(item);
      return {
        x: nodes[item.id].x + layout.left,
        y: nodes[item.id].y,
        width: layout.width,
        height: layout.height,
      };
    });
  const movable = items.filter(
    (item) => !item.canvasPresentation?.locked || !nodes[item.id],
  );
  const widths = Array.from({ length: columns }, (_, column) =>
    Math.max(
      0,
      ...movable
        .filter((_, i) => i % columns === column)
        .map((item) => cardLayout(item).width),
    ),
  );
  const result = Object.fromEntries(
    items
      .filter((item) => item.canvasPresentation?.locked && nodes[item.id])
      .map((item) => [item.id, nodes[item.id]]),
  );
  let y = 90;
  for (let row = 0; row < movable.length; row += columns) {
    let x = 30;
    let bottom = y;
    for (const [column, item] of movable.slice(row, row + columns).entries()) {
      const layout = cardLayout(item);
      const point = freeCanvasPosition({ x, y }, layout, occupied);
      result[item.id] = { x: point.x - layout.left, y: point.y };
      occupied.push({ ...point, width: layout.width, height: layout.height });
      bottom = Math.max(bottom, point.y + layout.height);
      x += widths[column] + CANVAS_CARD_GAP;
    }
    y = bottom + CANVAS_CARD_GAP;
  }
  return result;
}

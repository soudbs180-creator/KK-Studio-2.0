/** Physical browser pixels to the fixed 1920×1080 canvas coordinate space. */
export function surfaceScale(element: HTMLElement): number {
  const layoutWidth = element.offsetWidth;
  const visualWidth = element.getBoundingClientRect().width;
  return layoutWidth > 0 && visualWidth > 0 ? visualWidth / layoutWidth : 1;
}

// Node presentation can scale X and Y independently. The ratios already
// include that presentation; screen width supplies the shared viewport zoom.
export function screenBody(node: HTMLElement): DOMRect {
  const box = node.getBoundingClientRect();
  return new DOMRect(
    box.x + Number(node.dataset.bodyLeft) * box.width,
    box.y + Number(node.dataset.bodyTop) * box.width,
    Number(node.dataset.bodyWidth) * box.width,
    Number(node.dataset.bodyHeight) * box.width,
  );
}

export function canvasNodeAtPoint(
  canvas: Element | null | undefined,
  x: number,
  y: number,
): HTMLElement | null {
  const hits = document.elementsFromPoint(x, y);
  if (
    !canvas ||
    hits[0]?.closest(".canvas") !== canvas ||
    hits[0].closest(".canvas-hud,.canvas-toolbar,.conversation-panel")
  )
    return null;
  const nodes = new Set(
    hits.map((hit) => hit.closest<HTMLElement>("[data-canvas-node]")),
  );
  for (const node of nodes) {
    if (!node || !canvas.contains(node)) continue;
    const box = screenBody(node);
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)
      return node;
  }
  return null;
}

export function toSurfaceDelta(element: HTMLElement, value: number): number {
  return value / surfaceScale(element);
}

export function toSurfacePoint(
  element: HTMLElement,
  point: { x: number; y: number },
): { x: number; y: number } {
  const box = element.getBoundingClientRect();
  const scale = surfaceScale(element);
  return {
    // Browser client coordinates and DOMRect are visual pixels; clientLeft/
    // clientTop remain logical border widths even when the surface scales.
    x: (point.x - box.left) / scale - element.clientLeft,
    y: (point.y - box.top) / scale - element.clientTop,
  };
}

import type { MouseEvent } from "react";
import {
  enclosingRect,
  type Point,
  type ViewportRect,
  type ViewTransform,
} from "../../domain/canvasViewport";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import { cardVisualBounds } from "../../domain/canvasGraph";

const MAP_ASPECT_RATIO = 4 / 3;
const MAP_CONTENT_FRACTION = 0.84;

function clickNearbyMarker(event: MouseEvent<HTMLDivElement>): void {
  const surface = event.currentTarget;
  if (event.target !== surface) return;
  const radius =
    Number.parseFloat(
      getComputedStyle(surface).getPropertyValue(
        "--kk-canvas-minimap-hit-size",
      ),
    ) / 2;
  if (!Number.isFinite(radius)) return;
  let closest: HTMLButtonElement | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const marker of surface.querySelectorAll<HTMLButtonElement>(
    ".minimap-node",
  )) {
    const box = marker.getBoundingClientRect();
    const dx = event.clientX - box.left - box.width / 2;
    const dy = event.clientY - box.top - box.height / 2;
    if (Math.abs(dx) > radius || Math.abs(dy) > radius) continue;
    const distance = dx * dx + dy * dy;
    if (distance >= bestDistance) continue;
    bestDistance = distance;
    closest = marker;
  }
  closest?.click();
}

interface MinimapProps {
  nodes: Record<string, Point>;
  items: CanvasCollectionItem[];
  transform: ViewTransform;
  viewport: Pick<ViewportRect, "width" | "height">;
  onLocate: (id: string) => void;
}
export default function CanvasMinimap({
  nodes,
  items,
  transform,
  viewport,
  onLocate,
}: MinimapProps) {
  const rects = items.flatMap((item) => {
    const point = nodes[item.id];
    if (!point) return [];
    const body = cardVisualBounds(item);
    return [
      {
        id: item.id,
        title: item.title,
        x: point.x + body.x,
        y: point.y + body.y,
        width: body.width,
        height: body.height,
      },
    ];
  });
  const { x, y, scale } = transform;
  const visibleArea = {
    x: -x / scale,
    y: -y / scale,
    width: viewport.width / scale,
    height: viewport.height / scale,
  };
  const bounds = enclosingRect([visibleArea, ...rects]) ?? visibleArea;
  const width =
    Math.max(bounds.width, bounds.height * MAP_ASPECT_RATIO) /
    MAP_CONTENT_FRACTION;
  const height = width / MAP_ASPECT_RATIO;
  const left = bounds.x + (bounds.width - width) / 2;
  const top = bounds.y + (bounds.height - height) / 2;
  const project = (rect: ViewportRect) => ({
    left: `${((rect.x - left) / width) * 100}%`,
    top: `${((rect.y - top) / height) * 100}%`,
    width: `${(rect.width / width) * 100}%`,
    height: `${(rect.height / height) * 100}%`,
  });
  return (
    <section
      className="canvas-minimap"
      aria-label="画布小地图"
      data-pencil-node="P6nNl"
    >
      <p className="visually-hidden">点击卡片定位并编辑</p>
      <div
        className="minimap-surface"
        data-pencil-node="g0bI6"
        onClick={clickNearbyMarker}
      >
        {rects.length ? (
          <>
            {rects.map((rect) => (
              <button
                key={rect.id}
                type="button"
                className="minimap-node"
                aria-label={`定位 ${rect.title}`}
                title={rect.title}
                onClick={() => onLocate(rect.id)}
                style={project(rect)}
              />
            ))}
            <div
              aria-hidden="true"
              className="minimap-viewport"
              data-pencil-node="qxzN4"
              style={project(visibleArea)}
            />
          </>
        ) : (
          <span className="minimap-empty">暂无卡片</span>
        )}
      </div>
    </section>
  );
}

import { useRef, type PointerEvent } from "react";
import type {
  GridSplitImageOptions,
  GridSplitPlan,
  GridSplitRectangle,
} from "./gridSplit.ts";

const corners = [
  { name: "左上", x: -1, y: -1 },
  { name: "右上", x: 1, y: -1 },
  { name: "左下", x: -1, y: 1 },
  { name: "右下", x: 1, y: 1 },
] as const;
type Corner = (typeof corners)[number];
const arrows = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function adjust(
  rect: GridSplitRectangle,
  dx: number,
  dy: number,
  width: number,
  height: number,
  corner?: Corner,
) {
  if (!corner)
    return {
      ...rect,
      x: clamp(rect.x + dx, 0, width - rect.width),
      y: clamp(rect.y + dy, 0, height - rect.height),
    };
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  const x = corner.x < 0 ? clamp(rect.x + dx, 0, right - 1) : rect.x;
  const y = corner.y < 0 ? clamp(rect.y + dy, 0, bottom - 1) : rect.y;
  return {
    x,
    y,
    width: (corner.x > 0 ? clamp(right + dx, x + 1, width) : right) - x,
    height: (corner.y > 0 ? clamp(bottom + dy, y + 1, height) : bottom) - y,
  };
}

export function GridSplitStage({
  preview,
  plan,
  adjustments,
  selected,
  onSelect,
  onAdjust,
}: {
  preview: string;
  plan: GridSplitPlan;
  adjustments?: GridSplitImageOptions["adjustments"];
  selected: number;
  onSelect: (index: number) => void;
  onAdjust: (index: number, crop: GridSplitRectangle) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointer: number;
    index: number;
    clientX: number;
    clientY: number;
    crop: GridSplitRectangle;
    corner?: Corner;
  }>();
  const { sourceWidth: width, sourceHeight: height } = plan;
  const px = (value: number) => `${(value / width) * 100}%`;
  const py = (value: number) => `${(value / height) * 100}%`;
  const cells = plan.cells.map((cell) => {
    const rect = adjustments?.[cell.index];
    if (
      !rect ||
      !Object.values(rect).every(Number.isSafeInteger) ||
      rect.x < 0 ||
      rect.y < 0 ||
      rect.width < 1 ||
      rect.height < 1 ||
      rect.x + rect.width > width ||
      rect.y + rect.height > height
    )
      return cell;
    return { ...cell, crop: { ...cell.crop, ...rect } };
  });
  const active = cells[selected - 1];

  function begin(event: PointerEvent, index: number, corner?: Corner) {
    if (event.button !== 0 || !event.isPrimary || !stage.current) return;
    onSelect(index);
    stage.current.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId,
      index,
      clientX: event.clientX,
      clientY: event.clientY,
      crop: cells[index - 1].crop,
      corner,
    };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const dx = Math.round(
      ((event.clientX - current.clientX) * width) / bounds.width,
    );
    const dy = Math.round(
      ((event.clientY - current.clientY) * height) / bounds.height,
    );
    onAdjust(
      current.index,
      adjust(current.crop, dx, dy, width, height, current.corner),
    );
  }
  return (
    <div
      ref={stage}
      className="manual-grid-stage"
      style={{
        aspectRatio: width / height,
        width: `min(100%, calc(var(--kk-image-operation-preview-height) * ${width / height}))`,
      }}
      onPointerMove={move}
      onLostPointerCapture={() => {
        drag.current = undefined;
      }}
    >
      <img src={preview} alt="宫格切片原图" draggable={false} />
      {cells.map(({ index, label, crop }) => (
        <button
          key={index}
          type="button"
          className="manual-grid-cell"
          aria-pressed={index === selected}
          aria-label={`选择切片 ${label}`}
          style={{
            left: px(crop.x),
            top: py(crop.y),
            width: px(crop.width),
            height: py(crop.height),
          }}
          onPointerDown={(event) => begin(event, index)}
          onClick={() => onSelect(index)}
          onKeyDown={(event) => {
            const delta = arrows[event.key as keyof typeof arrows];
            if (!delta) return;
            event.preventDefault();
            onSelect(index);
            onAdjust(
              index,
              adjust(
                crop,
                delta[0],
                delta[1],
                width,
                height,
                event.shiftKey ? corners[3] : undefined,
              ),
            );
          }}
        >
          <span aria-hidden="true">{label}</span>
        </button>
      ))}
      {active &&
        corners.map((corner) => (
          <span
            key={corner.name}
            aria-hidden="true"
            className="manual-grid-handle"
            data-corner={corner.name}
            style={{
              left: px(active.crop.x + (corner.x > 0 ? active.crop.width : 0)),
              top: py(active.crop.y + (corner.y > 0 ? active.crop.height : 0)),
            }}
            onPointerDown={(event) => begin(event, active.index, corner)}
          />
        ))}
    </div>
  );
}

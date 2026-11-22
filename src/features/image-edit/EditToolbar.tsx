import { useLayoutEffect, useRef, useState } from "react";
import type { ImageTool } from "./useImageViewport.ts";
import { EDIT_COLORS } from "./palette.ts";
import type { ImageCapabilityId } from "../../../packages/creation-contracts/index.ts";
import { GridSplitAction } from "./GridSplitAction.tsx";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { imageCapabilityActionLabels } from "./imageCapabilityActions.ts";
export { EDIT_COLORS } from "./palette.ts";
export default function EditToolbar({
  tool,
  onTool,
  brushWidth,
  onBrushWidth,
  color,
  onColor,
  undo,
  redo,
  canUndo,
  canRedo,
  onClear,
  hasRegions,
  disabled,
  onCapability,
  gridSource,
}: {
  tool: ImageTool;
  onTool: (tool: ImageTool) => void;
  brushWidth: number;
  onBrushWidth: (value: number) => void;
  color: string;
  onColor: (value: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onClear: () => void;
  hasRegions: boolean;
  disabled: boolean;
  onCapability?: (id: ImageCapabilityId) => void;
  gridSource: CanvasCollectionItem;
}) {
  const ref = useRef<HTMLDivElement>(null),
    more = useRef<HTMLDetailsElement>(null),
    drag = useRef<{ x: number; y: number; left: number; top: number } | null>(
      null,
    ),
    [position, setPosition] = useState({ x: 0, y: 0 }),
    placed = useRef(false);
  const clamp = (x: number, y: number) => {
    const element = ref.current,
      parent = element?.parentElement;
    if (!element || !parent) return;
    setPosition({
      x: Math.max(0, Math.min(parent.clientWidth - element.offsetWidth, x)),
      y: Math.max(0, Math.min(parent.clientHeight - element.offsetHeight, y)),
    });
  };
  useLayoutEffect(() => {
    const element = ref.current,
      parent = element?.parentElement;
    if (!element || !parent) return;
    const observer = new ResizeObserver(() => {
      if (!parent.clientWidth || !parent.clientHeight || !element.offsetWidth)
        return;
      setPosition((current) => {
        const x = placed.current
            ? current.x
            : (parent.clientWidth - element.offsetWidth) / 2,
          y = placed.current
            ? current.y
            : matchMedia("(max-width: 767px)").matches
              ? parent.clientHeight - element.offsetHeight - 16
              : element.offsetTop;
        placed.current = true;
        return {
          x: Math.max(0, Math.min(parent.clientWidth - element.offsetWidth, x)),
          y: Math.max(
            0,
            Math.min(parent.clientHeight - element.offsetHeight, y),
          ),
        };
      });
    });
    observer.observe(parent);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  function placeMoreMenu() {
    const details = more.current;
    const overlay = ref.current?.parentElement;
    if (!details?.open || !overlay) return;
    const trigger = details.getBoundingClientRect();
    const bounds = overlay.getBoundingClientRect();
    const above = Math.max(0, trigger.top - bounds.top);
    const below = Math.max(0, bounds.bottom - trigger.bottom);
    details.dataset.side = above > below ? "above" : "below";
    const actions = details.querySelector<HTMLElement>(
      ".image-edit-more-actions",
    );
    if (actions) {
      const gap = Number.parseFloat(getComputedStyle(actions).rowGap) || 0;
      actions.style.maxBlockSize = `${Math.max(0, Math.max(above, below) - gap)}px`;
    }
  }
  useLayoutEffect(placeMoreMenu, [position]);
  return (
    <div
      ref={ref}
      className="image-edit-toolbar"
      role="group"
      aria-label="选区工具"
      data-pencil-node="u6sUYy"
      data-ui-overlay
      style={{ left: position.x, top: position.y }}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="ui-button toolbar-drag"
        aria-label="拖动编辑工具栏"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            left: position.x,
            top: position.y,
          };
        }}
        onPointerMove={(e) => {
          if (drag.current)
            clamp(
              drag.current.left + e.clientX - drag.current.x,
              drag.current.top + e.clientY - drag.current.y,
            );
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        ⠿
      </button>
      {(
        [
          ["rectangle", "矩形选区"],
          ["brush", "标注"],
          ["erase", "擦除"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          className="ui-button"
          aria-label={label}
          title={label}
          aria-pressed={tool === value}
          disabled={disabled}
          onClick={() => onTool(value)}
        >
          {value === "rectangle" ? "框选" : value === "brush" ? "涂抹" : label}
        </button>
      ))}
      {tool === "brush" && (
        <label>
          笔宽
          <input
            type="range"
            aria-label="画笔原像素宽度"
            min={2}
            max={256}
            value={brushWidth}
            disabled={disabled}
            onChange={(e) => onBrushWidth(Number(e.target.value))}
          />
          <output>{brushWidth}px</output>
        </label>
      )}
      {tool === "color" && (
        <select
          aria-label="色块颜色"
          value={color}
          disabled={disabled}
          onChange={(e) => onColor(e.target.value)}
        >
          {EDIT_COLORS.map((c) => (
            <option key={c.color} value={c.color}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className="ui-button"
        aria-label="撤销编辑"
        disabled={!canUndo || disabled}
        onClick={undo}
      >
        撤销
      </button>
      <button
        type="button"
        className="ui-button"
        aria-label="重做编辑"
        disabled={!canRedo || disabled}
        onClick={redo}
      >
        重做
      </button>
      <details ref={more} className="image-edit-more" onToggle={placeMoreMenu}>
        <summary className="ui-button">更多</summary>
        <div
          className="image-edit-more-actions"
          role="group"
          aria-label="更多选区工具"
        >
          {(
            [
              ["comment", "添加评论"],
              ["color", "取色标注"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="ui-button"
              aria-pressed={tool === value}
              disabled={disabled}
              onClick={() => {
                onTool(value);
                more.current?.removeAttribute("open");
                more.current?.querySelector("summary")?.focus();
              }}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="ui-button"
            aria-label="清除"
            title={
              hasRegions ? "清除全部区域，可撤销" : "没有需要清除的编辑区域"
            }
            disabled={!hasRegions || disabled}
            onClick={onClear}
          >
            清除选区
          </button>
          {onCapability &&
            (["image.outpaint", "image.layer-split"] as const).map((id) => (
              <button
                key={id}
                type="button"
                className="ui-button"
                disabled={disabled}
                onClick={(event) => {
                  event.currentTarget
                    .closest("details")
                    ?.removeAttribute("open");
                  onCapability(id);
                }}
              >
                {imageCapabilityActionLabels[id]}
              </button>
            ))}
          <GridSplitAction
            source={gridSource}
            className="ui-button"
            disabled={disabled}
          />
        </div>
      </details>
    </div>
  );
}

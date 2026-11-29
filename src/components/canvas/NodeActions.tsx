import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import UiIcon from "../UiIcon";
import { createPortal } from "react-dom";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import {
  cardLayout,
  cardVisualBounds,
  connectionPath,
  comparisonPortOffset,
  type CanvasConnection,
} from "../../domain/canvasGraph";
import type { Point } from "../../domain/canvasViewport";
import type { AddMenuRequest } from "./useCanvasAddMenu";
import { canvasNodeAtPoint, screenBody } from "./canvasSurface";

type Drag = {
  pointerId: number;
  origin: Point;
  from: Point;
  to: Point;
  moved: boolean;
};
export default function NodeActions({
  item,
  menuOnly = false,
  onOpenMenu,
  menuOpen,
  onConnect,
  onConnectionTargetChange,
}: {
  item: CanvasCollectionItem;
  menuOnly?: boolean;
  onOpenMenu: (request: AddMenuRequest) => void;
  menuOpen: boolean;
  onConnect?: (
    sourceId: string,
    targetId: string,
    kind?: CanvasConnection["kind"],
    input?: CanvasConnection["compareInput"],
  ) => void;
  onConnectionTargetChange?: (
    sourceId: string,
    targetId: string | null,
  ) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [preview, setPreview] = useState<Drag | null>(null);
  const [active, setActive] = useState(false);
  const [magnet, setMagnet] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const button = trigger.current;
    const preventDragScroll = (event: TouchEvent) => {
      if (drag.current?.moved) event.preventDefault();
    };
    // React 的 touchmove 委托为 passive，拖出连线时需在源按钮取消原生滚动。
    button?.addEventListener("touchmove", preventDragScroll, {
      passive: false,
    });
    return () => button?.removeEventListener("touchmove", preventDragScroll);
  }, []);
  function cancel(): void {
    const current = drag.current;
    drag.current = null;
    if (current) suppressClick.current = true;
    setPreview(null);
    setActive(false);
    setMagnet({ x: 0, y: 0 });
    onConnectionTargetChange?.(item.id, null);
    if (current && trigger.current?.hasPointerCapture(current.pointerId))
      trigger.current.releasePointerCapture(current.pointerId);
  }
  useEffect(() => {
    if (!active) return;
    const escape = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && drag.current && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        trigger.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", escape, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    return () => {
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
    };
  }, [active]);
  function move(event: PointerEvent<HTMLButtonElement>): void {
    const current = drag.current;
    if (current && current.pointerId === event.pointerId) {
      event.preventDefault();
      event.stopPropagation();
      const to = { x: event.clientX, y: event.clientY };
      const moved =
        current.moved ||
        Math.hypot(to.x - current.origin.x, to.y - current.origin.y) > 4;
      const target = nodeAtPoint(to.x, to.y);
      const targetId = target?.dataset.nodeId;
      const body = target && targetId !== item.id ? screenBody(target) : null;
      const input = target && inputAtPoint(to.x, to.y, target);
      drag.current = {
        ...current,
        to: body
          ? {
              x: body.left,
              y:
                body.y + body.height * comparisonPortOffset(input || undefined),
            }
          : to,
        moved,
      };
      setPreview(moved ? drag.current : null);
      onConnectionTargetChange?.(
        item.id,
        moved && targetId && targetId !== item.id ? targetId : null,
      );
    } else if (!event.buttons && event.pointerType !== "touch") {
      const buttonEl = trigger.current!;
      const box = buttonEl.getBoundingClientRect();
      const stageScale =
        parseFloat(
          getComputedStyle(buttonEl).getPropertyValue("--canvas-scale"),
        ) || 1;
      const visualSpanScreen = cardVisualBounds(item).height * stageScale;
      const maxVerticalFollow = Math.max(18, visualSpanScreen / 2 - 14);
      const centerX = box.x + box.width / 2;
      const centerY = box.y + box.height / 2;
      setMagnet({
        x: Math.max(-8, Math.min(14, (event.clientX - centerX) * 0.48)),
        y: Math.max(
          -maxVerticalFollow,
          Math.min(maxVerticalFollow, (event.clientY - centerY) * 0.88),
        ),
      });
    }
  }
  function release(event: PointerEvent<HTMLButtonElement>): void {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    setPreview(null);
    setActive(false);
    setMagnet({ x: 0, y: 0 });
    onConnectionTargetChange?.(item.id, null);
    event.stopPropagation();
    if (trigger.current?.hasPointerCapture(event.pointerId))
      trigger.current.releasePointerCapture(event.pointerId);
    if (!current.moved) return;
    suppressClick.current = true;
    const releaseTarget = document.elementFromPoint(
      event.clientX,
      event.clientY,
    );
    const targetNode = nodeAtPoint(event.clientX, event.clientY);
    const targetId = targetNode?.dataset.nodeId;
    if (targetId === item.id) return;
    if (targetId && targetId !== item.id) {
      onConnect?.(
        item.id,
        targetId,
        "reference",
        inputAtPoint(event.clientX, event.clientY, targetNode),
      );
      return;
    }
    if (
      !releaseTarget?.closest(".canvas") ||
      releaseTarget.closest(".canvas-hud,.canvas-toolbar,.conversation-panel")
    )
      return;
    onOpenMenu({
      client: { x: event.clientX, y: event.clientY },
      trigger: event.currentTarget,
      parentId: item.id,
      atPoint: true,
    });
  }
  function nodeAtPoint(x: number, y: number): HTMLElement | null {
    return canvasNodeAtPoint(trigger.current?.closest(".canvas"), x, y);
  }
  function inputAtPoint(x: number, y: number, node: HTMLElement | null) {
    const port = document
      .elementsFromPoint(x, y)
      .map((hit) => hit.closest<HTMLElement>("[data-compare-input]"))
      .find((hit) => hit && node?.contains(hit))?.dataset.compareInput;
    return port === "A" || port === "B" ? port : undefined;
  }
  const visual = cardVisualBounds(item);
  const anchor = cardLayout(item).anchor;
  return (
    <>
      <div
        className="node-actions"
        style={
          {
            left: anchor.x,
            top: anchor.y,
            "--node-follow-span": `${Math.max(72, Math.round(visual.height))}px`,
          } as CSSProperties
        }
        onWheel={(event) => event.stopPropagation()}
      >
        <button
          ref={trigger}
          className="node-add-follow"
          aria-label={`从${item.title}添加下游`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          title={
            menuOnly ? "添加下游节点" : "拖出并释放以添加节点；也可点击或按回车"
          }
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.stopPropagation();
            if (menuOnly) return;
            suppressClick.current = false;
            setActive(true);
            const host =
              event.currentTarget.closest<HTMLElement>("[data-canvas-node]");
            if (!host) return;
            const box = host.getBoundingClientRect();
            const scale = box.width / cardLayout(item).width;
            const point = { x: event.clientX, y: event.clientY };
            drag.current = {
              pointerId: event.pointerId,
              origin: point,
              to: point,
              from: {
                x: box.x + anchor.x * scale,
                y: box.y + anchor.y * scale,
              },
              moved: false,
            };
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={cancel}
          onLostPointerCapture={() => {
            if (drag.current) cancel();
          }}
          onPointerLeave={() => {
            if (!drag.current) setMagnet({ x: 0, y: 0 });
          }}
          onClick={(event) => {
            event.stopPropagation();
            if (suppressClick.current) {
              suppressClick.current = false;
              if (event.detail > 0) return;
            }
            const box = event.currentTarget.getBoundingClientRect();
            onOpenMenu({
              client: { x: box.right + magnet.x + 6, y: box.top + magnet.y },
              trigger: event.currentTarget,
              ...(menuOnly ? { atPoint: true } : { parentId: item.id }),
            });
          }}
        >
          <span
            className="node-add-visual"
            style={{ translate: `${magnet.x}px ${magnet.y}px` }}
          >
            <span className="node-port-plus" aria-hidden="true">
              <UiIcon name="plus" size={12} />
            </span>
          </span>
        </button>
      </div>
      {preview &&
        createPortal(
          <svg
            className="connection-drag-preview"
            aria-hidden="true"
            data-testid="connection-drag-preview"
          >
            <path d={connectionPath(preview.from, preview.to)} />
          </svg>,
          document.body,
        )}
    </>
  );
}

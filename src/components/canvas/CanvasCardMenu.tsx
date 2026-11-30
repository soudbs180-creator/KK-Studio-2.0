import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useDismissible } from "../useDismissible";
import UiIcon, { type UiIconName } from "../UiIcon";

export type CanvasCardMenuAction = {
  label: string;
  icon: UiIconName;
  onSelect: () => void;
  disabledReason?: string;
  pencilNode?: string;
};

export default function CanvasCardMenu({
  title,
  point,
  trigger,
  onClose,
  onDelete,
  actions = [],
  pencilNode,
}: {
  title: string;
  point: { x: number; y: number };
  trigger: RefObject<HTMLElement>;
  onClose: () => void;
  onDelete?: () => void;
  actions?: CanvasCardMenuAction[];
  pencilNode?: string;
}) {
  const compact = actions.length > 0;
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(point);
  useDismissible(true, menu, onClose, trigger);
  useLayoutEffect(() => {
    const place = () => {
      const box = menu.current?.getBoundingClientRect();
      if (box)
        setPosition({
          x: Math.max(
            16,
            Math.min(
              compact ? point.x - box.width : point.x,
              innerWidth - box.width - 16,
            ),
          ),
          y: Math.max(16, Math.min(point.y, innerHeight - box.height - 16)),
        });
    };
    place();
    menu.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [compact, point]);
  return createPortal(
    <div
      ref={menu}
      className={
        compact
          ? "canvas-context-menu canvas-card-menu--compact"
          : "canvas-context-menu"
      }
      role="menu"
      data-pencil-node={pencilNode}
      aria-label={`卡片菜单：${title}`}
      style={{
        left: position.x,
        top: position.y,
        minHeight: 0,
        width: compact ? undefined : 240,
        maxHeight: "calc(100dvh - 32px)",
        overflowY: "auto",
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
          return;
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
          trigger.current?.focus({ preventScroll: true });
          return;
        }
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button:not(:disabled)",
            ),
          );
          const current = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const last = buttons.length - 1;
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? last
                : event.key === "ArrowDown"
                  ? (current + 1) % buttons.length
                  : current <= 0
                    ? last
                    : current - 1;
          buttons[next]?.focus();
        }
        if (event.key === "Tab") onClose();
      }}
    >
      {actions.map(({ label, icon, onSelect, disabledReason, pencilNode }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          className="canvas-context-item"
          disabled={Boolean(disabledReason)}
          aria-description={disabledReason}
          title={disabledReason}
          data-pencil-node={pencilNode}
          onClick={() => {
            onClose();
            trigger.current?.focus({ preventScroll: true });
            onSelect();
          }}
        >
          <span className="canvas-card-menu-label">
            <UiIcon name={icon} size={16} />
            <span>{label}</span>
          </span>
        </button>
      ))}
      {onDelete && (
        <button
          type="button"
          role="menuitem"
          className="canvas-context-item canvas-context-item--danger"
          aria-label={`删除${title}`}
          title="移除画布卡片，归档原件保留"
          onClick={() => {
            const canvas = trigger.current?.closest<HTMLElement>(
              '[data-testid="infinite-canvas"]',
            );
            onClose();
            onDelete();
            canvas?.focus({ preventScroll: true });
          }}
        >
          <span>删除卡片</span>
          <kbd>Delete</kbd>
        </button>
      )}
    </div>,
    document.body,
  );
}

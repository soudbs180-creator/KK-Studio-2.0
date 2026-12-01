import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEventHandler,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export default function InlineImageOperation({
  sourceId,
  title,
  onClose,
  onKeyDown,
  dismissOnCanvasBackground = false,
  className = "",
  style,
  children,
}: {
  sourceId: string;
  title: string;
  onClose: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLElement>;
  dismissOnCanvasBackground?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const source = document.querySelector<HTMLElement>(
    `[data-canvas-node][data-node-id="${CSS.escape(sourceId)}"]`,
  );
  const host = source?.closest<HTMLElement>(".canvas");
  useLayoutEffect(() => {
    if (!host || !dismissOnCanvasBackground) return;
    function dismiss(event: PointerEvent) {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      if (event.target !== host && !event.target.matches(".canvas-stage"))
        return;
      // Consume this click before the canvas starts a gesture or clears selection.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    host.addEventListener("pointerdown", dismiss, true);
    return () => host.removeEventListener("pointerdown", dismiss, true);
  }, [host, dismissOnCanvasBackground, onClose]);
  useLayoutEffect(() => {
    const canvas = host;
    const surface = root.current;
    if (!source || !canvas || !surface) return;
    const origin = document.activeElement;
    const measure = () => {
      const bounds = canvas.getBoundingClientRect();
      const anchor = source.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(surface).paddingLeft) || 0;
      const chat = canvas
        .closest(".workspace-content")
        ?.querySelector<HTMLElement>(".chat-container:not(.chat-hidden)");
      const chatBounds = chat
        ?.querySelector(".conversation-panel")
        ?.getBoundingClientRect();
      const right = Math.min(
        window.innerWidth,
        chatBounds && chatBounds.width && chatBounds.left > bounds.left
          ? Math.min(bounds.right, chatBounds.left)
          : bounds.right,
      );
      surface.style.maxWidth = `${Math.max(0, right - bounds.left - inset * 2)}px`;
      surface.style.maxHeight = `${Math.max(0, bounds.height - inset * 2)}px`;
      const next = {
        left: Math.max(
          inset,
          Math.min(
            anchor.left - bounds.left,
            right - bounds.left - surface.offsetWidth - inset,
          ),
        ),
        top: Math.max(
          inset,
          Math.min(
            anchor.top - bounds.top,
            bounds.height - surface.offsetHeight - inset,
          ),
        ),
      };
      surface.style.left = `${next.left}px`;
      surface.style.top = `${next.top}px`;
    };
    // Reposition after a mode's DOM changes, before the next canvas frame.
    const observer = new MutationObserver(measure);
    observer.observe(surface, {
      childList: true,
      subtree: true,
      attributeFilter: ["hidden"],
    });
    let frame: number;
    const trackAnchor = () => {
      measure();
      frame = requestAnimationFrame(trackAnchor);
    };
    trackAnchor();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      if (
        origin instanceof HTMLElement &&
        origin.isConnected &&
        (document.activeElement === document.body ||
          surface.contains(document.activeElement))
      )
        requestAnimationFrame(() => {
          if (document.activeElement === document.body)
            origin.focus({ preventScroll: true });
        });
    };
  }, [source, host]);
  useLayoutEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, [title]);
  const surface = (
    <section
      ref={root}
      className={`inline-image-operation ${className}`}
      role="dialog"
      tabIndex={-1}
      aria-modal="false"
      aria-label={title}
      data-source-item-id={sourceId}
      data-pencil-node="kRUeR"
      style={style}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (!event.defaultPrevented) onKeyDown?.(event);
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {children}
    </section>
  );
  return host ? createPortal(surface, host) : surface;
}

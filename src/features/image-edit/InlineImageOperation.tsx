import {
  useLayoutEffect,
  useRef,
  useState,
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
  className = "",
  style,
  children,
}: {
  sourceId: string;
  title: string;
  onClose: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLElement>;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const source = document.querySelector<HTMLElement>(
    `[data-canvas-node][data-node-id="${CSS.escape(sourceId)}"]`,
  );
  const host = source?.closest<HTMLElement>(".canvas");
  const [position, setPosition] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const canvas = host;
    if (!source || !canvas) return;
    const origin = document.activeElement;
    const surfaceAtOpen = root.current;
    let frame: number;
    const measure = () => {
      const surface = root.current;
      if (surface) {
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
        setPosition((previous) =>
          previous.left === next.left && previous.top === next.top
            ? previous
            : next,
        );
      }
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => {
      cancelAnimationFrame(frame);
      if (
        origin instanceof HTMLElement &&
        origin.isConnected &&
        (document.activeElement === document.body ||
          surfaceAtOpen?.contains(document.activeElement))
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
      style={{ ...style, ...(host ? position : {}) }}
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

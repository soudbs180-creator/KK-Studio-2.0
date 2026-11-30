import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const WORKSPACE_NAVIGATION_EVENT = "kk:before-workspace-navigation";

export function canNavigateWorkspace(): boolean {
  return window.dispatchEvent(
    new Event(WORKSPACE_NAVIGATION_EVENT, { cancelable: true }),
  );
}

const SOURCES: Record<string, string> = {
  settings: "hgib1",
  assets: "j7FfuS",
  assetDock: "CUSuY",
  search: "av3nU",
  prompts: "L2tmx",
};

export function focusWorkspacePanel(panel: HTMLElement) {
  const target = Array.from(
    panel.querySelectorAll<HTMLElement>("[data-initial-focus]:not(:disabled)"),
  ).find((element) => element.getClientRects().length > 0);
  (target ?? panel).focus({ preventScroll: true });
}

export default function WorkspacePanel({
  host,
  view,
  title,
  onClose,
  children,
}: {
  host: HTMLDivElement | null;
  view: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const originRef = useRef(
    typeof document === "undefined" ? null : document.activeElement,
  );
  useLayoutEffect(() => {
    if (!host) return;
    const origin = originRef.current;
    const panel = root.current;
    return () => {
      if (
        origin instanceof HTMLElement &&
        origin.isConnected &&
        (document.activeElement === document.body ||
          panel?.contains(document.activeElement))
      ) {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body)
            origin.focus({ preventScroll: true });
        });
      }
    };
  }, [host]);
  useLayoutEffect(() => {
    if (!host) return;
    const frame = requestAnimationFrame(() => {
      const panel = root.current;
      if (
        panel &&
        (document.activeElement === panel ||
          !panel.contains(document.activeElement))
      )
        focusWorkspacePanel(panel);
    });
    return () => cancelAnimationFrame(frame);
  }, [host, view]);
  useLayoutEffect(() => {
    if (!host) return;
    function dismiss(event: KeyboardEvent) {
      const target = event.target;
      if (
        event.key !== "Escape" ||
        event.isComposing ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]") ||
        !(
          target === originRef.current ||
          target === document.body ||
          (target instanceof Node && root.current?.contains(target))
        )
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [host, onClose]);
  return host
    ? createPortal(
        <section
          ref={root}
          className="workspace-panel"
          data-view={view}
          data-pencil-node={SOURCES[view]}
          aria-label={title}
          tabIndex={-1}
        >
          {children}
        </section>,
        host,
      )
    : null;
}

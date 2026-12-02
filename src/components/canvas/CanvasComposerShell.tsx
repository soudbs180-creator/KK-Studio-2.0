import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { screenBody, toSurfacePoint } from "./canvasSurface";
import { imageToolbarAnchorTop } from "./imageSelectionPosition";

/** Reparent only the editor DOM; its node-owned draft and actions stay shared. */
const CanvasComposerShell = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement>
>(function CanvasComposerShell({ className, ...props }, forwardedRef) {
  const localRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const [screenHost, setScreenHost] = useState<HTMLElement | null>(null);
  const attach = useCallback(
    (element: HTMLDivElement | null) => {
      localRef.current = element;
      if (typeof forwardedRef === "function") forwardedRef(element);
      else if (forwardedRef) forwardedRef.current = element;
    },
    [forwardedRef],
  );
  useLayoutEffect(() => {
    const canvas = localRef.current?.closest<HTMLElement>(".infinite-canvas");
    if (!canvas) return;
    anchorRef.current =
      localRef.current?.closest<HTMLElement>("[data-canvas-node]") ?? null;
    setScreenHost(canvas);
  }, []);
  useLayoutEffect(() => {
    const editor = localRef.current;
    const hud = screenHost?.querySelector<HTMLElement>(".canvas-hud");
    if (!editor || !screenHost || !hud) return;
    const anchor = anchorRef.current;
    const toolbar = screenHost.querySelector<HTMLElement>(".canvas-toolbar");
    const desktop = window.matchMedia("(min-width: 768px)");
    const local = (x: number, y: number) =>
      toSurfacePoint(screenHost, { x, y });
    const update = () => {
      const controls = [
        ...hud.querySelectorAll<HTMLElement>(
          ".canvas-hud-left > *, .canvas-top-right > button, .canvas-navigation-tools > button",
        ),
      ].filter((control) => control.getClientRects().length);
      const hudBottom = Math.max(
        hud.getBoundingClientRect().bottom,
        ...controls.map((control) => control.getBoundingClientRect().bottom),
      );
      const style = getComputedStyle(editor);
      const inset = parseFloat(style.getPropertyValue("--kk-workspace-gap"));
      const gap = parseFloat(style.getPropertyValue("--kk-space-3"));
      const top = local(0, hudBottom).y + inset;
      if (!desktop.matches || !anchor) {
        editor.style.removeProperty("--canvas-screen-anchor-center");
        editor.style.removeProperty("--canvas-screen-anchor-top");
        editor.style.removeProperty("--canvas-screen-anchor-bottom");
        let bottom = screenHost.clientHeight - parseFloat(style.bottom);
        if (!desktop.matches && toolbar?.getClientRects().length) {
          const toolGap = parseFloat(style.getPropertyValue("--kk-space-4"));
          bottom = local(0, toolbar.getBoundingClientRect().top).y - toolGap;
          editor.style.setProperty(
            "--canvas-screen-anchor-bottom",
            `${screenHost.clientHeight - bottom}px`,
          );
        }
        const cardSpace = desktop.matches
          ? 0
          : (parseFloat(
              style.getPropertyValue("--kk-canvas-empty-body-height"),
            ) +
              parseFloat(
                style.getPropertyValue("--kk-canvas-empty-body-top"),
              )) /
              2 +
            2 * gap;
        editor.style.setProperty(
          "--canvas-screen-available-height",
          `${Math.max(0, bottom - top - cardSpace)}px`,
        );
        return;
      }
      const bottom = toolbar?.getClientRects().length
        ? local(0, toolbar.getBoundingClientRect().top).y - inset
        : screenHost.clientHeight - inset;
      const card = screenBody(anchor);
      const center = local(card.left + card.width / 2, 0).x;
      const usableWidth = parseFloat(
        style.getPropertyValue("--canvas-usable-width"),
      );
      const halfWidth = editor.offsetWidth / 2;
      const minCenter = inset + halfWidth;
      const maxCenter = Math.max(minCenter, usableWidth - inset - halfWidth);
      const aboveEnd = local(0, card.top).y - gap;
      const shellMinimum = parseFloat(
        style.getPropertyValue("--kk-canvas-screen-editor-min-height"),
      );
      const videoInput = editor.matches(".video-composer")
        ? editor.querySelector<HTMLElement>(".tokenized-composer-wrapper")
        : null;
      // The video reference strip and wrapped controls need room beyond the
      // common card minimum. Keep the generate action in the visible shell.
      const minHeight = videoInput
        ? Math.max(
            shellMinimum,
            editor.scrollHeight -
              videoInput.offsetHeight +
              parseFloat(getComputedStyle(videoInput).minHeight),
          )
        : shellMinimum;
      const bodyEnd = local(0, card.bottom).y;
      const toolbarHeight = parseFloat(
        style.getPropertyValue("--kk-media-toolbar-height"),
      );
      const flippedToolbarEnd =
        local(0, anchor.getBoundingClientRect().bottom).y + toolbarHeight + gap;
      const needsToolbarRoom =
        anchor.hasAttribute("data-image-ready") &&
        screenHost.closest('.app[data-host="desktop"]') &&
        local(0, imageToolbarAnchorTop(anchor)).y - toolbarHeight - gap < top &&
        flippedToolbarEnd + gap + minHeight <= bottom;
      const below =
        (needsToolbarRoom ? Math.max(bodyEnd, flippedToolbarEnd) : bodyEnd) +
        gap;
      const belowRoom = bottom - below;
      const aboveRoom = aboveEnd - top;
      const placeAbove = belowRoom < minHeight && aboveRoom > belowRoom;
      const room = placeAbove ? aboveRoom : belowRoom;
      // Excess feedback can scroll within the free space next to the card.
      const available = Math.max(0, bottom - top);
      editor.style.setProperty(
        "--canvas-screen-available-height",
        `${room >= minHeight ? Math.min(room, available) : available}px`,
      );
      const maxTop = Math.max(top, bottom - editor.offsetHeight);
      const preferred = placeAbove ? aboveEnd - editor.offsetHeight : below;
      editor.style.setProperty(
        "--canvas-screen-anchor-center",
        `${Math.max(minCenter, Math.min(center, maxCenter))}px`,
      );
      editor.style.setProperty(
        "--canvas-screen-anchor-top",
        `${Math.max(top, Math.min(preferred, maxTop))}px`,
      );
      editor.style.setProperty("--canvas-screen-anchor-bottom", "auto");
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(hud);
    observer.observe(screenHost);
    observer.observe(editor);
    if (toolbar) observer.observe(toolbar);
    // Panning and zooming change transforms without resizing the card.
    const positionObserver = new MutationObserver(update);
    const stage = anchor?.closest(".canvas-stage");
    for (const element of [screenHost, stage, anchor]) {
      if (element) positionObserver.observe(element, { attributes: true });
    }
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      positionObserver.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [screenHost]);
  const shell = (
    <div
      {...props}
      ref={attach}
      className={className + (screenHost ? " canvas-composer-screen" : "")}
    />
  );
  // Staying inside the canvas preserves its covered/inert boundary.
  return screenHost ? createPortal(shell, screenHost) : shell;
});

export default CanvasComposerShell;

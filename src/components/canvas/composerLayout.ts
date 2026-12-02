import { toSurfacePoint } from "./canvasSurface";

/** The composer mount signal lets canvas reveal wait for its first layout pass. */
export const COMPOSER_MOUNT_SIGNAL_HEIGHT = 60;
export const DESKTOP_CANVAS_COMPOSER_HEIGHT = 156;

export function composerReportedHeight(
  measuredHeight: number,
  screenMounted = false,
): number {
  if (screenMounted) return COMPOSER_MOUNT_SIGNAL_HEIGHT;
  return (
    Math.max(0, measuredHeight - DESKTOP_CANVAS_COMPOSER_HEIGHT) +
    COMPOSER_MOUNT_SIGNAL_HEIGHT
  );
}

export function visibleComposerExtraHeight(reportedHeight: number): number {
  return Math.max(0, reportedHeight - COMPOSER_MOUNT_SIGNAL_HEIGHT);
}
export function compactCanvasComposerBounds(canvas: HTMLElement | null) {
  if (!canvas || !window.matchMedia("(max-width: 767px)").matches) return;
  const editor = canvas.querySelector(".canvas-composer-screen");
  const hud = canvas.querySelector(".canvas-hud");
  if (!editor || !hud) return;
  const gap = parseFloat(
    getComputedStyle(canvas).getPropertyValue("--kk-space-3"),
  );
  const top =
    toSurfacePoint(canvas, { x: 0, y: hud.getBoundingClientRect().bottom }).y +
    gap;
  const bottom =
    toSurfacePoint(canvas, { x: 0, y: editor.getBoundingClientRect().top }).y -
    gap;
  if (bottom > top) return { top, bottom };
}

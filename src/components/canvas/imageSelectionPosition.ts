import { surfaceScale, toSurfacePoint } from "./canvasSurface";

export function imageToolbarAnchorTop(element: HTMLElement) {
  const node = element.closest("[data-canvas-node]");
  const caption = node?.querySelector(".canvas-card-header, .image-caption");
  const upload = node?.querySelector(".upload-image")?.getBoundingClientRect();
  const top = element.getBoundingClientRect().top;
  return Math.min(
    top,
    caption?.getBoundingClientRect().top ?? top,
    upload?.height ? upload.top : top,
  );
}

/** Keep screen-sized actions centered on their card within the canvas. */
export function getImageSelectionPosition(
  element: HTMLElement,
  canvas: HTMLElement,
  toolbar: HTMLElement,
) {
  const card = element.getBoundingClientRect();
  const caption = element
    .closest("[data-canvas-node]")
    ?.querySelector(".canvas-card-header, .image-caption")
    ?.getBoundingClientRect();
  const upload = element
    .closest("[data-canvas-node]")
    ?.querySelector(".upload-image")
    ?.getBoundingClientRect();
  const style = getComputedStyle(toolbar);
  const parsedGap = parseFloat(style.getPropertyValue("--kk-space-2"));
  const gap = Number.isFinite(parsedGap) ? parsedGap : 0;
  const canvasBox = canvas.getBoundingClientRect();
  const scale = surfaceScale(canvas);

  const measuredWidth = parseFloat(
    style.getPropertyValue("--canvas-usable-width"),
  );
  const usableWidth = Math.min(
    canvasBox.width,
    (measuredWidth || canvas.clientWidth) * scale,
  );
  const usableRight = canvasBox.left + usableWidth;
  const compactWidth = window.matchMedia("(min-width: 75.0625rem)").matches
    ? Math.max(
        card.width,
        parseFloat(style.getPropertyValue("--kk-hit-touch")) * 3,
      )
    : usableWidth;
  // The screen-sized row scrolls over narrow cards and stays out of the dock.
  toolbar.style.maxWidth = `${Math.max(0, Math.min(compactWidth, usableWidth - gap * 2))}px`;
  const toolbarWidth = toolbar.offsetWidth;
  const toolbarHeight = toolbar.offsetHeight;

  // The title bar and the top-left HUD are the two controls that can cover a
  // row placed above a node near the top edge. Only the title bar swallows
  // clicks, but keeping the row clear of the HUD as well avoids a visibly
  // cramped overlap, so both count as the safe-area ceiling.
  const hud = canvas.querySelector<HTMLElement>(".canvas-hud");
  const hudBox = hud?.getBoundingClientRect();
  const titlebar = document.querySelector<HTMLElement>(
    ".desktop-titlebar, .topbar",
  );
  const titleBox = titlebar?.getBoundingClientRect();
  const obstructionBottom = Math.max(
    canvasBox.top,
    hudBox && hudBox.height > 0 ? hudBox.bottom : canvasBox.top,
    titleBox && titleBox.height > 0 ? titleBox.bottom : canvasBox.top,
  );
  const safeTop = obstructionBottom + gap;

  const node = element.closest<HTMLElement>("[data-canvas-node]");
  const anchorTop = imageToolbarAnchorTop(element);
  const nodeBox = node?.getBoundingClientRect();
  const anchorBottom = Math.max(
    card.bottom,
    caption?.bottom ?? card.bottom,
    upload?.height ? upload.bottom : card.bottom,
    // A flipped row must clear the whole card (caption, upload and an
    // expanded composer), otherwise it would cover the composer's controls.
    nodeBox?.bottom ?? card.bottom,
  );
  // Screen-space editors live directly in the canvas, outside their node.
  const screenComposer = canvas.querySelector<HTMLElement>(
    ".canvas-composer-screen",
  );
  const composer =
    screenComposer ??
    node?.querySelector<HTMLElement>(".video-composer, .image-composer");
  const composerBox = composer?.getBoundingClientRect();
  const flipBottom =
    !screenComposer && composerBox && composerBox.height > 0
      ? Math.max(anchorBottom, composerBox.bottom)
      : anchorBottom;

  // Prefer the familiar row above the node; flip below only when the top safe
  // area cannot fit it, and clamp so it never lands on an open composer.
  let top = anchorTop - toolbarHeight - gap;
  if (top < safeTop) top = flipBottom + gap;
  const maxTop = canvasBox.bottom - toolbarHeight - gap;
  top = Math.min(Math.max(top, safeTop), Math.max(safeTop, maxTop));

  // Clamp both horizontal edges to the canvas so the whole row stays visible
  // and no action is clipped by the canvas overflow boundary.
  // A half-gap inset keeps the widest row centered on the card even when the
  // card sits close to a canvas edge; the row still stays inside the canvas.
  const inset = gap / 2;
  const minLeft = canvasBox.left + inset;
  const maxLeft = usableRight - toolbarWidth - inset;
  const centered = card.left + card.width / 2 - toolbarWidth / 2;
  const left = Math.min(
    Math.max(centered, minLeft),
    Math.max(minLeft, maxLeft),
  );

  if (
    screenComposer &&
    composerBox &&
    composerBox.height > 0 &&
    left < composerBox.right &&
    left + toolbarWidth > composerBox.left &&
    top < composerBox.bottom &&
    top + toolbarHeight > composerBox.top
  ) {
    const aboveEditor =
      Math.min(composerBox.top, anchorTop) - toolbarHeight - gap;
    if (aboveEditor >= safeTop) top = Math.min(top, aboveEditor);
    else if (composerBox.bottom + gap <= maxTop) top = composerBox.bottom + gap;
  }

  const point = toSurfacePoint(canvas, { x: left, y: top });
  return {
    left: point.x,
    top: point.y,
    scale: 1 / scale,
    visible: !canvas.closest("[inert]"),
  };
}

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useDismissible } from "../useDismissible";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import type { ViewportRect } from "../../domain/canvasViewport";
import type { Point, ViewTransform } from "./canvasModel";
import CanvasZoomMenu from "./CanvasZoomMenu";
import CanvasMinimap from "./CanvasMinimap";
import ToolbarIcon from "./ToolbarIcon";
import "../../styles/canvas-navigation.css";
import "../../styles/local-generation.css";

interface NavigationProps {
  minimapVisible?: boolean;
  onMinimapVisible?: (visible: boolean) => void;
  transform: ViewTransform;
  viewport: Pick<ViewportRect, "width" | "height">;
  canvasRef: RefObject<HTMLDivElement>;
  nodes: Record<string, Point>;
  items: CanvasCollectionItem[];
  onZoom: (scale: number) => void;
  onChangeZoom: (factor: number) => void;
  onFit: () => void;
  onArrange: () => void;
  onLocate: (id: string) => void;
  showConnections: boolean;
  onToggleConnections: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  backgroundColor: string;
  onBackgroundColor: (color: string) => void;
  backgroundPattern: "plain" | "dots" | "grid";
  onBackgroundPattern: (value: NavigationProps["backgroundPattern"]) => void;
}

export default function CanvasNavigation({
  minimapVisible,
  onMinimapVisible,
  transform,
  viewport,
  canvasRef,
  nodes,
  items,
  onZoom,
  onChangeZoom,
  onFit,
  onArrange,
  onLocate,
  showConnections,
  onToggleConnections,
  snapEnabled,
  onToggleSnap,
  backgroundColor,
  onBackgroundColor,
  backgroundPattern,
  onBackgroundPattern,
}: NavigationProps) {
  const [open, setOpen] = useState<"zoom" | "map" | "background" | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const dismiss = useCallback(() => {
    setOpen(null);
    onMinimapVisible?.(false);
  }, [onMinimapVisible]);
  useEffect(() => {
    if (minimapVisible !== undefined)
      setOpen((current) =>
        minimapVisible ? "map" : current === "map" ? null : current,
      );
  }, [minimapVisible]);
  useDismissible(
    open !== null,
    open === "map" ? canvasRef : ref,
    dismiss,
    opener,
  );
  function closeAndFocus(): void {
    dismiss();
    opener.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const menu = ref.current?.querySelector<HTMLElement>(
      ".canvas-zoom-menu,.canvas-background-menu,.canvas-minimap",
    );
    const container = ref.current;
    if (!menu || !container || !opener.current) return;
    const canvas = menu.closest(".infinite-canvas");
    const update = () => {
      const trigger = opener.current!.getBoundingClientRect();
      const root = container.getBoundingClientRect();
      const left =
        open === "map" ? root.right - menu.offsetWidth : trigger.left;
      menu.style.right = "auto";
      menu.style.left = `${Math.max(8, Math.min(left, window.innerWidth - menu.offsetWidth - 8)) - root.left - container.clientLeft}px`;
      menu.style.top = `${trigger.bottom + 8 - root.top - container.clientTop}px`;
      const gap = parseFloat(getComputedStyle(menu).paddingBottom);
      const bottom = Math.min(
        window.innerHeight,
        canvas?.getBoundingClientRect().bottom ?? window.innerHeight,
      );
      menu.style.setProperty(
        "--canvas-menu-available-height",
        `${Math.max(0, bottom - menu.getBoundingClientRect().top - gap)}px`,
      );
    };
    update();
    if (open === "background") menu.querySelector("button")?.focus();
    const observer = new ResizeObserver(update);
    const hud = menu.closest(".canvas-hud");
    if (hud) observer.observe(hud);
    if (canvas) observer.observe(canvas);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [open]);
  return (
    <div
      ref={ref}
      className="canvas-top-right"
      data-pencil-node="fyLo3"
      role="group"
      aria-label="画布导航"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <button
        className="canvas-zoom-trigger"
        data-kk-action="canvas-zoom"
        aria-label="画布缩放"
        title="画布缩放"
        aria-haspopup="menu"
        aria-expanded={open === "zoom"}
        onClick={(event) => {
          opener.current = event.currentTarget;
          setOpen(open === "zoom" ? null : "zoom");
        }}
      >
        <span>{Math.round(transform.scale * 100)}%</span>
      </button>
      <span className="canvas-navigation-divider" aria-hidden="true" />
      <div className="canvas-navigation-tools">
        <button
          className="canvas-arrange"
          onClick={() => {
            dismiss();
            onArrange();
          }}
          aria-label="整理画布"
          title="整理全部卡片并适配视图"
        >
          <ToolbarIcon name="arrange" size={16} />
        </button>
        <button
          className="canvas-background"
          aria-label="画布背景"
          title="背景样式与颜色"
          aria-haspopup="dialog"
          aria-expanded={open === "background"}
          onClick={(event) => {
            opener.current = event.currentTarget;
            setOpen(open === "background" ? null : "background");
          }}
        >
          <ToolbarIcon
            name={backgroundPattern === "dots" ? "background" : "dots"}
            size={16}
          />
        </button>
        <button
          className="canvas-lines"
          onClick={() => {
            dismiss();
            onToggleConnections();
          }}
          aria-label="显示连线"
          title={showConnections ? "隐藏连线" : "显示连线"}
          aria-pressed={showConnections}
        >
          <ToolbarIcon name="lines" size={16} />
        </button>
        <button
          type="button"
          className="canvas-snap"
          aria-label="网格吸附"
          title={snapEnabled ? "关闭网格吸附" : "开启网格吸附"}
          aria-pressed={snapEnabled}
          onClick={() => {
            dismiss();
            onToggleSnap();
          }}
        >
          <ToolbarIcon name="snap" size={16} />
        </button>
        <button
          className="canvas-map-trigger"
          data-kk-action="canvas-minimap"
          data-pencil-node="I0M3ia"
          aria-label="小地图"
          title="小地图"
          aria-expanded={open === "map"}
          onClick={(event) => {
            opener.current = event.currentTarget;
            setOpen(open === "map" ? null : "map");
            onMinimapVisible?.(open !== "map");
          }}
        >
          <ToolbarIcon name="map" size={16} />
          <span>小地图</span>
        </button>
      </div>
      {open === "background" && (
        <div
          className="canvas-background-menu"
          role="dialog"
          aria-label="画布背景选项"
        >
          {(["plain", "dots", "grid"] as const).map((pattern) => (
            <button
              key={pattern}
              type="button"
              aria-pressed={backgroundPattern === pattern}
              onClick={() => {
                onBackgroundPattern(pattern);
                closeAndFocus();
              }}
            >
              {
                { plain: "纯色背景", dots: "点状背景", grid: "网格背景" }[
                  pattern
                ]
              }
            </button>
          ))}
          <label className="canvas-background-color">
            背景颜色
            <input
              className="canvas-color-input"
              type="color"
              aria-label="画布背景颜色"
              value={backgroundColor}
              onChange={(event) => {
                onBackgroundColor(event.target.value);
                closeAndFocus();
              }}
            />
          </label>
        </div>
      )}
      {open === "zoom" && (
        <CanvasZoomMenu
          scale={transform.scale}
          onZoom={onZoom}
          onChangeZoom={onChangeZoom}
          onFit={onFit}
          onClose={closeAndFocus}
        />
      )}
      {open === "map" && (
        <CanvasMinimap
          items={items}
          nodes={nodes}
          transform={transform}
          viewport={viewport}
          onLocate={(id) => {
            dismiss();
            onLocate(id);
          }}
        />
      )}
    </div>
  );
}

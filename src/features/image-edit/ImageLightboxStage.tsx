import { useEffect, useRef } from "react";
import type { CapabilityAsset } from "../../../packages/creation-contracts/index.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import ImageCanvasLayers from "./ImageCanvasLayers.tsx";
import { useMaskDocument } from "./useMaskDocument.ts";
import { useImageViewport } from "./useImageViewport.ts";
export default function ImageLightboxStage({
  source,
  onSwitch,
  onDimensions,
  onOriginalReady,
  controlsBelow = false,
}: {
  source: CanvasCollectionItem;
  onSwitch?: (delta: number) => void;
  onDimensions?: (value: string) => void;
  onOriginalReady?: (asset: CapabilityAsset) => void;
  controlsBelow?: boolean;
}) {
  const mask = useMaskDocument(source, onOriginalReady),
    document = { ...mask.document, regions: [] },
    scratch = useRef<HTMLCanvasElement>(null),
    start = useRef<{ x: number; y: number } | null>(null);
  const viewport = useImageViewport({
    width: document.width,
    height: document.height,
    tool: "browse",
    start: () => {},
    move: () => {},
    end: () => {},
    cancel: () => {},
  });
  useEffect(() => {
    if (mask.ready) onDimensions?.(`${document.width} × ${document.height}`);
  }, [mask.ready, document.width, document.height, onDimensions]);
  const stage = (
    <div
      ref={viewport.ref}
      className="image-edit-viewport"
      role="region"
      aria-label="图片预览画布"
      tabIndex={0}
      {...viewport.handlers}
      onPointerDown={(event) => {
        viewport.handlers.onPointerDown(event);
        start.current =
          event.pointerType === "touch" &&
          !viewport.multiTouch.current &&
          viewport.view.scale <= viewport.fit * 1.05
            ? { x: event.clientX, y: event.clientY }
            : null;
      }}
      onPointerUp={(event) => {
        const first = start.current;
        viewport.handlers.onPointerUp(event);
        start.current = null;
        if (
          onSwitch &&
          first &&
          !viewport.multiTouch.current &&
          Math.abs(event.clientY - first.y) > 60 &&
          Math.abs(event.clientX - first.x) < 40
        ) {
          onSwitch(event.clientY < first.y ? 1 : -1);
          viewport.reset();
        }
      }}
      onDoubleClick={viewport.reset}
    >
      <ImageCanvasLayers
        document={document}
        original={mask.original}
        scratch={scratch}
        ready={mask.ready}
        title={source.title}
        view={viewport.view}
      />
      {mask.error && <p role="alert">{mask.error}</p>}
      {!mask.ready && !mask.error && <p role="status">正在读取原图…</p>}
      {!controlsBelow && (
        <button
          data-ui-overlay
          className="ui-button image-lightbox-reset"
          onClick={viewport.reset}
        >
          复位图片
        </button>
      )}
    </div>
  );
  if (!controlsBelow) return stage;
  return (
    <div className="image-editor-upscale-preview">
      {stage}
      <div
        className="image-edit-view"
        role="group"
        aria-label="图片查看工具"
        data-pencil-node="i12ABy"
      >
        <button type="button" className="ui-button" onClick={viewport.reset}>
          适应画面
        </button>
        <button
          type="button"
          className="ui-button"
          onClick={viewport.actualSize}
        >
          100%
        </button>
      </div>
    </div>
  );
}

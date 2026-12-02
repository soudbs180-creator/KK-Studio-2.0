import { useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import {
  EditToolbar,
  ImageCanvasLayers,
  RegionPromptOverlay,
  type ImageTool,
  type MaskRegion,
  type Point,
  type useImageViewport,
  type useMaskDocument,
  type useMaskDrawing,
} from "../../features/image-edit/index.ts";
import type { ImageCapabilityId } from "../../../packages/creation-contracts/index.ts";

export default function ImageEditorCanvas({
  source,
  mask,
  drawing,
  viewport,
  loading,
  tool,
  onTool,
  brushWidth,
  onBrushWidth,
  color,
  onColor,
  region,
  onClearRegion,
  onCapability,
}: {
  source: CanvasCollectionItem;
  mask: ReturnType<typeof useMaskDocument>;
  drawing: ReturnType<typeof useMaskDrawing>;
  viewport: ReturnType<typeof useImageViewport>;
  loading: boolean;
  tool: ImageTool;
  onTool: (tool: ImageTool) => void;
  brushWidth: number;
  onBrushWidth: (width: number) => void;
  color: string;
  onColor: (color: string) => void;
  region?: MaskRegion;
  onClearRegion: () => void;
  onCapability: (capability: ImageCapabilityId) => void;
}) {
  const [hover, setHover] = useState<Point>();
  const document = mask.document;
  function history(direction: "undo" | "redo") {
    mask.history(direction);
    onClearRegion();
  }
  return (
    <div
      ref={viewport.ref}
      className="image-edit-viewport"
      role="region"
      aria-label="图片编辑画布"
      tabIndex={0}
      {...viewport.handlers}
      onPointerMove={(event) => {
        viewport.handlers.onPointerMove(event);
        const rect = event.currentTarget.getBoundingClientRect();
        setHover({
          x: (event.clientX - rect.x - viewport.view.x) / viewport.view.scale,
          y: (event.clientY - rect.y - viewport.view.y) / viewport.view.scale,
        });
      }}
    >
      <ImageCanvasLayers
        document={document}
        original={mask.original}
        scratch={drawing.scratch}
        ready={mask.ready}
        title={source.title}
        view={viewport.view}
      />
      {!mask.ready && <p role="status">正在读取原图…</p>}
      {tool === "brush" && hover && (
        <span
          className="image-brush-preview"
          style={{
            left: viewport.view.x + hover.x * viewport.view.scale,
            top: viewport.view.y + hover.y * viewport.view.scale,
            width: brushWidth * viewport.view.scale,
            height: brushWidth * viewport.view.scale,
          }}
        />
      )}
      <EditToolbar
        tool={tool}
        onTool={(value) => {
          drawing.cancel();
          onTool(value);
        }}
        brushWidth={brushWidth}
        onBrushWidth={onBrushWidth}
        color={color}
        onColor={onColor}
        undo={() => history("undo")}
        redo={() => history("redo")}
        canUndo={mask.canUndo}
        canRedo={mask.canRedo}
        hasRegions={document.regions.length > 0}
        onClear={() => {
          drawing.cancel();
          mask.commit({ ...document, regions: [] });
          onClearRegion();
        }}
        disabled={loading || !mask.ready}
        onCapability={onCapability}
        gridSource={source}
      />
      <RegionPromptOverlay
        region={region}
        document={document}
        viewport={viewport.ref}
        view={viewport.view}
        disabled={loading}
        commit={mask.commit}
        onClose={onClearRegion}
      />
    </div>
  );
}

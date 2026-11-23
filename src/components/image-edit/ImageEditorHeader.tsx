import { useContext, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { compareImage } from "../../features/compare/index.ts";
import { CanvasImageCommandContext } from "../../runtime/canvasCommandRuntime.tsx";
import ImageCompareDialog from "../compare/ImageCompareDialog.tsx";

export type EditorMode = "upscale" | "redraw" | "crop";

const modes = [
  { id: "upscale", label: "高清增强", pencil: "AVDjY" },
  { id: "redraw", label: "局部重绘", pencil: "K8tlxD" },
  { id: "crop", label: "裁切", pencil: "aalmY" },
] as const;

export default function ImageEditorHeader({
  mode,
  onMode,
  onClose,
  locked,
}: {
  mode: EditorMode;
  onMode: (mode: EditorMode) => void;
  onClose: () => void;
  locked: boolean;
}) {
  return (
    <header className="image-editor-header" data-pencil-node="H3wlj">
      <h2>图片编辑</h2>
      <div
        className="image-editor-modes"
        role="group"
        aria-label="图片编辑模式"
        data-pencil-node="hv7r4"
      >
        {modes.map(({ id, label, pencil }) => (
          <button
            key={id}
            type="button"
            className="ui-button"
            aria-pressed={mode === id}
            disabled={locked}
            title={locked ? "重绘执行中" : undefined}
            data-pencil-node={pencil}
            onClick={() => onMode(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="ui-button"
        aria-label="关闭图片编辑"
        title="关闭图片编辑"
        onClick={onClose}
      >
        <span aria-hidden="true">×</span>
      </button>
    </header>
  );
}

export function ImageEditorViewControls({
  onFit,
  onActualSize,
  onPan,
  panning,
  source,
}: {
  onFit: () => void;
  onActualSize: () => void;
  onPan: () => void;
  panning: boolean;
  source: CanvasCollectionItem;
}) {
  const command = useContext(CanvasImageCommandContext);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const resultTask = command?.tasks
    .filter(
      (task) =>
        task.sourceItemId === source.id &&
        task.status === "succeeded" &&
        task.imageEdit?.sourceAssetId === source.assetId,
    )
    .at(-1);
  const result = command?.items?.find(
    (item) =>
      item.id !== source.id &&
      item.assetId &&
      resultTask?.outputs?.some(
        ({ assetId, status }) =>
          status === "succeeded" && assetId === item.assetId,
      ),
  );
  const originalImage = compareImage(source);
  const resultImage = result && compareImage(result);
  return (
    <div
      className="image-edit-view"
      role="group"
      aria-label="图片查看工具"
      data-pencil-node="i12ABy"
    >
      <button
        type="button"
        className="ui-button"
        aria-label="复位图片"
        onClick={onFit}
      >
        适应画面
      </button>
      <button type="button" className="ui-button" onClick={onActualSize}>
        100%
      </button>
      <button
        type="button"
        className="ui-button"
        aria-label="浏览图片"
        aria-pressed={panning}
        onClick={onPan}
      >
        平移
      </button>
      {originalImage && resultImage && (
        <>
          <button
            type="button"
            className="ui-button"
            onClick={() => setComparisonOpen(true)}
          >
            查看前后对比
          </button>
          {comparisonOpen && (
            <ImageCompareDialog
              images={[originalImage, resultImage]}
              onClose={() => setComparisonOpen(false)}
            />
          )}
        </>
      )}
    </div>
  );
}

export function ImageEditorPreviewInfo({ count }: { count: number }) {
  return (
    <div className="image-edit-preview-info">
      <span>选区预览</span>
      <span data-testid="edit-region-count">{count} 个编辑区域</span>
    </div>
  );
}

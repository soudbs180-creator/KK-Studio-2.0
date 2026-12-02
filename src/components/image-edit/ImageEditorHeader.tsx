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
  onCompare,
}: {
  onFit: () => void;
  onActualSize: () => void;
  onPan: () => void;
  panning: boolean;
  onCompare?: () => void;
}) {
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
      {onCompare && (
        <button type="button" className="ui-button" onClick={onCompare}>
          查看前后对比
        </button>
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

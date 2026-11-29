import type { GridSplitRectangle } from "./gridSplit.ts";
const gridCropFields = [
  ["x", "X"],
  ["y", "Y"],
  ["width", "宽度"],
  ["height", "高度"],
] as const;
const spacingFields = [
  ["margin", "外边距"],
  ["horizontal", "横向缝隙"],
  ["vertical", "纵向缝隙"],
] as const;

function numberField(
  label: string,
  value: number,
  onChange: (n: number) => void,
  min = 0,
) {
  return (
    <label key={label}>
      {label}
      <input
        className="ui-input"
        type="number"
        min={min}
        step={1}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function GridSplitLayoutFields({
  rows,
  spacing,
  onRows,
  onSpacing,
}: {
  rows: number;
  spacing: { margin: number; horizontal: number; vertical: number };
  onRows: (rows: number) => void;
  onSpacing: (spacing: {
    margin: number;
    horizontal: number;
    vertical: number;
  }) => void;
}) {
  return (
    <div className="manual-grid-fields manual-grid-layout-fields">
      <label>
        布局
        <select
          className="ui-input"
          value={rows}
          onChange={(event) => onRows(Number(event.target.value))}
        >
          <option value={2}>2 行 × 3 列</option>
          <option value={3}>3 行 × 3 列</option>
        </select>
      </label>
      {spacingFields.map(([key, label]) =>
        numberField(label, spacing[key], (value) =>
          onSpacing({ ...spacing, [key]: value }),
        ),
      )}
    </div>
  );
}

export function GridCropCoordinates({
  cropOnly,
  selected,
  selectedCrop,
  onReset,
  onChange,
  hasAdjustments,
  keepRatio,
}: {
  cropOnly: boolean;
  selected: number;
  selectedCrop: GridSplitRectangle;
  onReset: () => void;
  onChange: (value: GridSplitRectangle) => void;
  keepRatio?: boolean;
  hasAdjustments: boolean;
}) {
  const aspect = keepRatio
    ? selectedCrop.width / selectedCrop.height
    : undefined;
  return (
    <>
      <div className="manual-grid-selection">
        <span>{cropOnly ? "裁切范围" : `切片 #${selected} · 原图坐标`}</span>
        <button
          type="button"
          className="kk-button kk-button--secondary"
          disabled={!hasAdjustments}
          onClick={onReset}
        >
          {cropOnly ? "重置裁切" : "重置切片"}
        </button>
      </div>
      <div className="manual-grid-fields">
        {gridCropFields.map(([key, label]) =>
          numberField(
            label,
            selectedCrop[key],
            (value) => {
              const next = { ...selectedCrop, [key]: value };
              if (aspect && key === "width")
                next.height = Math.round(value / aspect);
              if (aspect && key === "height")
                next.width = Math.round(value * aspect);
              onChange(next);
            },
            key === "width" || key === "height" ? 1 : 0,
          ),
        )}
      </div>
      <p>
        拖动框移动，拖动角点调整大小。方向键移动 1 像素，Shift＋方向键调整大小。
        {!cropOnly && "更改布局或缝隙会重置微调。"}
      </p>
    </>
  );
}

const cropRatios = [
  { name: "自由", value: "free" },
  { name: "原比例", value: "original" },
  { name: "1:1", value: "square" },
  { name: "4:3", value: "classic" },
  { name: "16:9", value: "wide" },
] as const;

export type CropRatio = (typeof cropRatios)[number]["value"];

function cropAspectRatio(
  ratio: CropRatio,
  sourceWidth: number,
  sourceHeight: number,
) {
  return {
    free: undefined,
    original: sourceWidth / sourceHeight,
    square: 1,
    classic: 4 / 3,
    wide: 16 / 9,
  }[ratio];
}

export function constrainCropRatio(
  crop: GridSplitRectangle,
  ratio: CropRatio,
  sourceWidth: number,
  sourceHeight: number,
) {
  if (
    ratio === "free" ||
    ![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite)
  )
    return crop;
  const aspect = cropAspectRatio(ratio, sourceWidth, sourceHeight)!;
  const height = Math.max(
    1,
    Math.floor(Math.min(crop.height, crop.width / aspect, sourceHeight)),
  );
  const width = Math.max(1, Math.min(sourceWidth, Math.round(height * aspect)));
  return {
    x: Math.max(
      0,
      Math.min(
        sourceWidth - width,
        Math.round(crop.x + (crop.width - width) / 2),
      ),
    ),
    y: Math.max(
      0,
      Math.min(
        sourceHeight - height,
        Math.round(crop.y + (crop.height - height) / 2),
      ),
    ),
    width,
    height,
  };
}

export function CropRatioControls({
  value,
  onChange,
}: {
  value: CropRatio;
  onChange: (ratio: CropRatio) => void;
}) {
  return (
    <div
      className="image-crop-ratios"
      role="group"
      aria-label="宽高比例"
      data-pencil-node="LZK7V"
    >
      {cropRatios.map((ratio) => (
        <button
          type="button"
          key={ratio.value}
          className="ui-button"
          aria-pressed={value === ratio.value}
          onClick={() => onChange(ratio.value)}
        >
          {ratio.name}
        </button>
      ))}
    </div>
  );
}

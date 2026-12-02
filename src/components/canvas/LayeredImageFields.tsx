import type { LayeredSceneLayer } from "../../domain/layeredSceneModel.ts";
import { imageLayerLabels } from "../../features/canvas/index.ts";

const frameLabels = { x: "左", y: "上", width: "宽", height: "高" };
type Frame = LayeredSceneLayer["frame"];

function changeFrame(frame: Frame, axis: keyof Frame, percent: number): Frame {
  const { x, y, width, height } = frame;
  const limits = { x: 1 - width, y: 1 - height, width: 1 - x, height: 1 - y };
  const min = axis === "width" || axis === "height" ? 0.001 : 0;
  return {
    ...frame,
    [axis]: Math.min(limits[axis], Math.max(min, percent / 100)),
  };
}

export default function LayeredImageFields({
  layer,
  onChange,
}: {
  layer: LayeredSceneLayer;
  onChange: (next: LayeredSceneLayer) => void;
}) {
  if (layer.kind === "Background")
    return <p role="status">固定底层 · 已锁定</p>;
  return (
    <fieldset className="image-layer-fields">
      <legend>{imageLayerLabels[layer.kind]}</legend>
      {layer.kind === "EditableText" && !layer.locked && (
        <label>
          文案
          <textarea
            key={layer.id}
            maxLength={10000}
            defaultValue={layer.text}
            onBlur={(event) => {
              const text = event.target.value;
              if (text.trim()) onChange({ ...layer, text });
              else event.target.value = layer.text;
            }}
          />
        </label>
      )}
      {layer.kind === "Vector" && !layer.locked && (
        <div className="image-layer-fields-grid">
          <label>
            图形类型
            <select
              value={layer.shapes[0].kind}
              disabled={
                layer.shapes.length !== 1 || layer.shapes[0].kind === "Polygon"
              }
              onChange={(event) => {
                const kind =
                  event.target.value === "Ellipse" ? "Ellipse" : "Rectangle";
                const { id, frame, fill } = layer.shapes[0];
                onChange({ ...layer, shapes: [{ id, frame, fill, kind }] });
              }}
            >
              <option value="Rectangle">矩形</option>
              <option value="Ellipse">椭圆</option>
              {layer.shapes[0].kind === "Polygon" && (
                <option value="Polygon">多边形</option>
              )}
            </select>
          </label>
          <label>
            填充色
            <input
              type="color"
              value={layer.shapes[0].fill.slice(0, 7)}
              onChange={(event) =>
                onChange({
                  ...layer,
                  shapes: layer.shapes.map((shape, index) =>
                    index === 0
                      ? { ...shape, fill: event.target.value }
                      : shape,
                  ),
                })
              }
            />
          </label>
        </div>
      )}
      {(!layer.locked || layer.kind === "LogoProtection") && (
        <div className="image-layer-fields-grid">
          {(Object.keys(frameLabels) as (keyof Frame)[]).map((axis) => (
            <label key={axis}>
              {frameLabels[axis]} %
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                aria-label={
                  imageLayerLabels[layer.kind] + " " + frameLabels[axis]
                }
                value={Number((layer.frame[axis] * 100).toFixed(1))}
                onChange={(event) => {
                  if (event.target.value !== "")
                    onChange({
                      ...layer,
                      frame: changeFrame(
                        layer.frame,
                        axis,
                        Number(event.target.value),
                      ),
                    });
                }}
              />
            </label>
          ))}
        </div>
      )}
      {layer.kind === "LogoProtection" && <p>保留此区域的原图像素。</p>}
      <label>
        不透明度 <output>{Math.round(layer.opacity * 100)}%</output>
        <input
          type="range"
          min={0}
          max={100}
          disabled={layer.locked}
          value={Math.round(layer.opacity * 100)}
          onChange={(event) =>
            onChange({
              ...layer,
              opacity: Number(event.target.value) / 100,
            } as LayeredSceneLayer)
          }
        />
      </label>
      {!layer.locked && (
        <label className="image-layer-visible">
          <input
            type="checkbox"
            checked={layer.visible}
            onChange={(event) =>
              onChange({
                ...layer,
                visible: event.target.checked,
              } as LayeredSceneLayer)
            }
          />{" "}
          显示图层
        </label>
      )}
    </fieldset>
  );
}

import { useState, type CSSProperties, type ReactNode } from "react";
import { useAssetMediaSource } from "../../shared/useAssetMediaSource";
import UiIcon from "../UiIcon";

export function ImageComparisonStage({
  first,
  second,
  labels,
  unavailable,
  position,
  onPosition,
  pencilNode,
}: {
  first: ReactNode;
  second: ReactNode;
  labels?: [string, string];
  unavailable?: ReactNode;
  position: number;
  onPosition: (value: number) => void;
  pencilNode?: string;
}) {
  return (
    <div
      className="compare-slider-stage"
      data-pencil-node={pencilNode}
      style={{ "--compare-position": `${position}%` } as CSSProperties}
    >
      {labels && (
        <div className="compare-slider-labels">
          <span>{labels[0]}</span>
          <span>{labels[1]}</span>
        </div>
      )}
      {unavailable ?? (
        <>
          <div className="compare-slider-image">{second}</div>
          <div className="compare-slider-image is-overlay">{first}</div>
          <span className="compare-divider" aria-hidden="true" />
          <span className="compare-handle" aria-hidden="true">
            <UiIcon name="move-horizontal" size={16} />
          </span>
          <input
            className="compare-range"
            type="range"
            min={0}
            max={100}
            value={position}
            aria-label="对比位置"
            aria-valuetext={`${position}%`}
            onPointerDown={(event) => event.stopPropagation()}
            onChange={(event) => onPosition(Number(event.target.value))}
            onKeyDown={(event) => {
              if (
                !event.shiftKey ||
                !["ArrowLeft", "ArrowRight"].includes(event.key)
              )
                return;
              event.preventDefault();
              onPosition(
                Math.max(
                  0,
                  Math.min(
                    100,
                    position + (event.key === "ArrowRight" ? 10 : -10),
                  ),
                ),
              );
            }}
          />
        </>
      )}
    </div>
  );
}

export function ImageComparisonPair({
  first,
  second,
  labels,
  pencilNode,
}: {
  first: string;
  second: string;
  labels?: [string, string];
  pencilNode?: string;
}) {
  const a = useAssetMediaSource(first);
  const b = useAssetMediaSource(second);
  const [position, setPosition] = useState(50);
  const [failed, setFailed] = useState<string>();
  const error =
    a.error || b.error || (failed && [a.url, b.url].includes(failed));
  const unavailable = error ? (
    <div className="compare-slider-failures" role="alert">
      对比图片无法读取
    </div>
  ) : !a.url || !b.url ? (
    <div className="compare-slider-failures" role="status">
      正在读取图片…
    </div>
  ) : undefined;
  return (
    <ImageComparisonStage
      first={
        <img
          src={a.url}
          alt={labels?.[0] ?? "A 原图"}
          draggable={false}
          onError={() => setFailed(a.url)}
        />
      }
      second={
        <img
          src={b.url}
          alt={labels?.[1] ?? "B 结果"}
          draggable={false}
          onError={() => setFailed(b.url)}
        />
      }
      labels={labels}
      unavailable={unavailable}
      position={position}
      onPosition={setPosition}
      pencilNode={pencilNode}
    />
  );
}

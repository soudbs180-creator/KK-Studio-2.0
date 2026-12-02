import { useLayoutEffect, useRef } from "react";
import { fitsResultTextLimit, type DemoResult } from "../../domain/canvasItems";
import type { LayeredArtboard } from "../../domain/layeredSceneModel.ts";
import LayeredArtworkPreview from "../canvas/LayeredArtworkPreview.tsx";
import UiIcon from "../UiIcon";
import CanvasAudioPlayer from "./CanvasAudioPlayer";
import { useCanvasMediaContent } from "../canvas/useCanvasMediaContent";

export default function ResultPreview({
  result,
  artboard,
  title,
  onPreview,
  mediaWidth,
  mediaHeight,
  onDimensions,
  onContentReadyChange,
  previewError = false,
  onPreviewError,
  editable,
  onTextChange,
}: {
  result: DemoResult;
  artboard?: LayeredArtboard;
  title: string;
  onPreview: () => void;
  mediaWidth?: number;
  mediaHeight?: number;
  onDimensions?: (width: number, height: number) => void;
  onContentReadyChange?: (ready: boolean) => void;
  previewError?: boolean;
  onPreviewError?: (failed: boolean) => void;
  editable?: boolean;
  onTextChange?: (text: string) => void;
}) {
  const image = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const mediaRef =
    result.kind === "audio" ? audio : result.kind === "video" ? video : image;
  const reportContentReady = useCanvasMediaContent<
    HTMLImageElement | HTMLMediaElement
  >(
    mediaRef,
    result.kind === "video" || result.kind === "audio"
      ? result.src
      : result.poster || result.src,
    result.kind === "audio" || result.kind === "text"
      ? undefined
      : onContentReadyChange,
  );
  useLayoutEffect(() => {
    const media = mediaRef.current;
    onPreviewError?.(
      Boolean(
        media &&
        media.currentSrc === media.src &&
        (media instanceof HTMLMediaElement
          ? media.error
          : media.complete && media.naturalWidth === 0),
      ),
    );
  }, [mediaRef, result.src, result.poster, onPreviewError]);
  const loaded = () => {
    if (reportContentReady()) onPreviewError?.(false);
  };
  const failed = () => {
    onContentReadyChange?.(false);
    onPreviewError?.(true);
  };
  if (result.kind === "text")
    return (
      <textarea
        className="canvas-card-text"
        aria-label="画布文本"
        value={result.text ?? ""}
        readOnly={!editable}
        onPointerDown={(event) => {
          if (editable) event.stopPropagation();
        }}
        onChange={(event) => {
          const field = event.currentTarget;
          if (!fitsResultTextLimit(field.value)) {
            field.setCustomValidity(
              "文案超过 32 KiB 保存上限，请缩短内容后再保存。",
            );
            field.reportValidity();
            return;
          }
          field.setCustomValidity("");
          onTextChange?.(field.value);
        }}
      />
    );
  const content = (
    <>
      {result.kind === "video" ? (
        <video
          ref={video}
          src={result.src}
          poster={result.poster}
          preload="metadata"
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
          onLoadedMetadata={loaded}
          onError={failed}
        />
      ) : (
        <img
          ref={image}
          src={result.poster ?? result.src}
          alt={title}
          draggable={false}
          onLoad={(event) => {
            loaded();
            if (result.kind === "image") {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (
                naturalWidth > 1 &&
                naturalHeight > 1 &&
                (naturalWidth !== mediaWidth || naturalHeight !== mediaHeight)
              )
                onDimensions?.(naturalWidth, naturalHeight);
            }
          }}
          onError={failed}
        />
      )}
      {result.kind !== "image" && (
        <span className="demo-preview-hint">
          <UiIcon name="play" size={16} />
        </span>
      )}
    </>
  );
  const preview =
    result.kind === "audio" ? (
      <CanvasAudioPlayer
        unavailable={previewError}
        source={result.src}
        title={title}
        onReady={onContentReadyChange}
        onError={failed}
      />
    ) : result.kind === "image" ? (
      <div
        className="demo-result-preview is-image"
        onDoubleClick={(event) => {
          event.stopPropagation();
          if (!previewError) onPreview();
        }}
      >
        {content}
        {artboard && <LayeredArtworkPreview artboard={artboard} embedded />}
      </div>
    ) : (
      <button
        className={`demo-result-preview is-${result.kind}`}
        aria-label={`预览${title}`}
        disabled={previewError}
        title={
          previewError ? "预览不可用，请到任务记录核对并恢复原件。" : undefined
        }
        onClick={onPreview}
      >
        {content}
      </button>
    );
  return (
    <>
      {preview}
      {previewError && (
        <p className="demo-description" role="status">
          预览不可用。请到任务记录核对并恢复原件；当前结果记录和归档引用已保留。
        </p>
      )}
    </>
  );
}

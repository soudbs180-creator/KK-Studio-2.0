import type { CreationTask } from "../../../packages/creation-contracts/index.ts";
import {
  canvasComparisonImage,
  type CanvasCollectionItem,
} from "../../domain/canvasItems";
import { useAssetMediaSource } from "../../shared/useAssetMediaSource";
import { ImageComparisonPair } from "../compare/ImageComparisonStage";
import type { EditorMode } from "./ImageEditorHeader";
import "../../styles/image-editor-results.css";

export function imageEditorOutputs(
  source: CanvasCollectionItem,
  mode: EditorMode | "all",
  tasks: CreationTask[],
  items: CanvasCollectionItem[],
) {
  const matches =
    source.assetId && mode !== "crop"
      ? tasks.filter((task) => {
          if (task.sourceItemId !== source.id || task.kind !== "image")
            return false;
          const capability = task.imageCapability;
          if (
            mode !== "redraw" &&
            capability &&
            capability.sourceAssetId === source.assetId &&
            (mode === "all" || capability.capabilityId === "image.upscale")
          )
            return true;
          return (
            mode !== "upscale" &&
            (task.imageEdit?.sourceAssetId === source.assetId ||
              task.imageEditContext?.originalAssetId === source.assetId)
          );
        })
      : [];
  const images = new Map<string, CanvasCollectionItem>();
  for (const task of matches) {
    for (const output of task.outputs ?? []) {
      if (output.status !== "succeeded" || !output.assetId) continue;
      const result = items.find(
        (item) =>
          item.assetId === output.assetId &&
          (item.id === task.resultItemId ||
            item.id.endsWith(`-${task.id}-result-${output.index + 1}`)),
      );
      if (result && result.id !== source.id && canvasComparisonImage(result))
        images.set(result.id, result);
    }
    if (!task.outputs?.length && task.status === "succeeded") {
      const result = items.find((item) => item.id === task.resultItemId);
      if (
        result?.assetId &&
        result.id !== source.id &&
        canvasComparisonImage(result)
      )
        images.set(result.id, result);
    }
  }
  return {
    images: [...images.values()],
    processing: matches.some(
      (task) => task.status === "queued" || task.status === "running",
    ),
  };
}

function ResultImage({
  item,
  thumbnail = false,
}: {
  item: CanvasCollectionItem;
  thumbnail?: boolean;
}) {
  const asset = useAssetMediaSource(canvasComparisonImage(item));
  return asset.url ? (
    <img src={asset.url} alt={thumbnail ? "" : item.title} draggable={false} />
  ) : (
    <span role={thumbnail ? undefined : "status"}>
      {asset.error || "正在读取…"}
    </span>
  );
}

export function ImageEditorResultPreview({
  source,
  result,
  comparing,
  onCompare,
  onBack,
}: {
  source: CanvasCollectionItem;
  result: CanvasCollectionItem;
  comparing: boolean;
  onCompare: () => void;
  onBack: () => void;
}) {
  const original = canvasComparisonImage(source);
  const output = canvasComparisonImage(result);
  return (
    <section
      className="image-editor-result-preview"
      aria-label="编辑结果预览"
      data-pencil-node="c77VI"
    >
      <div className="image-editor-result-media" data-pencil-node="o1nBa">
        {comparing && original && output ? (
          <ImageComparisonPair
            first={original}
            second={output}
            labels={["A 原图", "B 结果"]}
          />
        ) : (
          <ResultImage item={result} />
        )}
      </div>
      <div
        className="image-edit-view"
        role="group"
        aria-label="结果预览工具"
        data-pencil-node="g0rQ8"
      >
        <button type="button" className="ui-button" onClick={onBack}>
          返回编辑
        </button>
        {original && (
          <button
            type="button"
            className="ui-button"
            aria-pressed={comparing}
            onClick={onCompare}
            data-kk-action="image-edit.toggle-compare"
          >
            查看前后对比
          </button>
        )}
      </div>
    </section>
  );
}

export default function ImageEditorResults({
  images,
  processing,
  selected,
  onSelect,
  onUse,
}: {
  images: CanvasCollectionItem[];
  processing: boolean;
  selected?: CanvasCollectionItem;
  onSelect: (item: CanvasCollectionItem) => void;
  onUse?: () => void;
}) {
  if (!images.length) return null;
  return (
    <div className="image-editor-result-footer">
      <div
        className="image-editor-result-strip"
        role="group"
        aria-label="已完成结果"
        data-pencil-node="U0NVUO"
      >
        {images.map((item) => (
          <button
            key={item.id}
            type="button"
            className="image-editor-result-option"
            aria-pressed={item.id === selected?.id}
            onClick={() => onSelect(item)}
            aria-label={`查看结果 ${item.title}`}
          >
            <span className="image-editor-result-thumbnail">
              <ResultImage item={item} thumbnail />
            </span>
            <span className="image-editor-result-label">
              <strong>{item.title} · 已完成</strong>
              {processing && <small>其他图片继续处理</small>}
            </span>
          </button>
        ))}
      </div>
      {selected && onUse && (
        <button
          type="button"
          className="kk-button kk-button--primary"
          onClick={onUse}
        >
          使用此结果
        </button>
      )}
    </div>
  );
}

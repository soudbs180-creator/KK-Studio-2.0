import React, { useContext, useState } from "react";
import { useAssetMediaSource } from "../../shared/useAssetMediaSource";
import UiIcon from "../UiIcon.tsx";
import { startImageDrag, endImageDrag } from "../../domain/canvasMediaDrag";

import { CanvasMessageOrigin } from "./CanvasMessageOrigin";

export interface ChatImageCardProps {
  src: string;
  alt?: string;
  messageId?: string;
  sourceNodeId?: string;
  status?: "pending" | "completed" | "failed";
  prompt?: string;
  onPreview?: (src: string) => void;
  onSetReference?: (src: string) => void;
  onDownload?: (src: string) => void;
}

export default function ChatImageCard({
  src,
  messageId,
  sourceNodeId,
  alt = "AI 生成图片",
  status = "completed",
  prompt,
  onPreview,
  onSetReference,
  onDownload,
}: ChatImageCardProps) {
  const canvas = useContext(CanvasMessageOrigin);
  const linked = canvas?.items.filter(
    (item) => messageId && item.sourceMessageId === messageId,
  );
  const sameAsset = canvas?.items.filter(
    (item) => item.preview === src || item.result?.src === src,
  );
  const origin =
    canvas?.items.find((item) => item.id === sourceNodeId) ??
    (linked?.length === 1 ? linked[0] : undefined) ??
    (sameAsset?.length === 1 ? sameAsset[0] : undefined);
  const { url, error } = useAssetMediaSource(src);
  const [imageState, setImageState] = useState<{ url: string; ok: boolean }>();
  const loaded = Boolean(imageState && imageState.url === url);
  const failed =
    status === "failed" || Boolean(error) || (loaded && !imageState?.ok);
  const canDrag = status === "completed" && Boolean(url) && !failed;

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onDownload) {
      onDownload(url);
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = `kk-generation-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSetRef = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSetReference?.(url);
  };

  return (
    <div
      className={`chat-image-card ${status} ${loaded ? "is-loaded" : ""}`}
      draggable={canDrag}
      onDragStart={(e) =>
        canDrag &&
        startImageDrag(e.dataTransfer, {
          title: alt,
          messageId,
          src,
          assetId: src.startsWith("kk-asset:") ? src.slice(9) : undefined,
        })
      }
      onDragEnd={endImageDrag}
      onClick={() => onPreview?.(url)}
      role="button"
      tabIndex={0}
      aria-label={`查看图片：${alt}`}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          onPreview?.(url);
        }
      }}
    >
      {/* 正在生成骨架状态 */}
      {status === "pending" && !loaded && (
        <div className="chat-image-skeleton" aria-live="polite">
          <span className="chat-image-spinner" aria-hidden="true" />
          <span className="chat-image-skeleton-text">正在渲染生成中…</span>
        </div>
      )}

      {/* 图片实体 */}
      {url && !failed && (
        <img
          draggable={false}
          src={url}
          alt={alt}
          className="chat-image-thumb"
          loading="lazy"
          onLoad={() => setImageState({ url, ok: true })}
          onError={() => setImageState({ url, ok: false })}
        />
      )}

      {/* 失败重试状态 */}
      {failed && (
        <div className="chat-image-error">
          <UiIcon name="close" size={20} />
          <span>图片生成或加载失败</span>
        </div>
      )}

      {/* 悬停与移动端操作遮罩 */}
      <div className="chat-image-actions">
        {canvas && origin && (
          <button
            type="button"
            className="chat-image-btn"
            onClick={(e) => {
              e.stopPropagation();
              canvas.locate(origin.id);
            }}
          >
            定位原对象
          </button>
        )}
        {onSetReference && (
          <button
            type="button"
            className="chat-image-btn"
            title="设为主体参考图"
            onClick={handleSetRef}
          >
            <UiIcon name="image" size={12} />
            <span>设为参考</span>
          </button>
        )}
        <button
          type="button"
          className="chat-image-btn"
          title="全屏放大查看"
          onClick={(e) => {
            e.stopPropagation();
            onPreview?.(url);
          }}
        >
          <UiIcon name="eye" size={12} />
          <span>放大</span>
        </button>
        <button
          type="button"
          className="chat-image-btn"
          title="下载图片"
          onClick={handleDownload}
        >
          <UiIcon name="download" size={12} />
          <span>下载</span>
        </button>
      </div>

      {prompt && <div className="chat-image-prompt-badge">{prompt}</div>}
    </div>
  );
}

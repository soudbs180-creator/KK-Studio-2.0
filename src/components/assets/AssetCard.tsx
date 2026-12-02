import { useEffect, useRef, useState } from "react";
import UiIcon from "../UiIcon";
import { startImageDrag, endImageDrag } from "../../domain/canvasMediaDrag";
import type { Asset } from "../../domain/assets";
import { getAssetTags } from "../../domain/assets";
import type { AssetArchiveState } from "../../features/creation/index.ts";

export default function AssetCard({
  asset,
  selected,
  view = "grid",
  onSelect,
  onOpen,
  multi = false,
  docked,
  loadPreview,
}: {
  asset: Asset;
  selected: boolean;
  view?: "grid" | "list";
  onSelect: () => void;
  onOpen: () => void;
  multi?: boolean;
  docked?: boolean;
  loadPreview?: AssetArchiveState["loadPreview"];
}) {
  const host = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (asset.src || !(asset.sha256 || asset.storedAssetId) || !loadPreview)
      return;
    let request: AbortController | undefined;
    let visible = false;
    const update = (nextVisible: boolean) => {
      if (visible === nextVisible) return;
      visible = nextVisible;
      request?.abort();
      if (!visible) {
        setPreview("");
        return;
      }
      const current = new AbortController();
      request = current;
      void loadPreview(asset.id, current.signal, asset.type)
        .then((src) => {
          if (!current.signal.aborted) {
            setPreview(src ?? "");
            setFailed(false);
          }
        })
        .catch(() => {
          if (!current.signal.aborted) setFailed(true);
        });
    };
    if (typeof IntersectionObserver === "undefined") update(true);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => update(entries.some((entry) => entry.isIntersecting)),
            { rootMargin: "160px" },
          );
    if (host.current) observer?.observe(host.current);
    return () => {
      request?.abort();
      observer?.disconnect();
    };
  }, [
    asset.id,
    asset.src,
    asset.sha256,
    asset.storedAssetId,
    asset.type,
    attempt,
    loadPreview,
  ]);
  const retry = () => {
    if (asset.src) setFailed(false);
    setAttempt((value) => value + 1);
  };
  const src = asset.src || preview;
  const labels = {
    image: "图片",
    video: "视频",
    audio: "音频",
    text: "文案",
    subject: "主体",
  };
  const meta = [labels[asset.type], getAssetTags(asset)[0]]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      ref={host}
      className="asset-card"
      data-pencil-node={view === "list" ? "ufoNk" : "QdLdX"}
      data-asset-key={asset.id}
      draggable={
        !multi &&
        ["image", "audio", "video"].includes(asset.type) &&
        Boolean(asset.storedAssetId || asset.sha256 || asset.src)
      }
      onDragStart={(e) =>
        startImageDrag(e.dataTransfer, {
          title: asset.name,
          kind:
            asset.type === "audio" || asset.type === "video"
              ? asset.type
              : "image",
          assetId: asset.storedAssetId ?? (asset.sha256 ? asset.id : undefined),
          src: asset.src,
        })
      }
      onDragEnd={endImageDrag}
      aria-label={`选择 ${asset.name}`}
      role={multi ? "checkbox" : undefined}
      aria-checked={multi ? selected : undefined}
      aria-pressed={multi ? undefined : selected}
      title={failed ? "预览读取失败；点击或按 Enter 重试" : undefined}
      onClick={() => {
        onSelect();
        if (failed) retry();
      }}
      onDoubleClick={docked ? onOpen : undefined}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          if (multi) onSelect();
          else if (failed) retry();
          else onOpen();
        }
      }}
    >
      {multi && (
        <span className="asset-selection-mark" aria-hidden="true">
          {selected && <UiIcon name="check" size={16} />}
        </span>
      )}
      <span className="asset-thumbnail">
        {asset.isAiGenerated && <span className="asset-ai-label">AI</span>}
        {failed ? (
          <span role="status">预览读取失败，点击重试</span>
        ) : src ? (
          <img
            key={attempt}
            src={src}
            alt=""
            loading="lazy"
            draggable={false}
            onError={() => setFailed(true)}
          />
        ) : (
          asset.type !== "subject" && (
            <span className="asset-icon">
              <UiIcon name="image" size={24} />
            </span>
          )
        )}
      </span>
      <span className="asset-card-label">
        <span className="asset-name">{asset.name}</span>
        <small>{meta}</small>
      </span>
    </button>
  );
}

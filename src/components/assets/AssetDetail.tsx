import { useEffect, useState, type ReactNode } from "react";
import UiIcon from "../UiIcon";
import type { Asset } from "../../domain/assets";
import { AssetEvaluationEditor } from "./AssetEvaluationEditor.tsx";
import type { AssetPanelProps } from "./AssetPanel.types.ts";
import AssetProvenanceDetail from "./AssetProvenanceDetail";

export default function AssetDetail({
  detail,
  assets,
  loading,
  error,
  onBack,
  onRetry,
  inCollection,
  onToggleCollection,
  backIcon,
  reviewProject,
  saveReview,
}: {
  detail: Asset;
  assets: Asset[];
  loading: boolean;
  error: string;
  onBack: () => void;
  onRetry: () => void;
  inCollection: boolean;
  onToggleCollection: () => void;
  backIcon: ReactNode;
  reviewProject?: AssetPanelProps["project"];
  saveReview?: AssetPanelProps["onSaveReview"];
}) {
  const [decodeError, setDecodeError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => setDecodeError(false), [detail.id, detail.src]);
  const originalId = detail.storedAssetId ?? detail.id;
  const mediaProps = { src: detail.src, onError: () => setDecodeError(true) };
  return (
    <aside
      className="asset-detail"
      aria-label="选中资产详情"
      data-pencil-node="q4eiN"
    >
      <button className="text-button" onClick={onBack}>
        {backIcon} 返回资产
      </button>
      <h3>{detail.name}</h3>
      <div className="asset-large-preview">
        {detail.type === "text" && detail.text ? (
          <pre className="asset-text-preview">{detail.text}</pre>
        ) : detail.src && !decodeError ? (
          detail.src.startsWith("data:audio/") ? (
            <audio
              key={attempt}
              {...mediaProps}
              aria-label={detail.name}
              controls
            />
          ) : detail.type === "video" ||
            detail.src.startsWith("data:video/") ? (
            <video
              key={attempt}
              {...mediaProps}
              aria-label={detail.name}
              controls
            />
          ) : (
            <img key={attempt} {...mediaProps} alt={detail.name} />
          )
        ) : (
          <span className="asset-icon">
            <UiIcon name="image" size={24} />
          </span>
        )}
      </div>
      {loading && <p role="status">正在读取素材原件…</p>}
      {(error || decodeError) && (
        <p role="alert">
          {error || "素材无法解码，原件已保留。"}{" "}
          <button
            className="text-button"
            onClick={() => {
              setDecodeError(false);
              setAttempt((value) => value + 1);
              onRetry();
            }}
          >
            重新读取原件
          </button>
        </p>
      )}
      {reviewProject &&
        saveReview &&
        /^asset-[a-f0-9]{24}$/.test(originalId) && (
          <AssetEvaluationEditor
            key={reviewProject.id + originalId}
            assetId={originalId}
            previous={reviewProject.visualInputs?.assetReviews?.find(
              (r) => r.evaluation.assetId === originalId,
            )}
            save={saveReview}
          />
        )}
      <AssetProvenanceDetail
        asset={detail}
        childIds={assets
          .filter((asset) => asset.parentId === detail.id)
          .map((asset) => asset.id)}
        inCollection={inCollection}
        onToggleCollection={onToggleCollection}
      />
    </aside>
  );
}

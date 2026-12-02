import { useEffect, useRef } from "react";
import type { VisualInputImage } from "./ProductProfileForm";
import ProductStandardImageField from "./ProductStandardImageField";
import { Button } from "./ui";

export default function ProductImageAnalysisForm({
  images,
  busy,
  onAnalyze,
  onCancel,
}: {
  images: VisualInputImage[];
  busy: boolean;
  onAnalyze(assetId: string, signal: AbortSignal): Promise<void>;
  onCancel(): void;
}) {
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  return (
    <form
      className="visual-inputs-group"
      data-pencil-node="eMdJl"
      onSubmit={(event) => {
        event.preventDefault();
        const assetId = String(
          new FormData(event.currentTarget).get("canonical") ?? "",
        );
        if (!assetId || active.current) return;
        const controller = new AbortController();
        active.current = controller;
        void onAnalyze(assetId, controller.signal).finally(() => {
          if (active.current === controller) active.current = null;
        });
      }}
    >
      <fieldset disabled={busy} className="visual-inputs-group">
        <ProductStandardImageField images={images} />
        <div className="visual-inputs-actions">
          <Button type="submit" variant="primary" heightTier="40px">
            生成档案草稿
          </Button>
          <Button
            type="button"
            variant="secondary"
            heightTier="40px"
            disabled={busy}
            onClick={onCancel}
          >
            返回
          </Button>
        </div>
      </fieldset>
      <p className="stage-plan-guidance">
        确认后向所示视觉模型发送一张标准图。
      </p>
    </form>
  );
}

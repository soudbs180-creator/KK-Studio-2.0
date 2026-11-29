import { useState } from "react";
import {
  CONFIRMED_REFERENCE_FEATURES,
  REFERENCE_USE_LABELS,
  type ConfirmedVisualReference,
} from "../../packages/creation-contracts/index.ts";
import { useAssetMediaSource } from "../shared/useAssetMediaSource.ts";
import type { VisualInputImage } from "./ProductProfileForm";
import type { ProjectVisualInputActions } from "./ProjectVisualInputs";
import { Button } from "./ui";

const uses = Object.keys(
  REFERENCE_USE_LABELS,
) as ConfirmedVisualReference["role"][];
const scopes: Record<ConfirmedVisualReference["role"], string> = {
  product_identity: "只影响产品结构、比例和固有配色",
  composition: "只影响主体落位和留白",
  style: "只影响整体色调和影调",
  material: "只影响表面质感和反光",
  pose: "只影响动作和握持关系",
  background: "只影响场景环境和台面",
};

export function VisualInputThumbnail({ assetId }: { assetId: string }) {
  const source = useAssetMediaSource(`kk-asset:${assetId}`);
  if (source.error)
    return <span className="stage-plan-guidance">原图缺失</span>;
  return source.url ? (
    <img className="visual-inputs-thumbnail" src={source.url} alt="" />
  ) : null;
}

export default function VisualReferenceEditor({
  images,
  references,
  busy,
  referenceOpen,
  setReferenceOpen,
  actions,
  run,
  setError,
}: {
  images: VisualInputImage[];
  references: ConfirmedVisualReference[];
  busy: boolean;
  referenceOpen: boolean;
  setReferenceOpen(open: boolean): void;
  actions: Pick<ProjectVisualInputActions, "saveReferences">;
  run(action: () => Promise<void>, success?: string): Promise<void>;
  setError(message: string): void;
}) {
  const [assetId, setAssetId] = useState("");
  const [role, setRole] =
    useState<ConfirmedVisualReference["role"]>("composition");
  const [feature, setFeature] = useState("");
  function saveReference() {
    if (
      references.some((ref) => ref.role === role && ref.assetId !== assetId)
    ) {
      setError("该用途已有参考图，请先移除原有绑定。");
      return;
    }
    void run(async () => {
      await actions.saveReferences(
        [
          ...references.filter((ref) => ref.assetId !== assetId),
          { assetId, role, feature },
        ],
        references,
      );
      setReferenceOpen(false);
    }, "参考图用途已保存。");
  }

  return (
    <section
      className="visual-inputs-group"
      aria-label="参考图用途"
      data-pencil-node="gNqIA"
    >
      <h3>参考图用途</h3>
      {references.length > 0 && (
        <ul className="visual-inputs-list">
          {references.map((ref) => (
            <li key={ref.assetId} className="visual-inputs-row">
              <VisualInputThumbnail assetId={ref.assetId} />
              <div>
                <strong>
                  {images.find(({ id }) => id === ref.assetId)?.title ??
                    "已归档参考图"}
                </strong>
                <p>
                  {REFERENCE_USE_LABELS[ref.role]} · {ref.feature}
                </p>
                <p className="stage-plan-guidance">{scopes[ref.role]}</p>
              </div>
              <Button
                type="button"
                variant="secondary"
                heightTier="40px"
                disabled={busy}
                aria-label={`移除${REFERENCE_USE_LABELS[ref.role]}参考`}
                onClick={() =>
                  void run(
                    () =>
                      actions.saveReferences(
                        references.filter(
                          (item) => item.assetId !== ref.assetId,
                        ),
                        references,
                      ),
                    "参考绑定已移除。",
                  )
                }
              >
                移除
              </Button>
            </li>
          ))}
        </ul>
      )}
      {referenceOpen ? (
        <form
          className="visual-inputs-group"
          onSubmit={(event) => {
            event.preventDefault();
            saveReference();
          }}
        >
          <fieldset disabled={busy} className="visual-inputs-group">
            <label>
              参考原图
              <select
                value={assetId}
                required
                onChange={(event) => setAssetId(event.target.value)}
              >
                <option value="">从当前画布选择</option>
                {images.map(({ id, title }) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <div className="visual-inputs-fields">
              <label>
                指定用途
                <select
                  value={role}
                  onChange={(event) => {
                    setRole(
                      event.target.value as ConfirmedVisualReference["role"],
                    );
                    setFeature("");
                  }}
                >
                  {uses.map((value) => (
                    <option key={value} value={value}>
                      {REFERENCE_USE_LABELS[value]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                确认要点
                <select
                  value={feature}
                  required
                  onChange={(event) => setFeature(event.target.value)}
                >
                  <option value="">选择从这张图采用的要点</option>
                  {CONFIRMED_REFERENCE_FEATURES[role].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="stage-plan-guidance">{scopes[role]}</p>
          </fieldset>
          <div className="visual-inputs-actions">
            <Button
              type="button"
              variant="secondary"
              heightTier="40px"
              disabled={busy}
              onClick={() => setReferenceOpen(false)}
            >
              取消指定
            </Button>
            <Button
              type="submit"
              variant="primary"
              heightTier="40px"
              disabled={busy}
            >
              保存参考用途
            </Button>
          </div>
        </form>
      ) : (
        <Button
          type="button"
          variant="secondary"
          heightTier="40px"
          disabled={busy || !images.length}
          onClick={() => {
            setAssetId("");
            setFeature("");
            setRole("composition");
            setReferenceOpen(true);
          }}
        >
          指定参考图用途
        </Button>
      )}
    </section>
  );
}

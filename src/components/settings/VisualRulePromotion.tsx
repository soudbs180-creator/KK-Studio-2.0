import { useState, type FormEvent } from "react";
import type { VisualDnaProfile } from "../../../packages/creation-contracts/index.ts";
import type { CreationProject } from "../../domain/creationTypes.ts";
import {
  approvedVisualRuleSamples,
  prepareWhitespacePromotion,
} from "../../domain/visualRuleEvidence.ts";
import { loadStoredAsset } from "../../features/creation/index.ts";
import { useAssetMediaSource } from "../../shared/useAssetMediaSource.ts";
import { Button, Input, Select } from "../ui";
import VisualAcceptanceCandidates from "./VisualAcceptanceCandidates";

type Promotion = ReturnType<typeof prepareWhitespacePromotion>;
const scopes = {
  project: "当前项目",
  product: "所选产品",
  user_global: "我的全局",
} as const;
type Scope = keyof typeof scopes;

export default function VisualRulePromotion({
  profile,
  project,
  product,
  busy,
  onApprove,
}: {
  profile: VisualDnaProfile;
  project: CreationProject;
  product?: { productId: string; name: string };
  busy: boolean;
  onApprove(
    promotion: Pick<Promotion, "candidate" | "approval">,
  ): Promise<void>;
}) {
  const samples = approvedVisualRuleSamples(project);
  const [reportId, setReportId] = useState("");
  const [scope, setScope] = useState<Scope>("project");
  const [preview, setPreview] = useState<Promotion>();
  const [error, setError] = useState("");
  const selected = samples.find((sample) => sample.reportId === reportId);
  const thumbnail = useAssetMediaSource(
    selected && `kk-asset:${selected.assetId}`,
  );

  function evaluate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setError("");
    try {
      setPreview(
        prepareWhitespacePromotion(profile, project, {
          reportId,
          scope,
          productId: product?.productId,
          minimum: Number(values.get("minimum")),
          measured: Number(values.get("measured")),
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法评估规则。");
    }
  }

  async function approve(promotion: Promotion) {
    try {
      const exists = approvedVisualRuleSamples(project).some(
        (item) =>
          item.reportId === promotion.evidence.reportId &&
          item.assetId === promotion.evidence.assetId,
      );
      const asset =
        exists && (await loadStoredAsset(promotion.evidence.assetId));
      if (!asset || !asset.mime.startsWith("image/"))
        throw new Error("已验收的样本原图无法读取。");
      setError("");
      await onApprove(promotion);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "晋升失败，请重新读取档案。",
      );
    }
  }

  return (
    <>
      <VisualAcceptanceCandidates
        profile={profile}
        project={project}
        busy={busy}
        onApprove={onApprove}
      />
      <details className="settings-usage-guide" data-pencil-node="y1uOK">
        <summary>手动评估留白规则</summary>
        {!samples.length ? (
          <p>当前项目还没有已通过独立审核并验收的作品。</p>
        ) : (
          <form className="visual-inputs-group" onSubmit={evaluate}>
            <Select
              aria-label="已验收作品"
              selectHeight="40px"
              value={reportId}
              disabled={busy}
              onChange={(value) => {
                setReportId(value);
                setPreview(undefined);
              }}
              options={[
                { value: "", label: "选择已验收作品" },
                ...samples.map(({ reportId, title }) => ({
                  value: reportId,
                  label: title,
                })),
              ]}
            />
            {thumbnail.url && (
              <img
                className="visual-inputs-thumbnail"
                src={thumbnail.url}
                alt="样本原图"
              />
            )}
            <Select
              aria-label="晋升适用范围"
              selectHeight="40px"
              value={scope}
              disabled={busy}
              onChange={(value) => {
                setScope(value);
                setPreview(undefined);
              }}
              options={[
                { value: "project", label: scopes.project },
                {
                  value: "product",
                  label: product?.name ?? scopes.product,
                  disabled:
                    !product ||
                    !selected?.productIds.includes(product.productId),
                },
                { value: "user_global", label: scopes.user_global },
              ]}
            />
            <div className="visual-inputs-fields">
              <label>
                规则最低留白（%）
                <Input
                  inputHeight="40px"
                  type="number"
                  name="minimum"
                  min="1"
                  max="100"
                  required
                  onChange={() => setPreview(undefined)}
                  disabled={busy}
                />
              </label>
              <label>
                样本实测留白（%）
                <Input
                  inputHeight="40px"
                  type="number"
                  name="measured"
                  min="0"
                  max="100"
                  required
                  onChange={() => setPreview(undefined)}
                  disabled={busy}
                />
              </label>
            </div>
            <Button
              type="submit"
              variant="secondary"
              heightTier="40px"
              disabled={busy || !selected}
            >
              评估留白规则
            </Button>
            {preview && (
              <section className="visual-inputs-group" aria-label="晋升评估">
                <h4>{preview.candidate.statement}</h4>
                <p>
                  {scopes[preview.candidate.scope as Scope]} · 样本「
                  {preview.evidence.title}」
                </p>
                <p>
                  人工核实留白{" "}
                  {Math.round(preview.benchmark.whitespaceRatio * 100)}% ·{" "}
                  {preview.evaluation.passed ? "评估通过" : "评估未通过"}
                </p>
                {preview.evaluation.regressions.map((reason) => (
                  <p key={reason}>{reason}</p>
                ))}
                {preview.candidate.conflictsWithRuleIds.length > 0 && (
                  <p>
                    批准时将停用同范围的冲突规则
                    {profile.rules
                      .filter(({ id }) =>
                        preview.candidate.conflictsWithRuleIds.includes(id),
                      )
                      .map(({ title }) => title)
                      .join("、")}
                  </p>
                )}
                <Button
                  type="button"
                  variant="primary"
                  heightTier="40px"
                  disabled={busy || !preview.evaluation.passed}
                  onClick={() => void approve(preview)}
                >
                  批准晋升
                </Button>
              </section>
            )}
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </details>
    </>
  );
}

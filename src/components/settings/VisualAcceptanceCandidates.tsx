import { useEffect, useState } from "react";
import type { VisualDnaProfile } from "../../../packages/creation-contracts/index.ts";
import type { CreationProject } from "../../domain/creationTypes.ts";
import {
  proposeVisualAcceptanceCandidate,
  recentVisualAcceptanceSamples,
  type MeasuredVisualAcceptance,
  type VisualAcceptanceSample,
} from "../../domain/visualAcceptanceCandidate.ts";
import { measureVisualWhitespace } from "../../domain/measureVisualWhitespace.ts";
import { loadStoredAsset } from "../../features/creation/index.ts";
import {
  context2d,
  decodeImage,
  makeCanvas,
} from "../../features/image-edit/index.ts";
import { Button } from "../ui";

type Proposal = NonNullable<
  ReturnType<typeof proposeVisualAcceptanceCandidate>
>;

async function measure(
  sample: VisualAcceptanceSample,
  signal: AbortSignal,
): Promise<MeasuredVisualAcceptance> {
  try {
    const asset = await loadStoredAsset(sample.assetId);
    if (!asset?.mime.startsWith("image/")) throw new Error("样本原图不可用");
    const source = await decodeImage(asset.preview, signal);
    const scale = Math.min(1, 256 / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    const thumbnail = makeCanvas(width, height);
    const ctx = context2d(thumbnail);
    ctx.drawImage(source, 0, 0, width, height);
    source.width = 1;
    return {
      ...sample,
      measurement: measureVisualWhitespace(
        ctx.getImageData(0, 0, width, height).data,
        width,
        height,
      ),
    };
  } catch {
    signal.throwIfAborted();
    return {
      ...sample,
      measurement: { status: "unverified", reason: "无法读取样本归档原图。" },
    };
  }
}

export default function VisualAcceptanceCandidates({
  project,
  profile,
  busy,
  onApprove,
}: {
  project: CreationProject;
  profile: VisualDnaProfile;
  busy: boolean;
  onApprove(proposal: Pick<Proposal, "candidate" | "approval">): Promise<void>;
}) {
  const [state, setState] = useState<{
    profile: VisualDnaProfile;
    project: CreationProject;
    samples: MeasuredVisualAcceptance[];
  }>();
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const samples: MeasuredVisualAcceptance[] = [];
      for (const sample of recentVisualAcceptanceSamples(project, profile)) {
        if (controller.signal.aborted) return;
        samples.push(await measure(sample, controller.signal));
      }
      if (!controller.signal.aborted) setState({ profile, project, samples });
    })().catch((cause: unknown) => {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "读取候选失败。");
    });
    return () => controller.abort();
  }, [profile, project]);
  const samples =
    state?.profile === profile && state.project === project
      ? state.samples
      : undefined;
  const proposal =
    samples && proposeVisualAcceptanceCandidate(project.id, profile, samples);

  async function approve(preview: Proposal) {
    setChecking(true);
    setError("");
    try {
      const sourceIds = new Set(
        recentVisualAcceptanceSamples(project, profile).map(
          ({ reportId }) => reportId,
        ),
      );
      for (const { sampleId, assetId } of preview.approval.benchmarkSamples) {
        if (
          !sourceIds.has(sampleId) ||
          !(await loadStoredAsset(assetId))?.mime.startsWith("image/")
        )
          throw new Error("验收记录或样本已变更，请重新打开候选。");
      }
      await onApprove(preview);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "批准晋升失败。");
    } finally {
      setChecking(false);
    }
  }

  return (
    <details className="settings-usage-guide" data-pencil-node="Dh2st">
      <summary>验收反馈候选</summary>
      <div className="visual-inputs-group">
        {samples === undefined && !error && (
          <p role="status">正在测量归档样本…</p>
        )}
        {samples?.length === 0 && <p>暂无可分析的新验收记录。</p>}
        {!!samples?.length && (
          <>
            <p>
              范围为当前项目「{project.name}
              」。留白按与背景同色且连通外缘的面积估算。
            </p>
            {proposal ? (
              <section
                className="visual-inputs-group"
                aria-label="自动留白候选"
              >
                <h4>{proposal.candidate.statement}</h4>
                <p>
                  {proposal.candidate.distinctTaskCount} 份独立验收 ·{" "}
                  {proposal.evaluation.passed ? "待批准" : "继续观察"}
                </p>
                {proposal.evaluation.regressions.map((reason) => (
                  <p key={reason}>{reason}</p>
                ))}
                {!!proposal.candidate.conflictsWithRuleIds.length && (
                  <p>
                    批准后将停用同范围冲突规则
                    {profile.rules
                      .filter(({ id }) =>
                        proposal.candidate.conflictsWithRuleIds.includes(id),
                      )
                      .map(({ title }) => title)
                      .join("、")}
                  </p>
                )}
                <Button
                  type="button"
                  variant="primary"
                  heightTier="40px"
                  disabled={busy || checking || !proposal.evaluation.passed}
                  onClick={() => void approve(proposal)}
                >
                  批准验收候选
                </Button>
              </section>
            ) : (
              <p>当前测量结果尚未形成可提高留白下限的候选。</p>
            )}
            <ul className="visual-inputs-list" aria-label="验收来源和测量结果">
              {samples.map(({ reportId, title, approvedAt, measurement }) => (
                <li key={reportId}>
                  <details className="settings-usage-guide">
                    <summary>
                      {title} ·{" "}
                      {measurement.status === "measured"
                        ? `估算留白 ${(measurement.ratio * 100).toFixed(1)}%`
                        : "未验证"}
                    </summary>
                    <p>
                      用户已验收 ·{" "}
                      {new Date(approvedAt).toLocaleDateString("zh-CN")}
                    </p>
                    <p>审核记录 {reportId}</p>
                    {measurement.status === "unverified" && (
                      <p>{measurement.reason}</p>
                    )}
                  </details>
                </li>
              ))}
            </ul>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}

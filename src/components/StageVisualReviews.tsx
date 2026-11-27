import { useEffect, useId, useRef, useState } from "react";
import type { Stage, StagePlan } from "../domain/stagePlan.ts";
import {
  isDirectionReview,
  visualDirectionRows,
} from "../features/agent/index.ts";
import { loadAssetPreview } from "../features/creation/index.ts";
import { Button } from "./ui";
import ReportDetails, {
  StageVisualReportBody,
  visualVerdictLabels,
} from "./StageVisualReportDetails";

function DirectionPreview({
  assetId,
  title,
}: {
  assetId?: string;
  title: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    setPreview(null);
    if (assetId)
      void loadAssetPreview(assetId, "image/png", abort.signal)
        .then((result) => {
          if (!abort.signal.aborted) setPreview(result);
        })
        .catch(() => {});
    return () => abort.abort();
  }, [assetId]);
  return preview ? (
    <img
      className="stage-direction-preview"
      src={preview}
      alt={`${title}草稿`}
    />
  ) : null;
}

export default function StageVisualReviews({
  plan,
  stage,
  canSelect,
  onSelect,
}: {
  plan: StagePlan;
  stage: Stage;
  canSelect: boolean;
  onSelect: (reportId: string) => void;
}) {
  const [openStepId, setOpenStepId] = useState<string>();
  const reportPanelId = useId();
  const reportPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (openStepId) reportPanel.current?.scrollIntoView({ block: "nearest" });
  }, [openStepId]);
  if (!stage.workItems.some(({ visualStep }) => visualStep?.kind === "review"))
    return null;
  const archive = plan.visual?.reviewReports ?? [];
  const receiptIds = new Set(
    stage.workItems.flatMap(
      ({ visualReviewReceipts }) =>
        visualReviewReceipts?.map(({ reportId }) => reportId) ?? [],
    ),
  );
  const comparison = isDirectionReview(plan, stage);
  const rows = comparison ? visualDirectionRows(plan) : [];
  const recommended = rows.find(({ grade }) => grade === "A");
  const opened = rows.find(({ stepId }) => stepId === openStepId);
  const visibleReportIds = new Set(
    rows.flatMap(({ versions }) => versions.map(({ reportId }) => reportId)),
  );
  const historical = comparison
    ? archive.filter(({ reportId }) => !visibleReportIds.has(reportId))
    : archive.filter(({ reportId }) => !receiptIds.has(reportId));
  if (!comparison && !receiptIds.size && !historical.length) return null;
  return (
    <>
      {comparison ? (
        <ul
          className="stage-work-items stage-direction-grid"
          aria-label="方向草稿对照"
          data-pencil-node="dQn1L"
        >
          {rows.map((row) => {
            const title = `方向 ${row.letter}`;
            const label = `${title} · ${row.title}`;
            const selected =
              plan.visual?.directionSelection?.draftStepId === row.stepId;
            return (
              <li key={row.stepId} aria-label={label}>
                <strong>{label}</strong>
                <DirectionPreview assetId={row.assetId} title={title} />
                <p>
                  {selected
                    ? "已选定"
                    : row.report
                      ? row.grade === "C"
                        ? "硬约束拦截"
                        : visualVerdictLabels[row.report.verdict]
                      : "等待审核"}
                  {!selected && recommended?.stepId === row.stepId && " · 推荐"}
                </p>
                {row.report && (
                  <Button
                    variant="ghost"
                    heightTier="40px"
                    aria-expanded={openStepId === row.stepId}
                    aria-controls={reportPanelId}
                    onClick={() =>
                      setOpenStepId(
                        openStepId === row.stepId ? undefined : row.stepId,
                      )
                    }
                  >
                    {title}审核依据
                  </Button>
                )}
                {canSelect && row.grade === "A" && row.report && (
                  <Button
                    heightTier="40px"
                    onClick={() => onSelect(row.report!.reportId)}
                  >
                    选定{title}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        archive
          .filter(({ reportId }) => receiptIds.has(reportId))
          .map((report, index) => (
            <ReportDetails
              key={report.reportId}
              label={`候选审核报告 ${index + 1}`}
              report={report}
            />
          ))
      )}
      {opened?.report && (
        <section
          id={reportPanelId}
          aria-label={`方向 ${opened.letter} · 审核依据`}
          className="stage-direction-evidence"
          data-pencil-node="dAy0c"
          ref={reportPanel}
        >
          <h4>方向 {opened.letter} · 审核依据</h4>
          <StageVisualReportBody report={opened.report} />
          {opened.versions.length > 1 && (
            <details className="stage-plan-extra">
              <summary>历史审核</summary>
              <div>
                {opened.versions.slice(0, -1).map((report, index) => (
                  <ReportDetails
                    key={report.reportId}
                    label={`第 ${index + 1} 次审核`}
                    report={report}
                  />
                ))}
              </div>
            </details>
          )}
        </section>
      )}
      {receiptIds.size >
        archive.filter(({ reportId }) => receiptIds.has(reportId)).length && (
        <p className="stage-plan-guidance">部分旧审核仅保留结论。</p>
      )}
      {historical.length > 0 && (
        <details className="stage-plan-extra">
          <summary>归档审核报告</summary>
          <div>
            {historical.map((report, index) => (
              <ReportDetails
                key={report.reportId}
                label={`归档报告 ${index + 1}`}
                report={report}
              />
            ))}
          </div>
        </details>
      )}
    </>
  );
}

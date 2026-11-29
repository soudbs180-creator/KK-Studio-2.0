import { useEffect, useState } from "react";
import type {
  CreationTask,
  CreationTaskOutput,
} from "../features/creation/index.ts";
import { loadStoredAsset } from "../features/creation/index.ts";
import { retryableOutputIndices } from "../features/creation/index.ts";
import { taskRetryAvailability } from "../features/creation/index.ts";

const outputStates = {
  waiting: "排队",
  running: "运行",
  succeeded: "完成",
  failed: "失败",
  unknown: "待核对",
  cancelled: "取消",
} satisfies Record<CreationTaskOutput["status"], string>;

export default function BatchMatrix({
  task,
  tasks,
  outputs,
  onRetryOutput,
}: {
  task: CreationTask;
  tasks?: readonly CreationTask[];
  outputs: CreationTaskOutput[];
  onRetryOutput: (taskId: string, outputIndex: number) => void;
}) {
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState(false);
  const retryableIndices = new Set(retryableOutputIndices(task, outputs));
  const availability = taskRetryAvailability(task, tasks);
  const availableIndices = new Set(availability.indices);
  const counts = {
    waiting: 0,
    running: 0,
    succeeded: 0,
    failed: 0,
    unknown: 0,
    cancelled: 0,
  };
  for (const output of outputs) counts[output.status] += 1;
  const segments = (
    Object.keys(outputStates) as (keyof typeof outputStates)[]
  ).map((status) => ({
    status,
    label: outputStates[status],
    count: counts[status],
  }));
  const assetIds = outputs
    .flatMap((output) => (output.assetId ? [output.assetId] : []))
    .join(",");
  useEffect(() => {
    let active = true;
    setPreviews({});
    setLoadError(false);
    void Promise.all(
      assetIds
        .split(",")
        .filter(Boolean)
        .map(async (id) => {
          const asset = await loadStoredAsset(id);
          return asset ? ([id, asset.preview] as const) : null;
        }),
    )
      .then((entries) => {
        if (active)
          setPreviews(
            Object.fromEntries(entries.filter((entry) => entry !== null)),
          );
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [assetIds]);
  return (
    <div className="batch-matrix" aria-label="Batch Matrix">
      <div className="batch-matrix-header">
        <h3>Batch Matrix</h3>
        <span>
          {outputs.length} 个输出
          {availableIndices.size > 0 && " · 单项可重试"}
        </span>
      </div>
      <div
        className="batch-output-progress"
        role="group"
        aria-label="批次输出进度"
        data-pencil-node="gt0uJ"
      >
        <strong>
          完成 {counts.succeeded} / {outputs.length} 个输出
        </strong>
        <div className="batch-output-track" aria-hidden="true">
          {segments
            .filter(({ count }) => count > 0)
            .map(({ status, count }) => (
              <span
                key={status}
                data-output-state={status}
                style={{ flexGrow: count }}
              />
            ))}
        </div>
        <ul className="batch-output-legend">
          {segments.map(({ status, label, count }) => (
            <li key={status} data-output-state={status}>
              {label} {count}
            </li>
          ))}
        </ul>
      </div>
      {task.error?.includes("HTTP 429") && (
        <p role="status" data-pencil-node="gnVEc">
          {task.error}
        </p>
      )}
      {counts.unknown > 0 && task.status === "unknown" && (
        <p role="status">
          请先核对原任务 <code>{task.id}</code>，当前已暂停重试。
        </p>
      )}
      {loadError && <p role="status">本地预览读取失败，素材标识仍保留。</p>}
      <div className="batch-grid">
        {outputs.map((output) => (
          <div className={`batch-cell is-${output.status}`} key={output.index}>
            <span className="batch-cell-index">
              {String(output.index + 1).padStart(2, "0")}
            </span>
            {output.assetId && previews[output.assetId] && (
              <img
                className="batch-preview"
                src={previews[output.assetId]}
                alt={`输出 ${output.index + 1}`}
              />
            )}
            <strong>
              {output.status === "succeeded"
                ? "成功"
                : output.status === "failed"
                  ? "失败"
                  : output.status === "cancelled"
                    ? "取消"
                    : output.status === "running"
                      ? "生成中"
                      : output.status === "unknown"
                        ? "受理状态不明"
                        : "等待"}
            </strong>
            <dl className="batch-output-meta">
              <dt>assetId</dt>
              <dd title={output.assetId}>{output.assetId ?? "等待归档"}</dd>
              <dt>模型</dt>
              <dd>{output.model || task.model}</dd>
              <dt>连接</dt>
              <dd title={task.providerConnectionId}>
                {output.provider ?? task.providerName ?? "未绑定"}
              </dd>
              <dt>Prompt Hash</dt>
              <dd title={output.promptHash}>
                {output.promptHash ?? "等待编译"}
              </dd>
            </dl>
            <details>
              <summary>查看提示词</summary>
              <p>{task.prompt}</p>
            </details>
            {output.error && <small>{output.error}</small>}
            {retryableIndices.has(output.index) && (
              <button
                type="button"
                className="kk-button kk-button--secondary"
                disabled={!availableIndices.has(output.index)}
                title={
                  !availableIndices.has(output.index)
                    ? availability.blockedReason
                    : undefined
                }
                onClick={() => onRetryOutput(task.id, output.index)}
              >
                单项重试
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

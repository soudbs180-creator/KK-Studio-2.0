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
  onQueryTask,
}: {
  task: CreationTask;
  tasks?: readonly CreationTask[];
  outputs: CreationTaskOutput[];
  onRetryOutput: (taskId: string, outputIndex: number) => void;
  onQueryTask?: (taskId: string) => Promise<void>;
}) {
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>();
  const [querying, setQuerying] = useState(false);
  const [queryError, setQueryError] = useState(false);
  const selected =
    outputs.find((output) => output.index === selectedIndex) ??
    outputs.find((output) => output.status === "unknown") ??
    outputs[0];
  const canQuery =
    onQueryTask &&
    task.kind === "video" &&
    ["unknown", "partial", "interrupted"].includes(task.status) &&
    selected?.status === "unknown" &&
    selected.mediaReceipt?.acceptance === "accepted";
  async function queryOriginal() {
    if (!canQuery || querying) return;
    setQueryError(false);
    setQuerying(true);
    try {
      await onQueryTask(task.id);
    } catch {
      setQueryError(true);
    } finally {
      setQuerying(false);
    }
  }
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
        <h3>批次输出</h3>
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
      <div className="batch-split">
        <div className="batch-grid">
          {outputs.map((output) => (
            <div
              className={`batch-cell is-${output.status}`}
              key={output.index}
            >
              <button
                type="button"
                className="batch-cell-select"
                aria-pressed={selected?.index === output.index}
                onClick={() => setSelectedIndex(output.index)}
              >
                输出 {String(output.index + 1).padStart(2, "0")}
              </button>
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
              {output.status === "unknown" && output.error && (
                <small>{output.error}</small>
              )}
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
        {selected && (
          <section
            className="batch-output-details"
            aria-label="所选输出 · 执行详情"
            data-pencil-node="sUwVx"
          >
            <h3>
              输出 {String(selected.index + 1).padStart(2, "0")} · 执行详情
            </h3>
            {selected.assetId && previews[selected.assetId] && (
              <img
                className="batch-preview"
                src={previews[selected.assetId]}
                alt={`输出 ${selected.index + 1}`}
              />
            )}
            <dl className="batch-output-meta">
              <dt>状态</dt>
              <dd>{outputStates[selected.status]}</dd>
              <dt>素材</dt>
              <dd title={selected.assetId}>{selected.assetId ?? "等待归档"}</dd>
              <dt>模型</dt>
              <dd>{selected.model || task.model}</dd>
              <dt>连接</dt>
              <dd>{selected.provider ?? task.providerName ?? "未绑定"}</dd>
              <dt>Prompt Hash</dt>
              <dd title={selected.promptHash}>
                {selected.promptHash ?? "等待编译"}
              </dd>
            </dl>
            {selected.error && <p>{selected.error}</p>}
            {selected.status === "unknown" && (
              <p>原请求可能已经受理。请先核对供应商回执，再决定下一步。</p>
            )}
            {canQuery && (
              <button
                type="button"
                className="kk-button kk-button--secondary"
                data-kk-action="tasks.query-original"
                disabled={querying}
                onClick={() => void queryOriginal()}
              >
                {querying ? "正在查询…" : "查询原任务"}
              </button>
            )}
            {queryError && (
              <p role="alert">查询失败。任务状态和已有素材仍可查看。</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

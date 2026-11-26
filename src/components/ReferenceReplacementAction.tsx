import { useState } from "react";
import { taskRetryAvailability } from "../features/creation/index.ts";
import type { AgentConversationProps } from "./AgentConversationMessages.tsx";
import ReferenceReplacementDialog from "./ReferenceReplacementDialog.tsx";
import "../styles/reference-replacement.css";

export default function ReferenceReplacementAction({
  agent,
  disabled,
}: {
  agent?: AgentConversationProps;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const context = agent?.referenceReplacement;
  if (!context) return null;
  const sources = agent?.canvasImages ?? [];
  const latest = context.tasks.filter((task) => !task.retryOfTaskId).at(-1);
  const rows = context.tasks.filter(
    (task) => task.batchId === latest?.batchId && !task.retryOfTaskId,
  );
  const busy = context.tasks.some((task) =>
    ["running", "queued"].includes(task.status),
  );
  if (!sources.length && !rows.length) return null;
  return (
    <section
      className="reference-replacement-entry"
      data-pencil-node="A69JRv"
      aria-label="参考图替换"
    >
      <button
        type="button"
        className="kk-button kk-button--secondary"
        disabled={disabled || busy || !sources.length}
        onClick={() => setOpen(true)}
      >
        参考图替换
      </button>
      {rows.map((task) => {
        const title =
          sources.find((item) => item.id === task.sourceItemId)?.title ??
          "参考图";
        const retry = taskRetryAvailability(task, context.tasks);
        return (
          <div key={task.id} className="reference-replacement-result">
            <span>
              {title} ·{" "}
              {
                {
                  queued: "排队中",
                  running: "正在替换",
                  succeeded: "替换完成",
                  failed: "替换失败",
                  cancelled: "已取消",
                  partial: "部分完成",
                  unknown: "受理不明，需核对原任务",
                  offline: "离线",
                  interrupted: "上次未完成",
                }[task.status]
              }
            </span>
            {retry.indices.length > 0 &&
              !busy &&
              task.status !== "cancelled" && (
                <button
                  className="kk-button kk-button--secondary"
                  onClick={() => context.retry(task.id)}
                >
                  重试 {title}
                </button>
              )}
          </div>
        );
      })}
      {busy && latest?.batchId && (
        <button
          className="kk-button kk-button--secondary"
          onClick={() => context.cancel(latest.batchId!)}
        >
          取消参考图替换
        </button>
      )}
      {open && (
        <ReferenceReplacementDialog
          context={context}
          sources={sources}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}

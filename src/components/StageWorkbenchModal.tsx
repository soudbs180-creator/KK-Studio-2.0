import { useMemo, useSyncExternalStore } from "react";
import type { PolicyMode, TicketPhase } from "../domain/superagent/engine.ts";
import {
  commitEngine,
  engineEpoch,
  projectEngine,
  subscribeEngine,
} from "../features/agent/index.ts";
import { Select } from "./ui";

const MODES: Array<{ value: PolicyMode; label: string }> = [
  { value: "off", label: "关闭" },
  { value: "observe", label: "观察" },
  { value: "auto", label: "自动" },
];

const ATTENTION: TicketPhase[] = [
  "person/delivery",
  "person/answer",
  "person/review",
  "person/blocked",
];

export default function StageWorkbenchModal({
  projectId,
}: {
  projectId: string;
}) {
  const version = useSyncExternalStore(subscribeEngine, engineEpoch, () => 0);
  const snapshot = useMemo(
    () => projectEngine(projectId).snapshot(),
    [projectId, version],
  );
  const attention = snapshot.tickets.filter((ticket) =>
    ATTENTION.includes(ticket.phase),
  );
  const working = snapshot.tickets.filter(
    (ticket) => ticket.phase === "working" || ticket.phase === "working/queued",
  );
  const idle = snapshot.tickets.filter((ticket) => ticket.phase === "idle");
  return (
    <details className="stage-plan-extra stage-supervision">
      <summary>阶段监督</summary>
      <div role="region" aria-label="阶段监督">
        <h4>准入策略</h4>
        <Select
          aria-label="准入策略"
          value={snapshot.policy.mode}
          options={MODES}
          onChange={(mode) => {
            const engine = projectEngine(projectId);
            engine.setPolicy({
              version: engine.policy().version + 1,
              mode,
            });
            commitEngine(projectId);
          }}
        />
        {snapshot.policy.mode === "observe" && (
          <div>
            <span>影子评估</span>
            <strong>
              {snapshot.observations.length
                ? snapshot.observations.map((item) => item.note).join("、")
                : "暂无观察记录"}
            </strong>
          </div>
        )}
        {snapshot.pendingNotices > 0 && (
          <div>
            <span>重验通知</span>
            <strong>{snapshot.pendingNotices} 张活跃工单</strong>
          </div>
        )}
        <p>
          待人工处理 {attention.length} · 执行中或排队 {working.length} · 空闲{" "}
          {idle.length}
        </p>
      </div>
    </details>
  );
}

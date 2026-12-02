import {
  unifiedTaskStatuses,
  type CreationTaskStatus,
} from "../features/creation/index.ts";
import { Badge, type BadgeVariant } from "./ui";

const STATUS_COPY: Record<
  CreationTaskStatus,
  { label: string; variant: BadgeVariant }
> = {
  queued: { label: "排队中", variant: "neutral" },
  running: { label: "生成中", variant: "accent" },
  unknown: { label: "待核对", variant: "warning" },
  partial: { label: "部分完成", variant: "warning" },
  succeeded: { label: "已完成", variant: "success" },
  failed: { label: "失败", variant: "danger" },
  cancelled: { label: "已取消", variant: "neutral" },
  offline: { label: "离线", variant: "warning" },
  interrupted: { label: "已中断", variant: "danger" },
};

export function taskStatusCopy(status: CreationTaskStatus) {
  return STATUS_COPY[status];
}

/** Pen comp_tstat_1 / ts_grp_e: unified nine task-status badges. */
export default function TaskStatusGroup() {
  return (
    <div
      className="task-status-group"
      data-pencil-node="ts_grp_e"
      role="group"
      aria-label="统一任务九态徽章"
    >
      <div
        className="task-status-group-badges"
        data-pencil-node="comp_tstat_1"
        role="list"
      >
        {unifiedTaskStatuses.map((status) => {
          const copy = STATUS_COPY[status];
          return (
            <span key={status} role="listitem" data-task-status={status}>
              <Badge height="16px" variant={copy.variant}>
                {copy.label}
              </Badge>
            </span>
          );
        })}
      </div>
    </div>
  );
}

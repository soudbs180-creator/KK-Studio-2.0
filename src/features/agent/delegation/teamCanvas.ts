import type { CanvasOperation } from "../../../domain/canvasOperationSchema.ts";
import type { AgentCanvasView } from "../agentCanvasView.ts";
import type { TeamEvent } from "./teamContract.ts";

const proposals = { accept: "通过", rework: "返工", reject: "驳回" };
const outcomes = {
  ...proposals,
  returned: "人工打回",
  takeover: "人工接管",
  round_limit: "达到轮数上限",
  no_progress: "结果无变化，已停止返工",
  interrupted: "已中断",
  failed: "审批失败",
};
const stops = {
  accepted: "已通过",
  rejected: "已驳回",
  returned: "已打回",
  takeover: "已接管",
  round_limit: "达到轮数上限",
  no_progress: "结果无变化，已停止返工",
  interrupted: "已中断",
  failed: "执行失败",
};
const taskStatuses = {
  queued: "待派发",
  running: "执行中",
  completed: "已完成",
  partial: "未完成",
  failed: "失败",
  interrupted: "已中断",
};
const taskReasons = {
  unavailable: "无可用代理",
  budget_confirmation: "需要预算批准",
  dependency_failed: "依赖未完成",
  sensitive_output: "结果含疑似凭据或受限 URL 参数，已拦截",
};

export function createTeamCanvasWriter(
  view: () => AgentCanvasView | null | undefined,
  isCurrent: () => boolean,
) {
  let tail = Promise.resolve();
  let error: unknown;
  const cards = new Map<string, number>();
  let origin: { x: number; y: number } | undefined;

  return {
    push(event: TeamEvent) {
      tail = tail
        .then(async () => {
          if (error || !isCurrent()) return;
          const current = view();
          if (!current?.executeOperation) throw new Error("画布尚未就绪");
          const { viewport } = current.getState();
          origin ??= {
            x: (240 - viewport.x) / viewport.scale,
            y: (160 - viewport.y) / viewport.scale,
          };
          const card = describe(event);
          const added = cards.has(card.id);
          const index = cards.get(card.id) ?? cards.size;
          const patch = {
            title: card.title,
            description: card.description,
            prompt: card.prompt ?? card.description,
          };
          const operations: CanvasOperation[] = [
            added
              ? { op: "update_card", payload: { id: card.id, patch } }
              : {
                  op: "add_card",
                  payload: {
                    card: { ...patch, id: card.id, kind: "text" },
                    position: {
                      x: origin.x + 660 * (index % 4),
                      y: origin.y + 680 * Math.floor(index / 4),
                    },
                  },
                },
          ];
          if (!added)
            for (const [index, source] of card.parents.entries())
              operations.push({
                op: "connect_cards",
                payload: {
                  id: `${card.id}:edge:${index}`,
                  source,
                  target: card.id,
                  kind: "result",
                },
              });
          const result = await current.executeOperation({
            op: "batch_apply",
            payload: { operations },
          });
          if (!result.success)
            throw new Error(result.error ?? "写入协作卡片失败");
          cards.set(card.id, index);
        })
        .catch((cause: unknown) => {
          error ??= cause;
        });
      return tail;
    },
    async flush() {
      await tail;
      if (error) throw error;
    },
  };
}

function describe(event: TeamEvent) {
  const root = `team-${event.runId}`;
  if (event.kind === "team")
    return {
      id: root,
      title: `Agent 团队 · ${event.stop ? stops[event.stop] : event.awaitingApproval ? "等待派发审批" : "执行中"}`,
      description: `${event.mode} · 裁决人 ${event.supervisorId} · 最多 ${event.maxRounds} 轮`,
      parents: [],
    };
  const round = `${root}:${event.round}`;
  if (event.kind === "review")
    return {
      id: `${round}:review`,
      title: `第 ${event.round} 轮 · ${event.outcome ? outcomes[event.outcome] : "等待审批"}`,
      description: `裁决人 ${event.supervisorId} · 建议${proposals[event.proposal]}`,
      parents: event.taskIds.map((id) => `${round}:task:${id}`),
    };
  const parents = event.dependsOn.map((id) => `${round}:task:${id}`);
  const result = [
    `角色 ${event.role}`,
    event.workerId && `指定连接 ${event.workerId}`,
    event.inputAssetRefs.length && `输入资产 ${event.inputAssetRefs.join(" ")}`,
    event.output?.text,
    ...(event.assetRefs ?? []),
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    id: `${round}:task:${event.taskId}`,
    title: `${event.taskId} · ${taskStatuses[event.status]}`,
    description: [
      `第 ${event.round} 轮`,
      event.agentId,
      event.reason && taskReasons[event.reason],
    ]
      .filter(Boolean)
      .join(" · "),
    prompt: [event.goal.slice(0, 3998 - result.length), result]
      .filter(Boolean)
      .join("\n\n"),
    parents: parents.length ? parents : [root],
  };
}

import type { CreationTask } from "../../packages/creation-contracts/creation.ts";
import { normalizeTaskCostReceipt } from "../../packages/creation-contracts/taskState.ts";
import type { StagePlan } from "./stagePlan.ts";

type VisualExecution = NonNullable<StagePlan["visual"]>;
export type VisualBudgetEntry = NonNullable<
  VisualExecution["budgetEntries"]
>[number];

export function visualPlanBudget(
  plan: StagePlan,
  tasks: readonly CreationTask[],
  linkedTaskIds: readonly string[] = [],
) {
  const entries = plan.visual?.budgetEntries ?? [];
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const trackedTasks = new Set(
    entries.flatMap(({ taskId }) => (taskId ? [taskId] : [])),
  );
  const priorTaskIds = new Set(
    [
      ...linkedTaskIds,
      ...plan.stages.flatMap(({ workItems }) =>
        workItems.flatMap(({ taskId, visualReviewReceipts }) => [
          ...(taskId ? [taskId] : []),
          ...(visualReviewReceipts?.map(({ sourceTaskId }) => sourceTaskId) ??
            []),
        ]),
      ),
    ].filter((id) => !trackedTasks.has(id)),
  );
  const costs = [
    ...entries.map((entry) => ({
      task: entry.taskId ? byId.get(entry.taskId) : undefined,
      connectionId: entry.connectionId,
      quotedUsd: entry.quotedUsd,
    })),
    ...[...priorTaskIds].map((id) => ({
      task: byId.get(id),
      connectionId: byId.get(id)?.providerConnectionId,
      quotedUsd: undefined,
    })),
  ];
  let actualUsd = 0,
    reservedUsd = 0,
    unknown = 0;
  const seenReceipts = new Set<string>();
  for (const { task, connectionId, quotedUsd } of costs) {
    function readReceipt(kind: "actual" | "estimate") {
      if (!task || task.providerConnectionId !== connectionId) return;
      const raw =
        kind === "actual" ? task.actualCostReceipt : task.estimatedCostQuote;
      const receipt = normalizeTaskCostReceipt(raw, task, kind);
      if (receipt?.currency === "USD" && receipt.source === "provider")
        return receipt;
    }
    const actual = readReceipt("actual");
    const key = actual && `${actual.providerId}:${actual.receiptId}`;
    if (actual && key && !seenReceipts.has(key)) {
      seenReceipts.add(key);
      actualUsd += actual.amount;
    } else {
      const estimate = readReceipt("estimate")?.amount;
      const reserved = quotedUsd ?? estimate;
      if (reserved === undefined) unknown += 1;
      else reservedUsd += Math.max(reserved, estimate ?? 0);
    }
  }
  return {
    actualUsd,
    reservedUsd,
    unknown,
    accountedUsd: actualUsd + reservedUsd,
  };
}

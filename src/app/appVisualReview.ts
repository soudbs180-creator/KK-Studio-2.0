import {
  referenceReplacementConnections,
  reviewVisualCandidate,
  type StageVisualReviewRequest,
} from "../features/agent/index.ts";
import type { CreationProject } from "../features/creation/index.ts";
import { isConnectionReady } from "../domain/providerConnections.ts";
import { confirmAction } from "../runtime/confirmAction.ts";

export async function requestAppVisualReviews(
  { plan, candidates, references }: StageVisualReviewRequest,
  signal: AbortSignal,
  getProject: () => CreationProject | undefined,
) {
  const selectConnection = () =>
    referenceReplacementConnections().vision.find(isConnectionReady);
  const route = selectConnection();
  if (!route) throw new Error("请先配置可读取原图的视觉模型，审核任务未发送。");
  const project = getProject();
  if (!project || project.id !== plan.projectId || !candidates.length)
    throw new Error("审核项目已变化，原图未发送。");
  const repairs = candidates.filter(({ repairTask }) => repairTask).length;
  const label =
    repairs === candidates.length ? "确认局部返工复审" : "确认独立视觉审核";
  const limit = plan.budgetAndFallback.maxEstimatedCostUsd;
  const approved = await confirmAction(
    `${label}\n将逐张审核 ${candidates.length} 张候选${references.length ? `，每次附上 ${references.length} 张参考原图` : ""}。\n连接：${route.displayName} · ${route.model}\n方案上限：${limit === undefined ? "未设置" : `${limit} USD`}\n审核可能产生费用，供应商未提供可核对的报价。`,
  );
  if (!approved) throw new Error("已取消独立视觉审核，原图未发送。");
  function validateScope() {
    signal.throwIfAborted();
    const current = getProject();
    const live = selectConnection();
    if (
      !current ||
      current.id !== project!.id ||
      current.activeChatId !== project!.activeChatId ||
      current.items !== project!.items ||
      current.stagePlans !== project!.stagePlans ||
      live?.id !== route!.id ||
      live.model !== route!.model ||
      live.baseUrl !== route!.baseUrl ||
      live.credentialRef !== route!.credentialRef ||
      live.protocol !== route!.protocol
    )
      throw new Error("审核方案、画布或连接已变化，审核未继续。");
  }
  const reports: Awaited<ReturnType<typeof reviewVisualCandidate>>[] = [];
  // A provider configured with lower concurrency retains its own limit.
  const limitPerGroup = Math.max(1, Math.min(3, route.concurrencyLimit));
  for (let start = 0; start < candidates.length; start += limitPerGroup) {
    validateScope();
    const group = await Promise.allSettled(
      candidates
        .slice(start, start + limitPerGroup)
        .map(({ item, repairTask }) =>
          reviewVisualCandidate({
            plan,
            candidate: item,
            references,
            repairTask,
            connection: route,
            signal,
            validateScope,
          }),
        ),
    );
    for (const result of group) {
      if (result.status === "rejected") throw result.reason;
      reports.push(result.value);
    }
  }
  validateScope();
  return reports;
}

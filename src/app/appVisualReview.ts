import {
  referenceReplacementConnections,
  reviewVisualCandidate,
  type StageVisualReviewRequest,
} from "../features/agent/index.ts";
import type { CreationProject } from "../features/creation/index.ts";
import { isConnectionReady } from "../domain/providerConnections.ts";
import { authorizeVisualBudget } from "./appVisualBudget.ts";

export async function requestAppVisualReviews(
  {
    plan,
    stagePlan,
    candidates,
    references,
    reserveReview,
  }: StageVisualReviewRequest,
  signal: AbortSignal,
  getProject: () => CreationProject | undefined,
) {
  const selectConnection = () =>
    referenceReplacementConnections().vision.find(isConnectionReady);
  const route = selectConnection();
  if (!route) throw new Error("请先配置可读取原图的视觉模型，审核任务未发送。");
  let project = getProject();
  if (!project || project.id !== plan.projectId || !candidates.length)
    throw new Error("审核项目已变化，原图未发送。");
  const repairs = candidates.filter(({ repairTask }) => repairTask).length;
  const product = candidates[0].productDigest;
  const label = product
    ? "确认独立产品审核"
    : repairs === candidates.length
      ? "确认局部返工复审"
      : "确认独立视觉审核";
  const approved = await authorizeVisualBudget({
    title: label,
    summary: product
      ? `将发送已核验的编辑结果与「${product.name}」第 ${product.revision} 版的标准原图 ${product.primaryReferenceAssetIds[0]}，供模型对照审核。`
      : `将逐张审核 ${candidates.length} 张候选${references.length ? `，每次附上 ${references.length} 张参考原图` : ""}。`,
    plan: stagePlan,
    project,
    signal,
    works: [
      {
        id: "review",
        model: route.model ?? "",
        connection: route,
        units: candidates.length,
      },
    ],
    linkedTaskIds: candidates.flatMap(({ repairTask }) =>
      repairTask ? [repairTask.id] : [],
    ),
  });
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
  validateScope();
  approved.validate(getProject()!, stagePlan, "review");
  await reserveReview(route.id, approved.quotes.get("review"));
  const saved = getProject();
  if (
    !saved ||
    saved.id !== project.id ||
    saved.activeChatId !== project.activeChatId ||
    saved.items !== project.items
  )
    throw new Error("审核方案或画布已变化，审核未继续。");
  project = saved;
  const reports: Awaited<ReturnType<typeof reviewVisualCandidate>>[] = [];
  // A provider configured with lower concurrency retains its own limit.
  const limitPerGroup = Math.max(1, Math.min(3, route.concurrencyLimit));
  for (let start = 0; start < candidates.length; start += limitPerGroup) {
    validateScope();
    const group = await Promise.allSettled(
      candidates
        .slice(start, start + limitPerGroup)
        .map(
          ({ item, repairTask, directionBrief, productEdit, productDigest }) =>
            reviewVisualCandidate({
              plan,
              candidate: item,
              references,
              repairTask,
              productEdit,
              productDigest,
              directionBrief,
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

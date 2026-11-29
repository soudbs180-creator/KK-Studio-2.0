import type { z } from "zod";
import type { CreationProject } from "./creationTypes.ts";
import type { generationStatusInput } from "./nativeAgentTools.ts";

export function taskStatusPage(
  project: CreationProject | undefined,
  query: z.infer<typeof generationStatusInput>,
) {
  const { scope = "all", limit = 20, cursor } = query;
  if (cursor && cursor.projectId !== project?.id)
    throw new Error("此分页位置属于其他项目。");
  if (
    query.createdFrom !== undefined &&
    query.createdTo !== undefined &&
    query.createdFrom > query.createdTo
  )
    throw new Error("起始时间晚于结束时间。");
  const nodes = query.nodeIds && new Set(query.nodeIds);
  const tasks = (project?.tasks ?? []).filter(
    (task) =>
      (!query.taskId || task.id === query.taskId) &&
      (!nodes || (!!task.sourceItemId && nodes.has(task.sourceItemId))) &&
      (scope === "all" ||
        (scope === "canvas" ? !!task.sourceItemId : task.kind === scope)) &&
      (!query.status || task.status === query.status) &&
      (!query.sessionId || task.originChatId === query.sessionId) &&
      (!query.resourceId ||
        task.outputs?.some((o) => o.assetId === query.resourceId) ||
        task.attachments.some(
          (a) =>
            a.assetId === query.resourceId ||
            a.originalAssetId === query.resourceId,
        )) &&
      task.createdAt >= (query.createdFrom ?? 0) &&
      task.createdAt <= (query.createdTo ?? Infinity),
  );
  const page = tasks
    .filter(
      (t) =>
        !cursor ||
        t.createdAt < cursor.createdAt ||
        (t.createdAt === cursor.createdAt && t.id < cursor.id),
    )
    .sort(
      (a, b) =>
        b.createdAt - a.createdAt || (b.id < a.id ? -1 : b.id > a.id ? 1 : 0),
    )
    .slice(0, limit + 1);
  const last = page[limit - 1];
  return {
    total: tasks.length,
    ...(page.length > limit && project
      ? {
          nextCursor: {
            projectId: project.id,
            createdAt: last.createdAt,
            id: last.id,
          },
        }
      : {}),
    tasks: page.slice(0, limit).map((task) => ({
      id: task.id,
      nodeId: task.sourceItemId,
      status: task.status,
      kind: task.kind,
      createdAt: task.createdAt,
      promptExcerpt: task.prompt.slice(0, 160),
      outputs:
        task.outputs?.map(({ index, status, assetId }) => ({
          index,
          status,
          assetId,
        })) ?? [],
      ...(query.taskId
        ? {
            input: {
              model: task.model,
              prompt: task.prompt,
              requestedOutputs: task.requestedOutputs,
              attachments: task.attachments.map(
                ({ id, assetId, name, mime, role, referenceFrame }) => ({
                  id,
                  assetId,
                  name,
                  mime,
                  role,
                  referenceFrame,
                }),
              ),
              ...(task.imageSize ? { imageSize: task.imageSize } : {}),
            },
          }
        : {}),
    })),
  };
}

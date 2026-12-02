import { protocolBindingMatches } from "../domain/providerProtocol.ts";
import { useEffect, useRef } from "react";
import type { ProviderConnection } from "../domain/providerConnections.ts";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";
import { appendChatTaskReply } from "../domain/projectChatUpdate.ts";
import {
  appendImageTask,
  loadStoredAsset,
  prepareImageTask,
  storeGeneratedAsset,
  type CreateProjectInput,
  type CreationProject,
  type CreationTask,
} from "../features/creation/index.ts";
import { drawMask } from "../features/image-edit/index.ts";
import { resolveImageModelCapabilities } from "../features/models/index.ts";
import {
  referenceReplacementMask,
  type ConfirmedReferenceEdit,
} from "../features/agent/index.ts";
import type { AppTaskCoordinationParams } from "./taskPorts.ts";

const batchPrefix = "reference-replacement-";
export const isReplacement = (task: CreationTask) =>
  task.batchId?.startsWith(batchPrefix);

export interface ReferenceReplacementRequest {
  projectId: string;
  chatId: string;
  prompt: string;
  selection: readonly ConfirmedReferenceEdit[];
  connection: ProviderConnection;
  signal: AbortSignal;
}

async function prepareReplacement(
  selected: ConfirmedReferenceEdit,
  source: CanvasCollectionItem,
  request: ReferenceReplacementRequest,
) {
  const { connection, signal } = request;
  const { diagnosis } = selected;
  const document = referenceReplacementMask(diagnosis);
  const asset = await loadStoredAsset(diagnosis.assetId);
  signal.throwIfAborted();
  if (!asset || asset.assetId !== source.assetId)
    throw new Error("参考原图已更换或缺失，请重新选择。");
  const crop = {
    x: 0,
    y: 0,
    width: document.width,
    height: document.height,
    regionIds: document.regions.map((region) => region.id),
  };
  const model = connection.model ?? "";
  const nativeMask =
    resolveImageModelCapabilities(connection, model).operations.inpaint ===
    "supported";
  const mask = nativeMask
    ? await storeGeneratedAsset({
        source: drawMask(
          document,
          crop,
          crop.width,
          crop.height,
          true,
        ).toDataURL("image/png"),
        sourceKind: "upload",
        isAiGenerated: false,
        parentId: asset.assetId,
        tags: ["参考图保护蒙版"],
        signal,
      })
    : undefined;
  const subject = diagnosis.subject!;
  const input: CreateProjectInput = {
    kind: "image",
    prompt: [
      "在第一张原图上仅替换指定产品主体，保持原图构图与画幅比例。",
      "主体矩形采用原图左上为原点的归一化坐标：" + JSON.stringify(subject),
      "原 LOGO、已有文案、背景和主体外像素需要保留。不要生成或烘焙新的文案。",
      "替换要求：" + request.prompt,
    ].join("\n"),
    model,
    providerConnectionId: connection.id,
    privacyMode: "byok_local",
    outputCount: 1,
    attachments: [
      {
        id: asset.assetId,
        assetId: asset.assetId,
        name: source.title,
        mime: asset.mime,
        dataUrl: "kk-asset:" + asset.assetId,
        size: 0,
      },
    ],
    imageEdit: {
      groupId: crypto.randomUUID(),
      sourceAssetId: asset.assetId,
      document,
      crop,
      nativeMask,
      maskAssetId: mask?.assetId,
    },
  };
  const binding = await prepareImageTask(input);
  if (
    binding.baseUrl !== connection.baseUrl ||
    binding.credentialRef !== connection.credentialRef ||
    !protocolBindingMatches(
      { ...binding, baseUrl: binding.baseUrl ?? "" },
      { ...connection, baseUrl: connection.baseUrl ?? "" },
    )
  )
    throw new Error("替换连接身份已变化，请重新选择。");
  return { source, input, connection: binding };
}

function appendReplacementTask(
  project: CreationProject,
  prepared: Awaited<ReturnType<typeof prepareReplacement>>,
  batchId: string,
  prompt: string,
): CreationProject {
  const { task, project: appended } = appendImageTask(
    project,
    prepared.input,
    prepared.connection,
    prepared.source.id,
  );
  const chatId = task.originChatId!;
  const chat = project.chats![chatId];
  return {
    ...project,
    items: appended.items,
    tasks: [...project.tasks, { ...task, batchId, idempotencyKey: task.id }],
    chats: {
      ...project.chats,
      [chatId]: {
        ...chat,
        messages: [
          ...chat.messages,
          {
            id: project.id + "-message-" + task.id,
            taskId: task.id,
            role: "user",
            content: "参考图替换 · " + prepared.source.title + "\n" + prompt,
            createdAt: Date.now(),
          },
        ],
        updatedAt: Date.now(),
      },
    },
    updatedAt: Date.now(),
  };
}

function findSources(
  project: CreationProject,
  selection: readonly ConfirmedReferenceEdit[],
) {
  return selection.map((selected) => {
    const source = project.items.find((item) => item.id === selected.itemId);
    if (
      !source ||
      source.kind !== "image" ||
      !source.assetId ||
      source.assetId !== selected.diagnosis.assetId ||
      selected.diagnosis.report.referenceId !== source.id
    )
      throw new Error("参考原图已变更，请重新分析。");
    if (
      project.tasks.some(
        (task) =>
          isReplacement(task) &&
          task.sourceItemId === source.id &&
          (task.status === "unknown" || task.submissionState === "unknown"),
      )
    )
      throw new Error("原替换任务受理不明，请先核对任务工作台。");
    return source;
  });
}

export function publishReplacementReplies(
  project: CreationProject,
  prior: CreationProject,
) {
  let next = project;
  for (const task of project.tasks) {
    if (!isReplacement(task) || task.retryOfTaskId || !task.originChatId)
      continue;
    const previous = prior.tasks.find((entry) => entry.id === task.id);
    if (
      previous?.status === task.status &&
      previous.resultItemId === task.resultItemId
    )
      continue;
    const chat = next.chats?.[task.originChatId];
    if (!chat) continue;
    if (
      !["succeeded", "partial", "unknown", "failed", "cancelled"].includes(
        task.status,
      )
    )
      continue;
    const archived =
      (task.status === "succeeded" || task.status === "partial") &&
      project.items.some(
        (item) =>
          item.id === task.resultItemId ||
          project.tasks.some(
            (retry) =>
              retry.retryOfTaskId === task.id &&
              retry.resultItemId === item.id &&
              task.outputs?.some((output) => output.assetId === item.assetId),
          ),
      );
    const content = archived
      ? "参考图替换完成。已归档到原项目画布。"
      : task.status === "unknown"
        ? "参考图替换受理不明，请在任务工作台核对原任务。"
        : task.status === "failed"
          ? "参考图替换失败，可在任务工作台重试本项。"
          : task.status === "cancelled"
            ? "参考图替换已取消。原图已保留。"
            : undefined;
    if (
      content &&
      !chat.messages.some(
        (message) =>
          message.id === task.id + "-assistant" && message.content === content,
      )
    )
      next = appendChatTaskReply(next, task.id, task.originChatId, content);
  }
  return next;
}

export function useReferenceReplacementTasks(
  params: AppTaskCoordinationParams,
  execution: Pick<
    ReturnType<typeof import("../features/creation/index.ts").useTaskExecution>,
    "executeTask" | "cancelTask" | "pendingApproval" | "taskControllers"
  >,
  submitLock: { current: boolean },
) {
  const { creationRef, persistence, updateProject, replaceCanvasItems } =
    params;
  const armed = useRef(new Set<string>());
  const dispatched = useRef(new Set<string>());

  useEffect(() => {
    if (persistence.state !== "saved" && persistence.state !== "saving") return;
    const pending = creationRef.current.projects.flatMap((project) =>
      project.tasks
        .filter(
          (task) =>
            task.status === "queued" &&
            task.submissionState === "intent" &&
            armed.current.has(task.batchId ?? "") &&
            !dispatched.current.has(task.id),
        )
        .map((task) => ({ project, task })),
    )[0];
    if (!pending || execution.pendingApproval || submitLock.current) return;
    const timer = window.setInterval(() => {
      if (
        Object.keys(execution.taskControllers.current).length ||
        submitLock.current
      )
        return;
      window.clearInterval(timer);
      if (
        !armed.current.has(pending.task.batchId ?? "") ||
        dispatched.current.has(pending.task.id)
      )
        return;
      const live = creationRef.current.projects.find(
        (project) => project.id === pending.project.id,
      );
      if (
        !live?.tasks.some(
          (task) =>
            task.id === pending.task.id &&
            task.status === "queued" &&
            task.submissionState === "intent",
        )
      )
        return;
      dispatched.current.add(pending.task.id);
      void execution.executeTask(pending.project.id, pending.task.id);
    }, 50);
    return () => window.clearInterval(timer);
  });

  async function submitReferences(request: ReferenceReplacementRequest) {
    if (submitLock.current || execution.pendingApproval)
      throw new Error("正在提交其他任务，请稍后重试。");
    if (persistence.state !== "saved" && persistence.state !== "saving")
      throw new Error("请先处理项目保存提示。");
    if (
      !request.prompt.trim() ||
      request.prompt.length > 1800 ||
      !request.selection.length ||
      request.selection.length > 6 ||
      new Set(request.selection.map((entry) => entry.itemId)).size !==
        request.selection.length
    )
      throw new Error("请填写替换要求并确认 1–6 张不同原图。");
    const current = () => {
      request.signal.throwIfAborted();
      const snapshot = creationRef.current;
      const project = snapshot.projects.find(
        (item) => item.id === request.projectId,
      );
      if (
        !project ||
        snapshot.activeProjectId !== project.id ||
        project.activeChatId !== request.chatId ||
        !project.chats?.[request.chatId]
      )
        throw new Error("原项目或原对话已切换，请返回原对话后确认。");
      if (
        project.tasks.some((task) =>
          ["queued", "running"].includes(task.status),
        )
      )
        throw new Error("原项目有任务正在处理。");
      return project;
    };

    submitLock.current = true;
    let batchId: string | undefined;
    try {
      const sources = findSources(current(), request.selection);
      const inputs = [];
      for (const [index, selected] of request.selection.entries())
        inputs.push(
          await prepareReplacement(selected, sources[index], request),
        );
      const base = current();
      findSources(base, request.selection);
      batchId = batchPrefix + crypto.randomUUID();
      const next = inputs.reduce(
        (project, input) =>
          appendReplacementTask(project, input, batchId!, request.prompt),
        base,
      );
      updateProject(base.id, () => next);
      replaceCanvasItems(next.items);
      await persistence.flush();
      request.signal.throwIfAborted();
      const saved = creationRef.current.projects.find(
        (project) => project.id === base.id,
      );
      if (
        creationRef.current.activeProjectId !== base.id ||
        saved?.activeChatId !== request.chatId
      )
        throw new Error("原项目或原对话已切换，本次未发送。");
      const first = next.tasks.find((task) => task.batchId === batchId)!;
      armed.current.add(batchId);
      dispatched.current.add(first.id);
      void execution.executeTask(base.id, first.id);
      return batchId;
    } catch (error) {
      if (batchId) cancelReferences(batchId);
      throw error;
    } finally {
      submitLock.current = false;
    }
  }

  function cancelReferences(batchId: string) {
    armed.current.delete(batchId);
    for (const project of creationRef.current.projects)
      for (const task of project.tasks)
        if (
          task.batchId === batchId &&
          ["queued", "running"].includes(task.status)
        )
          execution.cancelTask(task.id);
  }

  return { submitReferences, cancelReferences };
}

import type { AgentChatItem } from "./agentTypes.ts";
const sourceLabel = "KK 生成来源";

/** 使用服务端已持久化的消息元数据，重连后仍可按项目和 turn 恢复来源。 */
export function canvasGenerationMetadata(
  projectId: string,
  nodeId: string,
  kind: "image" | "text",
): Pick<AgentChatItem, "canvasReferences"> {
  return {
    canvasReferences: [
      { nodeId, kind, label: sourceLabel, title: nodeId, text: projectId },
    ],
  };
}

export function generatedImageSource(
  history: AgentChatItem[],
  image: AgentChatItem,
  projectId: string,
): string | undefined {
  if (!image.threadId || !image.turnId) return undefined;
  return history
    .find(
      (item) =>
        item.role === "user" &&
        item.threadId === image.threadId &&
        item.turnId === image.turnId,
    )
    ?.canvasReferences?.find(
      (reference) =>
        reference.label === sourceLabel &&
        reference.text === projectId &&
        reference.kind === "image",
    )?.nodeId;
}

export function generatedImageItems(
  messages: AgentChatItem[],
): AgentChatItem[] {
  return messages.filter((message) => {
    const detail = message.detail as
      { kind?: string; status?: string; savedPath?: string } | undefined;
    return (
      detail?.kind === "image" &&
      detail.status === "completed" &&
      typeof detail.savedPath === "string" &&
      Boolean(detail.savedPath)
    );
  });
}

function imageDetail(item: AgentChatItem): { effectiveModel?: unknown } {
  return item.detail && typeof item.detail === "object"
    ? (item.detail as { effectiveModel?: unknown })
    : {};
}

export function reportedImageModel(item: AgentChatItem): string | undefined {
  const value = imageDetail(item).effectiveModel;
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function generatedImageModel(item: AgentChatItem): string {
  return reportedImageModel(item) ?? "图片模型未报告";
}
export function generatedImageId(threadId: string, itemId: string): string {
  return `codex-${threadId}-${itemId}`;
}

export function buildTurnMessageMetadata(
  projectId: string,
  canvasSource: { nodeId: string; kind: "image" | "text" } | undefined,
  canvasReferences: Array<{
    nodeId: string;
    label: string;
    title: string;
    kind: "image";
  }>,
) {
  if (canvasSource) {
    return {
      canvasReferences: [
        ...canvasGenerationMetadata(
          projectId,
          canvasSource.nodeId,
          canvasSource.kind,
        ).canvasReferences!,
        ...canvasReferences,
      ],
    };
  }
  return canvasReferences.length ? { canvasReferences } : undefined;
}

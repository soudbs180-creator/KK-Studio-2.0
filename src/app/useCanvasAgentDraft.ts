import { useRef } from "react";
import {
  loadCanvasFile,
  loadStoredAsset,
  projectChatView,
  type CreationDraft,
  type CreationProject,
} from "../features/creation/index.ts";
import {
  MAX_AGENT_ATTACHMENTS,
  MAX_AGENT_IMAGE_BYTES,
  type AgentDraftAttachment,
} from "../features/agent/index.ts";

/** Add a local card to the current chat draft; never submit or switch projects. */
export function useCanvasAgentDraft(options: {
  project?: CreationProject;
  getProject: () => CreationProject | undefined;
  blocked?: string;
  onChange: (draft: CreationDraft, expected: CreationDraft) => boolean;
  onOpen: () => void;
}) {
  const latest = useRef(options);
  latest.current = options;
  const pending = useRef(new Set<string>());
  return async (id: string): Promise<string> => {
    const origin = latest.current;
    if (origin.blocked) return origin.blocked;
    const item = origin.project?.items.find((item) => item.id === id);
    if (!item) return "当前项目或草稿不可用。";
    if (pending.current.has(id)) return "正在添加素材，请稍候。";
    pending.current.add(id);
    try {
      let attachment: AgentDraftAttachment | undefined;
      let fileText: string | undefined;
      if (item.kind === "file") {
        if (!item.assetId) return "请先选择文件。";
        const original = await loadCanvasFile(item.assetId);
        if (original.type !== "text/plain")
          return "当前 Agent 支持加入 UTF-8 文本。";
        if (original.size > 7500 * 4) return "文件内容超过对话输入上限。";
        fileText = await original.text();
      } else if (item.kind !== "text") {
        if (item.kind !== "image" || !item.assetId)
          return "当前对话只支持归档图片附件。";
        const asset = await loadStoredAsset(item.assetId);
        if (!asset || !/^image\/(png|jpeg|webp|gif)$/.test(asset.mime))
          return "图片原件不可用，请重新导入。";
        const encoded = asset.preview.split(",")[1] ?? "";
        const size =
          encoded.length * 0.75 -
          (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
        if (size > MAX_AGENT_IMAGE_BYTES)
          return "图片超过 8 MiB，请选择较小的原件。";
        attachment = {
          id: `canvas-${crypto.randomUUID()}`,
          canvasNodeId: id,
          assetId: item.assetId,
          name: item.title,
          mime: asset.mime,
          size,
          dataUrl: asset.preview,
        };
      }
      const current = latest.current;
      if (current.blocked) return current.blocked;
      const liveProject = current.getProject();
      if (
        !liveProject ||
        liveProject.id !== origin.project?.id ||
        liveProject.activeChatId !== origin.project?.activeChatId ||
        current.project?.id !== liveProject.id ||
        current.project.activeChatId !== liveProject.activeChatId
      )
        return "聊天已切换，未把素材加入其他草稿。";
      const liveItem = liveProject.items.find((entry) => entry.id === id);
      if (!liveItem) return "卡片已移除，草稿未改变。";
      if (fileText !== undefined && liveItem.assetId !== item.assetId)
        return "文件已更换，请重新添加。";
      if (attachment && liveItem.assetId !== attachment.assetId)
        return "图片已更换，请重新添加。";
      const draft = projectChatView(liveProject).composerDraft;
      const duplicate =
        attachment &&
        draft.attachments.some((entry) => entry.assetId === attachment.assetId);
      if (
        attachment &&
        !duplicate &&
        draft.attachments.length >= MAX_AGENT_ATTACHMENTS
      )
        return "Agent 最多添加 6 张参考图片。";
      const text = fileText ?? liveItem.result?.text ?? liveItem.prompt ?? "";
      if (!attachment && !text.trim()) return "文本卡片为空。";
      const prompt = attachment
        ? draft.prompt
        : [draft.prompt, text].filter(Boolean).join("\n\n");
      if (prompt.length > 7500) return "加入后超过输入上限，原草稿已保留。";
      const applied = current.onChange(
        {
          ...draft,
          prompt,
          attachments:
            attachment && !duplicate
              ? [...draft.attachments, attachment]
              : draft.attachments,
          conversationChannel: "codex",
          modelSelection:
            draft.modelSelection?.source === "api"
              ? { source: "default", model: "" }
              : draft.modelSelection,
          updatedAt: Date.now(),
        },
        draft,
      );
      if (!applied) return "草稿已变化，请重新添加。";
      current.onOpen();
      return duplicate
        ? "这张图片已在当前草稿中。"
        : "已加入Agent草稿，尚未发送。";
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "原件读取失败，草稿未改变。";
    } finally {
      pending.current.delete(id);
    }
  };
}

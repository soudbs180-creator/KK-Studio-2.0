import type { CommercialGuide } from "../../packages/creation-contracts/index.ts";
import { useRef } from "react";
import {
  loadCanvasFile,
  readSheetRows,
  formatRequirementRows,
  isRequirementSheetName,
  loadStoredAsset,
  projectChatView,
  type CreationDraft,
  type CompileCommercialSheet,
  type CreationProject,
} from "../features/creation/index.ts";
import {
  MAX_AGENT_ATTACHMENTS,
  MAX_AGENT_IMAGE_BYTES,
  type AgentDraftAttachment,
} from "../features/agent/index.ts";

type DraftOptions = {
  project?: CreationProject;
  getProject: () => CreationProject | undefined;
  blocked?: string;
  compile: CompileCommercialSheet;
  addGuides: (prefix: string, guides: CommercialGuide[]) => void;
  onChange: (draft: CreationDraft, expected: CreationDraft) => boolean;
  onOpen: () => void;
};
type Item = CreationProject["items"][number];

async function readCard(item: Item): Promise<{
  attachment?: AgentDraftAttachment;
  text?: string;
  rows?: string[][];
}> {
  if (item.kind === "text") return { text: item.result?.text ?? item.prompt };
  if (!item.assetId) throw Error("请先选择归档文件或图片。");
  if (item.kind === "file") {
    const original = await loadCanvasFile(item.assetId);
    if (isRequirementSheetName(item.title)) {
      const rows = await readSheetRows({ name: item.title }, original);
      return {
        rows,
        text: formatRequirementRows(rows),
      };
    }
    if (original.type !== "text/plain")
      throw Error("当前 Agent 支持加入 UTF-8 文本。");
    if (original.size > 7500 * 4) throw Error("文件内容超过对话输入上限。");
    return { text: await original.text() };
  }
  if (item.kind !== "image") throw Error("当前对话只支持归档图片附件。");
  const asset = await loadStoredAsset(item.assetId);
  if (!asset || !/^image\/(png|jpeg|webp|gif)$/.test(asset.mime))
    throw Error("图片原件不可用，请重新导入。");
  const encoded = asset.preview.split(",")[1] ?? "";
  const size =
    encoded.length * 0.75 -
    (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
  if (size > MAX_AGENT_IMAGE_BYTES)
    throw Error("图片超过 8 MiB，请选择较小的原件。");
  return {
    attachment: {
      id: "canvas-" + crypto.randomUUID(),
      canvasNodeId: item.id,
      assetId: item.assetId,
      name: item.title,
      mime: asset.mime,
      size,
      dataUrl: asset.preview,
    },
  };
}

function currentProject(
  origin: DraftOptions,
  current: DraftOptions,
  item: Item,
) {
  if (current.blocked) throw Error(current.blocked);
  const project = current.getProject();
  if (
    !project ||
    project.id !== origin.project?.id ||
    project.activeChatId !== origin.project.activeChatId ||
    project.id !== current.project?.id ||
    project.activeChatId !== current.project.activeChatId
  )
    throw Error("聊天已切换，未把素材加入其他草稿。");
  const live = project.items.find((entry) => entry.id === item.id);
  if (!live) throw Error("卡片已移除，草稿未改变。");
  if (live.assetId !== item.assetId) throw Error("原件已更换，请重新添加。");
  return project;
}

async function prepareSheets(
  draft: CreationDraft,
  item: Item,
  card: Awaited<ReturnType<typeof readCard>>,
  refs: CreationDraft["attachments"],
  compile: CompileCommercialSheet,
) {
  const pending = draft.requirementSheets ?? [];
  const sheets =
    card.rows && item.assetId
      ? [
          ...pending.filter((s) => s.assetId !== item.assetId),
          { name: item.title, assetId: item.assetId },
        ]
      : pending;
  const groups: { id: string; guides: CommercialGuide[] }[] = [];
  const instructions: string[] = [];
  if ((card.rows || card.attachment) && refs.some((ref) => ref.assetId)) {
    for (const sheet of sheets) {
      const rows =
        (sheet.assetId === item.assetId ? card.rows : undefined) ??
        (await readSheetRows(sheet, await loadCanvasFile(sheet.assetId)));
      const result = await compile(
        rows,
        { ...sheet, id: sheet.assetId, mime: "text/csv", size: 0 },
        refs,
      );
      groups.push({
        id: sheet.assetId + "-" + result.guides[0].assetId,
        guides: result.guides,
      });
      instructions.push(result.instructions);
    }
  }
  return { groups, instructions, sheets: groups.length ? undefined : sheets };
}

/** Add a local card to the current chat draft; never submit or switch projects. */
export function useCanvasAgentDraft(options: DraftOptions) {
  const latest = useRef(options);
  latest.current = options;
  const pending = useRef(new Set<string>());
  return async (id: string): Promise<string> => {
    const origin = latest.current;
    if (origin.blocked) return origin.blocked;
    const item = origin.project?.items.find((entry) => entry.id === id);
    if (!item) return "当前项目或草稿不可用。";
    if (pending.current.has(id)) return "正在添加素材，请稍候。";
    pending.current.add(id);
    try {
      const card = await readCard(item);
      const project = currentProject(origin, latest.current, item);
      const draft = projectChatView(project).composerDraft;
      if (
        card.attachment &&
        draft.attachments.some(
          (ref) => ref.assetId === card.attachment?.assetId,
        )
      ) {
        latest.current.onOpen();
        return "这张图片已在当前草稿中。";
      }
      const refs = card.attachment
        ? [...draft.attachments, card.attachment]
        : draft.attachments;
      if (refs.length > MAX_AGENT_ATTACHMENTS)
        return "Agent 最多添加 6 张参考图片。";
      if (!card.attachment && !card.text?.trim()) return "文本卡片为空。";
      const brief =
        card.rows || draft.requirementSheets?.length
          ? await prepareSheets(draft, item, card, refs, origin.compile)
          : { groups: [], sheets: undefined, instructions: [] };
      const prompt = [draft.prompt, card.text, ...brief.instructions]
        .filter(Boolean)
        .join("\n\n");
      if (prompt.length > 7500) return "加入后超过输入上限，原草稿已保留。";
      currentProject(origin, latest.current, item);
      const applied = latest.current.onChange(
        {
          ...draft,
          prompt,
          attachments: refs,
          requirementSheets: brief.sheets,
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
      for (const group of brief.groups)
        latest.current.addGuides(group.id, group.guides);
      latest.current.onOpen();
      return "已加入Agent草稿，尚未发送。";
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "原件读取失败，草稿未改变。";
    } finally {
      pending.current.delete(id);
    }
  };
}

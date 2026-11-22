import {
  mergeImageDecomposition,
  type ImageDecompositionResult,
} from "../features/canvas/index.ts";
import type { CreationProject } from "../features/creation/index.ts";

export function applyDecompositionReceipt(
  project: CreationProject | undefined,
  projectId: string,
  itemId: string,
  chatId: string | undefined,
  result: ImageDecompositionResult,
): CreationProject {
  if (project?.id !== projectId || project.activeChatId !== chatId)
    throw new Error("项目或聊天已切换，拆分产物已归档。");
  const target = project.items.find(({ id }) => id === itemId);
  if (
    target?.kind !== "image" ||
    target.assetId !== result.sourceImage.assetRef
  )
    throw new Error("拆分原图已更换，产物已归档。");
  const layeredImage = mergeImageDecomposition(
    target.layeredImage,
    result,
    crypto.randomUUID(),
  );
  const updatedAt = Date.now();
  const items = project.items.map((item) =>
    item.id === itemId ? { ...item, layeredImage, updatedAt } : item,
  );
  return { ...project, items, updatedAt };
}

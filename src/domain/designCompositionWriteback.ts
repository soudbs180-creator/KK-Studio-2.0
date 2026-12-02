import type { CanvasCollectionItem } from "./canvasItems.ts";
import type { CreationProject } from "./creationTypes.ts";

export interface DesignCardWrite {
  mode: "insert" | "enrich";
  item: CanvasCollectionItem;
  position: { x: number; y: number };
}

/** Rebasing a committed write must preserve newer canvas edits. */
export function writeDesignCard(
  project: CreationProject,
  { mode, item, position }: DesignCardWrite,
  rebasing: boolean,
  writtenAt: number,
): CreationProject {
  const current = project.items.find(({ id }) => id === item.id);
  const canWrite =
    mode === "enrich"
      ? current?.kind === "image" &&
        current.assetId === item.assetId &&
        !current.designComposition
      : !current &&
        !project.canvas.groups?.some(({ id }) => id === item.id) &&
        !project.canvas.edges.some(({ id }) => id === item.id);
  if (!canWrite) {
    if (rebasing) return project;
    throw new Error("设计结果节点已发生变化，请刷新后重试。");
  }
  const items =
    mode === "enrich"
      ? project.items.map((existing) =>
          existing === current
            ? { ...existing, designComposition: item.designComposition }
            : existing,
        )
      : [...project.items, item];
  const canvas =
    mode === "enrich"
      ? project.canvas
      : {
          ...project.canvas,
          positions: { ...project.canvas.positions, [item.id]: position },
        };
  return {
    ...project,
    items,
    canvas,
    updatedAt: Math.max(project.updatedAt, writtenAt),
  };
}

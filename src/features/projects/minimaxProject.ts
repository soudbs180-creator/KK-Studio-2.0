import { createProject } from "../../domain/creationModel.ts";
import { updateProjectChatView } from "../../domain/projectChatUpdate.ts";
import { readPortableCanvas } from "../../domain/canvasPortableSnapshot.ts";
import type {
  CanvasCollectionItem,
  CanvasItemKind,
} from "../../domain/canvasItems.ts";

export interface MiniMaxCanvas {
  workspaceId?: string;
  workspaceName?: string;
  library?: import("../../domain/assets").ProjectAssetRef[];
  sourceId: string;
  fingerprint: string;
  name: string;
  nodes: Array<{
    id: string;
    kind: string;
    name: string;
    position: { x: number; y: number } | null;
    size?: { width: number; height: number } | null;
    assetId: string | null;
    prompt: string | null;
    text?: string;
    issue: string | null;
    parentId?: string | null;
    hidden?: boolean | null;
  }>;
  edges: Array<{ id: string; source: string; target: string }>;
  groups?: import("../../domain/creationTypes").ImportedGroupLayout[];
  tasks?: import("../../domain/creationTypes").ImportedTaskRecord[];
  warnings: string[];
  chats?: Array<{
    id: string;
    name: string;
    createdAt: number;
    updatedAt: number;
    messages: Array<{
      id: string;
      role: "user" | "assistant";
      content: string;
      createdAt: number;
    }>;
  }>;
}

export function importedProjectId(canvas: MiniMaxCanvas) {
  return canvas.sourceId + "-" + canvas.fingerprint.slice(0, 24);
}

export function importMiniMaxProject(canvas: MiniMaxCanvas) {
  const now = Date.now();
  const positions: Record<string, { x: number; y: number }> =
    Object.create(null);
  const groups = canvas.groups ?? [];
  const byId = new Map(groups.map((group) => [group.id, group]));
  const layouts = groups.map((group) => {
    const canvasOrigin = { x: 0, y: 0 };
    const seen = new Set<string>();
    let ancestor = byId.get(group.id);
    while (ancestor) {
      if (seen.has(ancestor.id)) throw new Error("画布分组的父级引用形成循环");
      seen.add(ancestor.id);
      canvasOrigin.x += ancestor.position?.x ?? 0;
      canvasOrigin.y += ancestor.position?.y ?? 0;
      ancestor = ancestor.parentId ? byId.get(ancestor.parentId) : undefined;
    }
    return { ...group, canvasOrigin };
  });
  const origins = new Map(
    layouts.map((group) => [group.id, group.canvasOrigin]),
  );
  const items: CanvasCollectionItem[] = canvas.nodes.map((node, index) => {
    const kind: CanvasItemKind =
      node.kind === "image" || node.kind === "video" || node.kind === "audio"
        ? node.kind
        : "text";
    const origin = node.parentId && origins.get(node.parentId);
    positions[node.id] =
      node.position && origin
        ? {
            x: node.position.x + origin.x,
            y: node.position.y + origin.y,
          }
        : (node.position ?? {
            x: (index % 4) * 320,
            y: Math.floor(index / 4) * 240,
          });
    const item: CanvasCollectionItem = {
      id: node.id,
      title: node.name.slice(0, 160),
      description:
        node.issue ??
        (kind === "text" && !["text", "file", "markdown"].includes(node.kind)
          ? "此原工程对象无法识别为文字。"
          : ""),
      kind,
      updatedAt: now,
    };
    if (node.prompt) {
      if (node.prompt.length > 20_000)
        throw new Error("此画布的提示词超过 20,000 字，请在原工程中拆分后重试");
      item.prompt = node.prompt;
    }
    if (
      node.size &&
      Number.isFinite(node.size.width) &&
      Number.isFinite(node.size.height)
    ) {
      item.canvasPresentation = {
        width: Math.min(4000, Math.max(80, node.size.width)),
        height: Math.min(4000, Math.max(44, node.size.height)),
      };
    }
    if (node.hidden)
      item.canvasPresentation = { ...item.canvasPresentation, hidden: true };
    if (node.assetId) {
      item.assetId = node.assetId;
      item.preview = "kk-asset:" + node.assetId;
    }
    if (node.assetId && kind === "image") item.referenceSlot = "主体";
    if (
      (node.assetId && (kind === "audio" || kind === "video")) ||
      node.text !== undefined
    ) {
      item.result = {
        id: node.id,
        kind,
        title: item.title,
        description: "",
        source: "local",
        ...(node.text !== undefined
          ? { text: node.text }
          : { src: item.preview }),
      };
    }
    return item;
  });
  const graph = readPortableCanvas({
    version: 1,
    items,
    positions,
    edges: canvas.edges,
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name.trim().slice(0, 120) || "分组",
      itemIds: canvas.nodes
        .filter((node) => node.parentId === group.id)
        .map((node) => node.id),
      collapsed: group.collapsed ?? false,
      borderColor: "#21a673",
      collapseMode: "info",
      layoutMode: "grid",
      createdAt: now,
      updatedAt: now,
    })),
  });
  const seed = createProject({
    prompt: "",
    kind: "image",
    model: "",
    attachments: [],
  });
  const archived = canvas.chats ?? [];
  if (archived.length && seed.activeChatId && seed.chats) {
    const template = seed.chats[seed.activeChatId];
    seed.chats = Object.fromEntries(
      archived.map((c) => [c.id, { ...template, ...c }]),
    );
    seed.activeChatId = archived[0].id;
  }
  return updateProjectChatView(seed, () => ({
    ...seed,
    id: importedProjectId(canvas),
    name: canvas.name,
    nameSource: "manual",
    importedWorkspaceId: canvas.workspaceId,
    projectAssetRefs: canvas.library?.length ? canvas.library : undefined,
    importedTaskHistory: canvas.tasks,
    importedGroupLayouts: canvas.groups && layouts,
    ...graph,
    messages: archived[0]?.messages ?? [],
    tasks: [],
    favoriteIds: [],
    likedIds: [],
  }));
}

export function openMiniMaxWorkspace(
  snapshot: import("../../domain/creationTypes").CreationSnapshot,
  selected: MiniMaxCanvas,
  siblings: MiniMaxCanvas[],
  resumeId?: string,
) {
  const projects = [...snapshot.projects];
  const projectGroups = [...(snapshot.projectGroups ?? [])];
  const folderId = siblings.length > 1 ? selected.workspaceId : undefined;
  if (folderId && !projectGroups.some((g) => g.id === folderId)) {
    projectGroups.push({
      id: folderId,
      name: (selected.workspaceName || selected.name).slice(0, 120),
    });
  }
  const folder = projectGroups.find(
    (g) => g.id === folderId && g.deletedAt === undefined,
  );
  let activeProjectId = snapshot.activeProjectId;
  for (const page of siblings) {
    const exact = importedProjectId(page);
    const isSelected = page.sourceId === selected.sourceId;
    let index = projects.findIndex(
      (p) => p.id === (isSelected && resumeId ? resumeId : exact),
    );
    // A sibling may have local edits from a previous import. Keep its working copy.
    if (!isSelected && index < 0)
      index = projects.findIndex(
        (p) =>
          p.id.startsWith(page.sourceId + "-") && p.trashedAt === undefined,
      );
    const existing = projects[index];
    if (existing?.trashedAt !== undefined) {
      if (isSelected) throw new Error("此画布在回收站中，请先恢复");
      continue;
    }
    const project = existing ?? importMiniMaxProject(page);
    const updated = {
      ...project,
      importedWorkspaceId: page.workspaceId ?? project.importedWorkspaceId,
      groupId: project.groupId ?? folder?.id,
      projectAssetRefs: page.library?.length
        ? [
            ...new Map(
              [...(project.projectAssetRefs ?? []), ...page.library].map(
                (ref) => [ref.id, ref],
              ),
            ).values(),
          ]
        : project.projectAssetRefs,
    };
    if (index < 0) projects.push(updated);
    else projects[index] = updated;
    if (isSelected) activeProjectId = project.id;
  }
  return { ...snapshot, projects, projectGroups, activeProjectId };
}

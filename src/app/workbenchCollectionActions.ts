import { splitCollectionTags } from "../domain/collectionTags";
import { normalizeTags, type Asset } from "../domain/assets";
import { type CreationProject } from "../features/creation/index.ts";
import type { WorkbenchProjectPorts } from "./useWorkbenchProject.ts";

export function workbenchCollectionActions(project: WorkbenchProjectPorts) {
  const {
    setAssets,
    setSubjects,
    creationRef,
    activeProject,
    setFavoriteIds,
    setLikedIds,
    replaceCanvasItems,
    updateProject,
  } = project;
  function toggleLike(id: string): void {
    if (activeProject) {
      const next = new Set(activeProject.likedIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setLikedIds(next);
      updateProject(activeProject.id, (project) => ({
        ...project,
        likedIds: [...next],
        updatedAt: Date.now(),
      }));
      return;
    }
    setLikedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function updateItemTags(id: string, tags: string[]): string | undefined {
    if (!activeProject) return "请选择一个本地项目，再保存标签。";
    try {
      const patch = splitCollectionTags(tags);
      const next = new Set(activeProject.favoriteIds);
      if (patch.favorite) next.add(id);
      else next.delete(id);
      setFavoriteIds(next);
      updateProject(activeProject.id, (project) => ({
        ...project,
        favoriteIds: [...next],
        items: project.items.map((item) =>
          item.id === id ? { ...item, tags: patch.tags } : item,
        ),
        updatedAt: Date.now(),
      }));
      const saved = creationRef.current.projects.find(
        (project) => project.id === activeProject.id,
      );
      if (saved) replaceCanvasItems(saved.items);
    } catch (error) {
      return error instanceof Error ? error.message : "标签未能保存，请重试。";
    }
  }
  function createTag(name: string): void {
    if (!activeProject) return;
    updateProject(activeProject.id, (project) => ({
      ...project,
      customTags: normalizeTags([...(project.customTags ?? []), name]),
      updatedAt: Date.now(),
    }));
  }
  function add(items: Asset[], subject: boolean): void {
    (subject ? setSubjects : setAssets)((current) => {
      return Array.from(
        new Map([...current, ...items].map((item) => [item.id, item])).values(),
      );
    });
    if (!subject && activeProject) {
      const imported = items.filter(
        (item) => item.type === "image" && item.src,
      );
      if (!imported.length) return;
      function addReferences(current: CreationProject["attachments"]) {
        const entries = new Map(current.map((ref) => [ref.id, ref]));
        for (const item of imported) {
          entries.delete(item.id);
          entries.set(item.id, {
            id: item.id,
            assetId: item.id.startsWith("asset-") ? item.id : undefined,
            name: item.name,
            mime: "image/*",
            size: 0,
            dataUrl: item.src,
          });
        }
        return Array.from(entries.values()).slice(-4);
      }
      updateProject(activeProject.id, (project) => ({
        ...project,
        projectAssetRefs: [
          ...new Map(
            [
              ...(project.projectAssetRefs ?? []),
              ...imported
                .filter((item) => item.sha256)
                .map((item) => ({
                  id: item.id,
                  name: item.name,
                  type: "image" as const,
                })),
            ].map((ref) => [ref.id, ref]),
          ).values(),
        ],
        attachments: addReferences(project.attachments),
        composerDraft: {
          ...project.composerDraft,
          attachments: addReferences(project.composerDraft.attachments),
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      }));
    }
  }
  return { toggleLike, updateItemTags, createTag, add };
}

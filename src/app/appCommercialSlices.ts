import { z } from "zod";
import { cropImage, decodeImage } from "../features/image-edit/index.ts";
import {
  appendImageTaskResults,
  loadStoredAsset,
  storeGeneratedAsset,
  type CreationProject,
} from "../features/creation/index.ts";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";

export const commercialSliceInput = z.strictObject({
  guideNodeId: z.string().min(1).max(160),
  masterAssetId: z.string().regex(/^asset-[a-f0-9]{24}$/),
});
interface CommercialMasterBinding {
  guideId: string;
  guideAssetId: string;
  masterId: string;
  masterAssetId: string;
}

export function publishCommercialSlices(
  project: CreationProject,
  nodes: CanvasCollectionItem[],
  binding: CommercialMasterBinding,
  error?: string,
): CreationProject {
  const guide = project.items.find(
    (n) => n.id === binding.guideId && n.assetId === binding.guideAssetId,
  );
  const master = project.items.find(
    (n) => n.id === binding.masterId && n.assetId === binding.masterAssetId,
  );
  if (!guide || !master) return project;
  if (
    !nodes.length &&
    master.commercialDelivery?.status === "archived" &&
    master.commercialDelivery.guideAssetId === binding.guideAssetId
  )
    return project;
  const result = appendImageTaskResults(project, nodes, master.id);
  return {
    ...result,
    updatedAt: Date.now(),
    items: result.items.map((n) =>
      n.id === master.id
        ? {
            ...n,
            title: "连续 A+ 成品母图",
            commercialDelivery: {
              guideAssetId: binding.guideAssetId,
              status: error ? "failed" : "archived",
            },
            description: error
              ? "母图已保留，自动切片失败：" + error
              : "连续 A+ 成品母图与切片已归档。",
          }
        : n,
    ),
  };
}

export type CommitCommercialSlices = (
  project: CreationProject,
  nodes: CanvasCollectionItem[],
  binding: CommercialMasterBinding,
) => Promise<void>;
export async function archiveCommercialSlices(
  args: z.infer<typeof commercialSliceInput>,
  getProject: () => CreationProject | undefined,
  commit: CommitCommercialSlices,
  signal: AbortSignal,
) {
  const origin = getProject();
  const guide = origin?.items.find((item) => item.id === args.guideNodeId);
  const master = origin?.items.find(
    (item) => item.kind === "image" && item.assetId === args.masterAssetId,
  );
  if (
    !origin ||
    !guide?.assetId ||
    !guide.commercialSlices ||
    !guide.mediaWidth ||
    !guide.mediaHeight ||
    !master ||
    guide.assetId === master.assetId
  )
    throw Error("请选择当前项目的母画布构图和成品原图。");
  function current() {
    signal.throwIfAborted();
    const live = getProject();
    if (
      !live ||
      live.id !== origin?.id ||
      live.activeChatId !== origin.activeChatId ||
      live.items.find((item) => item.id === guide?.id)?.assetId !==
        guide?.assetId ||
      !live.items.some(
        (item) => item.id === master?.id && item.assetId === args.masterAssetId,
      )
    )
      throw Error("画布或来源已变化，请重新读取。");
    return live;
  }
  const stored = await loadStoredAsset(args.masterAssetId);
  current();
  if (
    !stored ||
    !stored.mime.startsWith("image/") ||
    stored.isAiGenerated !== true
  )
    throw Error("成品母图尚无生成素材归档记录。");
  const raster = await decodeImage(stored.preview, signal);
  const scale = raster.width / guide.mediaWidth;
  if (Math.abs(raster.height - guide.mediaHeight * scale) > 1)
    throw Error("成品与母画布纵横比不符，无法按原构图切片。");
  const nodes: CanvasCollectionItem[] = [];
  for (const [index, slice] of guide.commercialSlices.entries()) {
    current();
    const y = Math.round(slice.y * scale),
      width = Math.round(slice.width * scale),
      height = Math.round((slice.y + slice.height) * scale) - y;
    if (
      height < 1 ||
      width < 1 ||
      width > raster.width ||
      y + height > raster.height
    )
      throw Error("切片超出归档原图。");
    const cropped = cropImage(
      raster,
      { x: 0, y, width, height, regionIds: [] },
      Math.max(width, height),
    );
    const asset = await storeGeneratedAsset({
      source: cropped.toDataURL("image/png"),
      sourceKind: "provider",
      isAiGenerated: true,
      parentId: args.masterAssetId,
      tags: ["连续 A+ 切片"],
      signal,
    });
    nodes.push({
      id: "aplus-" + args.masterAssetId + "-" + guide.assetId + "-" + index,
      kind: "image",
      title: slice.title,
      description: "连续 A+ 成品切片",
      assetId: asset.assetId,
      parentAssetId: args.masterAssetId,
      mediaWidth: width,
      mediaHeight: height,
      referenceOnly: true,
    });
  }
  const live = current();
  const additions = nodes.filter((node) => {
    const previous = live.items.find((item) => item.id === node.id);
    if (previous && previous.assetId !== node.assetId)
      throw Error("同一位置的切片已编辑，请保留现有结果。");
    return !previous;
  });
  await commit(live, additions, {
    guideId: guide.id,
    guideAssetId: guide.assetId,
    masterId: master.id,
    masterAssetId: args.masterAssetId,
  });
  return {
    masterAssetId: master.assetId,
    slices: nodes.map((node) => ({ nodeId: node.id, assetId: node.assetId })),
  };
}

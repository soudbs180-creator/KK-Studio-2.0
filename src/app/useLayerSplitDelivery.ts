import { useEffect, useRef } from "react";
import type { CreationTask } from "../../packages/creation-contracts/index.ts";
import type { CreationProject } from "../domain/creationTypes.ts";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";
import { loadStoredAsset } from "../features/creation/index.ts";
import { mergeLayerSplit } from "../features/canvas/index.ts";
import { decodeImage } from "../features/image-edit/index.ts";
import type { AppTaskCoordinationParams } from "./taskPorts.ts";

function latestLayerSplits(project: CreationProject) {
  const latest = new Map<string, CreationTask>();
  for (const task of project.tasks) {
    const spec = task.imageCapability;
    if (
      task.sourceItemId &&
      !task.retryOfTaskId &&
      spec?.capabilityId === "image.layer-split" &&
      spec.parameters.delivery === "layered-artboard"
    ) {
      latest.set(task.sourceItemId, task);
    }
  }
  return latest;
}

async function readLayerSplit(task: CreationTask, source: string) {
  const ids = task.imageCapability?.workflow.outputNodeIds;
  if (
    ids?.length !== 2 ||
    ids[0] !== "saveForeground" ||
    ids[1] !== "saveBackground"
  )
    throw new Error("工作流的前景／背景输出不匹配。");
  const outputId = (index: number) =>
    task.outputs?.find(
      (output) => output.index === index && output.status === "succeeded",
    )?.assetId;
  const foreground = outputId(0);
  const background = outputId(1);
  if (!foreground || !background) throw new Error("缺少已归档的拆分图层。");

  const [original, front, back] = await Promise.all(
    [source, foreground, background].map(async (id, index) => {
      const asset = await loadStoredAsset(id);
      if (!asset || (index > 0 && asset.mime !== "image/png"))
        throw new Error("无法读取拆分图层的 PNG 文件。");
      return decodeImage(asset.preview);
    }),
  );
  const { width, height } = original;
  if (
    [front, back].some(
      (image) => image.width !== width || image.height !== height,
    )
  )
    throw new Error("拆分图层尺寸与原图不一致。");
  return { source, foreground, background, width, height, taskId: task.id };
}

export function useLayerSplitDelivery({
  creationRef,
  updateProject,
  activeProjectIdRef,
  replaceCanvasItems,
  persistence,
  saveState,
}: AppTaskCoordinationParams) {
  const delivering = useRef(new Set<string>());
  useEffect(() => {
    if (saveState !== "saved" && saveState !== "saving") return;
    for (const project of creationRef.current.projects) {
      if (project.trashedAt) continue;
      const latest = latestLayerSplits(project);
      for (const item of project.items) {
        const task = latest.get(item.id);
        const source = item.assetId;
        if (
          !task ||
          !source ||
          task.status !== "succeeded" ||
          task.error ||
          task.imageCapability?.sourceAssetId !== source ||
          item.layeredImage?.splitTaskId === task.id
        )
          continue;
        const key = JSON.stringify([project.id, task.id]);
        if (delivering.current.has(key)) continue;
        delivering.current.add(key);

        const matchingItem = (current: CreationProject) => {
          if (
            current.trashedAt ||
            latestLayerSplits(current).get(item.id)?.id !== task.id
          )
            return;
          return current.items.find(
            (entry) =>
              entry.id === item.id &&
              entry.assetId === source &&
              entry.layeredImage?.splitTaskId !== task.id,
          );
        };
        void readLayerSplit(task, source)
          .then((split) => {
            let items: CanvasCollectionItem[] | undefined;
            updateProject(project.id, (current) => {
              const target = matchingItem(current);
              if (!target) return current;
              const layeredImage = mergeLayerSplit(target.layeredImage, split);
              const updatedAt = Date.now();
              items = current.items.map((entry) =>
                entry.id === target.id
                  ? { ...entry, layeredImage, updatedAt }
                  : entry,
              );
              return { ...current, items, updatedAt };
            });
            if (items && activeProjectIdRef.current === project.id)
              replaceCanvasItems(items);
            return persistence.flush();
          })
          .catch((failure: unknown) => {
            updateProject(project.id, (current) => {
              if (!matchingItem(current)) return current;
              const detail =
                failure instanceof Error ? failure.message : "图层校验失败。";
              return {
                ...current,
                tasks: current.tasks.map((entry) =>
                  entry.id === task.id
                    ? {
                        ...entry,
                        error: `拆分结果未回写，原图已保留。${detail}`,
                      }
                    : entry,
                ),
              };
            });
          })
          .finally(() => delivering.current.delete(key));
      }
    }
  });
}

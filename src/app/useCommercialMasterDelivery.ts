import { useEffect, useRef } from "react";
import type { CreationProject } from "../features/creation/index.ts";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";
import {
  archiveCommercialSlices,
  publishCommercialSlices,
} from "./appCommercialSlices.ts";
import type { AppTaskCoordinationParams } from "./taskPorts.ts";

interface Delivery {
  projectId: string;
  guideId: string;
  guideAssetId: string;
  masterId: string;
  masterAssetId: string;
}

export function pendingCommercialDeliveries(
  project: CreationProject,
): Delivery[] {
  if (project.trashedAt) return [];
  const jobs: Delivery[] = [];
  for (const task of project.tasks) {
    if (task.kind !== "image" || task.imageEdit || task.imageCapability)
      continue;
    const guide = project.items.find(
      (n) => n.id === task.sourceItemId && n.commercialSlices?.length,
    );
    if (!guide?.assetId) continue;
    for (const output of task.outputs ?? []) {
      if (output.status !== "succeeded" || !output.assetId) continue;
      const master = project.items.find(
        (n) =>
          n.id ===
            project.id + "-" + task.id + "-result-" + (output.index + 1) &&
          n.assetId === output.assetId,
      );
      if (
        master?.assetId &&
        master.commercialDelivery?.guideAssetId !== guide.assetId
      ) {
        jobs.push({
          projectId: project.id,
          guideId: guide.id,
          guideAssetId: guide.assetId,
          masterId: master.id,
          masterAssetId: master.assetId,
        });
      }
    }
  }
  return jobs;
}

async function deliver(
  job: Delivery,
  params: AppTaskCoordinationParams,
  signal: AbortSignal,
) {
  const getProject = () =>
    params.creationRef.current.projects.find(
      (p) => p.id === job.projectId && !p.trashedAt,
    );
  const update = async (nodes: CanvasCollectionItem[], error?: string) => {
    let items: CanvasCollectionItem[] | undefined;
    params.updateProject(job.projectId, (current) => {
      const next = publishCommercialSlices(current, nodes, job, error);
      if (next !== current) items = next.items;
      return next;
    });
    if (items && params.activeProjectIdRef.current === job.projectId)
      params.replaceCanvasItems(items);
    await params.persistence.flush();
  };
  const initialChat = getProject()?.activeChatId;
  try {
    await archiveCommercialSlices(
      { guideNodeId: job.guideId, masterAssetId: job.masterAssetId },
      getProject,
      (_p, nodes) => update(nodes),
      signal,
    );
  } catch (error) {
    if (signal.aborted || getProject()?.activeChatId !== initialChat) return;
    await update([], error instanceof Error ? error.message : "无法归档切片");
  }
}

export function useCommercialMasterDelivery(params: AppTaskCoordinationParams) {
  const running = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const jobs = running.current;
    return () => {
      for (const controller of jobs.values()) controller.abort();
      jobs.clear();
    };
  }, []);
  useEffect(() => {
    if (params.saveState !== "saved") return;
    for (const project of params.creationRef.current.projects) {
      for (const job of pendingCommercialDeliveries(project)) {
        const key = JSON.stringify([
          job.projectId,
          job.masterId,
          job.guideAssetId,
        ]);
        if (running.current.has(key)) continue;
        const controller = new AbortController();
        running.current.set(key, controller);
        void deliver(job, params, controller.signal)
          .catch(() => console.warn("母图切片保存失败，请检查项目保存状态。"))
          .finally(() => {
            if (running.current.get(key) === controller)
              running.current.delete(key);
          });
      }
    }
  });
}

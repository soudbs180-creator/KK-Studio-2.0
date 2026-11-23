import { useContext, useEffect, useState } from "react";
import { isConnectionReady } from "../../domain/providerConnections.ts";
import { taskRetryAvailability } from "../../domain/imageTaskRetry.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import {
  imageCapabilitySchema,
  type ImageCapabilityId,
} from "../../../packages/creation-contracts/index.ts";
import { CanvasImageCommandContext } from "../../runtime/canvasCommandRuntime.tsx";
import { readProviderConnections } from "../../integrations/providers/providerStore.ts";
import { readLocalWorkflows, type WorkflowRecord } from "../comfyui/index.ts";
import { imageCapabilityActionLabels } from "./imageCapabilityActions.ts";
import {
  capabilityFromWorkflow,
  standardImageCapability,
} from "./imageCapabilityWorkflow.ts";
import { readComfyImageModels } from "./comfyImageModels.ts";

export function useImageCapabilityDialog(
  source: CanvasCollectionItem,
  capabilityId: ImageCapabilityId,
  layeredArtboard = false,
) {
  const command = useContext(CanvasImageCommandContext);
  const [saved] = useState(() => {
    const spec = source.imageCapability;
    if (layeredArtboard || spec?.capabilityId !== capabilityId) return;
    if (spec.capabilityId === "image.layer-split" && spec.parameters.delivery)
      return;
    return spec;
  });
  const savedRecord: WorkflowRecord | undefined = saved
    ? {
        id: "canvas-image-capability",
        name: "已保存的画布配置",
        description: "原图保存的编辑工作流",
        source: "created",
        tags: [],
        createdAt: 0,
        updatedAt: 0,
        workflow: saved.workflow.nodes,
      }
    : undefined;
  const connections = readProviderConnections().filter(
    (connection) =>
      connection.kind === "local_comfyui" &&
      connection.authMode === "none" &&
      connection.state !== "disabled",
  );
  const [connectionId, setConnectionId] = useState(
    connections.find(
      (connection) =>
        connection.id ===
        (source.imageCapabilityConnectionId ?? source.providerConnectionId),
    )?.id ??
      connections[0]?.id ??
      "",
  );
  const connection = connections.find(
    (connection) => connection.id === connectionId,
  );
  const [records, setRecords] = useState(() => [
      ...(savedRecord ? [savedRecord] : []),
      ...readLocalWorkflows(),
    ]),
    [record, setRecord] = useState<WorkflowRecord | undefined>(savedRecord);
  const [models, setModels] = useState({
    checkpoints: [] as string[],
    upscaleModels: [] as string[],
    backgroundModels: [] as string[],
  });
  const [checkpoint, setCheckpoint] = useState(""),
    [upscaleModel, setUpscaleModel] = useState(""),
    [backgroundModel, setBackgroundModel] = useState("");
  const [padding, setPadding] = useState(
      saved?.capabilityId === "image.outpaint"
        ? saved.parameters
        : {
            left: 128,
            right: 128,
            top: 128,
            bottom: 128,
          },
    ),
    [scale, setScale] = useState<2 | 4>(
      saved?.capabilityId === "image.upscale" ? saved.parameters.scale : 2,
    );
  const [prompt, setPrompt] = useState(source.imageCapabilityPrompt ?? ""),
    [error, setError] = useState(""),
    [verifiedInventory, setVerifiedInventory] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [refresh, setRefresh] = useState(0);
  const inventoryKey = connection
    ? JSON.stringify([connection.id, connection.baseUrl, refresh])
    : "";
  const reading = Boolean(inventoryKey && verifiedInventory !== inventoryKey);
  const missingSplitModel =
    capabilityId === "image.layer-split" &&
    !record &&
    (reading || !models.backgroundModels.includes(backgroundModel));
  const sourceTasks =
    command?.tasks.filter(
      (task) =>
        task.sourceItemId === source.id &&
        task.imageCapability?.capabilityId === capabilityId &&
        task.imageCapability.sourceAssetId === source.assetId,
    ) ?? [];
  const task =
    sourceTasks
      .filter((task) => task.status === "running" || task.status === "queued")
      .at(-1) ?? sourceTasks.at(-1);
  const root =
    sourceTasks.find((entry) => entry.id === task?.retryOfTaskId) ?? task;
  const prior = root?.imageCapability;
  const retry = Boolean(
    layeredArtboard &&
    command?.retryTask &&
    task &&
    root &&
    prior?.capabilityId === "image.layer-split" &&
    prior.parameters.delivery === "layered-artboard" &&
    prior.workflow.nodes.model?.inputs.bg_removal_name === backgroundModel &&
    root.providerConnectionId === connection?.id &&
    root.providerBaseUrl === connection?.baseUrl &&
    taskRetryAvailability(task, sourceTasks).indices.length,
  );
  const splitConnectionUnavailable = Boolean(
    layeredArtboard &&
    connection &&
    !isConnectionReady(
      retry && connection.state === "degraded"
        ? { ...connection, state: "active" }
        : connection,
    ),
  );
  const running =
    submitting || task?.status === "queued" || task?.status === "running";
  const unresolved = sourceTasks.some(
    (task) => task.status === "unknown" || task.submissionState === "unknown",
  );
  useEffect(() => {
    if (!connection?.baseUrl) return;
    const controller = new AbortController();
    setError("");
    void readComfyImageModels(connection.baseUrl, controller.signal)
      .then((models) => {
        if (controller.signal.aborted) return;
        setModels(models);
        setCheckpoint((value) =>
          models.checkpoints.includes(value)
            ? value
            : (models.checkpoints[0] ?? ""),
        );
        setUpscaleModel((value) =>
          models.upscaleModels.includes(value)
            ? value
            : (models.upscaleModels[0] ?? ""),
        );
        setBackgroundModel((value) =>
          models.backgroundModels.includes(value)
            ? value
            : (models.backgroundModels[0] ?? ""),
        );
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setModels({
            checkpoints: [],
            upscaleModels: [],
            backgroundModels: [],
          });
          setError(
            `本地模型读取失败：${error instanceof Error ? error.message : String(error)}。请检查地址并允许应用来源。`,
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setVerifiedInventory(inventoryKey);
      });
    return () => controller.abort();
  }, [connection?.baseUrl, inventoryKey]);
  async function submit() {
    if (
      !command ||
      command.disabledReason ||
      !connection ||
      !source.assetId ||
      running ||
      reading ||
      unresolved ||
      missingSplitModel ||
      splitConnectionUnavailable
    )
      return;
    if (retry && task) {
      setError("");
      command.retryTask?.(task.id);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const parameters =
        capabilityId === "image.outpaint"
          ? padding
          : capabilityId === "image.upscale"
            ? { scale }
            : {
                layers: ["前景", "背景"],
                ...(layeredArtboard
                  ? { delivery: "layered-artboard" as const }
                  : {}),
              };
      const spec =
        record?.id === savedRecord?.id && saved
          ? imageCapabilitySchema.parse({
              ...saved,
              sourceAssetId: source.assetId,
              parameters:
                capabilityId === "image.layer-split"
                  ? saved.parameters
                  : parameters,
            })
          : record
            ? capabilityFromWorkflow(
                record.workflow,
                capabilityId,
                source.assetId,
                parameters,
              )
            : standardImageCapability(
                capabilityId,
                source.assetId,
                { checkpoint, upscaleModel, backgroundModel },
                parameters,
              );
      command.updateItem?.(source.id, {
        imageCapability: spec,
        imageCapabilityConnectionId: connection.id,
        imageCapabilityPrompt: prompt,
      });
      const failure = await command.submit({
        sourceItemId: source.id,
        providerConnectionId: connection.id,
        model: connection.model || "ComfyUI",
        prompt:
          prompt.trim() ||
          `按已配置工作流执行${imageCapabilityActionLabels[capabilityId]}。`,
        count: spec.workflow.outputNodeIds.length,
        imageCapability: spec,
        signal: new AbortController().signal,
      });
      if (failure) setError(failure);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setSubmitting(false);
    }
  }
  return {
    command,
    connections,
    connectionId,
    setConnectionId,
    connection,
    records,
    record,
    setRecord,
    setRecords,
    models,
    checkpoint,
    setCheckpoint,
    upscaleModel,
    setUpscaleModel,
    backgroundModel,
    setBackgroundModel,
    padding,
    setPadding,
    scale,
    setScale,
    prompt,
    setPrompt,
    error,
    setError,
    reading,
    missingSplitModel,
    splitConnectionUnavailable,
    retry,
    root,
    task,
    running,
    unresolved,
    setRefresh,
    submit,
  };
}

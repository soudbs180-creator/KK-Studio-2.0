import { CapabilityRegistryError } from "../features/capabilities/index.ts";
import { isTauri } from "@tauri-apps/api/core";
import {
  createComfyImageDecompositionPort,
  DEFAULT_COMFY_ENDPOINT,
  nativeComfyRuntime,
  validateExecutableWorkflow,
  workflowOutputs,
  type WorkflowRecord,
} from "../features/comfyui/index.ts";
import {
  imageDecompositionResultSchema,
  type ImageDecompositionPort,
} from "../features/canvas/index.ts";
import {
  loadStoredAsset,
  storeGeneratedAsset,
} from "../features/creation/index.ts";
import { decodeImage } from "../features/image-edit/index.ts";
import { uploadComfyImage } from "../integrations/generation/comfyImageCapability.ts";

import { blobDataUrl } from "../runtime/blobDataUrl.ts";

export function findDecompositionWorkflow(records: readonly WorkflowRecord[]) {
  const configured = records.filter(
    (record) => record.name === "kk-decomposition",
  );
  if (configured.length !== 1) return;
  const record = configured[0];
  const loaders = Object.entries(record.workflow).filter(
    ([, node]) => node.class_type === "LoadImage",
  );
  if (record.needsConversion || loaders.length !== 1) return;
  return { record, loaderId: loaders[0][0] };
}

export function appComfyDecomposition(
  readRecords: () => readonly WorkflowRecord[],
): ImageDecompositionPort {
  const clientId = crypto.randomUUID();
  const decompose: ImageDecompositionPort["decompose"] = async (
    request,
    signal,
  ) => {
    const selected = findDecompositionWorkflow(readRecords());
    if (!selected)
      throw new Error(
        "请在工作流库导入唯一的 kk-decomposition.json API 工作流，且仅含一个 LoadImage。",
      );
    validateExecutableWorkflow(selected.record);
    const asset = await loadStoredAsset(request.image.assetRef);
    if (!asset || asset.assetId !== request.image.assetRef)
      throw new Error("拆层原件未归档或已移除。");
    const { width, height } = await decodeImage(asset.preview, signal);
    if (width !== request.image.width || height !== request.image.height)
      throw new Error("拆层原件尺寸不匹配。");
    signal?.throwIfAborted();
    const desktop = isTauri();
    const filename = desktop
      ? await nativeComfyRuntime.json("/upload/image", {
          source: asset.preview,
        })
      : await uploadComfyImage(
          DEFAULT_COMFY_ENDPOINT,
          { dataUrl: asset.preview, mime: asset.mime },
          signal,
        );
    if (typeof filename !== "string" || !filename)
      throw new Error("上传拆层原件后未收到文件名。");
    signal?.throwIfAborted();
    const workflow = structuredClone(selected.record.workflow);
    const loader = workflow[selected.loaderId];
    loader.inputs = { ...loader.inputs, image: filename };
    const port = createComfyImageDecompositionPort({
      clientId,
      workflow,
      runtime: desktop
        ? nativeComfyRuntime
        : {
            async json(path, body) {
              const response = await fetch(DEFAULT_COMFY_ENDPOINT + path, {
                method: body === undefined ? "GET" : "POST",
                headers:
                  body === undefined
                    ? undefined
                    : { "Content-Type": "application/json" },
                body: body === undefined ? undefined : JSON.stringify(body),
                credentials: "omit",
                redirect: "error",
                signal: signal
                  ? AbortSignal.any([signal, AbortSignal.timeout(10_000)])
                  : AbortSignal.timeout(10_000),
              });
              if (!response.ok) throw new Error("本机 ComfyUI 请求失败。");
              return response.json();
            },
          },
      async parseHistoryOutput(entry, input) {
        const history = entry as {
          prompt: unknown[];
          outputs?: Record<string, { layered_scene?: unknown }>;
        };
        const values = Object.values(history.outputs ?? {}).flatMap(
          ({ layered_scene }) =>
            layered_scene === undefined ? [] : [layered_scene],
        );
        if (!values.length) return;
        if (values.length !== 1)
          throw new Error("拆层工作流返回了多个图层清单。");
        const value = values[0];
        const raw =
          Array.isArray(value) && value.length === 1 ? value[0] : value;
        const result = imageDecompositionResultSchema.parse(
          typeof raw === "string" ? JSON.parse(raw) : raw,
        );
        if (
          result.sourceImage.assetRef !== filename ||
          result.sourceImage.width !== input.image.width ||
          result.sourceImage.height !== input.image.height ||
          result.editableText.length > input.parameters.maxTextLayers
        )
          throw new Error("拆层回执与提交的原图或文字上限不符。");

        const promptId = String(history.prompt[1] ?? "");
        const outputs = workflowOutputs({ [promptId]: entry }, [
          clientId + "-decomp",
        ]);
        const rasters = await Promise.all(
          [result.background, result.subjectForeground].map(async (layer) => {
            const matching = outputs.filter(
              (output) => output.nodeId === layer.assetRef,
            );
            if (
              matching.length !== 1 ||
              !matching[0].filename.toLowerCase().endsWith(".png")
            )
              throw new Error("每个栅格图层都必须对应一张 ComfyUI PNG 产物。");
            const output = matching[0];
            let source: string;
            if (desktop) {
              source = await nativeComfyRuntime.readOutput(output);
            } else {
              const query = new URLSearchParams({
                filename: output.filename,
                subfolder: output.subfolder,
                type: output.type,
              });
              const response = await fetch(
                DEFAULT_COMFY_ENDPOINT + "/view?" + query,
                {
                  credentials: "omit",
                  redirect: "error",
                  signal: signal
                    ? AbortSignal.any([signal, AbortSignal.timeout(10_000)])
                    : AbortSignal.timeout(10_000),
                },
              );
              if (!response.ok) throw new Error("读取 ComfyUI 图层产物失败。");
              const blob = await response.blob();
              if (blob.type !== "image/png" || blob.size > 32 * 1024 * 1024)
                throw new Error("ComfyUI 图层产物类型或大小无效。");
              source = await blobDataUrl(blob);
            }
            if (!source.startsWith("data:image/png;base64,"))
              throw new Error("ComfyUI 图层不是 PNG。");
            const { width, height } = await decodeImage(source, signal);
            if (width !== input.image.width || height !== input.image.height)
              throw new Error("ComfyUI 图层尺寸与原图不符。");
            return source;
          }),
        );
        const [background, subject] = await Promise.all(
          rasters.map((source) =>
            storeGeneratedAsset({
              source,
              provider: "ComfyUI",
              providerRequestId: promptId,
              sourceJobId: promptId,
              parentId: input.image.assetRef,
              signal,
            }),
          ),
        );
        return {
          ...result,
          sourceImage: input.image,
          background: { ...result.background, assetRef: background.assetId },
          subjectForeground: {
            ...result.subjectForeground,
            assetRef: subject.assetId,
          },
        };
      },
    });
    return port.decompose(request, signal);
  };
  return {
    id: "comfyui.image-decomposition.v1",
    async decompose(request, signal) {
      try {
        return await decompose(request, signal);
      } catch (error) {
        throw new CapabilityRegistryError(
          "execution_rejected",
          "本机拆层未完成，请检查原图、工作流与 ComfyUI 运行状态。",
          { cause: error },
        );
      }
    },
  };
}

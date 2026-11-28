import {
  applyCanvasOperation,
  type CanvasOperation,
  type CanvasOperationState,
} from "../domain/canvasOperations.ts";
import {
  describeRenderedAsset,
  designCompositionLineageSchema,
} from "../domain/designComposition.ts";
import { layeredImageAssetIds } from "../domain/layeredSceneModel.ts";
import { renderDesignComposition } from "../features/canvas/index.ts";
import {
  loadStoredAsset,
  storeGeneratedAsset,
} from "../features/creation/index.ts";
import { canonicalJson } from "../features/projects/index.ts";

import {
  defaultsToDesignOcr,
  verifyDesignOcr,
} from "./designCompositionOcr.ts";

type ComposeOperation = Extract<CanvasOperation, { op: "compose_design" }>;

function projectAssets(state: CanvasOperationState) {
  return new Set(
    state.items.flatMap((item) => [
      ...(item.assetId ? [item.assetId] : []),
      ...(item.layeredImage ? layeredImageAssetIds(item.layeredImage) : []),
    ]),
  );
}

/** Prepare an archived PNG, then hand the mutation back to the existing add-card path. */
export async function prepareDesignCard(
  { payload }: ComposeOperation,
  getState: () => CanvasOperationState,
  ensureCurrent: () => void,
) {
  const { composition, png, width, height } = await renderDesignComposition(
    payload.template,
    payload.run,
    projectAssets(getState()),
  );
  ensureCurrent();
  const state = getState();
  const currentAssets = projectAssets(state);
  if (composition.sourceAssets.some((id) => !currentAssets.has(id)))
    throw new Error("设计源素材已从当前画布移除。");
  const previous = state.items.find((item) => item.id === payload.cardId);
  if (
    previous &&
    (previous.kind !== "image" || previous.title !== payload.title)
  )
    throw new Error("设计结果节点编号已被占用。");
  const ocr =
    (payload.requireOcr ?? defaultsToDesignOcr())
      ? await verifyDesignOcr(composition, png, ensureCurrent)
      : undefined;
  const imageSources = await Promise.all(
    composition.sourceAssets.map(async (assetId) => {
      const source = await loadStoredAsset(assetId);
      if (!source) throw new Error("设计源素材原件无法读取。");
      return {
        assetId,
        sha256: source.sha256,
        provider: source.provenance.provider,
        model: source.provenance.model,
      };
    }),
  );
  ensureCurrent();
  const asset = await storeGeneratedAsset({
    source: png,
    sourceKind: "upload",
    sourceJobId: composition.identity.runId,
    parentId: composition.sourceAssets[0],
    isAiGenerated: false,
    tags: ["设计合成"],
  });
  const receipt = describeRenderedAsset(composition, {
    assetRef: asset.assetId,
    width,
    height,
    format: "png",
    rendererVersion: "kk-layered-2d/1",
  });
  const lineage = designCompositionLineageSchema.parse({
    ...receipt,
    imageSources,
    textSlots: composition.textSlots,
    textModel: composition.textModel,
    ocr,
  });
  const readBack = await loadStoredAsset(asset.assetId);
  if (readBack?.mime !== "image/png" || readBack.sha256 !== asset.sha256)
    throw new Error("设计素材归档回读失败。");
  ensureCurrent();
  const latest = getState();
  const stillPresent = latest.items.find((item) => item.id === payload.cardId);
  if (
    stillPresent &&
    (stillPresent.assetId !== asset.assetId ||
      stillPresent.title !== payload.title)
  )
    throw new Error("设计结果节点编号已被占用。");
  if (stillPresent?.designComposition) {
    if (
      canonicalJson(stillPresent.designComposition) !== canonicalJson(lineage)
    )
      throw new Error("设计结果已归档，请使用新节点编号运行不同的合成。");
    return { receipt: stillPresent.designComposition };
  }
  const card = stillPresent ?? {
    id: payload.cardId,
    kind: "image" as const,
    title: payload.title,
    assetId: asset.assetId,
    description: "",
  };
  const position = latest.canvas.positions[payload.cardId] ?? payload.position;
  if (!stillPresent)
    applyCanvasOperation(latest, {
      op: "add_card",
      payload: { card, position },
    });
  return {
    receipt: lineage,
    preview: readBack.preview,
    mode: stillPresent ? ("enrich" as const) : ("insert" as const),
    card,
    position,
  };
}

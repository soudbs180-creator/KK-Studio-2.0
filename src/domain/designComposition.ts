import { z } from "zod";
import {
  layeredArtboardSchema,
  type LayeredArtboard,
  type LayeredSceneLayer,
} from "./layeredSceneModel.ts";

const id = z.string().trim().min(1).max(160);
const revision = z.number().int().positive().safe();
const slotName = id.refine(
  (name) => !["__proto__", "prototype", "constructor"].includes(name),
  "INVALID_SLOT_NAME",
);
const textSlot = z.strictObject({
  kind: z.literal("text"),
  name: slotName,
  layerId: id,
  maxLines: z.number().int().min(1).max(100),
  overflow: z.enum(["shrink", "clip", "reject"]),
});
const template = z.strictObject({
  id,
  version: revision,
  artboard: layeredArtboardSchema,
  slots: z
    .array(
      z.discriminatedUnion("kind", [
        textSlot,
        z.strictObject({
          kind: z.literal("image"),
          name: slotName,
          layerId: id,
        }),
      ]),
    )
    .max(500),
});
const run = z.strictObject({
  id,
  templateId: id,
  templateVersion: revision,
  textSlots: z.record(slotName, z.string().min(1).max(10000)),
  imageSlots: z.record(slotName, id),
  textModel: id.optional(),
});
export type DesignTemplate = z.infer<typeof template>;
export type CompositionRun = z.infer<typeof run>;

export interface BoundComposition {
  identity: { runId: string; templateId: string; templateVersion: number };
  artboard: LayeredArtboard;
  textLayout: ReadonlyArray<
    Pick<z.infer<typeof textSlot>, "layerId" | "maxLines" | "overflow">
  >;
  sourceAssets: readonly string[];
  textSlots: CompositionRun["textSlots"];
  textModel?: string;
}

function assetReferences(artboard: LayeredArtboard): string[] {
  return [
    ...new Set(
      artboard.layers.flatMap((layer) =>
        layer.kind === "Mask"
          ? [layer.maskAssetRef, layer.replacementAssetRef]
          : "assetRef" in layer
            ? [layer.assetRef]
            : [],
      ),
    ),
  ];
}

/** Bind the template to an existing artboard without persisting or rendering it. */
export function bindDesignComposition(
  templateInput: unknown,
  runInput: unknown,
): BoundComposition {
  const design = template.parse(templateInput);
  const execution = run.parse(runInput);
  if (
    design.id !== execution.templateId ||
    design.version !== execution.templateVersion
  )
    throw new Error("COMPOSITION_TEMPLATE_REVISION_MISMATCH");

  const layers = new Map(
    design.artboard.layers.map((layer) => [layer.id, layer]),
  );
  const used = new Set<string>();
  const layout: BoundComposition["textLayout"][number][] = [];
  const bound = new Map<string, LayeredSceneLayer>();
  for (const slot of design.slots) {
    const key = slot.kind + ":" + slot.name;
    const layer = layers.get(slot.layerId);
    if (used.has(key) || bound.has(slot.layerId))
      throw new Error("DUPLICATE_COMPOSITION_SLOT");
    used.add(key);

    if (slot.kind === "text" && layer?.kind === "EditableText") {
      if (!Object.hasOwn(execution.textSlots, slot.name))
        throw new Error("COMPOSITION_SLOT_UNBOUND");
      bound.set(layer.id, { ...layer, text: execution.textSlots[slot.name] });
      layout.push({
        layerId: layer.id,
        maxLines: slot.maxLines,
        overflow: slot.overflow,
      });
    } else if (slot.kind === "image" && layer && "assetRef" in layer) {
      if (!Object.hasOwn(execution.imageSlots, slot.name))
        throw new Error("COMPOSITION_SLOT_UNBOUND");
      bound.set(layer.id, {
        ...layer,
        assetRef: execution.imageSlots[slot.name],
      });
    } else {
      throw new Error("COMPOSITION_SLOT_TARGET_MISMATCH");
    }
  }

  for (const name of Object.keys(execution.textSlots))
    if (!used.has("text:" + name)) throw new Error("UNKNOWN_COMPOSITION_SLOT");
  for (const name of Object.keys(execution.imageSlots))
    if (!used.has("image:" + name)) throw new Error("UNKNOWN_COMPOSITION_SLOT");

  const artboard = layeredArtboardSchema.parse({
    ...design.artboard,
    layers: design.artboard.layers.map((layer) => {
      const replacement = bound.get(layer.id);
      if (!replacement && layer.kind === "EditableText")
        throw new Error("COMPOSITION_TEXT_WITHOUT_SLOT");
      return replacement ?? layer;
    }),
  });
  return {
    identity: {
      runId: execution.id,
      templateId: design.id,
      templateVersion: design.version,
    },
    artboard,
    textLayout: layout,
    sourceAssets: assetReferences(artboard),
    textSlots: execution.textSlots,
    textModel: execution.textModel,
  };
}

const renderedOutput = z.strictObject({
  assetRef: id,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  format: z.enum(["png", "webp", "svg"]),
  rendererVersion: id,
});
export type RenderedAsset = z.infer<typeof renderedOutput> &
  BoundComposition["identity"] & { sourceAssets: readonly string[] };

export const designCompositionLineageSchema = z.strictObject({
  ...renderedOutput.shape,
  runId: id,
  templateId: id,
  templateVersion: revision,
  sourceAssets: z.array(id).max(1000),
  imageSources: z
    .array(
      z.strictObject({
        assetId: id,
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        provider: z.string().max(80).optional(),
        model: z.string().max(120).optional(),
      }),
    )
    .max(1000),
  textSlots: run.shape.textSlots,
  textModel: id.optional(),
  ocr: z
    .strictObject({
      checkedSourceAssets: z.number().int().nonnegative(),
      recognized: z.string().min(1).max(10000),
    })
    .optional(),
});
export type DesignCompositionLineage = z.infer<
  typeof designCompositionLineageSchema
>;

/** Add lineage to a renderer-owned asset receipt after checking its identity. */
export function describeRenderedAsset(
  composition: BoundComposition,
  output: z.infer<typeof renderedOutput>,
): RenderedAsset {
  const result = renderedOutput.parse(output);
  if (
    result.width !== composition.artboard.width ||
    result.height !== composition.artboard.height
  )
    throw new Error("COMPOSITION_OUTPUT_DIMENSIONS_MISMATCH");
  if (composition.sourceAssets.includes(result.assetRef))
    throw new Error("COMPOSITION_OUTPUT_REUSES_SOURCE");
  return {
    ...result,
    ...composition.identity,
    sourceAssets: [...composition.sourceAssets],
  };
}

// SPDX-License-Identifier: MIT
import { z } from "zod";

const id = z.string().trim().min(1).max(160);
const ratio = z.number().finite().min(0).max(1);
const dimension = z.number().finite().positive().max(32768);

/** Asset identities only; decoding, storage and inference belong to injected hosts. */
export const layeredImageSchema = z.strictObject({
  assetRef: id,
  width: dimension.int(),
  height: dimension.int(),
});

/** Coordinates are relative to the containing artboard or vector container. */
export const layeredFrameSchema = z
  .strictObject({ x: ratio, y: ratio, width: ratio.gt(0), height: ratio.gt(0) })
  .refine(
    (frame) => frame.x + frame.width <= 1 && frame.y + frame.height <= 1,
    {
      message: "LAYER_FRAME_OUT_OF_BOUNDS",
    },
  );

const layerFields = {
  id,
  frame: layeredFrameSchema,
  locked: z.boolean(),
  visible: z.boolean(),
  opacity: ratio,
};

export const backgroundLayerSchema = z.strictObject({
  ...layerFields,
  kind: z.literal("Background"),
  assetRef: id,
  frame: z.strictObject({
    x: z.literal(0),
    y: z.literal(0),
    width: z.literal(1),
    height: z.literal(1),
  }),
});

export const subjectForegroundLayerSchema = z.strictObject({
  ...layerFields,
  kind: z.literal("SubjectForeground"),
  assetRef: id,
});

export const logoProtectionLayerSchema = z.strictObject({
  ...layerFields,
  kind: z.literal("LogoProtection"),
  assetRef: id,
  locked: z.literal(true),
  visible: z.literal(true),
  opacity: z.literal(1),
});

const maskLayerSchema = z.strictObject({
  ...layerFields,
  kind: z.literal("Mask"),
  targetLayerId: id,
  maskAssetRef: id,
  replacementAssetRef: id,
});

const color = z.string().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/);
const shapeFields = { id, frame: layeredFrameSchema, fill: color };
const vectorShapeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...shapeFields, kind: z.literal("Rectangle") }),
  z.strictObject({ ...shapeFields, kind: z.literal("Ellipse") }),
  z.strictObject({
    ...shapeFields,
    kind: z.literal("Polygon"),
    points: z
      .array(z.strictObject({ x: ratio, y: ratio }))
      .min(3)
      .max(2048),
  }),
]);

const vectorLayerSchema = z.strictObject({
  ...layerFields,
  kind: z.literal("Vector"),
  shapes: z.array(vectorShapeSchema).min(1).max(500),
});

/** Text stays text with explicit typesetting; it is never an image/path surrogate. */
export const editableTextLayerSchema = z.strictObject({
  ...layerFields,
  kind: z.literal("EditableText"),
  text: z
    .string()
    .min(1)
    .max(10000)
    .refine((text) => text.trim().length > 0),
  role: z.enum(["brand_copy", "other"]),
  typography: z.strictObject({
    fontFamily: z.string().trim().min(1).max(200),
    fontSize: z.number().finite().positive().max(4096),
    fontWeight: z.number().int().min(100).max(900),
    lineHeight: z.number().finite().positive().max(10),
    letterSpacing: z.number().finite().min(-1).max(10),
    align: z.enum(["left", "center", "right", "justify"]),
    color,
  }),
});
export type EditableTextLayer = z.infer<typeof editableTextLayerSchema>;

export const layeredSceneLayerSchema = z.discriminatedUnion("kind", [
  backgroundLayerSchema,
  subjectForegroundLayerSchema,
  logoProtectionLayerSchema,
  maskLayerSchema,
  vectorLayerSchema,
  editableTextLayerSchema,
]);
export type LayeredSceneLayer = z.infer<typeof layeredSceneLayerSchema>;

export const layeredArtboardSchema = z
  .strictObject({
    id,
    width: dimension.int(),
    height: dimension.int(),
    /** Back to front; no second zIndex source of truth. */
    layers: z.array(layeredSceneLayerSchema).min(1).max(500),
    /** Opaque external workflow identities, never workflow state or executables. */
    workflowAttachments: z
      .array(
        z.strictObject({
          workflowId: id,
          nodeId: id,
          portId: id,
          direction: z.enum(["input", "output"]),
          layerId: id.optional(),
        }),
      )
      .max(64),
  })
  .superRefine((artboard, ctx) => {
    const seen = new Map<string, LayeredSceneLayer>();
    if (artboard.layers[0]?.kind !== "Background")
      ctx.addIssue({
        code: "custom",
        path: ["layers", 0],
        message: "BACKGROUND_MUST_BE_FIRST",
      });
    artboard.layers.forEach((layer, index) => {
      const path = ["layers", index];
      if (layer.id === artboard.id || seen.has(layer.id))
        ctx.addIssue({ code: "custom", path, message: "DUPLICATE_SCENE_ID" });
      if (layer.kind === "Background" && index !== 0)
        ctx.addIssue({
          code: "custom",
          path,
          message: "BACKGROUND_MUST_BE_UNIQUE",
        });
      if (layer.kind === "Mask") {
        const target = seen.get(layer.targetLayerId);
        if (
          !target ||
          (target.kind !== "Background" && target.kind !== "Vector")
        )
          ctx.addIssue({
            code: "custom",
            path,
            message: "MASK_TARGET_MUST_PRECEDE_MASK",
          });
      }
      if (
        layer.kind === "Vector" &&
        new Set(layer.shapes.map((shape) => shape.id)).size !==
          layer.shapes.length
      )
        ctx.addIssue({ code: "custom", path, message: "DUPLICATE_SHAPE_ID" });
      seen.set(layer.id, layer);
    });
    const attachments = new Set<string>();
    artboard.workflowAttachments.forEach((attachment, index) => {
      const path = ["workflowAttachments", index];
      if (attachment.layerId && !seen.has(attachment.layerId))
        ctx.addIssue({
          code: "custom",
          path,
          message: "WORKFLOW_LAYER_NOT_FOUND",
        });
      const key = JSON.stringify(attachment);
      if (attachments.has(key))
        ctx.addIssue({
          code: "custom",
          path,
          message: "DUPLICATE_WORKFLOW_ATTACHMENT",
        });
      attachments.add(key);
    });
  });
export type LayeredArtboard = z.infer<typeof layeredArtboardSchema>;

/** Versioned interchange DTO only; this module owns no document/history state. */
export const layeredSceneGraphSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    artboards: z.array(layeredArtboardSchema).min(1).max(64),
  })
  .superRefine((scene, ctx) => {
    const ids = new Set<string>();
    let layerCount = 0;
    scene.artboards.forEach((artboard, index) => {
      layerCount += artboard.layers.length;
      for (const entry of [artboard, ...artboard.layers]) {
        if (ids.has(entry.id))
          ctx.addIssue({
            code: "custom",
            path: ["artboards", index],
            message: "DUPLICATE_SCENE_ID",
          });
        ids.add(entry.id);
      }
    });
    if (layerCount > 2000)
      ctx.addIssue({
        code: "custom",
        path: ["artboards"],
        message: "SCENE_LAYER_LIMIT",
      });
  });
export type LayeredSceneGraph = z.infer<typeof layeredSceneGraphSchema>;

/** Strict parsing normalizes identifiers and field order without reordering layers. */
export function normalizeLayeredSceneGraph(input: unknown): LayeredSceneGraph {
  return layeredSceneGraphSchema.parse(input);
}

export function serializeLayeredSceneGraph(input: unknown): string {
  return JSON.stringify(normalizeLayeredSceneGraph(input));
}

/** Structural W2 referenceCritique handoff; no import or execution of another plugin. */
export const referenceTextOverlaySchema = z.strictObject({
  strategy: z.literal("editable_text_layer"),
  targetStage: z.literal("S2"),
  burnInBrandCopy: z.literal(false),
  requiredCopyBlocks: z.number().int().min(1).max(64),
  note: z.string().trim().min(1).max(2000),
});

export function validateReferenceTextOverlay(
  rawArtboard: unknown,
  rawInstruction: unknown,
): EditableTextLayer[] {
  const artboard = layeredArtboardSchema.parse(rawArtboard);
  const instruction = referenceTextOverlaySchema.parse(rawInstruction);
  const copy = artboard.layers.filter(
    (layer): layer is EditableTextLayer =>
      layer.kind === "EditableText" &&
      layer.role === "brand_copy" &&
      layer.visible &&
      layer.opacity > 0,
  );
  if (copy.length < instruction.requiredCopyBlocks)
    throw new Error("EDITABLE_BRAND_COPY_REQUIRED");
  return copy;
}

export const layeredCanvasImageSchema = z
  .strictObject({
    sourceAssetId: id.regex(/^asset-[a-f0-9]{24}$/),
    artboard: layeredArtboardSchema,
    splitTaskId: id.optional(),
  })
  .superRefine((value, ctx) => {
    const layers = value.artboard.layers;
    if (!layers[0]?.locked || !layers[0]?.visible || layers[0].opacity !== 1)
      ctx.addIssue({
        code: "custom",
        message: "LAYERED_BACKGROUND_MUST_BE_LOCKED",
      });
    let protectedLogo = false;
    for (const layer of layers) {
      if (layer.kind === "LogoProtection") {
        protectedLogo = true;
        if (layer.assetRef !== value.sourceAssetId)
          ctx.addIssue({ code: "custom", message: "LOGO_SOURCE_MISMATCH" });
      } else if (protectedLogo) {
        ctx.addIssue({
          code: "custom",
          message: "LOGO_MUST_BE_ABOVE_EDITABLE_LAYERS",
        });
      }
      const ids =
        layer.kind === "Mask"
          ? [layer.maskAssetRef, layer.replacementAssetRef]
          : "assetRef" in layer
            ? [layer.assetRef]
            : [];
      if (ids.some((id) => !/^asset-[a-f0-9]{24}$/.test(id)))
        ctx.addIssue({ code: "custom", message: "LAYER_ASSET_ID_INVALID" });
    }
  });
export type LayeredCanvasImage = z.infer<typeof layeredCanvasImageSchema>;

export function layeredImageAssetIds(value: LayeredCanvasImage): string[] {
  return [
    ...new Set([
      value.sourceAssetId,
      ...value.artboard.layers.flatMap((layer) =>
        layer.kind === "Mask"
          ? [layer.maskAssetRef, layer.replacementAssetRef]
          : "assetRef" in layer
            ? [layer.assetRef]
            : [],
      ),
    ]),
  ];
}

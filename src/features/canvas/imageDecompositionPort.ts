// SPDX-License-Identifier: MIT
import { z } from "zod";
import {
  backgroundLayerSchema,
  editableTextLayerSchema,
  layeredImageSchema,
  subjectForegroundLayerSchema,
} from "./layeredSceneGraph.ts";

export const imageDecompositionRequestSchema = z.strictObject({
  image: layeredImageSchema,
  sourceKind: z.enum(["original", "finished"]),
  parameters: z.strictObject({
    maxTextLayers: z.number().int().min(0).max(64),
    subjectHint: z.string().trim().min(1).max(1000).optional(),
  }),
});
export type ImageDecompositionRequest = z.infer<
  typeof imageDecompositionRequestSchema
>;

export const imageDecompositionResultSchema = z
  .strictObject({
    sourceImage: layeredImageSchema,
    background: backgroundLayerSchema,
    subjectForeground: subjectForegroundLayerSchema,
    editableText: z.array(editableTextLayerSchema).max(64),
  })
  .superRefine((result, ctx) => {
    const layers = [
      result.background,
      result.subjectForeground,
      ...result.editableText,
    ];
    if (new Set(layers.map((layer) => layer.id)).size !== layers.length)
      ctx.addIssue({
        code: "custom",
        message: "DECOMPOSITION_DUPLICATE_LAYER_ID",
      });
  });
export type ImageDecompositionResult = z.infer<
  typeof imageDecompositionResultSchema
>;

/** The engine is host-owned and replaceable per call; raw replies are untrusted. */
export interface ImageDecompositionPort {
  readonly id: string;
  decompose(
    request: ImageDecompositionRequest,
    signal?: AbortSignal,
  ): Promise<unknown>;
}

export function requireImageDecompositionPort(
  port: ImageDecompositionPort | null | undefined,
): ImageDecompositionPort {
  if (
    !port ||
    typeof port.id !== "string" ||
    !port.id.trim() ||
    typeof port.decompose !== "function"
  )
    throw new Error("IMAGE_DECOMPOSITION_PORT_REQUIRED");
  return port;
}

export async function decomposeImageWithPort(
  port: ImageDecompositionPort | null | undefined,
  rawRequest: unknown,
  signal?: AbortSignal,
): Promise<ImageDecompositionResult> {
  const engine = requireImageDecompositionPort(port);
  const request = imageDecompositionRequestSchema.parse(rawRequest);
  const { assetRef, width, height } = request.image;
  const maxTextLayers = request.parameters.maxTextLayers;
  signal?.throwIfAborted();
  const raw = await engine.decompose(request, signal);
  signal?.throwIfAborted();
  const result = imageDecompositionResultSchema.parse(raw);
  if (
    result.sourceImage.assetRef !== assetRef ||
    result.sourceImage.width !== width ||
    result.sourceImage.height !== height
  )
    throw new Error("IMAGE_DECOMPOSITION_SOURCE_MISMATCH");
  if (result.editableText.length > maxTextLayers)
    throw new Error("IMAGE_DECOMPOSITION_TEXT_LIMIT");
  return result;
}

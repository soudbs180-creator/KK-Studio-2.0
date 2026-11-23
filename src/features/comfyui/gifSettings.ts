import type { ComfyWorkflow } from "../../domain/comfyWorkflow.ts";
import { z } from "zod";
export const gifSizes = [
  "288x288",
  "384x384",
  "512x288",
  "288x512",
  "512x512",
  "768x768",
] as const;
export const gifSettings = z
  .strictObject({
    size: z.enum(gifSizes),
    frames: z.number().int().min(2).max(16),
    delayMs: z.number().int().min(20).max(2000),
  })
  .refine(
    (s) => s.size !== "768x768" || s.frames <= 12,
    "768 × 768 最多支持 12 帧",
  )
  .transform((s) => ({ ...s, delayMs: Math.round(s.delayMs / 10) * 10 }));
export type GifSettings = z.infer<typeof gifSettings>;

export function readGif(graph: ComfyWorkflow) {
  if (graph.guide1?.class_type !== "MiniMaxH3ImageToVideo") return;
  const parsed = gifSettings.safeParse(graph.output?._meta?.kkGif);
  return parsed.success ? parsed.data : undefined;
}

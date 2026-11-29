import { z } from "zod";

export const nativeAgentToolNames = [
  "canvas_apply_ops",
  "canvas_create_attachment_nodes",
  "canvas_create_reverse_prompt_flow",
  "canvas_get_result",
  "generation_get_status",
] as const;
export type NativeAgentToolName = (typeof nativeAgentToolNames)[number];

export const generationStatusInput = z.strictObject({
  scope: z
    .enum(["all", "canvas", "image", "video", "audio", "text"])
    .optional(),
  status: z
    .enum([
      "queued",
      "running",
      "unknown",
      "partial",
      "succeeded",
      "failed",
      "cancelled",
      "offline",
      "interrupted",
    ])
    .optional(),
  sessionId: z.string().min(1).max(160).optional(),
  resourceId: z.string().min(1).max(160).optional(),
  createdFrom: z.number().int().nonnegative().optional(),
  createdTo: z.number().int().nonnegative().optional(),
  cursor: z
    .strictObject({
      projectId: z.string().min(1).max(160),
      createdAt: z.number().int().nonnegative(),
      id: z.string().min(1).max(160),
    })
    .optional(),
  taskId: z.string().min(1).max(160).optional(),
  nodeIds: z.array(z.string().min(1).max(160)).max(500).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export const attachmentNodeBatch = z.strictObject({
  nodes: z
    .array(
      z.strictObject({
        id: z.string().regex(/^image-[a-f0-9-]{36}$/),
        attachmentId: z.string().min(1).max(160),
        title: z.string().min(1).max(300),
        position: z.strictObject({
          x: z.number().finite(),
          y: z.number().finite(),
        }),
        width: z.number().positive().max(4096),
        height: z.number().positive().max(4096),
      }),
    )
    .min(1)
    .max(6),
});

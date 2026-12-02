// Generated from src/features/mcp/mcpProjectionContract.ts; do not edit.
import { z } from "zod";
import { assertConfigPayloadSafe } from "./tools.js";

export const projectedToolSchema = z.strictObject({
  name: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_.-]+$/),
  description: z.string().min(1).max(4096),
  inputSchema: z.record(z.string(), z.json()),
  readOnly: z.boolean(),
});
export type ProjectedMcpTool = z.infer<typeof projectedToolSchema>;
export const projectedCatalogSchema = z.strictObject({
  revision: z.number().int().nonnegative().safe(),
  tools: z.array(projectedToolSchema).max(2048),
});
export type ProjectedMcpCatalog = z.infer<typeof projectedCatalogSchema>;

export function parseProjectedCatalog(value: unknown): ProjectedMcpCatalog {
  assertConfigPayloadSafe(value);
  const catalog = projectedCatalogSchema.parse(value);
  if (
    new Set(catalog.tools.map((tool) => tool.name)).size !==
    catalog.tools.length
  )
    throw new Error("MCP_DUPLICATE_TOOL");
  return catalog;
}

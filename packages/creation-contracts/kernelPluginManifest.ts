import { z } from "zod";
import {
  capabilityManifestSchema,
  capabilityVersionMatches,
} from "./capability.ts";

const identifier = z
  .string()
  .max(120)
  .regex(/^[a-z][a-z0-9]*(?:[.:-][a-z0-9]+(?:-[a-z0-9]+)*)+$/);
const label = z.string().trim().min(1).max(256);
export const portIdSchema = identifier;
export const eventIdSchema = identifier;
export type PortId = z.infer<typeof portIdSchema>;
export type EventId = z.infer<typeof eventIdSchema>;

export type PluginJsonSchema =
  boolean | { [key: string]: z.infer<ReturnType<typeof z.json>> };
// Preserve JSON Schema extension vocabularies; owning parsers validate settings/tool values.
export const pluginJsonSchema: z.ZodType<PluginJsonSchema> = z.lazy(() =>
  z.union([
    z.boolean(),
    z
      .object({
        type: z
          .union([
            z.enum([
              "null",
              "boolean",
              "object",
              "array",
              "number",
              "integer",
              "string",
            ]),
            z
              .array(
                z.enum([
                  "null",
                  "boolean",
                  "object",
                  "array",
                  "number",
                  "integer",
                  "string",
                ]),
              )
              .min(1),
          ])
          .optional(),
        required: z.array(z.string()).optional(),
        properties: z.record(z.string(), pluginJsonSchema).optional(),
        $defs: z.record(z.string(), pluginJsonSchema).optional(),
        $ref: z.string().optional(),
        items: pluginJsonSchema.optional(),
        additionalProperties: pluginJsonSchema.optional(),
        allOf: z.array(pluginJsonSchema).optional(),
        anyOf: z.array(pluginJsonSchema).optional(),
        oneOf: z.array(pluginJsonSchema).optional(),
        not: pluginJsonSchema.optional(),
      })
      .catchall(z.json()),
  ]),
);

export const slotRegistrationSchema = z.strictObject({
  id: identifier,
  slot: identifier,
  title: label.optional(),
  order: z.number().int().safe().default(0),
});
export type SlotRegistration = z.infer<typeof slotRegistrationSchema>;

export const mcpToolDeclarationSchema = z.strictObject({
  name: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_.-]+$/),
  description: label,
  capabilityId: identifier,
  inputSchema: pluginJsonSchema,
});
export type McpToolDeclaration = z.infer<typeof mcpToolDeclarationSchema>;

export const kernelPluginManifestSchema = z
  .strictObject({
    id: identifier,
    title: label,
    version: z
      .string()
      .refine(
        (value) => capabilityVersionMatches(value, "*"),
        "Invalid version",
      ),
    kind: z.literal("plugin"),
    contractRange: z.string().max(256).default("^1.0.0"),
    provides: z.array(capabilityManifestSchema).max(128),
    requires: z.array(portIdSchema).max(128),
    events: z.strictObject({
      publishes: z.array(eventIdSchema).max(128),
      subscribes: z.array(eventIdSchema).max(128),
    }),
    uiSlots: z.array(slotRegistrationSchema).max(128),
    settingsSchema: pluginJsonSchema,
    mcpTools: z.array(mcpToolDeclarationSchema).max(128),
    storageNamespace: identifier,
  })
  .superRefine((manifest, ctx) => {
    const unique = (values: string[], path: string) => {
      if (new Set(values).size !== values.length)
        ctx.addIssue({
          code: "custom",
          path: [path],
          message: "Duplicate declaration",
        });
    };
    unique(
      manifest.provides.map((item) => item.id),
      "provides",
    );
    unique(manifest.requires, "requires");
    unique(manifest.events.publishes, "events");
    unique(manifest.events.subscribes, "events");
    unique(
      manifest.uiSlots.map((item) => item.id),
      "uiSlots",
    );
    unique(
      manifest.mcpTools.map((item) => item.name),
      "mcpTools",
    );
    for (const tool of manifest.mcpTools)
      if (
        !manifest.provides.some(
          (capability) => capability.id === tool.capabilityId,
        )
      )
        ctx.addIssue({
          code: "custom",
          path: ["mcpTools"],
          message: "Tool must project a provided capability",
        });
  });
export type KernelPluginManifest = z.infer<typeof kernelPluginManifestSchema>;

export function kernelPluginManifestJsonSchema() {
  return z.toJSONSchema(kernelPluginManifestSchema, { io: "input" });
}

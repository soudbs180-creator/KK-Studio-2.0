// SPDX-License-Identifier: MIT
import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
} from "../../../packages/creation-contracts/index.ts";
import type { CapabilityParser, PluginFactory } from "../capabilities/index.ts";
import {
  decomposeImageWithPort,
  imageDecompositionRequestSchema,
  type ImageDecompositionPort,
} from "./imageDecompositionPort.ts";

export const CANVAS_IMAGE_DECOMPOSITION_PORT = "canvas.image-decomposition";
export type CanvasPluginPorts = {
  [CANVAS_IMAGE_DECOMPOSITION_PORT]: ImageDecompositionPort;
};

const decomposition = capabilityManifestSchema.parse({
  id: "canvas.decompose-image",
  title: "成品图拆层",
  version: "1.0.0",
  kind: "plugin",
  input: "canvas.image-decomposition-request",
  output: "canvas.image-decomposition-result-json",
  requires: { permissions: ["ai:generate", "asset:read"] },
  adapters: [
    {
      id: "canvas.decompose-image/comfyui",
      kind: "comfyui",
      priority: 0,
      compat: "^1.0.0",
    },
  ],
  task: { progress: false, cancellable: false, resumable: false },
  lineage: { inputRoles: ["base"], relation: "derivedFrom" },
  platforms: ["desktop", "web"],
  card: "docs/features/feat-043-advanced-canvas.md",
  degrade: "需要支持拆层输出的工作流与宿主拆层端口。",
});

export const canvasCapabilitySchemas: ReadonlyMap<string, CapabilityParser> =
  new Map<string, CapabilityParser>([
    [decomposition.input, imageDecompositionRequestSchema],
    [decomposition.output, z.string().min(1)],
  ]);

const manifest = kernelPluginManifestSchema.parse({
  id: "kk.canvas",
  title: "KK Design 画布",
  version: "1.0.0",
  kind: "plugin",
  contractRange: "^1.0.0",
  provides: [decomposition],
  requires: [CANVAS_IMAGE_DECOMPOSITION_PORT],
  events: { publishes: [], subscribes: [] },
  uiSlots: [],
  settingsSchema: { type: "object", additionalProperties: false },
  mcpTools: [],
  storageNamespace: "kk.canvas",
});

const factory: PluginFactory<Record<never, never>, CanvasPluginPorts> = (
  context,
) => ({
  capabilities: {
    [decomposition.id]: async (input, execution) =>
      JSON.stringify(
        await decomposeImageWithPort(
          context.getPort(CANVAS_IMAGE_DECOMPOSITION_PORT),
          input,
          execution.signal,
        ),
      ),
  },
});

export const canvasPlugin = { id: manifest.id, manifest, factory } as const;

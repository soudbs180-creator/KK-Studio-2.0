import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
} from "../../../packages/creation-contracts/index.ts";
import type { CapabilityParser, PluginFactory } from "../capabilities/index.ts";
import {
  buildMultiReferenceMatrix,
  referenceCritiqueReportSchema,
  referenceReplacementBriefSchema,
} from "./referenceCritique.ts";

const request = z
  .strictObject({
    reports: z.array(referenceCritiqueReportSchema).min(1).max(6),
    brief: referenceReplacementBriefSchema.optional(),
  })
  .refine(
    ({ reports }) =>
      new Set(reports.map((report) => report.referenceId)).size ===
      reports.length,
    "参考图身份不能重复。",
  );
const critique = capabilityManifestSchema.parse({
  id: "agent.reference-critique",
  title: "参考图诊断分级",
  version: "1.0.0",
  kind: "plugin",
  input: "agent.reference-critique-request",
  output: "agent.reference-critique-matrix",
  requires: { permissions: [] },
  adapters: [
    {
      id: "agent.reference-critique/local",
      kind: "local-algo",
      priority: 0,
      compat: "^1.0.0",
    },
  ],
  task: { progress: false, cancellable: false, resumable: false },
  lineage: { inputRoles: ["reference"], relation: "derivedFrom" },
  platforms: ["desktop", "web"],
  card: "docs/features/feat-009-conversation.md",
  degrade: "缺少有效视觉诊断时无法分级。",
});

export const agentCapabilitySchemas: ReadonlyMap<string, CapabilityParser> =
  new Map<string, CapabilityParser>([
    [critique.input, request],
    [critique.output, z.string().min(1)],
  ]);

const manifest = kernelPluginManifestSchema.parse({
  id: "kk.agent",
  title: "KK Design Agent",
  version: "1.0.0",
  kind: "plugin",
  contractRange: "^1.0.0",
  provides: [critique],
  requires: [],
  events: { publishes: [], subscribes: [] },
  uiSlots: [],
  settingsSchema: { type: "object", additionalProperties: false },
  mcpTools: [],
  storageNamespace: "kk.agent",
});

const factory: PluginFactory<
  Record<never, never>,
  Record<never, never>
> = () => ({
  capabilities: {
    [critique.id]: async (input) => {
      const { reports, brief } = request.parse(input);
      return JSON.stringify(buildMultiReferenceMatrix(reports, brief));
    },
  },
});

export const agentPlugin = { id: manifest.id, manifest, factory } as const;

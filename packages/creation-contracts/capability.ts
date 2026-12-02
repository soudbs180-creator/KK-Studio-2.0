import { z } from "zod";
import semver from "semver";
import { CREATION_CONTRACTS_VERSION } from "./contractVersion.ts";

export const capabilityIdSchema = z
  .string()
  .max(120)
  .regex(/^[a-z]+(?:\.[a-z]+(?:-[a-z]+)*)+$/);
const label = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => value.trim().length > 0);
const version = z
  .string()
  .max(256)
  .regex(/^(0|[1-9]\d*)\./)
  .refine(
    (value) => !/\s/.test(value) && semver.valid(value) !== null,
    "Invalid semantic version",
  );
const versionRange = z
  .string()
  .min(1)
  .max(256)
  .refine(
    (value) => value.trim() === value && semver.validRange(value) !== null,
    "Invalid version range",
  );

export const permissionSchema = z.union([
  z.enum([
    "canvas:read",
    "canvas:write",
    "ai:generate",
    "asset:read",
    "asset:write",
    "storage:own",
    "filesystem:read",
  ]),
  z
    .templateLiteral(["network:", z.string().max(253)])
    .refine(
      (value) => z.hostname().safeParse(value.slice(8)).success,
      "Network permission requires an explicit hostname",
    ),
]);
export type CapabilityPermission = z.infer<typeof permissionSchema>;

const adapter = z.strictObject({
  id: z
    .string()
    .max(200)
    .regex(/^[a-z]+(?:\.[a-z]+(?:-[a-z]+)*)+\/[a-z]+(?:-[a-z]+)*$/),
  kind: z.enum(["provider-api", "comfyui", "local-algo", "external-tool"]),
  priority: z.number().int(),
  compat: versionRange,
});
const fallback = z
  .string()
  .max(377)
  .refine((value) => {
    const separator = value.indexOf("@");
    return (
      separator > 0 &&
      capabilityIdSchema.safeParse(value.slice(0, separator)).success &&
      version.safeParse(value.slice(separator + 1)).success
    );
  }, "Fallback requires capability.id@version");

/** Business capabilities are distinct from wire.ts's provider CapabilityManifest. */
export const capabilityManifestSchema = z
  .strictObject({
    id: capabilityIdSchema,
    version,
    title: label,
    kind: z.enum(["builtin", "plugin", "workflow"]),
    input: label,
    output: label,
    requires: z.strictObject({
      permissions: z.array(permissionSchema).max(128),
      modelTraits: z.array(label).max(128).default([]),
      resources: z.array(label).max(128).default([]),
    }),
    adapters: z.array(adapter).min(1).max(128),
    task: z.strictObject({
      progress: z.boolean(),
      cancellable: z.boolean(),
      resumable: z.boolean(),
      budget: z
        .strictObject({ maxMs: z.number().int().positive().safe().optional() })
        .optional(),
    }),
    lineage: z.strictObject({
      inputRoles: z.array(z.enum(["base", "mask", "reference"])).max(3),
      relation: z.enum(["derivedFrom", "variantOf", "compositeOf"]),
    }),
    uses: z.array(capabilityIdSchema).max(128).default([]),
    fallback: fallback.optional(),
    enabled: z.boolean().default(true),
    card: z
      .string()
      .max(256)
      .regex(/^docs\/features\/feat-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/),
    platforms: z
      .array(z.enum(["desktop", "web", "mobile"]))
      .min(1)
      .max(3),
    degrade: z
      .string()
      .min(1)
      .max(512)
      .refine((value) => value.trim().length > 0),
  })
  .superRefine((manifest, ctx) => {
    for (const [index, item] of manifest.adapters.entries()) {
      if (!item.id.startsWith(`${manifest.id}/`))
        ctx.addIssue({
          code: "custom",
          path: ["adapters", index, "id"],
          message: "Adapter belongs to another capability",
        });
    }
    if (
      !manifest.adapters.some((item) =>
        semver.satisfies(CREATION_CONTRACTS_VERSION, item.compat),
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["adapters"],
        message: "No adapter supports this contract version",
      });
    if (
      new Set(manifest.adapters.map((item) => item.id)).size !==
      manifest.adapters.length
    )
      ctx.addIssue({
        code: "custom",
        path: ["adapters"],
        message: "Duplicate adapter identity",
      });
    if (
      manifest.uses.includes(manifest.id) ||
      new Set(manifest.uses).size !== manifest.uses.length
    )
      ctx.addIssue({
        code: "custom",
        path: ["uses"],
        message: "Self dependency or duplicate capability dependency",
      });
    if (new Set(manifest.platforms).size !== manifest.platforms.length)
      ctx.addIssue({
        code: "custom",
        path: ["platforms"],
        message: "Duplicate platform",
      });
  });

export type BusinessCapabilityManifest = z.infer<
  typeof capabilityManifestSchema
>;

/** Version policy shared by the registry without importing another runtime dependency there. */
export function capabilityVersionMatches(
  candidate: string,
  range: string,
): boolean {
  return (
    version.safeParse(candidate).success &&
    versionRange.safeParse(range).success &&
    semver.satisfies(candidate, range)
  );
}
export function compareCapabilityVersions(left: string, right: string): number {
  return semver.compare(version.parse(left), version.parse(right));
}
export const capabilityTaskIdSchema = z.string().min(1);
export const capabilityTaskReferenceSchema = z.strictObject({
  projectId: z.string().min(1),
  taskId: capabilityTaskIdSchema,
});

const safeKey = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9._:-]+$/);
const safeAssetIdList = z.array(safeKey).max(64);

export const capabilityAssetBundleSchema = z.strictObject({
  images: safeAssetIdList.default([]),
  documents: safeAssetIdList.default([]),
  sheets: safeAssetIdList.default([]),
  videos: safeAssetIdList.default([]),
  svgs: safeAssetIdList.default([]),
  models3d: safeAssetIdList.default([]),
  audio: safeAssetIdList.default([]),
});
export type CapabilityAssetBundle = z.infer<typeof capabilityAssetBundleSchema>;

export const capabilityInputSourceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("literal"), value: z.unknown() }),
  z.strictObject({ kind: z.literal("initial"), key: safeKey }),
  z.strictObject({
    kind: z.literal("step_output"),
    stepId: safeKey,
    field: safeKey.optional(),
  }),
  z.strictObject({
    kind: z.literal("asset_bundle"),
    bundle: capabilityAssetBundleSchema,
  }),
]);
export type CapabilityInputSource = z.infer<typeof capabilityInputSourceSchema>;

export const capabilityStepConditionSchema = z.strictObject({
  stepId: safeKey,
  field: safeKey.optional(),
  equals: z.unknown(),
});
export type CapabilityStepCondition = z.infer<
  typeof capabilityStepConditionSchema
>;

export const capabilityCompositionStepSchema = z.strictObject({
  stepId: safeKey,
  capabilityId: capabilityIdSchema,
  versionRange: versionRange.optional(),
  dependsOn: z.array(safeKey).max(32).default([]),
  condition: capabilityStepConditionSchema.optional(),
  directInput: capabilityInputSourceSchema.optional(),
  inputBindings: z.record(safeKey, capabilityInputSourceSchema).default({}),
  allowPartialRetry: z.boolean().default(true),
});
export type CapabilityCompositionStep = z.infer<
  typeof capabilityCompositionStepSchema
>;

function hasCompositionCycle(
  steps: readonly CapabilityCompositionStep[],
): boolean {
  const indegree = new Map(steps.map((s) => [s.stepId, 0]));
  const adj = new Map(steps.map((s) => [s.stepId, [] as string[]]));
  for (const step of steps) {
    for (const dep of step.dependsOn) {
      if (dep === step.stepId || !indegree.has(dep)) return true;
      indegree.set(step.stepId, (indegree.get(step.stepId) ?? 0) + 1);
      adj.get(dep)!.push(step.stepId);
    }
  }
  const queue = [...indegree.entries()]
    .filter(([, deg]) => deg === 0)
    .map(([id]) => id);
  let visited = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    visited += 1;
    for (const next of adj.get(current) ?? []) {
      const deg = (indegree.get(next) ?? 1) - 1;
      indegree.set(next, deg);
      if (deg === 0) queue.push(next);
    }
  }
  return visited !== steps.length;
}

function collectStepRefs(step: CapabilityCompositionStep): string[] {
  const refs = [...step.dependsOn];
  if (step.condition) refs.push(step.condition.stepId);
  if (step.directInput?.kind === "step_output") {
    refs.push(step.directInput.stepId);
  }
  for (const src of Object.values(step.inputBindings)) {
    if (src.kind === "step_output") refs.push(src.stepId);
  }
  return refs;
}

export const capabilityCompositionSpecSchema = z
  .strictObject({
    id: safeKey,
    title: label,
    mode: z.enum(["single", "pair", "chain", "workflow"]),
    steps: z.array(capabilityCompositionStepSchema).min(1).max(64),
  })
  .superRefine((spec, ctx) => {
    const ids = new Set<string>();
    for (let i = 0; i < spec.steps.length; i += 1) {
      const step = spec.steps[i];
      if (ids.has(step.stepId)) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", i, "stepId"],
          message: `Duplicate composition stepId: ${step.stepId}`,
        });
      }
      ids.add(step.stepId);
    }
    for (let i = 0; i < spec.steps.length; i += 1) {
      for (const ref of collectStepRefs(spec.steps[i])) {
        if (!ids.has(ref)) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", i],
            message: `Unknown referenced stepId: ${ref}`,
          });
        }
      }
    }
    if (hasCompositionCycle(spec.steps)) {
      ctx.addIssue({
        code: "custom",
        path: ["steps"],
        message: "Capability composition contains a dependency cycle",
      });
    }
  });
export type CapabilityCompositionSpec = z.infer<
  typeof capabilityCompositionSpecSchema
>;

export const capabilityCompatibilityIssueSchema = z.strictObject({
  stepId: safeKey,
  code: z.enum([
    "capability_unavailable",
    "schema_mismatch",
    "missing_permission",
    "missing_upstream_dependency",
  ]),
  message: label,
  upstreamStepId: safeKey.optional(),
  fromSchema: z.string().max(256).optional(),
  toSchema: z.string().max(256).optional(),
  suggestedConverterCapabilityId: capabilityIdSchema.optional(),
});
export type CapabilityCompatibilityIssue = z.infer<
  typeof capabilityCompatibilityIssueSchema
>;

export const capabilityCompatibilityReportSchema = z.strictObject({
  compatible: z.boolean(),
  requiredPermissions: z.array(permissionSchema),
  issues: z.array(capabilityCompatibilityIssueSchema),
});
export type CapabilityCompatibilityReport = z.infer<
  typeof capabilityCompatibilityReportSchema
>;

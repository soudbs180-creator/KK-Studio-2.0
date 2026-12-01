import {
  capabilityCompatibilityReportSchema,
  capabilityCompositionSpecSchema,
  type CapabilityAssetBundle,
  type CapabilityCompatibilityIssue,
  type CapabilityCompatibilityReport,
  type CapabilityCompositionSpec,
  type CapabilityCompositionStep,
  type CapabilityInputSource,
  type CapabilityPermission,
} from "../../../packages/creation-contracts/index.ts";
import {
  CapabilityRegistryError,
  type CapabilityConstraints,
  type CapabilityExecutionContext,
  type CapabilityResolution,
} from "./capabilityRegistry.ts";

export interface CapabilityConversionRule {
  readonly fromSchema: string;
  readonly toSchema: string;
  readonly converterCapabilityId: string;
  readonly description: string;
  readonly inputField?: string;
}

export interface CapabilityRegistryLike {
  resolve(id: string, constraints: CapabilityConstraints): CapabilityResolution;
  runStructured<T = unknown>(
    id: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<T>;
  hasSchema(name: string): boolean;
  hasSameSchema?(leftName: string, rightName: string): boolean;
}

export interface PluginHostLike {
  resolveCapability(
    id: string,
    constraints: CapabilityConstraints,
  ): CapabilityResolution;
  runCapabilityStructured<T = unknown>(
    id: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<T>;
  hasCapabilitySchema(name: string): boolean;
  hasSameCapabilitySchema?(leftName: string, rightName: string): boolean;
}

export type CapabilityComposerTarget = CapabilityRegistryLike | PluginHostLike;

export interface CapabilityCompositionExecutionOptions {
  readonly priorStepOutputs?: Readonly<Record<string, unknown>>;
  readonly converters?: readonly CapabilityConversionRule[];
}

export interface CapabilityCompositionResult {
  readonly specId: string;
  readonly mode: CapabilityCompositionSpec["mode"];
  readonly stepOutputs: Record<string, unknown>;
  readonly executedSteps: string[];
  readonly skippedSteps: string[];
  readonly reusedSteps: string[];
  readonly waves: string[][];
}

interface NormalizedTarget {
  resolve(id: string, constraints: CapabilityConstraints): CapabilityResolution;
  runStructured(
    id: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<unknown>;
  schemasCompatible(leftName: string, rightName: string): boolean;
}

function normalizeTarget(target: CapabilityComposerTarget): NormalizedTarget {
  if ("runStructured" in target) {
    return {
      resolve: (id, constraints) => target.resolve(id, constraints),
      runStructured: (id, input, context) =>
        target.runStructured(id, input, context),
      schemasCompatible: (left, right) =>
        target.hasSameSchema
          ? target.hasSameSchema(left, right)
          : left === right,
    };
  }
  return {
    resolve: (id, constraints) => target.resolveCapability(id, constraints),
    runStructured: (id, input, context) =>
      target.runCapabilityStructured(id, input, context),
    schemasCompatible: (left, right) =>
      target.hasSameCapabilitySchema
        ? target.hasSameCapabilitySchema(left, right)
        : left === right,
  };
}

function resolveStepManifest(
  target: NormalizedTarget,
  step: CapabilityCompositionStep,
  constraints: CapabilityConstraints,
): CapabilityResolution | CapabilityCompatibilityIssue {
  try {
    return target.resolve(step.capabilityId, {
      ...constraints,
      versionRange: step.versionRange,
    });
  } catch (error) {
    return {
      stepId: step.stepId,
      code: "capability_unavailable",
      message:
        error instanceof Error ? error.message : "能力当前不可用，未执行组合。",
    };
  }
}

function checkDirectSchemaCompatibility(
  normalized: NormalizedTarget,
  step: CapabilityCompositionStep,
  downstreamInputSchema: string,
  resolvedByStep: ReadonlyMap<string, CapabilityResolution>,
  converters: readonly CapabilityConversionRule[],
): CapabilityCompatibilityIssue | undefined {
  const src = step.directInput;
  if (!src || src.kind !== "step_output" || src.field) return undefined;
  if (!step.dependsOn.includes(src.stepId)) {
    return {
      stepId: step.stepId,
      code: "missing_upstream_dependency",
      upstreamStepId: src.stepId,
      message: `步骤 ${step.stepId} 引用了 ${src.stepId} 的输出，但未声明依赖关系。`,
    };
  }
  const upstream = resolvedByStep.get(src.stepId);
  if (!upstream) return undefined;
  const fromSchema = upstream.manifest.output;
  if (normalized.schemasCompatible(fromSchema, downstreamInputSchema))
    return undefined;
  const converter = converters.find(
    (rule) =>
      rule.fromSchema === fromSchema && rule.toSchema === downstreamInputSchema,
  );
  return {
    stepId: step.stepId,
    code: "schema_mismatch",
    upstreamStepId: src.stepId,
    fromSchema,
    toSchema: downstreamInputSchema,
    suggestedConverterCapabilityId: converter?.converterCapabilityId,
    message: converter
      ? `输出类型 ${fromSchema} 与下游输入 ${downstreamInputSchema} 不一致，可自动补充转换步骤 ${converter.converterCapabilityId}。`
      : `输出类型 ${fromSchema} 与下游输入 ${downstreamInputSchema} 不兼容，且无可用转换器。`,
  };
}

function checkBindingDependencies(
  step: CapabilityCompositionStep,
): CapabilityCompatibilityIssue[] {
  const issues: CapabilityCompatibilityIssue[] = [];
  for (const src of Object.values(step.inputBindings)) {
    if (src.kind === "step_output" && !step.dependsOn.includes(src.stepId)) {
      issues.push({
        stepId: step.stepId,
        code: "missing_upstream_dependency",
        upstreamStepId: src.stepId,
        message: `步骤 ${step.stepId} 的输入绑定引用了 ${src.stepId}，但未加入 dependsOn。`,
      });
    }
  }
  return issues;
}

/**
 * Validates compatibility, permissions, dependencies, and schema alignment across
 * single (1), pair (1+1), chain (1+1+1), and workflow (N) capability compositions.
 */
export function checkCapabilityCompositionCompatibility(
  target: CapabilityComposerTarget,
  rawSpec: CapabilityCompositionSpec,
  constraints: CapabilityConstraints & {
    readonly permissions?: readonly CapabilityPermission[];
  },
  converters: readonly CapabilityConversionRule[] = [],
): CapabilityCompatibilityReport {
  const spec = capabilityCompositionSpecSchema.parse(rawSpec);
  const normalized = normalizeTarget(target);
  const resolvedByStep = new Map<string, CapabilityResolution>();
  const issues: CapabilityCompatibilityIssue[] = [];
  const permissions = new Set<CapabilityPermission>();

  for (const step of spec.steps) {
    const outcome = resolveStepManifest(normalized, step, constraints);
    if ("code" in outcome) {
      issues.push(outcome);
      continue;
    }
    resolvedByStep.set(step.stepId, outcome);
    for (const perm of outcome.permissions) permissions.add(perm);
  }

  for (const step of spec.steps) {
    const resolved = resolvedByStep.get(step.stepId);
    if (!resolved) continue;
    const directIssue = checkDirectSchemaCompatibility(
      normalized,
      step,
      resolved.manifest.input,
      resolvedByStep,
      converters,
    );
    if (directIssue) issues.push(directIssue);
    issues.push(...checkBindingDependencies(step));
    if (constraints.permissions) {
      const missing = resolved.permissions.filter(
        (perm) => !constraints.permissions!.includes(perm),
      );
      if (missing.length > 0) {
        issues.push({
          stepId: step.stepId,
          code: "missing_permission",
          message: `步骤 ${step.stepId} 缺少所需权限：${missing.join("、")}`,
        });
      }
    }
  }

  return capabilityCompatibilityReportSchema.parse({
    compatible: issues.length === 0,
    requiredPermissions: [...permissions],
    issues,
  });
}

function buildConverterStep(
  converterStepId: string,
  issue: CapabilityCompatibilityIssue,
  rule: CapabilityConversionRule | undefined,
): CapabilityCompositionStep {
  const sourceRef: CapabilityInputSource = {
    kind: "step_output",
    stepId: issue.upstreamStepId!,
  };
  return {
    stepId: converterStepId,
    capabilityId: issue.suggestedConverterCapabilityId!,
    dependsOn: [issue.upstreamStepId!],
    allowPartialRetry: true,
    ...(rule?.inputField
      ? { inputBindings: { [rule.inputField]: sourceRef } }
      : { directInput: sourceRef, inputBindings: {} }),
  };
}

/**
 * Inserts deterministic converter steps when a compatibility report identifies
 * a schema mismatch with a known lossless adapter capability.
 */
export function autoInsertConverterSteps(
  rawSpec: CapabilityCompositionSpec,
  report: CapabilityCompatibilityReport,
  converters: readonly CapabilityConversionRule[] = [],
): CapabilityCompositionSpec {
  const spec = capabilityCompositionSpecSchema.parse(rawSpec);
  const mismatchByStep = new Map<string, CapabilityCompatibilityIssue>();
  for (const issue of report.issues) {
    if (
      issue.code === "schema_mismatch" &&
      issue.suggestedConverterCapabilityId &&
      issue.upstreamStepId
    ) {
      mismatchByStep.set(issue.stepId, issue);
    }
  }
  if (mismatchByStep.size === 0) return spec;

  const updatedSteps: CapabilityCompositionStep[] = [];
  for (const step of spec.steps) {
    const issue = mismatchByStep.get(step.stepId);
    if (!issue) {
      updatedSteps.push(step);
      continue;
    }
    const converterStepId = `${step.stepId}__conv_${issue.upstreamStepId}`;
    const rule = converters.find(
      (c) =>
        c.converterCapabilityId === issue.suggestedConverterCapabilityId &&
        c.fromSchema === issue.fromSchema &&
        c.toSchema === issue.toSchema,
    );
    updatedSteps.push(buildConverterStep(converterStepId, issue, rule));
    updatedSteps.push({
      ...step,
      dependsOn: step.dependsOn.map((dep) =>
        dep === issue.upstreamStepId ? converterStepId : dep,
      ),
      directInput: { kind: "step_output", stepId: converterStepId },
    });
  }

  return capabilityCompositionSpecSchema.parse({
    ...spec,
    steps: updatedSteps,
  });
}

function readNestedField(value: unknown, field?: string): unknown {
  if (!field) return value;
  if (!value || typeof value !== "object") return undefined;
  return (value as Record<string, unknown>)[field];
}

function resolveInputSource(
  source: CapabilityInputSource,
  initialInputs: Readonly<Record<string, unknown>>,
  stepOutputs: ReadonlyMap<string, unknown>,
): unknown {
  switch (source.kind) {
    case "literal":
      return source.value;
    case "initial":
      return initialInputs[source.key];
    case "step_output":
      return readNestedField(stepOutputs.get(source.stepId), source.field);
    case "asset_bundle":
      return source.bundle satisfies CapabilityAssetBundle;
  }
}

function buildStepPayload(
  step: CapabilityCompositionStep,
  initialInputs: Readonly<Record<string, unknown>>,
  stepOutputs: ReadonlyMap<string, unknown>,
): unknown {
  if (step.directInput) {
    return resolveInputSource(step.directInput, initialInputs, stepOutputs);
  }
  const payload: Record<string, unknown> = {};
  for (const [key, src] of Object.entries(step.inputBindings)) {
    payload[key] = resolveInputSource(src, initialInputs, stepOutputs);
  }
  return payload;
}

function shouldExecuteStep(
  step: CapabilityCompositionStep,
  stepOutputs: ReadonlyMap<string, unknown>,
): boolean {
  if (!step.condition) return true;
  if (!stepOutputs.has(step.condition.stepId)) return false;
  const candidate = readNestedField(
    stepOutputs.get(step.condition.stepId),
    step.condition.field,
  );
  return candidate === step.condition.equals;
}

function computeTopologicalWaves(
  steps: readonly CapabilityCompositionStep[],
): CapabilityCompositionStep[][] {
  const byId = new Map(steps.map((s) => [s.stepId, s]));
  const indegree = new Map(steps.map((s) => [s.stepId, s.dependsOn.length]));
  const dependents = new Map(steps.map((s) => [s.stepId, [] as string[]]));
  for (const step of steps) {
    for (const dep of step.dependsOn) {
      dependents.get(dep)!.push(step.stepId);
    }
  }
  let frontier = steps
    .filter((s) => s.dependsOn.length === 0)
    .map((s) => s.stepId);
  const waves: CapabilityCompositionStep[][] = [];
  while (frontier.length > 0) {
    waves.push(frontier.map((id) => byId.get(id)!));
    const nextFrontier: string[] = [];
    for (const id of frontier) {
      for (const child of dependents.get(id) ?? []) {
        const nextDeg = (indegree.get(child) ?? 1) - 1;
        indegree.set(child, nextDeg);
        if (nextDeg === 0) nextFrontier.push(child);
      }
    }
    frontier = nextFrontier;
  }
  return waves;
}

/**
 * Executes a validated capability composition (1 / 1+1 / 1+1+1 / N) wave-by-wave,
 * supporting parallel sibling steps, multi-asset bindings, conditions, and partial retry recovery.
 */
export async function executeCapabilityComposition(
  target: CapabilityComposerTarget,
  rawSpec: CapabilityCompositionSpec,
  initialInputs: Readonly<Record<string, unknown>>,
  context: CapabilityExecutionContext,
  options: CapabilityCompositionExecutionOptions = {},
): Promise<CapabilityCompositionResult> {
  const spec = capabilityCompositionSpecSchema.parse(rawSpec);
  const report = checkCapabilityCompositionCompatibility(
    target,
    spec,
    context,
    options.converters,
  );
  if (!report.compatible) {
    throw new CapabilityRegistryError(
      "incompatible_composition",
      report.issues.map((issue) => issue.message).join("；"),
    );
  }
  const normalized = normalizeTarget(target);
  const waves = computeTopologicalWaves(spec.steps);
  const stepOutputs = new Map<string, unknown>();
  const executedSteps: string[] = [];
  const skippedSteps: string[] = [];
  const reusedSteps: string[] = [];

  for (const wave of waves) {
    context.signal?.throwIfAborted();
    await Promise.all(
      wave.map(async (step) => {
        if (
          step.allowPartialRetry &&
          options.priorStepOutputs &&
          Object.hasOwn(options.priorStepOutputs, step.stepId)
        ) {
          stepOutputs.set(step.stepId, options.priorStepOutputs[step.stepId]);
          reusedSteps.push(step.stepId);
          return;
        }
        if (!shouldExecuteStep(step, stepOutputs)) {
          skippedSteps.push(step.stepId);
          return;
        }
        const payload = buildStepPayload(step, initialInputs, stepOutputs);
        const result = await normalized.runStructured(
          step.capabilityId,
          payload,
          context,
        );
        stepOutputs.set(step.stepId, result);
        executedSteps.push(step.stepId);
      }),
    );
  }

  return {
    specId: spec.id,
    mode: spec.mode,
    stepOutputs: Object.fromEntries(stepOutputs.entries()),
    executedSteps,
    skippedSteps,
    reusedSteps,
    waves: waves.map((wave) => wave.map((step) => step.stepId)),
  };
}

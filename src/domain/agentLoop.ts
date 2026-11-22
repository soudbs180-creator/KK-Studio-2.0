import { z } from "zod";

export type LoopStopReason =
  | "done"
  | "error"
  | "interrupted"
  | "parked"
  | "cost_limit"
  | "max_steps"
  | "no_next_context";

const stepStops = [
  "done",
  "error",
  "interrupted",
  "parked",
  "max_steps",
] as const;
type StepStop = (typeof stepStops)[number];

const budgetSchema = z.strictObject({
  limit: z.number().nonnegative(),
  onExceeded: z.enum(["stop", "continue"]),
});
type LoopBudget = z.infer<typeof budgetSchema>;
export type LoopContext = z.infer<ReturnType<typeof z.json>>;

const limitsSchema = z.strictObject({
  maxSteps: z.int().nonnegative(),
  budget: budgetSchema.optional(),
});
const checkpointSchema = limitsSchema.extend({
  version: z.literal(1),
  steps: z.int().nonnegative(),
  spent: z.number().nonnegative(),
  nextContext: z.json(),
});

export type LoopCheckpoint<T extends LoopContext = LoopContext> = Readonly<
  Omit<z.infer<typeof checkpointSchema>, "nextContext"> & { nextContext: T }
>;

export type LoopStep<T extends LoopContext> = { cost?: number } & (
  | { status: "continue"; nextContext?: T }
  | { status: "parked"; nextContext: T; counted?: boolean }
  | { status: "done"; counted?: boolean }
  | {
      status: Exclude<StepStop, "done" | "parked">;
      error: unknown;
      counted?: boolean;
    }
);

type Step<T extends LoopContext> = (
  context: T | undefined,
) => LoopStep<T> | Promise<LoopStep<T>>;

export type LoopReceipt<T extends LoopContext = LoopContext> = {
  steps: number;
  spent: number;
} & (
  | { stopReason: "parked"; checkpoint: LoopCheckpoint<T> }
  | { stopReason: Exclude<LoopStopReason, "parked">; error?: unknown }
);

interface StopInput {
  status?: LoopStep<LoopContext>["status"];
  steps?: number;
  maxSteps?: number;
  spent?: number;
  budget?: LoopBudget;
  hasNextContext?: boolean;
}

export function resolveStopReason<T extends StepStop>(
  input: StopInput & { status: T },
): T;
export function resolveStopReason(input: StopInput): LoopStopReason | undefined;
export function resolveStopReason(
  input: StopInput,
): LoopStopReason | undefined {
  if (
    input.status &&
    input.status !== "continue" &&
    stepStops.includes(input.status)
  )
    return input.status;
  if (
    input.budget?.onExceeded === "stop" &&
    (input.spent ?? 0) >= input.budget.limit
  )
    return "cost_limit";
  if (input.maxSteps !== undefined && (input.steps ?? 0) >= input.maxSteps)
    return "max_steps";
  if (input.hasNextContext === false) return "no_next_context";
}

export function resolveTerminalReason(reason: LoopStopReason | undefined) {
  return reason === "parked" ? undefined : reason;
}

export function runAgentLoop<T extends LoopContext>({
  step,
  initialContext,
  ...limits
}: z.infer<typeof limitsSchema> & {
  step: Step<T>;
  initialContext?: T;
}): Promise<LoopReceipt<T>> {
  return run(step, limitsSchema.parse(limits), initialContext, 0, 0);
}

export function resume<T extends LoopContext>(
  checkpoint: LoopCheckpoint<T>,
  step: Step<T>,
): Promise<LoopReceipt<T>> {
  const parsed = checkpointSchema.parse(checkpoint);
  return run(step, parsed, parsed.nextContext as T, parsed.steps, parsed.spent);
}

async function run<T extends LoopContext>(
  step: Step<T>,
  { maxSteps, budget }: z.infer<typeof limitsSchema>,
  context: T | undefined,
  steps: number,
  spent: number,
): Promise<LoopReceipt<T>> {
  const initialStop = resolveTerminalReason(
    resolveStopReason({ maxSteps, budget, steps, spent }),
  );
  if (initialStop) return { stopReason: initialStop, steps, spent };
  for (;;) {
    let result: LoopStep<T>;
    try {
      result = await step(context);
    } catch (error) {
      result = { status: "error", error };
    }
    if (
      result.status === "continue" ||
      (result.counted ?? result.status !== "parked")
    )
      steps += 1;
    if (result.cost !== undefined) {
      const nextSpent = spent + result.cost;
      if (!(result.cost >= 0) || !Number.isFinite(nextSpent))
        return {
          stopReason: "error",
          steps,
          spent,
          error: new Error("Invalid step cost"),
        };
      spent = nextSpent;
    }
    context = "nextContext" in result ? result.nextContext : undefined;
    const stopReason = resolveStopReason({
      status: result.status,
      maxSteps,
      budget,
      steps,
      spent,
      hasNextContext: context !== undefined,
    });
    if (!stopReason) continue;
    if (stopReason === "parked") {
      const checkpoint = checkpointSchema.parse({
        version: 1,
        maxSteps,
        ...(budget && { budget }),
        steps,
        spent,
        nextContext: context as T,
      }) as LoopCheckpoint<T>;
      return { stopReason, steps, spent, checkpoint };
    }
    return {
      stopReason,
      steps,
      spent,
      ...("error" in result && { error: result.error }),
    };
  }
}

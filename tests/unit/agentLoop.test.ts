import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveStopReason,
  resolveTerminalReason,
  resume,
  runAgentLoop,
} from "../../src/domain/agentLoop.ts";

test("starts without context, preserves JSON null, and distinguishes all terminal receipts", async () => {
  const contexts: (null | undefined)[] = [];
  assert.deepEqual(
    await runAgentLoop<null>({
      maxSteps: 2,
      step(context) {
        contexts.push(context);
        return context === undefined
          ? { status: "continue", nextContext: null }
          : { status: "done" };
      },
    }),
    { stopReason: "done", steps: 2, spent: 0 },
  );
  assert.deepEqual(contexts, [undefined, null]);
  const failure = new Error("tool failed");
  assert.deepEqual(
    await runAgentLoop({
      maxSteps: 2,
      step: () => {
        throw failure;
      },
    }),
    { stopReason: "error", steps: 1, spent: 0, error: failure },
  );
  assert.equal(
    (await runAgentLoop({ maxSteps: 2, step: () => ({ status: "continue" }) }))
      .stopReason,
    "no_next_context",
  );
  assert.equal(
    (
      await runAgentLoop({
        maxSteps: 1,
        step: () => ({ status: "interrupted", error: failure }),
      })
    ).stopReason,
    "interrupted",
  );
});

test("empty allowance makes no call; step cap and cost policy stop before the next step", async () => {
  assert.equal(
    (
      await runAgentLoop({
        maxSteps: 0,
        step: () => assert.fail("called at cap"),
      })
    ).stopReason,
    "max_steps",
  );
  for (const [onExceeded, expected] of [
    ["stop", "cost_limit"],
    ["continue", "max_steps"],
  ] as const) {
    let called = 0;
    const receipt = await runAgentLoop({
      maxSteps: 2,
      budget: { limit: 2, onExceeded },
      step: () => ({ status: "continue", nextContext: ++called, cost: 2 }),
    });
    assert.equal(receipt.stopReason, expected);
    assert.equal(called, onExceeded === "stop" ? 1 : 2);
  }
  const final = await runAgentLoop({
    maxSteps: 1,
    budget: { limit: 2, onExceeded: "stop" },
    step: () => ({ status: "done", cost: 2 }),
  });
  assert.equal(final.stopReason, "done");
  assert.equal(
    resolveStopReason({
      status: "cost_limit" as never,
      spent: 2,
      budget: { limit: 2, onExceeded: "continue" },
    }),
    undefined,
  );
});

test("approval parks at the next context and JSON resume neither replays nor charges completed steps", async () => {
  const invocations: string[] = [];
  const nextContext = { next: "write" };
  const parked = await runAgentLoop<{ next: string }>({
    maxSteps: 2,
    budget: { limit: 5, onExceeded: "stop" },
    step(context) {
      if (context) return { status: "parked", nextContext: context };
      invocations.push("read");
      return { status: "continue", nextContext, cost: 2 };
    },
  });
  assert.equal(parked.stopReason, "parked");
  assert.equal(resolveTerminalReason(parked.stopReason), undefined);
  if (parked.stopReason !== "parked") assert.fail("Missing checkpoint");
  nextContext.next = "mutated";
  const saved = JSON.parse(
    JSON.stringify(parked.checkpoint),
  ) as typeof parked.checkpoint;
  assert.equal(saved.steps, 1);
  assert.equal(saved.spent, 2);
  const result = await resume(saved, (context) => {
    invocations.push(context!.next);
    return { status: "done", cost: 3 };
  });
  assert.deepEqual(invocations, ["read", "write"]);
  assert.deepEqual(result, { stopReason: "done", steps: 2, spent: 5 });
  assert.throws(() =>
    resume({ ...saved, spent: -1 }, () =>
      assert.fail("Invalid snapshot executed"),
    ),
  );
});

test("resume checks the limits carried by a completed step that parked", async () => {
  const parked = await runAgentLoop({
    maxSteps: 1,
    budget: { limit: 2, onExceeded: "stop" },
    step: () => ({
      status: "parked",
      nextContext: "approve",
      counted: true,
      cost: 2,
    }),
  });
  if (parked.stopReason !== "parked") assert.fail("Missing checkpoint");
  const resumed = await resume(parked.checkpoint, () =>
    assert.fail("Budget exceeded"),
  );
  assert.deepEqual(resumed, { stopReason: "cost_limit", steps: 1, spent: 2 });
});

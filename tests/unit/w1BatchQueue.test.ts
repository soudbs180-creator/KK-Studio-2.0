import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBatchQueueItems,
  clampConcurrency,
  createBatchCooldownSignal,
  isRateLimitError,
  isRetryableWorkerError,
  runBoundedBatchQueue,
  summarizeBatchQueue,
  type BatchGenerationSpec,
} from "../../src/features/creation/batchQueueRunner.ts";

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function specsFor(count: number): BatchGenerationSpec[] {
  return Array.from({ length: count }, (_, index) => ({
    requestedOutputs: 1,
    gridIndex: index + 1,
  }));
}

test("submitting 12 specs immediately enqueues 12 real queued items", () => {
  const items = buildBatchQueueItems(
    "batch-12",
    Array.from({ length: 12 }, (_, index) => ({
      requestedOutputs: 2,
      qualityTier: index % 2 === 0 ? "draft" : "final",
      derivedFromAssetId: "grid-sheet-1",
      gridIndex: index + 1,
    })),
    1000,
  );

  assert.equal(items.length, 12);
  assert.ok(items.every((item) => item.status === "queued"));
  assert.ok(items.every((item) => item.completedOutputs === 0));
  assert.ok(items.every((item) => item.batchId === "batch-12"));
  assert.ok(items.every((item) => item.requestedOutputs === 2));
  assert.equal(items[0]!.qualityTier, "draft");
  assert.equal(items[1]!.qualityTier, "final");
  assert.equal(items[0]!.gridIndex, 1);
  assert.equal(items[0]!.derivedFromAssetId, "grid-sheet-1");
  assert.equal(items[0]!.createdAt, 1000);

  const keys = new Set(items.map((item) => item.idempotencyKey));
  assert.equal(keys.size, 12, "idempotency keys must be unique");
  assert.ok([...keys].every((key) => key.startsWith("batch:batch-12:")));

  const summary = summarizeBatchQueue(items);
  assert.equal(summary.queued, 12);
  assert.equal(summary.total, 12);
  assert.equal(summary.progressRatio, 0);
  assert.equal(summary.isAllSubmitted, true);
});

test("builder rejects invalid requested outputs and quality tiers", () => {
  assert.throws(
    () => buildBatchQueueItems("b", [{ requestedOutputs: 0 }]),
    /positive integer/,
  );
  assert.throws(
    () =>
      buildBatchQueueItems("b", [
        { requestedOutputs: 1, qualityTier: "nope" as "draft" },
      ]),
    /draft or final/,
  );
});

test("concurrency is hard clamped to 1..4 and the real pool never exceeds it", async () => {
  assert.equal(clampConcurrency(0), 1);
  assert.equal(clampConcurrency(-3), 1);
  assert.equal(clampConcurrency(10), 4);
  assert.equal(clampConcurrency(Number.NaN), 1);

  async function peakFor(concurrency: number): Promise<number> {
    const items = buildBatchQueueItems("peak", specsFor(12));
    let active = 0;
    let peak = 0;
    await runBoundedBatchQueue(items, {
      concurrency,
      worker: async () => {
        active += 1;
        peak = Math.max(peak, active);
        await delay(4);
        active -= 1;
        return { completedOutputs: 1 };
      },
    });
    assert.ok(
      items.every((item) => item.status === "succeeded"),
      "all items must finish successfully",
    );
    return peak;
  }

  assert.equal(await peakFor(4), 4);
  assert.equal(await peakFor(10), 4, "over-limit concurrency must clamp to 4");
  assert.equal(await peakFor(2), 2);
  assert.equal(await peakFor(0), 1, "under-limit concurrency must clamp to 1");
});

test("non-retryable errors converge immediately and preserve partial outputs", async () => {
  const items = buildBatchQueueItems("partial", [
    { requestedOutputs: 4 },
    { requestedOutputs: 1 },
  ]);
  let calls = 0;
  await runBoundedBatchQueue(items, {
    concurrency: 1,
    maxAttempts: 4,
    worker: async (item) => {
      calls += 1;
      if (item.requestedOutputs === 1)
        throw Object.assign(new Error("bad request"), {
          status: 400,
          failureClass: "invalid_request",
          retryable: false,
        });
      if (item.completedOutputs === 0) return { completedOutputs: 2 };
      throw Object.assign(new Error("bad request"), {
        status: 400,
        failureClass: "invalid_request",
        retryable: false,
      });
    },
  });

  assert.equal(items[0]!.status, "partial");
  assert.equal(items[0]!.completedOutputs, 2);
  assert.equal(items[1]!.status, "failed");
  assert.equal(items[1]!.completedOutputs, 0);
  assert.equal(calls, 3, "failed items must not keep retrying non-retryable");
});

test("a settled short response retains real partial progress without sending again", async () => {
  const items = buildBatchQueueItems("short", [{ requestedOutputs: 3 }]);
  let requests = 0;
  await runBoundedBatchQueue(items, {
    concurrency: 4,
    worker: async () => {
      requests++;
      return { completedOutputs: 1, settled: true };
    },
  });
  assert.equal(requests, 1);
  assert.equal(items[0]?.status, "partial");
  assert.equal(summarizeBatchQueue(items).progressRatio, 1 / 3);
});

test("429 rate limits open a shared cooldown window and retry up to max attempts", async () => {
  const cooldown = createBatchCooldownSignal();
  const items = buildBatchQueueItems("rate", [{ requestedOutputs: 1 }]);
  let clock = 1000;
  let calls = 0;
  const sleeps: number[] = [];

  await runBoundedBatchQueue(items, {
    concurrency: 1,
    maxAttempts: 3,
    cooldownSignal: cooldown,
    now: () => clock,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    worker: async () => {
      calls += 1;
      if (calls === 1)
        throw Object.assign(new Error("rate limited"), {
          status: 429,
          failureClass: "rate_limited",
          retryable: true,
          retryAfterSeconds: 2,
        });
      return { completedOutputs: 1 };
    },
  });

  assert.equal(calls, 2);
  assert.equal(items[0]!.status, "succeeded");
  assert.equal(sleeps[0], 2000, "retry must wait the Retry-After window");
  assert.ok(
    cooldown.cooldownUntil !== undefined && cooldown.cooldownUntil >= 3000,
    "cooldown signal must fan out to the pool",
  );
  assert.equal(
    isRateLimitError(Object.assign(new Error("x"), { httpStatus: 429 })),
    true,
  );
  assert.equal(
    isRetryableWorkerError(
      Object.assign(new Error("x"), {
        failureClass: "rate_limited",
        retryable: false,
      }),
    ),
    false,
  );
});

test("persistent 429 stops at max attempts and finalizes as failed", async () => {
  const items = buildBatchQueueItems("always-429", [{ requestedOutputs: 1 }]);
  let clock = 0;
  let calls = 0;
  await runBoundedBatchQueue(items, {
    concurrency: 1,
    maxAttempts: 3,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    worker: async () => {
      calls += 1;
      throw Object.assign(new Error("rate limited"), {
        status: 429,
        failureClass: "rate_limited",
        retryable: true,
      });
    },
  });
  assert.equal(calls, 3);
  assert.equal(items[0]!.status, "failed");
});

test("AbortSignal cancels unstarted items and never leaves a fake running state", async () => {
  const controller = new AbortController();
  const items = buildBatchQueueItems("abort", specsFor(12));
  const done = runBoundedBatchQueue(items, {
    concurrency: 1,
    signal: controller.signal,
    worker: (_item, { signal }) =>
      new Promise<{ completedOutputs: number }>((_, reject) => {
        signal.addEventListener(
          "abort",
          () => reject(signal.reason ?? new Error("aborted")),
          { once: true },
        );
      }),
  });
  setTimeout(() => controller.abort(new Error("user cancelled")), 20);
  await done;

  const summary = summarizeBatchQueue(items);
  assert.equal(summary.running, 0, "no item may remain running");
  assert.equal(summary.queued, 0, "unstarted items must be cancelled");
  assert.ok(summary.cancelled >= 11);
  assert.ok(
    items.every((item) =>
      ["succeeded", "partial", "failed", "cancelled"].includes(item.status),
    ),
  );
});

test("an already-aborted signal cancels every item without invoking the worker", async () => {
  const controller = new AbortController();
  controller.abort(new Error("pre-aborted"));
  const items = buildBatchQueueItems("pre", specsFor(5));
  let calls = 0;
  await runBoundedBatchQueue(items, {
    concurrency: 2,
    signal: controller.signal,
    worker: async () => {
      calls += 1;
      return { completedOutputs: 1 };
    },
  });
  assert.equal(calls, 0);
  assert.equal(summarizeBatchQueue(items).cancelled, 5);
});

test("progress ratio tracks real completed outputs across mixed items", async () => {
  const items = buildBatchQueueItems("progress", [
    { requestedOutputs: 2 },
    { requestedOutputs: 2 },
  ]);
  // Ratios observed at each worker entry, before that call's output is applied.
  const expectedRatios = [0, 0.25, 0.5, 0.75];
  let calls = 0;
  await runBoundedBatchQueue(items, {
    concurrency: 1,
    maxAttempts: 4,
    worker: async () => {
      assert.equal(
        summarizeBatchQueue(items).progressRatio,
        expectedRatios[calls],
      );
      calls += 1;
      return { completedOutputs: 1 };
    },
  });
  const summary = summarizeBatchQueue(items);
  assert.equal(summary.succeeded, 2);
  assert.equal(summary.progressRatio, 1);
  assert.equal(calls, 4);
});

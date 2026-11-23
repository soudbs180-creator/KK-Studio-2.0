import assert from "node:assert/strict";
import test from "node:test";
import {
  LocalSignalJournal,
  SIGNAL_JOURNAL_CAPACITY,
  SIGNAL_RECEIPT_TTL_MS,
} from "../../src/features/agent-dispatch/signalJournal.ts";

const applied = <Result>(result: Result) => ({ result, applied: true });

test("journal fences reentrant actions by scope and clears a failed reservation", () => {
  const journal = new LocalSignalJournal<string>();
  const event = { scopeKey: "session:chat", id: "event" } as const;
  const other = { scopeKey: "canvas:board", id: "event" } as const;
  assert.throws(
    () =>
      journal.apply(event, "a", 0, () =>
        applied(
          journal.apply({ ...event, id: "second" }, "a", 0, () =>
            assert.fail("reentered"),
          ),
        ),
      ),
    /scope is already processing/,
  );
  assert.equal(
    journal.apply(event, "a", 0, () =>
      applied(journal.apply(other, "a", 0, () => applied("processed"))),
    ),
    "processed",
  );
  assert.equal(
    journal.apply(event, "a", 1, () => assert.fail("replayed")),
    "processed",
  );
  assert.throws(
    () => journal.apply(event, "b", 1, () => assert.fail("wrong target")),
    /target conflict/,
  );
  assert.throws(
    () =>
      journal.apply({ scopeKey: "task:", id: "event" }, "a", 1, () =>
        assert.fail("invalid key"),
      ),
    /Invalid signal identity/,
  );
});

test("full journal preserves live receipts and accepts new events after expiration", () => {
  const journal = new LocalSignalJournal<number>();
  const scopeKey = "task:batch";
  for (let index = 0; index < SIGNAL_JOURNAL_CAPACITY; index++) {
    journal.apply({ scopeKey, id: String(index) }, "a", 0, () =>
      applied(index),
    );
  }
  const next = { scopeKey, id: "next" } as const;
  assert.throws(
    () => journal.apply(next, "a", 1, () => assert.fail("over capacity")),
    /journal is full/,
  );
  assert.equal(
    journal.apply({ scopeKey, id: "0" }, "a", 1, () =>
      assert.fail("live receipt evicted"),
    ),
    0,
  );
  assert.equal(
    journal.apply(next, "a", SIGNAL_RECEIPT_TTL_MS, () => applied(1)),
    1,
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentSignal } from "../../src/features/agent/agentSignalProjection.ts";

test("canvas text projection reports clipping after sanitizing the whole reply", () => {
  const projected = projectAgentSignal(
    {
      kind: "message",
      item: {
        id: "reply",
        threadId: "thread",
        turnId: "turn",
        role: "assistant",
        text: "a".repeat(12_001),
      },
    },
    { projectId: "project", chatId: "chat", epoch: "epoch" },
    "thread",
    [],
  );
  const canvas = projected?.canvas;
  assert.ok(canvas?.kind === "content" && canvas.content.kind === "text");
  assert.equal(canvas.content.text.length, 12_000);
  assert.equal(canvas.content.truncated, true);
  assert.equal("content" in projected.internal, false);
});

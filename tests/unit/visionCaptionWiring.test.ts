import assert from "node:assert/strict";
import test from "node:test";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import {
  captionImage,
  dispatchVisionCaption,
  executeVisionCaptionCapability,
  registerVisionCaptionExecutor,
  resetVisionCaptionExecutors,
  visionCaptionCapabilityManifest,
} from "../../src/features/capabilities/index.ts";

/** A fully valid task built with the legitimate constructor (no double cast). */
function realTask() {
  return createTask(
    createProject({
      kind: "image",
      model: "fixture",
      prompt: "fixture",
      attachments: [],
    }),
  );
}

test("injected qwen-vl chain is used directly without fallback", async () => {
  const result = await dispatchVisionCaption(
    { imageNodeId: "img-1", title: "夜景" },
    "qwen-vl",
    {
      "qwen-vl": async () => "  真实 Qwen-VL 反推结果  ",
    },
  );
  assert.equal(result.fellBack, false);
  assert.equal(result.source, "qwen-vl");
  assert.equal(result.text, "真实 Qwen-VL 反推结果");
});

test("injected provider-api chain is used directly", async () => {
  const result = await dispatchVisionCaption(
    { imageNodeId: "img-1" },
    "provider-api",
    {
      "provider-api": async () => "cloud vision caption",
    },
  );
  assert.equal(result.fellBack, false);
  assert.equal(result.source, "provider-api");
  assert.equal(result.text, "cloud vision caption");
});

test("unwired qwen-vl degrades to codex and reports not-configured", async () => {
  resetVisionCaptionExecutors();
  const result = await dispatchVisionCaption({ title: "金色麦田" }, "qwen-vl");
  assert.equal(result.fellBack, true);
  assert.equal(result.fallbackReason, "not-configured");
  assert.equal(result.source, "codex");
  assert.ok(result.text.includes("金色麦田"));
});

test("empty injected result degrades with empty-result", async () => {
  const result = await dispatchVisionCaption(
    { title: "静物" },
    "provider-api",
    { "provider-api": async () => "   " },
  );
  assert.equal(result.fellBack, true);
  assert.equal(result.fallbackReason, "empty-result");
  assert.equal(result.source, "codex");
});

test("throwing executor degrades to codex and keeps an error boundary", async () => {
  const result = await dispatchVisionCaption({ title: "山景" }, "qwen-vl", {
    "qwen-vl": async () => {
      throw new Error("sidecar ECONNREFUSED");
    },
  });
  assert.equal(result.fellBack, true);
  assert.equal(result.fallbackReason, "execution-error");
  assert.equal(result.fallbackDetail, "sidecar ECONNREFUSED");
  assert.equal(result.source, "codex");
  assert.ok(result.text.includes("山景"));
});

test("a permanently pending chain times out, aborts and degrades with timeout", async () => {
  const start = Date.now();
  const result = await dispatchVisionCaption(
    { title: "挂起" },
    "qwen-vl",
    {
      "qwen-vl": async (_input, ctx) =>
        new Promise((_resolve, reject) => {
          ctx.signal.addEventListener(
            "abort",
            () => reject(new Error("aborted by timeout")),
            { once: true },
          );
        }),
    },
    { timeoutMs: 50 },
  );
  assert.equal(result.fellBack, true);
  assert.equal(result.fallbackReason, "timeout");
  assert.equal(result.source, "codex");
  assert.ok(Date.now() - start < 1000);
});

test("an external abort is propagated rather than replaced by a fallback", async () => {
  const external = new AbortController();
  const pending = dispatchVisionCaption(
    { title: "取消" },
    "qwen-vl",
    {
      "qwen-vl": async (_input, ctx) =>
        new Promise((_resolve, reject) => {
          ctx.signal.addEventListener(
            "abort",
            () => reject(new Error("caller cancelled")),
            { once: true },
          );
        }),
    },
    { signal: external.signal, timeoutMs: 5000 },
  );
  external.abort();
  await assert.rejects(pending, /caller cancelled/);
});

test("global registration and reset control the host-wired chain", async () => {
  resetVisionCaptionExecutors();
  registerVisionCaptionExecutor("qwen-vl", async () => "global qwen caption");
  assert.equal(await captionImage({}, "qwen-vl"), "global qwen caption");
  resetVisionCaptionExecutors();
  const after = await dispatchVisionCaption({ title: "回落" }, "qwen-vl");
  assert.equal(after.fellBack, true);
  assert.equal(after.fallbackReason, "not-configured");
});

test("capability executor returns the real caption without a fallback event when wired", async (t) => {
  registerVisionCaptionExecutor("qwen-vl", async () => "真实链路反推文本");
  t.after(() => resetVisionCaptionExecutors());

  let fallbackCount = 0;
  const qwenAdapter = visionCaptionCapabilityManifest.adapters[1];
  const text = await executeVisionCaptionCapability(
    { imageNodeId: "img-1" },
    {
      platform: "desktop",
      modelTraits: [],
      resources: [],
      permissions: ["canvas:read", "asset:read"],
      tasks: { submit: async () => realTask() },
      onFallback: () => {
        fallbackCount += 1;
      },
    },
    qwenAdapter,
  );
  assert.equal(text, "真实链路反推文本");
  assert.equal(fallbackCount, 0);
});

test("capability executor emits a fallback event when the chain is not wired", async () => {
  resetVisionCaptionExecutors();
  const events: unknown[] = [];
  const text = await executeVisionCaptionCapability(
    { title: "夜景城市" },
    {
      platform: "desktop",
      modelTraits: [],
      resources: [],
      permissions: ["canvas:read", "asset:read"],
      tasks: { submit: async () => realTask() },
      onFallback: (evt) => events.push(evt),
    },
    visionCaptionCapabilityManifest.adapters[1],
  );
  assert.equal(events.length, 1);
  assert.ok(text.includes("夜景城市"));
});

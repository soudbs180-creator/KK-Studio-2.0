// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import * as comfy from "../../src/features/comfyui/index.ts";
import {
  decomposeImageWithPort,
  type ImageDecompositionRequest,
  type ImageDecompositionResult,
} from "../../src/features/canvas/index.ts";

function sampleRequest(): ImageDecompositionRequest {
  return {
    image: { assetRef: "asset-src-1", width: 1080, height: 1440 },
    sourceKind: "finished",
    parameters: { maxTextLayers: 2, subjectHint: "product bottle" },
  };
}

function sampleResult(
  overrides: Partial<ImageDecompositionResult> = {},
): ImageDecompositionResult {
  return {
    sourceImage: { assetRef: "asset-src-1", width: 1080, height: 1440 },
    background: {
      id: "bg",
      kind: "Background",
      assetRef: "asset-bg-1",
      frame: { x: 0, y: 0, width: 1, height: 1 },
      locked: false,
      visible: true,
      opacity: 1,
    },
    subjectForeground: {
      id: "subject",
      kind: "SubjectForeground",
      assetRef: "asset-fg-1",
      frame: { x: 0.2, y: 0.15, width: 0.6, height: 0.7 },
      locked: false,
      visible: true,
      opacity: 1,
    },
    editableText: [
      {
        id: "headline",
        kind: "EditableText",
        text: "Summer Glow",
        role: "brand_copy",
        frame: { x: 0.1, y: 0.05, width: 0.8, height: 0.08 },
        locked: false,
        visible: true,
        opacity: 1,
        typography: {
          fontFamily: "Inter",
          fontSize: 48,
          fontWeight: 700,
          lineHeight: 1.2,
          letterSpacing: 0,
          align: "center",
          color: "#111111",
        },
      },
    ],
    ...overrides,
  };
}

const safeWorkflow = {
  "1": { class_type: "LoadImage", inputs: { image: "asset-src-1.png" } },
};

function runtimeFor(
  jsonHandler: (path: string, body?: unknown) => Promise<unknown>,
) {
  return {
    endpoint: "http://127.0.0.1:8188",
    json: jsonHandler,
  };
}

test("submits scoped workflow, polls history, and integrates with decomposeImageWithPort", async () => {
  const calls: Array<{ path: string; body?: unknown }> = [];
  let pollCount = 0;
  const port = comfy.createComfyImageDecompositionPort({
    runtime: runtimeFor(async (path, body) => {
      calls.push({ path, body });
      if (path === "/prompt") return { prompt_id: "prompt-decomp-1" };
      if (path === "/history/prompt-decomp-1") {
        pollCount += 1;
        if (pollCount === 1) return {};
        return {
          "prompt-decomp-1": {
            prompt: [0, "prompt-decomp-1", {}, { client_id: "card-1-decomp" }],
            status: { status_str: "success", completed: true },
            outputs: {
              "9": {
                layered_scene: [JSON.stringify(sampleResult())],
              },
            },
          },
        };
      }
      throw new Error(`unexpected path: ${path}`);
    }),
    clientId: "card-1",
    buildWorkflow: (req) => ({
      "1": {
        class_type: "LayeredDecompose",
        inputs: {
          asset_ref: req.image.assetRef,
          max_text: req.parameters.maxTextLayers,
        },
      },
    }),
    pollIntervalMs: 5,
    timeoutMs: 1000,
    createSubmissionId: () => "sub-fixed-1",
  });

  const result = await decomposeImageWithPort(port, sampleRequest());
  assert.equal(result.background.assetRef, "asset-bg-1");
  assert.equal(result.subjectForeground.assetRef, "asset-fg-1");
  assert.equal(result.editableText[0]?.text, "Summer Glow");
  assert.equal(calls[0]?.path, "/prompt");
  assert.deepEqual(calls[0]?.body, {
    client_id: "card-1-decomp",
    prompt: {
      "1": {
        class_type: "LayeredDecompose",
        inputs: { asset_ref: "asset-src-1", max_text: 2 },
      },
    },
    extra_data: {
      kk_submission_id: "sub-fixed-1",
      kk_task_kind: "image_decomposition",
    },
  });
  assert.equal(pollCount, 2);
});

test("rejects credential-bearing or empty workflows before touching runtime", async () => {
  let called = false;
  const runtime = runtimeFor(async () => {
    called = true;
    return { prompt_id: "p1" };
  });

  assert.throws(
    () => comfy.createComfyImageDecompositionPort({ runtime, clientId: " " }),
    /clientId/,
  );
  assert.throws(
    () => comfy.createComfyImageDecompositionPort({ runtime, clientId: "c1" }),
    /workflow/,
  );

  const secretPort = comfy.createComfyImageDecompositionPort({
    runtime,
    clientId: "c1",
    workflow: { "1": { inputs: { api_key: "sk-1234567890abcdef" } } },
  });
  await assert.rejects(
    decomposeImageWithPort(secretPort, sampleRequest()),
    /凭据/,
  );

  const emptyPort = comfy.createComfyImageDecompositionPort({
    runtime,
    clientId: "c1",
    workflow: {},
  });
  await assert.rejects(
    decomposeImageWithPort(emptyPort, sampleRequest()),
    /工作流不能为空/,
  );
  assert.equal(called, false);
});

test("rejects invalid prompt_id, foreign history entries, workflow error, and source/text contract violations", async () => {
  const traversalPort = comfy.createComfyImageDecompositionPort({
    runtime: runtimeFor(async () => ({ prompt_id: "../etc/passwd" })),
    clientId: "c1",
    workflow: safeWorkflow,
  });
  await assert.rejects(decomposeImageWithPort(traversalPort, sampleRequest()));

  const errorPort = comfy.createComfyImageDecompositionPort({
    runtime: runtimeFor(async (path) => {
      if (path === "/prompt") return { prompt_id: "p-err" };
      return {
        "p-err": {
          prompt: [0, "p-err", {}, { client_id: "c1-decomp" }],
          status: { status_str: "error", completed: true },
          outputs: {},
        },
      };
    }),
    clientId: "c1",
    workflow: safeWorkflow,
    pollIntervalMs: 5,
    timeoutMs: 200,
  });
  await assert.rejects(
    decomposeImageWithPort(errorPort, sampleRequest()),
    /执行失败/,
  );

  const foreignOnlyPort = comfy.createComfyImageDecompositionPort({
    runtime: runtimeFor(async (path) => {
      if (path === "/prompt") return { prompt_id: "p-foreign" };
      return {
        "p-foreign": {
          prompt: [0, "p-foreign", {}, { client_id: "someone-else" }],
          status: { status_str: "success", completed: true },
          outputs: { "9": { layered_scene: sampleResult() } },
        },
      };
    }),
    clientId: "c1",
    workflow: safeWorkflow,
    pollIntervalMs: 5,
    timeoutMs: 25,
  });
  await assert.rejects(
    decomposeImageWithPort(foreignOnlyPort, sampleRequest()),
    /超时/,
  );

  const mismatchPort = comfy.createComfyImageDecompositionPort({
    runtime: runtimeFor(async (path) => {
      if (path === "/prompt") return { prompt_id: "p-bad" };
      return {
        "p-bad": {
          prompt: [0, "p-bad", {}, { client_id: "c1-decomp" }],
          status: { status_str: "success", completed: true },
          outputs: {
            "9": {
              layered_scene: sampleResult({
                sourceImage: { assetRef: "wrong", width: 1080, height: 1440 },
              }),
            },
          },
        },
      };
    }),
    clientId: "c1",
    workflow: safeWorkflow,
    pollIntervalMs: 5,
    timeoutMs: 200,
  });
  await assert.rejects(
    decomposeImageWithPort(mismatchPort, sampleRequest()),
    /IMAGE_DECOMPOSITION_SOURCE_MISMATCH/,
  );
});

test("propagates AbortSignal immediately before dispatch and during polling sleep", async () => {
  const abortError = new Error("user cancelled");
  const preAborted = new AbortController();
  preAborted.abort(abortError);
  let called = false;
  const port = comfy.createComfyImageDecompositionPort({
    runtime: runtimeFor(async (path) => {
      called = true;
      if (path === "/prompt") return { prompt_id: "p-abort" };
      return {};
    }),
    clientId: "c1",
    workflow: safeWorkflow,
    pollIntervalMs: 10_000,
    timeoutMs: 20_000,
  });

  await assert.rejects(
    decomposeImageWithPort(port, sampleRequest(), preAborted.signal),
    (err) => err === abortError,
  );
  assert.equal(called, false);

  const midAbort = new AbortController();
  setTimeout(() => midAbort.abort(abortError), 20);
  await assert.rejects(
    decomposeImageWithPort(port, sampleRequest(), midAbort.signal),
    (err) => err === abortError,
  );
  assert.equal(called, true);
});

test("enforces maxTextLayers limit and supports custom parseHistoryOutput + outputNodeId filtering", async () => {
  const customPort = comfy.createComfyImageDecompositionPort({
    id: "custom.comfy.decomp",
    runtime: runtimeFor(async (path) => {
      if (path === "/prompt") return { prompt_id: "p-custom" };
      return {
        "p-custom": {
          prompt: [0, "p-custom", {}, { client_id: "c2-decomp" }],
          status: { status_str: "success", completed: true },
          outputs: {
            ignored: { layered_scene: sampleResult() },
            target: { custom_payload: sampleResult() },
          },
        },
      };
    }),
    clientId: "c2",
    workflow: safeWorkflow,
    outputNodeId: "target",
    parseHistoryOutput: (entry) =>
      (entry as { outputs?: { target?: { custom_payload?: unknown } } }).outputs
        ?.target?.custom_payload,
    pollIntervalMs: 5,
    timeoutMs: 200,
  });

  assert.equal(customPort.id, "custom.comfy.decomp");
  const tooStrict = sampleRequest();
  tooStrict.parameters.maxTextLayers = 0;
  await assert.rejects(
    decomposeImageWithPort(customPort, tooStrict),
    /IMAGE_DECOMPOSITION_TEXT_LIMIT/,
  );

  const strictNodeMissing = comfy.createComfyImageDecompositionPort({
    runtime: runtimeFor(async (path) => {
      if (path === "/prompt") return { prompt_id: "p-miss" };
      return {
        "p-miss": {
          prompt: [0, "p-miss", {}, { client_id: "c2-decomp" }],
          status: { status_str: "success", completed: true },
          outputs: { other: { layered_scene: sampleResult() } },
        },
      };
    }),
    clientId: "c2",
    workflow: safeWorkflow,
    outputNodeId: "expected-node",
    pollIntervalMs: 5,
    timeoutMs: 200,
  });
  await assert.rejects(
    decomposeImageWithPort(strictNodeMissing, sampleRequest()),
    /输出缺失或格式无效/,
  );
});

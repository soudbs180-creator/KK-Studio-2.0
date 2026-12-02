import assert from "node:assert/strict";
import test from "node:test";
import {
  CANVAS_IMAGE_DECOMPOSITION_PORT,
  canvasCapabilitySchemas,
  canvasPlugin,
  insertImageLayer,
  mergeImageDecomposition,
  newLayeredCanvasImage,
  type CanvasPluginPorts,
  type ImageDecompositionRequest,
} from "../../src/features/canvas/index.ts";
import {
  PluginHost,
  type CapabilityExecutionContext,
} from "../../src/features/capabilities/index.ts";
import { createComfyImageDecompositionPort } from "../../src/features/comfyui/index.ts";

const sourceImage = {
  assetRef: "asset-" + "a".repeat(24),
  width: 1200,
  height: 800,
};
const request: ImageDecompositionRequest = {
  image: sourceImage,
  sourceKind: "finished",
  parameters: { maxTextLayers: 1 },
};
const frame = { x: 0, y: 0, width: 1, height: 1 };
const common = { frame, visible: true, locked: false, opacity: 1 };
const result = {
  sourceImage,
  background: {
    ...common,
    id: "background",
    kind: "Background",
    locked: true,
    assetRef: "asset-" + "b".repeat(24),
  },
  subjectForeground: {
    ...common,
    id: "subject",
    kind: "SubjectForeground",
    assetRef: "asset-" + "c".repeat(24),
  },
  editableText: [
    {
      ...common,
      id: "ocr-headline",
      kind: "EditableText",
      role: "brand_copy",
      text: "可编辑标题",
      typography: {
        fontFamily: "sans-serif",
        fontSize: 60,
        fontWeight: 600,
        lineHeight: 1.2,
        letterSpacing: 0,
        align: "left",
        color: "#ffffff",
      },
    },
  ],
};

const execution: CapabilityExecutionContext = {
  platform: "desktop",
  permissions: ["ai:generate", "asset:read"],
  modelTraits: [],
  resources: [],
  tasks: {
    submit: async () => assert.fail("拆层响应不得冒充任务收据"),
  },
};
const capabilityId = "canvas.decompose-image";

test("canvas plugin consumes the Comfy port and merges validated layers beneath protected LOGO", async () => {
  const workflow = {
    load: { class_type: "LoadImage", inputs: { image: "fixture.png" } },
  };
  const calls: string[] = [];
  const port = createComfyImageDecompositionPort({
    clientId: "canvas-integration",
    outputNodeId: "scene",
    buildWorkflow(input) {
      assert.deepEqual(input, request);
      return workflow;
    },
    runtime: {
      async json(path, body) {
        calls.push(path);
        if (path === "/prompt") {
          assert.deepEqual(body, {
            client_id: "canvas-integration-decomp",
            prompt: workflow,
            extra_data: {
              kk_submission_id: "canvas-submission",
              kk_task_kind: "image_decomposition",
            },
          });
          return { prompt_id: "split" };
        }
        assert.equal(path, "/history/split");
        return {
          split: {
            prompt: [
              0,
              "split",
              workflow,
              { client_id: "canvas-integration-decomp" },
            ],
            outputs: { scene: { layered_scene: result } },
          },
        };
      },
    },
    createSubmissionId: () => "canvas-submission",
  });
  const host = new PluginHost<Record<never, never>, CanvasPluginPorts>({
    ports: {
      [CANVAS_IMAGE_DECOMPOSITION_PORT]: { value: port, version: "1.0.0" },
    },
    events: {},
    schemas: canvasCapabilitySchemas,
  });
  const registration = await host.registerPlugin(
    canvasPlugin.manifest,
    canvasPlugin.factory,
  );
  assert.equal(registration.state, "ACTIVE");
  assert.deepEqual(
    registration.manifest?.provides.map(({ id }) => id),
    [capabilityId],
  );
  await assert.rejects(
    host.runCapability(capabilityId, request, {
      ...execution,
      permissions: [],
    }),
    { code: "permission_denied" },
  );
  await assert.rejects(
    host.runCapability(capabilityId, { ...request, extra: true }, execution),
    { code: "invalid_payload" },
  );
  assert.deepEqual(calls, []);

  let current = newLayeredCanvasImage(
    sourceImage.assetRef,
    sourceImage.width,
    sourceImage.height,
  );
  current = insertImageLayer(current, "Vector", "user-vector");
  current = insertImageLayer(current, "LogoProtection", "user-logo");
  const decoded: unknown = JSON.parse(
    await host.runCapability(capabilityId, request, execution),
  );
  const merged = mergeImageDecomposition(current, decoded, "split-task");
  assert.deepEqual(calls, ["/prompt", "/history/split"]);
  assert.equal(merged.sourceAssetId, current.sourceAssetId);
  assert.equal(merged.splitTaskId, "split-task");
  assert.deepEqual(merged.artboard.layers, [
    { ...current.artboard.layers[0], assetRef: result.background.assetRef },
    result.subjectForeground,
    current.artboard.layers[1],
    ...result.editableText,
    current.artboard.layers[2],
  ]);
  assert.equal(mergeImageDecomposition(merged, decoded, "split-task"), merged);
  assert.throws(
    () => mergeImageDecomposition(merged, decoded, "other-task"),
    /DUPLICATE_SCENE_ID/,
  );
  assert.throws(
    () =>
      mergeImageDecomposition(
        current,
        {
          ...result,
          sourceImage: { ...sourceImage, width: 960 },
        },
        "split-task",
      ),
    /拆分尺寸与当前图层不一致/,
  );
});

test("canvas plugin reports a missing decomposition port through the host", async () => {
  const host = new PluginHost({
    ports: {},
    events: {},
    schemas: canvasCapabilitySchemas,
  });
  const registration = await host.registerPlugin(
    canvasPlugin.manifest,
    canvasPlugin.factory,
  );
  assert.equal(registration.state, "DISABLED");
  assert.equal(registration.reason, "missing_port");
});

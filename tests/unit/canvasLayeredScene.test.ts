import assert from "node:assert/strict";
import test from "node:test";
import {
  decomposeImageWithPort,
  imageDecompositionRequestSchema,
  imageDecompositionResultSchema,
  layeredSceneGraphSchema,
  normalizeLayeredSceneGraph,
  requireImageDecompositionPort,
  serializeLayeredSceneGraph,
  validateReferenceTextOverlay,
  type ImageDecompositionPort,
  type ImageDecompositionRequest,
  type ImageDecompositionResult,
  type LayeredSceneGraph,
} from "../../src/features/canvas/index.ts";
import { buildTextOverlayInstruction } from "../../src/features/agent/referenceCritique.ts";

const fullFrame = { x: 0, y: 0, width: 1, height: 1 };
const base = { locked: false, visible: true, opacity: 1, frame: fullFrame };
const background = {
  ...base,
  id: "bg",
  kind: "Background" as const,
  assetRef: "background-asset",
};
const textLayer = {
  ...base,
  id: "copy",
  kind: "EditableText" as const,
  role: "brand_copy" as const,
  text: "品牌主文案\n真实可编辑",
  typography: {
    fontFamily: "Inter",
    fontSize: 32,
    fontWeight: 600,
    lineHeight: 1.2,
    letterSpacing: 0,
    align: "left" as const,
    color: "#123456",
  },
};

function scene(): LayeredSceneGraph {
  return structuredClone({
    schemaVersion: 1,
    artboards: [
      {
        id: "board",
        width: 1024,
        height: 768,
        layers: [
          background,
          {
            ...base,
            id: "vector",
            kind: "Vector",
            shapes: [
              {
                id: "rect",
                kind: "Rectangle",
                frame: fullFrame,
                fill: "#ffffff",
              },
              {
                id: "ellipse",
                kind: "Ellipse",
                frame: fullFrame,
                fill: "#00000080",
              },
              {
                id: "poly",
                kind: "Polygon",
                frame: fullFrame,
                fill: "#abcdef",
                points: [
                  { x: 0, y: 0 },
                  { x: 1, y: 0 },
                  { x: 0, y: 1 },
                ],
              },
            ],
          },
          {
            ...base,
            id: "mask",
            kind: "Mask",
            targetLayerId: "vector",
            maskAssetRef: "mask-asset",
            replacementAssetRef: "redrawn-asset",
          },
          textLayer,
        ],
        workflowAttachments: [
          {
            workflowId: "workflow-1",
            nodeId: "node-1",
            portId: "image",
            direction: "output",
            layerId: "bg",
          },
          {
            workflowId: "workflow-2",
            nodeId: "node-1",
            portId: "canvas",
            direction: "input",
          },
        ],
      },
    ],
  });
}

const request = (): ImageDecompositionRequest => ({
  image: { assetRef: "source-asset", width: 1024, height: 768 },
  sourceKind: "finished",
  parameters: { maxTextLayers: 2, subjectHint: "产品主体" },
});
function result(): ImageDecompositionResult {
  return structuredClone({
    sourceImage: request().image,
    background,
    subjectForeground: {
      ...base,
      id: "subject",
      kind: "SubjectForeground",
      assetRef: "subject-asset",
    },
    editableText: [textLayer],
  });
}
const portFor = (raw: unknown): ImageDecompositionPort => ({
  id: "test-only",
  async decompose() {
    return raw;
  },
});

test("four ordered layers and multiple workflow attachments round-trip without mutation", () => {
  const input = scene();
  const before = structuredClone(input);
  const parsed = normalizeLayeredSceneGraph(input);
  assert.deepEqual(parsed, before);
  assert.notEqual(parsed, input);
  assert.deepEqual(
    parsed.artboards[0].layers.map((layer) => layer.kind),
    ["Background", "Vector", "Mask", "EditableText"],
  );
  assert.deepEqual(JSON.parse(serializeLayeredSceneGraph(input)), before);
  assert.deepEqual(input, before);
});

test("strict schema rejects unknown fields at every nested object boundary", () => {
  const paths = [
    [],
    ["artboards", 0],
    ["artboards", 0, "layers", 0],
    ["artboards", 0, "layers", 1],
    ["artboards", 0, "layers", 2],
    ["artboards", 0, "layers", 3],
    ["artboards", 0, "layers", 3, "typography"],
    ["artboards", 0, "layers", 1, "shapes", 0],
    ["artboards", 0, "layers", 1, "shapes", 2, "points", 0],
    ["artboards", 0, "layers", 0, "frame"],
    ["artboards", 0, "workflowAttachments", 0],
  ];
  for (const path of paths) {
    const input = scene();
    let object: unknown = input;
    for (const key of path)
      object = (object as Record<string | number, unknown>)[key];
    Object.assign(object as object, { untrusted: true });
    assert.equal(
      layeredSceneGraphSchema.safeParse(input).success,
      false,
      path.join("."),
    );
  }
});

test("all layer frames, opacity and flags reject invalid values without coercion", () => {
  for (let index = 0; index < 4; index++) {
    for (const opacity of [-0.01, 1.01, NaN, Infinity, "1"]) {
      const input = scene();
      Object.assign(input.artboards[0].layers[index], { opacity });
      assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
    }
    for (const field of ["locked", "visible"]) {
      const input = scene();
      Object.assign(input.artboards[0].layers[index], { [field]: 1 });
      assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
    }
    for (const frame of [
      { ...fullFrame, x: -0.1 },
      { ...fullFrame, y: 0.1 },
      { ...fullFrame, width: 0 },
      { ...fullFrame, height: 1.1 },
      { ...fullFrame, x: NaN },
      { ...fullFrame, width: Infinity },
    ]) {
      const input = scene();
      input.artboards[0].layers[index].frame = frame;
      assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
    }
    for (const opacity of [0, 1]) {
      const input = scene();
      input.artboards[0].layers[index].opacity = opacity;
      assert.equal(layeredSceneGraphSchema.safeParse(input).success, true);
    }
  }
});

test("graph rejects unsupported kinds, identity collisions, invalid masks and workflow references", () => {
  const mutations: Array<(input: LayeredSceneGraph) => void> = [
    (s) => {
      s.artboards[0].layers = [];
    },
    (s) => Object.assign(s.artboards[0].layers[1], { kind: "Raster" }),
    (s) => {
      s.artboards[0].layers.reverse();
    },
    (s) => {
      s.artboards[0].layers.push(structuredClone(background));
    },
    (s) => {
      s.artboards[0].layers[1].id = "bg";
    },
    (s) => {
      s.artboards[0].layers[1].id = "board";
    },
    (s) => {
      s.artboards.push(structuredClone(s.artboards[0]));
    },
    (s) =>
      Object.assign(s.artboards[0].layers[2], { targetLayerId: "missing" }),
    (s) => Object.assign(s.artboards[0].layers[2], { targetLayerId: "copy" }),
    (s) => Object.assign(s.artboards[0].layers[2], { targetLayerId: "mask" }),
    (s) => {
      s.artboards[0].workflowAttachments[0].layerId = "missing";
    },
    (s) => {
      s.artboards[0].workflowAttachments.push(
        structuredClone(s.artboards[0].workflowAttachments[0]),
      );
    },
    (s) => Object.assign(s.artboards[0].layers[3], { text: "  " }),
    (s) => {
      s.schemaVersion = 2 as 1;
    },
  ];
  for (const mutate of mutations) {
    const input = scene();
    mutate(input);
    assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
  }
  const valid = scene();
  Object.assign(valid.artboards[0].layers[2], { targetLayerId: "bg" });
  assert.equal(layeredSceneGraphSchema.safeParse(valid).success, true);
});

test("vector geometry and typography reject invalid shapes, points and typesetting", () => {
  type Shapes = Extract<
    LayeredSceneGraph["artboards"][number]["layers"][number],
    { kind: "Vector" }
  >["shapes"];
  for (const changes of [
    { fontSize: 0 },
    { fontWeight: 901 },
    { lineHeight: Infinity },
    { letterSpacing: -2 },
    { color: "url(script)" },
    { fontFamily: " " },
    { align: "invalid" },
  ]) {
    const input = scene();
    const text = input.artboards[0].layers[3];
    assert.equal(text.kind, "EditableText");
    if (text.kind === "EditableText") Object.assign(text.typography, changes);
    assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
  }
  for (const mutate of [
    (shapes: Shapes) => {
      shapes[0].id = shapes[1].id;
    },
    (shapes: Shapes) => {
      shapes[0].frame = { ...fullFrame, x: 0.5 };
    },
    (shapes: Shapes) => {
      if (shapes[2].kind === "Polygon") shapes[2].points[0].x = 2;
    },
    (shapes: Shapes) => {
      if (shapes[2].kind === "Polygon") shapes[2].points.pop();
    },
    (shapes: Shapes) => {
      shapes.length = 0;
    },
  ]) {
    const input = scene();
    const vector = input.artboards[0].layers[1];
    if (vector.kind === "Vector") mutate(vector.shapes);
    assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
  }
});

test("scene dimensions and collection limits are enforced", () => {
  for (const width of [0, -1, 32769, 1.5, Infinity]) {
    const input = scene();
    input.artboards[0].width = width;
    assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
  }
  for (const count of [0, 65]) {
    const input = scene();
    input.artboards = Array.from({ length: count }, () => scene().artboards[0]);
    assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
  }
  const input = scene();
  input.artboards[0].layers = Array.from({ length: 501 }, (_, i) => ({
    ...background,
    id: `layer-${i}`,
  }));
  assert.equal(layeredSceneGraphSchema.safeParse(input).success, false);
  const total = scene();
  total.artboards = Array.from({ length: 5 }, (_, b) => ({
    id: `board-${b}`,
    width: 1,
    height: 1,
    workflowAttachments: [],
    layers: [
      { ...background, id: `bg-${b}` },
      ...Array.from({ length: 400 }, (_, i) => ({
        ...textLayer,
        id: `text-${b}-${i}`,
      })),
    ],
  }));
  assert.equal(layeredSceneGraphSchema.safeParse(total).success, false);
});

test("deterministic export normalizes keys/identities, preserves content and array order", () => {
  const first = scene();
  first.artboards[0].id = " board ";
  const reverseKeys = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(reverseKeys)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .reverse()
              .map(([key, item]) => [key, reverseKeys(item)]),
          )
        : value;
  const bytes = serializeLayeredSceneGraph(first);
  assert.equal(bytes, serializeLayeredSceneGraph(reverseKeys(first)));
  assert.equal(bytes, serializeLayeredSceneGraph(JSON.parse(bytes)));
  assert.equal(JSON.parse(bytes).artboards[0].id, "board");
  assert.equal(JSON.parse(bytes).artboards[0].layers[3].text, textLayer.text);
  const reordered = scene();
  [reordered.artboards[0].layers[2], reordered.artboards[0].layers[3]] = [
    reordered.artboards[0].layers[3],
    reordered.artboards[0].layers[2],
  ];
  assert.notEqual(bytes, serializeLayeredSceneGraph(reordered));
  assert.throws(() =>
    serializeLayeredSceneGraph({ ...scene(), unknown: true }),
  );
});

test("referenceCritique handoff requires visible editable brand copy and rejects burn-in", () => {
  const instruction = buildTextOverlayInstruction({
    requiredCopyBlocks: 1,
    minSafeWhitespaceRatio: 0,
    minCompositionScore: 0,
    minColorContrastScore: 0,
    minStyleFitScore: 0,
  });
  assert.deepEqual(
    validateReferenceTextOverlay(scene().artboards[0], instruction),
    [textLayer],
  );
  for (const changes of [
    { strategy: "raster" },
    { targetStage: "S1" },
    { burnInBrandCopy: true },
    { requiredCopyBlocks: 2 },
    { untrusted: true },
  ])
    assert.throws(() =>
      validateReferenceTextOverlay(scene().artboards[0], {
        ...instruction,
        ...changes,
      }),
    );
  for (const changes of [
    { visible: false },
    { opacity: 0 },
    { role: "other" },
  ]) {
    const input = scene();
    Object.assign(input.artboards[0].layers[3], changes);
    assert.throws(
      () => validateReferenceTextOverlay(input.artboards[0], instruction),
      /EDITABLE_BRAND_COPY_REQUIRED/,
    );
  }
});

test("decomposition foreground and text round-trip as distinct scene layers", async () => {
  const decomposition = await decomposeImageWithPort(
    portFor(result()),
    request(),
  );
  const artboard = scene().artboards[0];
  artboard.layers = [
    decomposition.background,
    decomposition.subjectForeground,
    ...decomposition.editableText,
  ];
  const serialized = serializeLayeredSceneGraph({
    schemaVersion: 1,
    artboards: [artboard],
  });
  const [restored] = normalizeLayeredSceneGraph(
    JSON.parse(serialized),
  ).artboards;
  assert.deepEqual(restored.layers, artboard.layers);
  assert.equal(restored.layers[1].kind, "SubjectForeground");
  assert.equal(restored.layers[2].kind, "EditableText");
});

test("no injected engine fails closed; malformed ports are also refused", async () => {
  for (const port of [
    undefined,
    null,
    {},
    { id: " " },
    { id: "engine", decompose: 1 },
  ]) {
    assert.throws(
      () => requireImageDecompositionPort(port as ImageDecompositionPort),
      /IMAGE_DECOMPOSITION_PORT_REQUIRED/,
    );
    await assert.rejects(
      decomposeImageWithPort(port as ImageDecompositionPort, request()),
      /IMAGE_DECOMPOSITION_PORT_REQUIRED/,
    );
  }
});

test("port validates before invoking, forwards normalized request/signal and validates response", async () => {
  let calls = 0;
  const controller = new AbortController();
  const port: ImageDecompositionPort = {
    id: "test-only",
    async decompose(input, signal) {
      calls++;
      assert.equal(signal, controller.signal);
      assert.deepEqual(input, request());
      return result();
    },
  };
  const input = request();
  input.image.assetRef = " source-asset ";
  assert.deepEqual(
    await decomposeImageWithPort(port, input, controller.signal),
    result(),
  );
  assert.equal(input.image.assetRef, " source-asset ");
  await assert.rejects(
    decomposeImageWithPort(port, { ...request(), extra: true }),
  );
  assert.equal(calls, 1);
  for (const sourceKind of ["original", "finished"])
    assert.equal(
      imageDecompositionRequestSchema.safeParse({ ...request(), sourceKind })
        .success,
      true,
    );
});

test("strict decomposition request and result reject nested extras and out-of-range output", async () => {
  for (const input of [
    { ...request(), image: { ...request().image, bytes: "untrusted" } },
    {
      ...request(),
      parameters: { ...request().parameters, backend: "hidden" },
    },
    { ...request(), parameters: { maxTextLayers: 65 } },
  ])
    assert.equal(
      imageDecompositionRequestSchema.safeParse(input).success,
      false,
    );
  for (const raw of [
    { ...result(), extra: true },
    {
      ...result(),
      subjectForeground: {
        ...result().subjectForeground,
        frame: { ...fullFrame, x: 1 },
      },
    },
    {
      ...result(),
      subjectForeground: { ...result().subjectForeground, id: "bg" },
    },
    { ...result(), editableText: [{ ...textLayer, bitmap: true }] },
    { ...result(), background: { ...background, assetRef: "" } },
    { ...result(), background: undefined },
    { ...result(), subjectForeground: undefined },
  ]) {
    assert.equal(imageDecompositionResultSchema.safeParse(raw).success, false);
    await assert.rejects(decomposeImageWithPort(portFor(raw), request()));
  }
});

test("port correlates source/dimensions and enforces caller text limit even if engine mutates its request", async () => {
  for (const changes of [
    { assetRef: "other" },
    { width: 512 },
    { height: 512 },
  ]) {
    const raw = result();
    Object.assign(raw.sourceImage, changes);
    await assert.rejects(
      decomposeImageWithPort(portFor(raw), request()),
      /IMAGE_DECOMPOSITION_SOURCE_MISMATCH/,
    );
  }
  const input = request();
  input.parameters.maxTextLayers = 0;
  await assert.rejects(
    decomposeImageWithPort(portFor(result()), input),
    /IMAGE_DECOMPOSITION_TEXT_LIMIT/,
  );
  assert.deepEqual(
    (
      await decomposeImageWithPort(
        portFor({ ...result(), editableText: [] }),
        input,
      )
    ).editableText,
    [],
  );
  const port: ImageDecompositionPort = {
    id: "test-only",
    async decompose(r) {
      r.image.assetRef = "other";
      r.parameters.maxTextLayers = 64;
      return { ...result(), sourceImage: r.image };
    },
  };
  await assert.rejects(
    decomposeImageWithPort(port, request()),
    /IMAGE_DECOMPOSITION_SOURCE_MISMATCH/,
  );
});

test("ports are replaceable per call, with no built-in fallback or shared engine state", async () => {
  const first = result();
  const second = result();
  second.subjectForeground.assetRef = "second-asset";
  assert.equal(
    (await decomposeImageWithPort(portFor(first), request())).subjectForeground
      .assetRef,
    "subject-asset",
  );
  assert.equal(
    (await decomposeImageWithPort(portFor(second), request())).subjectForeground
      .assetRef,
    "second-asset",
  );
  await assert.rejects(
    decomposeImageWithPort(undefined, request()),
    /IMAGE_DECOMPOSITION_PORT_REQUIRED/,
  );
});

test("engine failures and cancellation propagate without successful placeholders", async () => {
  const failure = new Error("engine offline");
  const broken: ImageDecompositionPort = {
    id: "test-only",
    async decompose() {
      throw failure;
    },
  };
  await assert.rejects(
    decomposeImageWithPort(broken, request()),
    (error) => error === failure,
  );
  const before = new AbortController();
  before.abort(failure);
  let called = false;
  const counting: ImageDecompositionPort = {
    id: "test-only",
    async decompose() {
      called = true;
      return result();
    },
  };
  await assert.rejects(
    decomposeImageWithPort(counting, request(), before.signal),
    (error) => error === failure,
  );
  assert.equal(called, false);
  const during = new AbortController();
  const ignoring: ImageDecompositionPort = {
    id: "test-only",
    async decompose() {
      during.abort(failure);
      return result();
    },
  };
  await assert.rejects(
    decomposeImageWithPort(ignoring, request(), during.signal),
    (error) => error === failure,
  );
});

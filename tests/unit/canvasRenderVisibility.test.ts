import assert from "node:assert/strict";
import test from "node:test";
import {
  computeCanvasRenderVisibility,
  type CanvasRenderEntry,
} from "../../src/features/canvas/index.ts";
import type {
  ViewportRect,
  ViewTransform,
} from "../../src/domain/canvasViewport.ts";

const viewport = { x: 0, y: 0, width: 800, height: 600 };
const transform = { x: 0, y: 0, scale: 1 };
const offscreen = { x: 2000, y: 1800, width: 10, height: 10 };

test("CSS overscan follows the camera and keeps exact boundary contacts in scene order", () => {
  const visibility = computeCanvasRenderVisibility({
    transform: { x: 25, y: -10, scale: 0.5 },
    viewport: { x: 20, y: 30, width: 100, height: 80 },
    nodes: [
      { id: "left", bounds: { x: -340, y: -20, width: 10, height: 10 } },
      { id: "outside", bounds: { x: -341, y: -20, width: 10, height: 10 } },
      { id: "middle", bounds: { x: 1, y: -1, width: 1, height: 1 } },
      { id: "bottom-right", bounds: { x: 510, y: 560, width: 10, height: 10 } },
      { id: "below", bounds: { x: 510, y: 561, width: 10, height: 10 } },
    ],
    edges: [],
  });

  assert.deepEqual(
    [...visibility.visibleNodeIds],
    ["left", "middle", "bottom-right"],
  );
});

test("edge hulls can cross the viewport when both endpoints are offscreen", () => {
  const visibility = computeCanvasRenderVisibility({
    transform,
    viewport,
    nodes: [],
    edges: [
      { id: "offscreen", bounds: offscreen },
      { id: "crossing", bounds: { x: -1000, y: 15, width: 2000, height: 0 } },
      { id: "bowing", bounds: { x: -40, y: 100, width: 1100, height: 42 } },
    ],
  });

  assert.deepEqual([...visibility.visibleEdgeIds], ["crossing", "bowing"]);
});

test("pinned entries and unknown bounds stay visible without adding missing IDs", () => {
  const visibility = computeCanvasRenderVisibility({
    transform,
    viewport,
    nodes: [
      { id: "ordinary", bounds: offscreen },
      { id: "pinned", bounds: offscreen },
      { id: "unmeasured" },
      { id: "invalid", bounds: { ...offscreen, width: -1 } },
    ],
    edges: [
      { id: "unknown-edge", bounds: null },
      { id: "overflow-edge", bounds: { ...offscreen, x: 1e308, width: 1e308 } },
      { id: "focused-edge", bounds: offscreen },
    ],
    pinnedNodeIds: new Set(["pinned", "missing"]),
    pinnedEdgeIds: new Set(["focused-edge"]),
  });

  assert.deepEqual(
    [...visibility.visibleNodeIds],
    ["pinned", "unmeasured", "invalid"],
  );
  assert.deepEqual(
    [...visibility.visibleEdgeIds],
    ["unknown-edge", "overflow-edge", "focused-edge"],
  );
});

test("unknown or invalid view geometry keeps the full scene in source order", () => {
  const nodes: CanvasRenderEntry[] = [
    { id: "far-node", bounds: offscreen },
    { id: "other-node" },
  ];
  const edges: CanvasRenderEntry[] = [{ id: "far-edge", bounds: offscreen }];
  const frames: [ViewTransform, ViewportRect | null][] = [
    [transform, null],
    [transform, { ...viewport, width: 0 }],
    [transform, { ...viewport, height: Number.NaN }],
    [{ ...transform, x: Number.POSITIVE_INFINITY }, viewport],
    [{ ...transform, scale: -1 }, viewport],
    [{ ...transform, scale: 0 }, viewport],
    [{ ...transform, scale: Number.MIN_VALUE }, viewport],
  ];

  for (const [camera, bounds] of frames) {
    const visibility = computeCanvasRenderVisibility({
      transform: camera,
      viewport: bounds,
      nodes,
      edges,
    });
    assert.deepEqual(
      [...visibility.visibleNodeIds],
      ["far-node", "other-node"],
    );
    assert.deepEqual([...visibility.visibleEdgeIds], ["far-edge"]);
  }
});

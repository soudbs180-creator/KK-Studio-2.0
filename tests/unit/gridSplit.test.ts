import assert from "node:assert/strict";
import test from "node:test";
import { archiveGridSplit } from "../../src/features/image-edit/archiveGridSplit.ts";
import { computeGridSplitCells } from "../../src/features/image-edit/gridSplit.ts";

test("computeGridSplitCells evenly slices a 2x2 sheet with #1..#4 row-major indices and lineage", () => {
  const plan = computeGridSplitCells({
    width: 1024,
    height: 1024,
    rows: 2,
    cols: 2,
    derivedFromAssetId: "asset-sheet-01",
  });

  assert.equal(plan.total, 4);
  assert.equal(plan.cells.length, 4);
  assert.deepEqual(
    plan.cells.map((cell) => ({
      index: cell.index,
      row: cell.row,
      col: cell.col,
      label: cell.label,
      x: cell.crop.x,
      y: cell.crop.y,
      w: cell.crop.width,
      h: cell.crop.height,
      derivedFrom: cell.lineage.derivedFrom,
      derivedFromAssetId: cell.lineage.derivedFromAssetId,
      gridIndex: cell.lineage.gridIndex,
    })),
    [
      {
        index: 1,
        row: 0,
        col: 0,
        label: "#1",
        x: 0,
        y: 0,
        w: 512,
        h: 512,
        derivedFrom: "asset-sheet-01",
        derivedFromAssetId: "asset-sheet-01",
        gridIndex: 1,
      },
      {
        index: 2,
        row: 0,
        col: 1,
        label: "#2",
        x: 512,
        y: 0,
        w: 512,
        h: 512,
        derivedFrom: "asset-sheet-01",
        derivedFromAssetId: "asset-sheet-01",
        gridIndex: 2,
      },
      {
        index: 3,
        row: 1,
        col: 0,
        label: "#3",
        x: 0,
        y: 512,
        w: 512,
        h: 512,
        derivedFrom: "asset-sheet-01",
        derivedFromAssetId: "asset-sheet-01",
        gridIndex: 3,
      },
      {
        index: 4,
        row: 1,
        col: 1,
        label: "#4",
        x: 512,
        y: 512,
        w: 512,
        h: 512,
        derivedFrom: "asset-sheet-01",
        derivedFromAssetId: "asset-sheet-01",
        gridIndex: 4,
      },
    ],
  );
  assert.deepEqual(plan.cells[3].lineage.gridShape, {
    rows: 2,
    cols: 2,
    total: 4,
  });
});

test("computeGridSplitCells trims outer margins and hairline gutters cleanly without cell overlap", () => {
  const plan = computeGridSplitCells({
    width: 100,
    height: 98,
    rows: 2,
    cols: 2,
    outerMarginPx: 4,
    gutterPx: 2,
  });

  assert.deepEqual(
    plan.cells.map((cell) => [
      cell.label,
      cell.crop.x,
      cell.crop.y,
      cell.crop.width,
      cell.crop.height,
    ]),
    [
      ["#1", 4, 4, 45, 44],
      ["#2", 51, 4, 45, 44],
      ["#3", 4, 50, 45, 44],
      ["#4", 51, 50, 45, 44],
    ],
  );
  assert.equal(plan.cells[0].lineage.derivedFrom, undefined);
  assert.equal(plan.cells[0].lineage.derivedFromAssetId, undefined);
});

test("computeGridSplitCells partitions odd dimensions cleanly across a 3x3 grid while keeping asymmetric borders", () => {
  const plan = computeGridSplitCells({
    width: 105,
    height: 103,
    rows: 3,
    cols: 3,
    outerMarginPx: { top: 2, right: 2, bottom: 2, left: 2 },
    gutterPx: { x: 2, y: 1 },
    derivedFromAssetId: "  asset-grid-3x3  ",
  });

  // usable width = 105 - 4 - 2*2 = 97 -> column widths [32, 32, 33]
  assert.deepEqual(
    plan.cells.slice(0, 3).map((c) => [c.crop.x, c.crop.width]),
    [
      [2, 32],
      [36, 32],
      [70, 33],
    ],
  );
  // right-most boundary fits inside 105 - margin.right(2) = 103
  assert.equal(plan.cells[2].crop.x + plan.cells[2].crop.width, 103);

  // usable height = 103 - 4 - 2*1 = 97 -> row heights [32, 32, 33]
  assert.deepEqual(
    [plan.cells[0], plan.cells[3], plan.cells[6]].map((c) => [
      c.crop.y,
      c.crop.height,
    ]),
    [
      [2, 32],
      [35, 32],
      [68, 33],
    ],
  );
  assert.equal(plan.cells[8].crop.y + plan.cells[8].crop.height, 101);
  assert.equal(plan.cells[8].label, "#9");
  assert.equal(plan.cells[8].lineage.derivedFrom, "asset-grid-3x3");
});

test("computeGridSplitCells handles 1x1 grids ignoring gutter between absent neighbors and partial option objects", () => {
  const plan = computeGridSplitCells({
    width: 64,
    height: 48,
    rows: 1,
    cols: 1,
    outerMarginPx: { left: 4, bottom: 8 },
    gutterPx: { x: 10, y: 10 },
  });

  assert.equal(plan.total, 1);
  assert.deepEqual(plan.cells[0].crop, {
    x: 4,
    y: 0,
    width: 60,
    height: 40,
    regionIds: ["grid-1"],
  });
});

test("computeGridSplitCells validates invalid parameters and rejects borders exceeding image span", () => {
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 0,
        height: 512,
        rows: 2,
        cols: 2,
      }),
    /width/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 512,
        height: 512,
        rows: 0,
        cols: 2,
      }),
    /rows/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 512,
        height: 512,
        rows: 2,
        cols: 2.5,
      }),
    /cols/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 512,
        height: 512,
        rows: 2,
        cols: 2,
        outerMarginPx: -1,
      }),
    /outerMarginPx/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 512,
        height: 512,
        rows: 2,
        cols: 2,
        gutterPx: -2,
      }),
    /gutterPx/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 100,
        height: 100,
        rows: 2,
        cols: 2,
        outerMarginPx: 50,
      }),
    /可用像素不足/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 512,
        height: 512,
        rows: 9,
        cols: 8,
      }),
    /上限/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        width: 512,
        height: 512,
        rows: 2,
        cols: 2,
        derivedFromAssetId: "   ",
      }),
    /derivedFromAssetId/,
  );
});

test("manual rectangles preserve indices and source lineage, and reject invalid or overlapping crops", () => {
  const source = {
    width: 90,
    height: 60,
    rows: 2,
    cols: 3,
    derivedFromAssetId: "archived-original",
  };
  const crop = { x: 1, y: 2, width: 25, height: 27 };
  const base = computeGridSplitCells(source);
  const changed = computeGridSplitCells({
    ...source,
    adjustments: { 1: crop },
  });
  assert.deepEqual(changed.cells[0].crop, { ...crop, regionIds: ["grid-1"] });
  assert.deepEqual(changed.cells[0].lineage, base.cells[0].lineage);
  assert.deepEqual(changed.cells.slice(1), base.cells.slice(1));
  assert.throws(
    () =>
      computeGridSplitCells({
        ...source,
        adjustments: { 1: { ...crop, x: -1 } },
      }),
    /原图内/,
  );
  assert.throws(
    () =>
      computeGridSplitCells({
        ...source,
        adjustments: { 1: { ...crop, width: 30 } },
      }),
    /重叠/,
  );
  assert.throws(
    () => computeGridSplitCells({ ...source, adjustments: { 7: crop } }),
    /编号无效/,
  );
});

test("archiveGridSplit rejects a mismatched original and does not write anything", async () => {
  const read = async () => ({
    assetId: "different-sheet",
    sha256: "unused",
    preview: "data:image/png;base64,AAAA",
    mime: "image/png",
    tags: [],
    provenance: { generatedAt: new Date(0).toISOString() },
  });
  const write = async () => assert.fail("must not archive unrelated crops");
  await assert.rejects(
    archiveGridSplit({ read, write }, "expected-sheet", { rows: 2 }),
    /身份不符/,
  );
});

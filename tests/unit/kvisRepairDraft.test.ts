import assert from "node:assert/strict";
import test from "node:test";
import {
  visualRepairForImage,
  buildVisualRepairDraft,
} from "../../src/features/image-edit/visualRepairDraft.ts";

const assetId = "asset-aaaaaaaaaaaaaaaaaaaaaaaa";
const image = {
  id: "candidate",
  kind: "image" as const,
  title: "候选",
  description: "",
  assetId,
};
const finding = {
  id: "review-pin",
  sourceTaskId: "task-1",
  assetId,
  status: "open" as const,
  content: "只调整按钮局部",
  assignee: "reviewer" as const,
  regionLabel: "组件",
  createdAt: 1,
  reviewTaskId: "kvis-repair-report",
  region: { x: 0.25, y: 0.5, width: 0.25, height: 0.25 },
};

test("a bound visual review finding becomes an editable mask without changing the original", () => {
  const repair = visualRepairForImage(image, [finding]);
  assert.equal(repair, finding);
  const draft = buildVisualRepairDraft(image, repair!, 8, 8);
  assert.deepEqual(draft?.regions[0].runs, [
    [4, 2, 4],
    [5, 2, 4],
  ]);
  assert.equal(draft?.regions[0].instruction, finding.content);
  assert.equal(
    visualRepairForImage({ ...image, assetId: "different" }, [finding]),
    undefined,
  );
  assert.equal(
    visualRepairForImage({ ...image, imageEditDraft: draft }, [finding]),
    undefined,
  );
  assert.equal(
    visualRepairForImage(image, [finding, { ...finding, id: "other" }]),
    undefined,
  );
});

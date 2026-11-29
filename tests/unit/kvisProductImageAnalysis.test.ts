import assert from "node:assert/strict";
import test from "node:test";
import { parseProductImageAnalysis } from "../../src/app/appProductImageAnalysis.ts";

const assetId = "asset-000000000000000000000001";
const draft = {
  name: "便携音箱",
  category: null,
  outline: null,
  aspectRatioRange: null,
  material: null,
  color: null,
  components: [{ name: "调节旋钮", exactCount: 1, relativePosition: "顶面" }],
  unverified: ["背面接口"],
};

test("product image analysis binds the original and keeps unknown details unresolved", () => {
  assert.deepEqual(parseProductImageAnalysis(JSON.stringify(draft), assetId), {
    ...draft,
    assetId,
  });
});

test("product image analysis rejects invalid, empty and misdirected responses", () => {
  for (const raw of [
    "invalid",
    JSON.stringify({ ...draft, name: null, components: [] }),
    JSON.stringify({ ...draft, aspectRatioRange: [1.9, 1.7] }),
    JSON.stringify({ ...draft, assetId: "asset-000000000000000000000002" }),
    JSON.stringify({
      ...draft,
      components: [{ ...draft.components[0], exactCount: 0 }],
    }),
  ]) {
    assert.throws(() => parseProductImageAnalysis(raw, assetId));
  }
});

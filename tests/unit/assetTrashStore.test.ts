import assert from "node:assert/strict";
import test from "node:test";
import {
  permanentlyRemoveFromTrash,
  readAssetTrash,
  restoreAssetFromTrash,
  softDeleteAssetToTrash,
  writeAssetTrash,
} from "../../src/runtime/assetTrashStore.ts";
import { BROWSER_STORAGE_KEYS } from "../../src/runtime/storage-contract.ts";
import type { Asset } from "../../src/domain/assets.ts";

const memory = new Map<string, string>();
const storage = {
  getItem(key: string) {
    return memory.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    memory.set(key, value);
  },
  removeItem(key: string) {
    memory.delete(key);
  },
};
Object.defineProperty(globalThis, "localStorage", {
  value: storage,
  configurable: true,
});

const asset = {
  id: "asset-1",
  name: "测试.png",
  type: "image",
  tag: "",
  createdAt: "2026-11-30T00:00:00.000Z",
} as Asset;

test("asset trash store soft-deletes, restores, and refuses corrupt payloads", () => {
  memory.clear();
  writeAssetTrash([]);
  assert.deepEqual(readAssetTrash(), []);
  const trashed = softDeleteAssetToTrash(asset);
  assert.equal(trashed.length, 1);
  assert.equal(trashed[0]?.id, asset.id);
  assert.ok(trashed[0]?.trashedAt);
  assert.equal(
    localStorage.getItem(BROWSER_STORAGE_KEYS.assetTrash)?.includes(asset.id),
    true,
  );
  const restored = restoreAssetFromTrash(asset.id);
  assert.equal(restored.records.length, 0);
  assert.equal(restored.restored?.name, asset.name);
  softDeleteAssetToTrash(asset);
  assert.equal(permanentlyRemoveFromTrash(asset.id).length, 0);
  memory.set(BROWSER_STORAGE_KEYS.assetTrash, "{not-json");
  assert.deepEqual(readAssetTrash(), []);
});

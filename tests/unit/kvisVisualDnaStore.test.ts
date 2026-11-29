import assert from "node:assert/strict";
import test from "node:test";
import { createInitialVisualDnaProfile } from "../../packages/creation-contracts/index.ts";
import {
  VISUAL_DNA_STORAGE_KEY,
  createVisualDnaStore,
} from "../../src/features/memory/visualDnaStore.ts";
import { MemoryConflictError } from "../../src/features/memory/storage.ts";

function fixture(initial: string | null = null) {
  let raw = initial;
  const driver = {
    read: async () => raw,
    write: async (data: string, expected: string | null) => {
      if (expected !== raw) throw new MemoryConflictError();
      raw = data;
    },
  };
  return { driver, stored: () => raw, store: createVisualDnaStore(driver) };
}

test("visual DNA initializes once, updates against the exact revision, and rolls back", async () => {
  const { driver, store } = fixture();
  const other = createVisualDnaStore(driver);
  assert.equal(await store.read(), null);
  const [first, reopened] = await Promise.all([
    store.initialize(),
    other.initialize(),
  ]);
  assert.deepEqual(first, reopened);
  const preference = first.rules.find((rule) => rule.scope === "user_global")!;
  const updated = await store.updateRules(first.revision, (rules) =>
    rules.map((rule) =>
      rule.id === preference.id
        ? { ...rule, enabled: false, version: rule.version + 1 }
        : rule,
    ),
  );
  assert.equal(updated.revision, first.revision + 1);
  await assert.rejects(
    other.updateRules(first.revision, (rules) => rules),
    MemoryConflictError,
  );
  const rolledBack = await other.rollback(updated.revision, first.revision);
  assert.deepEqual(rolledBack.rules, first.rules);
  assert.equal(rolledBack.revision, updated.revision + 1);
});

test("visual DNA preserves corrupt bytes and rejects transient or changed built-in rules", async () => {
  const bad = fixture('{"schemaVersion":99}');
  await assert.rejects(bad.store.initialize(), /视觉基因档案格式无效/);
  assert.equal(bad.stored(), '{"schemaVersion":99}');
  const { store, stored } = fixture(
    JSON.stringify(createInitialVisualDnaProfile()),
  );
  const original = stored();
  const profile = (await store.read())!;
  await assert.rejects(
    store.updateRules(profile.revision, (rules) =>
      rules.filter((rule) => rule.scope !== "system_safety"),
    ),
    /系统视觉规则只读/,
  );
  await assert.rejects(
    store.updateRules(profile.revision, (rules) => [
      ...rules,
      {
        ...rules.find((rule) => rule.scope === "user_global")!,
        id: "temporary",
        scope: "task_ephemeral",
      },
    ]),
    /临时规则/,
  );
  assert.equal(stored(), original);
});

test("visual DNA default driver falls back to browser localStorage CAS outside Tauri", async () => {
  const map = new Map<string, string>();
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    },
  });
  try {
    const store = createVisualDnaStore();
    const created = await store.initialize();
    assert.ok(map.has(VISUAL_DNA_STORAGE_KEY));
    const reloaded = await store.read();
    assert.equal(reloaded?.revision, created.revision);
  } finally {
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

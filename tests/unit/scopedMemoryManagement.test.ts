import test from "node:test";
import assert from "node:assert/strict";
import {
  KkMemoryStore,
  InMemoryMemoryDriver,
  TauriMemoryDriver,
  emptyStoreV2,
} from "../../src/features/memory/kkMemoryStore.ts";
import { MemoryService } from "../../src/features/memory/memoryService.ts";

function fixture() {
  const store = new KkMemoryStore({ driver: new InMemoryMemoryDriver() });
  const service = new MemoryService({
    storage: store.asMemoryStorage(),
    storageForNamespace: (namespace) => store.asMemoryStorage(namespace),
    settings: { read: () => ({ enabled: true }), write: () => {} },
    queryScoped: (options) => store.queryCascading(options),
  });
  return { store, service };
}

test("production memory management extracts and deletes only the selected namespace", async () => {
  const { service } = fixture();
  await service.saveCodexExtraction(
    "记忆：用户喜欢黑色背景",
    undefined,
    0,
    () => true,
    "project:p1",
  );
  await service.saveCodexExtraction(
    "记忆：用户喜欢黑色文字",
    undefined,
    0,
    () => true,
    "session:s1",
  );
  assert.equal((await service.load()).records.length, 0);
  const project = await service.load("project:p1");
  assert.equal(project.records.length, 1);
  assert.equal((await service.load("project:p2")).records.length, 0);
  await service.deleteRecord(project.records[0].id, "project:p1");
  const [deleted] = (await service.load("project:p1")).records;
  assert.equal(deleted.id, project.records[0].id);
  assert.ok(deleted.deletedAt);
  assert.equal(deleted.active, false);
  assert.equal((await service.load("session:s1")).records.length, 1);
  assert.equal(
    await service.saveCodexExtraction(
      "记忆：旧提炼结果",
      undefined,
      0,
      () => true,
      "session:s1",
    ),
    0,
  );
  assert.match(
    await service.buildInjection("黑色", { projectId: "p1", sessionId: "s1" }),
    /黑色文字/,
  );
  assert.doesNotMatch(
    await service.buildInjection("黑色", { projectId: "p1", sessionId: "s1" }),
    /黑色背景/,
  );
  await service.clearAll("session:s1");
  assert.equal(await service.buildInjection("黑色", { sessionId: "s1" }), "");
});

test("editing preserves receipt provenance and summaries exclude deleted records", async () => {
  const { service } = fixture();
  const origin = {
    sourceThreadId: "thread-1",
    sourceTurnId: "turn-1",
    sourceProjectId: "project-1",
  };
  await service.ingestMessage("以后请用日系插画风格", "user", origin);
  const [original] = (await service.load()).records;
  assert.equal(original.provenance, "turn_receipt");
  assert.equal(original.sourceTurnId, origin.sourceTurnId);
  const editedText = "用户偏好水彩插画风格";
  const edited = await service.updateRecord(original.id, editedText);
  assert.equal(edited.records[0].sourceProjectId, origin.sourceProjectId);
  assert.equal(edited.records[0].sourceThreadId, origin.sourceThreadId);
  assert.equal(edited.records[0].sourceTurnId, origin.sourceTurnId);
  assert.equal(edited.records[0].provenance, "turn_receipt");
  assert.notEqual(edited.records[0].fingerprint, original.fingerprint);
  await assert.rejects(() =>
    service.updateRecord(
      original.id,
      "过期的编辑",
      "global",
      original.fingerprint,
    ),
  );
  await assert.rejects(() => service.updateRecord(original.id, "  "));
  await service.ingestMessage("以后请用日系插画风格", "user", origin);
  assert.equal(
    (await service.load()).records.length,
    1,
    "receipt replay must preserve the edit",
  );
  assert.deepEqual(await service.readSummary("水彩插画"), [
    { id: original.id, memoryType: original.memoryType, content: editedText },
  ]);
  await service.deleteRecord(original.id);
  assert.deepEqual(await service.readSummary("水彩插画"), []);
  assert.equal(await service.saveCodexExtraction(`记忆：${editedText}`), 0);
  await service.restoreRecord(original.id);
  assert.equal((await service.readSummary("水彩插画"))[0]?.id, original.id);
  service.setEnabled(false);
});

test("deleting and restoring an inactive legacy record keeps it out of summaries", async () => {
  const { service, store } = fixture();
  const record = await store.addRecord({
    content: "用户偏好水彩插画风格",
    memoryType: "user_preference",
    confidence: 0.9,
    fingerprint: "inactive-legacy",
    source: "manual_user",
    provenance: "legacy",
    active: false,
  });
  await service.deleteRecord(record.id);
  const restored = await service.restoreRecord(record.id);
  assert.equal(restored.records[0].active, false);
  assert.equal(restored.records[0].deletedAt, undefined);
  assert.deepEqual(await service.readSummary("水彩插画风格"), []);
});

test("scoped reset keeps global data and an unsupported scope never falls back to global", async () => {
  const { store, service } = fixture();
  await service.saveCodexExtraction("记忆：全局偏好", undefined);
  await service.saveCodexExtraction(
    "记忆：项目偏好",
    undefined,
    0,
    () => true,
    "project:p1",
  );
  await service.resetIdentity("project:p1");
  assert.equal((await service.load("project:p1")).records.length, 0);
  assert.equal((await service.load()).records.length, 1);
  await assert.rejects(() => service.load("project:"), /无效/);
  const legacy = new MemoryService({ storage: store.asMemoryStorage() });
  await assert.rejects(() => legacy.load("project:p1"), /作用域/);
});

test("Desktop scoped identity reset delegates to the native backup command instead of a normal write", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const calls: Array<{ command: string; namespace: string }> = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      __TAURI_INTERNALS__: {
        invoke: async (command: string, args: { namespace: string }) => {
          calls.push({ command, namespace: args.namespace });
          if (command === "memory_read_scoped")
            return JSON.stringify(emptyStoreV2(args.namespace));
          return undefined;
        },
      },
    },
  });
  const store = new KkMemoryStore({ driver: new TauriMemoryDriver() });
  const service = new MemoryService({
    storage: store.asMemoryStorage(),
    storageForNamespace: (ns) => store.asMemoryStorage(ns),
  });
  await service.resetIdentity("project:p1");
  assert.deepEqual(calls, [
    { command: "memory_reset_scoped", namespace: "project:p1" },
    { command: "memory_read_scoped", namespace: "project:p1" },
  ]);
});

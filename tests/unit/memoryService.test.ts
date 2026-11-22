import assert from "node:assert/strict";
import test from "node:test";
import { MemoryService } from "../../src/features/memory/memoryService.ts";
import {
  MemoryConflictError,
  type MemoryStorage,
} from "../../src/features/memory/storage.ts";
import {
  type MemorySettings,
  type MemoryStoreFile,
  MEMORY_STORE_VERSION,
} from "../../src/features/memory/types.ts";

class FakeSettings {
  enabled = false;
  read(): MemorySettings {
    return { enabled: this.enabled };
  }
  write(settings: MemorySettings): void {
    this.enabled = settings.enabled;
  }
}

class FakeStorage implements MemoryStorage {
  store: MemoryStoreFile = {
    version: MEMORY_STORE_VERSION,
    namespace: "",
    records: [],
  };
  failures: Array<"read" | "write"> = [];
  readDelayMs = 0;
  modeValue: Awaited<ReturnType<MemoryStorage["mode"]>> = "shared";
  async mode(): ReturnType<MemoryStorage["mode"]> {
    return this.modeValue;
  }

  async read(): Promise<MemoryStoreFile> {
    if (this.failures.includes("read")) throw new Error("read failed");
    const snapshot = structuredClone(this.store);
    if (this.readDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.readDelayMs));
    }
    return snapshot;
  }
  async write(
    store: MemoryStoreFile,
    expected: MemoryStoreFile,
  ): Promise<MemoryStoreFile> {
    if (this.failures.includes("write")) throw new Error("write failed");
    if (JSON.stringify(this.store) !== JSON.stringify(expected)) {
      throw new MemoryConflictError();
    }
    this.store = structuredClone(store);
    return structuredClone(store);
  }
  async resetIdentity(): Promise<MemoryStoreFile> {
    this.store = { version: MEMORY_STORE_VERSION, namespace: "", records: [] };
    return structuredClone(this.store);
  }
  async authorizeSharedDirectory(): Promise<boolean> {
    return true;
  }
  async leaveSharedDirectory(): Promise<void> {
    this.modeValue = "isolated";
  }
  async statusText(): Promise<string> {
    return "fake-shared";
  }
}

function pauseNextRead(storage: FakeStorage) {
  const read = storage.read.bind(storage);
  let resume!: () => void;
  let markStarted!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  storage.read = async () => {
    storage.read = read;
    const store = await read();
    markStarted();
    await gate;
    return store;
  };
  return { started, resume };
}

function createService() {
  const storage = new FakeStorage();
  const settings = new FakeSettings();
  const service = new MemoryService({ storage, settings });
  return { service, storage, settings };
}

test("disabled by default and does not ingest when off", async () => {
  const { service, storage } = createService();
  assert.equal(service.isEnabled(), false);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  assert.equal(storage.store.records.length, 0);
});

test("ingestMessage stores record when enabled (shared, no namespace)", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  assert.equal(storage.store.records.length, 1);
  assert.equal(storage.store.namespace ?? "", "");
  assert.equal(storage.store.records[0].content, "以后请用日系插画风格");
  assert.equal(storage.store.records[0].source, "auto_rule");
});

test("browser shared read-only mode does not auto-write", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  storage.modeValue = "shared-readonly";
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  assert.equal(storage.store.records.length, 0);
  await service.leaveSharedDirectory();
  assert.equal(await service.storageMode(), "isolated");
});

test("ingestMessage deduplicates identical content by fingerprint", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  await service.ingestMessage("以后请用日系插画风格！", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  assert.equal(storage.store.records.length, 1);
});

test("parallel user messages preserve both memory records", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  storage.readDelayMs = 10;
  await Promise.all([
    service.ingestMessage("以后请用日系插画风格", "user", {
      sourceThreadId: "fixture-thread",
      sourceTurnId: crypto.randomUUID(),
    }),
    service.ingestMessage("以后请用暖色调", "user", {
      sourceThreadId: "fixture-thread",
      sourceTurnId: crypto.randomUUID(),
    }),
  ]);
  assert.deepEqual(
    storage.store.records.map((record) => record.content),
    ["以后请用日系插画风格", "以后请用暖色调"],
  );
});

test("two service instances retry a stale write and preserve both records", async () => {
  const storage = new FakeStorage();
  const settings = new FakeSettings();
  settings.enabled = true;
  const first = new MemoryService({ storage, settings });
  const second = new MemoryService({ storage, settings });
  storage.readDelayMs = 10;
  await Promise.all([
    first.ingestMessage("以后请用日系插画风格", "user", {
      sourceThreadId: "fixture-thread",
      sourceTurnId: crypto.randomUUID(),
    }),
    second.ingestMessage("以后请用暖色调", "user", {
      sourceThreadId: "fixture-thread",
      sourceTurnId: crypto.randomUUID(),
    }),
  ]);
  assert.deepEqual(
    new Set(storage.store.records.map((record) => record.content)),
    new Set(["以后请用日系插画风格", "以后请用暖色调"]),
  );
});

test("ingestMessage failure is silent", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  storage.failures.push("read");
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  assert.equal(storage.store.records.length, 0);
});

test("buildInjection returns empty when disabled", async () => {
  const { service } = createService();
  const block = await service.buildInjection("生成日系海报");
  assert.equal(block, "");
});

test("buildInjection returns memory block when enabled and matched", async () => {
  const { service } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  const block = await service.buildInjection("帮我生成日系插画风格的海报");
  assert.ok(block.includes("[长期记忆]"));
  assert.ok(block.includes("日系插画风格"));
});

test("buildInjection returns empty when no match", async () => {
  const { service } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  const block = await service.buildInjection("量子计算相关");
  assert.equal(block, "");
});

test("saveCodexExtraction parses 记忆： lines and deduplicates", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  const added = await service.saveCodexExtraction(
    "记忆：用户偏好日系插画风格\n记忆：用户常用 4:5 竖版\n其他文字",
  );
  assert.equal(added, 2);
  assert.equal(storage.store.records.length, 2);
  assert.ok(storage.store.records.every((r) => r.source === "manual_codex"));
  const again = await service.saveCodexExtraction("记忆：用户偏好日系插画风格");
  assert.equal(again, 0);
});

test("saveCodexExtraction ignores malformed lines", async () => {
  const { service } = createService();
  service.setEnabled(true);
  const added = await service.saveCodexExtraction("没有标记的行\n记忆：好的");
  assert.equal(added, 0);
});

test("saveCodexExtraction skips oversized lines without losing valid ones", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  const added = await service.saveCodexExtraction(
    `记忆：${"长".repeat(201)}\n记忆：用户偏好日系插画风格`,
  );
  assert.equal(added, 1);
  assert.equal(storage.store.records[0].content, "用户偏好日系插画风格");
});

test("deleteRecord retains an inactive record until restored", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  service.setEnabled(false);
  const id = storage.store.records[0].id;
  const store = await service.deleteRecord(id);
  assert.equal(store.records.length, 1);
  assert.equal(store.records[0].active, false);
  assert.ok(store.records[0].deletedAt);
  const restored = await service.restoreRecord(id);
  assert.equal(restored.records[0].id, id);
  assert.equal(restored.records[0].active, true);
  assert.equal(restored.records[0].deletedAt, undefined);
});

test("clearAll empties records and keeps store shape", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  service.setEnabled(false);
  const store = await service.clearAll();
  assert.equal(store.records.length, 0);
  assert.equal(storage.store.records.length, 0);
});

test("storageMode and storageStatus expose sharing state", async () => {
  const { service } = createService();
  assert.equal(await service.storageMode(), "shared");
  assert.equal(await service.storageStatus(), "fake-shared");
  assert.equal(await service.authorizeSharedDirectory(), true);
});

test("resetIdentity returns empty store", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  assert.equal(storage.store.records.length, 1);
  service.setEnabled(false);
  const store = await service.resetIdentity();
  assert.equal(store.records.length, 0);
  assert.equal(store.namespace, "");
});

test("default memory preference reports a failed disable and retains the actual enabled state", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  let raw = JSON.stringify({ enabled: true });
  let blocked = true;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: () => raw,
        setItem: (_key: string, value: string) => {
          if (blocked) throw new Error("fixture storage failure");
          raw = value;
        },
      },
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const storage = new FakeStorage();
  const service = new MemoryService({ storage });
  assert.throws(() => service.setEnabled(false), /fixture storage failure/);
  assert.equal(service.isEnabled(), true);
  blocked = false;
  service.setEnabled(false);
  assert.equal(service.isEnabled(), false);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  assert.equal(storage.store.records.length, 0);
});

test("buildInjection does not inject after disabling during a pending read", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  const read = pauseNextRead(storage);
  const injection = service.buildInjection("帮我生成日系插画风格的海报");
  await read.started;
  service.setEnabled(false);
  read.resume();
  assert.equal(await injection, "");
  assert.equal(storage.store.records.length, 1);
});

test("saveCodexExtraction does not save after disabling while queued", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  const read = pauseNextRead(storage);
  const clear = service.clearAll();
  await read.started;
  const extraction = service.saveCodexExtraction("记忆：用户偏好日系插画风格");
  service.setEnabled(false);
  read.resume();
  await clear;
  assert.equal(await extraction, 0);
  assert.deepEqual(storage.store.records, []);
});

test("saveCodexExtraction does not save after disabling during a pending read", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  const read = pauseNextRead(storage);
  const extraction = service.saveCodexExtraction("记忆：用户偏好日系插画风格");
  await read.started;
  service.setEnabled(false);
  read.resume();
  assert.equal(await extraction, 0);
  assert.deepEqual(storage.store.records, []);
});

test("ingestMessage does not save after disabling during a pending read", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  const read = pauseNextRead(storage);
  const ingestion = service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  await read.started;
  service.setEnabled(false);
  read.resume();
  await ingestion;
  assert.deepEqual(storage.store.records, []);
});

for (const mutation of ["clearAll", "resetIdentity", "deleteRecord"] as const) {
  test("late extraction cannot refill memory after " + mutation, async () => {
    const { service, storage } = createService();
    service.setEnabled(true);
    await service.ingestMessage("以后请用日系插画风格", "user", {
      sourceThreadId: "fixture-thread",
      sourceTurnId: crypto.randomUUID(),
    });
    const id = storage.store.records[0].id;
    if (mutation === "deleteRecord") await service.deleteRecord(id);
    else await service[mutation]();
    assert.equal(
      await service.saveCodexExtraction(
        "记忆：用户偏好日系插画风格",
        "old-thread",
        0,
      ),
      0,
    );
    assert.deepEqual(
      storage.store.records.filter((record) => record.active),
      [],
    );
    assert.equal(
      await service.saveCodexExtraction("记忆：用户偏好暖色调", "new-thread"),
      1,
    );
  });
}

test("failed clear preserves memory and does not invalidate a pending extraction", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  await service.ingestMessage("以后请用日系插画风格", "user", {
    sourceThreadId: "fixture-thread",
    sourceTurnId: crypto.randomUUID(),
  });
  storage.failures.push("write");
  await assert.rejects(() => service.clearAll(), /write failed/);
  storage.failures = [];
  assert.equal(
    await service.saveCodexExtraction(
      "记忆：用户偏好暖色调",
      "pending-thread",
      0,
    ),
    1,
  );
  assert.equal(storage.store.records.length, 2);
});

test("queued extraction is discarded after clearing while the clear read waits", async () => {
  const { service, storage } = createService();
  service.setEnabled(true);
  const read = pauseNextRead(storage);
  const clear = service.clearAll();
  await read.started;
  const extraction = service.saveCodexExtraction(
    "记忆：用户偏好日系插画风格",
    "pending-thread",
    0,
  );
  read.resume();
  await clear;
  assert.equal(await extraction, 0);
  assert.deepEqual(storage.store.records, []);
});

test("scoped injection forwards captured project/chat and discards results after reset", async () => {
  const storage = new FakeStorage();
  const settings = new FakeSettings();
  settings.enabled = true;
  let resolveQuery!: (records: never[]) => void;
  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  let query: unknown;
  const service = new MemoryService({
    storage,
    settings,
    queryScoped: (options) => {
      query = options;
      markStarted();
      return new Promise((resolve) => {
        resolveQuery = resolve;
      });
    },
  });
  const injection = service.buildInjection("海报", {
    projectId: "p1",
    sessionId: "p1/c1",
  });
  await started;
  assert.deepEqual(query, {
    query: "海报",
    projectId: "p1",
    sessionId: "p1/c1",
  });
  await service.clearAll();
  resolveQuery([]);
  assert.equal(await injection, "");
});

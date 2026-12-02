import assert from "node:assert/strict";
import test from "node:test";
import {
  createProviderKeyPool,
  pickPoolCredential,
} from "../../src/features/ai-gateway/providerKeyPool.ts";
import {
  readProviderKeyPool,
  readProviderKeyPoolStore,
  removeProviderKeyPool,
  upsertProviderKeyPool,
  writeProviderKeyPoolStore,
} from "../../src/features/ai-gateway/providerKeyPoolStore.ts";
import { selectCredentialKey } from "../../src/features/ai-gateway/providerPoolRouting.ts";

const syntheticPlaintext = ["sk", "proj", "x".repeat(48)].join("-");

function memoryStorage(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    dump: () => data,
  };
}

test("key pools persist credential refs only and round-trip by connection", () => {
  const storage = memoryStorage();
  const pool = createProviderKeyPool({
    connectionId: "conn-relay-1",
    credentialRefs: ["ref-one", "conn.primary", "provider-4f91ab82d3e905c7"],
  });
  assert.equal(upsertProviderKeyPool(pool, storage), true);
  assert.deepEqual(
    readProviderKeyPool("conn-relay-1", storage)?.keys.map(
      (key) => key.credentialRef,
    ),
    ["ref-one", "conn.primary", "provider-4f91ab82d3e905c7"],
  );
  assert.equal(removeProviderKeyPool("conn-relay-1", storage), true);
  assert.equal(readProviderKeyPool("conn-relay-1", storage), null);
  assert.doesNotMatch(JSON.stringify(storage.dump()), /sk-|api_key/i);
});

test("key pool construction and selection reject plaintext references", () => {
  const connectionId = "conn-relay-1";
  const safeError = (error: unknown) =>
    error instanceof Error &&
    /credential reference/i.test(error.message) &&
    !error.message.includes(syntheticPlaintext);
  assert.throws(
    () =>
      createProviderKeyPool({
        connectionId,
        credentialRefs: [syntheticPlaintext],
      }),
    safeError,
  );
  const pool = createProviderKeyPool({
    connectionId,
    credentialRefs: ["ref-one"],
  });
  const keys = [{ ...pool.keys[0]!, credentialRef: syntheticPlaintext }];
  assert.throws(
    () => pickPoolCredential({ ...pool, keys }, { nowMs: 1 }),
    safeError,
  );
  assert.throws(() => selectCredentialKey({ keys, nowMs: 1 }), safeError);
});

test("key pool persistence rejects a plaintext reference before writing", () => {
  const storage = memoryStorage();
  const pool = createProviderKeyPool({
    connectionId: "conn-relay-1",
    credentialRefs: ["ref-one"],
  });
  assert.equal(upsertProviderKeyPool(pool, storage), true);
  const before = { ...storage.dump() };
  const invalid = {
    ...pool,
    keys: [{ ...pool.keys[0]!, credentialRef: syntheticPlaintext }],
  };
  assert.equal(
    writeProviderKeyPoolStore({ version: 1, pools: [invalid] }, storage),
    false,
  );
  assert.equal(upsertProviderKeyPool(invalid, storage), false);
  assert.deepEqual(storage.dump(), before);
});

test("malformed stored key pool references fail closed without rewriting storage", () => {
  const pool = createProviderKeyPool({
    connectionId: "conn-relay-1",
    credentialRefs: ["ref-one"],
  });
  const storage = memoryStorage();
  assert.equal(upsertProviderKeyPool(pool, storage), true);
  const key = Object.keys(storage.dump())[0]!;
  for (const credentialRef of [syntheticPlaintext, "refs/invalid"]) {
    const invalid = { ...pool, keys: [{ ...pool.keys[0]!, credentialRef }] };
    const raw = JSON.stringify({ version: 1, pools: [invalid] });
    const stored = memoryStorage({ [key]: raw });
    assert.equal(readProviderKeyPoolStore(stored).pools.length, 0);
    assert.equal(stored.getItem(key) === raw, true);
  }
});

test("upsert and remove preserve the whole store when a legacy pool is malformed", () => {
  const valid = createProviderKeyPool({
    connectionId: "conn-relay-1",
    credentialRefs: ["ref-one"],
  });
  const newPool = createProviderKeyPool({
    connectionId: "conn-relay-2",
    credentialRefs: ["ref-two"],
  });
  const initial = memoryStorage();
  assert.equal(upsertProviderKeyPool(valid, initial), true);
  const key = Object.keys(initial.dump())[0]!;
  const legacy = {
    ...valid,
    connectionId: "conn-legacy",
    keys: [{ ...valid.keys[0]!, credentialRef: syntheticPlaintext }],
  };
  const raw = JSON.stringify({ version: 1, pools: [valid, legacy] });
  const onUpsert = memoryStorage({ [key]: raw });
  const onRemove = memoryStorage({ [key]: raw });

  assert.deepEqual(
    [
      upsertProviderKeyPool(newPool, onUpsert),
      removeProviderKeyPool(valid.connectionId, onRemove),
    ],
    [false, false],
  );
  assert.equal(onUpsert.getItem(key) === raw, true);
  assert.equal(onRemove.getItem(key) === raw, true);
});

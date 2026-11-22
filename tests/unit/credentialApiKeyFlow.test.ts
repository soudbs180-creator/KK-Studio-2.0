import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_LOCAL_CONNECTION } from "../../src/domain/providerConnections.ts";
import {
  isMissingCredentialError,
  resumeAfterCredential,
  type CredentialResumePorts,
} from "../../src/features/providers/credentialResume.ts";
import {
  commitCredentialKey,
  probeCredentialKey,
  restoreCredentialKey,
  type CredentialVaultPorts,
} from "../../src/features/providers/credentialRequestFlow.ts";

const CONNECTION = {
  ...DEFAULT_LOCAL_CONNECTION,
  id: "conn-1",
  provider: "Example",
  kind: "user_byok" as const,
  displayName: "示例模型",
  baseUrl: "https://api.example.com/v1",
  credentialRef: "cred-1",
  model: "model-1",
};

function missingKeyError(): Error {
  return Object.assign(new Error("选择的连接缺少密钥，请配置后重试。"), {
    configure: true,
    missingCredential: CONNECTION,
  });
}

function resumePorts(
  status: "provided" | "cancelled",
  seen: unknown[] = [],
): CredentialResumePorts {
  return {
    requestCredential: async (connection) => {
      seen.push(connection);
      return { status };
    },
  };
}

function vault(
  outcome: { ok: boolean; modelCount: number; code?: string },
  log: string[] = [],
) {
  const state = { key: "original-key", tests: 0, writes: 0, clears: 0 };
  const ports: CredentialVaultPorts = {
    readKey: async () => state.key,
    writeKey: async (_baseUrl, key) => {
      state.key = key;
      state.writes++;
      // Never log the secret itself.
      log.push(`write:${key.length}`);
    },
    clearKey: async () => {
      state.key = "";
      state.clears++;
      log.push("clear");
    },
    testConnection: async () => {
      state.tests++;
      return outcome;
    },
  };
  return { state, ports, log };
}

test("a suspended model operation continues exactly once after the dialog provides a key", async () => {
  let attempts = 0;
  async function submit(): Promise<string> {
    attempts++;
    if (attempts === 1) throw missingKeyError();
    return "task-42";
  }
  async function run(): Promise<string> {
    try {
      return await submit();
    } catch (error) {
      const outcome = await resumeAfterCredential(
        error,
        submit,
        resumePorts("provided"),
      );
      return outcome.resumed ? outcome.value : "blocked";
    }
  }
  assert.equal(await run(), "task-42");
  assert.equal(attempts, 2);
});

test("cancelled or timed-out dialogs never replay the operation", async () => {
  let replayed = false;
  const outcome = await resumeAfterCredential(
    missingKeyError(),
    async () => {
      replayed = true;
      return "unexpected";
    },
    resumePorts("cancelled"),
  );
  assert.deepEqual(outcome, { resumed: false });
  assert.equal(replayed, false);
});

test("unrelated errors never open the key dialog", async () => {
  let requested = false;
  const outcome = await resumeAfterCredential(
    new Error("boom"),
    async () => "x",
    {
      requestCredential: async () => {
        requested = true;
        return { status: "provided" };
      },
    },
  );
  assert.deepEqual(outcome, { resumed: false });
  assert.equal(requested, false);
  assert.equal(isMissingCredentialError(new Error("boom")), false);
  assert.equal(
    isMissingCredentialError(
      Object.assign(new Error("x"), { missingCredential: { id: "a" } }),
    ),
    false,
  );
  assert.equal(isMissingCredentialError(missingKeyError()), true);
});

test("a replay that fails again surfaces its error instead of looping", async () => {
  await assert.rejects(
    () =>
      resumeAfterCredential(
        missingKeyError(),
        async () => {
          throw new Error("replay failed");
        },
        resumePorts("provided"),
      ),
    /replay failed/,
  );
});

test("the dialog request carries only key-free connection metadata", async () => {
  const seen: unknown[] = [];
  const outcome = await resumeAfterCredential(
    missingKeyError(),
    async () => ({ taskId: "task-42" }),
    resumePorts("provided", seen),
  );
  assert.deepEqual(outcome, { resumed: true, value: { taskId: "task-42" } });
  assert.deepEqual(seen, [CONNECTION]);
  assert.ok(
    !Object.keys(seen[0] as object).some((key) =>
      /key|secret|token|password/i.test(key),
    ),
  );
});

test("a passing probe keeps the typed key for the explicit save step", async () => {
  const { state, ports } = vault({ ok: true, modelCount: 3 });
  const result = await probeCredentialKey(
    CONNECTION,
    "sk-new-key",
    "original-key",
    ports,
  );
  assert.equal(result.ok, true);
  assert.equal(result.modelCount, 3);
  assert.match(result.message, /已获取 3 个模型/);
  assert.equal(state.tests, 1);
  assert.equal(state.key, "sk-new-key");
  await commitCredentialKey(CONNECTION, "sk-new-key", ports);
  assert.equal(state.key, "sk-new-key");
  assert.equal(state.writes, 2);
});

test("a failed probe restores the previous key", async () => {
  const { state, ports } = vault({
    ok: false,
    modelCount: 0,
    code: "connection_failed",
  });
  const result = await probeCredentialKey(
    CONNECTION,
    "sk-bad-key",
    "original-key",
    ports,
  );
  assert.equal(result.ok, false);
  assert.equal(state.key, "original-key");
  assert.match(result.message, /连接测试未通过/);
});

test("a failed restore is explicit instead of rejecting the probe", async () => {
  const { ports } = vault({ ok: false, modelCount: 0 });
  ports.clearKey = async () => {
    throw new Error("vault unavailable");
  };
  const result = await probeCredentialKey(CONNECTION, "sk-bad-key", "", ports);
  assert.equal(result.ok, false);
  assert.match(result.message, /原有密钥未能恢复/);
});

test("a throwing probe restores the vault and never echoes upstream text", async () => {
  const fake = "sk-FAKE-UPSTREAM-LEAK-1234567890";
  const { state, ports, log } = vault({ ok: true, modelCount: 0 });
  ports.testConnection = async () => {
    throw new Error(`upstream rejected ${fake}`);
  };
  const result = await probeCredentialKey(CONNECTION, "sk-new-key", "", ports);
  assert.equal(result.ok, false);
  assert.equal(state.key, "");
  assert.equal(state.clears, 1);
  assert.ok(!JSON.stringify({ result, log }).includes(fake));
});

test("a fake key never enters event, log, MCP, or localStorage channels", async () => {
  const fake = "sk-FAKE-CHANNEL-SCAN-1234567890";
  const eventStream: unknown[] = [
    { type: "kk:credential-request", connectionId: CONNECTION.id },
  ];
  const logs: string[] = [];
  const mcpReturns: unknown[] = [];
  const storage = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  const globalObject = globalThis as typeof globalThis & {
    localStorage?: typeof localStorage;
  };
  const previousStorage = globalObject.localStorage;
  Object.defineProperty(globalObject, "localStorage", {
    configurable: true,
    value: localStorage,
  });
  try {
    const { ports } = vault({ ok: true, modelCount: 2 });
    ports.writeKey = async (_baseUrl, key) => {
      logs.push(`credential_set:length=${key.length}`);
    };
    ports.testConnection = async () => {
      mcpReturns.push({ ok: true, modelCount: 2 });
      return { ok: true, modelCount: 2 };
    };
    localStorage.setItem(
      "provider-config",
      JSON.stringify({ credentialRef: CONNECTION.credentialRef }),
    );
    const result = await probeCredentialKey(CONNECTION, fake, "", ports);
    assert.equal(result.ok, true);
    const channels = JSON.stringify({
      eventStream,
      logs,
      mcpReturns,
      localStorage: localStorage.getItem("provider-config"),
    });
    assert.equal(channels.includes(fake), false);
  } finally {
    if (previousStorage === undefined) delete globalObject.localStorage;
    else globalObject.localStorage = previousStorage;
  }
});

test("an empty key never touches the vault or the network", async () => {
  const { state, ports, log } = vault({ ok: true, modelCount: 0 });
  const result = await probeCredentialKey(
    CONNECTION,
    "   ",
    "original-key",
    ports,
  );
  assert.equal(result.ok, false);
  assert.equal(state.tests, 0);
  assert.equal(state.key, "original-key");
  assert.deepEqual(log, []);
});

test("cancelling restores the old key, or clears a key that never existed", async () => {
  const existing = vault({ ok: true, modelCount: 0 });
  await restoreCredentialKey(CONNECTION, "original-key", existing.ports);
  assert.equal(existing.state.key, "original-key");

  const fresh = vault({ ok: true, modelCount: 0 });
  fresh.state.key = "typed-but-cancelled";
  await restoreCredentialKey(CONNECTION, "", fresh.ports);
  assert.equal(fresh.state.key, "");
  assert.equal(fresh.state.clears, 1);
});

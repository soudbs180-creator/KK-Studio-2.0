import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
  kernelPluginManifestJsonSchema,
  pluginManifestSchema,
  type KernelPluginManifest,
  type PluginManifest,
} from "../../packages/creation-contracts/index.ts";
import {
  PluginHost,
  type PluginContext,
  type CapabilityExecutionContext,
} from "../../src/features/capabilities/index.ts";
import {
  connectPluginSlots,
  SlotRegistry,
} from "../../src/features/extensions/index.ts";

type Events = { "asset.created": { id: string }; "chat.changed": string };
type Ports = { "storage.own": { read(): string } };
type Context = PluginContext<Events, Ports>;
const capability = (id = "image.test") =>
  capabilityManifestSchema.parse({
    id,
    title: id,
    version: "1.0.0",
    kind: "plugin",
    input: "test.input",
    output: "task.id",
    requires: { permissions: [] },
    adapters: [
      { id: `${id}/local`, kind: "local-algo", priority: 0, compat: "^1.0.0" },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["desktop", "web"],
    card: "docs/features/feat-035-image-mask-editing.md",
    degrade: "Unavailable",
  });
function manifest(
  id = "test.plugin",
  patch: Partial<KernelPluginManifest> = {},
): KernelPluginManifest {
  return kernelPluginManifestSchema.parse({
    id,
    title: id,
    version: "1.0.0",
    kind: "plugin",
    provides: [],
    requires: [],
    events: { publishes: [], subscribes: [] },
    uiSlots: [],
    settingsSchema: { type: "object" },
    mcpTools: [],
    storageNamespace: id,
    ...patch,
  });
}
function host(portVersion = "1.5.0", contractVersion = "1.5.0") {
  return new PluginHost<Events, Ports>({
    ports: {
      "storage.own": {
        version: portVersion,
        value: { read: () => "existing-storage" },
      },
    },
    events: {
      "asset.created": z.object({ id: z.string() }),
      "chat.changed": z.string(),
    },
    schemas: new Map([
      ["test.input", z.string()],
      ["task.id", z.string().min(1)],
    ]),
    contractVersion,
  });
}
const execution: CapabilityExecutionContext = {
  platform: "web",
  permissions: [],
  modelTraits: [],
  resources: [],
  tasks: { submit: async (_id, task) => task },
};

test("kernel manifest is JSON-compatible, exports all contributions and preserves legacy package schema", () => {
  const input: PluginManifest = manifest();
  assert.equal("kind" in input && input.kind, "plugin");
  assert.equal(kernelPluginManifestJsonSchema().type, "object");
  assert.equal(pluginManifestSchema.safeParse(input).success, false);
  for (const patch of [
    { requires: ["../storage"] },
    { version: "bad" },
    { settingsSchema: { type: 42 } },
    { settingsSchema: { callback: () => undefined } },
    { requires: ["storage.own", "storage.own"] },
    { settingsSchema: { properties: { nested: { type: 42 } } } },
    {
      events: { publishes: ["asset.created", "asset.created"], subscribes: [] },
    },
    {
      mcpTools: [
        {
          name: "test",
          description: "test",
          capabilityId: "image.missing",
          inputSchema: {},
        },
      ],
    },
  ])
    assert.equal(
      kernelPluginManifestSchema.safeParse({ ...input, ...patch }).success,
      false,
    );
});

test("register/unregister project capabilities, MCP, settings and declared existing Ports defensively", async () => {
  const kernel = host();
  let context!: Context;
  let cleaned = 0;
  const declaration = manifest("image.plugin", {
    provides: [capability()],
    requires: ["storage.own"],
    mcpTools: [
      {
        name: "image_test",
        description: "Test image",
        capabilityId: "image.test",
        inputSchema: { type: "string" },
      },
    ],
  });
  const result = await kernel.registerPlugin(declaration, (ctx) => {
    context = ctx;
    assert.equal(ctx.getPort("storage.own").read(), "existing-storage");
    ctx.onCleanup(() => {
      cleaned++;
    });
    return { capabilities: { "image.test": async (input) => `task-${input}` } };
  });
  assert.equal(result.state, "ACTIVE");
  declaration.title = "caller-mutated";
  result.manifest!.title = "consumer-mutated";
  context.manifest.requires.length = 0;
  assert.equal(kernel.list()[0].manifest!.title, "image.plugin");
  assert.equal(context.getPort("storage.own").read(), "existing-storage");
  assert.equal(
    await kernel.runCapability("image.test", "one", execution),
    "task-one",
  );
  assert.equal(
    await kernel.runMcpTool("image_test", "two", execution),
    "task-two",
  );
  await assert.rejects(kernel.runMcpTool("image_test", 2, execution));
  await assert.rejects(
    kernel.registerPlugin(declaration, () => ({})),
    /duplicate/,
  );
  assert.equal(await kernel.unregisterPlugin(declaration.id), true);
  assert.equal(cleaned, 1);
  assert.equal(await kernel.unregisterPlugin(declaration.id), false);
  assert.deepEqual(kernel.list(), []);
  assert.throws(() => context.getPort("storage.own"), /inactive/);
  await assert.rejects(
    kernel.runMcpTool("image_test", "two", execution),
    /unavailable/,
  );
});

test("Port/host contract incompatibility, malformed manifests and unknown events disable only the candidate", async () => {
  for (const [kernel, patch, reason] of [
    [host(), { requires: ["storage.missing"] }, "missing_port"],
    [host("2.0.0"), { requires: ["storage.own"] }, "incompatible_port"],
    [host("1.5.0", "2.0.0"), {}, "incompatible_contract"],
    [host(), { contractRange: "broken" }, "incompatible_contract"],
    [
      host(),
      { events: { publishes: ["unknown.event"], subscribes: [] } },
      "unknown_event",
    ],
  ] as const) {
    let called = false;
    const state = await kernel.registerPlugin(
      { ...manifest(), ...patch },
      () => {
        called = true;
        return {};
      },
    );
    assert.equal(state.state, "DISABLED");
    assert.equal(state.reason, reason);
    assert.equal(called, false);
  }
  const kernel = host();
  assert.equal(
    (await kernel.registerPlugin({ ...manifest(), version: "bad" }, () => ({})))
      .state,
    "DISABLED",
  );
  assert.equal(
    (await kernel.registerPlugin(manifest("healthy.plugin"), () => ({}))).state,
    "ACTIVE",
  );
});

test("typed declared events link plugins; payload mutation and synchronous/async subscriber faults stay isolated", async () => {
  const kernel = host();
  let publisher!: Context;
  const received: string[] = [];
  await kernel.registerPlugin(
    manifest("source.plugin", {
      events: { publishes: ["asset.created"], subscribes: [] },
    }),
    (ctx) => {
      publisher = ctx;
      return {};
    },
  );
  for (const [id, handler] of [
    [
      "sync.plugin",
      () => {
        throw new Error("sync");
      },
    ],
    [
      "async.plugin",
      async () => {
        throw new Error("async");
      },
    ],
    [
      "mutate.plugin",
      (payload: Events["asset.created"]) => {
        payload.id = "mutated";
      },
    ],
    [
      "healthy.plugin",
      (payload: Events["asset.created"]) => {
        received.push(payload.id);
      },
    ],
  ] as const)
    await kernel.registerPlugin(
      manifest(id, {
        events: { publishes: [], subscribes: ["asset.created"] },
      }),
      (ctx) => {
        ctx.subscribe("asset.created", handler);
        return {};
      },
    );
  await publisher.publish("asset.created", { id: "original" });
  await publisher.publish("asset.created", { id: "second" });
  assert.deepEqual(received, ["original", "second"]);
  assert.equal(
    kernel.list().find((item) => item.id === "sync.plugin")!.state,
    "DEGRADED",
  );
  assert.equal(
    kernel.list().find((item) => item.id === "async.plugin")!.state,
    "DEGRADED",
  );
  assert.equal(
    kernel.list().find((item) => item.id === "source.plugin")!.state,
    "ACTIVE",
  );
  assert.throws(
    () => publisher.publish("chat.changed", "undeclared"),
    /undeclared/,
  );
  await assert.rejects(
    kernel.publish("asset.created", {
      id: 2,
    } as unknown as Events["asset.created"]),
  );
  // @ts-expect-error Event payloads are checked for callers, independently of runtime Zod parsing.
  await assert.rejects(kernel.publish("asset.created", "invalid"));
  await kernel.unregisterPlugin("healthy.plugin");
  await publisher.publish("asset.created", { id: "unregistered" });
  assert.equal(received.length, 2);
});

test("repeated subscription disposal cannot remove later listeners from another plugin", async () => {
  const kernel = host();
  let unsubscribe!: () => void;
  let delivered = 0;
  const subscribed = {
    publishes: [],
    subscribes: ["asset.created"],
  } as KernelPluginManifest["events"];
  await kernel.registerPlugin(
    manifest("first.listener", { events: subscribed }),
    (ctx) => {
      unsubscribe = ctx.subscribe("asset.created", () => undefined);
      return {};
    },
  );
  unsubscribe();
  await kernel.registerPlugin(
    manifest("second.listener", { events: subscribed }),
    (ctx) => {
      ctx.subscribe("asset.created", () => {
        delivered++;
      });
      return {};
    },
  );
  await kernel.unregisterPlugin("first.listener");
  await kernel.publish("asset.created", { id: "retained" });
  assert.equal(delivered, 1);
});

test("replacePlugin prepares before swapping, keeps callers stable and drains existing work without redispatch", async () => {
  const kernel = host();
  let oldContext!: Context;
  let oldDisposed = 0;
  const versions: string[] = [];
  const declaration = manifest("replace.plugin", {
    provides: [capability()],
    events: { publishes: ["asset.created"], subscribes: ["asset.created"] },
  });
  let finish!: (value: string) => void;
  await kernel.registerPlugin(declaration, (ctx) => {
    oldContext = ctx;
    ctx.subscribe("asset.created", () => {
      versions.push("old");
    });
    return {
      capabilities: {
        "image.test": () =>
          new Promise<string>((resolve) => {
            finish = resolve;
          }),
      },
      dispose: () => {
        oldDisposed++;
      },
    };
  });
  const running = kernel.runCapability("image.test", "input", execution);
  let ready!: () => void;
  const replacement = kernel.replacePlugin(
    declaration.id,
    { ...declaration, version: "1.1.0" },
    async (ctx) => {
      ctx.subscribe("asset.created", () => {
        versions.push("new");
      });
      await new Promise<void>((resolve) => {
        ready = resolve;
      });
      return { capabilities: { "image.test": async () => "new-task" } };
    },
  );
  await new Promise<void>((resolve) => setImmediate(resolve));
  await kernel.publish("asset.created", { id: "during-init" });
  assert.deepEqual(versions, ["old"]);
  ready();
  assert.equal((await replacement).state, "ACTIVE");
  await kernel.publish("asset.created", { id: "after" });
  assert.deepEqual(versions, ["old", "new"]);
  assert.equal(
    await kernel.runCapability("image.test", "input", execution),
    "new-task",
  );
  finish("old-task");
  assert.equal(await running, "old-task");
  assert.equal(oldDisposed, 1);
  assert.throws(
    () => oldContext.publish("asset.created", { id: "stale" }),
    /inactive/,
  );
});

test("failed replacement cleans partial setup, retains prior instance and does not poison subsequent lifecycle operations", async () => {
  const kernel = host();
  const declaration = manifest("replace.plugin", { provides: [capability()] });
  await kernel.registerPlugin(declaration, () => ({
    capabilities: { "image.test": async () => "old-task" },
  }));
  let cleanup = 0;
  const failed = await kernel.replacePlugin(
    declaration.id,
    declaration,
    (ctx) => {
      ctx.onCleanup(() => {
        cleanup++;
        throw new Error("cleanup fault");
      });
      throw new Error("factory fault");
    },
  );
  assert.equal(failed.state, "DEGRADED");
  assert.equal(cleanup, 1);
  assert.equal(
    await kernel.runCapability("image.test", "input", execution),
    "old-task",
  );
  assert.equal(
    (
      await kernel.replacePlugin(
        declaration.id,
        { ...declaration, contractRange: "^2.0.0" },
        () => ({}),
      )
    ).state,
    "DISABLED",
  );
  assert.equal(
    (
      await kernel.replacePlugin(
        declaration.id,
        manifest("another.plugin"),
        () => ({}),
      )
    ).reason,
    "plugin_id_mismatch",
  );
  assert.equal(kernel.list()[0].state, "ACTIVE");
  await assert.rejects(
    kernel.replacePlugin("missing.plugin", declaration, () => ({})),
  );
  assert.equal(await kernel.unregisterPlugin(declaration.id), true);
  assert.equal(
    (
      await kernel.registerPlugin(declaration, () => ({
        capabilities: { "image.test": async () => "new-task" },
      }))
    ).state,
    "ACTIVE",
  );
});

test("initialization, executor and disposal exceptions are contained; unrelated plugins keep running", async () => {
  const kernel = host();
  let partialCleaned = false;
  assert.equal(
    (
      await kernel.registerPlugin(manifest("broken.init"), (ctx) => {
        ctx.onCleanup(() => {
          partialCleaned = true;
        });
        throw new Error("init");
      })
    ).state,
    "DEGRADED",
  );
  assert.equal(partialCleaned, true);
  assert.equal(
    (
      await kernel.registerPlugin(
        manifest("missing.handlers", {
          provides: [capability("image.missing")],
        }),
        () => ({}),
      )
    ).state,
    "DEGRADED",
  );
  await kernel.registerPlugin(
    manifest("broken.executor", { provides: [capability()] }),
    () => ({
      capabilities: {
        "image.test": async () => {
          throw new Error("provider secret");
        },
      },
    }),
  );
  await kernel.registerPlugin(
    manifest("healthy.plugin", { provides: [capability("image.healthy")] }),
    () => ({
      capabilities: { "image.healthy": async () => "healthy-task" },
      dispose: async () => {
        throw new Error("dispose");
      },
    }),
  );
  await assert.rejects(
    kernel.runCapability("image.test", "input", execution),
    /plugin_capability_failed/,
  );
  assert.equal(
    kernel.list().find((item) => item.id === "broken.executor")!.state,
    "DEGRADED",
  );
  assert.equal(
    await kernel.runCapability("image.healthy", "input", execution),
    "healthy-task",
  );
  assert.equal(await kernel.unregisterPlugin("healthy.plugin"), true);
});

test("manifest UI slots project into the existing registry, replace atomically and isolate renderer faults", async () => {
  const kernel = host();
  const slots = new SlotRegistry();
  const disconnect = connectPluginSlots(kernel, slots);
  const declaration = manifest("ui.plugin", {
    uiSlots: [{ id: "ui.action", slot: "canvas.toolbar", order: 0 }],
  });
  const rendered: string[] = [];
  await kernel.registerPlugin(declaration, () => ({
    slots: {
      "ui.action": () => {
        rendered.push("old");
      },
    },
  }));
  const render = () =>
    slots.getItems("canvas.toolbar")[0].render({
      container: {} as HTMLElement,
      extensionId: declaration.id,
      slotId: "canvas.toolbar",
    });
  render();
  const counts: number[] = [];
  const unsubscribe = slots.subscribe("canvas.toolbar", () => {
    counts.push(slots.getItems("canvas.toolbar").length);
  });
  await kernel.replacePlugin(declaration.id, declaration, () => ({
    slots: {
      "ui.action": () => {
        rendered.push("new");
      },
    },
  }));
  render();
  assert.deepEqual(rendered, ["old", "new"]);
  assert.deepEqual(counts, [1]);
  await kernel.registerPlugin(
    manifest("unrelated.plugin", {
      uiSlots: [{ id: "other.action", slot: "composer.action", order: 0 }],
    }),
    () => ({ slots: { "other.action": () => undefined } }),
  );
  assert.deepEqual(
    counts,
    [1],
    "unrelated plugin changes must not remount active UI",
  );
  await kernel.replacePlugin(declaration.id, declaration, () => ({
    slots: {
      "ui.action": () => {
        throw new Error("render");
      },
    },
  }));
  render();
  assert.equal(kernel.list()[0].state, "DEGRADED");
  assert.equal(slots.getItems("canvas.toolbar").length, 0);
  unsubscribe();
  disconnect();
});

test("a renderer failing synchronously in a registry observer cannot leave a stale slot", async () => {
  const kernel = host();
  const slots = new SlotRegistry();
  const disconnect = connectPluginSlots(kernel, slots);
  const unsubscribe = slots.subscribe("canvas.toolbar", () => {
    slots.getItems("canvas.toolbar")[0]?.render({
      container: {} as HTMLElement,
      extensionId: "ui.plugin",
      slotId: "canvas.toolbar",
    });
  });
  const declaration = manifest("ui.plugin", {
    uiSlots: [{ id: "ui.action", slot: "canvas.toolbar", order: 0 }],
  });
  await kernel.registerPlugin(declaration, () => ({
    slots: {
      "ui.action": () => {
        throw new Error("render");
      },
    },
  }));
  assert.equal(kernel.list()[0].state, "DEGRADED");
  assert.equal(slots.getItems("canvas.toolbar").length, 0);
  unsubscribe();
  disconnect();
});

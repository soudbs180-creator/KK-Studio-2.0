import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
const require = createRequire(
  new URL("../../vendor/canvas-agent/package.json", import.meta.url),
);
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = require("@modelcontextprotocol/sdk/inMemory.js");
const {
  ToolListChangedNotificationSchema,
} = require("@modelcontextprotocol/sdk/types.js");
import {
  bindMcpToolProjection,
  PluginToolCatalog,
} from "../../vendor/canvas-agent/src/server/mcpPluginProjection.ts";

const tool = (name: string) => ({
  name,
  description: name,
  readOnly: false,
  inputSchema: {
    type: "object",
    properties: { text: { type: "string" } },
    required: ["text"],
    additionalProperties: false,
  },
});

test("real MCP tools/list and notifications follow the projected catalog without restarting", async (t) => {
  const server = new McpServer(
    { name: "projection-test", version: "1.0.0" },
    { capabilities: { tools: { listChanged: true } } },
  );
  const binding = bindMcpToolProjection(server, async (name, input) => ({
    name,
    text: input.text,
  }));
  const client = new Client({ name: "projection-client", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  // Like startMcpServer's built-in tools, install SDK request handlers before connect.
  binding.update({
    revision: 0,
    tools: [{ ...tool("kk_modules_list"), readOnly: true }],
  });
  let notices = 0;
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
    notices++;
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => {
    await client.close();
    await server.close();
    binding.dispose();
  });
  binding.update({ revision: 1, tools: [tool("first")] });
  assert.deepEqual(
    (await client.listTools()).tools.map((item) => item.name),
    ["first"],
  );
  const result = await client.callTool({
    name: "first",
    arguments: { text: "same-handler" },
  });
  assert.match(JSON.stringify(result), /same-handler/);
  assert.equal(
    (await client.callTool({ name: "first", arguments: { text: 7 } })).isError,
    true,
  );
  const before = notices;
  binding.update({ revision: 2, tools: [tool("second")] });
  assert.deepEqual(
    (await client.listTools()).tools.map((item) => item.name),
    ["second"],
  );
  assert.ok(notices > before);
  binding.update({ revision: 3, tools: [] });
  assert.deepEqual((await client.listTools()).tools, []);
});

test("catalog changes wake long polls, select one client and withdraw disconnected tools", async () => {
  const catalog = new PluginToolCatalog();
  catalog.select("a");
  const initial = catalog.snapshot();
  const next = catalog.waitForChange(
    initial.revision,
    new AbortController().signal,
  );
  catalog.set("a", { revision: 1, tools: [tool("a_run")] });
  assert.equal((await next).tools[0].name, "a_run");
  catalog.set("b", { revision: 1, tools: [tool("b_run")] });
  assert.equal(catalog.snapshot().tools[0].name, "a_run");
  catalog.select("b");
  assert.equal(catalog.snapshot().tools[0].name, "b_run");
  assert.throws(
    () => catalog.set("b", { revision: 2, tools: [tool("kk_config_apply")] }),
    /MCP_RESERVED_TOOL/,
  );
  assert.throws(
    () =>
      catalog.set("b", {
        revision: 2,
        tools: [{ ...tool("bad"), description: "sk-neverexposethissecret" }],
      }),
    /CONFIG_SECRET/,
  );
  catalog.remove("b");
  assert.deepEqual(catalog.snapshot().tools, []);
  const controller = new AbortController();
  const aborted = catalog.waitForChange(
    catalog.snapshot().revision,
    controller.signal,
  );
  controller.abort();
  await assert.rejects(aborted, { name: "AbortError" });
});

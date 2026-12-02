import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { McpHttpClient } from "../../src/features/mcp/mcpClient.ts";

const server = {
  id: "minimax-design",
  name: "minimax-design",
  transport: "streamable_http",
  endpoint: "http://127.0.0.1:18810/mcp",
  enabled: true,
};
const [mode, file] = process.argv.slice(2);
assert.ok(
  (mode === "--snapshot" && !file) || (mode === "--compare" && file),
  "Use --snapshot or --compare <previous.json>",
);
function digest(value) {
  const json = JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
  return createHash("sha256").update(json).digest("hex");
}
const client = new McpHttpClient(server);
try {
  const advertised = await client.connect();
  const tools = advertised
    .map(
      ({
        name,
        inputSchema,
        outputSchema,
        annotations,
        title,
        description,
      }) => ({
        name,
        contract: digest([
          inputSchema,
          outputSchema ?? null,
          annotations ?? null,
        ]),
        help: digest([title ?? "", description ?? ""]),
      }),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  assert.equal(
    new Set(tools.map((t) => t.name)).size,
    tools.length,
    "Duplicate tool names",
  );
  let result = { format: 1, server: server.id, tools };
  if (mode === "--compare") {
    const prior = JSON.parse(await readFile(file, "utf8"));
    assert.ok(
      prior.format === 1 &&
        prior.server === server.id &&
        Array.isArray(prior.tools),
      "Invalid MiniMax MCP baseline",
    );
    const old = new Map(prior.tools.map((t) => [t.name, t]));
    const current = new Set(tools.map((t) => t.name));
    result = {
      server: server.id,
      available: tools.length,
      added: tools.filter((t) => !old.has(t.name)).map((t) => t.name),
      removed: prior.tools
        .filter((t) => !current.has(t.name))
        .map((t) => t.name),
      changedContract: tools
        .filter(
          (t) => old.has(t.name) && old.get(t.name).contract !== t.contract,
        )
        .map((t) => t.name),
      changedHelp: tools
        .filter((t) => old.has(t.name) && old.get(t.name).help !== t.help)
        .map((t) => t.name),
    };
  }
  console.log(JSON.stringify(result, null, 2));
} finally {
  await client.disconnect();
}

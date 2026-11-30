// KK Design R&D Control-Plane MCP Server (kk-dev-mcp, stdio transport).
// Strictly separated from the user-facing product MCP (vendor/canvas-agent).
import cp from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import {
  buildContextPack,
  buildDevIndex,
  expandDevChunk,
  searchDevChunks,
} from "./index-engine.mjs";
import { getWorkspacePulse } from "./pulse.mjs";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function jsonTextResult(value) {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  };
}

function runFastVerify(root, unitTestPath) {
  const checks = [
    ["pen:check", ["scripts/design-tokens/pen-sync.mjs", "check"]],
    ["rules:check", ["scripts/check-rules.mjs"]],
    ["typecheck", ["node_modules/typescript/bin/tsc", "--noEmit"]],
  ];
  if (unitTestPath) {
    checks.push([
      "unit:slice",
      [
        "--import",
        "./tests/support/public-entry-loader.mjs",
        "--test",
        unitTestPath,
      ],
    ]);
  }
  const results = [];
  for (const [name, args] of checks) {
    const res = cp.spawnSync(process.execPath, args, {
      cwd: root,
      encoding: "utf8",
      timeout: 120_000,
    });
    results.push({
      step: name,
      ok: res.status === 0,
      exitCode: res.status,
      output: `${res.stdout ?? ""}${res.stderr ?? ""}`.trim().slice(-1200),
    });
    if (res.status !== 0) break;
  }
  return {
    ok: results.every((r) => r.ok),
    steps: results,
  };
}

export function createDevMcpServer(root = REPO_ROOT) {
  const require = createRequire(
    new URL("../../vendor/canvas-agent/package.json", import.meta.url),
  );
  const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
  const server = new McpServer({
    name: "kk-dev-mcp",
    version: "1.0.0",
  });

  server.tool(
    "kk_workspace_pulse",
    "Read real-time main branch watermark, worktrees, hot locks, kk-design.pen parity, and installed desktop receipt.",
    {},
    async () => jsonTextResult(getWorkspacePulse(root)),
  );

  server.tool(
    "kk_context_pack",
    "Fetch progressive slice context: FEAT status, target MODULE.md, TS public exports, kk-design.pen bindings, and tests.",
    { target: z.string().min(1).max(160) },
    async ({ target }) => jsonTextResult(buildContextPack(root, target)),
  );

  server.tool(
    "kk_search_chunks",
    "Search 4D semantic chunks across feature, module, pen, and rule domains.",
    {
      query: z.string().min(1).max(200),
      domain: z
        .enum(["all", "feature", "module", "pen", "rule"])
        .default("all"),
      limit: z.number().int().min(1).max(20).default(8),
    },
    async ({ query, domain, limit }) =>
      jsonTextResult({
        query,
        domain,
        results: searchDevChunks(root, query, domain, limit),
      }),
  );

  server.tool(
    "kk_expand_chunk",
    "Expand full body of a chunk by id (e.g. feat:FEAT-036, mod:canvas, rule:D-SYNC-01) or rebuild index.",
    {
      chunkId: z.string().min(1).max(160),
      rebuild: z.boolean().default(false),
    },
    async ({ chunkId, rebuild }) => {
      if (rebuild) buildDevIndex(root);
      return jsonTextResult(
        expandDevChunk(root, chunkId) ?? { error: "CHUNK_NOT_FOUND", chunkId },
      );
    },
  );

  server.tool(
    "kk_verify_fast",
    "Run L1 fast merge gate (pen:check + rules:check + tsc --noEmit + optional slice unit test).",
    { unitTestPath: z.string().max(260).optional() },
    async ({ unitTestPath }) =>
      jsonTextResult(runFastVerify(root, unitTestPath)),
  );

  return server;
}

export async function startStdioServer(root = REPO_ROOT) {
  const require = createRequire(
    new URL("../../vendor/canvas-agent/package.json", import.meta.url),
  );
  const {
    StdioServerTransport,
  } = require("@modelcontextprotocol/sdk/server/stdio.js");
  const server = createDevMcpServer(root);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  await startStdioServer();
}

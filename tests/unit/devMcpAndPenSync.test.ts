import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildPenComponentIndex,
  checkPenGovernance,
  CANONICAL_PEN,
} from "../../scripts/design-tokens/pen-sync.mjs";
import {
  buildContextPack,
  buildDevIndex,
  searchDevChunks,
} from "../../scripts/dev-mcp/index-engine.mjs";
import { createDevMcpServer } from "../../scripts/dev-mcp/server.mjs";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

test("pen-sync enforces single canonical kk-design.pen and CSS variable parity", () => {
  const res = checkPenGovernance(root);
  assert.equal(res.ok, true, res.issues.join("\n"));
  assert.equal(CANONICAL_PEN, "design/kk-design.pen");
  assert.ok(res.variableCount >= 130);
  const index = buildPenComponentIndex(root);
  assert.equal(index.source, CANONICAL_PEN);
  assert.ok(index.componentCount >= 600);
  assert.ok(index.featureAnchors.length >= 50);
});

test("4D dev index builds feature, module, pen, and rule chunks and context packs", () => {
  const idx = buildDevIndex(root);
  assert.ok(idx.chunkCount >= 100);
  const featHits = searchDevChunks(root, "FEAT-036", "feature", 3);
  assert.ok(featHits.length >= 1);
  assert.equal(featHits[0].id, "feat:FEAT-036");
  const taskFeatures = searchDevChunks(
    root,
    "TASK-IMAGE-EDIT-VERIFY-002",
    "feature",
    20,
  );
  assert.ok(taskFeatures.some((result) => result.id === "feat:FEAT-035"));

  const assetIndex = searchDevChunks(root, "FEAT-014", "pen", 3).find(
    (result) => result.id === "pen-00:feat-014",
  );
  assert.match(assetIndex?.summary ?? "", /03 母版：.*j7FfuS.*q4eiN/);
  assert.match(assetIndex?.summary ?? "", /04 页面\/状态：.*v0mRrz/);

  const pack = buildContextPack(root, "canvas FEAT-001");
  assert.equal(pack.canonicalPen, "design/kk-design.pen");
  assert.ok(pack.features.length >= 1);
  assert.ok(pack.modules.length >= 1);
});

test("Pen search follows live component paths after a snapshot was exported", (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "kk-pen-search-"));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const design = path.join(fixture, "design");
  fs.mkdirSync(design);
  const file = path.join(design, "figma-component-map.json");
  const component = {
    id: "home-shell",
    pen: { nodeId: "home-node" },
    local: { paths: ["src/home.tsx", "src/home.css"] },
  };
  const writeMap = () =>
    fs.writeFileSync(file, JSON.stringify({ components: [component] }));
  writeMap();
  buildDevIndex(fixture);
  const previous = fs.statSync(file);
  component.local.paths = ["src/workspace.tsx", "src/workspace.css"];
  writeMap();
  fs.utimesSync(file, previous.atime, previous.mtime);
  const [binding] = buildContextPack(fixture, "home-node").penBindings;
  assert.equal(binding.file, "src/workspace.tsx");
  assert.match(binding.summary, /src\/workspace\.css/);
  assert.equal(searchDevChunks(fixture, "home.css", "pen").length, 0);
  assert.equal(
    searchDevChunks(fixture, "workspace.css", "pen")[0].id,
    binding.id,
  );
});

test("kk-dev-mcp exposes all 5 R&D control-plane tools over MCP protocol", async () => {
  const require = createRequire(
    new URL("../../vendor/canvas-agent/package.json", import.meta.url),
  );
  const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
  const {
    InMemoryTransport,
  } = require("@modelcontextprotocol/sdk/inMemory.js");

  const server = createDevMcpServer(root);
  const client = new Client({ name: "kk-dev-mcp-test", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    const names = tools.map((t: { name: string }) => t.name).sort();
    assert.deepEqual(names, [
      "kk_context_pack",
      "kk_expand_chunk",
      "kk_search_chunks",
      "kk_verify_fast",
      "kk_workspace_pulse",
    ]);
    const searchRes = await client.callTool({
      name: "kk_search_chunks",
      arguments: { query: "D-SYNC-01", domain: "rule", limit: 3 },
    });
    const payload = JSON.parse(
      (searchRes.content as Array<{ text: string }>)[0].text,
    );
    assert.ok(
      payload.results.some((r: { id: string }) => r.id === "rule:D-SYNC-01"),
    );
    const pulseRes = await client.callTool({
      name: "kk_workspace_pulse",
      arguments: {},
    });
    const pulse = JSON.parse(
      (pulseRes.content as Array<{ text: string }>)[0].text,
    );
    assert.equal(pulse.penSync.ok, true);
    assert.ok(Array.isArray(pulse.hotTasks));
  } finally {
    await client.close();
    await server.close();
  }
});

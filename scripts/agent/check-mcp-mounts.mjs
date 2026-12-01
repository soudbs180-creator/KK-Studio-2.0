import assert from "node:assert/strict";
import { z } from "zod";
import { createRequire } from "node:module";
import { createMcpServer } from "../../vendor/canvas-agent/src/server/mcp.ts";
import { toolProfiles } from "../../vendor/canvas-agent/src/server/toolProfiles.ts";
import { pathToFileURL } from "node:url";
import { CapabilityRegistryError } from "../../src/features/capabilities/index.ts";
import { createAppControlPlane } from "../../src/app/appControlPlane.ts";
import { configToolNames } from "../../src/domain/configTools.ts";
import {
  generationStatusInput,
  nativeAgentToolNames,
} from "../../src/domain/nativeAgentTools.ts";
import { buildCanvasToolRequest } from "../../vendor/canvas-agent/src/canvas/operations.ts";
import {
  toolDescriptions,
  toolInputSchemas,
  toolNames,
} from "../../vendor/canvas-agent/src/canvas/schemas.ts";
import {
  sessionReadTools,
  SITE_TOOLS,
} from "../../vendor/canvas-agent/src/canvas/session.ts";
import { PluginToolCatalog } from "../../vendor/canvas-agent/src/server/mcpPluginProjection.ts";

export function assertMcpToolNames(advertised, mounted, surface) {
  assert.equal(
    new Set(advertised).size,
    advertised.length,
    `duplicate ${surface} tool`,
  );
  assert.deepEqual(
    [...advertised].sort(),
    [...new Set(mounted)].sort(),
    `${surface} tool exposure differs from mounted actions`,
  );
}

export async function checkMcpMounts() {
  const require = createRequire(
    new URL("../../vendor/canvas-agent/package.json", import.meta.url),
  );
  const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
  const {
    InMemoryTransport,
  } = require("@modelcontextprotocol/sdk/inMemory.js");
  for (const [profile, declared] of Object.entries(toolProfiles)) {
    const server = createMcpServer(
      { url: "http://127.0.0.1:17371", token: "" },
      profile,
    );
    const client = new Client({ name: "kk-mcp-mount-check", version: "1" });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const { tools } = await client.listTools();
      assertMcpToolNames(
        tools.map(({ name }) => name),
        declared.filter(
          (name) => toolNames.includes(name) || name === "codebuddy_consult",
        ),
        `SDK tools/list ${profile}`,
      );
    } finally {
      await client.close();
      await server.close();
    }
  }
  assertMcpToolNames(
    toolNames,
    Object.keys(toolDescriptions),
    "MCP descriptions",
  );
  assertMcpToolNames(toolNames, Object.keys(toolInputSchemas), "MCP schema");
  assertMcpToolNames(
    [...SITE_TOOLS],
    [
      ...configToolNames,
      ...nativeAgentToolNames.filter(
        (name) =>
          !["canvas_apply_ops", "canvas_create_attachment_nodes"].includes(
            name,
          ),
      ),
    ],
    "browser-dispatched tools",
  );
  for (const name of [
    ...sessionReadTools,
    ...nativeAgentToolNames,
    ...SITE_TOOLS,
  ])
    assert.ok(
      toolNames.includes(name),
      `mounted ${name} has no MCP declaration`,
    );

  assert.deepEqual(
    z.toJSONSchema(toolInputSchemas.generation_get_status, { io: "input" }),
    z.toJSONSchema(generationStatusInput, { io: "input" }),
  );
  const inputs = {
    items: [],
    connections: [],
    ids: [],
    id: "node",
    nodeId: "node",
    ops: [],
  };
  for (const name of toolNames) {
    if (
      SITE_TOOLS.has(name) ||
      sessionReadTools.includes(name) ||
      name === "canvas_create_attachment_nodes"
    )
      continue;
    assert.equal(
      buildCanvasToolRequest(name, inputs, null).name,
      "canvas_apply_ops",
      name,
    );
  }

  let project;
  let available = false;
  let canvasVisible = true;
  const plane = createAppControlPlane({
    getProject: () => project,
    getProjects: () => (project ? [project] : []),
    isProjectWritable: () => Boolean(project),
    isCanvasVisible: () => canvasVisible,
    getRuntimeContext: () => ({ projectId: project?.id ?? null }),
    getPlanTools: () => [
      {
        name: "plan_get_stage_status",
        description: "Read a stage",
        invoke: () => ({ ok: true }),
      },
    ],
    canDecompose: () => available,
    decomposition: {
      id: "gate-fixture",
      decompose: async () => {
        throw new CapabilityRegistryError("execution_rejected", "fixture");
      },
    },
    deliverDecomposition: async () => {},
  });
  try {
    const statuses = await plane.ready;
    assert.deepEqual(
      statuses.map(({ id, state }) => [id, state]),
      [
        ["kk.image-edit", "ACTIVE"],
        ["kk.visual-intelligence", "ACTIVE"],
        ["kk.creation", "ACTIVE"],
        ["kk.agent", "ACTIVE"],
        ["kk.canvas", "ACTIVE"],
        ["kk.projects", "ACTIVE"],
        ["kk.settings", "ACTIVE"],
      ],
    );
    const catalog = new PluginToolCatalog();
    catalog.select("gate");
    const current = () => {
      const snapshot = plane.projection.snapshot();
      catalog.set("gate", snapshot);
      const names = catalog.snapshot().tools.map(({ name }) => name);
      assertMcpToolNames(
        names,
        plane.actions.listTools().map(({ name }) => name),
        "projected MCP",
      );
      for (const plugin of plane.host.list()) {
        for (const { name } of plugin.manifest?.mcpTools ?? [])
          assert.ok(
            names.includes(name) && plane.actions.hasTool(name),
            `unmounted manifest tool ${name}`,
          );
      }
      return names;
    };
    const global = current();
    assert.ok(
      global.includes("kk_get_capabilities") &&
        global.includes("kk_get_runtime_context"),
    );
    assert.ok(!global.includes("plan_get_stage_status"));
    project = {
      id: "gate",
      items: [{ id: "node", kind: "image", assetId: "source" }],
      tasks: [],
    };
    available = true;
    plane.refresh();
    const mounted = current();
    for (const name of [
      "plan_get_stage_status",
      "kk_canvas_decompose_image",
      "kk_archive_grid_split",
      "kk_vision_caption",
      "kk_visual_requirement_sheet_parse",
      "kk_visual_product_identity_guard",
      "kk_visual_continuous_aplus_plan",
      "kk_visual_svg_composition_control",
      "kk_visual_aesthetic_distill",
      "kk_agent_grade_references",
      "kk_creation_task_status",
    ])
      assert.ok(mounted.includes(name), `required app action missing: ${name}`);
    assert.deepEqual(
      await plane.projection.invoke("kk_get_runtime_context", {}),
      {
        platform: "web",
        version: (await import("../../src/runtime/appInfo.ts")).appVersion,
        projectId: "gate",
      },
    );
    await assert.rejects(
      plane.projection.invoke("kk_canvas_decompose_image", {
        image: { assetRef: "source", width: 1, height: 1 },
        sourceKind: "original",
        parameters: { maxTextLayers: 0 },
      }),
      /MCP_ACTION_FAILED/,
    );
    assert.ok(
      current().includes("kk_canvas_decompose_image"),
      "Recoverable execution errors keep the tool mounted",
    );
    const parsedSheet = await plane.projection.invoke(
      "kk_visual_requirement_sheet_parse",
      {
        rows: [
          ["页面类型", "产品参数"],
          ["首图", "35W"],
        ],
      },
    );
    assert.deepEqual(parsedSheet.mandatoryProductSpecs, ["35W"]);
    canvasVisible = false;
    plane.refresh();
    assert.ok(!current().includes("kk_canvas_decompose_image"));
    canvasVisible = true;
    plane.refresh();
    assert.ok(current().includes("kk_canvas_decompose_image"));
    await plane.host.unregisterPlugin("kk.canvas");
    assert.ok(!current().includes("kk_canvas_decompose_image"));
    project = undefined;
    plane.refresh();
    assertMcpToolNames(current(), global, "closed-project MCP");
  } finally {
    plane.dispose();
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await checkMcpMounts();
  console.log(
    "MCP exposure matches static dispatch and live application actions.",
  );
}

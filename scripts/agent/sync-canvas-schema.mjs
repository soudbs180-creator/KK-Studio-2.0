import fs from "node:fs/promises";
import { coreModuleInterfaces } from "../../src/features/mcp/mcpModuleIntrospection.ts";

const normalize = (text) => text.replaceAll("\r\n", "\n");

async function writeIfChanged(url, next, verbatim = false) {
  const content = verbatim ? next : normalize(next);
  try {
    const previous = await fs.readFile(url, "utf8");
    if ((verbatim ? previous : normalize(previous)) === content) return;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await fs.writeFile(url, content);
}

await fs.mkdir(
  new URL("../../vendor/canvas-agent/src/config/", import.meta.url),
  { recursive: true },
);
await writeIfChanged(
  new URL(
    "../../vendor/canvas-agent/src/config/module-introspection.ts",
    import.meta.url,
  ),
  "// Generated from src/features/mcp/mcpModuleIntrospection.ts; do not edit.\n" +
    (
      await fs.readFile(
        new URL(
          "../../src/features/mcp/mcpModuleIntrospection.ts",
          import.meta.url,
        ),
        "utf8",
      )
    ).replace('"../../domain/configTools.ts"', '"./tools.js"'),
);
const moduleCatalog = JSON.parse(
  await fs.readFile(
    new URL("../../config/modules.json", import.meta.url),
    "utf8",
  ),
);
const moduleCards = {};
for (const module of moduleCatalog.modules) {
  if (!/^(src|packages)\/[a-zA-Z0-9_/-]+\/MODULE\.md$/.test(module.card))
    throw new Error("Invalid registered module card");
  const card = await fs.readFile(
    new URL(`../../${module.card}`, import.meta.url),
    "utf8",
  );
  moduleCards[module.card] =
    `## 对外接口\n${coreModuleInterfaces(normalize(card)) ?? ""}\n`;
}
await writeIfChanged(
  new URL(
    "../../vendor/canvas-agent/src/config/module-catalog.ts",
    import.meta.url,
  ),
  "// Generated from config/modules.json and registered MODULE.md interfaces; do not edit.\n" +
    `export const registeredModules = ${JSON.stringify(moduleCatalog.modules)};\n` +
    `export const moduleCards: Record<string, string> = ${JSON.stringify(moduleCards)};\n`,
);

await writeIfChanged(
  new URL(
    "../../vendor/canvas-agent/src/config/mcp-projection.ts",
    import.meta.url,
  ),
  "// Generated from src/features/mcp/mcpProjectionContract.ts; do not edit.\n" +
    (
      await fs.readFile(
        new URL(
          "../../src/features/mcp/mcpProjectionContract.ts",
          import.meta.url,
        ),
        "utf8",
      )
    ).replace('"../../domain/configTools.ts"', '"./tools.js"'),
);

await writeIfChanged(
  new URL("../../vendor/canvas-agent/src/config/tools.ts", import.meta.url),
  "// Generated from src/domain/configTools.ts by scripts/agent/sync-canvas-schema.mjs.\n" +
    (await fs.readFile(
      new URL("../../src/domain/configTools.ts", import.meta.url),
      "utf8",
    )),
  true, // The config contract's existing byte-fidelity check includes source newlines.
);

await writeIfChanged(
  new URL(
    "../../vendor/canvas-agent/src/skills/securityText.ts",
    import.meta.url,
  ),
  "// Generated from packages/creation-contracts/securityText.ts; do not edit.\n" +
    (await fs.readFile(
      new URL(
        "../../packages/creation-contracts/securityText.ts",
        import.meta.url,
      ),
      "utf8",
    )),
);

const source = await fs.readFile(
  new URL("../../src/domain/canvasOperationSchema.ts", import.meta.url),
  "utf8",
);
const schema = source
  .replace(
    'import { CANVAS_REFERENCE_SLOTS } from "./canvasItems.ts";',
    'const CANVAS_REFERENCE_SLOTS = ["主体", "风格", "材质", "构图", "Mask"] as const;',
  )
  .replace('from "./blueprintNode.ts"', 'from "./blueprint-schema.js"');
await writeIfChanged(
  new URL(
    "../../vendor/canvas-agent/src/canvas/atomic-schema.ts",
    import.meta.url,
  ),
  "// Generated from src/domain/canvasOperationSchema.ts by scripts/agent/sync-canvas-schema.mjs.\n" +
    schema,
);

await writeIfChanged(
  new URL(
    "../../vendor/canvas-agent/src/canvas/blueprint-schema.ts",
    import.meta.url,
  ),
  await fs.readFile(
    new URL("../../src/domain/blueprintNode.ts", import.meta.url),
    "utf8",
  ),
);

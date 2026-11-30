// Universal CLI entrypoint for KK Design 4D index, context pack, and pulse.
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  buildContextPack,
  buildDevIndex,
  expandDevChunk,
  searchDevChunks,
} from "./index-engine.mjs";
import { getWorkspacePulse } from "./pulse.mjs";

export function main(argv = process.argv.slice(2), root = process.cwd()) {
  const [cmd = "pulse", ...rest] = argv;
  if (cmd === "pulse") {
    console.log(JSON.stringify(getWorkspacePulse(root), null, 2));
    return 0;
  }
  if (cmd === "index") {
    const idx = buildDevIndex(root);
    console.log(
      `Dev index built: ${idx.chunkCount} semantic chunks -> .tmp/kk-dev-index.json`,
    );
    return 0;
  }
  if (cmd === "search") {
    const query = rest.join(" ").trim();
    console.log(
      JSON.stringify(searchDevChunks(root, query, "all", 10), null, 2),
    );
    return 0;
  }
  if (cmd === "expand") {
    console.log(JSON.stringify(expandDevChunk(root, rest[0] ?? ""), null, 2));
    return 0;
  }
  if (cmd === "context") {
    const target = rest.join(" ").trim();
    console.log(JSON.stringify(buildContextPack(root, target), null, 2));
    return 0;
  }
  console.error(`Unknown dev-mcp command: ${cmd}`);
  return 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  process.exitCode = main();
}

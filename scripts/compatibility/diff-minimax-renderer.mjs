import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  closeSync,
  fstatSync,
  openSync,
  readFileSync,
  readSync,
} from "node:fs";
import { dirname, join } from "node:path";

const rendererPrefix = "out/renderer/";
const bundleHash = /-[A-Za-z0-9_$-]{8}(?=\.(?:js|mjs|css)$)/;

function indexInstalledPackage(archivePath) {
  const handle = openSync(archivePath, "r");
  try {
    const prefix = Buffer.alloc(16);
    assert.equal(
      readSync(handle, prefix, 0, 16, 0),
      16,
      "Incomplete ASAR prefix",
    );
    const headerSize = prefix.readUInt32LE(4);
    const jsonSize = prefix.readUInt32LE(12);
    assert.equal(prefix.readUInt32LE(0), 4, "Unsupported ASAR header");
    assert.ok(
      jsonSize > 0 &&
        jsonSize <= headerSize - 8 &&
        headerSize <= 16 * 1024 * 1024,
      "Invalid ASAR index size",
    );
    assert.ok(
      8 + headerSize <= fstatSync(handle).size,
      "ASAR index exceeds file length",
    );
    const index = Buffer.alloc(jsonSize);
    assert.equal(
      readSync(handle, index, 0, jsonSize, 16),
      jsonSize,
      "Incomplete ASAR index",
    );
    const root = JSON.parse(index.toString("utf8"));
    const renderer = root.files?.out?.files?.renderer?.files;
    assert.ok(
      renderer && typeof renderer === "object",
      "Renderer directory missing",
    );
    const members = [];
    function walk(directory, parent) {
      for (const [name, entry] of Object.entries(directory)) {
        const path = parent + name;
        if (entry.files) {
          walk(entry.files, `${path}/`);
          continue;
        }
        if (!Number.isSafeInteger(entry.size)) continue;
        members.push({
          path,
          bytes: entry.size,
          packageSha256: entry.integrity?.hash ?? null,
        });
      }
    }
    walk(renderer, rendererPrefix);
    const installManifest = readFileSync(
      join(dirname(archivePath), "..", "sq.version"),
      "utf8",
    );
    const version = installManifest.match(/<version>([^<]+)<\/version>/)?.[1];
    assert.ok(version, "Installed version missing from sq.version");
    return {
      version,
      indexSha256: createHash("sha256").update(index).digest("hex"),
      members,
    };
  } finally {
    closeSync(handle);
  }
}

function groupByLogicalPath(members) {
  const paths = new Map();
  for (const member of members) {
    if (!member.path.startsWith(rendererPrefix)) continue;
    const logical = member.path.replace(bundleHash, "");
    const group = paths.get(logical) ?? [];
    group.push(member);
    paths.set(logical, group);
  }
  return paths;
}

function compareRenderer(previous, current) {
  const before = groupByLogicalPath(previous);
  const after = groupByLogicalPath(current);
  const result = {
    added: [],
    removed: [],
    changed: [],
    ambiguous: [],
    withoutHashes: [],
  };
  for (const path of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const left = before.get(path) ?? [];
    const right = after.get(path) ?? [];
    if (left.length > 1 || right.length > 1) {
      result.ambiguous.push({
        path,
        before: left.map((x) => x.path),
        after: right.map((x) => x.path),
      });
    } else if (!left.length) {
      result.added.push(right[0].path);
    } else if (!right.length) {
      result.removed.push(left[0].path);
    } else {
      const [a, b] = [left[0], right[0]];
      const aHash = a.packageSha256 ?? a.sha256;
      const bHash = b.packageSha256 ?? b.sha256;
      if (
        a.path !== b.path ||
        (a.bytes ?? a.size) !== (b.bytes ?? b.size) ||
        (aHash && bHash && aHash !== bHash)
      ) {
        result.changed.push({ path, before: a.path, after: b.path });
      } else if (!aHash || !bHash) {
        result.withoutHashes.push(path);
      }
    }
  }
  return result;
}

const [baselinePath, installedAsar] = process.argv.slice(2);
assert.ok(
  baselinePath && installedAsar,
  "Usage: node diff-minimax-renderer.mjs <baseline inventory.json> <installed app.asar>",
);
if (baselinePath === "--snapshot") {
  const current = indexInstalledPackage(installedAsar);
  console.log(
    JSON.stringify(
      {
        version: current.version,
        indexSha256: current.indexSha256,
        rendererMembers: current.members,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
const previous = Array.isArray(baseline) ? baseline : baseline.rendererMembers;
assert.ok(
  Array.isArray(previous) &&
    previous.some((x) => x.path.startsWith(rendererPrefix)),
  "Baseline renderer index missing",
);
const current = indexInstalledPackage(installedAsar);
const changes = compareRenderer(previous, current.members);
console.log(
  JSON.stringify(
    {
      previousVersion: baseline.version ?? null,
      currentVersion: current.version,
      currentIndexSha256: current.indexSha256,
      counts: Object.fromEntries(
        Object.entries(changes).map(([category, entries]) => [
          category,
          entries.length,
        ]),
      ),
      ...changes,
    },
    null,
    2,
  ),
);

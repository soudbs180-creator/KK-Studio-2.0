import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const INVENTORY = "release-notices.json";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (filename) => JSON.parse(fs.readFileSync(filename, "utf8"));
const OPTIONAL_PAYLOAD =
  /\.(?:gguf|safetensors|ckpt|onnx|pth|pt)$|(?:^|\/)(?:python|llama-server)\.exe$|(?:^|\/)cudart[^/]*\.dll$/i;

function noticePath(directory, relative) {
  if (
    typeof relative !== "string" ||
    !relative ||
    relative.includes("\\") ||
    relative.includes(":") ||
    relative
      .split("/")
      .some((part) => !part || part === "." || part === "..") ||
    path.isAbsolute(relative)
  )
    throw Error("Invalid release notice path");
  let current = directory;
  for (const part of relative.split("/")) {
    current = path.join(current, part);
    if (fs.lstatSync(current).isSymbolicLink())
      throw Error("Release notice must not be a link");
  }
  if (!fs.statSync(current).isFile())
    throw Error("Release notice must be a file");
  return current;
}

function verifyFiles(directory, records, source = false) {
  return records.map((file) => {
    if (!/^[a-f0-9]{64}$/.test(file.sha256 ?? ""))
      throw Error("Invalid release notice hash");
    const bytes = fs.readFileSync(noticePath(directory, file.path));
    const sha256 = hash(bytes);
    // Git autocrlf can change checkout line endings. Delivery must match checkout bytes.
    if (
      sha256 !== file.sha256 &&
      (!source ||
        hash(bytes.toString("utf8").replaceAll("\r\n", "\n")) !== file.sha256)
    )
      throw Error(`Release notice hash mismatch: ${file.path}`);
    return { path: file.path, sha256 };
  });
}

function verifyDefaultPayload(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isSymbolicLink())
      throw Error("Default distribution must not contain links");
    if (OPTIONAL_PAYLOAD.test(entry.name))
      throw Error(
        "Optional model/runtime payload is outside the default distribution",
      );
    if (entry.isDirectory()) verifyDefaultPayload(filename);
  }
}

/** Verify notification delivery only. Pending legal/physical evidence never becomes a pass. */
export function verifyReleaseNotices({ root, packaged = false }) {
  const directory = path.join(root, "public/licenses");
  const inventoryFile = noticePath(directory, INVENTORY);
  const inventory = readJson(inventoryFile);
  if (
    inventory.schemaVersion !== 1 ||
    inventory.commercialReleaseStatus !== "NOT_VERIFIED" ||
    !Array.isArray(inventory.pending) ||
    !inventory.pending.length ||
    !Array.isArray(inventory.files) ||
    !Array.isArray(inventory.packages)
  )
    throw Error("Invalid release notice inventory or missing pending evidence");
  for (const required of [
    "codex/LICENSE",
    "codex/NOTICE",
    "inter/OFL.txt",
    "THIRD-PARTY-NOTICES.txt",
  ])
    if (!inventory.files.some((file) => file.path === required))
      throw Error(`Required notice missing: ${required}`);
  const checkoutFiles = verifyFiles(directory, inventory.files, true);
  for (const item of inventory.packages) {
    const lock = readJson(noticePath(root, item.lockFile));
    const actual = lock.packages?.[item.lockPath];
    if (
      actual?.version !== item.version ||
      actual?.integrity !== item.integrity
    )
      throw Error(`Release notice version/integrity mismatch: ${item.name}`);
  }
  const codex = readJson(
    path.join(root, "vendor/canvas-agent/package-lock.json"),
  ).packages?.["node_modules/@openai/codex"];
  if (codex?.version !== inventory.codex?.version)
    throw Error("Codex notice version mismatch");
  for (const config of [
    "tauri.conf.json",
    "tauri.agent.conf.json",
    "tauri.installer.conf.json",
  ]) {
    const base = readJson(path.join(root, "src-tauri/tauri.conf.json"));
    const overlay = readJson(path.join(root, "src-tauri", config));
    if (Array.isArray(overlay.bundle?.resources))
      throw Error(`Missing installed notice resource: ${config}`);
    const resources = {
      ...base.bundle?.resources,
      ...overlay.bundle?.resources,
    };
    if (resources["../public/licenses/"] !== "licenses/")
      throw Error(`Missing installed notice resource: ${config}`);
  }
  if (packaged) {
    const delivered = [
      ...checkoutFiles,
      { path: INVENTORY, sha256: hash(fs.readFileSync(inventoryFile)) },
    ];
    verifyFiles(path.join(root, "dist/licenses"), delivered);
    verifyDefaultPayload(path.join(root, "dist"));
    const runtimeRoot = path.join(root, "src-tauri/agent-runtime");
    verifyDefaultPayload(runtimeRoot);
    verifyFiles(path.join(runtimeRoot, "licenses"), delivered);
    const runtime = readJson(path.join(runtimeRoot, "runtime-manifest.json"));
    const actualCodex = readJson(
      path.join(runtimeRoot, "agent/node_modules/@openai/codex/package.json"),
    );
    if (actualCodex.version !== inventory.codex.version)
      throw Error("Packaged Codex notice version mismatch");
    for (const file of delivered) {
      if (
        !runtime.files.some(
          (item) =>
            item.path === `licenses/${file.path}` &&
            item.sha256 === file.sha256,
        )
      )
        throw Error(`Runtime manifest omits notice: ${file.path}`);
    }
    if (runtime.files.some((file) => OPTIONAL_PAYLOAD.test(file.path)))
      throw Error(
        "Optional model/runtime payload is outside the default distribution",
      );
  }
  return {
    notificationFilesChecked: inventory.files.length,
    packageVersionsChecked: inventory.packages.length,
    codexVersion: inventory.codex.version,
    packaged,
    commercialReleaseStatus: "NOT_VERIFIED",
    pending: inventory.pending,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = verifyReleaseNotices({
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
    packaged: process.argv.includes("--packaged"),
  });
  console.log(JSON.stringify(result, null, 2));
}

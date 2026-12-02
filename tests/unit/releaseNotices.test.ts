import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { verifyReleaseNotices } from "../../scripts/windows/release-notices.mjs";

const source = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const hash = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
function fixture(t: { after: (fn: () => void) => void }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kk-notices-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file: string, data: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), data);
  };
  fs.cpSync(
    path.join(source, "public/licenses"),
    path.join(root, "public/licenses"),
    { recursive: true },
  );
  for (const file of [
    "package-lock.json",
    "vendor/canvas-agent/package-lock.json",
    "vendor/canvas-plugins/package-lock.json",
    "src-tauri/tauri.conf.json",
    "src-tauri/tauri.agent.conf.json",
    "src-tauri/tauri.installer.conf.json",
  ])
    write(file, fs.readFileSync(path.join(source, file), "utf8"));
  fs.cpSync(
    path.join(root, "public/licenses"),
    path.join(root, "dist/licenses"),
    { recursive: true },
  );
  fs.cpSync(
    path.join(root, "public/licenses"),
    path.join(root, "src-tauri/agent-runtime/licenses"),
    { recursive: true },
  );
  const manifest = JSON.parse(
    fs.readFileSync(
      path.join(root, "public/licenses/release-notices.json"),
      "utf8",
    ),
  );
  const delivered = [
    ...manifest.files.map((file: { path: string }) => file.path),
    "release-notices.json",
  ];
  write(
    "src-tauri/agent-runtime/runtime-manifest.json",
    JSON.stringify({
      files: delivered.map((file) => ({
        path: `licenses/${file}`,
        sha256: hash(fs.readFileSync(path.join(root, "public/licenses", file))),
      })),
    }),
  );
  write(
    "src-tauri/agent-runtime/agent/node_modules/@openai/codex/package.json",
    JSON.stringify({ version: manifest.codex.version }),
  );
  return { root, write };
}

test("offline notice inventory preserves exact copyright/full texts and all delivery declarations", (t) => {
  const { root } = fixture(t);
  const result = verifyReleaseNotices({ root, packaged: true });
  assert.equal(result.codexVersion, "0.155.1");
  assert.equal(result.commercialReleaseStatus, "NOT_VERIFIED");
  assert.ok(result.pending.some((text: string) => /MPL/.test(text)));
  assert.match(
    fs.readFileSync(path.join(root, "public/licenses/codex/LICENSE"), "utf8"),
    /Copyright 2025 OpenAI/,
  );
  assert.match(
    fs.readFileSync(path.join(root, "public/licenses/codex/NOTICE"), "utf8"),
    /Ratatui Developers/,
  );
  assert.match(
    fs.readFileSync(path.join(root, "public/licenses/inter/OFL.txt"), "utf8"),
    /SIL OPEN FONT LICENSE Version 1.1/,
  );
  const text = fs.readFileSync(
    path.join(root, "public/licenses/THIRD-PARTY-NOTICES.txt"),
    "utf8",
  );
  assert.match(text, /Christopher Jeffrey/);
  assert.match(text, /John Gruber/);
  assert.match(text, /basketikun/);
});

test("a missing Inter license is rejected before bundling", (t) => {
  const { root } = fixture(t);
  fs.unlinkSync(path.join(root, "public/licenses/inter/OFL.txt"));
  assert.throws(() => verifyReleaseNotices({ root }), /ENOENT/);
});
test("changed notice text is rejected even when all paths exist", (t) => {
  const { root, write } = fixture(t);
  const notice = "licenses/codex/NOTICE";
  const lf = fs
    .readFileSync(path.join(root, "public", notice), "utf8")
    .replaceAll("\r\n", "\n");
  write(`public/${notice}`, lf.replaceAll("\n", "\r\n"));
  assert.equal(verifyReleaseNotices({ root }).codexVersion, "0.155.1");
  write(`dist/${notice}`, lf);
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /hash mismatch: codex\/NOTICE/,
  );
  write("public/licenses/codex/NOTICE", "truncated");
  assert.throws(() => verifyReleaseNotices({ root }), /hash mismatch/);
});
test("dependency version drift invalidates the pinned notice inventory", (t) => {
  const { root, write } = fixture(t);
  write(
    "src-tauri/agent-runtime/agent/node_modules/@openai/codex/package.json",
    JSON.stringify({ version: "99.0.0" }),
  );
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /Packaged Codex notice version mismatch/,
  );
  const lock = JSON.parse(
    fs.readFileSync(path.join(root, "package-lock.json"), "utf8"),
  );
  lock.packages["node_modules/react"].version = "99.0.0";
  write("package-lock.json", JSON.stringify(lock));
  assert.throws(
    () => verifyReleaseNotices({ root }),
    /version\/integrity mismatch: react/,
  );
});
test("missing installed resource mapping is rejected", (t) => {
  const { root, write } = fixture(t);
  const config = JSON.parse(
    fs.readFileSync(path.join(root, "src-tauri/tauri.conf.json"), "utf8"),
  );
  delete config.bundle.resources;
  write("src-tauri/tauri.conf.json", JSON.stringify(config));
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /Missing installed notice resource/,
  );
});
test("missing embedded frontend or runtime notice bytes are rejected", (t) => {
  const { root } = fixture(t);
  fs.unlinkSync(path.join(root, "dist/licenses/codex/NOTICE"));
  assert.throws(() => verifyReleaseNotices({ root, packaged: true }), /ENOENT/);
  fs.copyFileSync(
    path.join(root, "public/licenses/codex/NOTICE"),
    path.join(root, "dist/licenses/codex/NOTICE"),
  );
  fs.unlinkSync(
    path.join(root, "src-tauri/agent-runtime/licenses/inter/OFL.txt"),
  );
  assert.throws(() => verifyReleaseNotices({ root, packaged: true }), /ENOENT/);
});
test("runtime receipt must include notice identities and exclude optional model payloads", (t) => {
  const { root, write } = fixture(t);
  const file = "src-tauri/agent-runtime/runtime-manifest.json";
  const runtime = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  const first = runtime.files.shift();
  write(file, JSON.stringify(runtime));
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /Runtime manifest omits notice/,
  );
  runtime.files.push(first, { path: "models/video.safetensors" });
  write(file, JSON.stringify(runtime));
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /outside the default distribution/,
  );
  runtime.files.pop();
  write(file, JSON.stringify(runtime));
  write("src-tauri/agent-runtime/models/unlisted.safetensors", "fixture only");
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /outside the default distribution/,
  );
});
test("inventory paths cannot escape the notice directory", (t) => {
  const { root, write } = fixture(t);
  const file = "public/licenses/release-notices.json";
  const inventory = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  inventory.files.push({ path: "../outside", sha256: "0".repeat(64) });
  write(file, JSON.stringify(inventory));
  assert.throws(
    () => verifyReleaseNotices({ root }),
    /Invalid release notice path/,
  );
});
test("resource arrays cannot silently replace the mapped notice directory", (t) => {
  const { root, write } = fixture(t);
  write(
    "src-tauri/tauri.installer.conf.json",
    JSON.stringify({ bundle: { resources: [] } }),
  );
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /Missing installed notice resource/,
  );
});
test("frontend public assets cannot introduce optional model weights", (t) => {
  const { root, write } = fixture(t);
  write("dist/weights/model.gguf", "fixture only");
  assert.throws(
    () => verifyReleaseNotices({ root, packaged: true }),
    /outside the default distribution/,
  );
});

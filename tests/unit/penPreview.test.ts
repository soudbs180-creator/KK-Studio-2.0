import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { build, preview } from "vite";
import { CANONICAL_PEN } from "../../scripts/design-tokens/pen-sync.mjs";
import {
  inspectPenPreview,
  penPreviewFreshness,
} from "../../scripts/design-tokens/pen-preview.mjs";

test("preview serves only a build of the saved Pen and current UI inputs", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kk-pen-preview-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const pen = path.join(root, CANONICAL_PEN);
  const style = path.join(root, "src", "style.css");
  fs.mkdirSync(path.dirname(pen));
  fs.mkdirSync(path.dirname(style));
  fs.writeFileSync(pen, "test design revision 1");
  fs.writeFileSync(style, "body { margin: 0; }");
  fs.writeFileSync(
    path.join(root, "index.html"),
    '<html><head><link rel="stylesheet" href="/src/style.css"></head><body>workbench</body></html>',
  );
  const config = {
    configFile: false as const,
    root,
    logLevel: "silent" as const,
    build: { outDir: "candidate" },
  };
  const buildCandidate = () =>
    build({ ...config, plugins: [penPreviewFreshness()] });
  await buildCandidate();
  const server = await preview({
    ...config,
    plugins: [penPreviewFreshness()],
    preview: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const status = () => inspectPenPreview(root, "candidate").status;
  const load = () => fetch(`${origin}/?view=desktop`, { redirect: "error" });

  assert.equal(status(), "inputs-current");
  const first = await load();
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("cache-control"), "no-cache");
  const original = await first.text();
  assert.match(original, /name="kk-pen-sha256" content="[0-9a-f]{64}"/);
  assert.match(original, /name="kk-ui-source-sha256" content="[0-9a-f]{64}"/);

  for (const relative of [
    "config/local-model-packages.json",
    "config/modules.json",
    "config/oss-attributions.json",
    "packages/creation-contracts/MODULE.md",
  ]) {
    const input = path.join(root, relative);
    fs.mkdirSync(path.dirname(input), { recursive: true });
    fs.writeFileSync(input, relative.endsWith(".json") ? "{}" : "# Contracts");
    assert.equal(status(), "source-changed", relative);
    assert.equal((await load()).status, 409);
    await buildCandidate();
    assert.equal(status(), "inputs-current", relative);
  }

  const originalStyleTime = fs.statSync(style);
  fs.writeFileSync(style, "body { margin: 2px; }");
  fs.utimesSync(style, originalStyleTime.atime, originalStyleTime.mtime);
  assert.equal(status(), "source-changed");
  assert.equal((await load()).status, 409);

  fs.writeFileSync(pen, "test design revision 2");
  assert.equal(status(), "pen-changed");
  const stale = await load();
  assert.equal(stale.status, 409);
  assert.equal(stale.headers.get("cache-control"), "no-store");
  assert.match(await stale.text(), /pen-changed.*npm run build/s);

  await buildCandidate();
  assert.equal(status(), "inputs-current");
  const rebuilt = await load();
  assert.equal(rebuilt.status, 200);
  assert.notEqual(await rebuilt.text(), original);

  await assert.rejects(
    build({
      ...config,
      build: { outDir: "interrupted" },
      plugins: [
        penPreviewFreshness(),
        {
          name: "test-save-pen-mid-build",
          renderStart() {
            fs.writeFileSync(pen, "test design revision 3");
          },
        },
      ],
    }),
    /Pen or UI sources changed during the build/,
  );
  assert.equal(inspectPenPreview(root, "interrupted").status, "missing");
  assert.equal(status(), "pen-changed");
  assert.equal((await load()).status, 409);

  fs.writeFileSync(path.join(root, "candidate", "index.html"), "legacy build");
  assert.equal(status(), "unverified");
  assert.equal((await load()).status, 409);
});

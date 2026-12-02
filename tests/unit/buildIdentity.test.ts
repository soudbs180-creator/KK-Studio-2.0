import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  resolveBuildIdentity,
  resolveGitBuildProvenance,
  writeDesktopReleaseReceipt,
  readDesktopReleaseReceipt,
} from "../../scripts/windows/desktop-release-identity.mjs";
import {
  appBuildIdentity,
  formatBuildIdentityText,
} from "../../src/runtime/appInfo.ts";

test("formatBuildIdentityText formats branch, sha, dirty flag, and pen digest", () => {
  assert.equal(
    formatBuildIdentityText({
      branch: "main",
      commitSha: "abcdef1234567890",
      shortSha: "abcdef123456",
      dirty: true,
      penShortSha: "e6f60f1fa196",
      builtAt: "2026-12-01T00:00:00.000Z",
    }),
    "main@abcdef123456+dirty · pen:e6f60f1fa196",
  );
  assert.equal(
    formatBuildIdentityText({
      branch: "main",
      commitSha: "abcdef1234567890",
      shortSha: "abcdef123456",
      dirty: false,
      penShortSha: "",
      builtAt: "",
    }),
    "main@abcdef123456",
  );
  assert.equal(typeof formatBuildIdentityText(appBuildIdentity), "string");
});

test("resolveGitBuildProvenance reads repo git branch, commit, and pen fingerprint", () => {
  const provenance = resolveGitBuildProvenance(process.cwd());
  assert.equal(provenance.gitBranch, "main");
  assert.match(provenance.gitCommitSha ?? "", /^[a-f0-9]{40}$/);
  assert.match(provenance.penSha256 ?? "", /^[a-f0-9]{64}$/);
  assert.equal(provenance.channel, "dev");

  const identity = resolveBuildIdentity(process.cwd());
  assert.equal(identity.branch, "main");
  assert.equal(identity.shortSha.length, 12);
  assert.equal(identity.penShortSha.length, 12);
});

test("writeDesktopReleaseReceipt records provenance fields while staying v1 compatible", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kk-build-identity-"));
  try {
    const exePath = path.join(
      root,
      "src-tauri",
      "target",
      "release",
      "kk-design.exe",
    );
    fs.mkdirSync(path.dirname(exePath), { recursive: true });
    fs.writeFileSync(exePath, "binary-fixture");
    fs.mkdirSync(path.join(root, "config"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "config", "platform-versions.json"),
      JSON.stringify({ desktop: "2.1.43", channel: "dev" }),
    );
    fs.mkdirSync(path.join(root, "design"), { recursive: true });
    fs.writeFileSync(path.join(root, "design", "kk-design.pen"), "{}");

    writeDesktopReleaseReceipt(root);
    const receipt = readDesktopReleaseReceipt(root);
    assert.ok(receipt);
    assert.equal(receipt.desktopVersion, "2.1.43");
    assert.equal(receipt.channel, "dev");
    assert.match(receipt.penSha256, /^[a-f0-9]{64}$/);
    assert.equal(typeof receipt.builtAt, "string");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

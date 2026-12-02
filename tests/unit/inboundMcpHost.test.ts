import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
  symlinkSync,
} from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { runInboundConfig } from "../../scripts/agent/inbound-config-host.mjs";

function fixture(t: import("node:test").TestContext) {
  const dir = mkdtempSync(path.join(tmpdir(), "kk-inbound-host-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const options = {
    homeDir: path.join(dir, "home"),
    projectDir: path.join(dir, "project"),
    stateDir: path.join(dir, "state"),
    key: randomBytes(32).toString("hex"),
  };
  mkdirSync(options.homeDir);
  mkdirSync(options.projectDir);
  return {
    dir,
    options,
    run: (request: unknown) => runInboundConfig(options, request),
  };
}
const url = "http://127.0.0.1:8190/mcp";
function set(targetId: string, enabled: boolean, address = url) {
  return { action: "set", targetId, enabled, url: address };
}

test("host applies each of six targets, reflects shared files, disables and undoes", (t) => {
  const { options, run } = fixture(t);
  const raw =
    '{ "mcpServers": {"my-server":{"url":"http://localhost:42","note":"fixture-secret-text"}} }\n';
  const user = path.join(options.homeDir, ".claude.json");
  writeFileSync(user, raw);
  for (const id of [
    "claude-code-user",
    "codebuddy-enterprise-user",
    "codex-cli-user",
    "claude-code-project",
    "codebuddy-enterprise-project",
    "codex-cli-project",
  ]) {
    const result = run(set(id, true));
    assert.equal(result.ok, true);
    assert.equal(
      result.targets?.find((target) => target.id === id)?.status,
      "on",
    );
  }
  assert.equal(
    run({ action: "inspect" }).targets?.filter(
      (target) => target.status === "on",
    ).length,
    6,
  );
  const encrypted = readFileSync(
    path.join(options.stateDir, "inbound-mcp.enc"),
    "utf8",
  );
  assert.doesNotMatch(encrypted, /fixture-secret-text|mcpServers/);
  assert.equal(
    run(set("codebuddy-enterprise-project", false)).targets?.filter(
      (target) => target.status === "on",
    ).length,
    4,
  );
  assert.equal(
    run({ action: "undo" }).targets?.filter((target) => target.status === "on")
      .length,
    6,
  );
  assert.equal(run(set("claude-code-user", false)).ok, true);
  assert.match(readFileSync(user, "utf8"), /my-server/);
  assert.doesNotMatch(readFileSync(user, "utf8"), /kk-studio/);
  assert.equal(run({ action: "undo" }).ok, true);
});

test("upgrades a managed Codex entry using only an environment variable name and undoes the upgrade", (t) => {
  const { options, run } = fixture(t);
  const standard = set("codex-cli-project", true);
  const paired = { ...standard, paired: true };
  const config = path.join(options.projectDir, ".codex", "config.toml");
  assert.equal(run(standard).ok, true);
  const before = readFileSync(config, "utf8");
  assert.equal(run(paired).ok, true);
  assert.match(
    readFileSync(config, "utf8"),
    /bearer_token_env_var = "KK_DESIGN_MCP_TOKEN"/,
  );
  assert.equal(run(paired).ok, true);
  assert.equal(run({ action: "undo" }).ok, true);
  assert.equal(readFileSync(config, "utf8"), before);
  assert.equal(
    run({ ...paired, url: "http://127.0.0.1:8190/other" }).ok,
    false,
  );
  assert.equal(run({ ...paired, targetId: "claude-code-user" }).ok, false);
});

test("undo restores exact prior contents, and refuses when another program edits them", (t) => {
  const { options, run } = fixture(t);
  const file = path.join(options.homeDir, ".claude.json");
  const original = '{\r\n  "mcpServers": {}\r\n}\r\n';
  writeFileSync(file, original);
  assert.equal(run(set("claude-code-user", true)).ok, true);
  const withManaged = readFileSync(file, "utf8");
  writeFileSync(file, withManaged + "\n");
  assert.equal(run({ action: "undo" }).ok, false);
  assert.equal(readFileSync(file, "utf8"), withManaged + "\n");
  writeFileSync(file, withManaged);
  assert.equal(run({ action: "undo" }).ok, true);
  assert.equal(readFileSync(file, "utf8"), original);
  assert.equal(run(set("codex-cli-project", true)).ok, true);
  const newFile = path.join(options.projectDir, ".codex", "config.toml");
  assert.equal(existsSync(newFile), true);
  assert.equal(run({ action: "undo" }).ok, true);
  assert.equal(existsSync(newFile), false);
});

test("rejects target and endpoint not in scope and never takes ownership of a foreign entry", (t) => {
  const { dir, options, run } = fixture(t);
  const file = path.join(options.homeDir, ".claude.json");
  const foreign = JSON.stringify({
    mcpServers: { "kk-studio": { type: "http", url } },
  });
  writeFileSync(file, foreign);
  assert.equal(run(set("claude-code-user", true)).ok, false);
  assert.equal(run(set("no-such-target", true)).ok, false);
  assert.equal(
    run(set("codex-cli-user", true, url + "?token=fixture")).ok,
    false,
  );
  assert.equal(readFileSync(file, "utf8"), foreign);
  assert.equal(run({ action: "inspect" }).undoAvailable, false);
  mkdirSync(path.join(dir, "outside"));
  symlinkSync(
    path.join(dir, "outside"),
    path.join(options.projectDir, ".codex"),
    "junction",
  );
  assert.equal(run(set("codex-cli-project", true)).ok, false);
  assert.equal(existsSync(path.join(dir, "outside", "config.toml")), false);
});

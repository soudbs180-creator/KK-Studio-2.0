import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { writeDesktopRelease } from "../../deploy/desktop-release.mjs";

test("官网安装包与更新清单使用同一不可变版本，并验证签名版本字段", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "kk-design-update-feed-"));
  try {
    const sig = path.join(dir, "release.sig");
    const signature = Buffer.from(
      "untrusted comment: test\nsample\ntrusted comment: timestamp:0\tfile:fixture.exe\tversion:2.2.0\nsample",
    ).toString("base64");
    await writeFile(sig, signature);
    await assert.rejects(
      writeDesktopRelease(dir, "owner/kk-design", "2.2.1", sig),
      /签名/,
    );
    await assert.rejects(
      writeDesktopRelease(dir, "owner/<script>", "2.2.0", sig),
      /仓库/,
    );
    await writeDesktopRelease(dir, "owner/kk-design", "2.2.0", sig);
    const feed = JSON.parse(
      await readFile(path.join(dir, "updates/latest.json"), "utf8"),
    );
    const pkg = feed.platforms["windows-x86_64"];
    assert.equal(
      pkg.url,
      "https://github.com/owner/kk-design/releases/download/v2.2.0/KK.Design_x64-setup.exe",
    );
    assert.equal(pkg.signature, signature);
    assert.deepEqual(pkg, feed.platforms["windows-x86_64-nsis"]);
    assert.ok(
      (await readFile(path.join(dir, "download/index.html"), "utf8")).includes(
        pkg.url,
      ),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("手动签名桌面包必须来自主线，并且不触发网站发布", async () => {
  const workflow = await readFile(
    new URL("../../.github/workflows/kk-design-release.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /^  workflow_dispatch:/m);
  assert.match(
    workflow,
    /\$env:GITHUB_REF -cne "refs\/heads\/\$env:DEFAULT_BRANCH"/,
  );
  assert.match(workflow, /  publish:\s+if: github.event_name == 'push'/);
  assert.match(
    workflow,
    /\$output = Join-Path \$env:RUNNER_TEMP 'desktop-release'/,
  );
  assert.match(workflow, /client:installer:receipt -- \$package \$output/);
  assert.match(workflow, /client:installer:verify.*installer-receipt\.json/);
  assert.match(workflow, /verify-desktop:\s+needs: desktop/);
  assert.match(
    workflow,
    /minisign -Vm desktop-release\/KK\.Design_x64-setup\.exe/,
  );
  assert.match(workflow, /publish:[\s\S]*?needs: verify-desktop/);
});

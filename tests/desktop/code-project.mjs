import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  unlinkSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const exe = resolve(process.argv[2]);
const dir = mkdtempSync(join(process.argv[3] || tmpdir(), "kk-code-"));
const source = join(dir, "中文 工程");
const dest = join(dir, "恢复");
const archive = join(source, "第一次.kkcode");
mkdirSync(source);
mkdirSync(dest);
mkdirSync(join(source, "src"));
mkdirSync(join(source, "node_modules"));
const run = (action, root, file) =>
  execFileSync(exe, ["--code-project", action, root, file], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
const write = (file, text) => writeFileSync(join(source, file), text);
const original = Buffer.from("export const 文本 = '版本一';\n");
write("src/代码.ts", original);
write("删除.txt", "before");
write(".env", "test-only");
write("node_modules/ignored.js", "test-only");
run("checkpoint", source, archive);
assert.equal(
  spawnSync(exe, ["--code-project", "checkpoint", source, archive]).status,
  1,
);
assert.deepEqual(JSON.parse(run("status", source, archive)), {
  added: [],
  modified: [],
  removed: [],
});
write("src/代码.ts", "new version");
unlinkSync(join(source, "删除.txt"));
write("added.ts", "new file");
const changed = JSON.parse(run("status", source, archive));
assert.deepEqual(changed, {
  added: ["added.ts"],
  modified: ["src/代码.ts"],
  removed: ["删除.txt"],
});
run("restore", dest, archive);
const restored = join(dest, readdirSync(dest)[0]);
assert.deepEqual(readFileSync(join(restored, "src/代码.ts")), original);
assert.equal(readFileSync(join(restored, "删除.txt"), "utf8"), "before");
assert.equal(existsSync(join(restored, ".env")), false);
assert.equal(existsSync(join(restored, "node_modules")), false);
const broken = join(dir, "damaged.kkcode");
writeFileSync(broken, readFileSync(archive).subarray(0, 80));
assert.equal(
  spawnSync(exe, ["--code-project", "restore", dest, broken]).status,
  1,
);
assert.equal(readdirSync(dest).length, 1);
console.log(
  JSON.stringify(
    {
      dir,
      restored,
      changed,
      sourceBytesRecovered: original.length,
      rejectedDamaged: true,
    },
    null,
    2,
  ),
);

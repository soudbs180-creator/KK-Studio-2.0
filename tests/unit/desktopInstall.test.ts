import assert from "node:assert/strict";
import test from "node:test";
import { installDesktopUpdate } from "../../src/runtime/desktopInstall.ts";

test("下载或落盘失败会阻止安装，重试时先保存最新项目", async () => {
  const events: string[] = [];
  const update = {
    async download() {
      events.push("download");
    },
    async install() {
      events.push("install");
    },
  };
  await assert.rejects(
    installDesktopUpdate(update, async () => {
      events.push("save");
      throw Error("disk full");
    }),
    /disk full/,
  );
  assert.deepEqual(events, ["download", "save"]);
  events.length = 0;
  await assert.rejects(
    installDesktopUpdate(
      {
        ...update,
        async download() {
          throw Error("invalid signature");
        },
      },
      async () => {
        events.push("save");
      },
    ),
    /signature/,
  );
  assert.deepEqual(events, []);
  await installDesktopUpdate(update, async () => {
    events.push("save");
  });
  assert.deepEqual(events, ["download", "save", "install"]);
});

test("自动下载的更新包仍须保存项目才可安装，并且不会重复下载", async () => {
  const events: string[] = [];
  await installDesktopUpdate(
    {
      async download() {
        events.push("download");
      },
      async install() {
        events.push("install");
      },
    },
    async () => {
      events.push("save");
    },
    true,
  );
  assert.deepEqual(events, ["save", "install"]);
});

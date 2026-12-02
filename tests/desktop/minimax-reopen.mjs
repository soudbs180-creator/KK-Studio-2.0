import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

import {
  graph,
  checkLibraryDrag,
  checkChatDrag,
  seedChatFixture,
} from "./minimax-media-drag.mjs";

const executable = process.argv[2];
assert.ok(
  executable && path.isAbsolute(executable),
  "Supply the built KK Design executable",
);
const root = await mkdtemp(path.join(tmpdir(), "kk-design-desktop-"));
const data = path.join(root, "data");
await mkdir(data);

async function isolated(action) {
  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const privateDesktop =
    process.platform === "win32" &&
    process.env.KK_DESIGN_PRIVATE_DESKTOP === "1";
  const args = ["--data-dir", data];
  const launcher = fileURLToPath(
    new URL("./windows-private-desktop.py", import.meta.url),
  );
  const proc = spawn(
    privateDesktop ? "python" : executable,
    privateDesktop ? [launcher, executable, ...args] : args,
    {
      windowsHide: true,
      stdio: privateDesktop ? ["pipe", "ignore", "inherit"] : "ignore",
      env: {
        ...process.env,
        WEBVIEW2_USER_DATA_FOLDER: path.join(root, "webview"),
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
          "--remote-debugging-port=" +
          port +
          " --remote-debugging-address=127.0.0.1",
      },
    },
  );
  let browser;
  try {
    for (let i = 0; i < 90; i++) {
      if (proc.exitCode !== null)
        throw new Error(
          "KK Design exited before renderer startup: " + proc.exitCode,
        );
      try {
        browser = await chromium.connectOverCDP("http://127.0.0.1:" + port, {
          timeout: 1100,
        });
        break;
      } catch {
        await delay(500);
      }
    }
    assert.ok(browser, "Isolated WebView did not start");
    const page =
      browser.contexts()[0].pages()[0] ??
      (await browser.contexts()[0].waitForEvent("page"));
    await page.waitForFunction(
      () => window.__TAURI_INTERNALS__ && document.readyState === "complete",
      null,
      { timeout: 30000 },
    );
    return await action(page);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (proc.exitCode === null) {
      const done = once(proc, "exit");
      if (privateDesktop) proc.stdin.end();
      else proc.kill();
      await done;
    }
  }
}

const observation = await isolated(async (page) => {
  if (process.env.KK_DESIGN_VERIFY_AGENT === "1") {
    const status = await page.evaluate(async () => {
      const native = window.__TAURI_INTERNALS__;
      try {
        await native.invoke("agent_runtime_start");
        const status = await native.invoke("agent_runtime_status");
        return {
          available: status.available,
          running: status.running,
          healthy: status.healthy,
        };
      } finally {
        await native.invoke("agent_runtime_stop");
      }
    });
    assert.deepEqual(status, { available: true, running: true, healthy: true });
  }
  const entry = page
    .getByRole("button", { name: /继续已有 MiniMax 项目/ })
    .first();
  await entry.click({ timeout: 20000 });
  const list = page.locator(".minimax-project-list");
  const expectReturned = process.env.KK_DESIGN_VERIFY_RETURNED === "1";
  if (expectReturned) {
    await list.getByRole("button", { name: "选择导出包" }).click();
    console.log("Select the synthetic package exported by MiniMax 4.0.15.");
  } else if (process.env.KK_DESIGN_COPY_PROJECT) {
    const copy = path.resolve(process.env.KK_DESIGN_COPY_PROJECT);
    const isolatedProfile = path.dirname(path.dirname(copy));
    assert.equal(path.basename(copy), "KK isolated V3");
    assert.equal(
      path.resolve(process.env.APPDATA),
      path.join(isolatedProfile, "fixture", "roaming"),
    );
    assert.equal(process.env.KK_DESIGN_PRIVATE_DESKTOP, "1");
    assert.equal(
      path.resolve(process.env.KK_MINIMAX_DATA_DIR),
      path.join(isolatedProfile, "fixture", "roaming", "@hilo", "desktop"),
    );
    await list
      .locator("button[title]")
      .filter({ hasText: path.basename(copy) })
      .first()
      .click();
  } else if (process.env.KK_DESIGN_VERIFY_DRAG === "1") {
    await list
      .locator("button[title]")
      .filter({ hasText: "KK Design Exchange T-3" })
      .first()
      .click();
    console.log(JSON.stringify({ recentProjectListedAndSelected: true }));
  } else {
    await list.locator("button[title]").first().click();
  }
  const open = list.getByRole("button", { name: "在 KK 中继续" }).first();
  await open
    .waitFor({ timeout: expectReturned ? 120000 : 25000 })
    .catch(async (error) => {
      const alert = await list
        .getByRole("alert")
        .first()
        .textContent({ timeout: 500 })
        .catch(() => "");
      throw new Error(alert || error.message);
    });
  await open.click();
  const canvas = page.locator("[data-testid=infinite-canvas]");
  await canvas.waitFor({ timeout: 15000 }).catch(async () => {
    const msg = await page
      .locator(".minimax-project-list [role=alert]")
      .textContent({ timeout: 800 })
      .catch(() => "");
    throw new Error("Failed to open imported canvas: " + msg);
  });
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const { snapshot } = await window.__TAURI_INTERNALS__.invoke(
            "read_creation_snapshot",
          );
          return snapshot?.projects?.some(
            (p) => p.id === snapshot.activeProjectId && p.id.startsWith("mm-"),
          );
        }),
      { timeout: 12000 },
    )
    .toBe(true);
  if (expectReturned) {
    const returned = await page.evaluate(async () => {
      const s = (
        await window.__TAURI_INTERNALS__.invoke("read_creation_snapshot")
      ).snapshot;
      const p = s.projects.find((p) => p.id === s.activeProjectId);
      return {
        matches: p.items.some(
          (item) =>
            (item.result?.text ?? item.prompt) ===
            "Edited in MiniMax Design 4.0.15\n",
        ),
        image: p.items.find((item) => item.kind === "image")?.assetId,
        edges: p.canvas.edges.length,
        nodes: p.items.length,
      };
    });
    assert.deepEqual(returned, {
      matches: true,
      image: "asset-b0e3977d5de10487e1bc3e2c",
      edges: 1,
      nodes: 2,
    });
  }
  if (process.env.KK_DESIGN_VERIFY_DRAG === "1") {
    await checkLibraryDrag(page, canvas);
  }
  const node = canvas.locator("[data-canvas-node]:not([data-locked])").first();
  const nodeId = await node.getAttribute("data-node-id");
  const before = await page.evaluate(async (id) => {
    const s = (
      await window.__TAURI_INTERNALS__.invoke("read_creation_snapshot")
    ).snapshot;
    return s.projects.find((p) => p.id === s.activeProjectId).canvas.positions[
      id
    ];
  }, nodeId);
  await node.press("ArrowRight");
  await expect
    .poll(async () => (await graph(page)).positions[nodeId]?.x, {
      timeout: 12000,
    })
    .toBe(before.x + 8);
  if (process.env.KK_DESIGN_COPY_PROJECT) {
    await expect(
      page.getByRole("button", { name: "保存原工程", exact: true }),
    ).toBeEnabled();
    await node.press("Control+s");
    await expect(page.getByText("已保存到原工程", { exact: true })).toBeVisible(
      { timeout: 10000 },
    );
    console.log(
      JSON.stringify({
        inPlaceKeyboardSave: true,
        nodeId,
        expectedX: before.x + 8,
      }),
    );
  }
  return await page.evaluate(async () => {
    const s = (
      await window.__TAURI_INTERNALS__.invoke("read_creation_snapshot")
    ).snapshot;
    const p = s.projects.find((p) => p.id === s.activeProjectId);
    return {
      id: p.id,
      nodes: p.items.length,
      edges: p.canvas.edges.length,
      positions: JSON.stringify(p.canvas.positions),
      chats: Object.keys(p.chats ?? {}).length,
    };
  });
});
await isolated(async (page) => {
  const s = await page.evaluate(
    async () =>
      (await window.__TAURI_INTERNALS__.invoke("read_creation_snapshot"))
        .snapshot,
  );
  const p = s.projects.find((p) => p.id === observation.id);
  assert.ok(p);
  assert.equal(p.items.length, observation.nodes);
  assert.equal(p.canvas.edges.length, observation.edges);
  assert.equal(JSON.stringify(p.canvas.positions), observation.positions);
  assert.equal(s.projects.filter((q) => q.id === p.id).length, 1);
});
if (process.env.KK_DESIGN_VERIFY_DRAG === "1") {
  await seedChatFixture(data, observation.id);
  const finalGraph = await isolated(async (page) => {
    await checkChatDrag(page);
    await checkLibraryDrag(page, page.getByTestId("infinite-canvas"));
    return graph(page);
  });
  await isolated(async (page) => {
    assert.deepEqual(await graph(page), finalGraph);
  });
  console.log(JSON.stringify({ reopenedAfterBothDrags: true }));
}
console.log(
  JSON.stringify({
    desktopOpened: true,
    edited: true,
    packagedAgentHealthy:
      process.env.KK_DESIGN_VERIFY_AGENT === "1" ? true : undefined,
    restarted: true,
    returnedFromMiniMax:
      process.env.KK_DESIGN_VERIFY_RETURNED === "1" ? true : undefined,
    nodes: observation.nodes,
    edges: observation.edges,
    chats: observation.chats,
  }),
);

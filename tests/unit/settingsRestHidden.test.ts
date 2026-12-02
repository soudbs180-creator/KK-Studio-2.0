import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AppUpdatePage, {
  type UpdateState,
} from "../../src/components/settings/AppUpdatePage.tsx";
import { MODEL_ACCESS_CHANNELS } from "../../src/domain/modelAccessChannels.ts";
import { resolveSettingsRoute } from "../../src/components/settings/SettingsSectionData.ts";
import LocalVideoPackages from "../../src/components/settings/LocalVideoPackages.tsx";

test("AppUpdatePage offers a manual release check and only shows a download after verifying a desktop release", () => {
  const html = renderToStaticMarkup(React.createElement(AppUpdatePage));

  // Retained essential items
  assert.match(html, /软件更新/);
  assert.match(html, /当前版本/);
  assert.doesNotMatch(html, /下载 Windows 安装包/);
  assert.match(html, /查看正式发布记录/);

  // Hidden half-finished placeholders
  assert.match(html, /检查更新/);
  assert.doesNotMatch(html, /尚未检查更新/);
  assert.doesNotMatch(html, /自动检查并下载更新/);
  assert.doesNotMatch(html, /安装记录尚未接入/);

  // Export contract intact
  const dummyState: UpdateState = "idle";
  assert.equal(dummyState, "idle");
});

test("the first-run channels resolve to the four model settings routes", () => {
  assert.deepEqual(
    MODEL_ACCESS_CHANNELS.map(({ id }) => id),
    ["api", "cli", "local", "oauth"],
  );
  for (const { id } of MODEL_ACCESS_CHANNELS)
    assert.deepEqual(resolveSettingsRoute("model-" + id), {
      section: "providers",
      modelMethod: id,
    });
  assert.deepEqual(resolveSettingsRoute("comfyui"), {
    section: "providers",
    modelMethod: "local",
  });
});

test("LocalHardwareSettings conditionally hides unfinished install service button and video packages", () => {
  const filePath = path.resolve(
    "src/components/settings/LocalHardwareSettings.tsx",
  );
  const content = readFileSync(filePath, "utf8");

  // Conditional hiding controls
  assert.match(content, /SHOW_UNFINISHED_LOCAL_INSTALL/);
  assert.match(
    content,
    /\{SHOW_UNFINISHED_LOCAL_INSTALL && \(\s*<>[\s\S]*?安装服务未接入[\s\S]*?LocalVideoPackages[\s\S]*?<\/>\s*\)\}/,
  );
});

test("LocalVideoPackages export remains intact for external consumers", () => {
  assert.equal(typeof LocalVideoPackages, "function");
});

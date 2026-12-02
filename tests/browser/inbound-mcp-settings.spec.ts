import { expect, test } from "@playwright/test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { runInboundConfig } from "../../scripts/agent/inbound-config-host.mjs";
import { openSettingsSection } from "./helpers";

test.use({ actionTimeout: 7000 });

for (const width of [320, 390]) {
  test(`入站 MCP 在 ${width}px 切换六目标、保留失败状态并一键撤销`, async ({
    page,
  }, info) => {
    test.setTimeout(45_000);
    const dir = mkdtempSync(path.join(tmpdir(), "kk-inbound-browser-"));
    const homeDir = path.join(dir, "home");
    const projectDir = path.join(dir, "project");
    const options = {
      homeDir,
      stateDir: path.join(dir, "state"),
      key: randomBytes(32).toString("hex"),
    };
    mkdirSync(homeDir);
    mkdirSync(projectDir);
    const original =
      '{\n  "mcpServers": {"user-existing":{"type":"stdio","command":"node"}}\n}\n';
    const shared = path.join(projectDir, ".mcp.json");
    writeFileSync(shared, original);
    let selected = false;
    try {
      await page.setViewportSize({ width, height: 844 });
      await page.exposeBinding("inboundHost", (_source, request) => {
        if (request === "pick") {
          selected = true;
          return true;
        }
        return runInboundConfig(
          { ...options, projectDir: selected ? projectDir : undefined },
          request,
        );
      });
      await page.goto("/");
      await expect(page.getByLabel("创作提示词")).toBeVisible();
      await page.evaluate(() => {
        const host = (
          window as unknown as {
            inboundHost(request: unknown): Promise<unknown>;
          }
        ).inboundHost;
        Object.assign(window, {
          isTauri: true,
          __TAURI_INTERNALS__: {
            invoke: async (cmd: string, args: { request?: unknown } = {}) => {
              if (cmd === "configure_inbound_mcp") return host(args.request);
              if (cmd === "select_inbound_mcp_project") return host("pick");
              if (cmd === "read_provider_config")
                return { status: "missing", revision: null, connections: [] };
              if (cmd === "credential_get") return null;
              throw Error("Unexpected fixture command: " + cmd);
            },
          },
        });
      });
      await openSettingsSection(page, "扩展与工具");
      await page
        .getByRole("button", { name: "配置 MCP 连接", exact: true })
        .click();
      const section = page.getByRole("region", {
        name: "入站 MCP",
        exact: true,
      });
      const toggle = (name: string) =>
        section.getByRole("switch", { name, exact: true });
      const user = toggle("Claude Code · 用户级");
      const claudeProject = toggle("Claude Code · 项目级");
      const buddyProject = toggle("CodeBuddy Enterprise · 项目级");
      const codexProject = toggle("Codex CLI · 项目级");
      await expect(section.getByRole("switch")).toHaveCount(6);
      await expect(claudeProject).toBeDisabled();
      await section.getByRole("button", { name: "选择项目目录" }).click();
      await expect(claudeProject).toBeEnabled();
      await user.click();
      await expect(section.getByRole("alert")).toContainText(
        "请输入本机 MCP 服务",
      );
      await expect(user).toHaveAttribute("aria-checked", "false");
      const address = "http://127.0.0.1:18091/mcp";
      await section
        .getByRole("textbox", { name: "本机 MCP 服务地址" })
        .fill(address);
      for (const name of [
        "Claude Code · 用户级",
        "CodeBuddy Enterprise · 用户级",
        "Codex CLI · 用户级",
        "Claude Code · 项目级",
        "Codex CLI · 项目级",
      ]) {
        const current = toggle(name);
        await current.click();
        await expect(current).toHaveAttribute("aria-checked", "true");
      }
      await expect(buddyProject).toHaveAttribute("aria-checked", "true");
      expect(readFileSync(shared, "utf8")).toContain("user-existing");
      const conflict = readFileSync(shared, "utf8").replace(
        address,
        "http://localhost:1888/mcp",
      );
      writeFileSync(shared, conflict);
      await buddyProject.click();
      await expect(section.getByRole("alert")).toContainText("其他程序修改");
      await expect(section.getByRole("alert")).toBeInViewport();
      await expect(claudeProject).toBeDisabled();
      expect(readFileSync(shared, "utf8")).toBe(conflict);
      await info.attach("conflict-state", {
        body: await page.screenshot(),
        contentType: "image/png",
      });
      const undo = section.getByRole("button", { name: "撤销上次配置" });
      await undo.click();
      await expect(codexProject).toHaveAttribute("aria-checked", "false");
      expect(existsSync(path.join(projectDir, ".codex", "config.toml"))).toBe(
        false,
      );
      expect(readFileSync(shared, "utf8")).toBe(conflict);
      await expect(undo).toBeDisabled();
      writeFileSync(
        shared,
        conflict.replace("http://localhost:1888/mcp", address),
      );
      await section.getByRole("button", { name: "刷新入站状态" }).click();
      await expect(buddyProject).toHaveAttribute("aria-checked", "true");
      await codexProject.click();
      await expect(codexProject).toHaveAttribute("aria-checked", "true");
      for (const current of [
        user,
        toggle("CodeBuddy Enterprise · 用户级"),
        toggle("Codex CLI · 用户级"),
        claudeProject,
        buddyProject,
        codexProject,
      ]) {
        await current.click();
        await expect(current).toHaveAttribute("aria-checked", "false");
        await undo.click();
        await expect(current).toHaveAttribute("aria-checked", "true");
        await expect(undo).toBeDisabled();
      }
      expect(readFileSync(shared, "utf8")).toContain("user-existing");
      expect(
        await section.evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

let fixtureScript: string;
let toolbarStyles: string;

test.beforeAll(async () => {
  const bundle = await build({
    stdin: {
      resolveDir: fileURLToPath(new URL("../..", import.meta.url)),
      loader: "tsx",
      contents: `
      import { useState, type ComponentType } from "react";
      import { createRoot } from "react-dom/client";
      import CanvasToolbar, { type CanvasToolbarProps } from "./src/components/canvas/CanvasToolbar";

      function AlternateToolbar({ tool, addOpen, onToolChange, onAdd, onOpen }: CanvasToolbarProps) {
        return (
          <div role="toolbar" aria-label="替代画布工具">
            <button aria-expanded={addOpen} onClick={(event) => onAdd(event.currentTarget)}>
              添加资源
            </button>
            <button aria-pressed={tool === "hand"} onClick={() => onToolChange(tool === "hand" ? "select" : "hand")}>
              切换工具
            </button>
            <button onClick={() => onOpen("assets")}>资源管理</button>
          </div>
        );
      }

      function Host() {
        const [alternate, setAlternate] = useState(false);
        const [tool, setTool] = useState<CanvasToolbarProps["tool"]>("select");
        const [addOpen, setAddOpen] = useState(false);
        const [actions, setActions] = useState<string[]>([]);
        const Toolbar: ComponentType<CanvasToolbarProps> = alternate ? AlternateToolbar : CanvasToolbar;
        function record(action: string) {
          setActions((previous) => [...previous, action]);
        }
        return (
          <div className="canvas" style={{ height: "100vh" }}>
            <button onClick={() => setAlternate(true)}>替换工具栏</button>
            <output data-testid="host-actions">{JSON.stringify(actions)}</output>
            <Toolbar
              tool={tool}
              addOpen={addOpen}
              onToolChange={(value) => { setTool(value); record("tool:" + value); }}
              onAdd={(trigger) => { setAddOpen((open) => !open); record("add:" + trigger.tagName + ":" + trigger.getAttribute("aria-expanded")); }}
              onOpen={(view) => record("open:" + view)}
            />
          </div>
        );
      }
      createRoot(document.getElementById("root")!).render(<Host />);
      `,
    },
    bundle: true,
    platform: "browser",
    jsx: "automatic",
    format: "iife",
    loader: { ".css": "empty" },
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  });
  fixtureScript = bundle.outputFiles[0].text;
  toolbarStyles = (
    await Promise.all(
      [
        "tokens.css",
        "global.css",
        "ui-tokens.css",
        "workspace.css",
        "canvas-tools.css",
      ].map((file) =>
        readFile(new URL("../../src/styles/" + file, import.meta.url), "utf8"),
      ),
    )
  ).join("\n");
});

async function mount(page: Page): Promise<void> {
  await page.setContent('<!doctype html><div id="root"></div>');
  await page.addStyleTag({ content: toolbarStyles });
  await page.addScriptTag({ content: fixtureScript });
}

test("the replacement toolbar uses the same actions and retains host state", async ({
  page,
}) => {
  await mount(page);
  const original = page.getByRole("toolbar", { name: "画布工具", exact: true });
  const originalAdd = original.getByRole("button", {
    name: "添加资源",
    exact: true,
  });
  await originalAdd.click();
  await expect(originalAdd).toHaveAttribute("aria-expanded", "true");
  await original
    .getByRole("button", { name: "展开画布工具", exact: true })
    .click();
  await original
    .getByRole("menuitemradio", { name: "小手工具", exact: true })
    .click();
  await original.getByRole("button", { name: "资源管理", exact: true }).click();

  await page.getByRole("button", { name: "替换工具栏", exact: true }).click();
  await expect(original).toHaveCount(0);
  const alternate = page.getByRole("toolbar", {
    name: "替代画布工具",
    exact: true,
  });
  const alternateAdd = alternate.getByRole("button", {
    name: "添加资源",
    exact: true,
  });
  const alternateTool = alternate.getByRole("button", {
    name: "切换工具",
    exact: true,
  });
  await expect(alternateAdd).toHaveAttribute("aria-expanded", "true");
  await expect(alternateTool).toHaveAttribute("aria-pressed", "true");
  await alternateAdd.click();
  await alternateTool.click();
  await alternate
    .getByRole("button", { name: "资源管理", exact: true })
    .click();
  await expect(alternateAdd).toHaveAttribute("aria-expanded", "false");
  await expect(alternateTool).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("host-actions")).toHaveText(
    JSON.stringify([
      "add:BUTTON:false",
      "tool:hand",
      "open:assets",
      "add:BUTTON:true",
      "tool:select",
      "open:assets",
    ]),
  );
});

for (const viewport of [
  { width: 390, height: 250 },
  { width: 844, height: 390 },
]) {
  test(`default toolbar menus are keyboard accessible at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await mount(page);
    const toolToggle = page.getByRole("button", {
      name: "展开画布工具",
      exact: true,
    });
    await toolToggle.focus();
    await page.keyboard.press("Enter");
    const select = page.getByRole("menuitemradio", {
      name: "移动工具",
      exact: true,
    });
    const hand = page.getByRole("menuitemradio", {
      name: "小手工具",
      exact: true,
    });
    await expect(select).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(hand).toBeFocused();
    await page.keyboard.press("Home");
    await expect(select).toBeFocused();
    await page.keyboard.press("End");
    await expect(hand).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(hand).toHaveCount(0);
    await expect(toolToggle).toBeFocused();

    const helpToggle = page.getByRole("button", {
      name: "帮助与快捷键",
      exact: true,
    });
    await helpToggle.click();
    const menu = page.getByRole("menu", { name: "帮助与快捷键", exact: true });
    await expect(menu).toBeVisible();
    const bounds = await menu.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
    await page.keyboard.press("End");
    await expect(
      menu.getByRole("menuitem", { name: "快捷按键" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveCount(0);
    await expect(helpToggle).toBeFocused();
    await expect(page.getByTestId("host-actions")).toHaveText(
      '["open:shortcuts"]',
    );
  });
}

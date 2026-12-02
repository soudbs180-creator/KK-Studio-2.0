import { expect, test, type Page, type Locator } from "@playwright/test";
import {
  ACCENTS,
  contrast,
  cssRgb,
  themeTokens,
} from "../helpers/designSystem.ts";

import {
  expandSidebar,
  openOfficialApi,
  selectSettingsSection,
} from "./helpers";

const pages = ["项目库", "扩展"];
test.use({ reducedMotion: "reduce" });

test("sidebar SVG marks remain distinguishable in both themes", async ({
  page,
}) => {
  await page.goto("/");
  await expandSidebar(page);
  for (const theme of ["dark", "light"]) {
    await appearance(page, theme, "default");
    for (const selector of [
      ".sidebar-icon-archive svg",
      ".sidebar-icon-skill svg",
      ".sidebar .brand [data-brand-logo]",
    ]) {
      const pixels = await page.locator(selector).evaluate(async (element) => {
        if (element instanceof SVGElement) {
          const shape = element.querySelector(
            "path,rect,circle,line,polyline,polygon",
          );
          if (!shape) throw new Error("Icon has no visible SVG geometry");
          const box = element.getBoundingClientRect();
          const brand = element.hasAttribute("data-brand-logo");
          const size = brand ? 24 : 16;
          if (box.width !== size || box.height !== size)
            throw new Error(`Sidebar glyph must use its ${size}px source slot`);
          if (brand) {
            const visible = shape.getBoundingClientRect();
            const ratio = Math.max(visible.width, visible.height) / size;
            if (Math.abs(ratio - 0.8) > 0.02)
              throw new Error("Brand mark must fill 80% of its source slot");
          }
          return {
            mark: brand
              ? getComputedStyle(shape).fill
              : getComputedStyle(shape).stroke,
            bg: getComputedStyle(element.closest(".sidebar")!).backgroundColor,
          };
        }
        const img = element as HTMLImageElement;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth * 4;
        canvas.height = img.naturalHeight * 4;
        const ctx = canvas.getContext("2d")!;
        ctx.filter = getComputedStyle(img).filter;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const counts = new Map<string, number>();
        for (let i = 0; i < rgba.length; i += 4) {
          if (rgba[i + 3] < 128) continue;
          const rgb = `rgb(${rgba[i]}, ${rgba[i + 1]}, ${rgba[i + 2]})`;
          counts.set(rgb, (counts.get(rgb) ?? 0) + rgba[i + 3]);
        }
        return {
          mark: [...counts].sort((a, b) => b[1] - a[1])[0]?.[0],
          bg: getComputedStyle(img.closest(".sidebar")!).backgroundColor,
        };
      });
      expect(pixels.mark).toBeTruthy();
      await test.info().attach(`${theme}-${selector}`, {
        contentType: "application/json",
        body: JSON.stringify(pixels),
      });
      expect
        .soft(contrast(pixels.mark!, pixels.bg), `${theme} ${selector}`)
        .toBeGreaterThanOrEqual(3);
    }
  }
});

async function navigate(page: Page, name: string) {
  await page
    .locator(".sidebar")
    .getByRole("button", {
      name,
      exact: true,
    })
    .click();
  await expect(page.locator(".catalog-page")).toBeVisible();
  // Narrow navigation is an overlay. Dismiss it through the public Escape
  // interaction before operating the underlying page.
  if (await page.locator(".sidebar.is-narrow:not(.is-collapsed)").count()) {
    await page.keyboard.press("Escape");
    await expect(page.locator(".sidebar")).toHaveClass(/is-collapsed/);
  }
}

for (const width of [390, 1920]) {
  test(`settings sections keep shared fields and reachable content at ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 844 });
    await page.goto("/");
    await page.emulateMedia({ reducedMotion: "reduce" });
    const opener =
      width === 390
        ? page
            .getByRole("navigation", { name: "主导航" })
            .getByRole("button", { name: "设置", exact: true })
        : page.getByRole("button", { name: "打开设置", exact: true });
    await opener.click();
    const dialog = page.getByRole("region", { name: "设置" });
    for (const theme of ["dark", "light"]) {
      await appearance(page, theme, "default");
      for (const section of [
        "个人资料",
        "套餐与用量",
        "快捷键管理",
        "数据与存储",
        "网络与代理",
        "记忆管理",
        "模型接入",
        "扩展与工具",
        "安全与隐私",
      ]) {
        const compactLabels: Record<string, string> = {
          快捷键管理: "快捷键",
          扩展与工具: "扩展与工具",
        };
        await selectSettingsSection(
          page,
          width === 390 ? (compactLabels[section] ?? section) : section,
        );
        const content = dialog.locator(".settings-content");
        await expect(content.locator("#settings-section-title")).toHaveText(
          section === "快捷键管理"
            ? "快捷键"
            : section === "模型接入"
              ? "连接与供应商"
              : section,
        );
        expect(
          await content.evaluate((el) => el.scrollWidth - el.clientWidth),
          `${theme}/${section} horizontal overflow`,
        ).toBeLessThanOrEqual(1);
        if (section === "模型接入") {
          await openOfficialApi(content);
          const methods = content.locator(".channel-segmented-tabs");
          await expect(methods.getByRole("tab")).toHaveCount(4);
          await expect(
            content.getByRole("tab", { name: "官方直连 API", exact: true }),
          ).toHaveAttribute("aria-selected", "true");
          await expect(
            content.getByRole("region", {
              name: "官方 API Key 配置",
              exact: true,
            }),
          ).toBeVisible();
          const advanced = content
            .locator("details.settings-usage-guide")
            .filter({ hasText: "展开连接名称与模型" });
          await expect(advanced).toBeVisible();
          await advanced.locator("summary").click();
          await expect(
            content.getByLabel("接口地址", { exact: true }),
          ).toBeEditable();
        }
        const fieldErrors = await content
          .locator(
            'input:not([type="file"]):not([type="checkbox"]):not([type="radio"]), select',
          )
          .evaluateAll((elements) =>
            elements
              .filter((el) => el.getClientRects().length)
              .flatMap((el) => {
                const visual = el.closest(".kk-input-container") ?? el;
                const css = getComputedStyle(visual);
                const expectedHeight = el.matches(".pen-settings-group select")
                  ? "44px"
                  : visual.classList.contains("kk-input--32")
                    ? "32px"
                    : visual.classList.contains("kk-input--40") ||
                        innerWidth <= 1200
                      ? "40px"
                      : "32px";
                return css.height === expectedHeight &&
                  css.borderRadius === "8px"
                  ? []
                  : [
                      {
                        label:
                          el.getAttribute("aria-label") ??
                          el.closest("label")?.textContent,
                        height: css.height,
                        radius: css.borderRadius,
                      },
                    ];
              }),
          );
        expect(fieldErrors, `${theme}/${section} shared fields`).toEqual([]);
        if (section === "扩展与工具") {
          await dialog
            .getByRole("button", { name: "配置 MCP 连接", exact: true })
            .click();
          await expect(
            dialog.locator(".settings-nav").locator('[aria-current="page"]'),
          ).toHaveCount(1);
          await expect(dialog.locator(".settings-mcp-add")).toHaveCSS(
            "border-radius",
            "20px",
          );
          await dialog.getByRole("button", { name: "返回扩展管理" }).click();
          await dialog.getByRole("button", { name: "管理技能" }).click();
          await expect(
            dialog.getByRole("tab", { name: "协作伙伴" }),
          ).toHaveCount(0);
          await dialog.getByRole("button", { name: "返回扩展管理" }).click();
          await dialog.getByRole("button", { name: "管理插件" }).click();
          const pluginRow = dialog.locator(".plugin-manager-row").first();
          if (await pluginRow.count()) {
            await expect(pluginRow).toHaveCSS("border-radius", "20px");
          } else {
            await expect(
              dialog
                .locator(".settings-empty-state")
                .filter({ hasText: "暂无插件" }),
            ).toBeVisible();
          }
          await page.screenshot({
            path: info.outputPath(`settings-plugins-${theme}-${width}.png`),
            animations: "disabled",
          });
        }
      }
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
}
async function appearance(page: Page, theme: string, accent: string) {
  await page.evaluate(
    ({ theme, accent }) => {
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.accent = accent;
    },
    { theme, accent },
  );
}
async function colors(control: Locator) {
  return control.evaluate((element) => {
    const style = getComputedStyle(element);
    let parent: Element | null = element;
    let background = style.backgroundColor;
    while (parent && /rgba\([^)]*,\s*0\)/.test(background)) {
      parent = parent.parentElement;
      if (parent) background = getComputedStyle(parent).backgroundColor;
    }
    return { text: style.color, background };
  });
}

for (const theme of ["dark", "light"]) {
  test(`${theme}: catalog contract reaches real pages and all accent consumers`, async ({
    page,
  }, info) => {
    test.setTimeout(60000);
    await page.goto("/");
    await navigate(page, "项目库");
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const name of pages) {
      await navigate(page, name);
      const section = page.locator(".catalog-page");
      await expect.soft(section.locator("h1")).toHaveCSS("font-size", "28px");
      await expect
        .soft(section.locator(".catalog-page-search"))
        .toHaveCSS("height", "40px");
      await expect
        .soft(section.locator(".catalog-page-search"))
        .toHaveCSS("border-radius", "8px");
      const cards = section.locator(
        ".catalog-card, .project-library-card, .project-library-action",
      );
      expect(await cards.count()).toBeGreaterThan(0);
      await expect
        .soft(cards.first())
        .toHaveCSS("border-radius", name === "扩展" ? "12px" : "20px");
      for (const accent of ACCENTS) {
        await page.mouse.move(0, 0);
        await appearance(page, theme, accent);
        const token = themeTokens(theme, accent);
        const primary = section
          .locator(
            ".catalog-page-actions :is(.primary-button,.kk-button--primary)",
          )
          .first();
        await expect(primary).toHaveCSS(
          "background-color",
          cssRgb(token("--kk-button-primary-bg")),
        );
        await expect(primary).toHaveCSS(
          "color",
          cssRgb(token("--kk-button-primary-text")),
        );
        await primary.hover();
        await expect(primary).toHaveCSS(
          "background-color",
          cssRgb(token("--kk-button-primary-hover")),
        );
        const painted = await colors(primary);
        expect(
          contrast(painted.text, painted.background),
        ).toBeGreaterThanOrEqual(4.5);
        const search = section.locator(".catalog-page-search input");
        await search.focus();
        const field = await colors(search);
        expect(contrast(field.text, field.background)).toBeGreaterThanOrEqual(
          4.5,
        );
        await expect(section.locator(".catalog-page-search")).toHaveCSS(
          "background-color",
          cssRgb(token("--kk-bg-elevated")),
        );
        if (name === "扩展") {
          const filter = section.locator(".catalog-categories button").first();
          const selected = await filter.evaluate((el) => ({
            border: getComputedStyle(el).borderColor,
            shadow: getComputedStyle(el).boxShadow,
          }));
          expect(
            contrast(selected.border, token("--bg-app")),
            `${theme}/${accent} selected boundary`,
          ).toBeGreaterThanOrEqual(3);
          expect(selected.shadow).toContain("inset");
        }
      }
      if (name === "扩展") {
        const filter = section.locator(".catalog-categories button").first();
        await expect.soft(filter).toHaveAttribute("aria-pressed", "true");
        await expect.soft(filter).toHaveCSS("border-radius", "1000px");
        await expect
          .soft(filter)
          .toHaveCSS(
            "background-color",
            cssRgb(themeTokens(theme, "white")("--bg-accent-soft")),
          );
      }
      await page.screenshot({
        path: info.outputPath(`${theme}-${name}.png`),
        animations: "disabled",
      });
    }
  });
}

for (const width of [390, 768, 1920]) {
  test(`catalog search and actions remain reachable at ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 844 });
    await page.goto("/");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const name of pages) {
      await navigate(page, name);
      const section = page.locator(".catalog-page");
      const search = section.locator(".catalog-page-search input");
      await search.fill("没有匹配的很长中文名称-with-a-long-identifier");
      await search.fill("");
      expect(
        await section.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      for (const action of await section
        .locator(".catalog-page-actions button")
        .all()) {
        const box = (await action.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      }
      await page.screenshot({
        path: info.outputPath(`${width}-${name}.png`),
        animations: "disabled",
      });
    }
  });
}

for (const width of [390, 1920]) {
  test(`Skill editor fields, save, cancel and focus at ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 844 });
    await page.goto("/");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await navigate(page, "扩展");
    const skill = page.locator(".skill-record-row").first();
    const more = skill.locator("summary");
    await more.click();
    await skill.getByRole("button", { name: "查看内容与权限" }).click();
    const details = page.getByRole("dialog", { name: "查看内容与权限" });
    await expect(
      details.getByRole("heading", { name: "声明的权限" }),
    ).toBeVisible();
    await expect(details.locator(".skill-instructions")).not.toBeEmpty();
    await details.getByRole("button", { name: "关闭", exact: true }).click();
    await expect(more).toBeFocused();
    await more.click();
    await page.keyboard.press("Escape");
    await expect(skill.locator("details")).not.toHaveAttribute("open", "");
    await page.getByRole("button", { name: "浏览模板", exact: true }).click();
    const cards = page.getByRole("button", { name: /^应用模板 / });
    await expect(cards).toHaveCount(4);
    const covers = await cards
      .locator("img")
      .evaluateAll((images) =>
        images.map((image) => (image as HTMLImageElement).getAttribute("src")),
      );
    expect(covers).toEqual([
      "/design/pen/skill-cover-city-1x.png",
      "/design/pen/skill-cover-camera-1x.png",
      "/design/pen/skill-cover-product-1x.png",
      "/design/pen/skill-cover-city-1x.png",
    ]);
    await cards.nth(1).click();
    const template = page.getByRole("dialog", { name: "编辑本地 Skill" });
    await expect(template.getByLabel("名称", { exact: true })).toHaveValue(
      "品牌宣传短片生成器",
    );
    await template.getByRole("button", { name: "取消", exact: true }).click();
    await page.getByRole("button", { name: "返回技能库", exact: true }).click();
    const opener = page.getByRole("button", {
      name: "新建技能",
      exact: true,
    });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "编辑本地 Skill" });
    await expect.soft(dialog).toHaveCSS("border-radius", "20px");
    for (const input of await dialog.locator("input").all()) {
      await expect.soft(input).toHaveCSS("height", "32px");
      await expect.soft(input).toHaveCSS("border-radius", "8px");
    }
    await dialog
      .getByLabel("ID", { exact: true })
      .fill(`design-system-${width}`);
    await dialog
      .getByLabel("名称", { exact: true })
      .fill("设计系统测试：长中文名称与英文-identifier");
    await dialog
      .getByLabel("描述", { exact: true })
      .fill("验证本地编辑和保存，不调用外部服务");
    const longCategory = "W".repeat(80);
    await dialog.getByLabel("分类", { exact: true }).fill(longCategory);
    await dialog
      .getByLabel("指令文本", { exact: true })
      .fill("保留输入，检查焦点和取消行为。");
    await dialog
      .getByRole("button", { name: "保存 Skill", exact: true })
      .scrollIntoViewIfNeeded();
    expect(
      await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: info.outputPath(`skill-editor-${width}.png`),
      animations: "disabled",
    });
    await dialog
      .getByRole("button", { name: "保存 Skill", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await dialog.getByLabel("名称", { exact: true }).fill("取消的草稿");
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await page.reload();
    await navigate(page, "扩展");
    await page.locator(".skill-filters summary").click();
    const category = page
      .getByRole("group", { name: "Skill分类", exact: true })
      .getByRole("button", { name: longCategory, exact: true });
    await category.scrollIntoViewIfNeeded();
    await expect(category).toBeVisible();
    const categoryBox = (await category.boundingBox())!;
    expect(categoryBox.x + categoryBox.width).toBeLessThanOrEqual(width + 1);
    expect(
      await page
        .locator(".catalog-page")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await category.click();
    await expect(category).toHaveAttribute("aria-pressed", "true");
    await page
      .getByRole("group", { name: "Skill分类", exact: true })
      .getByRole("button", { name: "全部", exact: true })
      .click();
    await expect(
      page.locator(".catalog-card").filter({
        hasText: "设计系统测试：长中文名称与英文-identifier",
      }),
    ).toBeVisible();
    await expect(
      page.locator(".catalog-card").filter({ hasText: "取消的草稿" }),
    ).toHaveCount(0);
  });
}

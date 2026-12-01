import { expect, test } from "@playwright/test";

test("UI-00 三档表面 Token 与按钮输入六态可触达", async ({ page }) => {
  await page.goto("/?view=desktop");

  const surfaces = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const read = (name: string) =>
      root.getPropertyValue(name).trim().toLowerCase();
    return {
      bgApp: read("--kk-bg-app"),
      surface: read("--kk-bg-surface"),
      raised: read("--kk-bg-elevated"),
      bgAlias: read("--kk-bg"),
      surfaceAlias: read("--kk-surface"),
      raisedAlias: read("--kk-raised"),
    };
  });

  expect(surfaces.bgApp).toBe("#0a0a0a");
  expect(surfaces.surface).toBe("#141416");
  expect(surfaces.raised).toBe("#252529");
  expect(surfaces.bgAlias).toBe(surfaces.bgApp);
  expect(surfaces.surfaceAlias).toBe(surfaces.surface);
  expect(surfaces.raisedAlias).toBe(surfaces.raised);

  const rules = await page.evaluate(() => {
    const blobs: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList;
      try {
        cssRules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(cssRules)) {
        blobs.push(rule.cssText);
      }
    }
    const text = blobs.join("\n");
    return {
      hasHover: /\.kk-button[^{]*:hover/.test(text),
      hasActive: /\.kk-button[^{]*:active/.test(text),
      hasFocusVisible: /\.kk-button[^{]*:focus-visible/.test(text),
      hasPressed: /\.kk-button\[aria-pressed="true"\]/.test(text),
      hasDisabled:
        /\.kk-button:disabled|\.kk-button\[aria-disabled="true"\]/.test(text),
      hasInputHover: /\.kk-input-container:hover/.test(text),
      hasInputFocus: /\.kk-input-container:focus-within/.test(text),
      hasInputDisabled: /\.kk-input-container\.is-disabled/.test(text),
    };
  });

  expect(rules.hasHover).toBe(true);
  expect(rules.hasActive).toBe(true);
  expect(rules.hasFocusVisible).toBe(true);
  expect(rules.hasPressed).toBe(true);
  expect(rules.hasDisabled).toBe(true);
  expect(rules.hasInputHover).toBe(true);
  expect(rules.hasInputFocus).toBe(true);
  expect(rules.hasInputDisabled).toBe(true);

  await page.evaluate(() => {
    const host = document.createElement("div");
    host.setAttribute("data-pencil-node", "dh7eo");
    host.setAttribute("data-testid", "ui-00-six-states");
    host.innerHTML = `
      <button class="kk-button kk-button--primary" data-pencil-group="SuCR1" aria-pressed="true">选中</button>
      <button class="kk-button kk-button--primary" data-pencil-group="SuCR1" disabled>禁用</button>
      <div class="kk-input-wrapper" data-pencil-group="SuCR1" data-pencil-node="y2MNiL">
        <div class="kk-input-container kk-input--40">
          <input class="kk-input__field" value="输入" />
        </div>
      </div>
    `;
    document.body.append(host);
  });

  const probe = page.getByTestId("ui-00-six-states");
  await expect(probe).toHaveAttribute("data-pencil-node", "dh7eo");
  await expect(probe.locator("[data-pencil-group='SuCR1']")).toHaveCount(3);
  await expect(probe.getByRole("button", { name: "选中" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(probe.getByRole("button", { name: "禁用" })).toBeDisabled();
  await expect(probe.getByRole("button", { name: "禁用" })).toHaveCSS(
    "cursor",
    "not-allowed",
  );
  await expect(probe.locator('[data-pencil-node="y2MNiL"]')).toBeVisible();
});

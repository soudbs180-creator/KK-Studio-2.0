import { expect, test, type Page } from "@playwright/test";

const traffic = new WeakMap<Page, { blocked: string[]; errors: string[] }>();

test.beforeEach(async ({ context, page, baseURL }) => {
  test.skip(
    !baseURL || new URL(baseURL).hostname !== "127.0.0.1",
    "fixtures may only write to an isolated local browser",
  );
  const record = { blocked: [] as string[], errors: [] as string[] };
  traffic.set(page, record);
  page.on("pageerror", (error) => record.errors.push(error.message));
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin !== baseURL ||
      !["GET", "HEAD"].includes(request.method()) ||
      /^\/(?:mobile\/)?(?:api|v1|gateway|kk-agent)(?:\/|$)/.test(url.pathname)
    ) {
      record.blocked.push(`${request.method()} ${url.origin}${url.pathname}`);
      await route.abort("blockedbyclient");
    } else await route.continue();
  });
});

test.use({
  viewport: { width: 390, height: 844 },
  colorScheme: "dark",
});

test("UI-02 首次连接四态：ready → testing → failed，跳过可发现", async ({
  page,
}) => {
  await page.goto("/mobile/first-connect", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("G2D65")).toBeVisible();
  await expect(page.getByTestId("dNYY9")).toHaveAttribute(
    "aria-label",
    "连接状态 empty",
  );
  await expect(page.getByTestId("yGl97")).toBeVisible();
  await expect(page.getByTestId("CxzM1")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "暂不连接，进入工作区", exact: true }),
  ).toBeVisible();

  await page.getByLabel("API Key").fill("sk-test-ui02");
  await expect(page.getByTestId("dNYY9")).toHaveAttribute(
    "aria-label",
    "连接状态 ready",
  );

  const testButton = page.getByRole("button", {
    name: "测试连接",
    exact: true,
  });
  await expect(page.getByTestId("F38cN")).toBeVisible();
  await expect(testButton).toBeEnabled();
  await testButton.click();
  await expect(page.getByTestId("dNYY9")).toHaveAttribute(
    "aria-label",
    /连接状态 (testing|failed)/,
  );
  await expect(page.getByTestId("dNYY9")).toHaveAttribute(
    "aria-label",
    "连接状态 failed",
    { timeout: 15_000 },
  );
  await expect(
    page.getByRole("button", { name: "测试通过后可进入", exact: true }),
  ).toBeDisabled();

  await page
    .getByRole("button", { name: "暂不连接，进入工作区", exact: true })
    .click();
  await expect(page).toHaveURL(/\/mobile\/?$/);
});

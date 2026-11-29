// Phase 1.2: automatic "fill in your API Key" dialog, contract-level E2E.
import { expect, test, type Page } from "@playwright/test";
import { DEFAULT_LOCAL_CONNECTION } from "../../src/domain/providerConnections";

const FAKE_KEY = "sk-E2E-FAKE-KEY-1234567890";
const CREDENTIAL_REF = "e2e-credential-ref";

type ApiKeyFixtureWindow = Window & {
  apiKeyFixture: {
    claimed: boolean;
    status: string;
    resumed: number;
    trace: string;
    vault: Record<string, string>;
    credentialWrites: number;
    eventStream: unknown[];
    logs: string[];
    mcpReturns: unknown[];
    credentialGetDelay: number;
    connections: Array<Record<string, unknown>>;
    revision: number;
  };
};

const connection = {
  ...DEFAULT_LOCAL_CONNECTION,
  id: "e2e-byok",
  provider: "E2E",
  kind: "user_byok" as const,
  displayName: "E2E 图片模型",
  baseUrl: "https://api.openai.com/v1",
  credentialRef: CREDENTIAL_REF,
  model: "e2e-image-model",
  authMode: "api-key" as const,
};

async function fixture(page: Page): Promise<void> {
  await page.addInitScript(
    ({ connection }) => {
      const state = {
        claimed: false,
        status: "",
        resumed: 0,
        trace: "",
        vault: {} as Record<string, string>,
        credentialWrites: 0,
        eventStream: [] as unknown[],
        logs: [] as string[],
        mcpReturns: [] as unknown[],
        credentialGetDelay: 0,
        connections: [connection] as Array<Record<string, unknown>>,
        revision: 1,
      };
      Object.assign(window, {
        apiKeyFixture: state,
        isTauri: true,
        __TAURI_INTERNALS__: {
          metadata: {
            currentWindow: { label: "main" },
            currentWebview: { label: "main" },
          },
          transformCallback: () => 1,
          unregisterCallback: () => undefined,
          invoke: async (
            command: string,
            args: Record<string, unknown> = {},
          ) => {
            if (command === "credential_get") {
              if (state.credentialGetDelay)
                await new Promise((resolve) =>
                  setTimeout(resolve, state.credentialGetDelay),
                );
              return state.vault[String(args.providerId)] ?? null;
            }
            if (command === "credential_set") {
              state.vault[String(args.providerId)] = String(args.secret);
              state.credentialWrites++;
              state.logs.push(
                `credential_set:length=${String(args.secret).length}`,
              );
              return true;
            }
            if (command === "credential_delete") {
              delete state.vault[String(args.providerId)];
              return true;
            }
            if (command === "read_provider_config")
              return {
                status: "loaded",
                revision: state.revision,
                connections: state.connections,
              };
            if (command === "write_provider_config") {
              state.connections = structuredClone(
                args.connections as Array<Record<string, unknown>>,
              );
              return ++state.revision;
            }
            if (command === "commit_provider_connection") {
              state.connections = structuredClone(
                args.connections as Array<Record<string, unknown>>,
              );
              return { revision: ++state.revision, credentialState: "saved" };
            }
            if (command === "read_creation_snapshot")
              return { status: "missing", snapshot: null };
            if (command === "task_host_list" || command === "asset_list")
              return [];
            if (command === "provider_models_prepare") return true;
            if (command === "provider_models_fetch") {
              const models = ["e2e-image-model", "e2e-backup-model"];
              state.mcpReturns.push({ ok: true, modelCount: models.length });
              return models;
            }
            if (command === "provider_models_release") return true;
            if (command === "plugin:window|is_maximized") return false;
            if (command === "plugin:event|listen") return 1;
            if (command === "plugin:event|unlisten") return undefined;
            throw new Error(`Unexpected synthetic IPC: ${command}`);
          },
        },
      });
      window.addEventListener(
        "kk:credential-request",
        (event) => {
          const detail = (event as CustomEvent).detail as {
            connectionId?: string;
            settled?: Promise<"provided" | "cancelled">;
          };
          state.eventStream.push({
            type: "kk:credential-request",
            connectionId: detail.connectionId ?? "",
          });
          queueMicrotask(() => {
            if (event.defaultPrevented) state.claimed = true;
          });
          void detail.settled?.then((status) => {
            state.status = status;
            if (status === "provided") state.resumed += 1;
            state.trace = JSON.stringify({ status, claimed: state.claimed });
          });
        },
        true,
      );
    },
    { connection },
  );
}

async function requestCredential(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const state = (window as ApiKeyFixtureWindow).apiKeyFixture;
    const saved = state.connections[0];
    let settleStatus: (status: "provided" | "cancelled") => void = () => {};
    const settled = new Promise<"provided" | "cancelled">((resolve) => {
      settleStatus = resolve;
    });
    const detail = {
      connectionId: saved.id,
      credentialRef: saved.credentialRef,
      connection: saved,
      respond: settleStatus,
      settled,
    };
    for (let attempt = 0; attempt < 30; attempt++) {
      const event = new CustomEvent("kk:credential-request", {
        cancelable: true,
        detail,
      });
      if (!window.dispatchEvent(event)) {
        state.claimed = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    void settled.then((status) => {
      state.status = status;
      if (status === "provided") state.resumed += 1;
      state.trace = JSON.stringify({ status, claimed: state.claimed });
    });
  });
}

test("缺 Key 时自动弹框：填 Key → 测试通过 → 保存 → 继续刚才的操作", async ({
  page,
}) => {
  await fixture(page);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "打开设置", exact: true }),
  ).toBeVisible();

  await page.getByLabel("创作提示词", { exact: true }).fill("一张测试图片");
  const modelButton = page
    .locator(".start-composer")
    .getByRole("button", { name: "模型", exact: true });
  await modelButton.click();
  const modelMenu = page.getByRole("menu", { name: "选择模型", exact: true });
  await modelMenu.getByRole("tab", { name: "图像生成", exact: true }).click();
  await modelMenu.getByRole("searchbox").fill(connection.model);
  await modelMenu.getByRole("menuitemradio").click();
  await page.getByRole("button", { name: "开始创建项目", exact: true }).click();
  const approval = page.getByRole("group", {
    name: "确认创建项目",
    exact: true,
  });
  if (await approval.isVisible())
    await approval
      .getByRole("button", { name: "批准并提交", exact: true })
      .click();

  const dialog = page.getByRole("dialog", { name: "需要 API Key" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("E2E 图片模型")).toBeVisible();
  await expect(dialog.getByLabel("API Key", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );

  // Saving before a successful probe is refused.
  await dialog.getByRole("button", { name: "保存连接", exact: true }).click();
  await expect(
    dialog.getByText("请先测试连接并刷新模型，通过后再保存。"),
  ).toBeVisible();

  await dialog.getByLabel("API Key", { exact: true }).fill(FAKE_KEY);
  await dialog
    .getByRole("button", { name: "测试连接并刷新模型", exact: true })
    .click();
  await expect(dialog.getByText("模型列表已获取")).toBeVisible();
  await expect(
    dialog.getByText("已获取 2 个模型；生成能力仍需实际验证。"),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "保存连接", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const result = await page.evaluate(() => {
    const state = (window as ApiKeyFixtureWindow).apiKeyFixture;
    return {
      claimed: state.claimed,
      status: state.status,
      resumed: state.resumed,
      trace: state.trace,
      writes: state.credentialWrites,
      secret: state.vault["e2e-credential-ref"] ?? "",
      eventStream: state.eventStream,
      logs: state.logs,
      mcpReturns: state.mcpReturns,
      localStorage: Object.fromEntries(
        Array.from({ length: localStorage.length }, (_, index) => {
          const key = localStorage.key(index) ?? "";
          return [key, localStorage.getItem(key) ?? ""];
        }),
      ),
    };
  });
  expect(result.claimed).toBe(true);
  expect(result.status).toBe("provided");
  expect(result.resumed).toBe(1);
  expect(result.writes).toBeGreaterThan(0);
  expect(result.secret).toBe(FAKE_KEY);
  expect(result.trace).not.toContain(FAKE_KEY);
  expect(
    JSON.stringify({
      eventStream: result.eventStream,
      logs: result.logs,
      mcpReturns: result.mcpReturns,
      localStorage: result.localStorage,
    }),
  ).not.toContain(FAKE_KEY);
  await expect(page.locator("body")).not.toContainText(FAKE_KEY);
});

test("取消凭据弹窗会保留读取中的原密钥", async ({ page }) => {
  await fixture(page);
  await page.goto("/");
  await page.evaluate(() => {
    const state = (window as ApiKeyFixtureWindow).apiKeyFixture;
    state.vault["e2e-credential-ref"] = "sk-original-key";
    state.credentialGetDelay = 100;
  });
  await requestCredential(page);

  const dialog = page.getByRole("dialog", { name: "需要 API Key" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "关闭对话框", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const state = (window as ApiKeyFixtureWindow).apiKeyFixture;
        return {
          status: state.status,
          key: state.vault["e2e-credential-ref"] ?? "",
        };
      }),
    )
    .toEqual({ status: "cancelled", key: "sk-original-key" });
});

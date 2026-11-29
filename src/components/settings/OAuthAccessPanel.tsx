import { useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import {
  readBrowserProvider,
  getBrowserProvider,
} from "../../features/browser/index.ts";
import { nativeBrowserRuntime } from "../../integrations/browser/browserRuntime.ts";
import { Button, Select } from "../ui";

type AccountProviderId = "google" | "openai" | "anthropic";

const ACCOUNT_PROVIDERS: ReadonlyArray<{
  value: AccountProviderId;
  label: string;
  summary: string;
  officialHint: string;
  webTargets: ReadonlyArray<{ label: string; url: string; capability: string }>;
}> = [
  {
    value: "google",
    label: "Google 账号（AI Studio · Flow 视频与生图 · Gemini CLI）",
    summary:
      "一个 Google 账号覆盖 Gemini 2.5 对话、Imagen 生图与 Flow 视频创作，结果统一回流到 KK Design 画布。",
    officialHint:
      "推荐路径：Google AI Studio 官方 Key 或 Gemini CLI 登录态可在后台直接调用，无需打开网页、零风控验证。",
    webTargets: [
      {
        label: "登录 Google AI Studio",
        url: "https://aistudio.google.com/",
        capability: "获取官方凭据与多模态对话/生图",
      },
      {
        label: "登录 Google Flow 创作空间",
        url: "https://labs.google/fx/tools/flow",
        capability: "网页视频与镜头创作（受控浏览器空间会话）",
      },
    ],
  },
  {
    value: "openai",
    label: "OpenAI 账号（Codex CLI · ChatGPT 订阅）",
    summary:
      "复用本机 Codex CLI 订阅登录态驱动主 Agent，或配置官方 / 中转 API 接口。",
    officialHint:
      "推荐路径：通过 CLI 直连复用本机已登录的 Codex 账号，无需重复填写网页密码。",
    webTargets: [
      {
        label: "打开 OpenAI 平台管理",
        url: "https://platform.openai.com/",
        capability: "查看订阅额度与组织权限",
      },
    ],
  },
  {
    value: "anthropic",
    label: "Anthropic 账号（Claude 订阅与控制台）",
    summary:
      "支持通过官方控制台凭据、聚合网关或受控浏览器空间连接 Claude 模型。",
    officialHint:
      "推荐路径：在 API 服务中一键填入 Anthropic 官方或聚合路由预设。",
    webTargets: [
      {
        label: "打开 Anthropic Console",
        url: "https://console.anthropic.com/",
        capability: "管理账号授权与推理额度",
      },
    ],
  },
];

export default function OAuthAccessPanel({
  hidden = false,
  onOpenGoogleApi,
  onOpenCli,
  onFeedback,
}: {
  hidden?: boolean;
  onOpenGoogleApi?: () => void;
  onOpenCli?: () => void;
  onFeedback?: (message: string) => void;
}) {
  const [providerId, setProviderId] = useState<AccountProviderId>("google");
  const [openingUrl, setOpeningUrl] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState("");
  const current =
    ACCOUNT_PROVIDERS.find((item) => item.value === providerId) ??
    ACCOUNT_PROVIDERS[0];
  const desktop = isTauri();

  async function openControlledWebSpace(url: string, label: string) {
    if (!desktop || openingUrl) return;
    setOpeningUrl(url);
    setSessionStatus("");
    try {
      const browserId = readBrowserProvider();
      const targetBrowser = browserId === "internal" ? "chrome" : browserId;
      const result = await nativeBrowserRuntime.open(targetBrowser, url, true);
      const msg = `${label} 已在${getBrowserProvider(targetBrowser).label}打开：${result.message}`;
      setSessionStatus(msg);
      onFeedback?.(msg);
    } catch (error) {
      setSessionStatus(
        error instanceof Error
          ? error.message
          : "无法打开受控浏览器登录空间，请检查桌面浏览器后端设置。",
      );
    } finally {
      setOpeningUrl(null);
    }
  }

  return (
    <section
      className="model-access-config-panel oauth-bridge-panel"
      aria-label="OAuth 配置"
      id="model-access-panel-oauth"
      data-pencil-node="IjwHd"
      hidden={hidden}
    >
      <div className="model-access-config-heading">
        <div>
          <h3>授权服务商账号与网页桥接</h3>
          <p>
            跳转至官方页面完成登录或复用 CLI
            授权，无需在软件内填写账号密码；当前设备的账号授权桥接尚未接入自动令牌回调。
          </p>
        </div>
        <span className="model-access-config-status">受控桥接</span>
      </div>

      <div className="oauth-provider-field">
        <label htmlFor="oauth-provider-select">服务商账号</label>
        <Select<AccountProviderId>
          id="oauth-provider-select"
          aria-label="服务商账号"
          options={ACCOUNT_PROVIDERS.map(({ value, label }) => ({
            value,
            label,
          }))}
          value={providerId}
          selectHeight="40px"
          onChange={(next) => {
            setProviderId(next);
            setSessionStatus("");
          }}
        />
      </div>

      <div className="oauth-bridge-summary">
        <p>{current.summary}</p>
        <small>{current.officialHint}</small>
      </div>

      <div className="oauth-bridge-routes" aria-label="可用后台调用路径">
        {providerId === "google" && onOpenGoogleApi && (
          <Button
            variant="secondary"
            heightTier="40px"
            onClick={onOpenGoogleApi}
          >
            配置 Google AI Studio 官方直连（免开网页）
          </Button>
        )}
        {onOpenCli && (
          <Button variant="secondary" heightTier="40px" onClick={onOpenCli}>
            切换至 CLI 账号登录直连
          </Button>
        )}
        {current.webTargets.map((target) => (
          <Button
            key={target.url}
            variant="ghost"
            heightTier="40px"
            disabled={!desktop || Boolean(openingUrl)}
            title={
              desktop
                ? `${target.capability}（遇登录或验证码由本人接管）`
                : "网页版不支持拉起本机受控浏览器空间，请在桌面版使用"
            }
            onClick={() =>
              void openControlledWebSpace(target.url, target.label)
            }
          >
            {openingUrl === target.url ? "正在打开…" : target.label}
          </Button>
        ))}
      </div>

      <p className="oauth-security-note" role="note">
        安全边界：网页工作台（如 Google
        Flow）遇到登录续期、二次验证或人机验证时将暂停并由你本人确认，绝不抓取明文
        Cookie 或绕过风控挑战。
      </p>

      {sessionStatus && <p role="status">{sessionStatus}</p>}

      <div className="oauth-footer-actions">
        <button
          type="button"
          className="settings-action secondary"
          disabled
          title="OAuth 自动回调授权桥接尚未接入"
        >
          开始授权
        </button>
      </div>
    </section>
  );
}

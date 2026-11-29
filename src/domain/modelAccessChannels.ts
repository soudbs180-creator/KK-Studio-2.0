export const MODEL_ACCESS_CHANNELS = [
  {
    id: "api",
    label: "API 服务",
    badge: "",
    title: "API 服务",
    desc: "OpenAI 兼容接口及其他 API",
  },
  {
    id: "cli",
    label: "CLI 直连",
    badge: "CLI",
    title: "CLI 工具",
    desc: "使用电脑上已安装的 Codex、Gemini 或 CodeBuddy CLI。",
  },
  {
    id: "local",
    label: "本地模型",
    badge: "Offline",
    title: "本地服务",
    desc: "连接本地模型与推理服务",
  },
  {
    id: "oauth",
    label: "账号授权",
    badge: "OAuth",
    title: "账号授权",
    desc: "查看服务商支持的授权方式",
  },
] as const;

export type ModelAccessChannel = (typeof MODEL_ACCESS_CHANNELS)[number]["id"];

export const API_METHODS = [
  {
    id: "official",
    label: "官方直连",
    badge: "API",
    title: "官方 API 直连 (Official API)",
    desc: "直接调用 OpenAI、Anthropic Claude、Google Gemini、DeepSeek 原生官方开发者 API。",
  },
  {
    id: "relay",
    label: "中转路由",
    badge: "Gateway",
    title: "API 供应商路由 / 中转站 (Relay)",
    desc: "接入 12ai、SiliconFlow、OpenRouter 或自有 New API / One API 聚合网关。",
  },
] as const;

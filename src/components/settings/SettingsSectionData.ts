import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  parseSettings,
  type SettingsPreferences,
} from "../../domain/settings";
import {
  MODEL_ACCESS_CHANNELS,
  type ModelAccessChannel,
} from "../../domain/modelAccessChannels.ts";
import { isFeatureEntryEnabled } from "../../app/featureFlags.ts";

export type SettingsSection =
  | "general"
  | "shortcuts"
  | "updates"
  | "account"
  | "usage"
  | "providers"
  | "memory"
  | "extensions"
  | "network"
  | "storage"
  | "security";

export interface SettingsSectionItem {
  id: SettingsSection;
  label: string;
  icon: string;
  description?: string;
}

export const SETTINGS_SECTIONS: SettingsSectionItem[] = [
  {
    id: "general",
    label: "通用设置",
    icon: "general",
    description: "应用显示语言、主题外观、强调色与基础偏好设置。",
  },
  {
    id: "shortcuts",
    label: "快捷键管理",
    icon: "advanced",
    description: "浏览常用快捷键、录入自定义组合键与防冲突校验。",
  },
  {
    id: "updates",
    label: "软件更新",
    icon: "updates",
    description: "检查新版本、浏览发布更新日志与自动升级偏好。",
  },
  {
    id: "account",
    label: "个人资料",
    icon: "account",
    description: "管理本地登录资料，无需云端账号。",
  },
  {
    id: "usage",
    label: "套餐与用量",
    icon: "account",
    description: "本地模式仅统计本机用量，无云端扣费。",
  },
  {
    id: "providers",
    label: "模型接入",
    icon: "providers",
    description: "选择接入方式，连接你已有的模型或账号。",
  },
  {
    id: "memory",
    label: "记忆管理",
    icon: "memory",
    description: "仅管理你授权保留的记忆，不影响项目原始内容。",
  },
  {
    id: "extensions",
    label: "扩展与工具",
    icon: "mcp",
    description:
      "只连接你信任的扩展，授权范围在连接前确认。可管理技能、插件和 MCP。",
  },
  {
    id: "network",
    label: "网络与代理",
    icon: "network",
    description: "只影响应用网络请求，不修改系统网络设置。",
  },
  {
    id: "storage",
    label: "数据与存储",
    icon: "storage",
    description: "备份项目、恢复副本和查看本机存储。",
  },
  {
    id: "security",
    label: "安全与隐私",
    icon: "advanced",
    description: "按用途授权，连接密钥与项目数据分别管理。",
  },
];

export type SettingsTier = "essentials" | "account" | "advanced" | "system";

export const SETTINGS_TIER_LABELS: Record<SettingsTier, string> = {
  essentials: "偏好",
  account: "账户",
  advanced: "工作空间",
  system: "系统与安全",
};

export interface SettingsNavGroup {
  tier: SettingsTier;
  label: string;
  items: SettingsSectionItem[];
}

/** Resolve tier members by their real section ids; never invent a section id. */
function pickSections(...ids: SettingsSection[]): SettingsSectionItem[] {
  return ids.map((id) => {
    const item = SETTINGS_SECTIONS.find((entry) => entry.id === id);
    if (!item) throw new Error(`Unknown settings section: ${id}`);
    return item;
  });
}

/** Pen BnwUr groups the same stable section ids without extra headings. */
export const SETTINGS_NAV_GROUPS: SettingsNavGroup[] = [
  {
    tier: "essentials",
    label: SETTINGS_TIER_LABELS.essentials,
    items: pickSections("general", "shortcuts"),
  },
  {
    tier: "account",
    label: SETTINGS_TIER_LABELS.account,
    items: pickSections("account", "usage"),
  },
  {
    tier: "advanced",
    label: SETTINGS_TIER_LABELS.advanced,
    items: pickSections("providers", "memory", "extensions"),
  },
  {
    tier: "system",
    label: SETTINGS_TIER_LABELS.system,
    items: pickSections("network", "storage", "security", "updates"),
  },
];

export const DEFAULT_SETTINGS_TIER: SettingsTier = "essentials";
export const DEFAULT_SETTINGS_SECTION: SettingsSection = "general";

/** Which tier owns a section; undefined means the section is not navigable. */
export function getSettingsTier(
  section: SettingsSection,
): SettingsTier | undefined {
  return SETTINGS_NAV_GROUPS.find((group) =>
    group.items.some((item) => item.id === section),
  )?.tier;
}

function sectionVisible(id: SettingsSection): boolean {
  if (id === "account") return isFeatureEntryEnabled("settings/account");
  if (id === "usage") return isFeatureEntryEnabled("settings/usage");
  return true;
}

/** Filter nav by feature flags; local account/credits stay on by default. */
export function getVisibleSettingsNavGroups(
  groups: SettingsNavGroup[] = SETTINGS_NAV_GROUPS,
): SettingsNavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => sectionVisible(item.id)),
    }))
    .filter((group) => group.items.length > 0);
}

export type ExtensionsDetail = "plugins" | "mcp" | "skills";

export interface ResolvedSettingsRoute {
  section: SettingsSection;
  generalDetail?: "updates" | "advanced";
  extensionsDetail?: ExtensionsDetail;
  modelMethod?: ModelAccessChannel;
  unavailableNotice?: string;
}

/**
 * Legacy deep-link ids -> canonical section inside the new three-tier nav.
 * "advanced" is deliberately absent: it is still the general-detail deep link.
 */
export const LEGACY_SETTINGS_ROUTE_ALIASES: Record<string, SettingsSection> = {
  models: "providers",
  data: "storage",
  profile: "account",
  plans: "usage",
  comfy: "providers",
  comfyui: "providers",
  local: "providers",
  partners: "providers",
  codex: "providers",
  mcp: "extensions",
  plugins: "extensions",
  skill: "extensions",
  skills: "extensions",
};

const STATIC_ROUTE_TARGETS: Record<string, ResolvedSettingsRoute> = {
  "": { section: DEFAULT_SETTINGS_SECTION },
  default: { section: DEFAULT_SETTINGS_SECTION },
  home: { section: DEFAULT_SETTINGS_SECTION },
  advanced: { section: "general", generalDetail: "advanced" },
  updates: { section: "updates" },
  shortcuts: { section: "shortcuts" },
  comfy: { section: "providers", modelMethod: "local" },
  comfyui: { section: "providers", modelMethod: "local" },
  local: { section: "providers", modelMethod: "local" },
  partners: { section: "providers" },
  codex: { section: "providers" },
  mcp: { section: "extensions", extensionsDetail: "mcp" },
  plugins: { section: "extensions", extensionsDetail: "plugins" },
  skill: { section: "extensions", extensionsDetail: "skills" },
  skills: { section: "extensions", extensionsDetail: "skills" },
};

function resolveGatedAccountOrUsage(
  normalized: string,
): ResolvedSettingsRoute | undefined {
  if (normalized === "profile" || normalized === "account") {
    return isFeatureEntryEnabled("settings/account")
      ? { section: "account" }
      : {
          section: DEFAULT_SETTINGS_SECTION,
          unavailableNotice: "个人主页未开放（accountLocal 已关闭）。",
        };
  }
  if (normalized === "plans" || normalized === "usage") {
    return isFeatureEntryEnabled("settings/usage")
      ? { section: "usage" }
      : {
          section: DEFAULT_SETTINGS_SECTION,
          unavailableNotice: "套餐与积分未开放（creditsLocal 已关闭）。",
        };
  }
  return undefined;
}

/** Preserve public links and stored IDs while consolidating their visible pages. */
export function resolveSettingsRoute(route: string): ResolvedSettingsRoute {
  const normalized =
    typeof route === "string" ? route.trim().toLowerCase() : "";
  const direct = STATIC_ROUTE_TARGETS[normalized];
  if (direct) return { ...direct };
  const channel = MODEL_ACCESS_CHANNELS.find(
    ({ id }) => normalized === "model-" + id,
  );
  if (channel) return { section: "providers", modelMethod: channel.id };
  const gated = resolveGatedAccountOrUsage(normalized);
  if (gated) return gated;
  const canonical = LEGACY_SETTINGS_ROUTE_ALIASES[normalized] ?? normalized;
  const section = SETTINGS_SECTIONS.find((item) => item.id === canonical)?.id;
  return { section: section ?? DEFAULT_SETTINGS_SECTION };
}

/** Read persisted user preferences while preserving corrupt inputs. */
export function readInitialSettings(): {
  preferences: SettingsPreferences;
  message: string;
  error: boolean;
} {
  try {
    const result = parseSettings(
      window.localStorage.getItem(SETTINGS_STORAGE_KEY),
    );
    return {
      preferences: result.preferences,
      message: result.recovered
        ? "保存的偏好无法读取，已暂用默认设置。原始记录保留，修改设置后将保存新偏好。"
        : "",
      error: result.recovered,
    };
  } catch (error) {
    console.warn("Settings localStorage read failed:", error);
    return {
      preferences: { ...DEFAULT_SETTINGS },
      message:
        "浏览器阻止了本地存储。设置可在本次打开期间使用，关闭后不会保留。",
      error: true,
    };
  }
}

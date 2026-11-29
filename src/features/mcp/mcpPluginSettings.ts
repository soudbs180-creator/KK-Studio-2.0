import { z } from "zod";
import { assertConfigPayloadSafe } from "../../domain/configTools.ts";
import type { ConfigPluginSettingsPort } from "../providers/index.ts";
import type { McpPluginProjection } from "./mcpPluginProjection.ts";

export const MCP_PLUGIN_SETTINGS_KEY = "kk-studio.plugin-settings.v1";

/** Settings metadata only; this Port never reads or stores credential values. */
export function createPluginSettingsPort(
  projection: McpPluginProjection,
  storage: Pick<Storage, "getItem" | "setItem">,
  confirm: ConfigPluginSettingsPort["confirm"],
): ConfigPluginSettingsPort {
  const read = async () => {
    const raw = storage.getItem(MCP_PLUGIN_SETTINGS_KEY);
    const value: unknown = raw === null ? {} : JSON.parse(raw);
    assertConfigPayloadSafe(value);
    const parsed = z.record(z.string(), z.json()).safeParse(value);
    if (!parsed.success) throw new Error("CONFIG_PLUGIN_INVALID");
    return parsed.data;
  };
  return {
    read,
    confirm,
    schemas: () => projection.settingsSchemas(),
    validate: (draft) => projection.validateSettings(draft),
    async write(next, previous) {
      assertConfigPayloadSafe(next);
      if (JSON.stringify(await read()) !== JSON.stringify(previous))
        throw new Error("CONFIG_STALE");
      storage.setItem(MCP_PLUGIN_SETTINGS_KEY, JSON.stringify(next));
    },
  };
}

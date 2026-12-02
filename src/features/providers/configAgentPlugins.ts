import { z } from "zod";
import { assertConfigPayloadSafe } from "../../domain/configTools.ts";
import type { ConfigPluginSettingsPort } from "./configAgent.ts";

/** Optional plugin metadata participates in the existing config transaction. */
export function createPluginConfigExtension(port?: ConfigPluginSettingsPort) {
  const read = async () => {
    const plugins = await port?.read();
    if (plugins !== undefined) assertConfigPayloadSafe(plugins);
    return plugins;
  };
  return {
    read,
    schemas: () => port?.schemas(),
    isDraft: (draft: unknown) =>
      Boolean(
        draft && typeof draft === "object" && Object.hasOwn(draft, "plugins"),
      ),
    metadata: (plugins?: Record<string, unknown>) =>
      port ? { plugins, settingsSchemas: port.schemas() } : {},
    propose(draft: unknown, previous?: Record<string, unknown>) {
      if (!port) throw new Error("CONFIG_PLUGIN_UNAVAILABLE");
      return {
        ...previous,
        ...port.validate(
          (draft as { plugins: Record<string, unknown> }).plugins,
        ),
      };
    },
    restore(saved: unknown, previous?: Record<string, unknown>) {
      if (saved === undefined) return previous;
      if (!port) throw new Error("CONFIG_PLUGIN_UNAVAILABLE");
      assertConfigPayloadSafe(saved);
      const parsed = z.record(z.string(), z.json()).safeParse(saved);
      if (!parsed.success) throw new Error("CONFIG_PLUGIN_INVALID");
      return parsed.data;
    },
    changed(
      previous?: Record<string, unknown>,
      next?: Record<string, unknown>,
    ) {
      return [
        ...new Set([
          ...Object.keys(previous ?? {}),
          ...Object.keys(next ?? {}),
        ]),
      ].filter(
        (id) => JSON.stringify(previous?.[id]) !== JSON.stringify(next?.[id]),
      );
    },
    diff: (changed: string[]) => (changed.length ? { plugins: changed } : {}),
    snapshot: (plugins?: Record<string, unknown>) =>
      plugins === undefined ? {} : { plugins: structuredClone(plugins) },
    async confirm(
      changed: string[],
      next: Record<string, unknown> | undefined,
      version: string,
      readVersion: () => Promise<string>,
      signal?: AbortSignal,
    ) {
      if (!changed.length) return;
      if (!port || !(await port.confirm(changed, signal)))
        throw new Error("CONFIG_CONFIRMATION_REQUIRED");
      signal?.throwIfAborted();
      if ((await readVersion()) !== version) throw new Error("CONFIG_STALE");
      port.validate(
        Object.fromEntries(
          changed
            .filter((id) => Object.hasOwn(next!, id))
            .map((id) => [id, next![id]]),
        ),
      );
    },
    async write(
      changed: string[],
      next: Record<string, unknown> | undefined,
      previous: Record<string, unknown> | undefined,
      provider: {
        diff: Record<string, readonly unknown[]>;
        write(): Promise<void>;
      },
    ) {
      if (
        !changed.length ||
        Object.values(provider.diff).some((entries) => entries.length)
      )
        await provider.write();
      if (changed.length) await port!.write(next!, previous!);
    },
  };
}

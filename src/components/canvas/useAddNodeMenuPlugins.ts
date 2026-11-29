import { useSyncExternalStore, type ReactNode } from "react";
import {
  pluginStore,
  listPluginNodeDefinitions,
  getPluginNodesRevision,
  subscribePluginNodes,
} from "../../features/plugins/index.ts";

export function useAddNodeMenuPlugins(onChoosePlugin?: (type: string) => void) {
  const pluginState = useSyncExternalStore(
    pluginStore.subscribe,
    pluginStore.getState,
  );
  useSyncExternalStore(subscribePluginNodes, getPluginNodesRevision);
  const enabledIds = new Set(
    pluginState.plugins.filter((r) => r.enabled).map((r) => r.id),
  );
  const pluginEntries = listPluginNodeDefinitions().filter(
    (e) =>
      enabledIds.has(e.pluginId) && e.definition.showInCreateMenu !== false,
  );
  return pluginEntries.map(({ definition }) => ({
    label: definition.title,
    icon: "puzzle" as const,
    pluginIcon: definition.icon as ReactNode,
    description: definition.description ?? definition.title,
    activate: onChoosePlugin
      ? () => onChoosePlugin(definition.type)
      : undefined,
  }));
}

import { useSyncExternalStore } from "react";
import type { CatalogModel, ModelKind } from "./modelCatalog.ts";
import {
  addCustomModel,
  getConnectionPrefs,
  mergeCatalogWithPreferences,
  removeCustomModel,
  setDefaultModel,
  setModelEnabled,
  subscribeCatalogPreferences,
  type ConnectionCatalogPrefs,
  type ModelCatalogEntry,
} from "../../integrations/providers/modelCatalogPreferences.ts";
export * from "../../integrations/providers/modelCatalogPreferences.ts";

export function useModelCatalogPreferences(connectionKey: string): {
  prefs: ConnectionCatalogPrefs;
  setEnabled: (modelId: string, enabled: boolean) => void;
  setDefault: (modelId: string) => void;
  addCustom: (model: { id: string; kind?: ModelKind }) => CatalogModel;
  removeCustom: (modelId: string) => void;
  merge: (models: CatalogModel[]) => ModelCatalogEntry[];
} {
  useSyncExternalStore(
    subscribeCatalogPreferences,
    () => {
      // Store revision snapshot for re-render
      return JSON.stringify(getConnectionPrefs(connectionKey));
    },
    () => "",
  );

  return {
    prefs: getConnectionPrefs(connectionKey),
    setEnabled: (modelId, enabled) =>
      setModelEnabled(connectionKey, modelId, enabled),
    setDefault: (modelId) => setDefaultModel(connectionKey, modelId),
    addCustom: (model) => addCustomModel(connectionKey, model),
    removeCustom: (modelId) => removeCustomModel(connectionKey, modelId),
    merge: (models) => mergeCatalogWithPreferences(connectionKey, models),
  };
}

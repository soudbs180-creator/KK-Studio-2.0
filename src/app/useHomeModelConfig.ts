import { useEffect, useMemo, useState } from "react";
import {
  MODEL_PROVIDER_STORAGE_KEY,
  parseModelProvider,
} from "../domain/modelProvider";
import {
  enabledModelsForConnection,
  subscribeCatalogPreferences,
} from "../features/models/index.ts";
import { isConnectionReady } from "../domain/providerConnections.ts";
import {
  findModelProfileConnection,
  newModelProfileConnection,
  loadProviderConnectionsDurable,
  persistProviderConnectionsDurable,
  readProviderConnections,
} from "../features/creation/index.ts";

export function useHomeModelConfig() {
  const [providerVersion, setProviderVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const native = await loadProviderConnectionsDurable();
        if (!active) return;
        if (native) {
          setProviderVersion((value) => value + 1);
        } else {
          const local = readProviderConnections();
          if (local.length > 0) {
            await persistProviderConnectionsDurable(local);
          }
        }
      } catch (error) {
        console.warn(
          "[App] Failed to synchronize durable provider connections:",
          error,
        );
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const syncProvider = () => setProviderVersion((value) => value + 1);
    window.addEventListener("kk:model-provider-changed", syncProvider);
    const unsubscribe = subscribeCatalogPreferences(syncProvider);
    return () => {
      unsubscribe();
      window.removeEventListener("kk:model-provider-changed", syncProvider);
    };
  }, []);
  return useMemo(() => {
    void providerVersion;
    try {
      const profile = parseModelProvider(
        localStorage.getItem(MODEL_PROVIDER_STORAGE_KEY),
      ).profile;
      const connections = [...readProviderConnections()];
      let legacy = findModelProfileConnection(profile, connections);
      if (
        !legacy &&
        profile.model &&
        !profile.connectionId &&
        !connections.some(
          (c) => c.baseUrl === profile.baseUrl && c.provider === profile.name,
        )
      ) {
        legacy = newModelProfileConnection(profile);
        connections.push(legacy);
      }
      const models = connections
        .filter((c) => c.kind === "user_byok" && isConnectionReady(c))
        .flatMap((c) =>
          enabledModelsForConnection(c)
            .filter((m) => m.kind !== "unknown")
            .map((m) => ({ ...m, connectionId: c.id })),
        );
      const model =
        (
          models.find((m) => m.connectionId === legacy?.id && m.isDefault) ??
          models.find(
            (m) => m.connectionId === legacy?.id && m.id === profile.model,
          ) ??
          models.find((m) => m.kind === "image") ??
          models[0]
        )?.id ?? "";
      return { model, configured: Boolean(model) };
    } catch (error) {
      console.warn("[App] Failed to resolve home model config:", error);
      return { model: "", configured: false };
    }
  }, [providerVersion]);
}

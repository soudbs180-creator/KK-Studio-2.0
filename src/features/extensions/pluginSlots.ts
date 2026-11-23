import type { PluginStatus } from "../capabilities/index.ts";
import { slotRegistry, type SlotRegistry } from "./slotRegistry.ts";

interface PluginSlotHost {
  list(): PluginStatus[];
  subscribe(listener: () => void): () => void;
  renderSlot(id: string, slot: string, context: unknown): (() => void) | void;
}

/** The existing UI registry consumes the kernel manifest; no second contribution list. */
export function connectPluginSlots(
  host: PluginSlotHost,
  registry: SlotRegistry = slotRegistry,
): () => void {
  let mounted = new Map<string, number | undefined>();
  const sync = () => {
    const active = host.list().filter((item) => item.state === "ACTIVE");
    const next = new Map(active.map((item) => [item.id, item.revision]));
    const previous = mounted;
    mounted = next;
    for (const id of previous.keys())
      if (!next.has(id)) registry.replaceExtension(id, []);
    for (const { id, manifest, revision } of active) {
      if (previous.has(id) && previous.get(id) === revision) continue;
      registry.replaceExtension(
        id,
        manifest!.uiSlots.map((slot) => ({
          ...slot,
          render: (context) => host.renderSlot(id, slot.id, context),
        })),
      );
    }
  };
  const unsubscribe = host.subscribe(sync);
  sync();
  return () => {
    unsubscribe();
    for (const id of mounted.keys()) registry.replaceExtension(id, []);
    mounted.clear();
  };
}

/**
 * Global UI Slot Registry.
 *
 * Implements "Persistent Registry, Transient Mounts":
 * Extension registrations persist safely across React component mount/unmount cycles.
 */
import type {
  DisposeFn,
  SlotDefinition,
  SlotHandle,
} from "./extensionTypes.ts";

const EMPTY_SLOTS: readonly SlotDefinition[] = [];

export class SlotRegistry {
  readonly #slots = new Map<string, Map<string, SlotDefinition>>();
  readonly #snapshots = new Map<string, readonly SlotDefinition[]>();
  readonly #listeners = new Set<(slotId?: string) => void>();

  register(extId: string, def: SlotDefinition): SlotHandle {
    const slotId = def.slot;
    let slotMap = this.#slots.get(slotId);
    if (!slotMap) {
      slotMap = new Map();
      this.#slots.set(slotId, slotMap);
    }

    const itemId =
      def.id ??
      `${extId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const fullDef: SlotDefinition = {
      ...def,
      id: itemId,
      extensionId: extId,
      order: def.order ?? 0,
    };

    const key = JSON.stringify([extId, itemId]);
    slotMap.set(key, fullDef);
    this.#notify(slotId);

    return {
      id: itemId,
      slot: slotId,
      refresh: () => {
        if (!slotMap.has(key)) return;
        slotMap.set(key, { ...slotMap.get(key)! });
        this.#notify(slotId);
      },
      dispose: () => this.unregister(extId, itemId, slotId),
    };
  }

  unregister(extId: string, itemId: string, slotId?: string): void {
    const key = JSON.stringify([extId, itemId]);
    if (slotId) {
      const map = this.#slots.get(slotId);
      if (map && map.delete(key)) {
        if (map.size === 0) this.#slots.delete(slotId);
        this.#notify(slotId);
      }
      return;
    }

    for (const [sId, map] of this.#slots.entries()) {
      if (map.delete(key)) {
        if (map.size === 0) this.#slots.delete(sId);
        this.#notify(sId);
      }
    }
  }

  unregisterExtension(extId: string): void {
    let changed = false;
    for (const [slotId, map] of this.#slots.entries()) {
      for (const [itemId, def] of map.entries()) {
        if (def.extensionId === extId) {
          map.delete(itemId);
          changed = true;
        }
      }
      if (map.size === 0) this.#slots.delete(slotId);
    }
    if (changed) this.#notify();
  }

  /** Commit a complete manifest projection with one notification, without an empty frame. */
  replaceExtension(
    extId: string,
    definitions: readonly SlotDefinition[],
  ): void {
    if (definitions.some((item) => !item.id || !item.slot))
      throw new Error("Slot replacement requires stable identities");
    const next = new Map<string, Map<string, SlotDefinition>>();
    const changed = new Set<string>();
    for (const [slot, items] of this.#slots) {
      const retained = new Map(
        [...items].filter(([, item]) => item.extensionId !== extId),
      );
      if (retained.size !== items.size) changed.add(slot);
      if (retained.size) next.set(slot, retained);
    }
    for (const def of definitions) {
      changed.add(def.slot);
      const items = next.get(def.slot) ?? new Map<string, SlotDefinition>();
      items.set(JSON.stringify([extId, def.id]), {
        ...def,
        extensionId: extId,
        order: def.order ?? 0,
      });
      next.set(def.slot, items);
    }
    this.#slots.clear();
    for (const [slot, items] of next) this.#slots.set(slot, items);
    for (const slot of changed) this.#notify(slot);
  }

  getItems(slotId: string): readonly SlotDefinition[] {
    const snapshot = this.#snapshots.get(slotId);
    if (snapshot) return snapshot;
    const map = this.#slots.get(slotId);
    if (!map || map.size === 0) return EMPTY_SLOTS;
    const items = [...map.values()].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0),
    );
    this.#snapshots.set(slotId, items);
    return items;
  }

  subscribe(slotId: string, callback: () => void): DisposeFn {
    const listener = (changedSlotId?: string) => {
      if (!changedSlotId || changedSlotId === slotId) {
        callback();
      }
    };
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  clear(): void {
    this.#slots.clear();
    this.#notify();
  }

  #notify(slotId?: string): void {
    if (slotId) this.#snapshots.delete(slotId);
    else this.#snapshots.clear();
    for (const listener of this.#listeners) {
      try {
        listener(slotId);
      } catch (err) {
        console.error("[SlotRegistry] Listener error:", err);
      }
    }
  }
}

export const slotRegistry = new SlotRegistry();

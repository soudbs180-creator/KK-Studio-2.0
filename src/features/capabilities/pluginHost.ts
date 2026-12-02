import {
  CREATION_CONTRACTS_VERSION,
  capabilityVersionMatches,
  kernelPluginManifestSchema,
  portIdSchema,
} from "../../../packages/creation-contracts/index.ts";
import {
  CapabilityRegistry,
  CapabilityRegistryError,
  type CapabilityExecutionContext,
} from "./capabilityRegistry.ts";
import { PluginEventSource } from "./pluginEventSource.ts";
import type {
  PluginCleanup,
  PluginContext,
  PluginFactory,
  PluginHostOptions,
  PluginInstance,
  PluginStatus,
} from "./pluginHostTypes.ts";

interface Registration extends PluginStatus {
  instance: PluginInstance;
  cleanups: PluginCleanup[];
}

/** Lifecycle and dispatch only. Ports retain the existing task/storage/provider runtimes. */
export class PluginHost<Events extends object, Ports extends object> {
  private readonly records = new Map<string, Registration>();
  private readonly listeners = new Set<() => void>();
  private readonly bus: PluginEventSource<Events>;
  private readonly options: PluginHostOptions<Events, Ports>;
  private registry: CapabilityRegistry;
  private pending: Promise<unknown> = Promise.resolve();
  private revision = 0;

  constructor(options: PluginHostOptions<Events, Ports>) {
    this.options = {
      ...options,
      ports: { ...options.ports },
      schemas: new Map(options.schemas),
    };
    this.bus = new PluginEventSource({ ...options.events });
    this.registry = new CapabilityRegistry(options.schemas);
  }
  list(): PluginStatus[] {
    return [...this.records.values()].map((record) => this.status(record));
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  registerPlugin(
    manifest: unknown,
    factory: PluginFactory<Events, Ports>,
  ): Promise<PluginStatus> {
    return this.serial(() => this.install(manifest, factory));
  }
  replacePlugin(
    id: string,
    manifest: unknown,
    factory: PluginFactory<Events, Ports>,
  ): Promise<PluginStatus> {
    return this.serial(async () => {
      const previous = this.records.get(id);
      if (!previous) throw new Error("plugin_not_registered");
      return this.install(manifest, factory, previous);
    });
  }
  unregisterPlugin(id: string): Promise<boolean> {
    return this.serial(async () => {
      const record = this.records.get(id);
      if (!record) return false;
      record.state = "DISABLED";
      this.records.delete(id);
      this.registry = this.buildRegistry();
      this.notify();
      await this.cleanup(record);
      return true;
    });
  }
  publish<K extends Extract<keyof Events, string>>(
    event: K,
    payload: Events[K],
  ): Promise<void> {
    return this.bus.publish(event, payload);
  }
  runCapability(
    id: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<string> {
    return this.registry.run(id, input, context);
  }
  runCapabilityStructured<T = unknown>(
    id: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<T> {
    return this.registry.runStructured<T>(id, input, context);
  }
  resolveCapability(
    id: string,
    constraints: Parameters<CapabilityRegistry["resolve"]>[1],
  ) {
    return this.registry.resolve(id, constraints);
  }
  listCapabilities() {
    return this.registry.list();
  }
  hasCapabilitySchema(name: string): boolean {
    return this.registry.hasSchema(name);
  }
  hasSameCapabilitySchema(leftName: string, rightName: string): boolean {
    return this.registry.hasSameSchema(leftName, rightName);
  }
  runMcpTool(
    name: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<string> {
    const tool = this.list()
      .filter((item) => item.state === "ACTIVE")
      .flatMap((item) => item.manifest!.mcpTools)
      .find((item) => item.name === name);
    if (!tool) return Promise.reject(new Error("mcp_tool_unavailable"));
    return this.runCapability(tool.capabilityId, input, context);
  }
  renderSlot(id: string, slot: string, context: unknown): (() => void) | void {
    const record = this.records.get(id);
    if (!record || !this.active(record)) return;
    try {
      const cleanup = record.instance.slots?.[slot]?.(context);
      if (cleanup)
        return () => {
          try {
            void Promise.resolve(cleanup()).catch(() =>
              this.fault(record, "slot_cleanup_failed"),
            );
          } catch {
            this.fault(record, "slot_cleanup_failed");
          }
        };
    } catch {
      this.fault(record, "slot_failed");
    }
  }

  private serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(operation);
    this.pending = result.catch(() => undefined);
    return result;
  }
  private async install(
    input: unknown,
    factory: PluginFactory<Events, Ports>,
    previous?: Registration,
  ): Promise<PluginStatus> {
    const parsed = kernelPluginManifestSchema.safeParse(input);
    if (!parsed.success) {
      const id =
        input && typeof input === "object" && "id" in input
          ? portIdSchema.safeParse(input.id)
          : undefined;
      const status: PluginStatus = {
        id: id?.success ? id.data : "(invalid)",
        state: "DISABLED",
        reason: "invalid_manifest",
      };
      if (id?.success && !previous && !this.records.has(id.data)) {
        this.records.set(id.data, { ...status, instance: {}, cleanups: [] });
        this.notify();
      }
      return status;
    }
    const manifest = parsed.data;
    if (previous && previous.id !== manifest.id)
      return {
        id: previous.id,
        state: "DISABLED",
        reason: "plugin_id_mismatch",
      };
    if (!previous && this.records.has(manifest.id))
      throw new Error("duplicate_plugin");
    const record: Registration = {
      id: manifest.id,
      manifest,
      revision: ++this.revision,
      state: "INITIALIZING",
      instance: {},
      cleanups: [],
    };
    const unavailable = this.unavailable(record);
    if (unavailable) {
      record.state = "DISABLED";
      record.reason = unavailable;
    } else {
      try {
        const instance = await factory(this.context(record));
        record.instance = {
          ...instance,
          capabilities: { ...instance.capabilities },
          slots: { ...instance.slots },
        };
        if (record.instance.dispose)
          record.cleanups.push(record.instance.dispose);
        this.assertHandlers(record);
        const registry = this.buildRegistry(record);
        record.state = "ACTIVE";
        this.records.set(record.id, record);
        this.registry = registry;
        if (previous) previous.state = "DISABLED";
        this.notify();
        if (previous) await this.cleanup(previous);
        return this.status(record);
      } catch {
        record.state = "DEGRADED";
        record.reason = "initialization_failed";
        await this.cleanup(record);
      }
    }
    // Failed candidates never displace the live plugin or its event subscriptions.
    if (!previous) {
      this.records.set(record.id, record);
      this.notify();
    }
    return this.status(record);
  }
  private unavailable(record: Registration): string | undefined {
    const manifest = record.manifest!;
    if (
      !capabilityVersionMatches(
        this.options.contractVersion ?? CREATION_CONTRACTS_VERSION,
        manifest.contractRange,
      )
    )
      return "incompatible_contract";
    for (const id of manifest.requires) {
      if (!Object.hasOwn(this.options.ports, id)) return "missing_port";
      const port = this.options.ports[id as keyof Ports];
      if (
        !port ||
        !capabilityVersionMatches(port.version, manifest.contractRange)
      )
        return "incompatible_port";
    }
    if (
      [...manifest.events.publishes, ...manifest.events.subscribes].some(
        (id) => !this.bus.has(id),
      )
    )
      return "unknown_event";
    const peers = this.list().filter(
      (item) => item.id !== record.id && item.state === "ACTIVE",
    );
    if (
      peers.some(
        (item) => item.manifest!.storageNamespace === manifest.storageNamespace,
      )
    )
      return "duplicate_storage_namespace";
    if (
      peers.some((item) =>
        item.manifest!.mcpTools.some((tool) =>
          manifest.mcpTools.some((next) => next.name === tool.name),
        ),
      )
    )
      return "duplicate_mcp_tool";
    if (
      peers.some((item) =>
        item.manifest!.provides.some((cap) =>
          manifest.provides.some((next) => next.id === cap.id),
        ),
      )
    )
      return "duplicate_capability";
  }
  private context(record: Registration): PluginContext<Events, Ports> {
    const manifest = record.manifest!;
    const usable = () => {
      if (record.state !== "INITIALIZING" && !this.active(record))
        throw new Error("plugin_inactive");
    };
    return {
      manifest: structuredClone(manifest),
      getPort: (id) => {
        usable();
        if (!manifest.requires.includes(id)) throw new Error("undeclared_port");
        return this.options.ports[id].value;
      },
      publish: (event, payload) => {
        if (!this.active(record)) throw new Error("plugin_inactive");
        if (!manifest.events.publishes.includes(event))
          throw new Error("undeclared_event");
        return this.bus.publish(event, payload);
      },
      subscribe: (event, handler) => {
        usable();
        if (!manifest.events.subscribes.includes(event))
          throw new Error("undeclared_event");
        const dispose = this.bus.subscribe(event, {
          active: () => this.active(record),
          handle: (payload) => handler(payload as Events[typeof event]),
          fault: () => this.fault(record, "event_handler_failed"),
        });
        record.cleanups.push(dispose);
        return dispose;
      },
      runCapability: (id, input, context) => {
        if (!this.active(record))
          return Promise.reject(new Error("plugin_inactive"));
        return this.runCapability(id, input, context);
      },
      onCleanup: (cleanup) => {
        usable();
        record.cleanups.push(cleanup);
      },
    };
  }
  private assertHandlers(record: Registration): void {
    for (const [declarations, handlers] of [
      [record.manifest!.provides, record.instance.capabilities ?? {}],
      [record.manifest!.uiSlots, record.instance.slots ?? {}],
    ] as const) {
      if (
        declarations.some((item) => typeof handlers[item.id] !== "function") ||
        Object.keys(handlers).some(
          (id) => !declarations.some((item) => item.id === id),
        )
      )
        throw new Error("invalid_plugin_handlers");
    }
  }
  private buildRegistry(candidate?: Registration): CapabilityRegistry {
    const registry = new CapabilityRegistry(this.options.schemas);
    const records = [...this.records.values()].filter(
      (item) => this.active(item) && item.id !== candidate?.id,
    );
    if (candidate) records.push(candidate);
    for (const record of records)
      for (const manifest of record.manifest!.provides)
        registry.register(manifest, async (...args) => {
          if (!this.active(record)) throw new Error("plugin_inactive");
          try {
            return await record.instance.capabilities![manifest.id](...args);
          } catch (error) {
            if (
              error instanceof CapabilityRegistryError &&
              error.code === "execution_rejected"
            )
              throw error;
            this.fault(record, "capability_failed");
            throw new Error("plugin_capability_failed", { cause: error });
          }
        });
    return registry;
  }
  private active(record: Registration): boolean {
    return record.state === "ACTIVE" && this.records.get(record.id) === record;
  }
  private fault(record: Registration, reason: string): void {
    if (!this.active(record)) return;
    record.state = "DEGRADED";
    record.reason = reason;
    this.registry = this.buildRegistry();
    this.notify();
    void this.cleanup(record);
  }
  private async cleanup(record: Registration): Promise<void> {
    for (const dispose of record.cleanups.splice(0).reverse())
      try {
        await dispose();
      } catch {
        record.reason ??= "cleanup_failed";
      }
  }
  private status({
    id,
    state,
    revision,
    reason,
    manifest,
  }: Registration): PluginStatus {
    return structuredClone({ id, state, revision, reason, manifest });
  }
  private notify(): void {
    for (const listener of [...this.listeners])
      try {
        void Promise.resolve(listener()).catch(() =>
          console.error("[PluginHost] Observer failed"),
        );
      } catch {
        console.error("[PluginHost] Observer failed");
      }
  }
}

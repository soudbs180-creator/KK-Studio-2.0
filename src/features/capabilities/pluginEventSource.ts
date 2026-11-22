import { signalPipeline } from "../../../packages/creation-contracts/index.ts";
import type { PluginEventSchemas } from "./pluginHostTypes.ts";

interface Listener {
  active(): boolean;
  handle(payload: unknown): void | Promise<void>;
  fault(): void;
}
/** Host-scoped transport adapter for manifest events. */
export class PluginEventSource<Events extends object> {
  private readonly schemas: PluginEventSchemas<Events>;
  constructor(schemas: PluginEventSchemas<Events>) {
    this.schemas = schemas;
  }

  has(event: string): boolean {
    return Object.hasOwn(this.schemas, event);
  }
  subscribe<K extends keyof Events>(event: K, listener: Listener): () => void {
    return signalPipeline.subscribe<Events[K]>(this, event, async (payload) => {
      if (!listener.active()) return;
      try {
        await listener.handle(structuredClone(payload));
      } catch {
        listener.fault();
      }
    });
  }
  async publish<K extends keyof Events>(
    event: K,
    payload: Events[K],
  ): Promise<void> {
    if (!Object.hasOwn(this.schemas, event)) throw new Error("unknown_event");
    await signalPipeline.run(
      { kind: "plugin.event", payload },
      (source) => ({
        kind: "plugin.event.validated",
        payload: this.schemas[event].parse(source.payload),
      }),
      (signal) => ({ kind: "plugin.deliver", payload: signal.payload }),
      (action) => signalPipeline.publish(this, event, action.payload),
    );
  }
}

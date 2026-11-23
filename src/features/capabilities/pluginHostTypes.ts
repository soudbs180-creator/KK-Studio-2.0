import type {
  KernelPluginManifest,
  PortId,
} from "../../../packages/creation-contracts/index.ts";
import type {
  CapabilityExecutionContext,
  CapabilityExecutor,
  CapabilityParser,
} from "./capabilityRegistry.ts";

export type PluginState = "INITIALIZING" | "ACTIVE" | "DEGRADED" | "DISABLED";
export interface PluginStatus {
  id: string;
  state: PluginState;
  revision?: number;
  reason?: string;
  manifest?: KernelPluginManifest;
}
export type PluginCleanup = () => void | Promise<void>;
export type PluginSlotRenderer = (context: unknown) => void | PluginCleanup;
export interface PluginInstance {
  capabilities?: Readonly<Record<string, CapabilityExecutor>>;
  slots?: Readonly<Record<string, PluginSlotRenderer>>;
  dispose?: PluginCleanup;
}
export type PluginEventSchemas<Events extends object> = {
  [K in keyof Events]: { parse(value: unknown): Events[K] };
};
export interface PluginContext<Events extends object, Ports extends object> {
  readonly manifest: KernelPluginManifest;
  getPort<K extends Extract<keyof Ports, PortId>>(id: K): Ports[K];
  publish<K extends Extract<keyof Events, string>>(
    event: K,
    payload: Events[K],
  ): Promise<void>;
  subscribe<K extends Extract<keyof Events, string>>(
    event: K,
    handler: (payload: Events[K]) => void | Promise<void>,
  ): () => void;
  runCapability(
    id: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<string>;
  onCleanup(cleanup: PluginCleanup): void;
}
export type PluginFactory<Events extends object, Ports extends object> = (
  context: PluginContext<Events, Ports>,
) => PluginInstance | Promise<PluginInstance>;
export interface PluginHostOptions<
  Events extends object,
  Ports extends object,
> {
  ports: { [K in keyof Ports]: { version: string; value: Ports[K] } };
  events: PluginEventSchemas<Events>;
  schemas: ReadonlyMap<string, CapabilityParser>;
  contractVersion?: string;
}

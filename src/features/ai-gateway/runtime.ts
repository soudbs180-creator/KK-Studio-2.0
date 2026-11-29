import { z } from "zod";
import {
  gatewaySettingsSchema,
  readGatewayPreferences,
  writeGatewayPreferences,
  type GatewayPreferenceStorage,
  type GatewaySettings,
} from "./gatewayPreferences.ts";
import type { DispatchRequest, Scheduler } from "./scheduler.ts";

export const gatewayRoutingPatchSchema = z
  .object({
    routeMode: z.enum(["direct", "pooled"]).optional(),
    mode: z.enum(["smart", "order", "rotate", "usage", "pace"]).optional(),
    maskOutbound: z.boolean().optional(),
    maxConcurrency: z.number().int().min(1).max(4).optional(),
    accountConcurrency: z.number().int().min(1).max(4).optional(),
  })
  .strict();

/** The host shares this scheduler with its HTTP chat endpoint and in-process agents. */
export class GatewayRuntime {
  readonly scheduler: Scheduler;
  readonly #resolveSecret: DispatchRequest["resolveSecret"];
  readonly #storage?: GatewayPreferenceStorage;
  #settings: GatewaySettings;
  #cursor: number;

  constructor(
    scheduler: Scheduler,
    resolveSecret: DispatchRequest["resolveSecret"],
    storage?: GatewayPreferenceStorage,
  ) {
    this.scheduler = scheduler;
    this.#resolveSecret = resolveSecret;
    this.#storage = storage;
    const { cursor = 0, ...settings } = readGatewayPreferences(storage) ?? {};
    this.#settings = gatewaySettingsSchema.parse(settings);
    this.#cursor = cursor;
    scheduler.configureConcurrency(
      this.#settings.maxConcurrency,
      this.#settings.accountConcurrency,
    );
    scheduler.configureRouting({ ...this.#settings, cursor });
  }

  settings() {
    const {
      routeMode,
      mode,
      maskOutbound,
      maxConcurrency,
      accountConcurrency,
    } = this.#settings;
    return {
      routeMode,
      mode,
      maskOutbound,
      maxConcurrency,
      accountConcurrency,
    };
  }

  configure(input: unknown) {
    let next: GatewaySettings;
    try {
      next = gatewaySettingsSchema.parse({
        ...this.#settings,
        ...gatewayRoutingPatchSchema.parse(input),
      });
    } catch {
      throw new Error("GATEWAY_SETTINGS_INVALID");
    }
    if (
      this.#storage &&
      !writeGatewayPreferences({ ...next, cursor: this.#cursor }, this.#storage)
    )
      throw new Error("GATEWAY_SETTINGS_WRITE_FAILED");
    this.scheduler.configureConcurrency(
      next.maxConcurrency,
      next.accountConcurrency,
    );
    this.#settings = next;
    this.scheduler.configureRouting({ ...next, cursor: this.#cursor });
    return this.settings();
  }

  status() {
    return {
      settings: this.settings(),
      quota: this.scheduler.quota(),
      accounts: this.scheduler.accountStatus(),
    };
  }

  async dispatch(request: Omit<DispatchRequest, "resolveSecret">) {
    const outcome = await this.scheduler.dispatch({
      ...request,
      routeMode: request.routeMode ?? this.#settings.routeMode,
      routing: request.routing ?? {
        mode: this.#settings.mode,
        cursor: this.#cursor,
      },
      resolveSecret: this.#resolveSecret,
    });
    this.#cursor += 1;
    this.scheduler.configureRouting({
      ...this.#settings,
      cursor: this.#cursor,
    });
    return outcome;
  }
}

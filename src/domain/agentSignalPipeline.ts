import type {
  Action,
  Policy,
  Signal,
  Source,
} from "../../packages/creation-contracts/index.ts";

export type {
  Action,
  Policy,
  Signal,
  SignalIdentity,
  SignalScopeKey,
  Source,
} from "../../packages/creation-contracts/index.ts";

export function defineSourceHandler<
  Input extends Source<string, unknown>,
  Output extends Signal<string, unknown>,
>(handler: (source: Input) => Output) {
  return handler;
}

export function defineSignalHandler<
  Input extends Signal<string, unknown>,
  Output extends Action<string, unknown>,
>(handler: (signal: Input) => Output) {
  return handler;
}

export function defineActionHandler<
  State,
  Input extends Action<string, unknown>,
>(handler: Policy<State, Input>) {
  return handler;
}

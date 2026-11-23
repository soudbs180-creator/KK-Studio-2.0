export type SignalScopeKey = `${"session" | "canvas" | "task"}:${string}`;

export interface SignalIdentity {
  readonly scopeKey: SignalScopeKey;
  readonly id: string;
}

export interface Source<Kind extends string, Payload> {
  readonly kind: Kind;
  readonly payload: Payload;
  readonly identity?: SignalIdentity;
}

export interface Signal<Kind extends string, Payload> {
  readonly kind: Kind;
  readonly payload: Payload;
}

export interface Action<Kind extends string, Payload> {
  readonly kind: Kind;
  readonly payload: Payload;
}

export type Policy<State, Input extends Action<string, unknown>> = (
  state: State,
  action: Input,
) => State;

type Sink<T> = (value: T) => void | Promise<void>;
const subscriptions = new WeakMap<object, Map<PropertyKey, Set<Sink<never>>>>();

export const signalPipeline = {
  run<
    Input extends Source<string, unknown>,
    Observation extends Signal<string, unknown>,
    Command extends Action<string, unknown>,
    Result,
  >(
    source: Input,
    interpret: (source: Input) => Observation,
    plan: (signal: Observation) => Command,
    apply: (action: Command) => Result,
  ): Result {
    return apply(plan(interpret(source)));
  },

  subscribe<T>(scope: object, topic: PropertyKey, sink: Sink<T>): () => void {
    const topics =
      subscriptions.get(scope) ?? new Map<PropertyKey, Set<Sink<never>>>();
    const sinks = topics.get(topic) ?? new Set<Sink<never>>();
    sinks.add(sink);
    topics.set(topic, sinks);
    subscriptions.set(scope, topics);
    return () => {
      sinks.delete(sink);
      if (!sinks.size && topics.get(topic) === sinks) topics.delete(topic);
      if (!topics.size && subscriptions.get(scope) === topics)
        subscriptions.delete(scope);
    };
  },

  async publish<T>(
    scope: object,
    topic: PropertyKey,
    value: T,
    isCurrent?: () => boolean,
  ): Promise<void> {
    const sinks = subscriptions.get(scope)?.get(topic) ?? [];
    await Promise.all(
      [...sinks].map(async (sink) => {
        try {
          if (isCurrent && !isCurrent()) return;
          await (sink as Sink<T>)(value);
        } catch {
          // An observer cannot affect the policy or another observer.
        }
      }),
    );
  },
};

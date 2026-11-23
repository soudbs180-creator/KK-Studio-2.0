// Pure browser + Node isomorphic protocol resilience, sanitization, ownership ledger & safety guards.

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const hash = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e!, 6) ^ rotr(e!, 11) ^ rotr(e!, 25);
      const ch = (e! & f!) ^ (~e! & g!);
      const temp1 = (h! + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a!, 2) ^ rotr(a!, 13) ^ rotr(a!, 22);
      const maj = (a! & b!) ^ (a! & c!) ^ (b! & c!);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d! + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    hash[0] = (hash[0]! + a!) >>> 0;
    hash[1] = (hash[1]! + b!) >>> 0;
    hash[2] = (hash[2]! + c!) >>> 0;
    hash[3] = (hash[3]! + d!) >>> 0;
    hash[4] = (hash[4]! + e!) >>> 0;
    hash[5] = (hash[5]! + f!) >>> 0;
    hash[6] = (hash[6]! + g!) >>> 0;
    hash[7] = (hash[7]! + h!) >>> 0;
  }

  return Array.from(hash)
    .map((word) => word.toString(16).padStart(8, "0"))
    .join("");
}

function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJsonStringify(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableJsonStringify(record[key])}`)
    .join(",")}}`;
}

// ---------- P0: Responses HTTP vs WebSocket Transport Split ----------

export interface ResponsesToolCall {
  readonly callId: string;
  readonly name: string;
  readonly argumentsJson: string;
}

export interface ResponsesHistoryItem {
  readonly role: "developer" | "user" | "assistant" | "tool";
  readonly content: string;
  readonly callId?: string;
  readonly toolCalls?: readonly ResponsesToolCall[];
}

export interface ResponsesAffinityState {
  readonly responseId: string;
  readonly model: string;
  readonly provider: string;
  readonly accountId: string;
  readonly consumedHistoryCount: number;
  readonly developerPromptApplied: boolean;
}

export interface ResponsesInputWireItem {
  readonly type: "message" | "function_call" | "function_call_output";
  readonly role?: "developer" | "user" | "assistant";
  readonly content?: string;
  readonly callId?: string;
  readonly name?: string;
  readonly arguments?: string;
  readonly output?: string;
}

export interface ResponsesTransportPayload {
  readonly mode: "full_http" | "ws_continuation" | "full_fallback_on_drift";
  readonly model: string;
  readonly previousResponseId?: string;
  readonly duplicateDeveloperSuppressed: boolean;
  readonly inputItems: readonly ResponsesInputWireItem[];
}

function encodeHistoryItem(
  item: ResponsesHistoryItem,
): ResponsesInputWireItem[] {
  const out: ResponsesInputWireItem[] = [];
  if (item.role === "tool") {
    out.push({
      type: "function_call_output",
      callId: item.callId,
      output: item.content,
    });
    return out;
  }
  if (item.content.length > 0 || !item.toolCalls?.length) {
    out.push({
      type: "message",
      role: item.role,
      content: item.content,
    });
  }
  for (const call of item.toolCalls ?? []) {
    out.push({
      type: "function_call",
      callId: call.callId,
      name: call.name,
      arguments: call.argumentsJson,
    });
  }
  return out;
}

function appendMissingToolCallPairs(
  deltaHistory: readonly ResponsesHistoryItem[],
  fullHistory: readonly ResponsesHistoryItem[],
): ResponsesHistoryItem[] {
  const pairedOutputs = new Set(
    deltaHistory
      .filter((item) => item.role === "tool" && item.callId)
      .map((item) => item.callId!),
  );
  const deltaCalls = new Set(
    deltaHistory.flatMap((item) =>
      (item.toolCalls ?? []).map((call) => call.callId),
    ),
  );
  const prefixPairs: ResponsesHistoryItem[] = [];
  for (const callId of pairedOutputs) {
    if (deltaCalls.has(callId)) continue;
    const ownerAssistant = fullHistory.find((item) =>
      item.toolCalls?.some((call) => call.callId === callId),
    );
    if (ownerAssistant && !deltaHistory.includes(ownerAssistant)) {
      prefixPairs.push(ownerAssistant);
    }
  }
  return [...prefixPairs, ...deltaHistory];
}

export function buildResponsesTransportPayload(input: {
  readonly transport: "http" | "websocket";
  readonly model: string;
  readonly provider: string;
  readonly accountId: string;
  readonly developerPrompt?: string;
  readonly history: readonly ResponsesHistoryItem[];
  readonly previousState?: ResponsesAffinityState;
}): ResponsesTransportPayload {
  const prev = input.previousState;
  const affinityValid = Boolean(
    prev &&
    prev.responseId &&
    prev.model === input.model &&
    prev.provider === input.provider &&
    prev.accountId === input.accountId &&
    prev.consumedHistoryCount >= 0 &&
    prev.consumedHistoryCount <= input.history.length,
  );

  if (input.transport === "http" || !prev || !affinityValid) {
    const mode =
      input.transport === "websocket" && prev && !affinityValid
        ? "full_fallback_on_drift"
        : "full_http";
    const items = input.history.flatMap(encodeHistoryItem);
    const hasDeveloper = items.some(
      (item) => item.type === "message" && item.role === "developer",
    );
    if (input.developerPrompt && !hasDeveloper) {
      items.unshift({
        type: "message",
        role: "developer",
        content: input.developerPrompt,
      });
    }
    return {
      mode,
      model: input.model,
      duplicateDeveloperSuppressed: false,
      inputItems: items,
    };
  }

  const rawDelta = input.history.slice(prev.consumedHistoryCount);
  let suppressedDeveloper = false;
  const filteredDelta = rawDelta.filter((item) => {
    if (item.role === "developer" && prev.developerPromptApplied) {
      suppressedDeveloper = true;
      return false;
    }
    return true;
  });
  if (input.developerPrompt && prev.developerPromptApplied) {
    suppressedDeveloper = true;
  }

  const repairedDelta = appendMissingToolCallPairs(
    filteredDelta,
    input.history,
  );
  return {
    mode: "ws_continuation",
    model: input.model,
    previousResponseId: prev.responseId,
    duplicateDeveloperSuppressed: suppressedDeveloper,
    inputItems: repairedDelta.flatMap(encodeHistoryItem),
  };
}

// ---------- P0: Verified Final Response ID ----------

export function extractVerifiedFinalResponseId(input: {
  readonly upstreamResponseId?: string;
  readonly localRequestId?: string;
  readonly completed: boolean;
  readonly aborted: boolean;
  readonly streamFailed: boolean;
  readonly usage?: {
    readonly promptTokens?: number;
    readonly completionTokens?: number;
    readonly totalTokens?: number;
  };
}): string | undefined {
  if (!input.completed || input.aborted || input.streamFailed) {
    return undefined;
  }
  const upstream = input.upstreamResponseId?.trim();
  if (!upstream || upstream === input.localRequestId) {
    return undefined;
  }
  const usage = input.usage;
  if (!usage) return undefined;
  const inTokens = usage.promptTokens;
  const outTokens = usage.completionTokens;
  if (
    typeof inTokens !== "number" ||
    typeof outTokens !== "number" ||
    !Number.isFinite(inTokens) ||
    !Number.isFinite(outTokens) ||
    inTokens < 0 ||
    outTokens < 0
  ) {
    return undefined;
  }
  return upstream;
}

// ---------- P1: Foreign Reasoning Sanitizer + Scoped 24h Signature Cache ----------

export interface SanitisableMessage {
  readonly id?: string;
  readonly role: string;
  readonly provider?: string;
  readonly type?: string;
  readonly content: string;
  readonly reasoning?: unknown;
  readonly thoughtSignature?: string;
  readonly thinkingBlocks?: readonly unknown[];
}

export interface SignatureCacheScope {
  readonly sessionId: string;
  readonly accountId: string;
  readonly model: string;
}

const SIGNATURE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export class ForeignReasoningSanitizer {
  readonly #now: () => number;
  readonly #ttlMs: number;
  readonly #cache = new Map<string, { signature: string; expiresAt: number }>();

  constructor(
    options: { readonly now?: () => number; readonly ttlMs?: number } = {},
  ) {
    this.#now = options.now ?? Date.now;
    this.#ttlMs = options.ttlMs ?? SIGNATURE_CACHE_TTL_MS;
  }

  #cacheKey(scope: SignatureCacheScope, messageId: string): string {
    return `${scope.sessionId}::${scope.accountId}::${scope.model}::${messageId}`;
  }

  cacheThoughtSignature(
    scope: SignatureCacheScope,
    messageId: string,
    signature: string,
  ): void {
    this.#cache.set(this.#cacheKey(scope, messageId), {
      signature,
      expiresAt: this.#now() + this.#ttlMs,
    });
  }

  getCachedSignature(
    scope: SignatureCacheScope,
    messageId: string,
  ): string | undefined {
    const key = this.#cacheKey(scope, messageId);
    const entry = this.#cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.#now()) {
      this.#cache.delete(key);
      return undefined;
    }
    return entry.signature;
  }

  sanitizeMessages(
    messages: readonly SanitisableMessage[],
    targetProvider: string,
  ): {
    readonly messages: SanitisableMessage[];
    readonly strippedCount: number;
    readonly foreignCompactionDropped: number;
    readonly events: string[];
  } {
    const clean: SanitisableMessage[] = [];
    const events: string[] = [];
    let strippedCount = 0;
    let foreignCompactionDropped = 0;

    for (const msg of messages) {
      const isForeign =
        Boolean(msg.provider) && msg.provider !== targetProvider;
      if (msg.type === "compaction" && isForeign) {
        foreignCompactionDropped += 1;
        if (!events.includes("foreign_compaction_dropped")) {
          events.push("foreign_compaction_dropped");
        }
        continue;
      }

      if (
        isForeign &&
        (msg.reasoning !== undefined ||
          msg.thoughtSignature !== undefined ||
          msg.thinkingBlocks !== undefined)
      ) {
        strippedCount += 1;
        const sanitized: SanitisableMessage = {
          role: msg.role,
          content: msg.content,
          ...(msg.id === undefined ? {} : { id: msg.id }),
          ...(msg.provider === undefined ? {} : { provider: msg.provider }),
          ...(msg.type === undefined ? {} : { type: msg.type }),
        };
        clean.push(sanitized);
        continue;
      }

      clean.push(msg);
    }

    return {
      messages: clean,
      strippedCount,
      foreignCompactionDropped,
      events,
    };
  }
}

// ---------- P1: CLI / MCP Config Ownership Ledger ----------

export interface ManagedFieldOwnership {
  readonly owner: "kk_managed" | "user_existing";
  readonly previousValue?: unknown;
  readonly appliedHash: string;
}

export type OwnershipLedger = Readonly<Record<string, ManagedFieldOwnership>>;

export class ConfigOwnershipLedgerManager {
  applyManagedFields(
    currentConfig: Readonly<Record<string, unknown>>,
    managedUpdates: Readonly<Record<string, unknown>>,
    existingLedger: OwnershipLedger = {},
  ): {
    readonly nextConfig: Record<string, unknown>;
    readonly ledger: OwnershipLedger;
  } {
    const nextConfig: Record<string, unknown> = { ...currentConfig };
    const nextLedger: Record<string, ManagedFieldOwnership> = {
      ...existingLedger,
    };

    for (const [field, value] of Object.entries(managedUpdates)) {
      const prevEntry = nextLedger[field];
      const previousValue =
        prevEntry !== undefined
          ? prevEntry.previousValue
          : currentConfig[field];
      nextConfig[field] = value;
      nextLedger[field] = {
        owner: "kk_managed",
        previousValue,
        appliedHash: sha256Hex(stableJsonStringify(value)),
      };
    }

    return { nextConfig, ledger: nextLedger };
  }

  previewDisconnectRollback(
    currentConfig: Readonly<Record<string, unknown>>,
    ledger: OwnershipLedger,
  ): {
    readonly rolledBackConfig: Record<string, unknown>;
    readonly restoredFields: string[];
    readonly preservedFields: string[];
    readonly driftReasonByField: Record<string, "user_drift_preserved">;
  } {
    const rolledBackConfig: Record<string, unknown> = { ...currentConfig };
    const restoredFields: string[] = [];
    const preservedFields: string[] = [];
    const driftReasonByField: Record<string, "user_drift_preserved"> = {};

    for (const [field, ownership] of Object.entries(ledger)) {
      if (ownership.owner !== "kk_managed") {
        preservedFields.push(field);
        continue;
      }
      const currentHash = sha256Hex(stableJsonStringify(currentConfig[field]));
      if (currentHash !== ownership.appliedHash) {
        preservedFields.push(field);
        driftReasonByField[field] = "user_drift_preserved";
        continue;
      }
      if (ownership.previousValue === undefined) {
        delete rolledBackConfig[field];
      } else {
        rolledBackConfig[field] = ownership.previousValue;
      }
      restoredFields.push(field);
    }

    return {
      rolledBackConfig,
      restoredFields,
      preservedFields,
      driftReasonByField,
    };
  }
}

// ---------- P1: Tool Safety, Replay Checkpoint & Dialect Schema Sanitizer ----------

export interface ToolCommitIntent {
  readonly callId: string;
  readonly toolName: string;
  readonly recordedReplaySafe: boolean;
}

function isPlainSchemaObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isUnsupportedSchemaKey(
  key: string,
  dialect: "anthropic" | "gemini",
): boolean {
  if (key === "$schema" || key === "$id") return true;
  if (
    dialect === "gemini" &&
    (key === "additionalProperties" || key === "format")
  ) {
    return true;
  }
  return false;
}

export class GatewayToolSafetyGuard {
  readonly #failureThreshold: number;
  readonly #repeatFailures = new Map<string, number>();

  constructor(failureThreshold = 3) {
    this.#failureThreshold = Math.max(1, failureThreshold);
  }

  evaluateToolCall(input: {
    readonly finishReason?: string;
    readonly toolName: string;
    readonly args: unknown;
    readonly replaySafe: boolean;
  }):
    | { readonly allowed: true; readonly fingerprint: string }
    | {
        readonly allowed: false;
        readonly reason:
          "truncated_tool_call_blocked" | "tool_circuit_breaker_open";
      } {
    if (input.finishReason === "length") {
      return { allowed: false, reason: "truncated_tool_call_blocked" };
    }
    if (this.isBreakerTripped(input.toolName)) {
      return { allowed: false, reason: "tool_circuit_breaker_open" };
    }
    return {
      allowed: true,
      fingerprint: this.computeApprovalFingerprint(input.toolName, input.args),
    };
  }

  computeApprovalFingerprint(toolName: string, args: unknown): string {
    return sha256Hex(`${toolName}:${stableJsonStringify(args)}`);
  }

  verifyApprovalFingerprint(
    expectedFingerprint: string,
    toolName: string,
    args: unknown,
  ): boolean {
    return (
      this.computeApprovalFingerprint(toolName, args) === expectedFingerprint
    );
  }

  recordCommitIntent(
    callId: string,
    toolName: string,
    options: { readonly recordedReplaySafe: boolean },
  ): ToolCommitIntent {
    return {
      callId,
      toolName,
      recordedReplaySafe: options.recordedReplaySafe,
    };
  }

  canReplayCommitIntent(
    intent: ToolCommitIntent,
    currentReplaySafe: boolean,
  ): boolean {
    return Boolean(intent.recordedReplaySafe && currentReplaySafe);
  }

  recordToolFailure(
    toolName: string,
    errorKey: string,
  ): { readonly count: number; readonly tripped: boolean } {
    const key = `${toolName}::${errorKey}`;
    const count = (this.#repeatFailures.get(key) ?? 0) + 1;
    this.#repeatFailures.set(key, count);
    return { count, tripped: count >= this.#failureThreshold };
  }

  recordToolSuccess(toolName: string): void {
    for (const key of this.#repeatFailures.keys()) {
      if (key.startsWith(`${toolName}::`)) {
        this.#repeatFailures.delete(key);
      }
    }
  }

  isBreakerTripped(toolName: string): boolean {
    for (const [key, count] of this.#repeatFailures.entries()) {
      if (key.startsWith(`${toolName}::`) && count >= this.#failureThreshold) {
        return true;
      }
    }
    return false;
  }

  #sanitizeObjectProperties(
    props: Record<string, unknown>,
    dialect: "anthropic" | "gemini",
  ): Record<string, unknown> {
    const nextProps: Record<string, unknown> = {};
    for (const [propKey, propVal] of Object.entries(props)) {
      nextProps[propKey] = isPlainSchemaObject(propVal)
        ? this.sanitizeSchemaForDialect(propVal, dialect)
        : propVal;
    }
    return nextProps;
  }

  sanitizeSchemaForDialect(
    schema: Readonly<Record<string, unknown>>,
    dialect: "openai" | "anthropic" | "gemini",
  ): Record<string, unknown> {
    if (dialect === "openai") return { ...schema };
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(schema)) {
      if (isUnsupportedSchemaKey(key, dialect)) continue;
      if (key === "properties" && isPlainSchemaObject(val)) {
        clean.properties = this.#sanitizeObjectProperties(val, dialect);
        continue;
      }
      if (key === "items" && isPlainSchemaObject(val)) {
        clean.items = this.sanitizeSchemaForDialect(val, dialect);
        continue;
      }
      clean[key] = val;
    }
    if (dialect === "gemini" && Array.isArray(clean.enum) && !clean.type) {
      clean.type = "string";
    }
    return clean;
  }

  formatValidationError(
    toolName: string,
    issue: string,
    schema: Readonly<Record<string, unknown>>,
  ): string {
    const snippet = JSON.stringify(schema).slice(0, 400);
    return `Tool "${toolName}" validation failed: ${issue}. Expected schema: ${snippet}`;
  }
}

// ---------- P2: Process Isolation & Reversible Stop ----------

function normalizeFsPath(rawPath: string): string {
  const unified = rawPath.trim().replace(/\\/g, "/");
  if (!unified) return "";
  const isUnc = unified.startsWith("//");
  const driveMatch = /^([A-Za-z]):(\/.*)?$/.exec(unified);
  const parts = unified.split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length > 0 && !(driveMatch && stack.length === 1)) {
        stack.pop();
      }
      continue;
    }
    stack.push(part);
  }
  if (driveMatch) {
    const drive = `${driveMatch[1]!.toLowerCase()}:`;
    const body = stack.slice(1).join("/");
    return body ? `${drive}/${body}` : `${drive}/`;
  }
  const joined = stack.join("/");
  if (isUnc) return `//${joined}`;
  return unified.startsWith("/") ? `/${joined}` : joined;
}

function isFilesystemOrDriveRoot(normalized: string): boolean {
  if (!normalized) return true;
  if (normalized === "/") return true;
  if (/^[a-z]:\/?$/.test(normalized)) return true;
  if (/^\/\/[^/]+\/[^/]+\/?$/.test(normalized)) return true;
  return false;
}

export function isWithinNormalizedDataRoot(
  candidatePath: string,
  dataRoot: string,
  options?: { readonly realpath?: (target: string) => string },
): boolean {
  const resolve = options?.realpath ?? ((value: string) => value);
  let resolvedCandidate: string;
  let resolvedRoot: string;
  try {
    resolvedCandidate = resolve(candidatePath);
    resolvedRoot = resolve(dataRoot);
  } catch (err) {
    if (err instanceof Error) return false;
    return false;
  }
  const normCandidate = normalizeFsPath(resolvedCandidate);
  const normRoot = normalizeFsPath(resolvedRoot);
  if (
    isFilesystemOrDriveRoot(normRoot) ||
    isFilesystemOrDriveRoot(normCandidate)
  ) {
    return false;
  }
  const rootPrefix = normRoot.endsWith("/") ? normRoot : `${normRoot}/`;
  return normCandidate === normRoot || normCandidate.startsWith(rootPrefix);
}

export function runReversibleStop<TState>(
  previousState: TState,
  stopFn: () => void,
):
  | { readonly stopped: true }
  | {
      readonly stopped: false;
      readonly restoredState: TState;
      readonly errorDetail: string;
    } {
  try {
    stopFn();
    return { stopped: true };
  } catch (error) {
    const errorDetail =
      error instanceof Error ? error.message.slice(0, 200) : "stop_failed";
    return {
      stopped: false,
      restoredState: previousState,
      errorDetail,
    };
  }
}

/**
 * 记忆业务编排：开关状态、采集、注入、CRUD、身份管理。
 *
 * 隐私边界：
 * - 记忆内容只经过 MemoryStorage（IndexedDB / memory.json），
 *   设置开关（enabled）是纯布尔标记，可存 localStorage；
 * - 采集与注入全部 try/catch，失败不影响对话主链路。
 */
import {
  extractMemoryCandidates,
  fingerprintFor,
  containsSensitiveCredential,
  type MessageRole,
} from "./extractor.ts";
import { formatInjectionBlock, selectMemoryRecords } from "./injector.ts";
import { MemoryConflictError, type MemoryStorage } from "./storage.ts";
import type { ScopedMemoryQueryOptions } from "./kkMemoryStore.ts";
import { parseNamespaceKey } from "./kkMemorySchema.ts";
import {
  DEFAULT_MEMORY_SETTINGS,
  type MemoryRecord,
  type MemorySettings,
  type MemorySource,
  type MemoryStoreFile,
  type MemorySummaryEntry,
  type MemoryTurnOrigin,
  type MemoryType,
  MEMORY_CONTENT_MAX_LENGTH,
  MEMORY_RECORDS_MAX,
} from "./types.ts";

const SETTINGS_KEY = "kk.memory.settings";

export interface SettingsStorage {
  read(): MemorySettings;
  write(settings: MemorySettings): void;
}

const localStorageSettings: SettingsStorage = {
  read: () => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) {
        return { ...DEFAULT_MEMORY_SETTINGS };
      }
      const parsed = JSON.parse(raw) as Partial<MemorySettings>;
      return { enabled: parsed.enabled === true };
    } catch {
      return { ...DEFAULT_MEMORY_SETTINGS };
    }
  },
  write: (settings) => {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  },
};

export interface MemoryServiceOptions {
  storage: MemoryStorage;
  storageForNamespace?(namespace: string): MemoryStorage;
  settings?: SettingsStorage;
  now?: () => Date;
  queryScoped?(options: ScopedMemoryQueryOptions): Promise<MemoryRecord[]>;
}

export class MemoryService {
  private readonly storage: MemoryStorage;
  private readonly settingsStorage: SettingsStorage;
  private readonly now: () => Date;
  private mutationTail: Promise<void> = Promise.resolve();
  private mutationVersion = 0;
  private readonly queryScoped?: MemoryServiceOptions["queryScoped"];
  private readonly storageForNamespace?: MemoryServiceOptions["storageForNamespace"];

  constructor(options: MemoryServiceOptions) {
    this.storage = options.storage;
    this.settingsStorage = options.settings ?? localStorageSettings;
    this.now = options.now ?? (() => new Date());
    this.queryScoped = options.queryScoped;
    this.storageForNamespace = options.storageForNamespace;
  }

  private scopedStorage(namespace: string): MemoryStorage {
    if (parseNamespaceKey(namespace).scope === "global") return this.storage;
    if (!this.storageForNamespace)
      throw new Error("此记忆存储尚未接入作用域管理。");
    return this.storageForNamespace(namespace);
  }

  /** 记忆开关。默认关闭，用户显式开启才会采集与注入。 */
  isEnabled(): boolean {
    return this.settingsStorage.read().enabled;
  }

  setEnabled(enabled: boolean): void {
    this.settingsStorage.write({ enabled });
    if (!enabled) this.mutationVersion += 1;
  }

  getMutationVersion(): number {
    return this.mutationVersion;
  }

  private enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.mutationTail.then(async () => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          return await operation();
        } catch (error) {
          if (!(error instanceof MemoryConflictError) || attempt === 3) {
            throw error;
          }
        }
      }
      throw new MemoryConflictError();
    });
    this.mutationTail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async load(namespace = "global"): Promise<MemoryStoreFile> {
    await this.mutationTail;
    return this.scopedStorage(namespace).read();
  }

  /** 当前存储模式与共享授权状态（供 UI 展示）。 */
  async storageMode(): ReturnType<MemoryStorage["mode"]> {
    return this.storage.mode();
  }

  async storageStatus(): Promise<string> {
    return this.storage.statusText();
  }

  /** 请求授权共享目录（Web 端 File System Access；Desktop 恒成功）。 */
  async authorizeSharedDirectory(): Promise<boolean> {
    const authorized = await this.storage.authorizeSharedDirectory();
    if (authorized) this.mutationVersion += 1;
    return authorized;
  }

  async leaveSharedDirectory(): Promise<void> {
    await this.storage.leaveSharedDirectory();
    this.mutationVersion += 1;
  }

  /**
   * 从成功回执对应的用户原话采集；assistant 消息不会自动入库。
   * 失败静默：绝不让记忆采集影响对话。
   */
  async ingestMessage(
    message: string,
    role: MessageRole,
    origin: MemoryTurnOrigin,
    expectedVersion = this.mutationVersion,
  ): Promise<void> {
    const canSave = () =>
      this.isEnabled() && this.mutationVersion === expectedVersion;
    if (
      !canSave() ||
      !origin.sourceTurnId.trim() ||
      !origin.sourceThreadId.trim()
    )
      return;
    try {
      await this.enqueueMutation(async () => {
        if (!canSave()) return;
        const candidates = extractMemoryCandidates(message, role);
        if (candidates.length === 0) return;
        // The browser may read the Desktop file, but cannot coordinate writes
        // with Desktop. Its private store remains writable after leaving this view.
        if ((await this.storage.mode()) === "shared-readonly") return;
        if (!canSave()) return;
        const store = await this.storage.read();
        if (
          store.records.some(
            (record) =>
              record.source === "auto_rule" &&
              record.sourceThreadId === origin.sourceThreadId &&
              record.sourceTurnId === origin.sourceTurnId &&
              record.sourceProjectId === origin.sourceProjectId,
          )
        )
          return;
        const timestamp = this.now().toISOString();
        const existing = new Set(
          store.records.map((record) => record.fingerprint),
        );
        const additions: MemoryRecord[] = [];
        for (const candidate of candidates) {
          if (additions.length + store.records.length >= MEMORY_RECORDS_MAX) {
            break;
          }
          const fingerprint = await fingerprintFor(candidate.content);
          if (existing.has(fingerprint)) {
            continue;
          }
          const record: MemoryRecord = {
            id: crypto.randomUUID(),
            content: candidate.content,
            memoryType: candidate.memoryType,
            confidence: candidate.confidence,
            fingerprint,
            source: "auto_rule",
            ...origin,
            provenance: "turn_receipt",
            createdAt: timestamp,
            updatedAt: timestamp,
            active: true,
          };
          additions.push(record);
          existing.add(fingerprint);
        }
        if (additions.length === 0 || !canSave()) {
          return;
        }
        await this.storage.write(
          {
            ...store,
            records: [...store.records, ...additions],
          },
          store,
        );
      });
    } catch {
      // 静默：记忆采集失败不影响对话。
    }
  }

  /**
   * 构建对话发送前的 [长期记忆] 注入块。
   * 开关关闭或检索为空时返回空字符串（调用方不注入）。
   */
  async buildInjection(
    query: string,
    scope?: Pick<ScopedMemoryQueryOptions, "projectId" | "sessionId">,
  ): Promise<string> {
    const selected = await this.selectRecords(query, scope);
    return formatInjectionBlock(
      selected.filter((record) => !record.id.startsWith("aesthetic:")),
    );
  }

  async readProjectAestheticMethods(projectId: string) {
    if (!this.isEnabled()) return [];
    const revision = this.mutationVersion;
    const store = await this.load("project:" + projectId);
    if (!this.isEnabled() || revision !== this.mutationVersion) return [];
    return store.records.filter(
      (record) =>
        record.active &&
        record.source === "manual_user" &&
        record.id.startsWith("aesthetic:") &&
        record.sourceProjectId === projectId,
    );
  }

  /** Compact scoped entries for Agent consumers, subject to the injection limits. */
  async readSummary(
    query: string,
    scope?: Pick<ScopedMemoryQueryOptions, "projectId" | "sessionId">,
  ): Promise<MemorySummaryEntry[]> {
    const selected = await this.selectRecords(query, scope);
    return selected.map(({ id, memoryType, content }) => ({
      id,
      memoryType,
      content,
    }));
  }

  private async selectRecords(
    query: string,
    scope?: Pick<ScopedMemoryQueryOptions, "projectId" | "sessionId">,
  ): Promise<MemoryRecord[]> {
    if (!this.isEnabled()) return [];
    try {
      const version = this.mutationVersion;
      await this.mutationTail;
      const selected = this.queryScoped
        ? await this.queryScoped({ query, ...scope })
        : selectMemoryRecords(query, (await this.load()).records, {
            now: this.now(),
          });
      if (!this.isEnabled() || version !== this.mutationVersion) return [];
      return selected;
    } catch {
      return [];
    }
  }

  /** 手动 Codex 提炼：解析回复中的「记忆：」行并入库。返回新增条数。 */
  async saveCodexExtraction(
    reply: string,
    origin?: MemoryTurnOrigin | string,
    expectedVersion = this.mutationVersion,
    stillCurrent: () => boolean = () => true,
    namespace = "global",
  ): Promise<number> {
    if (!this.isEnabled() || !reply || !stillCurrent()) {
      return 0;
    }
    const candidates: Array<{ content: string; confidence: number }> = [];
    for (const line of reply.split("\n")) {
      const match = /^记忆[:：]\s*(.+)$/.exec(line.trim());
      if (
        match &&
        match[1].trim().length >= 4 &&
        match[1].trim().length <= MEMORY_CONTENT_MAX_LENGTH &&
        !containsSensitiveCredential(match[1])
      ) {
        candidates.push({ content: match[1].trim(), confidence: 0.85 });
      }
    }
    if (candidates.length === 0) {
      return 0;
    }
    return this.enqueueMutation(async () => {
      const storage = this.scopedStorage(namespace);
      const canSave = () =>
        this.isEnabled() &&
        expectedVersion === this.mutationVersion &&
        stillCurrent();
      if (!canSave()) return 0;
      const store = await storage.read();
      if (!canSave()) return 0;
      const timestamp = this.now().toISOString();
      const existing = new Set(
        store.records.map((record) => record.fingerprint),
      );
      const additions: MemoryRecord[] = [];
      for (const candidate of candidates) {
        if (additions.length + store.records.length >= MEMORY_RECORDS_MAX) {
          break;
        }
        const fingerprint = await fingerprintFor(candidate.content);
        if (!canSave()) return 0;
        if (existing.has(fingerprint)) {
          continue;
        }
        additions.push({
          id: crypto.randomUUID(),
          content: candidate.content,
          memoryType: inferTypeFromText(candidate.content),
          confidence: candidate.confidence,
          fingerprint,
          source: "manual_codex",
          ...(typeof origin === "object"
            ? { ...origin, provenance: "turn_receipt" as const }
            : { sourceThreadId: origin, provenance: "legacy" as const }),
          createdAt: timestamp,
          updatedAt: timestamp,
          active: true,
        });
        existing.add(fingerprint);
      }
      if (additions.length === 0 || !canSave()) {
        return 0;
      }
      await storage.write(
        {
          ...store,
          records: [...store.records, ...additions],
        },
        store,
      );
      return additions.length;
    });
  }

  private async changeRecord(
    id: string,
    namespace: string,
    change: (
      record: MemoryRecord,
      store: MemoryStoreFile,
    ) => MemoryRecord | Promise<MemoryRecord>,
    expectedFingerprint?: string,
    assertCurrent?: () => void,
  ): Promise<MemoryStoreFile> {
    return this.enqueueMutation(async () => {
      assertCurrent?.();
      const storage = this.scopedStorage(namespace);
      const store = await storage.read();
      const record = store.records.find((item) => item.id === id);
      if (!record) throw new Error("这条记忆已不存在，请重新读取。");
      if (
        expectedFingerprint !== undefined &&
        record.fingerprint !== expectedFingerprint
      )
        throw new MemoryConflictError();
      const updated = await change(record, store);
      assertCurrent?.();
      if (updated === record) return store;
      const next = {
        ...store,
        records: store.records.map((item) =>
          item === record
            ? { ...updated, updatedAt: this.now().toISOString() }
            : item,
        ),
      };
      const saved = await storage.write(next, store);
      this.mutationVersion += 1;
      return saved;
    });
  }

  async updateRecord(
    id: string,
    content: string,
    namespace = "global",
    expectedFingerprint?: string,
    assertCurrent?: () => void,
  ) {
    const text = content.trim();
    if (!text || text.length > MEMORY_CONTENT_MAX_LENGTH)
      throw new Error(
        `请输入 1 至 ${MEMORY_CONTENT_MAX_LENGTH} 字的记忆内容。`,
      );
    if (containsSensitiveCredential(text))
      throw new Error("记忆不能包含凭据，请移除敏感内容。");
    return this.changeRecord(
      id,
      namespace,
      async (record, store) => {
        if (record.deletedAt) throw new Error("请先恢复这条记忆。");
        if (record.content === text) return record;
        const fingerprint = await fingerprintFor(text);
        if (
          store.records.some(
            (item) => item.id !== id && item.fingerprint === fingerprint,
          )
        )
          throw new Error("当前范围已有相同的记忆，请查看列表。");
        return { ...record, content: text, fingerprint };
      },
      expectedFingerprint,
      assertCurrent,
    );
  }

  async syncAssetMethods(
    projectId: string,
    assetId: string,
    evaluationId: string,
    methods: readonly { dimension: string; content: string }[],
    current: () => boolean,
  ) {
    if (!/^asset-[a-f0-9]{24}$/.test(assetId)) throw Error("素材标识无效。");
    const prefix = "aesthetic:" + assetId + ":";
    const storage = this.scopedStorage("project:" + projectId);
    return this.enqueueMutation(async () => {
      const previous = await storage.read();
      const records = previous.records.filter(
        (record) => !record.id.startsWith(prefix),
      );
      const timestamp = this.now().toISOString();
      for (const method of methods) {
        if (
          method.dimension === "product_structure" ||
          containsSensitiveCredential(method.content)
        )
          throw Error("审美记忆内容无效。");
        records.push({
          id: prefix + method.dimension,
          content: method.content,
          confidence: 1,
          memoryType: "user_preference",
          source: "manual_user",
          provenance: "manual_event",
          active: true,
          fingerprint: await fingerprintFor(method.content),
          sourceProjectId: projectId,
          sourceTurnId: evaluationId,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }
      if (!this.isEnabled() || !current())
        throw Error("评价或记忆设置已变化，请重新同步。");
      await storage.write({ ...previous, records }, previous);
      this.mutationVersion++;
    });
  }

  async addManualRecord(
    content: string,
    memoryType: MemoryType,
    namespace = "global",
  ): Promise<MemoryStoreFile> {
    const text = content.trim();
    if (!text || text.length > MEMORY_CONTENT_MAX_LENGTH)
      throw new Error(
        `请输入 1 至 ${MEMORY_CONTENT_MAX_LENGTH} 字的记忆内容。`,
      );
    if (containsSensitiveCredential(text))
      throw new Error("记忆不能包含凭据，请移除敏感内容。");
    const fingerprint = await fingerprintFor(text);
    return this.enqueueMutation(async () => {
      const storage = this.scopedStorage(namespace);
      const mode = await storage.mode();
      if (mode === "shared-readonly" || mode === "locked")
        throw new Error("当前记忆目录不可写。请检查共享目录授权。");
      const store = await storage.read();
      if (!this.isEnabled()) throw new Error("请先开启「允许使用记忆」。");
      if (store.records.some((record) => record.fingerprint === fingerprint))
        throw new Error("当前范围已有相同的记忆，请查看列表。");
      if (store.records.length >= MEMORY_RECORDS_MAX)
        throw new Error("记忆条目已达上限。");
      const timestamp = this.now().toISOString();
      const record: MemoryRecord = {
        id: crypto.randomUUID(),
        content: text,
        memoryType,
        confidence: 1,
        fingerprint,
        source: "manual_user",
        provenance: "manual_event",
        createdAt: timestamp,
        updatedAt: timestamp,
        active: true,
      };
      const saved = await storage.write(
        { ...store, records: [...store.records, record] },
        store,
      );
      this.mutationVersion += 1;
      return saved;
    });
  }

  deleteRecord(
    id: string,
    namespace = "global",
    expectedFingerprint?: string,
    assertCurrent?: () => void,
  ) {
    return this.changeRecord(
      id,
      namespace,
      (record) =>
        record.deletedAt
          ? record
          : {
              ...record,
              active: false,
              deletedAt: this.now().toISOString(),
              deletedWhileInactive: record.active ? undefined : true,
            },
      expectedFingerprint,
      assertCurrent,
    );
  }

  restoreRecord(
    id: string,
    namespace = "global",
    expectedFingerprint?: string,
    assertCurrent?: () => void,
  ) {
    return this.changeRecord(
      id,
      namespace,
      (record) =>
        record.deletedAt
          ? {
              ...record,
              active: !record.deletedWhileInactive,
              deletedAt: undefined,
              deletedWhileInactive: undefined,
            }
          : record,
      expectedFingerprint,
      assertCurrent,
    );
  }

  /** 清空本机共享记忆的全部条目（保留文件结构）。 */
  async clearAll(namespace = "global"): Promise<MemoryStoreFile> {
    return this.enqueueMutation(async () => {
      const storage = this.scopedStorage(namespace);
      const store = await storage.read();
      const next = { ...store, records: [] };
      await storage.write(next, store);
      this.mutationVersion += 1;
      return next;
    });
  }

  /** 重置共享记忆文件：重建空文件；旧文件由存储层保留（.previous-*.json）。 */
  async resetIdentity(namespace = "global"): Promise<MemoryStoreFile> {
    return this.enqueueMutation(async () => {
      const store = await this.scopedStorage(namespace).resetIdentity();
      this.mutationVersion += 1;
      return store;
    });
  }
}

function inferTypeFromText(content: string): MemoryRecord["memoryType"] {
  if (/不要|别|务必|禁止|避免|一定/.test(content)) {
    return "user_constraint";
  }
  if (/每次|习惯|平时|常用|一直|总是/.test(content)) {
    return "user_habit";
  }
  if (/喜欢|偏好|希望/.test(content)) {
    return "user_preference";
  }
  return "user_profile";
}

export type { MemorySource };

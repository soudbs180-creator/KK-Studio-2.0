/**
 * 本地长期记忆（用户级）模块入口。
 *
 * 共享语义：本机共享（Codex/豆包/WorkBuddy 读同一份 ~/.kk-memory/memory.json），
 * 仅存本地、不上云；采集与注入默认关闭。
 */
import { MemoryService } from "./memoryService.ts";
import { kkMemoryStore } from "./kkMemoryStore.ts";

export * from "./types.ts";
export {
  extractMemoryCandidates,
  fingerprintFor,
  normalizeContent,
} from "./extractor.ts";
export type { MessageRole } from "./extractor.ts";
export {
  lexicalScore,
  selectMemoryRecords,
  formatInjectionBlock,
} from "./injector.ts";
export { MemoryService } from "./memoryService.ts";
export {
  createMemoryStorage,
  KK_MEMORY_DIR_NAME,
  KK_MEMORY_FILE_NAME,
} from "./storage.ts";
export type { MemoryStorage } from "./storage.ts";

/** 全局记忆服务单例（开关默认关闭）。 */
export const memoryService = new MemoryService({
  storage: kkMemoryStore.asMemoryStorage(),
  storageForNamespace: (namespace) => kkMemoryStore.asMemoryStorage(namespace),
  queryScoped: (options) => kkMemoryStore.queryCascading(options),
});

export { useMemory } from "./useMemory.ts";
export {
  createVisualDnaStore,
  type VisualDnaDriver,
} from "./visualDnaStore.ts";

export {
  CURRENT_MEMORY_STORE_VERSION,
  InMemoryMemoryDriver,
  KkMemoryStore,
  createKkMemoryStore,
  emptyStoreV2,
  formatNamespaceKey,
  kkMemoryStore,
  normalizeStoreV2,
  parseNamespaceKey,
} from "./kkMemoryStore.ts";
export type {
  KkMemoryDriver,
  KkMemoryStoreOptions,
  MemoryNamespaceKey,
  MemoryNamespaceScope,
  MemoryStoreFileV2,
  MemoryStoreMetadata,
  ScopedMemoryQueryOptions,
} from "./kkMemoryStore.ts";

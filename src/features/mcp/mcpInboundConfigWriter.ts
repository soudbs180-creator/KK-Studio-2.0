/**
 * 入站外部客户端配置写入引擎（零 UI、零 I/O 实现、零跨切片私有 import）。
 *
 * 契约：
 * - 所有文件读写经注入的 McpInboundConfigPort；快照经注入的
 *   McpInboundSnapshotStore。src 侧不 import node:fs / node:path（切片门禁）。
 * - 根目录（homeDir / projectDir）由调用方注入，引擎不读取 %USERPROFILE%、
 *   不展开 `~`、不自动发现本机客户端配置（blueprint-B5 §4.7 未核实 Windows
 *   展开路径）。测试只注入临时目录。
 * - 写前保存完整原文快照（含"文件原本不存在"），还原按字节写回 /
 *   删除新建文件 => 撤销后文件字节与写入前一致。
 * - 幂等 upsert：只增改 KK Studio 自己的条目；已存在同名条目时，仅当内容
 *   等于本次渲染值（幂等）或等于快照记录的上次写入值（允许更新自己写的）
 *   才继续，否则抛冲突错误，**绝不覆盖用户既有 server**。
 * - 多个 target 指向同一路径时，渲染值不一致即明确报错，不静默选一个。
 * - 任一步失败按快照回滚已写入文件，再抛出；不留下半成品。
 */
import {
  INBOUND_MCP_TARGETS,
  findInboundTarget,
  inboundMcpEntrySchema,
  joinInboundPath,
  readJsonMember,
  readTomlMember,
  removeJsonMember,
  removeTomlMember,
  renderInboundEntry,
  upsertJsonMember,
  upsertTomlMember,
  type InboundConfigFormat,
  type InboundMcpEntry,
  type InboundMcpTarget,
  type InboundRootKind,
} from "./mcpInboundClientConfig.ts";

export interface McpInboundConfigPort {
  /** null 表示文件不存在。 */
  readText(path: string): string | null;
  writeText(path: string, text: string): void;
  removeFile(path: string): void;
}

export interface McpInboundSnapshotEntry {
  path: string;
  targetIds: string[];
  serverKey: string;
  format: InboundConfigFormat;
  container: string;
  /** 写入前的完整原文；null 表示原本不存在。 */
  before: string | null;
  /** 本次写入的规范化条目值，用于归属判定。 */
  installedValue: string;
}

export interface McpInboundSnapshot {
  version: 1;
  createdAt: string;
  entries: McpInboundSnapshotEntry[];
}

export interface McpInboundSnapshotStore {
  load(): McpInboundSnapshot | null;
  save(snapshot: McpInboundSnapshot): void;
  clear(): void;
}

/** 基于 Port 的文件快照存储；路径由调用方注入（测试用临时目录）。 */
export function createFileSnapshotStore(
  port: McpInboundConfigPort,
  snapshotPath: string,
): McpInboundSnapshotStore {
  return {
    load() {
      const raw = port.readText(snapshotPath);
      if (raw === null) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        (parsed as { version?: unknown }).version !== 1 ||
        !Array.isArray((parsed as { entries?: unknown }).entries)
      )
        throw new Error("INBOUND_SNAPSHOT_INVALID");
      return parsed as McpInboundSnapshot;
    },
    save(snapshot) {
      port.writeText(snapshotPath, JSON.stringify(snapshot, null, 2));
    },
    clear() {
      port.removeFile(snapshotPath);
    },
  };
}

/** 内存快照存储（浏览器侧 / 单测可用）。 */
export function createMemorySnapshotStore(
  initial: McpInboundSnapshot | null = null,
): McpInboundSnapshotStore {
  let current = initial;
  return {
    load: () => current,
    save: (snapshot) => {
      current = snapshot;
    },
    clear: () => {
      current = null;
    },
  };
}

export interface InboundRoots {
  homeDir?: string;
  projectDir?: string;
}

export interface InboundApplyRequest {
  /** 已核实字段构成的 KK Studio 入站条目。 */
  entry: unknown;
  /** 只接受 INBOUND_MCP_TARGETS 中的 id。 */
  targetIds: readonly string[];
  roots: InboundRoots;
}

export type InboundApplyStatus =
  "created" | "updated" | "unchanged" | "skipped";

export interface InboundApplyResult {
  entry: InboundMcpEntry;
  results: Array<{
    targetId: string;
    path: string;
    status: InboundApplyStatus;
    reason?: string;
  }>;
  snapshot: McpInboundSnapshot;
}

export interface InboundRestoreResult {
  restored: string[];
  removed: string[];
  skipped: string[];
}

export interface McpInboundConfigEngine {
  apply(request: InboundApplyRequest): InboundApplyResult;
  /** 一键还原：按写前快照恢复字节（原本不存在则删除）。 */
  restore(): InboundRestoreResult;
  /** 卸载：只移除 KK Studio 条目，保留用户后续新增的其它配置。 */
  uninstall(): InboundRestoreResult;
  /** 只读查看当前快照，供宿主判断引导状态。 */
  inspect(): McpInboundSnapshot | null;
}

function rootFor(kind: InboundRootKind, roots: InboundRoots): string | null {
  const value = kind === "home" ? roots.homeDir : roots.projectDir;
  return value && value.trim() ? value.trim() : null;
}

function normalizeToml(text: string | null): string | null {
  if (text === null) return null;
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

function readMember(
  text: string,
  format: InboundConfigFormat,
  container: string,
  key: string,
): string | null {
  if (format === "toml") return normalizeToml(readTomlMember(text, key));
  return readJsonMember(text, container, key);
}

function upsertMember(
  text: string,
  target: InboundMcpTarget,
  key: string,
  rendered: string,
): { text: string; existingValue: string | null } {
  if (target.format === "toml") {
    const existingValue = normalizeToml(readTomlMember(text, key));
    return { text: upsertTomlMember(text, key, rendered), existingValue };
  }
  const result = upsertJsonMember(text, target.container, key, rendered);
  return { text: result.text, existingValue: result.existingValue };
}

function removeMember(text: string, entry: McpInboundSnapshotEntry): string {
  return entry.format === "toml"
    ? removeTomlMember(text, entry.serverKey)
    : removeJsonMember(text, entry.container, entry.serverKey);
}

/** 文件写入失败时按 before 回滚；before=null 则删除本次新建的文件。 */
function rollback(
  port: McpInboundConfigPort,
  done: McpInboundSnapshotEntry[],
): string[] {
  const failures: string[] = [];
  for (const item of [...done].reverse()) {
    try {
      if (item.before === null) port.removeFile(item.path);
      else port.writeText(item.path, item.before);
    } catch (error) {
      // 记录回滚失败路径，由调用方附加到原始错误，不吞掉任何证据。
      failures.push(
        `${item.path}: ${error instanceof Error ? error.message : "unknown"}`,
      );
    }
  }
  return failures;
}

/** 把回滚失败显式附加到原始错误后抛出，保证错误链完整。 */
function throwWithRollback(error: unknown, failures: string[]): never {
  const message = error instanceof Error ? error.message : String(error);
  const suffix = failures.length ? `；回滚失败：${failures.join("; ")}` : "";
  throw new Error(`${message}${suffix}`, { cause: error });
}

interface TargetGroup {
  target: InboundMcpTarget;
  targetIds: string[];
  rendered: string;
}

/** 按解析后的真实路径分组；同路径多 target 的渲染值必须一致。 */
function groupTargets(
  targets: readonly InboundMcpTarget[],
  entry: InboundMcpEntry,
  roots: InboundRoots,
): Map<string, TargetGroup> {
  const groups = new Map<string, TargetGroup>();
  for (const target of targets) {
    const root = rootFor(target.root, roots);
    if (!root)
      throw new Error(`INBOUND_ROOT_MISSING: ${target.root} (${target.id})`);
    const path = joinInboundPath(root, target.relativePath);
    const rendered = renderInboundEntry(target, entry);
    const group = groups.get(path);
    if (!group) {
      groups.set(path, { target, targetIds: [target.id], rendered });
      continue;
    }
    if (group.rendered !== rendered)
      throw new Error(
        `INBOUND_TARGET_CONFLICT: ${group.targetIds[0]} 与 ${target.id} 共用 ${path} 但字段不兼容`,
      );
    group.targetIds.push(target.id);
  }
  return groups;
}

export function createInboundConfigEngine(
  port: McpInboundConfigPort,
  snapshots: McpInboundSnapshotStore,
  now: () => string = () => new Date().toISOString(),
): McpInboundConfigEngine {
  const resolveTargets = (ids: readonly string[]): InboundMcpTarget[] => {
    if (!ids.length) throw new Error("INBOUND_TARGET_EMPTY");
    const seen = new Set<string>();
    return ids.map((id) => {
      if (seen.has(id)) throw new Error(`INBOUND_TARGET_DUPLICATE: ${id}`);
      seen.add(id);
      const target = findInboundTarget(id);
      if (!target) throw new Error(`INBOUND_TARGET_UNVERIFIED: ${id}`);
      return target;
    });
  };

  const apply = (request: InboundApplyRequest): InboundApplyResult => {
    const entry = inboundMcpEntrySchema.parse(request.entry);
    const targets = resolveTargets(request.targetIds);
    const previous = snapshots.load();
    const previousByPath = new Map(
      (previous?.entries ?? []).map((item) => [item.path, item]),
    );

    const groups = groupTargets(targets, entry, request.roots);

    const results: InboundApplyResult["results"] = [];
    const entries: McpInboundSnapshotEntry[] = [];
    const done: McpInboundSnapshotEntry[] = [];
    try {
      for (const [path, group] of groups) {
        const { target, targetIds, rendered } = group;
        const before = port.readText(path);
        const source =
          before ??
          (target.format === "toml"
            ? ""
            : `{\n  "${target.container}": {}\n}\n`);
        const prior = previousByPath.get(path);
        const { text, existingValue } = upsertMember(
          source,
          target,
          entry.serverKey,
          rendered,
        );
        const normalizedRendered =
          target.format === "toml" ? normalizeToml(rendered) : rendered;
        const owned =
          existingValue !== null &&
          (existingValue === normalizedRendered ||
            (prior?.installedValue !== undefined &&
              existingValue === prior.installedValue));
        if (existingValue !== null && !owned)
          throw new Error(
            `INBOUND_EXISTING_SERVER_CONFLICT: ${path} 已存在 ${entry.serverKey}，拒绝覆盖用户既有 server`,
          );

        const record: McpInboundSnapshotEntry = {
          path,
          targetIds,
          serverKey: entry.serverKey,
          format: target.format,
          container: target.container,
          before,
          installedValue: normalizedRendered ?? "",
        };
        const status: InboundApplyStatus =
          existingValue === normalizedRendered
            ? "unchanged"
            : existingValue === null
              ? "created"
              : "updated";
        if (status !== "unchanged") port.writeText(path, text);
        done.push(record);
        entries.push(record);
        for (const id of targetIds)
          results.push({ targetId: id, path, status });
      }
      const snapshot: McpInboundSnapshot = {
        version: 1,
        createdAt: now(),
        entries,
      };
      snapshots.save(snapshot);
      return { entry, results, snapshot };
    } catch (error) {
      throwWithRollback(error, rollback(port, done));
    }
  };

  const restore = (): InboundRestoreResult => {
    const snapshot = snapshots.load();
    const empty: InboundRestoreResult = {
      restored: [],
      removed: [],
      skipped: [],
    };
    if (!snapshot) return empty;
    const done: McpInboundSnapshotEntry[] = [];
    try {
      for (const item of snapshot.entries) {
        if (item.before === null) {
          port.removeFile(item.path);
          empty.removed.push(item.path);
        } else {
          port.writeText(item.path, item.before);
          empty.restored.push(item.path);
        }
        done.push(item);
      }
      snapshots.clear();
      return empty;
    } catch (error) {
      // 保留快照，避免半还原后无法再次一键撤销。
      throwWithRollback(error, rollback(port, done));
    }
  };

  const uninstall = (): InboundRestoreResult => {
    const snapshot = snapshots.load();
    const result: InboundRestoreResult = {
      restored: [],
      removed: [],
      skipped: [],
    };
    if (!snapshot) return result;
    const done: McpInboundSnapshotEntry[] = [];
    try {
      for (const item of snapshot.entries) {
        const current = port.readText(item.path);
        if (current === null) {
          result.skipped.push(item.path);
          continue;
        }
        const existing = readMember(
          current,
          item.format,
          item.container,
          item.serverKey,
        );
        if (existing === null) {
          result.skipped.push(item.path);
          continue;
        }
        port.writeText(item.path, removeMember(current, item));
        result.restored.push(item.path);
        done.push(item);
      }
      snapshots.clear();
      return result;
    } catch (error) {
      throwWithRollback(error, rollback(port, done));
    }
  };

  return {
    apply,
    restore,
    uninstall,
    inspect: () => snapshots.load(),
  };
}

/** 供宿主做能力发现：已核实目标清单（只读）。 */
export function listInboundTargets(): readonly InboundMcpTarget[] {
  return INBOUND_MCP_TARGETS;
}

import {
  hasMemoryCredential,
  memoryFingerprint,
  MEMORY_LIMIT,
  MEMORY_RECORD_LIMIT,
  memoryScopes,
  memoryTypes,
} from "../core/manualMemory.ts";
import {
  array,
  id,
  integer,
  invariant,
  keys,
  object,
  text,
} from "./schemaPrimitives.ts";

export function validateManualMemories(value: unknown) {
  array(value, MEMORY_RECORD_LIMIT);
  const ids = new Set<string>();
  const fingerprints = new Set<string>();
  for (const record of value) {
    object(record);
    keys(record, [
      "id",
      "scope",
      "projectId",
      "memoryType",
      "content",
      "createdAt",
      "source",
    ]);
    id(record.id);
    integer(record.createdAt);
    invariant(
      typeof record.scope === "string" &&
        Object.hasOwn(memoryScopes, record.scope),
      "无效的记忆作用域。",
    );
    invariant(
      typeof record.memoryType === "string" &&
        Object.hasOwn(memoryTypes, record.memoryType),
      "无效的记忆类型。",
    );
    if (record.scope !== "global") id(record.projectId);
    else invariant(record.projectId === undefined, "用户记忆不能绑定项目。");
    text(record.content, MEMORY_LIMIT);
    const fingerprint = memoryFingerprint(record.content);
    invariant(fingerprint, "请输入有效的记忆内容。");
    invariant(
      !hasMemoryCredential(record.content),
      "记忆不能包含凭据，请移除敏感内容。",
    );
    invariant(record.source === "manual_user", "无效的记忆来源。");
    const target = JSON.stringify([
      record.scope,
      record.projectId,
      fingerprint,
    ]);
    invariant(
      !ids.has(record.id) && !fingerprints.has(target),
      "当前范围已有相同的记忆。",
    );
    ids.add(record.id);
    fingerprints.add(target);
  }
}

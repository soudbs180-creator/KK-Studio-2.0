import { MEMORY_CONTENT_MAX_LENGTH, type MemoryRecord } from "./types.ts";

const isDate = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));
const optionalId = (value: unknown) =>
  value === undefined || (typeof value === "string" && !!value.trim());

function validOrigin(record: Partial<MemoryRecord>): boolean {
  return (
    (record.sourceThreadId === undefined ||
      typeof record.sourceThreadId === "string") &&
    optionalId(record.sourceTurnId) &&
    optionalId(record.sourceProjectId) &&
    (record.provenance === undefined ||
      ["turn_receipt", "manual_event", "legacy"].includes(record.provenance)) &&
    (record.provenance !== "turn_receipt" ||
      (!!record.sourceThreadId?.trim() && !!record.sourceTurnId))
  );
}

export function validMemoryRecord(value: unknown): value is MemoryRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const record = value as Partial<MemoryRecord>;
  return (
    typeof record.id === "string" &&
    record.id.length > 0 &&
    typeof record.content === "string" &&
    record.content.trim().length > 0 &&
    record.content.length <= MEMORY_CONTENT_MAX_LENGTH &&
    [
      "user_profile",
      "user_preference",
      "user_habit",
      "user_constraint",
    ].includes(record.memoryType ?? "") &&
    typeof record.confidence === "number" &&
    Number.isFinite(record.confidence) &&
    record.confidence >= 0 &&
    record.confidence <= 1 &&
    typeof record.fingerprint === "string" &&
    record.fingerprint.length > 0 &&
    ["auto_rule", "manual_codex", "manual_user"].includes(
      record.source ?? "",
    ) &&
    validOrigin(record) &&
    isDate(record.createdAt) &&
    isDate(record.updatedAt) &&
    (record.lastUsedAt === undefined || isDate(record.lastUsedAt)) &&
    typeof record.active === "boolean" &&
    validDeletion(record)
  );
}

function validDeletion(record: Partial<MemoryRecord>): boolean {
  return record.deletedAt === undefined
    ? record.deletedWhileInactive === undefined
    : record.active === false &&
        isDate(record.deletedAt) &&
        (record.deletedWhileInactive === undefined ||
          record.deletedWhileInactive === true);
}

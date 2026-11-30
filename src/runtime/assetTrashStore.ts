import type { Asset } from "../domain/assets.ts";
import { BROWSER_STORAGE_KEYS } from "./storage-contract.ts";

export type TrashedAssetRecord = Asset & { trashedAt: number };

function isAssetRecord(value: unknown): value is TrashedAssetRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.type === "string" &&
    typeof record.trashedAt === "number"
  );
}

export function readAssetTrash(): TrashedAssetRecord[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw: unknown = JSON.parse(
      localStorage.getItem(BROWSER_STORAGE_KEYS.assetTrash) ?? "[]",
    );
    if (!Array.isArray(raw)) return [];
    return raw.filter(isAssetRecord);
  } catch {
    return [];
  }
}

export function writeAssetTrash(records: readonly TrashedAssetRecord[]): void {
  if (typeof localStorage === "undefined") {
    throw new Error("素材垃圾箱不可用：当前环境没有持久存储。");
  }
  localStorage.setItem(
    BROWSER_STORAGE_KEYS.assetTrash,
    JSON.stringify(records),
  );
}

export function softDeleteAssetToTrash(
  asset: Asset,
  current: readonly TrashedAssetRecord[] = readAssetTrash(),
): TrashedAssetRecord[] {
  const next = current.filter((item) => item.id !== asset.id);
  next.push({ ...asset, trashedAt: Date.now() });
  writeAssetTrash(next);
  return next;
}

export function restoreAssetFromTrash(
  assetId: string,
  current: readonly TrashedAssetRecord[] = readAssetTrash(),
): { records: TrashedAssetRecord[]; restored?: TrashedAssetRecord } {
  const restored = current.find((item) => item.id === assetId);
  const records = current.filter((item) => item.id !== assetId);
  writeAssetTrash(records);
  return { records, restored };
}

export function permanentlyRemoveFromTrash(
  assetId: string,
  current: readonly TrashedAssetRecord[] = readAssetTrash(),
): TrashedAssetRecord[] {
  const records = current.filter((item) => item.id !== assetId);
  writeAssetTrash(records);
  return records;
}

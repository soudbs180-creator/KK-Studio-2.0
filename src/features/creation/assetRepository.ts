import {
  CANVAS_DOCUMENT_ACCEPT,
  XLSX_MIME,
  isLocalDocumentMetadata,
  MAX_DOCUMENT_BYTES,
  mergeAssetOrigins,
} from "../../../packages/creation-contracts/index.ts";
import { isDocumentOriginal } from "../../domain/documentOriginal.ts";
import { z } from "zod";
import {
  usesNativeAssets,
  storeNativeAsset,
  readNativeAsset,
  listNativeAssets,
} from "./nativeAssetAdapter.ts";
import { CompanionClient } from "../local-service/index.ts";
import { readCompanionConnection } from "../local-service/index.ts";

export const assetProvenanceSchema = z.object({
  provider: z.string().max(80).optional(),
  model: z.string().max(120).optional(),
  providerRequestId: z.string().max(240).optional(),
  connectionId: z.string().max(160).optional(),
  c2paPresent: z.boolean().optional(),
  synthIdSignal: z.boolean().optional(),
  generatedAt: z.string().datetime(),
});
export type AssetProvenance = z.infer<typeof assetProvenanceSchema>;

export interface StoredGeneratedAsset {
  assetId: string;
  sha256: string;
  preview: string;
  mime: string;
  tags: string[];
  sourceJobId?: string;
  promptHash?: string;
  parentId?: string;
  isAiGenerated?: boolean;
  source?: "provider" | "upload";
  origins?: Array<{
    sourceJobId?: string;
    promptHash?: string;
    parentId?: string;
    provenance: AssetProvenance;
  }>;
  provenance: AssetProvenance;
}

/** Metadata returned by the asset index. The immutable original is loaded separately. */
export type StoredAssetMetadata = Omit<StoredGeneratedAsset, "preview">;

/** Client-facing route identity. The provider's temporary URL is never returned here. */
export function authenticatedAssetRoute(
  assetId: string,
  routeBase = "/assets",
): string {
  if (!/^asset-[a-f0-9]{24}$/i.test(assetId)) throw new Error("素材标识无效。");
  const base = routeBase.replace(/\/$/, "");
  return `${base}/${encodeURIComponent(assetId)}`;
}

const ASSET_DATABASE = "kk-studio-assets";
const ASSET_STORE = "blobs";
const MAX_ASSET_BYTES = 100 * 1024 * 1024;
const ALLOWED_MIME =
  /^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm)|audio\/(mpeg|wav|ogg))$/i;

function companionEnabled(): boolean {
  return !usesNativeAssets() && Boolean(readCompanionConnection()?.enabled);
}

function serviceProvenance(value: unknown): AssetProvenance {
  const candidate =
    value && typeof value === "object"
      ? { ...(value as Record<string, unknown>) }
      : {};
  return assetProvenanceSchema.parse({
    ...candidate,
    generatedAt:
      typeof candidate.generatedAt === "string"
        ? candidate.generatedAt
        : new Date().toISOString(),
  });
}

function openAssetDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(ASSET_DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(ASSET_STORE))
        request.result.createObjectStore(ASSET_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("无法打开素材归档存储。"));
  });
}

async function persistBlob(
  id: string,
  blob: Blob,
  metadata: StoredGeneratedAsset,
): Promise<void> {
  if (typeof indexedDB === "undefined")
    throw new Error("当前环境没有可用的素材归档存储。");
  const db = await openAssetDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(ASSET_STORE, "readwrite");
    const store = transaction.objectStore(ASSET_STORE);
    const existing = store.get(id);
    existing.onsuccess = () => {
      const old = (
        existing.result as { metadata?: StoredGeneratedAsset } | undefined
      )?.metadata;
      if (old) {
        if (old.sha256 !== metadata.sha256) {
          transaction.abort();
          return;
        }
        const unique = mergeAssetOrigins(old, metadata);
        // Content deduplication never erases prior AI provenance when those bytes are uploaded again.
        const canonical =
          old.isAiGenerated !== false
            ? old
            : metadata.isAiGenerated
              ? metadata
              : old;
        Object.assign(metadata, canonical, {
          origins: unique,
          tags: [...new Set([...old.tags, ...metadata.tags])].slice(0, 20),
        });
      }
      // Keep the IndexedDB index metadata-only. The original Blob remains the
      // durable source and is converted to a preview only when requested.
      const indexMetadata = { ...metadata } as Partial<StoredGeneratedAsset>;
      delete indexMetadata.preview;
      store.put({ blob, metadata: indexMetadata }, id);
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("无法保存素材归档。"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("素材归档被中断。"));
  }).finally(() => db.close());
}

export async function loadStoredAsset(
  id: string,
): Promise<StoredGeneratedAsset | null> {
  if (usesNativeAssets()) return readNativeAsset(id);
  if (companionEnabled()) {
    const remote = await new CompanionClient().loadCompanionAsset(id);
    const sha256 = await digest(remote.bytes);
    if (
      sha256 !== remote.metadata.sha256 ||
      remote.metadata.assetId !== id.toLowerCase()
    )
      throw new Error("本机素材原件校验失败，已保留项目引用。");
    return {
      ...remote.metadata,
      provenance: serviceProvenance(remote.metadata.provenance),
      preview: bytesToDataUrl(remote.bytes, remote.metadata.mime),
    };
  }
  if (typeof indexedDB === "undefined") return null;
  const db = await openAssetDatabase();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction(ASSET_STORE, "readonly")
      .objectStore(ASSET_STORE)
      .get(id);
    request.onsuccess = async () => {
      try {
        const value = request.result as
          { blob?: Blob; metadata?: StoredAssetMetadata } | undefined;
        if (!value?.blob || !value.metadata) {
          resolve(null);
          return;
        }
        if (
          !/^asset-[a-f0-9]{24}$/.test(id) ||
          value.metadata.assetId !== id ||
          !/^[a-f0-9]{64}$/.test(value.metadata.sha256) ||
          id !== `asset-${value.metadata.sha256.slice(0, 24)}` ||
          (!ALLOWED_MIME.test(value.metadata.mime) &&
            !isLocalDocumentMetadata(value.metadata))
        )
          throw new Error("素材原件身份与索引不一致，已保留原文件。");
        if (value.blob.size === 0 || value.blob.size > MAX_ASSET_BYTES)
          throw new Error("素材原件大小必须为 1 至 100 MiB。");
        const bytes = new Uint8Array(await value.blob.arrayBuffer());
        const sha256 = await digest(bytes);
        if (sha256 !== value.metadata.sha256) {
          throw new Error("素材原件 SHA-256 校验失败，已保留原文件。");
        }
        resolve({
          ...value.metadata,
          preview: bytesToDataUrl(bytes, value.metadata.mime),
        });
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error("无法读取素材归档。"));
    };
  });
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  return `data:${mime};base64,${btoa(binary)}`;
}

async function sourceToBlob(
  source: string,
  signal?: AbortSignal,
): Promise<Blob> {
  if (signal?.aborted) throw new Error("素材归档已取消。");
  if (source.startsWith("data:")) {
    const [header, encoded] = source.split(",", 2);
    if (!/^data:[^;,]+;base64$/i.test(header) || !encoded)
      throw new Error("生成结果不是受支持的 Base64 媒体资源。");
    const mime =
      header.match(/^data:([^;]+)/i)?.[1] ?? "application/octet-stream";
    if (!ALLOWED_MIME.test(mime))
      throw new Error("生成结果的媒体类型不受支持。");
    let binary: string;
    try {
      binary = atob(encoded);
    } catch {
      throw new Error("生成结果的 Base64 数据无效。");
    }
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++)
      bytes[index] = binary.charCodeAt(index);
    if (bytes.byteLength > MAX_ASSET_BYTES)
      throw new Error("生成结果超过 100 MB 大小限制。");
    return new Blob([bytes], {
      type: mime,
    });
  }
  const url = new URL(source);
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error("供应商返回的资源地址协议不受支持。");
  const response = await fetch(url, {
    credentials: "omit",
    redirect: "error",
    signal,
  });
  if (!response.ok) throw new Error("生成结果下载失败，结果链接可能已过期。");
  const contentLength = Number(response.headers.get("Content-Length") ?? 0);
  if (contentLength > MAX_ASSET_BYTES)
    throw new Error("生成结果超过 100 MB 大小限制。");
  const blob = await response.blob();
  if (blob.size > MAX_ASSET_BYTES)
    throw new Error("生成结果超过 100 MB 大小限制。");
  const mime = blob.type || "application/octet-stream";
  if (!ALLOWED_MIME.test(mime)) throw new Error("生成结果的媒体类型不受支持。");
  return blob;
}

async function digest(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new Uint8Array(bytes).buffer as ArrayBuffer,
    );
    return Array.from(new Uint8Array(hash), (value) =>
      value.toString(16).padStart(2, "0"),
    ).join("");
  }
  throw new Error("当前运行环境不支持 SHA-256，无法建立稳定素材标识。");
}

/** Hashes prompt text without persisting the prompt itself in asset metadata. */
export async function hashPrompt(prompt: string): Promise<string | undefined> {
  try {
    const bytes = new TextEncoder().encode(prompt);
    return await digest(bytes);
  } catch {
    return undefined;
  }
}

function assetId(sha256: string): string {
  return `asset-${sha256.slice(0, 24)}`;
}

/**
 * Downloads a provider result immediately and returns a stable local identity.
 * The preview remains a data URL so existing canvas snapshots can recover it.
 */
type StoreAssetOptions = {
  source: string | Blob;
  provider?: string;
  model?: string;
  providerRequestId?: string;
  connectionId?: string;
  sourceJobId?: string;
  promptHash?: string;
  parentId?: string;
  isAiGenerated?: boolean;
  c2paPresent?: boolean;
  synthIdSignal?: boolean;
  sourceKind?: "provider" | "upload";
  tags?: string[];
  signal?: AbortSignal;
};

export async function storeGeneratedAsset(
  options: StoreAssetOptions,
): Promise<StoredGeneratedAsset> {
  const blob =
    typeof options.source === "string"
      ? await sourceToBlob(options.source, options.signal)
      : options.source;
  if (blob.size > MAX_ASSET_BYTES || !ALLOWED_MIME.test(blob.type))
    throw new Error("素材超过 100 MB 或格式不支持");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return persistAsset(blob, bytes, options);
}

export async function storeCanvasFile(file: File): Promise<string> {
  // Enforce the portable item title limit before committing any bytes.
  const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
  if (!extension || !CANVAS_DOCUMENT_ACCEPT.split(",").includes(extension))
    throw new Error("请选择 PDF、TXT、MD、CSV 或 XLSX 文件。");
  if (file.name.length > 160) throw new Error("文件名不能超过 160 个字符。");
  if (!file.size || file.size > MAX_DOCUMENT_BYTES)
    throw new Error("请选择非空且不超过 32 MiB 的文件。");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime =
    extension === ".xlsx"
      ? XLSX_MIME
      : extension === ".pdf"
        ? "application/pdf"
        : "text/plain";
  if (!isDocumentOriginal(mime, bytes))
    throw new Error("无法读取文件，请检查文件格式与扩展名是否一致。");
  const blob = file.slice(0, file.size, mime);
  const asset = await persistAsset(blob, bytes, {
    source: blob,
    sourceKind: "upload",
    isAiGenerated: false,
    tags: ["文件"],
  });
  return asset.assetId;
}

export async function loadCanvasFile(assetId: string): Promise<Blob> {
  const asset = await loadStoredAsset(assetId);
  if (!asset || !isLocalDocumentMetadata(asset))
    throw new Error("文件原件不可用，请重新选择文件。");
  const encoded = asset.preview.split(",", 2)[1] ?? "";
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  if (!isDocumentOriginal(asset.mime, bytes))
    throw new Error("文件原件校验失败，请重新选择文件。");
  return new Blob([bytes], { type: asset.mime });
}

async function persistAsset(
  blob: Blob,
  bytes: Uint8Array,
  options: StoreAssetOptions,
): Promise<StoredGeneratedAsset> {
  const sha256 = await digest(bytes);
  if (options.signal?.aborted) throw new Error("素材归档已取消。");
  const mime = blob.type || "image/png";
  const stored: StoredGeneratedAsset = {
    assetId: assetId(sha256),
    sha256,
    preview: bytesToDataUrl(bytes, mime),
    mime,
    tags: [...new Set((options.tags ?? ["AI生成"]).filter(Boolean))].slice(
      0,
      20,
    ),
    sourceJobId: options.sourceJobId,
    promptHash: options.promptHash,
    parentId: options.parentId,
    isAiGenerated: options.isAiGenerated ?? true,
    source: options.sourceKind ?? "provider",
    provenance: {
      provider: options.provider,
      model: options.model,
      providerRequestId: options.providerRequestId,
      connectionId: options.connectionId,
      c2paPresent: options.c2paPresent,
      synthIdSignal: options.synthIdSignal,
      generatedAt: new Date().toISOString(),
    },
  };
  if (options.signal?.aborted) throw new Error("素材归档已取消。");
  if (usesNativeAssets()) return storeNativeAsset(stored);
  if (companionEnabled()) {
    const metadata = { ...stored } as Record<string, unknown>;
    delete metadata.preview;
    metadata.size = bytes.byteLength;
    await new CompanionClient().putCompanionAsset(
      metadata as StoredAssetMetadata & { size: number },
      bytes,
    );
    return stored;
  }
  await persistBlob(stored.assetId, blob, stored);
  return stored;
}

/** Reads only the non-secret metadata needed to show archived results in Asset Library. */
export async function listStoredAssets(
  options: {
    offset?: number;
    limit?: number;
  } = {},
): Promise<StoredAssetMetadata[]> {
  const offset = options.offset ?? 0;
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw new Error("素材分页位置无效。");
  const requestedLimit = options.limit ?? 50;
  if (!Number.isSafeInteger(requestedLimit) || requestedLimit < 1)
    throw new Error("素材分页大小无效。");
  const limit = Math.min(100, requestedLimit);
  if (usesNativeAssets()) return listNativeAssets(offset, limit);
  if (companionEnabled()) {
    const records = await new CompanionClient().listCompanionAssets(
      offset,
      limit,
    );
    return records.map((metadata) => ({
      ...metadata,
      provenance: serviceProvenance(metadata.provenance),
    }));
  }
  if (typeof indexedDB === "undefined") return [];
  const db = await openAssetDatabase();
  return new Promise((resolve, reject) => {
    const values: StoredAssetMetadata[] = [];
    let advanced = false;
    const request = db
      .transaction(ASSET_STORE, "readonly")
      .objectStore(ASSET_STORE)
      .openCursor();
    request.onsuccess = () => {
      try {
        const cursor = request.result;
        if (!cursor || values.length >= limit) {
          db.close();
          resolve(values);
          return;
        }
        if (!advanced && offset > 0) {
          advanced = true;
          cursor.advance(offset);
          return;
        }
        const metadata = (cursor.value as { metadata?: StoredGeneratedAsset })
          ?.metadata;
        if (
          !metadata ||
          typeof metadata !== "object" ||
          !/^asset-[a-f0-9]{24}$/.test(metadata.assetId) ||
          !/^[a-f0-9]{64}$/.test(metadata.sha256) ||
          metadata.assetId !== "asset-" + metadata.sha256.slice(0, 24) ||
          (!ALLOWED_MIME.test(metadata.mime) &&
            !isLocalDocumentMetadata(metadata))
        )
          throw new Error("素材索引无效，已保留原文件。");
        const provenance = assetProvenanceSchema.parse(metadata.provenance);
        const indexMetadata: Partial<StoredGeneratedAsset> = { ...metadata };
        delete indexMetadata.preview;
        values.push({
          ...indexMetadata,
          assetId: metadata.assetId,
          sha256: metadata.sha256,
          mime: metadata.mime,
          provenance,
          tags: Array.isArray(metadata.tags)
            ? metadata.tags.filter(
                (tag): tag is string => typeof tag === "string",
              )
            : ["AI生成"],
        });
        cursor.continue();
      } catch (error) {
        db.close();
        reject(error);
      }
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error("无法读取素材归档。"));
    };
  });
}

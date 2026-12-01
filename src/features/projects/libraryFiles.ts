import { invoke } from "@tauri-apps/api/core";
import { usesNativeAssets } from "../creation/index.ts";

export interface LibraryFile {
  id: string;
  name: string;
}

async function webFiles<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("kk-design-library-files", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("originals");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("originals", mode);
      const request = operation(tx.objectStore("originals"));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error("本地文件保存失败"));
      };
    };
  });
}

export async function listLibraryFiles(): Promise<LibraryFile[]> {
  if (usesNativeAssets()) return invoke("list_library_files");
  const keys = await webFiles("readonly", (store) => store.getAllKeys());
  return keys.map((key) => {
    const [id, name] = key as string[];
    return { id, name };
  });
}

export async function storeLibraryFile(file: File): Promise<LibraryFile> {
  if (file.size > 32 * 1024 * 1024) throw new Error("单个文件上限为 32 MiB");
  if (usesNativeAssets()) {
    const encoded = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return invoke("store_library_file", { name: file.name, encoded });
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  const id = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  await webFiles("readwrite", (store) => store.put(file, [id, file.name]));
  return { id, name: file.name };
}

export async function downloadLibraryFile(file: LibraryFile): Promise<void> {
  const original: Blob | undefined = usesNativeAssets()
    ? new Blob([
        await invoke<ArrayBuffer>("read_library_file", { id: file.id }),
      ])
    : await webFiles("readonly", (store) => store.get([file.id, file.name]));
  if (!original) throw new Error("找不到文件原件");
  downloadFileBlob(original, file.name);
}

export function downloadFileBlob(original: Blob, name: string): void {
  const url = URL.createObjectURL(original);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

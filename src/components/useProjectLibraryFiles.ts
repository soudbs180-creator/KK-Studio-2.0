import { useState, useEffect, useRef } from "react";
import {
  listLibraryFiles,
  storeLibraryFile,
  downloadLibraryFile,
  type LibraryFile,
} from "../features/projects/index.ts";
export default function useProjectLibraryFiles(trash: boolean) {
  const picker = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [fileError, setFileError] = useState("");
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (trash) return;
    let current = true;
    void listLibraryFiles()
      .then((items) => {
        if (current)
          setFiles((latest) => [
            ...latest,
            ...items.filter(
              (file) =>
                !latest.some(
                  (item) => item.id === file.id && item.name === file.name,
                ),
            ),
          ]);
      })
      .catch((error) => {
        if (current) setFileError(String(error));
      });
    return () => {
      current = false;
    };
  }, [trash]);
  async function upload(batch: File[]) {
    if (!batch.length) return;
    setFileError("");
    setUploading(true);
    let count = 0;
    try {
      for (const file of batch) {
        const saved = await storeLibraryFile(file);
        count += 1;
        setFiles((current) => [
          saved,
          ...current.filter(
            (item) => item.id !== saved.id || item.name !== saved.name,
          ),
        ]);
      }
    } catch (error) {
      setFileError(
        (count ? "已保存 " + count + " 个文件。" : "") + String(error),
      );
    } finally {
      setUploading(false);
    }
  }
  async function download(file: LibraryFile) {
    setFileError("");
    try {
      await downloadLibraryFile(file);
    } catch (error) {
      setFileError(String(error));
    }
  }
  return { picker, files, fileError, uploading, upload, download };
}

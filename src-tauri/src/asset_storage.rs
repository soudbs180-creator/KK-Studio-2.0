use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

#[path = "asset_io.rs"]
pub(crate) mod io;
#[path = "shared_original.rs"]
pub(crate) mod shared;
#[cfg(test)]
#[path = "asset_storage_tests.rs"]
mod tests;
#[path = "asset_validation.rs"]
pub(crate) mod validation;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadAsset {
    pub metadata: Value,
    pub data_base64: String,
}

pub struct AssetRepository {
    root: PathBuf,
    lock: Mutex<()>,
    access: crate::native_repository_lock::RepositoryAccess,
}

impl AssetRepository {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            lock: Mutex::new(()),
            access: crate::native_repository_lock::RepositoryAccess::Standalone,
        }
    }
    pub(crate) fn owned(
        root: PathBuf,
        access: crate::native_repository_lock::RepositoryAccess,
    ) -> Self {
        Self {
            root,
            lock: Mutex::new(()),
            access,
        }
    }
    fn prepare(&self) -> Result<fs::File, String> {
        io::directory(&self.root)?;
        let lock = io::lock(&self.root)?;
        io::directory(&self.root.join("blobs"))?;
        io::directory(&self.root.join("records"))?;
        Ok(lock)
    }
    fn record_path(&self, id: &str) -> PathBuf {
        self.root.join("records").join(format!("{id}.json"))
    }
    fn blob_path(&self, sha: &str) -> PathBuf {
        self.root.join("blobs").join(sha)
    }
    fn record(&self, id: &str) -> Result<Option<Value>, String> {
        io::read(&self.record_path(id), validation::MAX_RECORD_BYTES)?
            .map(|bytes| validation::decode_record(&bytes, id))
            .transpose()
    }
    fn verified_blob(&self, metadata: &Value) -> Result<Vec<u8>, String> {
        let sha = metadata["sha256"].as_str().unwrap();
        let local = self.blob_path(sha);
        let path = if local.exists() {
            local
        } else {
            self.shared_path(sha)?.unwrap_or(local)
        };
        let bytes = io::read(&path, validation::MAX_BYTES)?
            .ok_or_else(|| "missing: 素材记录对应的原件丢失，未重置归档".to_string())?;
        if bytes.is_empty() || validation::hash(&bytes) != sha {
            return Err("corrupt: 素材原件 SHA-256 校验失败，已保留原文件".into());
        }
        validation::original(metadata["mime"].as_str().unwrap(), &bytes)?;
        Ok(bytes)
    }
    pub fn store(&self, data_base64: String, metadata: Value) -> Result<Value, String> {
        validation::metadata(&metadata)?;
        if data_base64.len() > validation::MAX_BYTES.div_ceil(3) * 4 {
            return Err(validation::invalid("大小超过 100 MiB"));
        }
        let bytes = STANDARD
            .decode(data_base64)
            .map_err(|_| validation::invalid("dataBase64"))?;
        if bytes.is_empty() || bytes.len() > validation::MAX_BYTES {
            return Err(validation::invalid("大小必须为 1 至 100 MiB"));
        }
        validation::original(metadata["mime"].as_str().unwrap(), &bytes)?;
        let sha = validation::hash(&bytes);
        if metadata["sha256"] != sha {
            return Err(validation::invalid("SHA-256 与原件不匹配"));
        }
        let id = format!("asset-{}", &sha[..24]);
        let _transaction = self.access.begin(&self.lock, || self.prepare())?;
        let stored = if let Some(old) = self.record(&id)? {
            if old["sha256"] != sha {
                return Err("conflict: 素材 ID 的完整 SHA-256 不匹配".into());
            }
            let local = self.blob_path(&sha);
            if io::checked_metadata(&local)?.is_none() {
                if let Some(reference) = io::read(&self.root.join("shared").join(&sha), 65536)? {
                    // An explicit upload owns its verified bytes even if the linked drive is offline.
                    serde_json::from_slice::<shared::SharedOriginal>(&reference)
                        .map_err(io::error)?;
                    io::atomic_write(&local, &bytes, false)?;
                }
            }
            validation::merge(&old, &metadata)
        } else {
            if io::read(&self.blob_path(&sha), validation::MAX_BYTES)?.is_some() {
                self.verified_blob(&metadata)?;
            } else {
                io::atomic_write(&self.blob_path(&sha), &bytes, false)?;
            }
            metadata
        };
        // The immutable original is verified before the record can make it visible.
        self.verified_blob(&stored)?;
        let raw =
            serde_json::to_vec(&json!({"version":1, "metadata":stored})).map_err(io::error)?;
        if raw.len() > validation::MAX_RECORD_BYTES {
            return Err(validation::invalid("metadata 大小"));
        }
        io::atomic_write(&self.record_path(&id), &raw, true)?;
        Ok(stored)
    }
    pub fn read(&self, asset_id: &str) -> Result<Option<ReadAsset>, String> {
        validation::asset_id(asset_id)?;
        let _transaction = self.access.begin(&self.lock, || self.prepare())?;
        let Some(metadata) = self.record(asset_id)? else {
            return Ok(None);
        };
        let data_base64 = STANDARD.encode(self.verified_blob(&metadata)?);
        Ok(Some(ReadAsset {
            metadata,
            data_base64,
        }))
    }
    pub fn list(&self) -> Result<Vec<Value>, String> {
        self.list_page_internal(0, usize::MAX, true)
    }

    pub fn pdf_original(&self, asset_id: &str) -> Result<Vec<u8>, String> {
        validation::asset_id(asset_id)?;
        let _transaction = self.access.begin(&self.lock, || self.prepare())?;
        let metadata = self.record(asset_id)?.ok_or("PDF 原件不可用。")?;
        if metadata["mime"] != "application/pdf" {
            return Err("只有归档的 PDF 可以在系统阅读器中打开。".into());
        }
        self.verified_blob(&metadata)
    }

    /// Returns a bounded metadata page without decoding every original blob.
    /// The full `list` method above remains the integrity-audited compatibility
    /// path used by existing tests and recovery checks.
    pub fn list_page(&self, offset: usize, limit: usize) -> Result<Vec<Value>, String> {
        self.list_page_internal(offset, limit, false)
    }

    fn list_page_internal(
        &self,
        offset: usize,
        limit: usize,
        verify_originals: bool,
    ) -> Result<Vec<Value>, String> {
        let _transaction = self.access.begin(&self.lock, || self.prepare())?;
        let mut entries: Vec<_> = fs::read_dir(self.root.join("records"))
            .map_err(io::error)?
            .collect::<Result<_, _>>()
            .map_err(io::error)?;
        entries.sort_by_key(|entry| entry.file_name());
        let mut records = Vec::new();
        let page_limit = if verify_originals {
            limit
        } else {
            limit.min(100)
        };
        let mut index = 0;
        for entry in entries {
            if records.len() >= page_limit {
                break;
            }
            let path = entry.path();
            // Crash-interrupted temporary files do not represent committed records.
            if path
                .extension()
                .is_some_and(|extension| extension != "json")
            {
                continue;
            }
            if index < offset {
                index += 1;
                continue;
            }
            index += 1;
            let id = path
                .file_stem()
                .and_then(|stem| stem.to_str())
                .ok_or_else(|| "corrupt: 素材记录文件名无效".to_string())?;
            validation::asset_id(id).map_err(|_| "corrupt: 素材记录文件名无效".to_string())?;
            let record = self
                .record(id)?
                .ok_or_else(|| "missing: 素材记录已丢失".to_string())?;
            if verify_originals {
                self.verified_blob(&record)?;
            } else {
                let sha = record["sha256"]
                    .as_str()
                    .ok_or_else(|| "corrupt: 素材记录缺少 SHA-256".to_string())?;
                if !io::original_exists(&self.blob_path(sha), validation::MAX_BYTES)?
                    && self.shared_path(sha)?.is_none()
                {
                    return Err("missing: 素材记录对应的原件丢失，未重置归档".into());
                }
            }
            records.push(record);
        }
        Ok(records)
    }
}

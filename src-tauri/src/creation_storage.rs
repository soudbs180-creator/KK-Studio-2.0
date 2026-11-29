use serde::Serialize;
use serde_json::Value;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

#[cfg(test)]
#[path = "creation_storage_tests.rs"]
mod tests;
#[path = "creation_validation.rs"]
mod validation;
pub(crate) use validation::labels;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadResult {
    pub status: String,
    pub snapshot: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub read_only_reason: Option<String>,
}

pub struct SnapshotRepository {
    path: PathBuf,
    lock: Mutex<()>,
    access: crate::native_repository_lock::RepositoryAccess,
}

struct Stored {
    value: Value,
    raw: Vec<u8>,
}
struct Current {
    stored: Option<Stored>,
    recovered: bool,
    corrupt_main: Option<Vec<u8>>,
}
fn io_error(error: impl std::fmt::Display) -> String {
    format!("io: 项目快照文件操作失败：{error}")
}
fn read_bytes(path: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::read(path) {
        Ok(raw) => Ok(Some(raw)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(io_error(error)),
    }
}
fn decode(raw: Vec<u8>) -> Result<Stored, String> {
    let value = serde_json::from_slice(&raw)
        .map_err(|_| "corrupt: 项目快照不是有效的 JSON，已保留原文件".to_string())?;
    validation::validate(&value)?;
    Ok(Stored { value, raw })
}

fn write_block_reason(snapshot: &Value) -> Option<&'static str> {
    let version = snapshot["version"].as_u64()?;
    let invalid_thread = |value: &Value| {
        value.get("agentThreadId").is_some_and(|thread| {
            !thread.as_str().is_some_and(|id| {
                (1..=160).contains(&id.len())
                    && id
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
            })
        })
    };
    for project in snapshot["projects"].as_array()? {
        if version == 3
            && [
                "messages",
                "composerDraft",
                "agentThreadId",
                "googleConversation",
            ]
            .iter()
            .any(|key| project.get(*key).is_some())
        {
            return Some("旧聊天活动字段尚未完成迁移，已暂停写入以保留原件。");
        }
        if invalid_thread(project) {
            return Some("Agent 线程身份无效，已暂停执行以保留原件。");
        }
        let Some(chats) = project.get("chats") else {
            if project.get("activeChatId").is_some() {
                return Some("聊天身份不完整，已暂停执行以保留原件。");
            }
            continue;
        };
        let Some(chats) = chats.as_object() else {
            return Some("聊天身份不完整，已暂停执行以保留原件。");
        };
        if chats
            .values()
            .any(|chat| chat["isTemporary"].as_bool() == Some(true))
        {
            return Some("临时聊天隔离尚未完成，当前记录仅供恢复查看。");
        }
        if chats.is_empty() || (version == 2 && chats.len() != 1) {
            return Some("多聊天执行隔离尚未完成，当前记录仅供恢复查看。");
        }
        let Some(active) = project["activeChatId"].as_str().filter(|id| !id.is_empty()) else {
            return Some("聊天身份不完整，已暂停执行以保留原件。");
        };
        let Some(chat) = chats.get(active).filter(|chat| chat["id"] == active) else {
            return Some("聊天身份不完整，已暂停执行以保留原件。");
        };
        if chats.values().any(invalid_thread) {
            return Some("Agent 线程身份无效，已暂停执行以保留原件。");
        }
        if let (Some(thread), Some(legacy)) = (
            chat["agentThreadId"].as_str(),
            project["agentThreadId"].as_str(),
        ) {
            if version == 2 && !thread.is_empty() && !legacy.is_empty() && thread != legacy {
                return Some("聊天与原项目的 Agent 线程身份冲突，已暂停执行以保留原件。");
            }
        }
    }
    None
}

impl SnapshotRepository {
    pub fn new(path: PathBuf) -> Self {
        Self {
            path,
            lock: Mutex::new(()),
            access: crate::native_repository_lock::RepositoryAccess::Standalone,
        }
    }

    pub(crate) fn owned(
        path: PathBuf,
        access: crate::native_repository_lock::RepositoryAccess,
    ) -> Self {
        Self {
            path,
            lock: Mutex::new(()),
            access,
        }
    }

    /// Serialize reads and writes across desktop processes without stale lock files.
    fn file_lock(&self) -> Result<File, String> {
        let mut options = OpenOptions::new();
        options.read(true).write(true).create(true);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            options.share_mode(0);
        }
        let file = options
            .open(self.path.with_extension("json.lock"))
            .map_err(io_error)?;
        #[cfg(unix)]
        {
            use std::os::fd::AsRawFd;
            extern "C" {
                fn flock(
                    fd: std::os::raw::c_int,
                    operation: std::os::raw::c_int,
                ) -> std::os::raw::c_int;
            }
            // LOCK_EX | LOCK_NB; the OS releases the advisory lock on close/crash.
            if unsafe { flock(file.as_raw_fd(), 2 | 4) } != 0 {
                return Err(io_error(io::Error::last_os_error()));
            }
        }
        Ok(file)
    }

    fn current(&self) -> Result<Current, String> {
        let main_raw = read_bytes(&self.path)?;
        let mut corrupt_main = None;
        if let Some(raw) = main_raw {
            match decode(raw.clone()) {
                Ok(stored) => {
                    return Ok(Current {
                        stored: Some(stored),
                        recovered: false,
                        corrupt_main: None,
                    })
                }
                Err(error) if error.starts_with("corrupt:") => corrupt_main = Some(raw),
                Err(error) => return Err(error),
            }
        }
        if let Some(raw) = read_bytes(&self.path.with_extension("json.bak"))? {
            let stored = decode(raw)?;
            return Ok(Current {
                stored: Some(stored),
                recovered: true,
                corrupt_main,
            });
        }
        if corrupt_main.is_some() {
            return Err("corrupt: 主项目快照损坏且没有有效备份，已保留原文件".to_string());
        }
        Ok(Current {
            stored: None,
            recovered: false,
            corrupt_main: None,
        })
    }

    pub fn read(&self) -> Result<ReadResult, String> {
        self.with_read_lease(Ok)
    }

    pub(crate) fn with_read_lease<T>(
        &self,
        use_snapshot: impl FnOnce(ReadResult) -> Result<T, String>,
    ) -> Result<T, String> {
        let _transaction = self.access.begin(&self.lock, || self.file_lock())?;
        let current = self.current()?;
        let read_only_reason = self
            .current_write_block_reason(&current)?
            .map(str::to_string);
        use_snapshot(ReadResult {
            status: if current.recovered {
                "recovered"
            } else if current.stored.is_some() {
                "loaded"
            } else {
                "missing"
            }
            .to_string(),
            snapshot: current.stored.map(|stored| stored.value),
            read_only_reason,
        })
    }

    fn current_write_block_reason(
        &self,
        current: &Current,
    ) -> Result<Option<&'static str>, String> {
        let mut reason = current
            .stored
            .as_ref()
            .and_then(|stored| write_block_reason(&stored.value));
        if let Some(raw) = &current.corrupt_main {
            reason = reason.or_else(|| {
                serde_json::from_slice::<Value>(raw)
                    .ok()
                    .as_ref()
                    .and_then(write_block_reason)
            });
        }
        if let Some(raw) = read_bytes(&self.path.with_extension("json.bak"))? {
            match decode(raw.clone()) {
                Ok(backup) => {
                    if current
                        .stored
                        .as_ref()
                        .is_some_and(|stored| stored.value["version"] != backup.value["version"])
                    {
                        reason = Some("聊天主备格式不一致，已暂停写入以保留原件。");
                    }
                    reason = reason.or_else(|| write_block_reason(&backup.value));
                }
                Err(error) if error.starts_with("corrupt:") => {
                    reason = reason.or_else(|| {
                        serde_json::from_slice::<Value>(&raw)
                            .ok()
                            .as_ref()
                            .and_then(write_block_reason)
                    });
                }
                Err(error) => return Err(error),
            }
        }
        Ok(reason)
    }

    // Owned TaskHost and snapshots hold the same root transaction before this check.
    pub(crate) fn ensure_writable_in_transaction(&self) -> Result<(), String> {
        let current = self.current()?;
        if let Some(reason) = self.current_write_block_reason(&current)? {
            return Err(format!("readonly: {reason}"));
        }
        Ok(())
    }

    pub fn write(&self, snapshot: Value, expected_revision: Option<u64>) -> Result<(), String> {
        validation::validate(&snapshot)?;
        if matches!(
            self.access,
            crate::native_repository_lock::RepositoryAccess::Owned(_)
        ) && snapshot["version"] != 3
        {
            return Err("unsupported: Native 仓库只接受聊天 v3，旧格式须先完整迁移".into());
        }
        let _transaction = self.access.begin(&self.lock, || self.file_lock())?;
        let current = self.current()?;
        if current
            .stored
            .as_ref()
            .is_some_and(|stored| stored.value["version"] == 3)
            && snapshot["version"] != 3
        {
            return Err("unsupported: 不能把聊天 v3 仓库降级为旧格式".into());
        }
        if let Some(reason) = self
            .current_write_block_reason(&current)?
            .or_else(|| write_block_reason(&snapshot))
        {
            return Err(format!("readonly: {reason}"));
        }
        let revision = current
            .stored
            .as_ref()
            .and_then(|stored| stored.value["revision"].as_u64());
        if revision != expected_revision {
            return Err("conflict: 项目已在其他窗口修改，请重新读取；内存草稿已保留".to_string());
        }
        if let Some(stored) = &current.stored {
            if stored.value == snapshot {
                return Ok(());
            }
            if snapshot["revision"].as_u64() <= revision {
                return Err("conflict: 新快照 revision 必须递增".to_string());
            }
        }
        let raw = serde_json::to_vec_pretty(&snapshot).map_err(io_error)?;
        let temp = durable_temp(&self.path, &raw)?;
        let result = (|| {
            if current.stored.is_none() && snapshot["version"] == 3 {
                atomic_write(&self.path.with_extension("json.bak"), &raw)?;
            }
            if let Some(raw) = &current.corrupt_main {
                self.archive("corrupt", raw)?;
            }
            if let Some(stored) = &current.stored {
                let has_legacy_canvas =
                    stored.value["projects"].as_array().is_some_and(|projects| {
                        projects
                            .iter()
                            .any(|project| project.get("canvas").is_none())
                    });
                if has_legacy_canvas {
                    self.archive("pre-canvas-v1", &stored.raw)?;
                }
                if !current.recovered {
                    let backup = self.path.with_extension("json.bak");
                    if let Some(previous) = read_bytes(&backup)? {
                        if let Err(error) = decode(previous.clone()) {
                            if error.starts_with("unsupported:") {
                                return Err(error);
                            }
                            self.archive("corrupt-backup", &previous)?;
                        }
                    }
                    atomic_write(&backup, &stored.raw)?;
                }
            }
            #[cfg(test)]
            tests::fail_at("before-commit")?;
            fs::rename(&temp, &self.path).map_err(io_error)?;
            sync_parent(&self.path)
        })();
        if result.is_err() {
            let _ = fs::remove_file(&temp);
        }
        result
    }

    fn archive(&self, label: &str, raw: &[u8]) -> Result<(), String> {
        let path = unique_path(&self.path, label);
        let temp = durable_temp(&path, raw)?;
        if let Err(error) = fs::rename(&temp, &path)
            .map_err(io_error)
            .and_then(|_| sync_parent(&path))
        {
            let _ = fs::remove_file(temp);
            return Err(error);
        }
        Ok(())
    }
}

/// Validates a snapshot without reading or mutating a repository. Package
/// preflight uses the same schema as the durable snapshot writer.
pub fn validate_snapshot_value(snapshot: &Value) -> Result<(), String> {
    validation::validate(snapshot)
}

pub(crate) fn unique_path(path: &Path, label: &str) -> PathBuf {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    path.with_extension(format!(
        "json.{label}.{}.{nonce}.{}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ))
}
pub(crate) fn durable_temp(path: &Path, raw: &[u8]) -> Result<PathBuf, String> {
    let temp = unique_path(path, "tmp");
    let result = (|| {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp)
            .map_err(io_error)?;
        file.write_all(raw).map_err(io_error)?;
        #[cfg(test)]
        tests::fail_at("before-sync")?;
        file.sync_all().map_err(io_error)?;
        Ok(())
    })();
    if let Err(error) = result {
        let _ = fs::remove_file(&temp);
        return Err(error);
    }
    Ok(temp)
}
pub(crate) fn atomic_write(path: &Path, raw: &[u8]) -> Result<(), String> {
    let temp = durable_temp(path, raw)?;
    if let Err(error) = fs::rename(&temp, path)
        .map_err(io_error)
        .and_then(|_| sync_parent(path))
    {
        let _ = fs::remove_file(temp);
        return Err(error);
    }
    Ok(())
}
pub(crate) fn sync_parent(path: &Path) -> Result<(), String> {
    // Windows cannot open directories through std File for sync_all. Replacement
    // payloads have already been flushed through the temporary file handle.
    #[cfg(unix)]
    File::open(path.parent().ok_or_else(|| io_error("缺少父目录"))?)
        .and_then(|file| file.sync_all())
        .map_err(io_error)?;
    #[cfg(not(unix))]
    let _ = path;
    Ok(())
}

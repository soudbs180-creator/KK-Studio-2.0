use crate::asset_storage::AssetRepository;
use base64::{engine::general_purpose::STANDARD, Engine};
use futures_util::StreamExt;
use reqwest::{header, Client, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::Notify;

#[path = "task_host_comfy.rs"]
mod comfy;
#[path = "task_host_comfy_recovery.rs"]
mod comfy_recovery;
#[path = "asset_io.rs"]
mod io;
#[path = "task_host_media.rs"]
mod media;
#[path = "task_host_network.rs"]
mod network;
#[path = "task_host_protocol_stream.rs"]
mod protocol_stream;
#[path = "task_host_provider.rs"]
mod provider;
#[path = "task_host_text.rs"]
mod text;
#[path = "task_host_vision.rs"]
pub(crate) mod vision;
#[path = "task_host_token_usage.rs"]
mod token_usage;
use network::{Operation, OutboundProxy, Route};
pub(crate) use network::{Preferences, ProviderNetwork, Routes};

pub(crate) async fn public_provider_pricing(
    network: &ProviderNetwork,
    host: &str,
) -> Result<serde_json::Value, String> {
    if !matches!(host, "api.12ai.org" | "cdn.12ai.org" | "new.12ai.org") {
        return Err("此连接没有已知的公开价格目录".into());
    }
    let url = reqwest::Url::parse(&format!("https://{host}/api/pricing"))
        .map_err(|_| "价格目录无效")?;
    let (client, _) = network.client(&url).await.map_err(str::to_owned)?;
    let response = client
        .get(url)
        .timeout(std::time::Duration::from_secs(6))
        .send()
        .await
        .map_err(|_| "供应商价格目录不可用")?;
    if !response.status().is_success() {
        return Err("供应商价格目录不可用".into());
    }
    let mut bytes = Vec::new();
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| "未能读取供应商价格目录")?;
        append_bounded_chunk(&mut bytes, &chunk, 2 * 1024 * 1024)?;
    }
    serde_json::from_slice(&bytes).map_err(|_| "供应商价格目录格式无效".into())
}
pub(crate) use provider::{discover_models, validate_provider_options};

const MAX_ID: usize = 160;
const MAX_PROMPT: usize = 32_000;
const MAX_MODEL: usize = 120;
const MAX_BASE_URL: usize = 2_048;
const MAX_ATTACHMENT_NAME: usize = 200;
const MAX_RESPONSE_BYTES: usize = 100 * 1024 * 1024;
const MAX_OUTPUTS: usize = 10;
const PROVIDER_CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const PROVIDER_REQUEST_TIMEOUT: Duration = Duration::from_secs(120);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskHostAttachment {
    pub asset_id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference_frame: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mime: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskHostRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comfy_workflow: Option<comfy::ComfyTaskWorkflow>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_edit_required: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mask_asset_id: Option<String>,
    pub task_id: String,
    pub idempotency_key: String,
    pub base_url: String,
    pub credential_ref: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub protocol: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auth_mode: Option<String>,
    pub model: String,
    pub prompt: String,
    pub output_indices: Vec<u32>,
    #[serde(default)]
    pub attachments: Vec<TaskHostAttachment>,
    #[serde(default)]
    pub provider_name: Option<String>,
    #[serde(default)]
    pub prompt_hash: Option<String>,
    /// Resolved provider size label such as "1024x1024"; None omits `size`.
    #[serde(default)]
    pub size: Option<String>,
    /// Historical requests omitted kind and remain image requests.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media: Option<media::MediaInput>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub concurrency_limit: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskHostFailure {
    pub failure_class: String,
    pub status: u16,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retry_after_seconds: Option<u64>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobRecord {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_edit_required: Option<bool>,
    pub task_id: String,
    pub idempotency_key: String,
    pub output_indices: Vec<u32>,
    pub status: String,
    pub asset_ids: Vec<String>,
    #[serde(default)]
    pub outputs: Vec<JobOutput>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub failure: Option<TaskHostFailure>,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobOutput {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub token_usage: Option<TokenUsage>,
    pub index: u32,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenUsage {
    pub prompt_tokens: u64,
    pub completion_tokens: u64,
    pub total_tokens: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct JournalRecord {
    #[serde(flatten)]
    record: JobRecord,
    fingerprint: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    comfy_receipt: Option<comfy_recovery::ComfyReceipt>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    video_receipt: Option<media::VideoReceipt>,
}

impl JournalRecord {
    fn validate_receipts(&self) -> Result<(), String> {
        if let Some(receipt) = &self.comfy_receipt {
            receipt.validate()?;
            if self.video_receipt.is_some() {
                return Err("corrupt: conflicting native receipts".into());
            }
        }
        if let Some(receipt) = &self.video_receipt {
            receipt.validate(&self.record)?;
        }
        Ok(())
    }
}

pub(crate) fn validate_journal_bytes(raw: &[u8]) -> Result<(), String> {
    let record: JournalRecord = serde_json::from_slice(raw)
        .map_err(|_| "corrupt: 原生任务记录损坏，已保留原文件".to_string())?;
    validate_record(&record.record)?;
    record.validate_receipts()?;
    if record.fingerprint.len() != 64 || !record.fingerprint.bytes().all(|c| c.is_ascii_hexdigit())
    {
        return Err("corrupt: 原生任务记录指纹无效，已保留原文件".into());
    }
    Ok(())
}

#[derive(Clone)]
struct JobControl {
    cancelled: Arc<AtomicBool>,
    wake: Arc<Notify>,
    capacity_key: String,
}

pub struct TaskHost {
    root: PathBuf,
    assets: Arc<AssetRepository>,
    jobs: Mutex<HashMap<String, JobControl>>,
    journal_lock: Mutex<()>,
    pub(crate) network: ProviderNetwork,
    access: crate::native_repository_lock::RepositoryAccess,
    snapshots: Option<Arc<crate::creation_storage::SnapshotRepository>>,
}

impl TaskHost {
    pub fn new(root: PathBuf, assets: Arc<AssetRepository>) -> Result<Self, String> {
        let network_path = root.join("provider-network.json");
        Self::initialize(
            root,
            network_path,
            assets,
            crate::native_repository_lock::RepositoryAccess::Standalone,
            None,
        )
    }

    pub(crate) fn owned(
        root: PathBuf,
        assets: Arc<AssetRepository>,
        access: crate::native_repository_lock::RepositoryAccess,
        snapshots: Arc<crate::creation_storage::SnapshotRepository>,
        network_path: PathBuf,
    ) -> Result<Self, String> {
        Self::initialize(root, network_path, assets, access, Some(snapshots))
    }

    fn initialize(
        root: PathBuf,
        network_path: PathBuf,
        assets: Arc<AssetRepository>,
        access: crate::native_repository_lock::RepositoryAccess,
        snapshots: Option<Arc<crate::creation_storage::SnapshotRepository>>,
    ) -> Result<Self, String> {
        io::directory(&root)?;
        let host = Self {
            root,
            assets,
            jobs: Mutex::new(HashMap::new()),
            journal_lock: Mutex::new(()),
            network: ProviderNetwork::new(network_path),
            access,
            snapshots,
        };
        host.recover_submitted()?;
        Ok(host)
    }

    fn lock(&self) -> Result<crate::native_repository_lock::Transaction<'_>, String> {
        self.access
            .begin(&self.journal_lock, || io::lock(&self.root))
    }
    fn path(&self, task_id: &str) -> PathBuf {
        self.root.join(format!("{task_id}.json"))
    }
    fn read_one(&self, task_id: &str) -> Result<Option<JournalRecord>, String> {
        let _lock = self.lock()?;
        self.read_one_unlocked(task_id)
    }
    fn read_one_unlocked(&self, task_id: &str) -> Result<Option<JournalRecord>, String> {
        let Some(raw) = io::read(&self.path(task_id), 256 * 1024)? else {
            return Ok(None);
        };
        let record: JournalRecord = serde_json::from_slice(&raw)
            .map_err(|_| "corrupt: 原生任务记录损坏，已保留原文件".to_string())?;
        validate_record(&record.record)?;
        record.validate_receipts()?;
        if record.fingerprint.len() != 64
            || !record.fingerprint.bytes().all(|c| c.is_ascii_hexdigit())
        {
            return Err("corrupt: 原生任务记录指纹无效，已保留原文件".into());
        }
        Ok(Some(record))
    }
    fn write_one_unlocked(&self, record: &JournalRecord) -> Result<(), String> {
        self.ensure_writable()?;
        validate_record(&record.record)?;
        record.validate_receipts()?;
        let raw = serde_json::to_vec(record).map_err(|_| "io: 原生任务记录编码失败".to_string())?;
        if raw.len() > 256 * 1024 {
            return Err("invalid: 原生任务记录过大".into());
        }
        replace_record(&self.path(&record.record.task_id), &raw)
    }
    fn write_one(&self, record: &JournalRecord) -> Result<(), String> {
        let _lock = self.lock()?;
        self.write_one_unlocked(record)
    }
    fn persist_output(
        &self,
        task_id: &str,
        fingerprint: &str,
        output_index: u32,
        asset_id: &str,
    ) -> Result<(), String> {
        let _lock = self.lock()?;
        let mut journal = self
            .read_one_unlocked(task_id)?
            .ok_or_else(|| "io: 原生任务记录在结果归档时丢失".to_string())?;
        if journal.fingerprint != fingerprint {
            return Err("conflict: 原生任务身份在结果归档时发生变化".into());
        }
        let output = journal
            .record
            .outputs
            .iter_mut()
            .find(|output| output.index == output_index)
            .ok_or_else(|| "corrupt: 原生任务结果序号不存在".to_string())?;
        output.status = "succeeded".into();
        output.asset_id = Some(asset_id.to_string());
        output.error = None;
        if !journal.record.asset_ids.iter().any(|id| id == asset_id) {
            journal.record.asset_ids.push(asset_id.to_string());
        }
        journal.record.updated_at = now_ms();
        self.write_one_unlocked(&journal)
    }
    fn recover_submitted(&self) -> Result<(), String> {
        let _lock = self.lock()?;
        if let Err(error) = self.ensure_writable() {
            return if error.starts_with("readonly:") {
                Ok(())
            } else {
                Err(error)
            };
        }
        let entries = fs::read_dir(&self.root).map_err(io::error)?;
        let mut recoverable = Vec::new();
        for item in entries {
            let item = item.map_err(io::error)?;
            let path = item.path();
            if path.extension().and_then(|v| v.to_str()) != Some("json") {
                continue;
            }
            let Some(raw) = io::read(&path, 256 * 1024)? else {
                continue;
            };
            validate_journal_bytes(&raw)?;
            let value: serde_json::Value = serde_json::from_slice(&raw).map_err(io::error)?;
            recoverable.push((path, value));
        }
        // Validate the whole directory before mutating any submitted receipt.
        for (path, mut journal) in recoverable {
            if journal["status"] == "submitted" {
                journal["status"] = serde_json::json!("unknown");
                journal["failure"] = serde_json::to_value(failure(
                    "network",
                    0,
                    None,
                    "应用关闭时供应商受理状态不明，请先核对供应商",
                ))
                .map_err(io::error)?;
                journal["updatedAt"] = serde_json::json!(now_ms());
                replace_record(
                    &path,
                    &serde_json::to_vec(&journal)
                        .map_err(|_| "io: 原生任务记录编码失败".to_string())?,
                )?;
            }
        }
        Ok(())
    }

    fn ensure_writable(&self) -> Result<(), String> {
        if let Some(snapshots) = &self.snapshots {
            snapshots.ensure_writable_in_transaction()?;
        }
        Ok(())
    }

    pub async fn submit(
        self: Arc<Self>,
        mut request: TaskHostRequest,
    ) -> Result<JobRecord, String> {
        if request.mask_asset_id.is_some() {
            request.image_edit_required = Some(true);
        }
        validate_request(&request)?;
        let fingerprint = fingerprint(&request)?;
        let capacity_key = connection_capacity_key(&request);
        let _journal_lock = self.lock()?;
        self.ensure_writable()?;
        if let Some(existing) = self.read_one_unlocked(&request.task_id)? {
            if existing.record.idempotency_key != request.idempotency_key
                || existing.fingerprint != fingerprint
            {
                return Err("conflict: 原生任务身份已存在但请求不匹配".into());
            }
            return Ok(existing.record);
        }
        // The native request survives a WebView reload, so its capacity must
        // live with this jobs map, not with browser-lock metadata. Image and
        // text both hold one live slot per running job per credential; legacy
        // requests without a kind are image requests and count the same.
        {
            let jobs = self
                .jobs
                .lock()
                .map_err(|_| "io: 原生任务状态锁不可用".to_string())?;
            if jobs
                .values()
                .filter(|job| job.capacity_key == capacity_key)
                .count()
                >= request.concurrency_limit.unwrap_or(1)
            {
                return Err("capacity: 原生连接并发已满，请等待当前任务结束".into());
            }
        }
        let record = JobRecord {
            image_edit_required: request.image_edit_required,
            task_id: request.task_id.clone(),
            idempotency_key: request.idempotency_key.clone(),
            output_indices: request.output_indices.clone(),
            status: "submitted".into(),
            asset_ids: vec![],
            outputs: request
                .output_indices
                .iter()
                .map(|index| JobOutput {
                    token_usage: None,
                    index: *index,
                    status: "submitted".into(),
                    asset_id: None,
                    text: None,
                    error: None,
                })
                .collect(),
            failure: None,
            updated_at: now_ms(),
        };
        let journal = JournalRecord {
            comfy_receipt: None,
            video_receipt: None,
            record: record.clone(),
            fingerprint,
        };
        self.write_one_unlocked(&journal)?;
        let control = JobControl {
            cancelled: Arc::new(AtomicBool::new(false)),
            wake: Arc::new(Notify::new()),
            capacity_key,
        };
        self.jobs
            .lock()
            .map_err(|_| "io: 原生任务状态锁不可用".to_string())?
            .insert(request.task_id.clone(), control.clone());
        let host = Arc::clone(&self);
        tauri::async_runtime::spawn(async move {
            host.run(request, journal.fingerprint, control).await;
        });
        Ok(record)
    }

    pub fn read(&self, task_id: &str) -> Result<Vec<JobRecord>, String> {
        validate_id(task_id, "taskId")?;
        Ok(self
            .read_one(task_id)?
            .map(|v| vec![v.record])
            .unwrap_or_default())
    }
    pub fn get(&self, task_id: &str) -> Result<Option<JobRecord>, String> {
        validate_id(task_id, "taskId")?;
        Ok(self.read_one(task_id)?.map(|v| v.record))
    }
    pub fn list(&self) -> Result<Vec<JobRecord>, String> {
        let _lock = self.lock()?;
        let mut records = Vec::new();
        for entry in fs::read_dir(&self.root).map_err(io::error)? {
            let path = entry.map_err(io::error)?.path();
            if path.extension().and_then(|v| v.to_str()) != Some("json") {
                continue;
            }
            let Some(raw) = io::read(&path, 256 * 1024)? else {
                continue;
            };
            let journal: JournalRecord = serde_json::from_slice(&raw)
                .map_err(|_| "corrupt: 原生任务记录损坏，已保留原文件".to_string())?;
            validate_record(&journal.record)?;
            journal.validate_receipts()?;
            records.push(journal.record);
        }
        records.sort_by(|a, b| {
            a.updated_at
                .cmp(&b.updated_at)
                .then_with(|| a.task_id.cmp(&b.task_id))
        });
        Ok(records)
    }
    pub fn cancel(&self, task_id: &str) -> Result<Option<JobRecord>, String> {
        validate_id(task_id, "taskId")?;
        if let Some(control) = self
            .jobs
            .lock()
            .map_err(|_| "io: 原生任务状态锁不可用".to_string())?
            .get(task_id)
        {
            control.cancelled.store(true, Ordering::Release);
            control.wake.notify_waiters();
        }
        self.get(task_id)
    }

    async fn run(
        self: Arc<Self>,
        request: TaskHostRequest,
        fingerprint: String,
        control: JobControl,
    ) {
        let result = self.perform(&request, &fingerprint, &control).await;
        self.finish_run(&request.task_id, &fingerprint, control, result);
    }
    fn finish_run(
        &self,
        task_id: &str,
        fingerprint: &str,
        control: JobControl,
        result: Result<Vec<String>, RunError>,
    ) {
        let mut record = match self.read_one(task_id) {
            Ok(Some(v)) => v,
            _ => {
                if let Ok(mut jobs) = self.jobs.lock() {
                    jobs.remove(task_id);
                }
                return;
            }
        };
        if record.fingerprint != fingerprint {
            if let Ok(mut jobs) = self.jobs.lock() {
                jobs.remove(task_id);
            }
            return;
        }
        match result {
            Ok(asset_ids) => {
                if control.cancelled.load(Ordering::Acquire) {
                    record.record.status = "unknown".into();
                    record.record.failure = Some(failure(
                        "cancelled",
                        0,
                        None,
                        "请求已发送但取消结果无法确认，请先核对供应商",
                    ));
                } else {
                    record.record.status = "succeeded".into();
                    record.record.failure = None;
                }
                merge_asset_ids(&mut record.record.asset_ids, asset_ids);
                for output in &mut record.record.outputs {
                    if record.record.status != "succeeded" && output.status != "succeeded" {
                        output.status = "unknown".into();
                    }
                }
            }
            Err(RunError {
                failure: err,
                request_started,
                asset_ids,
            }) => {
                merge_asset_ids(&mut record.record.asset_ids, asset_ids);
                if request_started {
                    record.record.status = "unknown".into();
                } else {
                    record.record.status = "failed".into();
                }
                record.record.failure = Some(err);
                for output in &mut record.record.outputs {
                    if output.status != "succeeded"
                        && !(record.video_receipt.is_some() && output.status == "failed")
                    {
                        output.status = record.record.status.clone();
                    }
                }
            }
        }
        record.record.updated_at = now_ms();
        let _ = self.write_one(&record);
        let _ = self.jobs.lock().map(|mut jobs| jobs.remove(task_id));
    }

    async fn perform(
        &self,
        request: &TaskHostRequest,
        fingerprint: &str,
        control: &JobControl,
    ) -> Result<Vec<String>, RunError> {
        if request.comfy_workflow.is_some() {
            return self.perform_comfy(request, fingerprint, control).await;
        }
        let mut attachments = Vec::new();
        for attachment in &request.attachments {
            match self.assets.read(&attachment.asset_id) {
                Ok(Some(asset)) => attachments.push((attachment, asset)),
                Ok(None) => {
                    return Err(RunError::failed("invalid_request", "请求引用的素材不存在"))
                }
                Err(_) => return Err(RunError::failed("invalid_request", "请求引用的素材不可用")),
            }
        }
        media::preflight(request, &self.assets)?;
        let secret = if request.auth_mode.as_deref() == Some("none") {
            String::new()
        } else {
            match credential(&request.credential_ref) {
                Ok(Some(value)) if !value.is_empty() => value,
                _ => return Err(RunError::failed("unauthorized", "供应商凭据不可用")),
            }
        };
        if control.cancelled.load(Ordering::Acquire) {
            return Err(RunError::failed("cancelled", "任务在发送前已取消"));
        }
        let provider_base = reqwest::Url::parse(&request.base_url)
            .map_err(|_| RunError::failed("invalid_request", "供应商地址无效"))?;
        let (provider_client, route) = tokio::select! {
            biased;
            _ = text::cancelled(control) => return Err(RunError::failed("cancelled", "任务在发送前已取消")),
            result = self.network.client(&provider_base) => result
                .map_err(|message| RunError::failed("invalid_request", message))?,
        };
        if control.cancelled.load(Ordering::Acquire) {
            return Err(RunError::failed("cancelled", "任务在发送前已取消"));
        }
        if request.kind.as_deref() == Some("text") {
            return self
                .perform_text(
                    request,
                    fingerprint,
                    control,
                    provider_client,
                    route,
                    &secret,
                )
                .await;
        }
        if matches!(request.kind.as_deref(), Some("video" | "audio")) {
            return self
                .perform_media(request, fingerprint, control, provider_client, &secret)
                .await;
        }
        let endpoint = if attachments.is_empty() {
            format!(
                "{}/images/generations",
                request.base_url.trim_end_matches('/')
            )
        } else {
            format!("{}/images/edits", request.base_url.trim_end_matches('/'))
        };
        let builder = provider_client
            .post(&endpoint)
            .bearer_auth(&secret)
            .header("Idempotency-Key", &request.idempotency_key);
        let count = request.output_indices.len() as u32;
        let builder = if attachments.is_empty() {
            let mut payload = json!({"model": request.model, "prompt": request.prompt, "n": count, "response_format": "b64_json"});
            if let Some(size) = request.size.as_ref().filter(|value| !value.is_empty()) {
                payload["size"] = json!(size);
            }
            builder.json(&payload)
        } else {
            let mut form = reqwest::multipart::Form::new()
                .text("model", request.model.clone())
                .text("prompt", request.prompt.clone())
                .text("n", count.to_string());
            if let Some(size) = request.size.as_ref().filter(|value| !value.is_empty()) {
                form = form.text("size", size.clone());
            }
            for (attachment, asset) in attachments {
                let bytes = match STANDARD.decode(&asset.data_base64) {
                    Ok(v) => v,
                    Err(_) => {
                        return Err(RunError::failed(
                            "invalid_request",
                            "请求引用的素材编码无效",
                        ))
                    }
                };
                let mime = asset
                    .metadata
                    .get("mime")
                    .and_then(Value::as_str)
                    .unwrap_or("application/octet-stream")
                    .to_string();
                let part = reqwest::multipart::Part::bytes(bytes)
                    .file_name(attachment.name.clone())
                    .mime_str(&mime)
                    .map_err(|_| RunError::failed("invalid_request", "请求引用的素材类型无效"))?;
                form = form.part("image[]", part);
            }
            if let Some(id) = &request.mask_asset_id {
                let asset = self
                    .assets
                    .read(id)
                    .map_err(|_| RunError::failed("invalid_request", "编辑蒙版不可用"))?
                    .ok_or_else(|| RunError::failed("invalid_request", "编辑蒙版缺失"))?;
                if asset.metadata.get("mime").and_then(Value::as_str) != Some("image/png") {
                    return Err(RunError::failed("invalid_request", "编辑蒙版必须是 PNG"));
                }
                let bytes = STANDARD
                    .decode(&asset.data_base64)
                    .map_err(|_| RunError::failed("invalid_request", "编辑蒙版编码无效"))?;
                form = form.part(
                    "mask",
                    reqwest::multipart::Part::bytes(bytes)
                        .file_name("mask.png")
                        .mime_str("image/png")
                        .map_err(|_| RunError::failed("invalid_request", "编辑蒙版格式无效"))?,
                );
            }
            builder.multipart(form)
        };
        let http_request = builder
            .build()
            .map_err(|_| RunError::failed("invalid_request", "图像请求格式或认证无效"))?;
        let response = tokio::select! {
            biased;
            _ = text::cancelled(control) => return Err(RunError::unknown("cancelled", "已停止等待图像生成，供应商最终状态需核对", vec![])),
            result = async {
                self.network.record(Operation::Image, route);
                provider_client.execute(http_request).await
            } => result.map_err(|_| RunError::unknown("network", "供应商请求连接中断", vec![]))?,
        };
        let status = response.status();
        let retry = response
            .headers()
            .get(header::RETRY_AFTER)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse::<u64>().ok())
            .map(|v| v.min(86_400));
        if response
            .content_length()
            .is_some_and(|size| size > MAX_RESPONSE_BYTES as u64)
        {
            return Err(RunError::unknown(
                "provider_unavailable",
                "供应商响应过大",
                vec![],
            ));
        }
        let mut body = Vec::new();
        let mut stream = response.bytes_stream();
        while let Some(chunk) = tokio::select! {
            biased;
            _ = text::cancelled(control) => return Err(RunError::unknown("cancelled", "已停止等待图像生成，供应商最终状态需核对", vec![])),
            chunk = stream.next() => chunk,
        } {
            let chunk =
                chunk.map_err(|_| RunError::unknown("network", "供应商响应读取中断", vec![]))?;
            if body.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
                return Err(RunError::unknown(
                    "provider_unavailable",
                    "供应商响应过大",
                    vec![],
                ));
            }
            body.extend_from_slice(&chunk);
        }
        if !status.is_success() {
            // Preserve the provider's own error (e.g. "Selected model is at
            // capacity") so the UI can show the real reason and its status,
            // instead of collapsing it into a generic failure.
            let detail = upstream_error_detail(&body);
            return Err(RunError {
                failure: failure(
                    class_for_status(status),
                    status.as_u16(),
                    retry,
                    detail
                        .map(|message| {
                            format!(
                                "供应商返回了失败响应（HTTP {}）：{}",
                                status.as_u16(),
                                message
                            )
                        })
                        .as_deref()
                        .unwrap_or("供应商返回了失败响应"),
                ),
                request_started: true,
                asset_ids: vec![],
            });
        }
        let payload: Value = serde_json::from_slice(&body).map_err(|_| {
            RunError::unknown("provider_unavailable", "供应商响应格式无法确认", vec![])
        })?;
        let data = payload
            .get("data")
            .and_then(Value::as_array)
            .ok_or_else(|| {
                RunError::unknown("provider_unavailable", "供应商响应缺少结果", vec![])
            })?;
        if data.len() < request.output_indices.len() {
            return Err(RunError::unknown(
                "provider_unavailable",
                "供应商返回结果数量不足",
                vec![],
            ));
        }
        let provider_request_id = payload
            .get("id")
            .and_then(Value::as_str)
            .map(|v| v.chars().take(200).collect::<String>());
        let mut ids = Vec::new();
        for item in data.iter().take(request.output_indices.len()) {
            if control.cancelled.load(Ordering::Acquire) {
                return Err(RunError::unknown(
                    "cancelled",
                    "请求已发送但取消结果无法确认",
                    ids,
                ));
            }
            let (bytes, mime) = if let Some(encoded) = item.get("b64_json").and_then(Value::as_str)
            {
                match STANDARD.decode(encoded) {
                    Ok(bytes) if !bytes.is_empty() && bytes.len() <= MAX_RESPONSE_BYTES => {
                        (bytes, "image/png")
                    }
                    _ => {
                        return Err(RunError::unknown(
                            "provider_unavailable",
                            "供应商返回的图像无法保存",
                            ids,
                        ))
                    }
                }
            } else if let Some(url) = item.get("url").and_then(Value::as_str) {
                tokio::select! {
                    biased;
                    _ = text::cancelled(control) => return Err(RunError::unknown("cancelled", "已停止等待图像结果下载，供应商最终状态需核对", ids)),
                    result = download_result_with_limit(&provider_client, &provider_base, url, MAX_RESPONSE_BYTES) => result
                        .map_err(|e| RunError::unknown("provider_unavailable", e, ids.clone()))?,
                }
            } else {
                return Err(RunError::unknown(
                    "provider_unavailable",
                    "供应商结果缺少图像",
                    ids,
                ));
            };
            let metadata = image_output_metadata(&request, &bytes, mime, &provider_request_id);
            match self.assets.store(STANDARD.encode(bytes), metadata) {
                Ok(stored) => {
                    let asset_id = stored["assetId"].as_str().unwrap_or_default().to_string();
                    ids.push(asset_id.clone());
                    if let Err(_) = self.persist_output(
                        &request.task_id,
                        fingerprint,
                        request.output_indices[ids.len() - 1],
                        &asset_id,
                    ) {
                        return Err(RunError::unknown(
                            "provider_unavailable",
                            "生成结果归档状态写入失败",
                            ids,
                        ));
                    }
                }
                Err(_) => {
                    return Err(RunError::unknown(
                        "provider_unavailable",
                        "生成结果归档失败",
                        ids,
                    ))
                }
            }
        }
        Ok(ids)
    }
}

fn image_output_metadata(
    request: &TaskHostRequest,
    bytes: &[u8],
    mime: &str,
    provider_request_id: &Option<String>,
) -> Value {
    let sha = format!("{:x}", Sha256::digest(bytes));
    let mut metadata = json!({"assetId": format!("asset-{}", &sha[..24]), "sha256": sha, "mime": mime, "tags": ["generated"], "sourceJobId": request.task_id, "isAiGenerated": true, "source": "provider", "provenance": {"provider": request.provider_name.clone().unwrap_or_else(|| "provider".into()), "model": request.model, "generatedAt": rfc3339_now()}});
    if let Some(hash) = &request.prompt_hash {
        metadata["promptHash"] = json!(hash);
    }
    if let Some(id) = provider_request_id {
        metadata["provenance"]["providerRequestId"] = json!(id);
    }
    metadata
}

fn merge_asset_ids(target: &mut Vec<String>, incoming: Vec<String>) {
    for asset_id in incoming {
        if !target.iter().any(|existing| existing == &asset_id) {
            target.push(asset_id);
        }
    }
}

struct RunError {
    failure: TaskHostFailure,
    request_started: bool,
    asset_ids: Vec<String>,
}

fn replace_record(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let temp = path.with_extension(format!("tmp.{}", now_ms()));
    {
        use std::io::Write;
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp)
            .map_err(io::error)?;
        file.write_all(bytes).map_err(io::error)?;
        file.sync_all().map_err(io::error)?;
    }
    // `rename` replaces the destination on the supported desktop platforms.
    // Do not remove the durable journal first: a process termination between
    // remove and rename would lose the only record of an accepted request.
    let result = std::fs::rename(&temp, path).map_err(io::error);
    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    result
}
impl RunError {
    fn failed(class: &str, message: &str) -> Self {
        Self {
            failure: failure(class, 0, None, message),
            request_started: false,
            asset_ids: vec![],
        }
    }
    fn unknown(class: &str, message: &str, asset_ids: Vec<String>) -> Self {
        Self {
            failure: failure(class, 0, None, message),
            request_started: true,
            asset_ids,
        }
    }
}

fn failure(class: &str, status: u16, retry: Option<u64>, message: &str) -> TaskHostFailure {
    TaskHostFailure {
        failure_class: class.into(),
        status,
        retry_after_seconds: retry,
        message: message.into(),
    }
}
fn class_for_status(status: StatusCode) -> &'static str {
    match status {
        StatusCode::TOO_MANY_REQUESTS => "rate_limited",
        StatusCode::UNAUTHORIZED => "unauthorized",
        StatusCode::FORBIDDEN => "forbidden",
        StatusCode::BAD_REQUEST | StatusCode::UNPROCESSABLE_ENTITY => "invalid_request",
        _ => "provider_unavailable",
    }
}

/// Extract the provider's own error message (e.g. "Selected model is at
/// capacity") from a failure body, capped at 400 chars; None when absent.
fn upstream_error_detail(body: &[u8]) -> Option<String> {
    serde_json::from_slice::<Value>(body)
        .ok()
        .and_then(|payload| {
            payload
                .pointer("/error/message")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .map(|message| message.trim().to_string())
        .filter(|message| !message.is_empty())
        .map(|message| message.chars().take(400).collect::<String>())
}

async fn download_result_with_limit(
    client: &Client,
    provider_base: &reqwest::Url,
    value: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, &'static str), &'static str> {
    let parsed = reqwest::Url::parse(value).map_err(|_| "供应商结果地址无效")?;
    if !same_origin(provider_base, &parsed)
        || !matches!(parsed.scheme(), "https" | "http")
        || parsed.query().is_some()
        || parsed.fragment().is_some()
        || parsed.username() != ""
        || parsed.password().is_some()
    {
        return Err("供应商结果来源不在允许范围");
    }
    if parsed.scheme() == "http" && !is_loopback_host(parsed.host_str().unwrap_or_default()) {
        return Err("供应商结果地址不安全");
    }
    let response = client
        .get(parsed)
        .send()
        .await
        .map_err(|_| "供应商结果读取中断")?;
    if !response.status().is_success() {
        return Err("供应商结果读取失败");
    }
    if response
        .content_length()
        .is_some_and(|size| size > max_bytes as u64)
    {
        return Err("供应商结果大小无效");
    }
    let mime = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|v| {
            if v.starts_with("image/jpeg") {
                "image/jpeg"
            } else if v.starts_with("image/webp") {
                "image/webp"
            } else {
                "image/png"
            }
        })
        .unwrap_or("image/png");
    let mut bytes = Vec::new();
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| "供应商结果读取中断")?;
        append_bounded_chunk(&mut bytes, &chunk, max_bytes)?;
    }
    if bytes.is_empty() {
        return Err("供应商结果大小无效");
    }
    Ok((bytes, mime))
}

/// Return true when two URLs have the same network origin.  Result URLs are
/// intentionally limited to the configured provider origin; provider-signed
/// CDN URLs need an explicit provider configuration instead of widening this
/// check at the IPC boundary.
fn same_origin(left: &reqwest::Url, right: &reqwest::Url) -> bool {
    left.scheme().eq_ignore_ascii_case(right.scheme())
        && left
            .host_str()
            .zip(right.host_str())
            .is_some_and(|(a, b)| a.eq_ignore_ascii_case(b))
        && left.port_or_known_default() == right.port_or_known_default()
}

fn is_loopback_host(host: &str) -> bool {
    normalized_host(host)
        .parse::<IpAddr>()
        .map(|address| address.is_loopback())
        .unwrap_or_else(|_| normalized_host(host).eq_ignore_ascii_case("localhost"))
}

fn normalized_host(host: &str) -> &str {
    host.trim_end_matches('.')
        .strip_prefix('[')
        .and_then(|value| value.strip_suffix(']'))
        .unwrap_or(host.trim_end_matches('.'))
}

/// DNS pinning only accepts globally routable addresses for remote HTTPS
/// origins.  This covers RFC1918, link-local, documentation, benchmark,
/// multicast, carrier-grade NAT, and cloud metadata address ranges.
fn is_public_ip(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(value) => is_public_ipv4(value),
        IpAddr::V6(value) => is_public_ipv6(value),
    }
}

fn is_public_ipv4(value: Ipv4Addr) -> bool {
    let [a, b, c, d] = value.octets();
    let private_or_reserved = a == 0
        || a == 10
        || a == 127
        || (a == 100 && (64..=127).contains(&b))
        || (a == 169 && b == 254)
        || (a == 172 && (16..=31).contains(&b))
        || (a == 192 && b == 0 && c == 0)
        || (a == 192 && b == 0 && c == 2)
        || (a == 192 && b == 88 && c == 99)
        || (a == 192 && b == 168)
        || (a == 198 && b == 18)
        || (a == 198 && b == 19)
        || (a == 198 && b == 51 && c == 100)
        || (a == 203 && b == 0 && c == 113)
        || a >= 224;
    !private_or_reserved && !(a == 169 && b == 254 && c == 169 && d == 254)
}

fn is_public_ipv6(value: Ipv6Addr) -> bool {
    if let Some(mapped) = value.to_ipv4() {
        return is_public_ipv4(mapped);
    }
    let segments = value.segments();
    let documentation = segments[0] == 0x2001 && segments[1] == 0x0db8;
    !value.is_loopback()
        && !value.is_unspecified()
        && !value.is_unique_local()
        && !value.is_unicast_link_local()
        && segments[0] & 0xff00 != 0xff00
        && !documentation
}

fn accepts_provider_answer(address: IpAddr, local: bool, proxy_dns: bool) -> bool {
    if local {
        return address.is_loopback();
    }
    // Some local proxies synthesize this benchmark range for DNS names.
    // Only a named proxy route may use it, and the proxy receives the hostname.
    is_public_ip(address)
        || (proxy_dns
            && matches!(address, IpAddr::V4(ip) if matches!(ip.octets(), [198, 18 | 19, _, _])))
}

/// Validate the configured origin before selecting a transport. Direct traffic is
/// pinned to the checked IP. An explicitly selected CONNECT proxy resolves the
/// same origin itself; TLS verification and the redirect ban still apply.
async fn pinned_download_client(url: &reqwest::Url) -> Result<Client, &'static str> {
    validated_provider_client(url, None).await
}

async fn validated_provider_client(
    url: &reqwest::Url,
    proxy: Option<OutboundProxy>,
) -> Result<Client, &'static str> {
    let host = url.host_str().ok_or("供应商地址缺少主机名")?;
    let lookup_host = normalized_host(host);
    let port = url.port_or_known_default().ok_or("供应商地址缺少端口")?;
    let local = is_loopback_host(host);
    if url.scheme() == "http" && !local {
        return Err("供应商结果地址不安全");
    }
    if url.scheme() != "https" && url.scheme() != "http" {
        return Err("供应商地址协议不安全");
    }
    let proxy_resolves_host = proxy.as_ref().is_some_and(|route| route.remote_dns);
    let (addresses, proxy_dns) = match lookup_host.parse::<IpAddr>() {
        Ok(address) => (vec![SocketAddr::new(address, port)], false),
        Err(_) => (
            tokio::net::lookup_host((host, port))
                .await
                .map_err(|_| "供应商地址解析失败")?
                .collect(),
            proxy_resolves_host,
        ),
    };
    if addresses.is_empty() {
        return Err("供应商地址解析失败");
    }
    let mut selected = None;
    for address in addresses {
        if !accepts_provider_answer(address.ip(), local, proxy_dns) {
            return Err("供应商地址解析到了受限网络");
        }
        selected.get_or_insert(address);
    }
    let target = selected.ok_or("供应商地址解析失败")?;
    let mut client = Client::builder()
        .connect_timeout(PROVIDER_CONNECT_TIMEOUT)
        .timeout(PROVIDER_REQUEST_TIMEOUT)
        .redirect(reqwest::redirect::Policy::none())
        .no_proxy();
    if !proxy_resolves_host {
        client = client.resolve(host, target);
    }
    if let Some(proxy) = proxy {
        client = client.proxy(proxy.transport);
    }
    client.build().map_err(|_| "io: 原生任务网络客户端不可用")
}

fn append_bounded_chunk(
    bytes: &mut Vec<u8>,
    chunk: &[u8],
    max_bytes: usize,
) -> Result<(), &'static str> {
    if bytes.len().saturating_add(chunk.len()) > max_bytes {
        return Err("供应商结果大小无效");
    }
    bytes.extend_from_slice(chunk);
    Ok(())
}

fn validate_request(value: &TaskHostRequest) -> Result<(), String> {
    if value.image_edit_required == Some(true)
        && (value.kind.as_deref() == Some("text") || value.attachments.is_empty())
    {
        return Err("invalid: imageEditRequired requires image edit".into());
    }
    if let Some(id) = &value.mask_asset_id {
        validate_id(id, "maskAssetId")?;
        if value.kind.as_deref() == Some("text") || value.attachments.is_empty() {
            return Err("invalid: mask requires image edit".into());
        }
    }
    if value
        .concurrency_limit
        .is_some_and(|limit| !(1..=256).contains(&limit))
    {
        return Err("invalid: concurrencyLimit".into());
    }
    if !matches!(
        value.kind.as_deref(),
        None | Some("image" | "text" | "video" | "audio")
    ) {
        return Err("invalid: kind".into());
    }
    media::validate(value)?;
    if value.kind.as_deref() == Some("text")
        && (value.output_indices.len() != 1
            || !value.attachments.is_empty()
            || value.size.is_some())
    {
        return Err("invalid: text request must have one output and no image parameters".into());
    }
    validate_id(&value.task_id, "taskId")?;
    validate_id(&value.idempotency_key, "idempotencyKey")?;
    if value.prompt.is_empty() || value.prompt.chars().count() > MAX_PROMPT {
        return Err("invalid: prompt".into());
    }
    if value.model.is_empty() || value.model.chars().count() > MAX_MODEL {
        return Err("invalid: model".into());
    }
    // Keep this contract aligned with twelveAiTaskProtocol.ts until durable native receipts exist.
    if value.comfy_workflow.is_some() {
        comfy::validate(value)?;
    } else if value.kind.as_deref() != Some("text")
        && [
            "gemini-3.1-flash-image-preview",
            "gemini-3-pro-image-preview",
            "gemini-2.5-flash-image",
            "gpt-image-2",
            "gpt-image-2.5-sunburst",
            "gpt-image-2.5-flare",
        ]
        .contains(&value.model.as_str())
        && reqwest::Url::parse(&value.base_url).is_ok_and(|url| {
            url.scheme() == "https"
                && matches!(url.host_str(), Some("cdn.12ai.org" | "api.12ai.org"))
                && url.port().is_none()
                && url.username().is_empty()
                && url.password().is_none()
                && url.query().is_none()
                && url.fragment().is_none()
                && matches!(url.path(), "/" | "/v1" | "/v1/")
        })
    {
        return Err("unsupported: 12AI 异步图片缺少可持久受理回执，已暂停原生生成".into());
    }
    let needs_key = validate_provider_options(
        &value.base_url,
        value.protocol.as_deref(),
        value.auth_mode.as_deref(),
    )?;
    if value.comfy_workflow.is_none()
        && value.kind.as_deref() != Some("text")
        && (provider::Protocol::parse(value.protocol.as_deref())? != provider::Protocol::Chat
            || !needs_key)
    {
        return Err("invalid: image request requires OpenAI image protocol and an API key".into());
    }
    if (needs_key && value.credential_ref.is_empty())
        || value.credential_ref.chars().count() > MAX_ID
    {
        return Err("invalid: credentialRef".into());
    }
    if value.output_indices.is_empty()
        || value.output_indices.len()
            > if value.comfy_workflow.is_some() {
                16
            } else {
                MAX_OUTPUTS
            }
        || {
            let mut s = value.output_indices.clone();
            s.sort_unstable();
            s.dedup();
            s.len() != value.output_indices.len()
        }
    {
        return Err("invalid: outputIndices".into());
    }
    if value.model.eq_ignore_ascii_case("dall-e-3") && value.output_indices.len() != 1 {
        return Err("invalid: outputIndices".into());
    }
    if value.attachments.len() > 10 {
        return Err("invalid: attachments".into());
    }
    for item in &value.attachments {
        if item.asset_id.is_empty()
            || item.asset_id.chars().count() > MAX_ID
            || item.name.is_empty()
            || item.name.chars().count() > MAX_ATTACHMENT_NAME
            || item.name.contains(['\\', '/', '\0'])
        {
            return Err("invalid: attachment".into());
        }
    }
    if let Some(name) = &value.provider_name {
        if name.chars().count() > 80 {
            return Err("invalid: providerName".into());
        }
    }
    if let Some(hash) = &value.prompt_hash {
        if hash.chars().count() > 200 {
            return Err("invalid: promptHash".into());
        }
    }
    if let Some(size) = &value.size {
        if !valid_image_size(size) {
            return Err("invalid: size".into());
        }
    }
    Ok(())
}
/// Provider size labels are WIDTHxHEIGHT pixel dimensions resolved by the
/// frontend; the host only verifies the shape before forwarding the value.
fn valid_image_size(value: &str) -> bool {
    let Some((width, height)) = value.split_once('x') else {
        return false;
    };
    let in_range = |part: &str| -> bool {
        match part.parse::<u32>() {
            Ok(edge) => (256..=4096).contains(&edge),
            Err(_) => false,
        }
    };
    in_range(width) && in_range(height)
}

fn validate_id(value: &str, field: &str) -> Result<(), String> {
    if value.is_empty()
        || value.chars().count() > MAX_ID
        || !value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "_-.:".contains(c))
    {
        Err(format!("invalid: {field}"))
    } else {
        Ok(())
    }
}
fn validate_record(record: &JobRecord) -> Result<(), String> {
    for output in &record.outputs {
        if let Some(text) = &output.text {
            if text.len() > text::MAX_TEXT_BYTES
                || output.asset_id.is_some()
                || (output.status == "succeeded" && text.trim().is_empty())
            {
                return Err("corrupt: 原生文本结果无效".into());
            }
        }
    }
    validate_id(&record.task_id, "taskId")?;
    validate_id(&record.idempotency_key, "idempotencyKey")?;
    if !matches!(
        record.status.as_str(),
        "submitted" | "succeeded" | "failed" | "unknown"
    ) {
        return Err("corrupt: 原生任务状态无效".into());
    }
    if record.output_indices.is_empty() || record.output_indices.len() > 16 {
        return Err("corrupt: 原生任务输出无效".into());
    }
    if record.updated_at == 0 {
        return Err("corrupt: 原生任务时间无效".into());
    }
    Ok(())
}
fn connection_capacity_key(value: &TaskHostRequest) -> String {
    if value.auth_mode.as_deref() != Some("none") {
        return value.credential_ref.clone();
    }
    // Different keyless daemons must not share the empty credential ID.
    // Chat-compatible aliases of the same daemon still share its capacity.
    let base =
        reqwest::Url::parse(&value.base_url).expect("request validated before capacity lookup");
    format!("local:{}", base.as_str().trim_end_matches('/'))
}

fn fingerprint(value: &TaskHostRequest) -> Result<String, String> {
    // Keep the exact serialization of legacy image identities; explicit image
    // is equivalent to an omitted kind, while text gets a distinct fingerprint.
    let mut normalized = value.clone();
    if normalized.mask_asset_id.is_some() {
        normalized.image_edit_required = Some(true);
    }
    if normalized.kind.as_deref() == Some("image") {
        normalized.kind = None;
    }
    let raw = serde_json::to_vec(&normalized).map_err(|_| "invalid: request".to_string())?;
    Ok(format!("{:x}", Sha256::digest(raw)))
}
fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(u64::MAX as u128) as u64
}
pub(crate) fn rfc3339_now() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let days = seconds / 86_400;
    let day_seconds = seconds % 86_400;
    let (year, month, day) = civil_from_days(days as i64);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        day_seconds / 3600,
        (day_seconds % 3600) / 60,
        day_seconds % 60
    )
}
fn civil_from_days(days: i64) -> (i32, u32, u32) {
    let z = days + 719_468;
    let era = (if z >= 0 { z } else { z - 146_096 }) / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    (y as i32 + if m <= 2 { 1 } else { 0 }, m as u32, d as u32)
}

fn credential(provider_id: &str) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        let entry = keyring::Entry::new("com.kkstudio.provider", provider_id)
            .map_err(|_| "credential unavailable")?;
        return match entry.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err("credential unavailable".into()),
        };
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = provider_id;
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    pub(super) fn fail_at(_stage: &str) -> Result<(), String> {
        Ok(())
    }
    fn request(task: &str) -> TaskHostRequest {
        TaskHostRequest {
            comfy_workflow: None,
            image_edit_required: None,
            mask_asset_id: None,
            task_id: task.into(),
            idempotency_key: "idem-1".into(),
            base_url: "http://127.0.0.1:1234/v1".into(),
            credential_ref: "test".into(),
            protocol: None,
            auth_mode: None,
            model: "demo".into(),
            prompt: "hello".into(),
            output_indices: vec![0],
            attachments: vec![],
            provider_name: None,
            prompt_hash: None,
            size: None,
            kind: None,
            media: None,
            concurrency_limit: None,
        }
    }
    #[test]
    fn media_requests_validate_without_losing_parameters() {
        for (kind, model, media) in [
            (
                "video",
                "veo-3.1-generate-preview",
                json!({"kind":"video","duration":6,"aspectRatio":"16:9","resolution":"1080p","audio":false}),
            ),
            (
                "audio",
                "tts-1",
                json!({"kind":"audio","voice":"alloy","format":"mp3","speed":1.25}),
            ),
        ] {
            let mut value = serde_json::to_value(request("media-contract")).unwrap();
            value["kind"] = json!(kind);
            value["baseUrl"] = json!("https://api.12ai.org/v1");
            value["model"] = json!(model);
            value["media"] = media.clone();
            let parsed: TaskHostRequest = serde_json::from_value(value).unwrap();
            assert!(validate_request(&parsed).is_ok(), "{kind} rejected");
            assert_eq!(serde_json::to_value(parsed).unwrap()["media"], media);
        }
    }
    #[test]
    fn media_parameters_are_strict_and_cannot_leak_into_images() {
        let mut value = serde_json::to_value(request("strict-media")).unwrap();
        value["media"] = json!({"kind":"audio","voice":"alloy","format":"mp3","speed":1});
        let parsed: TaskHostRequest = serde_json::from_value(value.clone()).unwrap();
        assert!(validate_request(&parsed).is_err());
        value["kind"] = json!("audio");
        value["media"]["unknown"] = json!(true);
        assert!(serde_json::from_value::<TaskHostRequest>(value).is_err());
    }
    #[test]
    fn video_receipts_are_validated_before_recovery_or_mutation() {
        let value = json!({"taskId":"receipt","idempotencyKey":"idem","outputIndices":[0],"outputs":[{"index":0,"status":"submitted"}],"assetIds":[],"status":"submitted","updatedAt":1,"fingerprint":"a".repeat(64),"videoReceipt":{"endpoint":"https://evil.test/v1","model":"veo-3.1-generate-preview","credentialRef":"fixture","slots":[{"index":0,"acceptance":"accepted","jobId":"job-original"}]}});
        assert!(validate_journal_bytes(&serde_json::to_vec(&value).unwrap()).is_err());
    }
    #[test]
    fn media_rejects_unsupported_references_before_submission() {
        let mut value = serde_json::to_value(request("reference-contract")).unwrap();
        value["kind"] = json!("video");
        value["baseUrl"] = json!("https://api.12ai.org/v1");
        value["model"] = json!("veo-3.1-generate-preview");
        value["media"] =
            json!({"kind":"video","duration":8,"aspectRatio":"9:16","resolution":"720p"});
        value["attachments"] = json!([{"assetId":"asset-reference","name":"ref.png","mime":"image/png","role":"Mask"}]);
        assert!(validate_request(&serde_json::from_value(value.clone()).unwrap()).is_err());
        value["attachments"][0]["role"] = json!("主体");
        assert!(validate_request(&serde_json::from_value(value.clone()).unwrap()).is_ok());
        value["attachments"][0]["referenceFrame"] = json!("first");
        assert!(validate_request(&serde_json::from_value(value).unwrap()).is_err());
    }
    #[test]
    fn comfy_workflow_accepts_only_local_bound_image_tasks() {
        let mut value = serde_json::to_value(request("comfy-validation")).unwrap();
        value["baseUrl"] = json!("http://127.0.0.1:8188");
        value["authMode"] = json!("none");
        value["credentialRef"] = json!("");
        value["comfyWorkflow"] = json!({
            "nodes": {"source":{"class_type":"EmptyLatentImage","inputs":{"width":512,"height":512,"batch_size":1}},"save":{"class_type":"SaveImage","inputs":{"images":["source",0]}}},
            "outputNodeIds":["save"]
        });
        let parsed: TaskHostRequest = serde_json::from_value(value.clone()).unwrap();
        assert!(validate_request(&parsed).is_ok());
        for endpoint in ["https://remote.test", "http://127.0.0.1:8188/private"] {
            value["baseUrl"] = json!(endpoint);
            assert!(validate_request(&serde_json::from_value(value.clone()).unwrap()).is_err());
        }
        value["baseUrl"] = json!("http://127.0.0.1:8188");
        value["comfyWorkflow"]["outputNodeIds"] = json!(["missing"]);
        assert!(validate_request(&serde_json::from_value(value).unwrap()).is_err());
    }
    #[test]
    fn twelve_ai_async_image_contract_cannot_enter_native_images_endpoint() {
        for model in [
            "gemini-3.1-flash-image-preview",
            "gemini-3-pro-image-preview",
            "gemini-2.5-flash-image",
            "gpt-image-2",
            "gpt-image-2.5-sunburst",
            "gpt-image-2.5-flare",
        ] {
            for base in [
                "https://api.12ai.org",
                "https://cdn.12ai.org/v1",
                "https://api.12ai.org/v1/",
            ] {
                let mut value = request("blocked-async");
                value.base_url = base.into();
                value.model = model.into();
                assert!(
                    validate_request(&value)
                        .unwrap_err()
                        .starts_with("unsupported:"),
                    "accepted {base} {model}"
                );
            }
        }
        for (base, model) in [
            ("https://api.12ai.org/v1", "gpt-image-1"),
            ("https://images.example/v1", "gpt-image-2.5-flare"),
            ("https://api.12ai.org/v1/custom", "gpt-image-2.5-flare"),
        ] {
            let mut value = request("compatible-image");
            value.base_url = base.into();
            value.model = model.into();
            validate_request(&value).unwrap();
        }
    }
    #[tokio::test]
    async fn twelve_ai_async_submit_creates_no_native_journal() {
        let fixture = crate::native_root_authority::tests::Fixture::new();
        let owner = fixture.owner();
        let mut value = request("blocked-async");
        value.base_url = "https://api.12ai.org/v1".into();
        value.model = "gpt-image-2.5-flare".into();
        assert!(Arc::clone(&owner.task_host)
            .submit(value)
            .await
            .unwrap_err()
            .starts_with("unsupported:"));
        assert!(!owner.task_host.path("blocked-async").exists());
        assert!(owner.task_host.jobs.lock().unwrap().is_empty());
    }

    #[test]
    fn future_snapshot_blocks_late_journal_write() {
        let fixture = crate::native_root_authority::tests::Fixture::new();
        let paths = fixture.paths();
        let owner = fixture.owner();
        let host = &owner.task_host;
        let mut record: JournalRecord = serde_json::from_value(json!({"taskId":"pending","idempotencyKey":"pending-idem","outputIndices":[0],"status":"submitted","assetIds":[],"outputs":[{"index":0,"status":"submitted"}],"updatedAt":1,"fingerprint":"a".repeat(64)})).unwrap();
        host.write_one(&record).unwrap();
        let before = fs::read(host.path("pending")).unwrap();
        let future = json!({"version":99,"revision":1,"projects":[],"activeProjectId":null});
        fs::write(
            paths.creation.with_extension("json.bak"),
            serde_json::to_vec(&future).unwrap(),
        )
        .unwrap();
        record.record.status = "unknown".into();
        assert!(host
            .write_one(&record)
            .unwrap_err()
            .starts_with("unsupported:"));
        assert_eq!(fs::read(host.path("pending")).unwrap(), before);
    }
    #[test]
    fn owned_authority_asset_transaction_is_usable_by_taskhost() {
        let fixture = crate::native_root_authority::tests::Fixture::new();
        let owner = fixture.owner();
        let host = Arc::clone(&owner.task_host);
        let bytes = b"isolated TaskHost archive fixture";
        let metadata = image_output_metadata(&request("owned-archive"), bytes, "image/png", &None);
        let archived = host.assets.store(STANDARD.encode(bytes), metadata).unwrap();
        let read = owner
            .assets
            .read(archived["assetId"].as_str().unwrap())
            .unwrap()
            .unwrap();
        assert_eq!(STANDARD.decode(read.data_base64).unwrap(), bytes);
        let record: JournalRecord = serde_json::from_value(json!({"taskId":"owned-archive","idempotencyKey":"owned-idem","outputIndices":[0],"status":"submitted","assetIds":[],"outputs":[{"index":0,"status":"submitted"}],"updatedAt":1,"fingerprint":"a".repeat(64)})).unwrap();
        host.write_one(&record).unwrap();
        host.persist_output(
            "owned-archive",
            &"a".repeat(64),
            0,
            archived["assetId"].as_str().unwrap(),
        )
        .unwrap();
        assert_eq!(
            host.get("owned-archive").unwrap().unwrap().outputs[0]
                .asset_id
                .as_deref(),
            archived["assetId"].as_str()
        );
        assert!(AssetRepository::new(fixture.0.join("assets"))
            .list()
            .is_err());
    }
    #[test]
    fn image_output_without_optional_receipt_metadata_can_be_archived() {
        let mut input = request("image-task");
        let metadata = image_output_metadata(&input, b"image bytes", "image/png", &None);
        assert!(crate::asset_storage::validation::metadata(&metadata).is_ok());
        assert!(metadata.get("promptHash").is_none());
        assert!(metadata["provenance"].get("providerRequestId").is_none());
        input.prompt_hash = Some("hash".into());
        let metadata =
            image_output_metadata(&input, b"image bytes", "image/png", &Some("receipt".into()));
        assert!(crate::asset_storage::validation::metadata(&metadata).is_ok());
        assert_eq!(metadata["promptHash"], "hash");
        assert_eq!(metadata["provenance"]["providerRequestId"], "receipt");
    }
    #[test]
    fn composition_role_is_independently_fingerprinted_and_durable() {
        let ordinary = request("edit-required");
        let mut value = serde_json::to_value(&ordinary).unwrap();
        value["imageEditRequired"] = json!(true);
        value["attachments"] = json!([{"assetId":"asset-original","name":"原图"}]);
        let required: TaskHostRequest = serde_json::from_value(value.clone()).unwrap();
        value["imageEditRequired"] = json!(false);
        let whole: TaskHostRequest = serde_json::from_value(value).unwrap();
        assert_ne!(
            fingerprint(&required).unwrap(),
            fingerprint(&whole).unwrap()
        );
        assert_eq!(
            serde_json::to_value(&required).unwrap()["imageEditRequired"],
            true
        );
        let path = root();
        let host = TaskHost::new(
            path.clone(),
            Arc::new(AssetRepository::new(path.join("assets"))),
        )
        .unwrap();
        let journal: JournalRecord = serde_json::from_value(json!({
            "taskId":"edit-required", "idempotencyKey":"idem-1", "outputIndices":[0],
            "status":"succeeded", "assetIds":["asset-result"], "outputs":[{"index":0,"status":"succeeded","assetId":"asset-result"}],
            "updatedAt":42, "imageEditRequired":true, "fingerprint":fingerprint(&required).unwrap()
        })).unwrap();
        host.write_one_unlocked(&journal).unwrap();
        drop(host);
        let reopened = TaskHost::new(
            path.clone(),
            Arc::new(AssetRepository::new(path.join("assets"))),
        )
        .unwrap();
        assert_eq!(
            serde_json::to_value(reopened.list().unwrap()).unwrap()[0]["imageEditRequired"],
            true
        );
        drop(reopened);
        fs::remove_dir_all(path).unwrap();
    }
    #[test]
    fn text_request_roundtrip_and_image_parameters_are_rejected() {
        let mut value = serde_json::to_value(request("text-task")).unwrap();
        value["kind"] = json!("text");
        let text: TaskHostRequest = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(serde_json::to_value(&text).unwrap()["kind"], "text");
        assert!(validate_request(&text).is_ok());
        value["size"] = json!("1024x1024");
        assert!(validate_request(&serde_json::from_value(value).unwrap()).is_err());
    }

    #[test]
    fn mask_is_optional_fingerprinted_and_requires_an_image_original() {
        let original = request("mask-task");
        let value = serde_json::to_value(&original).unwrap();
        assert!(value.get("maskAssetId").is_none());
        let mut masked: TaskHostRequest = serde_json::from_value(value.clone()).unwrap();
        masked.mask_asset_id = Some("asset-aaaaaaaaaaaaaaaaaaaaaaaa".into());
        assert!(validate_request(&masked).is_err());
        let mut with_original = value;
        with_original["attachments"] =
            json!([{"assetId":"asset-bbbbbbbbbbbbbbbbbbbbbbbb","name":"original.png"}]);
        masked = serde_json::from_value(with_original).unwrap();
        let without_mask = fingerprint(&masked).unwrap();
        masked.mask_asset_id = Some("asset-aaaaaaaaaaaaaaaaaaaaaaaa".into());
        assert!(validate_request(&masked).is_ok());
        assert_ne!(without_mask, fingerprint(&masked).unwrap());
        masked.kind = Some("text".into());
        assert!(validate_request(&masked).is_err());
        masked.kind = None;
        masked.mask_asset_id = Some("../outside".into());
        assert!(validate_request(&masked).is_err());
    }

    #[test]
    fn text_output_roundtrip_preserves_generated_content() {
        let output: JobOutput = serde_json::from_value(json!({
            "index": 0, "status": "succeeded", "text": "真实文本输出"
        }))
        .unwrap();
        assert_eq!(
            serde_json::to_value(output).unwrap()["text"],
            "真实文本输出"
        );
    }
    #[test]
    fn text_capacity_rejects_before_journaling_and_validates_limits() {
        let root = root();
        let assets = Arc::new(AssetRepository::new(root.join("assets")));
        let host = Arc::new(TaskHost::new(root.join("jobs"), assets).unwrap());
        let mut pending = request("native-capacity");
        pending.kind = Some("text".into());
        pending.concurrency_limit = Some(1);
        host.jobs.lock().unwrap().insert(
            "other".into(),
            JobControl {
                cancelled: Arc::new(AtomicBool::new(false)),
                wake: Arc::new(Notify::new()),
                capacity_key: connection_capacity_key(&pending),
            },
        );
        let result = tauri::async_runtime::block_on(Arc::clone(&host).submit(pending.clone()));
        assert!(result.unwrap_err().starts_with("capacity:"));
        assert!(host.get(&pending.task_id).unwrap().is_none());
        pending.concurrency_limit = Some(0);
        assert!(validate_request(&pending).is_err());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn image_capacity_rejects_with_live_native_jobs() {
        let root = root();
        let assets = Arc::new(AssetRepository::new(root.join("assets")));
        let host = Arc::new(TaskHost::new(root.join("jobs"), assets).unwrap());
        let mut pending = request("native-image-capacity");
        pending.kind = Some("image".into());
        pending.concurrency_limit = Some(1);
        host.jobs.lock().unwrap().insert(
            "other".into(),
            JobControl {
                cancelled: Arc::new(AtomicBool::new(false)),
                wake: Arc::new(Notify::new()),
                capacity_key: connection_capacity_key(&pending),
            },
        );
        let result = tauri::async_runtime::block_on(Arc::clone(&host).submit(pending.clone()));
        assert!(result.unwrap_err().starts_with("capacity:"));
        assert!(host.get(&pending.task_id).unwrap().is_none());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn omitted_text_fields_preserve_image_identity() {
        let original = request("legacy-image");
        let original_json = serde_json::to_value(&original).unwrap();
        assert!(original_json.get("kind").is_none());
        assert!(original_json.get("concurrencyLimit").is_none());
        assert!(original_json.get("protocol").is_none());
        assert!(original_json.get("authMode").is_none());
        let mut explicit = original.clone();
        explicit.kind = Some("image".into());
        assert_eq!(
            fingerprint(&original).unwrap(),
            fingerprint(&explicit).unwrap()
        );
    }

    #[test]
    fn keyless_text_is_valid_but_images_and_remote_none_are_rejected() {
        let mut value = request("local-protocol");
        value.kind = Some("text".into());
        value.protocol = Some("ollama".into());
        value.auth_mode = Some("none".into());
        value.credential_ref.clear();
        assert!(validate_request(&value).is_ok());
        let mut other = value.clone();
        other.base_url = "http://127.0.0.1:2345/v1".into();
        assert_ne!(
            connection_capacity_key(&value),
            connection_capacity_key(&other)
        );
        other.protocol = Some("openai-chat".into());
        assert_eq!(
            connection_capacity_key(&other),
            connection_capacity_key(&{
                let mut alias = other.clone();
                alias.protocol = Some("ollama".into());
                alias
            })
        );
        value.kind = None;
        assert!(validate_request(&value).is_err());
        value.kind = Some("text".into());
        value.base_url = "https://provider.test/v1".into();
        assert!(validate_request(&value).is_err());
    }

    #[test]
    fn protocol_and_auth_are_fingerprinted_and_legacy_defaults_are_omitted() {
        let legacy = request("protocol-fingerprint");
        let mut changed = legacy.clone();
        changed.kind = Some("text".into());
        let chat_fingerprint = fingerprint(&changed).unwrap();
        changed.protocol = Some("openai-responses".into());
        assert_ne!(chat_fingerprint, fingerprint(&changed).unwrap());
        changed.auth_mode = Some("none".into());
        let metadata = serde_json::to_value(&changed).unwrap();
        assert_eq!(metadata["protocol"], "openai-responses");
        assert_eq!(metadata["authMode"], "none");
        let mut old_json = serde_json::to_value(&legacy).unwrap();
        old_json.as_object_mut().unwrap().remove("protocol");
        old_json.as_object_mut().unwrap().remove("authMode");
        let restored: TaskHostRequest = serde_json::from_value(old_json).unwrap();
        assert_eq!(
            fingerprint(&legacy).unwrap(),
            fingerprint(&restored).unwrap()
        );
    }

    #[test]
    fn upstream_error_detail_preserves_provider_message() {
        assert_eq!(
            upstream_error_detail(br#"{"error":{"message":"Selected model is at capacity"}}"#,)
                .as_deref(),
            Some("Selected model is at capacity")
        );
        assert_eq!(upstream_error_detail(br#"{}"#), None);
        assert_eq!(upstream_error_detail(b"not json"), None);
        assert_eq!(
            upstream_error_detail(br#"{"error":{"message":"   "}}"#),
            None
        );
        assert_eq!(
            upstream_error_detail(r#"{"error":{"message":"一二三"}}"#.as_bytes()).as_deref(),
            Some("一二三")
        );
        let long = "x".repeat(600);
        let detail =
            upstream_error_detail(format!(r#"{{"error":{{"message":"{}"}}}}"#, long).as_bytes())
                .unwrap();
        assert_eq!(detail.chars().count(), 400);
    }
    #[test]
    fn only_proxied_names_accept_proxy_dns_placeholders() {
        let answer = "198.18.0.200".parse().unwrap();
        assert!(accepts_provider_answer(answer, false, true));
        assert!(!accepts_provider_answer(answer, false, false));
        assert!(!accepts_provider_answer(answer, true, true));
        for restricted in ["127.0.0.1", "10.0.0.2", "169.254.169.254", "::1"] {
            assert!(!accepts_provider_answer(
                restricted.parse().unwrap(),
                false,
                true
            ));
        }
    }

    pub(super) fn root() -> PathBuf {
        let path = std::env::temp_dir().join(format!(
            "kk-task-host-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ));
        fs::create_dir_all(&path).unwrap();
        path
    }
    #[test]
    fn validation_rejects_url_credentials_and_duplicate_indices() {
        let mut r = request("a");
        r.base_url = "https://x.test?a=1".into();
        assert!(validate_request(&r).is_err());
        r.base_url = "https://x.test".into();
        r.output_indices = vec![1, 1];
        assert!(validate_request(&r).is_err());
        r.output_indices = vec![0];
        r.base_url = "http://provider.test/v1".into();
        assert!(validate_request(&r).is_err());
        r.base_url = "http://127.0.0.1:1234/v1".into();
        assert!(validate_request(&r).is_ok());
        r.base_url = "http://[::1]:1234/v1".into();
        assert!(validate_request(&r).is_ok());
    }

    #[test]
    fn image_size_validation_matches_pixel_shape() {
        assert!(valid_image_size("1024x1024"));
        assert!(valid_image_size("2048x1152"));
        assert!(!valid_image_size("1024"));
        assert!(!valid_image_size("100x1024"));
        assert!(!valid_image_size("1024x99999"));
        assert!(!valid_image_size("abcx1024"));
        let mut r = request("size-ok");
        r.size = Some("1024x1024".into());
        assert!(validate_request(&r).is_ok());
        r.size = Some("16x16".into());
        assert!(validate_request(&r).is_err());
    }

    #[test]
    fn result_urls_are_limited_to_provider_origin() {
        let provider = reqwest::Url::parse("https://provider.test/v1").unwrap();
        assert!(same_origin(
            &provider,
            &reqwest::Url::parse("https://provider.test/results/1").unwrap()
        ));
        assert!(!same_origin(
            &provider,
            &reqwest::Url::parse("https://cdn.provider.test/results/1").unwrap()
        ));
        assert!(!same_origin(
            &provider,
            &reqwest::Url::parse("http://provider.test/results/1").unwrap()
        ));
    }

    #[test]
    fn dns_pinning_rejects_non_public_addresses() {
        assert!(!is_public_ip("10.0.0.1".parse().unwrap()));
        assert!(!is_public_ip("169.254.169.254".parse().unwrap()));
        assert!(!is_public_ip("192.168.1.10".parse().unwrap()));
        assert!(!is_public_ip("127.0.0.1".parse().unwrap()));
        assert!(!is_public_ip("::1".parse().unwrap()));
        assert!(!is_public_ip("fc00::1".parse().unwrap()));
        assert!(is_public_ip("8.8.8.8".parse().unwrap()));
        assert!(is_public_ip("2001:4860:4860::8888".parse().unwrap()));
        assert!(is_loopback_host("[::1]"));
        assert_eq!(normalized_host("[2001:db8::1]"), "2001:db8::1");
    }
    #[test]
    fn malformed_journal_fails_closed() {
        let path = root();
        fs::write(path.join("bad.json"), b"nope").unwrap();
        let assets = Arc::new(AssetRepository::new(path.join("assets")));
        assert!(TaskHost::new(path.clone(), assets).is_err());
        let _ = fs::remove_dir_all(path);
    }
    #[test]
    fn submitted_journal_reopens_as_unknown() {
        let path = root();
        let rec = JobRecord {
            image_edit_required: None,
            task_id: "task".into(),
            idempotency_key: "idem".into(),
            output_indices: vec![0],
            status: "submitted".into(),
            asset_ids: vec![],
            outputs: vec![JobOutput {
                token_usage: None,
                index: 0,
                status: "submitted".into(),
                asset_id: None,
                text: None,
                error: None,
            }],
            failure: None,
            updated_at: 1,
        };
        fs::write(
            path.join("task.json"),
            serde_json::to_vec(&JournalRecord {
                comfy_receipt: None,
                video_receipt: None,
                record: rec,
                fingerprint: "a".repeat(64),
            })
            .unwrap(),
        )
        .unwrap();
        let assets = Arc::new(AssetRepository::new(path.join("assets")));
        let host = TaskHost::new(path.clone(), assets).unwrap();
        let records = host.read("task").unwrap();
        assert_eq!(records[0].status, "unknown");
        let _ = fs::remove_dir_all(path);
    }

    #[test]
    fn per_slot_output_commit_survives_reopen() {
        let path = root();
        let assets = Arc::new(AssetRepository::new(path.join("assets")));
        let host = TaskHost::new(path.clone(), assets).unwrap();
        let req = request("task");
        let fingerprint = fingerprint(&req).unwrap();
        let record = JobRecord {
            image_edit_required: None,
            task_id: req.task_id.clone(),
            idempotency_key: req.idempotency_key.clone(),
            output_indices: req.output_indices.clone(),
            status: "submitted".into(),
            asset_ids: vec![],
            outputs: vec![JobOutput {
                token_usage: None,
                index: 0,
                status: "submitted".into(),
                asset_id: None,
                text: None,
                error: None,
            }],
            failure: None,
            updated_at: now_ms(),
        };
        host.write_one(&JournalRecord {
            comfy_receipt: None,
            video_receipt: None,
            record,
            fingerprint: fingerprint.clone(),
        })
        .unwrap();
        host.persist_output("task", &fingerprint, 0, "asset-1")
            .unwrap();
        let reopened = TaskHost::new(
            path.clone(),
            Arc::new(AssetRepository::new(path.join("assets"))),
        )
        .unwrap();
        let output = &reopened.get("task").unwrap().unwrap().outputs[0];
        assert_eq!(output.status, "succeeded");
        assert_eq!(output.asset_id.as_deref(), Some("asset-1"));
        assert_eq!(
            reopened.get("task").unwrap().unwrap().asset_ids,
            vec!["asset-1"]
        );
        let _ = fs::remove_dir_all(path);
    }

    #[test]
    fn result_download_chunk_accumulator_caps_stream() {
        let mut bytes = Vec::new();
        append_bounded_chunk(&mut bytes, b"1234", 8).unwrap();
        assert_eq!(
            append_bounded_chunk(&mut bytes, b"56789", 8),
            Err("供应商结果大小无效")
        );
        assert_eq!(bytes, b"1234");
    }
}

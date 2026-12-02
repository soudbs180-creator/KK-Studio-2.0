// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod agent_process;
mod agent_runtime;
mod asset_storage;
mod browser_runtime;
mod cli_runtime;
mod comfy_editor_bridge;
mod comfy_runtime;
mod comfy_transport;
mod command_bus;
mod creation_storage;
mod ego_browser;
mod event_bus;
mod inbound_mcp;
mod library_files;
mod local_hardware;
mod local_models;
mod local_media;
mod design_ocr;

fn task_host_media_voice_id(id: &str) -> bool {
    id.len() <= 120
        && id.as_bytes().first().is_some_and(u8::is_ascii_alphanumeric)
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b':' | b'-'))
}
mod code_project;
mod desktop_update;
mod director_pairing;
mod director_stage;
mod minimax_archive;
mod minimax_chat;
mod minimax_commands;
mod minimax_export;
mod minimax_models;
mod minimax_save;
#[cfg(test)]
mod minimax_tests;
mod minimax_workspace;
mod native_activation;
mod native_repository_lock;
mod native_root_authority;
mod presentation_preview;
mod project_package;
mod provider_billing;
mod provider_config;
mod provider_model_requests;
mod provider_transaction;
mod scoped_memory;
mod visual_dna;
mod secret_filter;
mod storage_paths;
mod system_preferences;
mod task_host;
#[cfg(windows)]
mod workbench_instance;

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

// ========== 配置结构 ==========

#[derive(Debug, Serialize, Deserialize, Clone)]
struct AppConfig {
    #[serde(default = "default_provider")]
    provider: String,
    #[serde(default = "default_api_provider")]
    api_provider: String,
    #[serde(default = "default_base_url")]
    base_url: String,
    #[serde(default)]
    api_key: String,
    #[serde(default = "default_model")]
    default_model: String,
    #[serde(default = "default_temperature")]
    temperature: f32,
    #[serde(default = "default_max_tokens")]
    max_tokens: u32,
    #[serde(default = "default_comfyui_url")]
    comfyui_url: String,
    #[serde(default = "default_h3_model")]
    h3_model: String,
}

fn default_provider() -> String {
    "apimart".to_string()
}
fn default_api_provider() -> String {
    "sub2api".to_string()
}
fn default_base_url() -> String {
    "https://api.apimart.ai/v1".to_string()
}
fn default_model() -> String {
    "gpt-4o".to_string()
}
fn default_temperature() -> f32 {
    0.7
}
fn default_max_tokens() -> u32 {
    4096
}
fn default_comfyui_url() -> String {
    "http://127.0.0.1:8188".to_string()
}
fn default_h3_model() -> String {
    "minimax-h3".to_string()
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            provider: default_provider(),
            api_provider: default_api_provider(),
            base_url: default_base_url(),
            api_key: String::new(),
            default_model: default_model(),
            temperature: default_temperature(),
            max_tokens: default_max_tokens(),
            comfyui_url: default_comfyui_url(),
            h3_model: default_h3_model(),
        }
    }
}

// 提供商预设
fn get_provider_base_url(provider: &str) -> String {
    match provider {
        "apimart" => "https://api.apimart.ai/v1".to_string(),
        "12ai" => "https://api.12ai.org/v1".to_string(),
        _ => "https://api.apimart.ai/v1".to_string(),
    }
}

/// Provider response bodies and transport errors may contain URLs, request
/// details, or echoed credentials. Keep the useful HTTP class while exposing
/// only a fixed, user-facing message across the Tauri IPC boundary.
fn safe_provider_error(status: reqwest::StatusCode) -> String {
    let detail = match status.as_u16() {
        401 => "认证失败，请检查 API Key。",
        403 => "没有权限，请检查项目或模型权限。",
        429 => "请求过于频繁，请稍后重试。",
        500..=599 => "供应商暂时不可用，请稍后重试。",
        _ => "供应商拒绝了请求，请检查模型和输入。",
    };
    format!("API 错误 ({})：{}", status.as_u16(), detail)
}

fn safe_provider_request_error() -> String {
    "请求失败：无法连接模型服务，请检查地址和网络。".to_string()
}

// ========== 对话结构 ==========

#[derive(Debug, Serialize, Deserialize, Clone)]
struct Conversation {
    id: String,
    title: String,
    messages: Vec<ChatMessage>,
    created_at: u64,
    updated_at: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct ChatMessage {
    role: String,
    content: String,
}

// ========== 应用状态 ==========

struct AppState {
    library_files_path: PathBuf,
    config: Mutex<AppConfig>,
    config_path: PathBuf,
    conversations_path: PathBuf,
    memory_path: PathBuf,
    legacy_memory_path: Option<PathBuf>,
    creation: Arc<creation_storage::SnapshotRepository>,
    providers: Arc<provider_config::ProviderConfigRepository>,
    assets: Arc<asset_storage::AssetRepository>,
    task_host: Arc<task_host::TaskHost>,
    command_bus: Arc<command_bus::CommandBus>,
    event_bus: Arc<event_bus::EventBus>,
    restored_roots: Mutex<std::collections::HashSet<PathBuf>>,
}

#[derive(Debug, Serialize, Clone)]
struct ComfyUIScanEntry {
    path: String,
    kind: String,
    executable: bool,
}

#[derive(Debug, Serialize, Clone)]
struct ComfyUIModelEntry {
    id: String,
    path: String,
    category: String,
    size: u64,
    mtime_ms: u128,
    duplicate_of: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
struct ComfyUIScanResult {
    schema_version: u32,
    root: String,
    detected: bool,
    entries: Vec<ComfyUIScanEntry>,
    models: Vec<ComfyUIModelEntry>,
    truncated: bool,
    message: String,
}

const MAX_SCAN_ENTRIES: usize = 50_000;
const MAX_SCAN_DEPTH: usize = 12;

fn classify_model_directory(name: &str) -> Option<&'static str> {
    match name.to_ascii_lowercase().as_str() {
        "checkpoints" => Some("checkpoints"),
        "vae" => Some("vae"),
        "loras" => Some("loras"),
        "embeddings" => Some("embeddings"),
        "controlnet" => Some("controlnet"),
        "upscale_models" => Some("upscale_models"),
        "clip" => Some("clip"),
        "unet" => Some("unet"),
        "diffusion_models" => Some("diffusion_models"),
        "hypernetworks" => Some("hypernetworks"),
        "gligen" => Some("gligen"),
        _ => None,
    }
}

fn is_model_file(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|value| value.to_str())
            .map(|value| value.to_ascii_lowercase())
            .as_deref(),
        Some("safetensors" | "ckpt" | "pt" | "pth" | "bin" | "gguf" | "onnx" | "emb")
    )
}

fn file_mtime_ms(metadata: &fs::Metadata) -> u128 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis())
        .unwrap_or(0)
}

fn scan_comfyui_path(root: &Path) -> Result<ComfyUIScanResult, String> {
    if !root.exists() {
        return Err("目录不存在，请选择有效的 ComfyUI 文件夹".to_string());
    }
    if !root.is_dir() {
        return Err("所选路径不是文件夹，请选择 ComfyUI 根目录".to_string());
    }
    let root = root
        .canonicalize()
        .map_err(|_| "无法读取所选目录，请检查权限".to_string())?;
    let mut entries = Vec::new();
    let mut models = Vec::new();
    let mut stack = vec![(root.clone(), 0usize)];
    let mut truncated = false;
    let mut duplicate_keys = std::collections::HashMap::<String, String>::new();

    while let Some((directory, depth)) = stack.pop() {
        if depth > MAX_SCAN_DEPTH || entries.len() + models.len() >= MAX_SCAN_ENTRIES {
            truncated = true;
            break;
        }
        let read_dir = fs::read_dir(&directory)
            .map_err(|_| format!("无法读取目录：{}，请检查权限", directory.display()))?;
        for item in read_dir.flatten() {
            if entries.len() + models.len() >= MAX_SCAN_ENTRIES {
                truncated = true;
                break;
            }
            let path = item.path();
            let metadata = match fs::symlink_metadata(&path) {
                Ok(value) => value,
                Err(_) => continue,
            };
            if metadata.file_type().is_symlink() {
                continue;
            }
            if metadata.is_dir() {
                stack.push((path, depth + 1));
                continue;
            }
            let name = path
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or_default()
                .to_ascii_lowercase();
            let path_string = path.to_string_lossy().to_string();
            if name == "main.py" {
                entries.push(ComfyUIScanEntry {
                    path: path_string.clone(),
                    kind: "python".to_string(),
                    executable: true,
                });
            } else if matches!(
                name.as_str(),
                "run_nvidia_gpu.bat"
                    | "run_cpu.bat"
                    | "run amd gpu.bat"
                    | "run_directml.bat"
                    | "start.bat"
            ) {
                entries.push(ComfyUIScanEntry {
                    path: path_string.clone(),
                    kind: "launcher".to_string(),
                    executable: true,
                });
            } else if matches!(name.as_str(), "requirements.txt" | "pyproject.toml") {
                entries.push(ComfyUIScanEntry {
                    path: path_string.clone(),
                    kind: "package".to_string(),
                    executable: false,
                });
            }
            if is_model_file(&path) {
                if let Some(parent) = path
                    .parent()
                    .and_then(|value| value.file_name())
                    .and_then(|value| value.to_str())
                    .and_then(classify_model_directory)
                {
                    let size = metadata.len();
                    let mtime_ms = file_mtime_ms(&metadata);
                    let id = format!("{}|{}|{}", path_string, size, mtime_ms);
                    let key = format!("{}|{}|{}|{}", parent, name, size, mtime_ms);
                    let duplicate_of = duplicate_keys.get(&key).cloned();
                    if duplicate_of.is_none() {
                        duplicate_keys.insert(key, id.clone());
                    }
                    models.push(ComfyUIModelEntry {
                        id,
                        path: path_string,
                        category: parent.to_string(),
                        size,
                        mtime_ms,
                        duplicate_of,
                    });
                }
            }
        }
    }
    let detected = entries
        .iter()
        .any(|entry| entry.kind == "python" || entry.kind == "launcher")
        || root
            .file_name()
            .and_then(|value| value.to_str())
            .map(|value| value.eq_ignore_ascii_case("comfyui"))
            .unwrap_or(false);
    Ok(ComfyUIScanResult {
        schema_version: 1,
        root: root.to_string_lossy().to_string(),
        detected,
        entries,
        models,
        truncated,
        message: if detected {
            "已发现 ComfyUI，可复用现有安装并继续扫描模型。"
        } else {
            "未发现 ComfyUI 入口，请选择包含 main.py 或启动文件的文件夹。"
        }
        .to_string(),
    })
}

// ========== 系统凭据命令 ==========

#[tauri::command(rename_all = "camelCase")]
async fn credential_set(provider_id: String, secret: String) -> Result<bool, String> {
    let secret = zeroize::Zeroizing::new(secret);
    tauri::async_runtime::spawn_blocking(move || {
        provider_transaction::set_credential(&provider_id, &secret)
    })
    .await
    .map_err(|_| "系统凭据写入任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn credential_get(provider_id: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || provider_transaction::get_credential(&provider_id))
        .await
        .map_err(|_| "系统凭据读取任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
fn provider_models_prepare(
    request_id: String,
    window: tauri::Window,
    state: State<'_, provider_model_requests::ModelRequests>,
) -> Result<(), String> {
    state.prepare(&request_id, window.label())
}

#[tauri::command(rename_all = "camelCase")]
fn provider_models_cancel(
    request_id: String,
    window: tauri::Window,
    state: State<'_, provider_model_requests::ModelRequests>,
) -> Result<bool, String> {
    state.cancel(&request_id, window.label())
}

#[tauri::command(rename_all = "camelCase")]
fn provider_models_release(
    request_id: String,
    window: tauri::Window,
    state: State<'_, provider_model_requests::ModelRequests>,
) -> Result<bool, String> {
    state.release(&request_id, window.label())
}

#[tauri::command(rename_all = "camelCase")]
async fn provider_billing_read(
    state: State<'_, AppState>,
    connection_id: String,
) -> Result<Option<[provider_billing::Reply; 2]>, String> {
    let stored = read_provider_config(state).await?;
    let connection = stored
        .connections
        .as_array()
        .and_then(|rows| rows.iter().find(|row| row["id"].as_str() == Some(connection_id.as_str())))
        .ok_or("未找到已保存的供应商")?;
    if !matches!(connection["kind"].as_str(), Some("managed_api" | "user_byok"))
        || !matches!(connection["channel"].as_str(), None | Some("relay"))
        || connection["authMode"].as_str() == Some("none")
    {
        return Err("此供应商不支持 API 计费查询".into());
    }
    let base = provider_billing::billing_base(connection["baseUrl"].as_str().ok_or("缺少供应商地址")?)?;
    let Some(credential_ref) = connection["credentialRef"].as_str() else {
        return Ok(None);
    };
    let Some(key) = credential_get(credential_ref.to_string()).await?.map(zeroize::Zeroizing::new) else {
        return Ok(None);
    };
    provider_billing::read(base, key.trim()).await.map(Some)
}

#[tauri::command(rename_all = "camelCase")]
async fn provider_models_fetch(
    app: State<'_, AppState>,
    request_id: String,
    window: tauri::Window,
    state: State<'_, provider_model_requests::ModelRequests>,
    base_url: String,
    protocol: Option<String>,
    auth_mode: Option<String>,
    credential_ref: Option<String>,
    secret: Option<String>,
) -> Result<Vec<String>, String> {
    state
        .claim(&request_id, window.label())?
        .run(async {
            let needs_key = task_host::validate_provider_options(
                &base_url,
                protocol.as_deref(),
                auth_mode.as_deref(),
            )?;
            let secret = if needs_key {
                match secret {
                    Some(value) if !value.trim().is_empty() && value.len() <= 4096 => {
                        Some(zeroize::Zeroizing::new(value))
                    }
                    Some(_) => return Err("credential: 密钥为空或超过长度限制".into()),
                    None => credential_get(credential_ref.ok_or("credential: 请先选择连接")?)
                        .await?
                        .map(zeroize::Zeroizing::new),
                }
            } else {
                None
            };
            task_host::discover_models(
                &app.task_host.network,
                &base_url,
                protocol.as_deref(),
                auth_mode.as_deref(),
                secret.as_deref().map(String::as_str),
            )
            .await
        })
        .await
}

#[tauri::command]
fn provider_network_preferences(state: State<AppState>) -> Result<task_host::Preferences, String> {
    state.task_host.network.preferences().map_err(str::to_owned)
}

#[tauri::command]
async fn provider_public_pricing(
    state: State<'_, AppState>,
    host: String,
) -> Result<serde_json::Value, String> {
    task_host::public_provider_pricing(&state.task_host.network, &host).await
}

#[tauri::command]
fn save_provider_network_preferences(
    state: State<AppState>,
    preferences: task_host::Preferences,
) -> Result<task_host::Preferences, String> {
    state
        .task_host
        .network
        .save(preferences)
        .map_err(str::to_owned)
}

#[tauri::command]
fn provider_network_routes(state: State<AppState>) -> Result<task_host::Routes, String> {
    state.task_host.network.routes().map_err(str::to_owned)
}

#[tauri::command(rename_all = "camelCase")]
async fn credential_delete(provider_id: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        provider_transaction::delete_credential(&provider_id)
    })
    .await
    .map_err(|_| "系统凭据清除任务中断".to_string())?
}

// ========== 配置命令 ==========

#[tauri::command]
fn get_config(state: State<AppState>) -> Result<AppConfig, String> {
    // API keys live in memory only and must never cross the IPC boundary. Use the
    // credential commands for the explicit key operation instead.
    let mut config = state.config.lock().unwrap().clone();
    config.api_key.clear();
    Ok(config)
}

#[tauri::command]
fn set_config(state: State<AppState>, config: AppConfig) -> Result<AppConfig, String> {
    // 如果 provider 变化且 base_url 是预设值，自动更新
    let mut final_config = config;
    if final_config.base_url.is_empty()
        || final_config.base_url == "https://api.apimart.ai/v1"
        || final_config.base_url == "https://api.12ai.org/v1"
    {
        final_config.base_url = get_provider_base_url(&final_config.provider);
    }

    // RISK-005：config.json 不落 api_key 明文（内存保留，仅磁盘写入剥离）
    let mut persisted = serde_json::to_value(&final_config).map_err(|e| e.to_string())?;
    if let Some(obj) = persisted.as_object_mut() {
        obj.insert(
            "api_key".to_string(),
            serde_json::Value::String(String::new()),
        );
    }
    let json = serde_json::to_string_pretty(&persisted).map_err(|e| e.to_string())?;
    fs::write(&state.config_path, json).map_err(|e| e.to_string())?;
    *state.config.lock().unwrap() = final_config.clone();
    let mut response_config = final_config;
    response_config.api_key.clear();
    Ok(response_config)
}

#[tauri::command]
fn read_creation_snapshot(state: State<AppState>) -> Result<creation_storage::ReadResult, String> {
    state.creation.read()
}

#[tauri::command(rename_all = "camelCase")]
async fn asset_store(
    state: State<'_, AppState>,
    data_base64: String,
    metadata: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let assets = Arc::clone(&state.assets);
    tauri::async_runtime::spawn_blocking(move || assets.store(data_base64, metadata))
        .await
        .map_err(|_| "io: 素材保存任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn asset_read(
    state: State<'_, AppState>,
    asset_id: String,
) -> Result<Option<asset_storage::ReadAsset>, String> {
    let assets = Arc::clone(&state.assets);
    tauri::async_runtime::spawn_blocking(move || assets.read(&asset_id))
        .await
        .map_err(|_| "io: 素材读取任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn asset_open_pdf(
    app: AppHandle,
    state: State<'_, AppState>,
    asset_id: String,
) -> Result<(), String> {
    use std::io::Write;
    use tauri_plugin_shell::ShellExt;

    let assets = Arc::clone(&state.assets);
    let file = tauri::async_runtime::spawn_blocking(move || {
        let bytes = assets.pdf_original(&asset_id)?;
        let mut file = tempfile::Builder::new()
            .prefix("kk-document-")
            .suffix(".pdf")
            .tempfile()
            .map_err(|_| "无法创建临时 PDF。")?;
        file.write_all(&bytes).map_err(|_| "无法写入临时 PDF。")?;
        Ok::<_, String>(file.into_temp_path())
    })
    .await
    .map_err(|_| "PDF 读取任务中断。")??;
    // Only the validated archive bytes become a PDF. IPC accepts no shell path.
    #[allow(deprecated)]
    app.shell()
        .open(file.to_string_lossy(), None)
        .map_err(|_| "无法打开系统 PDF 阅读器，请下载原件。")?;
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(300)).await;
        drop(file);
    });
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
async fn asset_list(
    state: State<'_, AppState>,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<Vec<serde_json::Value>, String> {
    let assets = Arc::clone(&state.assets);
    tauri::async_runtime::spawn_blocking(move || {
        assets.list_page(offset.unwrap_or(0), limit.unwrap_or(50))
    })
    .await
    .map_err(|_| "io: 素材列表任务中断".to_string())?
}

#[tauri::command]
fn get_storage_root(state: State<AppState>) -> Result<String, String> {
    state
        .config_path
        .parent()
        .and_then(Path::parent)
        .map(|root| root.to_string_lossy().into_owned())
        .ok_or_else(|| "无法确定数据目录".to_string())
}

#[tauri::command(rename_all = "camelCase")]
fn write_creation_snapshot(
    state: State<AppState>,
    snapshot: serde_json::Value,
    expected_revision: Option<u64>,
) -> Result<(), String> {
    state.creation.write(snapshot, expected_revision)
}

#[tauri::command(rename_all = "camelCase")]
async fn read_provider_config(
    state: State<'_, AppState>,
) -> Result<provider_config::ProviderConfigRead, String> {
    let providers = Arc::clone(&state.providers);
    tauri::async_runtime::spawn_blocking(move || providers.read())
        .await
        .map_err(|_| "io: 供应商配置读取任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn write_provider_config(
    state: State<'_, AppState>,
    connections: serde_json::Value,
    expected_revision: Option<u64>,
) -> Result<u64, String> {
    let providers = Arc::clone(&state.providers);
    tauri::async_runtime::spawn_blocking(move || providers.write(connections, expected_revision))
        .await
        .map_err(|_| "io: 供应商配置保存任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn commit_provider_connection(
    state: State<'_, AppState>,
    connections: serde_json::Value,
    expected_revision: Option<u64>,
    provider_id: Option<String>,
    secret: Option<String>,
    clear_secret: bool,
) -> Result<provider_transaction::ProviderCommitReceipt, String> {
    let providers = Arc::clone(&state.providers);
    let secret = secret.map(zeroize::Zeroizing::new);
    tauri::async_runtime::spawn_blocking(move || {
        provider_transaction::commit_provider_connection(
            &providers,
            &provider_transaction::SystemCredentialVault,
            connections,
            expected_revision,
            provider_id.as_deref(),
            secret.as_deref().map(String::as_str),
            clear_secret,
        )
    })
    .await
    .map_err(|_| "系统凭据事务中断，请重新读取连接状态".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn export_project_package(
    state: State<'_, AppState>,
    destination: String,
    expected_revision: Option<u64>,
) -> Result<project_package::PackageSummary, String> {
    let root = state
        .config_path
        .parent()
        .and_then(Path::parent)
        .ok_or_else(|| "permission: 无法确认当前数据目录".to_string())?;
    project_package::require_isolated_target(Path::new(&destination), root)?;
    let creation = Arc::clone(&state.creation);
    let assets = Arc::clone(&state.assets);
    tauri::async_runtime::spawn_blocking(move || {
        project_package::export_package_at_revision(
            &creation,
            &assets,
            Path::new(&destination),
            expected_revision,
        )
    })
    .await
    .map_err(|_| "io: 项目包导出任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn preflight_project_package(
    source: String,
) -> Result<project_package::PackageSummary, String> {
    tauri::async_runtime::spawn_blocking(move || {
        project_package::preflight_package(Path::new(&source))
    })
    .await
    .map_err(|_| "io: 项目包预检任务中断".to_string())?
}

#[tauri::command(rename_all = "camelCase")]
async fn import_project_package(
    state: State<'_, AppState>,
    source: String,
    target_root: String,
) -> Result<project_package::PackageSummary, String> {
    let root = state
        .config_path
        .parent()
        .and_then(Path::parent)
        .ok_or_else(|| "permission: 无法确认当前数据目录".to_string())?;
    project_package::require_isolated_target(Path::new(&target_root), root)?;
    let remembered_root = PathBuf::from(&target_root);
    let summary = tauri::async_runtime::spawn_blocking(move || {
        project_package::import_package(Path::new(&source), Path::new(&target_root))
    })
    .await
    .map_err(|_| "io: 项目包导入任务中断".to_string())??;
    let canonical = remembered_root
        .canonicalize()
        .map_err(|_| "io: 无法确认恢复目录".to_string())?;
    state
        .restored_roots
        .lock()
        .map_err(|_| "io: 恢复目录记录不可用".to_string())?
        .insert(canonical);
    Ok(summary)
}

#[tauri::command(rename_all = "camelCase")]
fn open_restored_project_package(
    app: tauri::AppHandle,
    state: State<AppState>,
    target_root: String,
) -> Result<(), String> {
    let target = Path::new(&target_root)
        .canonicalize()
        .map_err(|_| "permission: 恢复目录不可用".to_string())?;
    if !state
        .restored_roots
        .lock()
        .map_err(|_| "io: 恢复目录记录不可用".to_string())?
        .contains(&target)
    {
        return Err("permission: 只能打开本次已成功恢复的副本".into());
    }
    let executable = std::env::current_exe().map_err(|_| "io: 无法定位桌面程序".to_string())?;
    let mut command = std::process::Command::new(executable);
    command
        .arg("--data-dir")
        .arg(target)
        .arg("--switch-workspace");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command
        .spawn()
        .map_err(|_| "io: 无法启动恢复副本窗口".to_string())?;
    app.exit(0);
    Ok(())
}
// ========== 测试连接命令 ==========

#[tauri::command]
async fn detect_local_hardware() -> Result<local_hardware::HardwareReport, String> {
    tauri::async_runtime::spawn_blocking(local_hardware::detect)
        .await
        .map_err(|_| "本机硬件检测任务中断".to_string())
}

#[derive(Debug, Serialize, Deserialize)]
struct TestResult {
    success: bool,
    message: String,
}

#[tauri::command]
async fn test_connection(
    base_url: String,
    api_key: String,
    model: Option<String>,
) -> Result<TestResult, String> {
    test_connection_with_client(reqwest::Client::new(), base_url, api_key, model).await
}

async fn test_connection_with_client(
    client: reqwest::Client,
    base_url: String,
    api_key: String,
    model: Option<String>,
) -> Result<TestResult, String> {
    if api_key.is_empty() {
        return Ok(TestResult {
            success: false,
            message: "API Key 不能为空".to_string(),
        });
    }

    let use_model = model.unwrap_or_else(|| "gpt-4o".to_string());
    let url = format!("{}/chat/completions", base_url.trim_end_matches('/'));

    let response = client
        .post(&url)
        .header("Content-Type", "application/json")
        .header("Authorization", format!("Bearer {}", api_key))
        .json(&serde_json::json!({
            "model": use_model,
            "messages": [{ "role": "user", "content": "hi" }],
            "max_tokens": 5,
        }))
        .send()
        .await
        .map_err(|_| safe_provider_request_error())?;

    if !response.status().is_success() {
        let status = response.status();
        return Ok(TestResult {
            success: false,
            message: safe_provider_error(status),
        });
    }

    Ok(TestResult {
        success: true,
        message: "连接成功！API 可用。".to_string(),
    })
}

// ========== 对话管理命令 ==========

fn read_conversations(path: &Path) -> Result<Vec<Conversation>, String> {
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(path).map_err(|error| format!("无法读取会话文件：{error}"))?;
    serde_json::from_str(&content)
        .map_err(|error| format!("会话文件格式无效，未覆盖原文件：{error}"))
}

#[tauri::command]
fn list_conversations(state: State<AppState>) -> Result<Vec<Conversation>, String> {
    let mut sorted = read_conversations(&state.conversations_path)?;
    sorted.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(sorted)
}

#[tauri::command]
fn save_conversation(state: State<AppState>, conv: Conversation) -> Result<Conversation, String> {
    let mut convs = read_conversations(&state.conversations_path)?;

    if let Some(existing) = convs.iter_mut().find(|c| c.id == conv.id) {
        *existing = conv.clone();
    } else {
        convs.push(conv.clone());
    }

    let json = serde_json::to_string_pretty(&convs).map_err(|e| e.to_string())?;
    fs::write(&state.conversations_path, json).map_err(|e| e.to_string())?;
    Ok(conv)
}

#[tauri::command]
fn delete_conversation(state: State<AppState>, id: String) -> Result<bool, String> {
    let mut convs = read_conversations(&state.conversations_path)?;
    convs.retain(|c| c.id != id);
    let json = serde_json::to_string_pretty(&convs).map_err(|e| e.to_string())?;
    fs::write(&state.conversations_path, json).map_err(|e| e.to_string())?;
    Ok(true)
}

// ========== 记忆管理命令（本地长期记忆，本机共享、仅存本地） ==========
//
// 共享契约（TASK-MEMORY-002）：兼容客户端约定同一份本机文件
// ~/.kk-memory/memory.json；当前 KK Desktop 负责读写，Web 共享目录只读。
// 豆包和 WorkBuddy 原生客户端尚未完成该契约的适配与真实联调；绝不上云。

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
struct MemoryRecord {
    id: String,
    content: String,
    #[serde(rename = "memoryType")]
    memory_type: String,
    confidence: f32,
    fingerprint: String,
    source: String,
    #[serde(rename = "sourceThreadId", skip_serializing_if = "Option::is_none")]
    source_thread_id: Option<String>,
    #[serde(rename = "sourceTurnId", skip_serializing_if = "Option::is_none")]
    source_turn_id: Option<String>,
    #[serde(rename = "sourceProjectId", skip_serializing_if = "Option::is_none")]
    source_project_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    provenance: Option<String>,
    #[serde(rename = "createdAt")]
    created_at: String,
    #[serde(rename = "updatedAt")]
    updated_at: String,
    #[serde(rename = "lastUsedAt", skip_serializing_if = "Option::is_none")]
    last_used_at: Option<String>,
    active: bool,
    #[serde(rename = "deletedAt", skip_serializing_if = "Option::is_none")]
    deleted_at: Option<String>,
    #[serde(
        rename = "deletedWhileInactive",
        skip_serializing_if = "Option::is_none"
    )]
    deleted_while_inactive: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
struct MemoryStore {
    version: u32,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    namespace: String,
    records: Vec<MemoryRecord>,
}

const MEMORY_STORE_VERSION: u32 = 1;

fn validate_memory_store(store: &MemoryStore) -> Result<(), String> {
    if store.records.len() > 10_000 {
        return Err("记忆文件格式无效：条目超过上限（10000）".to_string());
    }
    for record in &store.records {
        let valid = !record.id.trim().is_empty()
            && !record.content.trim().is_empty()
            && record.content.chars().count() <= 200
            && matches!(
                record.memory_type.as_str(),
                "user_profile" | "user_preference" | "user_habit" | "user_constraint"
            )
            && record.confidence.is_finite()
            && (0.0..=1.0).contains(&record.confidence)
            && !record.fingerprint.trim().is_empty()
            && matches!(
                record.source.as_str(),
                "auto_rule" | "manual_codex" | "manual_user"
            )
            && record
                .source_turn_id
                .as_ref()
                .is_none_or(|id| !id.trim().is_empty())
            && record
                .source_project_id
                .as_ref()
                .is_none_or(|id| !id.trim().is_empty())
            && record
                .provenance
                .as_deref()
                .is_none_or(|value| matches!(value, "turn_receipt" | "manual_event" | "legacy"))
            && (record.provenance.as_deref() != Some("turn_receipt")
                || (record.source_turn_id.is_some()
                    && record
                        .source_thread_id
                        .as_ref()
                        .is_some_and(|id| !id.trim().is_empty())))
            && record
                .deleted_at
                .as_ref()
                .is_none_or(|date| !record.active && !date.trim().is_empty())
            && !record.created_at.trim().is_empty()
            && !record.updated_at.trim().is_empty()
            && record
                .deleted_while_inactive
                .is_none_or(|inactive| inactive && record.deleted_at.is_some())
            && record
                .last_used_at
                .as_ref()
                .is_none_or(|value| !value.trim().is_empty());
        if !valid {
            return Err("记忆文件格式无效：包含损坏的条目，已保留原文件".to_string());
        }
    }
    Ok(())
}

/// 本机共享记忆文件路径：~/.kk-memory/memory.json（跨产品约定）。
fn shared_memory_path() -> PathBuf {
    dirs::home_dir()
        .expect("无法确定本机记忆目录")
        .join(".kk-memory")
        .join("memory.json")
}

fn memory_paths(legacy: PathBuf, isolated: bool) -> (PathBuf, Option<PathBuf>) {
    if isolated {
        (legacy, None)
    } else {
        (shared_memory_path(), Some(legacy))
    }
}

/// 首次启用共享文件时，把隔离版旧文件（app-data/memory/memory.json）作为种子迁移；
/// 仅当共享文件不存在且旧文件存在时执行，避免覆盖任何已有共享记忆。
fn seed_shared_memory(shared: &Path, legacy: &Path) -> Result<(), String> {
    if shared.exists() || !legacy.exists() {
        return Ok(());
    }
    with_memory_file_lock(shared, || {
        if shared.exists() {
            return Ok(());
        }
        read_memory_file(legacy)?;
        let raw = fs::read(legacy).map_err(|error| format!("无法读取记忆文件：{error}"))?;
        creation_storage::atomic_write(shared, &raw)
    })
}

fn read_memory_file(path: &Path) -> Result<MemoryStore, String> {
    if !path.exists() {
        return Ok(MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: Vec::new(),
        });
    }
    let content = fs::read_to_string(path).map_err(|error| format!("无法读取记忆文件：{error}"))?;
    let store: MemoryStore = serde_json::from_str(&content)
        .map_err(|error| format!("记忆文件格式无效，未覆盖原文件：{error}"))?;
    if store.version == 2 {
        scoped_memory::validate(&content, "global", false)?;
        return Ok(MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: store.records,
        });
    }
    if store.version != MEMORY_STORE_VERSION {
        return Err(format!(
            "记忆文件版本不支持（{}/{}），已保留原文件",
            store.version, MEMORY_STORE_VERSION
        ));
    }
    validate_memory_store(&store)?;
    Ok(store)
}

fn write_memory_file(path: &Path, store: &MemoryStore) -> Result<(), String> {
    validate_memory_store(store)?;
    if scoped_memory::write_legacy_v2(path, store)? {
        return Ok(());
    }
    let json = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
    let parent = path
        .parent()
        .ok_or_else(|| "记忆文件路径无效".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("无法创建记忆目录：{e}"))?;
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("system clock")
        .as_nanos();
    let temp = parent.join(format!(".memory-{}-{nonce}.tmp", std::process::id()));
    fs::write(&temp, json).map_err(|e| format!("无法写入记忆文件：{e}"))?;
    fs::rename(&temp, path).map_err(|e| {
        let _ = fs::remove_file(&temp);
        format!("无法提交记忆文件：{e}")
    })
}

fn with_memory_file_lock<T>(
    path: &Path,
    action: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let parent = path
        .parent()
        .ok_or_else(|| "记忆文件路径无效".to_string())?;
    fs::create_dir_all(parent).map_err(|error| format!("无法创建记忆目录：{error}"))?;
    let lock_file = fs::OpenOptions::new()
        .create(true)
        .write(true)
        .open(path.with_extension("json.lock"))
        .map_err(|error| format!("无法打开记忆写入锁：{error}"))?;
    lock_file
        .lock()
        .map_err(|error| format!("无法锁定记忆文件：{error}"))?;
    action()
}

fn guarded_write_memory_file(
    path: &Path,
    store: &MemoryStore,
    expected: &MemoryStore,
) -> Result<(), String> {
    with_memory_file_lock(path, || {
        let current = read_memory_file(path)?;
        if current != *expected {
            return Err("MEMORY_CONFLICT：共享记忆已被其他窗口修改".to_string());
        }
        write_memory_file(path, store)
    })
}

#[tauri::command(rename_all = "camelCase")]
fn memory_read(state: State<AppState>) -> Result<MemoryStore, String> {
    if let Some(legacy) = &state.legacy_memory_path {
        seed_shared_memory(&state.memory_path, legacy)?;
    }
    read_memory_file(&state.memory_path)
}

#[derive(Serialize)]
struct MemoryStorageInfo {
    shared: bool,
    path: String,
}

#[tauri::command]
fn memory_storage_info(state: State<AppState>) -> MemoryStorageInfo {
    MemoryStorageInfo {
        shared: state.legacy_memory_path.is_some(),
        path: state.memory_path.to_string_lossy().into_owned(),
    }
}

#[tauri::command(rename_all = "camelCase")]
fn memory_write(
    state: State<AppState>,
    store: MemoryStore,
    expected: MemoryStore,
) -> Result<MemoryStore, String> {
    if store.version != MEMORY_STORE_VERSION {
        return Err(format!("不支持写入的记忆版本：{}", store.version));
    }
    if store.records.len() > 10_000 {
        return Err("记忆条目超过上限（10000）".to_string());
    }
    guarded_write_memory_file(&state.memory_path, &store, &expected)?;
    Ok(store)
}

fn reset_memory_file(path: &Path, previous: &Path) -> Result<MemoryStore, String> {
    with_memory_file_lock(path, || reset_memory_file_locked(path, previous))
}

fn reset_memory_file_locked(path: &Path, previous: &Path) -> Result<MemoryStore, String> {
    reset_memory_file_with_writer(path, previous, write_memory_file)
}

fn reset_memory_file_with_writer(
    path: &Path,
    previous: &Path,
    writer: impl FnOnce(&Path, &MemoryStore) -> Result<(), String>,
) -> Result<MemoryStore, String> {
    if path.exists() {
        if previous.exists() {
            return Err("记忆备份文件已存在，未修改原文件".to_string());
        }
        fs::copy(path, previous).map_err(|e| {
            let _ = fs::remove_file(previous);
            format!("无法备份现有记忆，未修改原文件：{e}")
        })?;
    }
    let store = MemoryStore {
        version: MEMORY_STORE_VERSION,
        namespace: String::new(),
        records: Vec::new(),
    };
    writer(path, &store)?;
    Ok(store)
}

#[tauri::command(rename_all = "camelCase")]
fn memory_reset_identity(state: State<AppState>) -> Result<MemoryStore, String> {
    let path = &state.memory_path;
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("system clock")
        .as_nanos();
    let previous = path.with_extension(format!("previous-{nonce}.json"));
    reset_memory_file(path, &previous)
}

// ========== 非流式聊天（保留作为后备） ==========

#[tauri::command]
async fn chat_completion(
    state: State<'_, AppState>,
    messages: Vec<ChatMessage>,
    model: Option<String>,
) -> Result<String, String> {
    let config = state.config.lock().unwrap().clone();
    let base_url = config.base_url.trim_end_matches('/').to_string();
    let api_key = config.api_key.clone();
    let use_model = model.unwrap_or(config.default_model.clone());

    if api_key.is_empty() {
        return Err("API Key 未配置，请在设置中填写".to_string());
    }

    let client = reqwest::Client::new();
    let response = client
        .post(format!("{}/chat/completions", base_url))
        .header("Content-Type", "application/json")
        .header("Authorization", format!("Bearer {}", api_key))
        .json(&serde_json::json!({
            "model": use_model,
            "messages": messages,
            "temperature": config.temperature,
            "max_tokens": config.max_tokens,
            "stream": false,
        }))
        .send()
        .await
        .map_err(|_| safe_provider_request_error())?;

    if !response.status().is_success() {
        let status = response.status();
        return Err(safe_provider_error(status));
    }

    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("解析响应失败: {}", e))?;
    let content = data["choices"][0]["message"]["content"]
        .as_str()
        .unwrap_or("")
        .to_string();
    Ok(content)
}

// ========== 流式聊天（核心） ==========

#[derive(Debug, Serialize, Clone)]
struct ChatChunkEvent {
    conversation_id: String,
    content: String,
    done: bool,
    error: Option<String>,
}

#[tauri::command]
async fn chat_completion_stream(
    app: AppHandle,
    state: State<'_, AppState>,
    conversation_id: String,
    messages: Vec<ChatMessage>,
    model: Option<String>,
) -> Result<String, String> {
    let config = state.config.lock().unwrap().clone();
    let base_url = config.base_url.trim_end_matches('/').to_string();
    let api_key = config.api_key.clone();
    let use_model = model.unwrap_or(config.default_model.clone());

    if api_key.is_empty() {
        let _ = app.emit(
            "chat_chunk",
            ChatChunkEvent {
                conversation_id: conversation_id.clone(),
                content: String::new(),
                done: true,
                error: Some("API Key 未配置，请在设置中填写".to_string()),
            },
        );
        return Err("API Key 未配置".to_string());
    }

    let client = reqwest::Client::new();

    let response = client
        .post(format!("{}/chat/completions", base_url))
        .header("Content-Type", "application/json")
        .header("Authorization", format!("Bearer {}", api_key))
        .json(&serde_json::json!({
            "model": use_model,
            "messages": messages,
            "temperature": config.temperature,
            "max_tokens": config.max_tokens,
            "stream": true,
        }))
        .send()
        .await
        .map_err(|_| safe_provider_request_error())?;

    if !response.status().is_success() {
        let status = response.status();
        let err_msg = safe_provider_error(status);
        let _ = app.emit(
            "chat_chunk",
            ChatChunkEvent {
                conversation_id: conversation_id.clone(),
                content: String::new(),
                done: true,
                error: Some(err_msg.clone()),
            },
        );
        return Err(err_msg);
    }

    // 流式读取 SSE
    let mut stream = response.bytes_stream();
    // Bytes may split a multi-byte UTF-8 code point between network chunks. Keep
    // incomplete bytes in the buffer instead of using from_utf8_lossy, which
    // would permanently replace streamed Chinese text with replacement glyphs.
    let mut buffer: Vec<u8> = Vec::new();
    let mut full_content = String::new();

    while let Some(chunk_result) = stream.next().await {
        let chunk = match chunk_result {
            Ok(c) => c,
            Err(_) => {
                let err_msg = "流读取错误，请重试。".to_string();
                let _ = app.emit(
                    "chat_chunk",
                    ChatChunkEvent {
                        conversation_id: conversation_id.clone(),
                        content: String::new(),
                        done: true,
                        error: Some(err_msg),
                    },
                );
                return Err("流读取错误".to_string());
            }
        };

        buffer.extend_from_slice(&chunk);

        // 按行解析 SSE
        while let Some(newline_pos) = buffer.iter().position(|byte| *byte == b'\n') {
            let line_bytes: Vec<u8> = buffer.drain(..=newline_pos).collect();
            let line = match String::from_utf8(line_bytes[..line_bytes.len() - 1].to_vec()) {
                Ok(line) => line.trim().to_string(),
                Err(_) => {
                    let error = "流响应包含无效 UTF-8".to_string();
                    let _ = app.emit(
                        "chat_chunk",
                        ChatChunkEvent {
                            conversation_id: conversation_id.clone(),
                            content: String::new(),
                            done: true,
                            error: Some(error.clone()),
                        },
                    );
                    return Err(error);
                }
            };

            if line.is_empty() {
                continue;
            }

            if line.starts_with("data: ") {
                let data_str = &line[6..];
                if data_str == "[DONE]" {
                    let _ = app.emit(
                        "chat_chunk",
                        ChatChunkEvent {
                            conversation_id: conversation_id.clone(),
                            content: String::new(),
                            done: true,
                            error: None,
                        },
                    );
                    return Ok(full_content);
                }

                if let Ok(json) = serde_json::from_str::<serde_json::Value>(data_str) {
                    if let Some(delta) = json
                        .get("choices")
                        .and_then(|c| c.get(0))
                        .and_then(|c| c.get("delta"))
                    {
                        if let Some(content) = delta.get("content").and_then(|c| c.as_str()) {
                            if !content.is_empty() {
                                full_content.push_str(content);
                                let _ = app.emit(
                                    "chat_chunk",
                                    ChatChunkEvent {
                                        conversation_id: conversation_id.clone(),
                                        content: content.to_string(),
                                        done: false,
                                        error: None,
                                    },
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    // 流结束，发送 done
    let _ = app.emit(
        "chat_chunk",
        ChatChunkEvent {
            conversation_id: conversation_id.clone(),
            content: String::new(),
            done: true,
            error: None,
        },
    );

    Ok(full_content)
}

// ========== ComfyUI 命令 ==========

#[tauri::command]
async fn comfyui_check_connection(state: State<'_, AppState>) -> Result<bool, String> {
    let config = state.config.lock().unwrap().clone();
    let url = format!("{}/system_stats", config.comfyui_url.trim_end_matches('/'));
    let client = reqwest::Client::new();
    match client
        .get(&url)
        .timeout(std::time::Duration::from_secs(3))
        .send()
        .await
    {
        Ok(resp) => Ok(resp.status().is_success()),
        Err(_) => Ok(false),
    }
}

#[tauri::command]
async fn comfyui_queue_prompt(
    state: State<'_, AppState>,
    workflow: serde_json::Value,
) -> Result<String, String> {
    let config = state.config.lock().unwrap().clone();
    let url = format!("{}/prompt", config.comfyui_url.trim_end_matches('/'));
    let client = reqwest::Client::new();
    let response = client
        .post(&url)
        .json(&serde_json::json!({ "prompt": workflow }))
        .send()
        .await
        .map_err(|e| format!("ComfyUI 请求失败: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("ComfyUI 错误: {}", response.status()));
    }

    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("解析失败: {}", e))?;
    let prompt_id = data["prompt_id"].as_str().unwrap_or("").to_string();
    Ok(prompt_id)
}

#[tauri::command]
async fn comfyui_get_history(
    state: State<'_, AppState>,
    prompt_id: String,
) -> Result<serde_json::Value, String> {
    let config = state.config.lock().unwrap().clone();
    let url = format!(
        "{}/history/{}",
        config.comfyui_url.trim_end_matches('/'),
        prompt_id
    );
    let client = reqwest::Client::new();
    let response = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("请求失败: {}", e))?;
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("解析失败: {}", e))?;
    Ok(data)
}

#[cfg(test)]
mod conversation_tests {
    use super::*;

    #[test]
    fn malformed_conversations_are_rejected_without_fallback_to_empty() {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "kk-studio-corrupt-conversations-{}-{nonce}.json",
            std::process::id()
        ));
        let raw = b"not-json";
        fs::write(&path, raw).expect("write fixture");
        let error = read_conversations(&path).expect_err("corrupt file must be rejected");
        assert!(error.contains("未覆盖原文件"));
        assert_eq!(fs::read(&path).expect("read fixture"), raw);
        let _ = fs::remove_file(path);
    }
}

#[cfg(test)]
mod memory_tests {
    use super::*;

    fn temp_memory_path(label: &str) -> PathBuf {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "kk-studio-memory-{label}-{}-{nonce}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create memory test dir");
        dir.join("memory.json")
    }

    fn sample_record() -> MemoryRecord {
        MemoryRecord {
            id: "r1".to_string(),
            content: "用户偏好日系插画风格".to_string(),
            memory_type: "user_preference".to_string(),
            confidence: 0.8,
            fingerprint: "fp-1".to_string(),
            source: "auto_rule".to_string(),
            source_thread_id: None,
            source_turn_id: None,
            source_project_id: None,
            provenance: None,
            created_at: "2026-09-24T00:00:00.000Z".to_string(),
            updated_at: "2026-09-24T00:00:00.000Z".to_string(),
            last_used_at: None,
            active: true,
            deleted_at: None,
            deleted_while_inactive: None,
        }
    }

    #[test]
    fn missing_memory_file_reads_as_empty_store() {
        let path = temp_memory_path("missing");
        let store = read_memory_file(&path).expect("missing file is empty store");
        assert_eq!(store.version, MEMORY_STORE_VERSION);
        assert!(store.records.is_empty());
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn malformed_memory_file_is_rejected_without_overwrite() {
        let path = temp_memory_path("corrupt");
        let raw = b"not-json";
        fs::write(&path, raw).expect("write fixture");
        let error = read_memory_file(&path).expect_err("corrupt file must be rejected");
        assert!(error.contains("未覆盖原文件"));
        assert_eq!(fs::read(&path).expect("read fixture"), raw);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn unsupported_memory_version_is_rejected_without_overwrite() {
        let path = temp_memory_path("version");
        let raw = br#"{"version":99,"namespace":"ns","records":[]}"#;
        fs::write(&path, raw).expect("write fixture");
        let error = read_memory_file(&path).expect_err("unsupported version must be rejected");
        assert!(error.contains("版本不支持"));
        assert_eq!(fs::read(&path).expect("read fixture"), raw);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn invalid_memory_record_is_rejected_without_overwrite() {
        let path = temp_memory_path("invalid-record");
        let raw = br#"{"version":1,"records":[{"id":"r1","content":"","memoryType":"user_preference","confidence":1.5,"fingerprint":"fp","source":"auto_rule","createdAt":"2026-09-24T00:00:00Z","updatedAt":"2026-09-24T00:00:00Z","active":true}]}"#;
        fs::write(&path, raw).expect("write invalid fixture");
        let error = read_memory_file(&path).expect_err("invalid record must be rejected");
        assert!(error.contains("记忆文件格式无效"));
        assert_eq!(fs::read(&path).expect("read original"), raw);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn normal_memory_write_cannot_overwrite_a_corrupt_file() {
        let path = temp_memory_path("guarded-write");
        let raw = b"damaged memory file";
        fs::write(&path, raw).expect("write damaged fixture");
        let store = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![sample_record()],
        };
        assert!(guarded_write_memory_file(&path, &store, &store).is_err());
        assert_eq!(fs::read(&path).expect("read original"), raw);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn write_memory_file_roundtrips_and_leaves_no_temp() {
        let path = temp_memory_path("roundtrip");
        let store = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![sample_record()],
        };
        write_memory_file(&path, &store).expect("write memory");
        let loaded = read_memory_file(&path).expect("read memory");
        assert_eq!(loaded.records.len(), 1);
        assert_eq!(loaded.records[0].content, "用户偏好日系插画风格");
        let empty = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![],
        };
        write_memory_file(&path, &empty).expect("replace existing memory file");
        assert!(read_memory_file(&path)
            .expect("read replacement")
            .records
            .is_empty());
        let dir = path.parent().expect("dir");
        let leftovers: Vec<_> = fs::read_dir(dir)
            .expect("read dir")
            .filter_map(|entry| entry.ok())
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .filter(|name| name.contains(".tmp"))
            .collect();
        assert!(leftovers.is_empty(), "temp files left: {leftovers:?}");
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn stale_memory_write_is_rejected_without_losing_the_first_update() {
        let path = temp_memory_path("stale-write");
        let empty = read_memory_file(&path).expect("initial store");
        let first = MemoryStore {
            records: vec![sample_record()],
            ..empty.clone()
        };
        guarded_write_memory_file(&path, &first, &empty).expect("first write");
        let mut second_record = sample_record();
        second_record.id = "r2".to_string();
        let stale = MemoryStore {
            records: vec![second_record],
            ..empty.clone()
        };
        let error = guarded_write_memory_file(&path, &stale, &empty)
            .expect_err("stale write must be rejected");
        assert!(error.contains("MEMORY_CONFLICT"));
        assert_eq!(read_memory_file(&path).expect("read first write"), first);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn concurrent_memory_writes_allow_only_one_stale_snapshot() {
        let path = temp_memory_path("concurrent-write");
        let expected = read_memory_file(&path).expect("initial store");
        let mut second_record = sample_record();
        second_record.id = "r2".to_string();
        let first = MemoryStore {
            records: vec![sample_record()],
            ..expected.clone()
        };
        let second = MemoryStore {
            records: vec![second_record],
            ..expected.clone()
        };
        let first_path = path.clone();
        let first_expected = expected.clone();
        let first_write = std::thread::spawn(move || {
            guarded_write_memory_file(&first_path, &first, &first_expected)
        });
        let second_path = path.clone();
        let second_write =
            std::thread::spawn(move || guarded_write_memory_file(&second_path, &second, &expected));
        let results = [first_write.join().unwrap(), second_write.join().unwrap()];
        assert_eq!(results.iter().filter(|result| result.is_ok()).count(), 1);
        assert_eq!(
            read_memory_file(&path)
                .expect("winning store")
                .records
                .len(),
            1
        );
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn first_memory_write_creates_missing_parent_directory() {
        let path = temp_memory_path("first-write")
            .parent()
            .expect("test dir")
            .join("missing")
            .join("memory.json");
        let store = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![sample_record()],
        };
        write_memory_file(&path, &store).expect("first write creates directory");
        assert_eq!(
            read_memory_file(&path)
                .expect("read first write")
                .records
                .len(),
            1
        );
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn failed_memory_backup_preserves_existing_file() {
        let path = temp_memory_path("backup-failure");
        let store = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![sample_record()],
        };
        write_memory_file(&path, &store).expect("write original");
        let original = fs::read(&path).expect("read original");
        let backup = path.with_extension("previous-test.json");
        fs::create_dir(&backup).expect("create colliding backup directory");
        assert!(reset_memory_file(&path, &backup).is_err());
        assert_eq!(fs::read(&path).expect("read after failed reset"), original);
        let _ = fs::remove_dir(&backup);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn failed_memory_reset_write_keeps_live_file_and_backup() {
        let path = temp_memory_path("reset-write-failure");
        let store = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![sample_record()],
        };
        write_memory_file(&path, &store).expect("write original");
        let original = fs::read(&path).expect("read original");
        let backup = path.with_extension("previous-test.json");
        let result = reset_memory_file_with_writer(&path, &backup, |_, _| {
            Err("simulated write failure".to_string())
        });
        assert!(result.is_err());
        assert_eq!(fs::read(&path).expect("read live after failure"), original);
        assert_eq!(
            fs::read(&backup).expect("read backup after failure"),
            original
        );
        let _ = fs::remove_file(&backup);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn malformed_legacy_memory_is_not_promoted_to_shared_file() {
        let shared = temp_memory_path("malformed-seed");
        let legacy = shared.with_extension("legacy.json");
        fs::write(&legacy, b"not-json").expect("write malformed legacy");
        assert!(seed_shared_memory(&shared, &legacy).is_err());
        assert!(
            !shared.exists(),
            "malformed memory must not become the shared file"
        );
        assert_eq!(
            fs::read(&legacy).expect("read preserved legacy"),
            b"not-json"
        );
        let _ = fs::remove_file(&legacy);
    }

    #[test]
    fn legacy_memory_file_is_seeded_into_shared_path_once() {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "kk-studio-memory-seed-{}-{nonce}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create seed test dir");
        let shared = dir.join("memory.json");
        let legacy = dir.join("legacy.json");
        let store = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![sample_record()],
        };
        write_memory_file(&legacy, &store).expect("write legacy");
        seed_shared_memory(&shared, &legacy).expect("seed valid memory");
        let seeded = read_memory_file(&shared).expect("read seeded");
        assert_eq!(seeded.records.len(), 1);
        // 共享文件已存在时不再覆盖
        let overwrite = MemoryStore {
            version: MEMORY_STORE_VERSION,
            namespace: String::new(),
            records: vec![],
        };
        write_memory_file(&shared, &overwrite).expect("write shared");
        seed_shared_memory(&shared, &legacy).expect("preserve shared memory");
        let after = read_memory_file(&shared).expect("read after");
        assert!(after.records.is_empty());
        let _ = fs::remove_file(&legacy);
        let _ = fs::remove_file(&shared);
    }

    #[test]
    fn isolated_data_root_keeps_memory_local_and_never_selects_legacy_migration() {
        let isolated = temp_memory_path("isolated");
        let (selected, legacy) = memory_paths(isolated.clone(), true);
        assert_eq!(selected, isolated);
        assert!(legacy.is_none());
        assert!(
            !selected.exists(),
            "selecting paths must not create memory files"
        );
    }

    #[test]
    fn shared_memory_path_points_under_dot_kk_memory() {
        let path = shared_memory_path();
        assert!(
            path.to_string_lossy().ends_with(".kk-memory\\memory.json")
                || path.to_string_lossy().ends_with(".kk-memory/memory.json")
        );
    }
}

#[tauri::command]
fn comfyui_scan_directory(root: String) -> Result<ComfyUIScanResult, String> {
    let trimmed = root.trim();
    if trimmed.is_empty() {
        return Err("请先选择 ComfyUI 文件夹".to_string());
    }
    scan_comfyui_path(Path::new(trimmed))
}

#[tauri::command(rename_all = "camelCase")]
async fn task_host_submit(
    state: State<'_, AppState>,
    request: task_host::TaskHostRequest,
) -> Result<task_host::JobRecord, String> {
    state.task_host.clone().submit(request).await
}

#[tauri::command(rename_all = "camelCase")]
fn task_host_read(
    state: State<AppState>,
    task_id: String,
) -> Result<Vec<task_host::JobRecord>, String> {
    state.task_host.clone().recover_comfy(&task_id)?;
    state.task_host.read(&task_id)
}

#[tauri::command(rename_all = "camelCase")]
fn task_host_get(
    state: State<AppState>,
    task_id: String,
) -> Result<Option<task_host::JobRecord>, String> {
    state.task_host.clone().recover_comfy(&task_id)?;
    state.task_host.get(&task_id)
}

#[tauri::command]
fn task_host_list(state: State<AppState>) -> Result<Vec<task_host::JobRecord>, String> {
    let records = state.task_host.list()?;
    for record in &records {
        state.task_host.clone().recover_comfy(&record.task_id)?;
    }
    state.task_host.list()
}

#[tauri::command(rename_all = "camelCase")]
fn task_host_cancel(
    state: State<AppState>,
    task_id: String,
) -> Result<Option<task_host::JobRecord>, String> {
    state.task_host.cancel(&task_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn command_bus_dispatch(
    state: State<'_, AppState>,
    command: command_bus::Command,
) -> Result<command_bus::CommandResult, String> {
    state
        .command_bus
        .dispatch(command)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "camelCase")]
async fn event_bus_append(
    state: State<'_, AppState>,
    events: Option<Vec<event_bus::AppendEventInput>>,
    event: Option<event_bus::AppendEventInput>,
) -> Result<Vec<event_bus::EventRecord>, String> {
    if let Some(list) = events {
        state.event_bus.append_events_batch(list)
    } else if let Some(single) = event {
        let record = state.event_bus.append_event(single)?;
        Ok(vec![record])
    } else {
        Ok(Vec::new())
    }
}

#[tauri::command(rename_all = "camelCase")]
async fn event_bus_query(
    state: State<'_, AppState>,
    target: Option<String>,
    target_node_id: Option<String>,
    since_seq: Option<i64>,
    from_seq: Option<i64>,
    limit: Option<usize>,
) -> Result<Vec<event_bus::EventRecord>, String> {
    let resolved_target = target.or(target_node_id);
    let resolved_since = since_seq.or(from_seq);
    state
        .event_bus
        .query_events(resolved_target.as_deref(), resolved_since, limit)
}

#[tauri::command(rename_all = "camelCase")]
async fn event_bus_checkpoint(
    state: State<'_, AppState>,
    mode: Option<String>,
) -> Result<event_bus::CheckpointResult, String> {
    let checkpoint_mode = match mode.as_deref() {
        Some("passive") => event_bus::CheckpointMode::Passive,
        Some("full") => event_bus::CheckpointMode::Full,
        Some("restart") => event_bus::CheckpointMode::Restart,
        _ => event_bus::CheckpointMode::Truncate,
    };
    let bus = Arc::clone(&state.event_bus);
    tokio::task::spawn_blocking(move || bus.checkpoint_with_mode(checkpoint_mode))
        .await
        .map_err(|e| format!("Checkpoint task error: {e}"))?
}

#[tauri::command(rename_all = "camelCase")]
async fn event_bus_prune(
    state: State<'_, AppState>,
    options: Option<event_bus::PruneOptions>,
    before_seq: Option<i64>,
    retain_latest: Option<usize>,
) -> Result<event_bus::PruneResult, String> {
    let opts = options.unwrap_or_else(|| event_bus::PruneOptions {
        before_seq,
        retain_latest,
        ..Default::default()
    });
    let bus = Arc::clone(&state.event_bus);
    tokio::task::spawn_blocking(move || bus.prune(opts))
        .await
        .map_err(|e| format!("Prune task error: {e}"))?
}

// A canvas node ID cannot contain a control character.
const AGENT_MUTATION_LOCK: &str = "\0kk:agent:creation";

#[tauri::command(rename_all = "camelCase")]
async fn agent_mutation_begin(
    state: State<'_, AppState>,
    expected_revision: u64,
    owner: String,
) -> Result<(), String> {
    state
        .command_bus
        .acquire_lock(AGENT_MUTATION_LOCK, &owner, command_bus::Actor::Agent)
        .map_err(|error| error.code)?;
    let result = state.creation.read().and_then(|current| {
        if current.read_only_reason.is_some()
            || current
                .snapshot
                .and_then(|snapshot| snapshot["revision"].as_u64())
                != Some(expected_revision)
        {
            return Err(command_bus::ERR_REV_CONFLICT.to_string());
        }
        Ok(())
    });
    if result.is_err() {
        state
            .command_bus
            .release_owned_lock(AGENT_MUTATION_LOCK, &owner);
    }
    result
}

#[tauri::command]
fn agent_mutation_end(state: State<'_, AppState>, owner: String) -> bool {
    state
        .command_bus
        .release_owned_lock(AGENT_MUTATION_LOCK, &owner)
}

#[tauri::command(rename_all = "camelCase")]
async fn concurrency_lock_node(
    state: State<'_, AppState>,
    node_id: String,
    task_id: String,
    actor: Option<String>,
) -> Result<bool, String> {
    let resolved_actor = match actor.as_deref() {
        Some("designer") | Some("user") => command_bus::Actor::Designer,
        Some("system") => command_bus::Actor::System,
        _ => command_bus::Actor::Agent,
    };
    state
        .command_bus
        .acquire_lock(&node_id, &task_id, resolved_actor)
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command(rename_all = "camelCase")]
async fn concurrency_preempt_node(
    app: AppHandle,
    state: State<'_, AppState>,
    node_id: String,
    actor: Option<String>,
) -> Result<bool, String> {
    let resolved_actor = actor.unwrap_or_else(|| "designer".to_string());
    let lock_state = state.command_bus.get_lock_state(&node_id);
    let preempted_task_id = match lock_state {
        command_bus::LockState::Generating { ref task_id, .. } => Some(task_id.clone()),
        _ => None,
    };

    state.command_bus.release_lock(&node_id);

    let effective_task_id = preempted_task_id.unwrap_or_default();
    if !effective_task_id.is_empty() {
        let _ = state.task_host.cancel(&effective_task_id);
        let _ = state.event_bus.append_event(event_bus::AppendEventInput {
            event_type: "agent.task.cancelled".to_string(),
            target_node_id: node_id.clone(),
            actor: Some("system".to_string()),
            payload: Some(serde_json::json!({
                "taskId": effective_task_id,
                "targetNodeId": node_id,
                "reason": "designer_override",
            })),
            ..Default::default()
        });
    }

    let _ = state.event_bus.append_event(event_bus::AppendEventInput {
        event_type: "canvas.node.override".to_string(),
        target_node_id: node_id.clone(),
        actor: Some(resolved_actor.clone()),
        payload: Some(serde_json::json!({
            "targetNodeId": node_id,
            "actor": resolved_actor,
            "taskId": effective_task_id,
            "overriddenState": "generating",
        })),
        ..Default::default()
    });

    let _ = app.emit(
        "task.cancelled",
        serde_json::json!({
            "taskId": effective_task_id,
            "nodeId": node_id,
            "actor": resolved_actor,
        }),
    );

    Ok(true)
}

#[tauri::command(rename_all = "camelCase")]
async fn concurrency_is_locked(
    state: State<'_, AppState>,
    node_id: String,
) -> Result<bool, String> {
    Ok(state.command_bus.is_locked(&node_id))
}

// ========== 主函数 ==========

fn report_fatal_startup(log_root: Option<&Path>, stage: &str, detail: &str) -> ! {
    let message = format!("{stage}\n\n{detail}");
    eprintln!("{stage}: {detail}");
    if let Some(root) = log_root {
        let log_dir = root.join("logs");
        let _ = fs::create_dir_all(&log_dir);
        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let line = format!("[{timestamp}] {stage}: {detail}\n");
        let _ = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(log_dir.join("startup-error.log"))
            .and_then(|mut file| std::io::Write::write_all(&mut file, line.as_bytes()));
    }
    #[cfg(target_os = "windows")]
    if std::env::var_os("CI").is_none()
        && std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none()
        && std::env::var_os("KK_HEADLESS_STARTUP").is_none()
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
        let mut title_utf16: Vec<u16> = "KK Design 启动失败".encode_utf16().collect();
        title_utf16.push(0);
        let mut body_utf16: Vec<u16> = message.encode_utf16().collect();
        body_utf16.push(0);
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                body_utf16.as_ptr(),
                title_utf16.as_ptr(),
                MB_OK | MB_ICONERROR,
            );
        }
    }
    std::process::exit(1);
}

fn main() {
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--code-project")) {
        match code_project::from_args(std::env::args_os().skip(2).collect()) {
            Ok(result) => println!("{result}"),
            Err(error) => {
                eprintln!("{error}");
                std::process::exit(1);
            }
        }
        return;
    }
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--edit-media")) {
        if let Err(message) = local_media::from_args(std::env::args_os().skip(2).collect()) {
            eprintln!("{message}");
            std::process::exit(1);
        }
        return;
    }
    #[cfg(windows)]
    let Some(_workbench) = (match workbench_instance::acquire(
        std::env::args_os().any(|a| a == "--switch-workspace"),
    ) {
        Ok(instance) => instance,
        Err(error) => report_fatal_startup(None, "无法激活工作台窗口", &error.to_string()),
    }) else {
        return;
    };
    let paths = match storage_paths::AppPaths::initialize() {
        Ok(paths) => paths,
        Err(error) => report_fatal_startup(None, "KK Design 无法初始化用户数据目录", &error),
    };
    let comfy_process = comfy_runtime::ComfyRuntime::with_logs(paths.root.join("logs/comfyui"));
    let authority = match native_root_authority::NativeRootAuthority::elect(&paths) {
        Ok(Some(authority)) => authority,
        Ok(None) => {
            if let Err(error) =
                tauri::async_runtime::block_on(native_activation::activate_existing(
                    &paths.root,
                    std::time::Duration::from_secs(10),
                ))
            {
                report_fatal_startup(Some(&paths.root), "KK Design 无法唤醒已运行窗口", &error);
            }
            return;
        }
        Err(error) => report_fatal_startup(Some(&paths.root), "KK Design 无法取得仓库所有权", &error),
    };
    let (memory_path, legacy_memory_path) = memory_paths(paths.memory.clone(), paths.isolated);
    let config_path = paths.config;
    let conversations_path = paths.conversations;
    let assets = Arc::clone(&authority.assets);
    // Legacy memory is validated and migrated only when enabled memory is first read.
    let task_host = Arc::clone(&authority.task_host);
    let event_bus = match event_bus::EventBus::open(&paths.root.join("events.db")) {
        Ok(bus) => Arc::new(bus),
        Err(error) => report_fatal_startup(
            Some(&paths.root),
            "KK Design 无法初始化 EventBus 数据库",
            &error.to_string(),
        ),
    };
    let idle_weak = Arc::downgrade(&event_bus);
    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(30));
        interval.tick().await;
        loop {
            interval.tick().await;
            let Some(bus) = idle_weak.upgrade() else {
                break;
            };
            if bus.pending_appends_count() > 0 {
                let _ = tokio::task::spawn_blocking(move || {
                    let _ = bus.checkpoint();
                })
                .await;
            }
        }
    });
    let command_bus = Arc::new(command_bus::CommandBus::new());
    let setup_command_bus = Arc::clone(&command_bus);
    let setup_task_host = Arc::clone(&task_host);
    let setup_event_bus = Arc::clone(&event_bus);
    let activation = match tauri::async_runtime::block_on(native_activation::ActivationServer::start(
        Arc::clone(&authority),
    )) {
        Ok(server) => server,
        Err(error) => report_fatal_startup(
            Some(&paths.root),
            "KK Design 无法启动窗口激活服务",
            &error,
        ),
    };
    let focus = Arc::clone(&activation.focus);

    let config = if config_path.exists() {
        fs::read_to_string(&config_path)
            .ok()
            .and_then(|s| serde_json::from_str::<AppConfig>(&s).ok())
            .map(|mut c| {
                c.api_key = String::new();
                c
            }) // RISK-005：不载入历史明文密钥
            .unwrap_or_default()
    } else {
        AppConfig::default()
    };

    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.plugin(desktop_update::plugin().expect("无法读取当前安装目录"));
    builder
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            app.manage(cli_runtime::CliRuntime::new(
                app.path().resource_dir()?.join("agent-runtime"),
            ));
            let owner = app.handle().clone();
            focus.register(Arc::new(move || {
                let owner = owner.clone();
                let (sender, receiver) = std::sync::mpsc::sync_channel(1);
                let focus_handle = owner.clone();
                owner
                    .run_on_main_thread(move || {
                        let result = (|| {
                            let window = focus_handle
                                .get_webview_window("main")
                                .ok_or_else(|| "窗口未就绪".to_string())?;
                            window.show().map_err(|_| "无法显示窗口".to_string())?;
                            window
                                .unminimize()
                                .map_err(|_| "无法恢复窗口".to_string())?;
                            #[cfg(target_os = "windows")]
                            {
                                let hwnd = window.hwnd().map_err(|_| "无法读取窗口".to_string())?;
                                // Respect the foreground lock; tao's focus fallback injects Alt input.
                                if unsafe {
                                    windows_sys::Win32::UI::WindowsAndMessaging::SetForegroundWindow(
                                        hwnd.0,
                                    )
                                } == 0
                                {
                                    window
                                        .request_user_attention(Some(
                                            tauri::UserAttentionType::Informational,
                                        ))
                                        .map_err(|_| "无法提示窗口".to_string())?;
                                }
                                Ok(())
                            }
                            #[cfg(not(target_os = "windows"))]
                            window.set_focus().map_err(|_| "无法激活窗口".to_string())
                        })();
                        let _ = sender.send(result);
                    })
                    .map_err(|_| "io: 窗口激活调度失败".to_string())?;
                receiver
                    .recv_timeout(std::time::Duration::from_secs(2))
                    .map_err(|_| "io: 窗口激活超时".to_string())?
            }))?;

            let preemption_app = app.handle().clone();
            let preemption_task_host = Arc::clone(&setup_task_host);
            let preemption_event_bus = Arc::clone(&setup_event_bus);
            setup_command_bus.set_preemption_hook(move |target, task_id| {
                let _ = preemption_task_host.cancel(task_id);
                let _ = preemption_event_bus.append_event(event_bus::AppendEventInput {
                    event_type: "agent.task.cancelled".to_string(),
                    target_node_id: target.to_string(),
                    actor: Some("system".to_string()),
                    payload: Some(serde_json::json!({
                        "taskId": task_id,
                        "targetNodeId": target,
                        "reason": "designer_override",
                    })),
                    ..Default::default()
                });
                let _ = preemption_event_bus.append_event(event_bus::AppendEventInput {
                    event_type: "canvas.node.override".to_string(),
                    target_node_id: target.to_string(),
                    actor: Some("designer".to_string()),
                    payload: Some(serde_json::json!({
                        "targetNodeId": target,
                        "actor": "designer",
                        "taskId": task_id,
                        "overriddenState": "generating",
                    })),
                    ..Default::default()
                });
                let _ = preemption_app.emit(
                    "task.cancelled",
                    serde_json::json!({
                        "taskId": task_id,
                        "nodeId": target,
                        "actor": "designer",
                    }),
                );
            });

            Ok(())
        })
        .manage(Mutex::new(Some(activation)))
        .manage(Arc::clone(&authority))
        .manage(agent_runtime::AgentRuntime::new(
            paths
                .tasks
                .parent()
                .expect("data root")
                .join("app")
                .join("agent"),
        ))
        .manage(provider_model_requests::ModelRequests::default())
        .manage(Arc::new(local_models::LocalModelManager::new(
            paths.root.join("models"),
        )))
        .manage(director_pairing::Pairings::default())
        .manage(comfy_process)
        .manage(inbound_mcp::InboundProjectRoot::default())
        .manage(AppState {
            library_files_path: paths.creation.with_file_name("library-files.sqlite3"),
            providers: Arc::new(provider_config::ProviderConfigRepository::new(
                config_path.with_file_name("connections.json"),
            )),
            config: Mutex::new(config),
            config_path,
            conversations_path,
            memory_path,
            legacy_memory_path,
            creation: Arc::clone(&authority.snapshots),
            assets,
            task_host,
            command_bus,
            event_bus,
            restored_roots: Mutex::new(std::collections::HashSet::new()),
        })
        .invoke_handler(tauri::generate_handler![
            minimax_commands::minimax_workspaces,
            minimax_models::minimax_models,
            minimax_commands::minimax_open,
            minimax_save::minimax_save_source,
            minimax_save::minimax_source_bound,
            minimax_commands::minimax_shared_roots,
            minimax_commands::minimax_relink,
            minimax_export::minimax_export,
            minimax_export::minimax_preflight_exchange,
            minimax_export::minimax_publish_exchange,
            minimax_export::minimax_discard_exchange,
            minimax_export::minimax_publish_assets,
            detect_local_hardware,
            local_models::commands::local_model_choose_directory,
            local_models::commands::local_model_prepare_install,
            local_models::commands::local_model_install,
            local_models::commands::local_model_cancel,
            local_models::commands::local_model_status,
            local_models::commands::local_model_current,
            local_models::commands::local_model_list_installed,
            local_models::commands::local_model_inspect,
            local_models::commands::local_model_associate,
            local_models::commands::local_model_runtime_status,
            local_models::commands::local_model_start,
            local_models::commands::local_model_stop,
            memory_storage_info,
            agent_runtime::agent_runtime_start,
            inbound_mcp::configure_inbound_mcp,
            inbound_mcp::select_inbound_mcp_project,
            agent_runtime::agent_runtime_status,
            agent_runtime::agent_runtime_stop,
            ego_browser::ego_browser_status,
            ego_browser::ego_browser_open,
            browser_runtime::browser_external_status,
            browser_runtime::browser_external_open,
            credential_set,
            credential_get,
            provider_models_prepare,
            provider_models_cancel,
            provider_models_release,
            provider_models_fetch,
            task_host::vision::provider_vision_caption,
            provider_billing_read,
            provider_public_pricing,
            provider_network_preferences,
            save_provider_network_preferences,
            provider_network_routes,
            cli_runtime::cli_inspect,
            cli_runtime::cli_begin,
            cli_runtime::cli_operation_state,
            cli_runtime::cli_cancel,
            cli_runtime::cli_bridge_start,
            cli_runtime::cli_bridge_state,
            cli_runtime::cli_bridge_stop,
            credential_delete,
            get_config,
            set_config,
            read_creation_snapshot,
            read_provider_config,
            write_provider_config,
            commit_provider_connection,
            asset_store,
            library_files::store_library_file,
            library_files::list_library_files,
            library_files::read_library_file,
            asset_read,
            asset_open_pdf,
            design_ocr::recognize_design_png,
            local_media::edit_local_media,
            code_project::manage_code_project,
            local_media::project::edit_clip_project,
            presentation_preview::open_presentation_preview,
            director_stage::open_director_stage,
            director_pairing::director_pair,
            director_pairing::director_pair_answer,
            director_pairing::director_pair_close,
            desktop_update::desktop_update_enabled,
            system_preferences::desktop_startup,
            system_preferences::desktop_task_awake,
            asset_list,
            get_storage_root,
            write_creation_snapshot,
            export_project_package,
            preflight_project_package,
            import_project_package,
            open_restored_project_package,
            test_connection,
            list_conversations,
            save_conversation,
            delete_conversation,
            memory_read,
            memory_write,
            scoped_memory::memory_read_scoped,
            scoped_memory::memory_write_scoped,
            scoped_memory::memory_list_namespaces,
            scoped_memory::memory_reset_scoped,
            visual_dna::visual_dna_read,
            visual_dna::visual_dna_write,
            memory_reset_identity,
            chat_completion,
            chat_completion_stream,
            comfyui_check_connection,
            comfyui_queue_prompt,
            comfyui_get_history,
            comfyui_scan_directory,
            comfy_runtime::comfyui_start_process,
            comfy_runtime::comfyui_stop_process,
            comfy_runtime::comfyui_process_status,
            comfy_transport::comfyui_http_json,
            comfy_transport::comfyui_read_output,
            comfy_editor_bridge::comfyui_install_editor_bridge,
            task_host_submit,
            task_host_read,
            task_host_get,
            task_host_list,
            task_host_cancel,
            command_bus_dispatch,
            agent_mutation_begin,
            agent_mutation_end,
            event_bus_append,
            event_bus_query,
            event_bus_checkpoint,
            event_bus_prune,
            concurrency_lock_node,
            concurrency_preempt_node,
            concurrency_is_locked,
        ])
        .build(tauri::generate_context!())
        .expect("error while building KK Design application")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                app.state::<agent_runtime::AgentRuntime>().shutdown();
                app.state::<cli_runtime::CliRuntime>().shutdown();
                if let Some(state) = app.try_state::<AppState>() {
                    let _ = state.event_bus.checkpoint();
                }
                if let Some(activation) = app
                    .state::<Mutex<Option<native_activation::ActivationServer>>>()
                    .lock()
                    .ok()
                    .and_then(|mut server| server.take())
                {
                    tauri::async_runtime::block_on(activation.shutdown());
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{test_connection, test_connection_with_client};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[tokio::test]
    async fn provider_error_body_does_not_cross_connection_command() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut request = [0; 4096];
            socket.read(&mut request).await.unwrap();
            let body = r#"{"error":"private-prompt api-key-test-only signed-url-test-only"}"#;
            let response = format!(
                "HTTP/1.1 429 Too Many Requests\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(), body
            );
            socket.write_all(response.as_bytes()).await.unwrap();
        });
        let result = tokio::time::timeout(
            std::time::Duration::from_secs(5),
            test_connection_with_client(
                reqwest::Client::builder().no_proxy().build().unwrap(),
                format!("http://{address}"),
                "dummy-key".into(),
                None,
            ),
        )
        .await
        .unwrap()
        .unwrap();
        server.abort();
        let _ = server.await;
        assert!(!result.success);
        assert!(result.message.contains("429"));
        for sensitive in [
            "private-prompt",
            "api-key-test-only",
            "signed-url-test-only",
        ] {
            assert!(!result.message.contains(sensitive));
        }
    }

    #[tokio::test]
    async fn provider_invalid_url_does_not_echo_connection_details() {
        let result = test_connection(
            "unsupported-protocol://private-provider-token.invalid".into(),
            "dummy-key".into(),
            None,
        )
        .await
        .unwrap_err();
        assert!(!result.contains("private-provider-token"));
        assert!(!result.contains("unsupported-protocol"));
        assert!(!result.is_empty());
    }

    #[test]
    fn test_concurrency_lock_and_preemption_lifecycle() {
        let bus = crate::command_bus::CommandBus::new();
        let target = "node-preempt-test-1";
        let task_id = "agent-task-99";

        assert!(!bus.is_locked(target));

        // Acquire lock
        bus.acquire_lock(target, task_id, crate::command_bus::Actor::Agent)
            .expect("lock acquire should succeed");
        assert!(bus.is_locked(target));

        // Second acquire fails
        let second_err = bus
            .acquire_lock(target, "another-task", crate::command_bus::Actor::Agent)
            .expect_err("second agent lock should fail");
        assert_eq!(second_err.code, "ERR_NODE_LOCKED");

        // Release lock
        bus.release_lock(target);
        assert!(!bus.is_locked(target));
    }

    #[test]
    fn test_preemption_hook_fires_and_records_cancellation() {
        use std::sync::atomic::{AtomicBool, Ordering};

        let bus = std::sync::Arc::new(crate::command_bus::CommandBus::new());
        let target = "node-preempt-hook-test";
        let task_id = "agent-task-hook-42";
        let hook_fired = std::sync::Arc::new(AtomicBool::new(false));

        let hook_fired_clone = std::sync::Arc::clone(&hook_fired);
        bus.set_preemption_hook(move |t, tid| {
            if t == "node-preempt-hook-test" && tid == "agent-task-hook-42" {
                hook_fired_clone.store(true, Ordering::SeqCst);
            }
        });

        bus.acquire_lock(target, task_id, crate::command_bus::Actor::Agent)
            .unwrap();
        assert!(bus.is_locked(target));

        // Designer dispatches command on locked node
        let designer_cmd = crate::command_bus::Command {
            id: "cmd-designer-move".to_string(),
            r#type: "canvas.node.move".to_string(),
            target: target.to_string(),
            payload: serde_json::json!({ "x": 100, "y": 200 }),
            actor: crate::command_bus::Actor::Designer,
            base_rev: 0,
            batch_id: None,
            idempotency_key: None,
        };

        let res = bus
            .dispatch(designer_cmd)
            .expect("designer dispatch must succeed");
        assert!(res.success);
        assert!(!bus.is_locked(target));
        assert!(hook_fired.load(Ordering::SeqCst));
    }
}

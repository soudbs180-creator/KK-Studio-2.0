#[path = "minimax_export_index.rs"]
pub(crate) mod index;
#[cfg(test)]
#[path = "minimax_export_tests.rs"]
mod tests;
use crate::{
    asset_storage::{io, validation, AssetRepository},
    AppState,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs,
    io::{Read, Seek, Write},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use uuid::Uuid;
use zip::{write::SimpleFileOptions, ZipWriter};

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Exchange {
    pub(crate) name: String,
    pub(crate) exported_at: String,
    pub(crate) nodes: Vec<Node>,
    pub(crate) edges: Vec<Edge>,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Node {
    pub(crate) id: String,
    pub(crate) name: String,
    pub(crate) kind: String,
    pub(crate) asset_id: Option<String>,
    pub(crate) prompt: Option<String>,
    #[serde(default)]
    pub(crate) text: Option<String>,
    #[serde(default)]
    pub(crate) size: Option<Size>,
    #[serde(default)]
    pub(crate) parent_id: Option<String>,
    #[serde(default)]
    pub(crate) hidden: bool,
    #[serde(default)]
    pub(crate) z_index: Option<i64>,
    pub(crate) collapsed: Option<bool>,
    pub(crate) background_color: Option<String>,
    pub(crate) x: f64,
    pub(crate) y: f64,
}
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Size {
    pub(crate) width: f64,
    pub(crate) height: f64,
}
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Edge {
    pub(crate) id: String,
    pub(crate) source: String,
    pub(crate) target: String,
}
pub(crate) fn media_extension(mime: Option<&str>) -> Result<&'static str, String> {
    Ok(match mime {
        Some("image/jpeg") => "jpg",
        Some("image/png") => "png",
        Some("image/webp") => "webp",
        Some("image/gif") => "gif",
        Some("video/mp4") => "mp4",
        Some("video/webm") => "webm",
        Some("audio/wav") => "wav",
        Some("audio/mpeg") => "mp3",
        Some("audio/ogg") => "ogg",
        _ => return Err("原件类型尚未支持".into()),
    })
}
pub(crate) fn publish_original(
    root: &Path,
    id: &str,
    assets: &AssetRepository,
) -> Result<bool, String> {
    validation::asset_id(id)?;
    let original = assets.read(id)?.ok_or("缺少归档原件")?;
    let sha = original.metadata["sha256"].as_str().ok_or("素材摘要缺失")?;
    let ext = media_extension(original.metadata["mime"].as_str())?;
    let target = root.join(format!("{id}.{ext}"));
    let existing = || -> Result<bool, String> {
        match io::read(&target, validation::MAX_BYTES)? {
            Some(bytes) if validation::hash(&bytes) == sha => Ok(true),
            Some(_) => Err("共享目录内已有同名但内容不同的文件".into()),
            None => Ok(false),
        }
    };
    if existing()? {
        return Ok(false);
    }
    let bytes = STANDARD.decode(original.data_base64).map_err(io::error)?;
    let temp = root.join(format!(".kk-share-{}.tmp", uuid::Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(&temp)
        .map_err(io::error)?;
    let result = (|| {
        file.write_all(&bytes).map_err(io::error)?;
        file.sync_all().map_err(io::error)?;
        drop(file);
        match fs::hard_link(&temp, &target) {
            Ok(()) => Ok(true),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists && existing()? => Ok(false),
            Err(e) => Err(io::error(e)),
        }
    })();
    let _ = fs::remove_file(&temp);
    result
}

#[tauri::command]
pub async fn minimax_publish_assets(
    app: AppHandle,
    state: State<'_, AppState>,
    ids: Vec<String>,
) -> Result<Option<(usize, usize)>, String> {
    if ids.len() > 500 {
        return Err("一次最多共享 500 份素材".into());
    }
    let assets = state.assets.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(dir) = app
            .dialog()
            .file()
            .set_title("选择共享素材目录")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let root = dunce::canonicalize(dir.into_path().map_err(|_| "请选择本机目录")?)
            .map_err(io::error)?;
        let mut added = 0;
        let mut reused = 0;
        for id in ids.into_iter().collect::<std::collections::BTreeSet<_>>() {
            match publish_original(&root, &id, &assets) {
                Ok(true) => added += 1,
                Ok(false) => reused += 1,
                Err(e) => return Err(format!("已写入 {added} 份、复用 {reused} 份。{e}")),
            }
        }
        Ok(Some((added, reused)))
    })
    .await
    .map_err(|_| "共享素材任务中断")?
}

#[derive(Clone, Copy, Deserialize, Serialize)]
pub enum TargetVersion {
    #[serde(rename = "4.0.16.169")]
    Current,
    #[serde(rename = "4.0.15")]
    Previous,
}

#[derive(Serialize)]
struct ExportBlocker {
    id: Option<String>,
    message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportPreflight {
    target_version: TargetVersion,
    revision: u64,
    objects: usize,
    edges: usize,
    blockers: Vec<ExportBlocker>,
    fingerprint: Option<String>,
    #[serde(skip)]
    originals: BTreeMap<String, ApprovedOriginal>,
}

#[derive(Serialize)]
struct ApprovedOriginal {
    sha256: String,
    mime: String,
}

const MAX_UNPACKED_BYTES: u64 = 2 * 1024 * 1024 * 1024;

fn document_text(node: &Node) -> Option<&str> {
    node.text
        .as_deref()
        .filter(|text| !text.trim().is_empty() && text.len() <= 256 * 1024)
}

fn preflight(
    project: &Exchange,
    project_id: &str,
    target_version: TargetVersion,
    revision: u64,
    assets: &AssetRepository,
) -> Result<ExportPreflight, String> {
    let mut blockers = Vec::new();
    let mut block = |id: Option<&str>, message: &str| {
        blockers.push(ExportBlocker {
            id: id.map(str::to_owned),
            message: message.into(),
        });
    };
    if project.nodes.len() > 500 || project.edges.len() > 2000 {
        block(None, "单页交换最多支持 500 个对象和 2,000 条连线。");
    } else if !validation::utc_date(&project.exported_at) {
        block(None, "导出时间无效。");
    } else {
        let mut nodes = HashMap::new();
        let mut originals = BTreeMap::new();
        let mut layers = HashSet::new();
        let mut media_bytes = 0;
        for (layer, node) in project.nodes.iter().enumerate() {
            let id = Some(node.id.as_str());
            if node.id.is_empty()
                || node.id.len() > 180
                || nodes.insert(node.id.as_str(), node.kind.as_str()).is_some()
                || !node.x.is_finite()
                || !node.y.is_finite()
            {
                block(id, "对象 ID 或位置无效。");
            }
            let z_index = node.z_index.unwrap_or(layer as i64);
            if z_index.unsigned_abs() > 9_007_199_254_740_991
                || !layers.insert((node.parent_id.as_deref(), z_index))
            {
                block(id, "同层对象的堆叠顺序重复或无效。");
            }
            if node.size.as_ref().is_some_and(|s| {
                !s.width.is_finite() || !s.height.is_finite() || s.width <= 0.0 || s.height <= 0.0
            }) {
                block(id, "对象尺寸无效。");
            }
            if node
                .prompt
                .as_ref()
                .is_some_and(|text| text.encode_utf16().count() > 20_000)
            {
                block(id, "对象提示词超过导入限制。");
            }
            match (node.kind.as_str(), node.asset_id.as_deref()) {
                ("image", Some(asset_id)) => {
                    let asset = originals.entry(asset_id).or_insert_with(|| {
                        let original = assets.read(asset_id).ok().flatten()?;
                        let mime = original.metadata["mime"].as_str()?;
                        if !mime.starts_with("image/") || media_extension(Some(mime)).is_err() {
                            return None;
                        }
                        let encoded = original.data_base64.as_bytes();
                        let padding = encoded
                            .iter()
                            .rev()
                            .take_while(|byte| **byte == b'=')
                            .count();
                        media_bytes += (encoded.len() / 4 * 3 - padding) as u64;
                        Some(ApprovedOriginal {
                            sha256: original.metadata["sha256"].as_str()?.to_owned(),
                            mime: mime.to_owned(),
                        })
                    });
                    if asset.is_none() {
                        block(id, "图片归档原件缺失、已变化或格式不受支持。");
                    }
                    if media_bytes >= MAX_UNPACKED_BYTES {
                        block(None, "归档原件已达到 2 GiB 导入限制。");
                        break;
                    }
                }
                ("image", None) => block(id, "图片没有归档原件。"),
                ("text", None) if document_text(node).is_some() => {}
                ("text", None) => block(id, "Markdown 内容为空或超过 256 KiB。"),
                ("group", None) if node.parent_id.is_none() => {}
                ("group", None) => block(id, "交换工程只支持单层分组。"),
                _ => block(id, "对象类型不支持可编辑交换。"),
            }
        }
        for node in &project.nodes {
            if node
                .parent_id
                .as_deref()
                .is_some_and(|parent| parent == node.id || nodes.get(parent) != Some(&"group"))
            {
                block(Some(&node.id), "对象的父组引用无效。");
            }
        }
        let mut edge_ids = HashSet::new();
        for edge in &project.edges {
            if edge.id.is_empty()
                || edge.id.len() > 180
                || !edge_ids.insert(&edge.id)
                || edge.source == edge.target
                || !nodes.contains_key(edge.source.as_str())
                || !nodes.contains_key(edge.target.as_str())
            {
                block(Some(&edge.id), "连线 ID 或端点无效。");
            }
        }
        if blockers.is_empty() {
            let originals: BTreeMap<_, _> = originals
                .into_iter()
                .filter_map(|(id, original)| original.map(|original| (id.to_owned(), original)))
                .collect();
            let bytes =
                serde_json::to_vec(&(project_id, target_version, revision, project, &originals))
                    .map_err(io::error)?;
            return Ok(ExportPreflight {
                target_version,
                revision,
                objects: project.nodes.len(),
                edges: project.edges.len(),
                blockers,
                fingerprint: Some(validation::hash(&bytes)),
                originals,
            });
        }
    }
    Ok(ExportPreflight {
        target_version,
        revision,
        objects: project.nodes.len(),
        edges: project.edges.len(),
        blockers,
        fingerprint: None,
        originals: BTreeMap::new(),
    })
}

fn check_revision(
    creation: &crate::creation_storage::SnapshotRepository,
    project_id: &str,
    revision: u64,
    exchange: Option<&Exchange>,
) -> Result<(), String> {
    let read = creation.read()?;
    let stored = revision_project(&read, project_id, revision)?;
    if exchange.is_some_and(|exchange| !matches_saved_canvas(stored, exchange)) {
        return Err("预检对象与已保存画布不一致，请重新预检。".into());
    }
    Ok(())
}

fn revision_project<'a>(
    read: &'a crate::creation_storage::ReadResult,
    project_id: &str,
    revision: u64,
) -> Result<&'a Value, String> {
    let current = || {
        let snapshot = read.snapshot.as_ref()?;
        if read.read_only_reason.is_some() || snapshot["revision"].as_u64() != Some(revision) {
            return None;
        }
        snapshot["projects"]
            .as_array()?
            .iter()
            .find(|p| p["id"].as_str() == Some(project_id) && p["trashedAt"].is_null())
    };
    current().ok_or_else(|| "工程已变化或尚未保存，请重新预检。".into())
}

fn matches_saved_canvas(stored: &Value, exchange: &Exchange) -> bool {
    let canvas = &stored["canvas"];
    let Some(items) = stored["items"].as_array() else {
        return false;
    };
    let legacy = stored.get("canvas").is_none();
    let default_edges = legacy.then(|| {
        // Match createProjectCanvas for snapshots predating stored canvases.
        let has_item = |id| items.iter().any(|item| item["id"].as_str() == Some(id));
        ["video1", "video2"]
            .into_iter()
            .filter(|id| has_item("image") && has_item(id))
            .map(|id| json!({"id": format!("connector-{id}"), "source": "image", "target": id}))
            .collect::<Vec<_>>()
    });
    let Some(edges) = canvas["edges"].as_array().or(default_edges.as_ref()) else {
        return false;
    };
    let groups = canvas["groups"].as_array().map_or(&[][..], Vec::as_slice);
    if stored["name"].as_str() != Some(exchange.name.as_str())
        || items.len() + groups.len() != exchange.nodes.len()
        || edges.len() != exchange.edges.len()
    {
        return false;
    }
    let nodes: HashMap<_, _> = exchange
        .nodes
        .iter()
        .map(|node| (node.id.as_str(), node))
        .collect();
    let mut parents = HashMap::new();
    for group in groups {
        let Some(id) = group["id"].as_str() else {
            return false;
        };
        if nodes.get(id).is_none_or(|node| node.kind != "group") {
            return false;
        }
        let Some(members) = group["itemIds"].as_array() else {
            return false;
        };
        for member in members {
            let Some(member) = member.as_str() else {
                return false;
            };
            if parents.insert(member, id).is_some() {
                return false;
            }
        }
    }
    for (index, item) in items.iter().enumerate() {
        let Some(id) = item["id"].as_str() else {
            return false;
        };
        let Some(node) = nodes.get(id) else {
            return false;
        };
        let parent_id = parents.get(id).copied();
        if node.parent_id.as_deref() != parent_id
            || item["kind"].as_str() != Some(node.kind.as_str())
            || item["title"].as_str() != Some(node.name.as_str())
            || item["assetId"].as_str() != node.asset_id.as_deref()
            || item["prompt"].as_str() != node.prompt.as_deref()
            || item["result"]["text"].as_str() != node.text.as_deref()
        {
            return false;
        }
        if legacy {
            if (node.x, node.y) != legacy_canvas_position(id, item, index) {
                return false;
            }
            continue;
        }
        let origin = parent_id.and_then(|id| nodes.get(id));
        let position = &canvas["positions"][id];
        // Child coordinates are exported relative to the frame origin. Use
        // the same subtraction from the stored world position as the renderer.
        if position["x"]
            .as_f64()
            .map(|x| x - origin.map_or(0.0, |node| node.x))
            != Some(node.x)
            || position["y"]
                .as_f64()
                .map(|y| y - origin.map_or(0.0, |node| node.y))
                != Some(node.y)
        {
            return false;
        }
    }
    let by_id: HashMap<_, _> = exchange
        .edges
        .iter()
        .map(|edge| (edge.id.as_str(), edge))
        .collect();
    edges.iter().all(|stored| {
        stored["id"]
            .as_str()
            .and_then(|id| by_id.get(id))
            .is_some_and(|edge| {
                stored["source"].as_str() == Some(edge.source.as_str())
                    && stored["target"].as_str() == Some(edge.target.as_str())
            })
    })
}

fn legacy_canvas_position(id: &str, item: &Value, index: usize) -> (f64, f64) {
    match id {
        "image" => (82.0, 107.0),
        "video1" => (709.0, 104.0),
        "video2" => (709.0, 397.0),
        _ => {
            // Editable ZIPs support image and text. Match the old renderer's
            // horizontal adjustment for result cards with an image composer.
            let has_image_composer = matches!(item["kind"].as_str(), Some("image" | "video"))
                && item["result"].is_object()
                && item["referenceOnly"] != true;
            let left = if has_image_composer {
                -136.0
                    * (item["canvasPresentation"]["width"]
                        .as_f64()
                        .unwrap_or(652.0)
                        / 652.0)
            } else {
                0.0
            };
            (
                82.0 + (index % 2) as f64 * 650.0 - left,
                107.0 + (index / 2) as f64 * 520.0,
            )
        }
    }
}

#[tauri::command(rename_all = "camelCase")]
pub async fn minimax_preflight_exchange(
    state: State<'_, AppState>,
    project_id: String,
    project: Exchange,
    target_version: TargetVersion,
    revision: u64,
) -> Result<ExportPreflight, String> {
    let creation = state.creation.clone();
    let assets = state.assets.clone();
    tauri::async_runtime::spawn_blocking(move || {
        check_revision(&creation, &project_id, revision, Some(&project))?;
        let report = preflight(&project, &project_id, target_version, revision, &assets)?;
        check_revision(&creation, &project_id, revision, None)?;
        Ok(report)
    })
    .await
    .map_err(|_| "导出预检任务中断")?
}

type EntryChecksums = BTreeMap<String, (u64, String)>;

fn add_entry(
    zip: &mut ZipWriter<fs::File>,
    checks: &mut EntryChecksums,
    path: &str,
    bytes: &[u8],
    options: SimpleFileOptions,
) -> Result<(), String> {
    zip.start_file(path, options).map_err(io::error)?;
    zip.write_all(bytes).map_err(io::error)?;
    checks.insert(
        path.to_owned(),
        (bytes.len() as u64, validation::hash(bytes)),
    );
    Ok(())
}

fn verify_stage(file: &mut fs::File, checks: &EntryChecksums) -> Result<(), String> {
    let mut archive = zip::ZipArchive::new(file).map_err(io::error)?;
    if archive.len() != checks.len() {
        return Err("暂存工程包的成员数量不符。".into());
    }
    let mut remaining = MAX_UNPACKED_BYTES;
    for (name, (size, sha)) in checks {
        let mut entry = archive.by_name(name).map_err(io::error)?;
        if entry.size() != *size || *size > remaining || *size > 256 * 1024 * 1024 {
            return Err(format!("工程成员大小不匹配或超过导入限制：{name}"));
        }
        remaining -= size;
        let mut digest = Sha256::new();
        if std::io::copy(&mut std::io::Read::take(&mut entry, size + 1), &mut digest)
            .map_err(io::error)?
            != *size
            || format!("{:x}", digest.finalize()) != *sha
        {
            return Err(format!("工程成员回读校验失败：{name}"));
        }
    }
    Ok(())
}

#[cfg(test)]
pub fn write(path: &Path, project: Exchange, assets: &AssetRepository) -> Result<(), String> {
    write_checked(path, project, assets, || Ok(()))
}

#[cfg(test)]
fn write_checked(
    path: &Path,
    project: Exchange,
    assets: &AssetRepository,
    before_publish: impl FnOnce() -> Result<(), String>,
) -> Result<(), String> {
    let staged = stage_zip(path, project, assets, None)?;
    before_publish()?;
    staged.publish()
}

struct StagedZip {
    path: PathBuf,
    target: PathBuf,
    seal: Option<(u64, [u8; 32])>,
}

impl Drop for StagedZip {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

impl StagedZip {
    fn publish(self) -> Result<(), String> {
        let (len, expected) = self.seal.ok_or("暂存工程包尚未校验。")?;
        let mut staged_file = open_stage(&self.path)?;
        if archive_digest(&mut staged_file, len)? != expected {
            return Err("暂存工程包在发布前发生变化。".into());
        }
        // On Windows this handle denies write and delete sharing until the
        // validated path is linked. Drop it before removing the staging name.
        fs::hard_link(&self.path, &self.target).map_err(|e| {
            if e.kind() == std::io::ErrorKind::AlreadyExists {
                "目标文件已存在，请另选新文件名".to_owned()
            } else {
                io::error(e)
            }
        })
    }
}

fn open_stage(path: &Path) -> Result<fs::File, String> {
    if !io::checked_metadata(path)?.is_some_and(|metadata| metadata.is_file()) {
        return Err("暂存工程包已丢失或不是文件。".into());
    }
    let mut options = fs::OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const SHARE_READ: u32 = 1;
        options.share_mode(SHARE_READ);
    }
    options.open(path).map_err(io::error)
}

fn archive_digest(file: &mut fs::File, expected_len: u64) -> Result<[u8; 32], String> {
    file.rewind().map_err(io::error)?;
    let mut digest = Sha256::new();
    if std::io::copy(&mut file.take(expected_len + 1), &mut digest).map_err(io::error)?
        != expected_len
    {
        return Err("暂存工程包大小发生变化。".into());
    }
    Ok(digest.finalize().into())
}

fn stage_zip(
    path: &Path,
    project: Exchange,
    assets: &AssetRepository,
    approved_originals: Option<&BTreeMap<String, ApprovedOriginal>>,
) -> Result<StagedZip, String> {
    if project.nodes.len() > 500 || project.edges.len() > 2000 {
        return Err("画布超出可交换范围".into());
    }
    if !validation::utc_date(&project.exported_at) {
        return Err("导出时间无效".into());
    }
    let parent = path.parent().ok_or("请选择输出目录")?;
    let stage = parent.join(format!(".kk-export-{}.tmp", uuid::Uuid::new_v4()));
    let file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&stage)
        .map_err(io::error)?;
    let mut staged = StagedZip {
        path: stage,
        target: path.to_owned(),
        seal: None,
    };
    (|| -> Result<(), String> {
        let mut z = ZipWriter::new(file);
        let mut checks = EntryChecksums::new();
        let options =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        let db = index::create()?;
        let mut originals = HashMap::new();
        let mut ids = HashSet::new();
        let mut nodes = vec![];
        let mut aliases = HashMap::<String, String>::new();
        let mut v3_nodes = serde_json::Map::new();
        for (layer, n) in project.nodes.into_iter().enumerate() {
            if n.id.is_empty()
                || n.id.len() > 180
                || !ids.insert(n.id.clone())
                || !n.x.is_finite()
                || !n.y.is_finite()
            {
                return Err("节点标识或位置无效".into());
            }
            if n.size.as_ref().is_some_and(|s| {
                !s.width.is_finite() || !s.height.is_finite() || s.width <= 0.0 || s.height <= 0.0
            }) {
                return Err("画布对象尺寸无效".into());
            }
            let size = n
                .size
                .as_ref()
                .map(|s| json!({"width":s.width,"height":s.height}))
                .unwrap_or_else(|| json!({"width":360,"height":230}));
            let mut v3 = json!({"id":n.id,"parentId":n.parent_id,"position":{"x":n.x,"y":n.y},"size":size,"zIndex":n.z_index.unwrap_or(layer as i64),"hidden":n.hidden,"kind":"placeholder","expectedKind":n.kind,"draft":null});
            if let Some(prompt) = &n.prompt {
                v3["draft"] = json!({"modelId":null,"prompt":prompt,"params":{},"references":[],"outputCount":1});
            }
            let mut exported = json!({"id":n.id,"type":n.kind,"positions":{"workflow":{"x":n.x,"y":n.y}},"size":size,"data":{"name":n.name}});
            let fallback_text = if n.kind == "text" {
                document_text(&n)
            } else {
                n.prompt.as_deref()
            };
            if let Some(content) = fallback_text {
                exported["data"]["text"] = json!(content)
            }
            if let Some(prompt) = n.prompt.as_deref() {
                exported["data"]["prompt"] = json!(prompt);
            }
            let file = if let Some(id) = n.asset_id {
                validation::asset_id(&id)?;
                if !originals.contains_key(&id) {
                    let asset = assets.read(&id)?.ok_or("缺少归档原件")?;
                    let mime = asset.metadata["mime"].as_str().ok_or("原件缺少类型")?;
                    let relative = format!("media/{id}.{}", media_extension(Some(mime))?);
                    let bytes = STANDARD.decode(asset.data_base64).map_err(io::error)?;
                    if approved_originals.is_some_and(|approved| {
                        approved.get(&id).is_none_or(|original| {
                            original.mime != mime || original.sha256 != validation::hash(&bytes)
                        })
                    }) {
                        return Err("图片归档原件已变化，请重新预检。".into());
                    }
                    let indexed = index::add(
                        &db,
                        &relative,
                        &n.name,
                        mime,
                        &bytes,
                        n.prompt.as_deref(),
                        &project.exported_at,
                    )?;
                    add_entry(&mut z, &mut checks, &relative, &bytes, options)?;
                    originals.insert(id.clone(), (indexed, relative));
                }
                Some(originals[&id].clone())
            } else if n.kind == "text" {
                let content = document_text(&n)
                    .ok_or("Markdown 内容为空或超过 256 KiB。")?
                    .as_bytes();
                let relative = format!("notes/{}.md", validation::hash(n.id.as_bytes()));
                let indexed = index::add(
                    &db,
                    &relative,
                    &n.name,
                    "text/markdown",
                    content,
                    n.prompt.as_deref(),
                    &project.exported_at,
                )?;
                add_entry(&mut z, &mut checks, &relative, content, options)?;
                Some((indexed, relative))
            } else {
                None
            };
            if let Some(((asset_id, version_id), relative)) = file {
                let composition = uuid::Uuid::new_v4().to_string();
                let member = uuid::Uuid::new_v4().to_string();
                db.execute("INSERT INTO compositions(composition_id,name,lifecycle,created_at,updated_at,canvas_id) VALUES(?,?,'active',?,?,'default')",rusqlite::params![composition,index::composition_name(&db,&n.name,"default")?,project.exported_at,project.exported_at]).map_err(io::error)?;
                db.execute("INSERT INTO composition_members(composition_id,member_id,role,resource_id,position) VALUES(?,?,'',?,0)",rusqlite::params![composition,member,asset_id]).map_err(io::error)?;
                v3["kind"] = json!("composition");
                v3.as_object_mut().unwrap().remove("expectedKind");
                v3["compositionId"] = json!(composition);
                v3["activeItem"] =
                    json!({"type":"version","resourceId":asset_id,"versionId":version_id});
                if let Some(first) = aliases.get(&asset_id) {
                    exported["meta"] = json!({"cloneOf":first});
                } else {
                    aliases.insert(asset_id.clone(), n.id.clone());
                }
                exported["type"] = json!("file");
                exported["assetId"] = json!(asset_id);
                exported["data"]["path"] = json!(relative);
                exported["data"]["viewMode"] = json!("preview");
            } else if n.kind == "group" {
                v3["kind"] = json!("frame");
                v3["title"] = json!(n.name);
                v3["collapsed"] = json!(n.collapsed.unwrap_or(false));
                if let Some(color) = n.background_color {
                    v3["backgroundColor"] = json!(color);
                }
                v3.as_object_mut().unwrap().remove("draft");
                v3.as_object_mut().unwrap().remove("expectedKind");
            } else {
                exported["type"] = json!("placeholder");
                exported["expectedKind"] = json!(n.kind);
            }
            v3_nodes.insert(n.id, v3);
            nodes.push(exported);
        }
        let mut edges = vec![];
        for e in project.edges {
            if !ids.contains(&e.source) || !ids.contains(&e.target) {
                return Err("连线引用缺失节点".into());
            }
            edges.push(json!({"id":e.id,"source":e.source,"target":e.target,"type":"derivation"}));
        }
        add_entry(
            &mut z,
            &mut checks,
            ".hilo/index.sqlite",
            &db.serialize(rusqlite::DatabaseName::Main)
                .map_err(io::error)?,
            options,
        )?;
        let state = rusqlite::Connection::open_in_memory().map_err(io::error)?;
        // MiniMax 4.0.15 checks both SQLite header fields and the literal table definitions.
        state.execute_batch(
            "PRAGMA application_id=1212372531; PRAGMA user_version=2;
             CREATE TABLE document (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
             CREATE TABLE receipts (command_id TEXT PRIMARY KEY, request_hash TEXT NOT NULL, applied_revision INTEGER NOT NULL, effects_json TEXT NOT NULL);"
        ).map_err(io::error)?;
        let mut v3_edges = serde_json::Map::new();
        for e in &edges {
            let id = e["id"].as_str().ok_or("连线缺少标识")?;
            if v3_edges
                .insert(
                    id.to_owned(),
                    json!({"id":id,"source":e["source"],"target":e["target"]}),
                )
                .is_some()
            {
                return Err("连线标识重复".into());
            }
        }
        state
            .execute(
                "INSERT INTO document VALUES(1,?)",
                [
                    json!({"schemaVersion":1,"revision":0,"nodes":v3_nodes,"edges":v3_edges})
                        .to_string(),
                ],
            )
            .map_err(io::error)?;
        add_entry(
            &mut z,
            &mut checks,
            ".hilo/canvas-v3/state.sqlite",
            &state
                .serialize(rusqlite::DatabaseName::Main)
                .map_err(io::error)?,
            options,
        )?;
        let documents: [(&str, Value); 6] = [
            (
                ".hilo/canvases.json",
                json!({"version":1,"canvases":[{"id":"default","name":project.name,"createdAt":std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(io::error)?.as_millis() as u64}]}),
            ),
            (
                ".hilo/canvas.json",
                json!({"version":1,"mode":"workflow","hiddenAssetIds":[],"nodes":nodes,"edges":edges}),
            ),
            (".hilo/storage.json", json!({"_version":1})),
            (".hub/aliases.json", json!({"version":1,"entries":[]})),
            (
                ".hub/opencode-export.json",
                json!({"format":"opencode-sessions-v1","exportedAt":project.exported_at,"sourceDirectory":".","sessionCount":0,"sessions":[],"messages":[],"parts":[],"todos":[]}),
            ),
            (
                "manifest.json",
                json!({"magic":"minimax-hub-project","manifestVersion":2,"archiveFormat":2,"name":project.name,"exportedAt":project.exported_at,"sourceDirectory":".","appVersion":env!("CARGO_PKG_VERSION"),"opencodeSessionCount":0,"dedupAliasCount":0}),
            ),
        ];
        for (name, doc) in documents {
            add_entry(
                &mut z,
                &mut checks,
                name,
                &serde_json::to_vec(&doc).map_err(io::error)?,
                options,
            )?;
        }
        z.finish()
            .map_err(io::error)?
            .sync_all()
            .map_err(io::error)?;
        let mut verified = open_stage(&staged.path)?;
        verify_stage(&mut verified, &checks)?;
        let len = verified.metadata().map_err(io::error)?.len();
        staged.seal = Some((len, archive_digest(&mut verified, len)?));
        Ok(())
    })()?;
    Ok(staged)
}

struct PendingExport {
    zip: StagedZip,
    project_id: String,
    revision: u64,
    expires: Instant,
}

static PENDING_EXPORTS: OnceLock<Mutex<HashMap<Uuid, PendingExport>>> = OnceLock::new();
const TICKET_LIFETIME: Duration = Duration::from_secs(15 * 60);

fn pending_exports() -> Result<std::sync::MutexGuard<'static, HashMap<Uuid, PendingExport>>, String>
{
    PENDING_EXPORTS
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .map_err(|_| "无法读取导出暂存状态".into())
}

fn take_ticket(ticket: Uuid) -> Result<Option<PendingExport>, String> {
    let mut pending = pending_exports()?;
    let export = pending.remove(&ticket);
    pending.retain(|_, item| item.expires > Instant::now());
    Ok(export.filter(|item| item.expires > Instant::now()))
}

fn remember_stage(zip: StagedZip, project_id: String, revision: u64) -> Result<Uuid, String> {
    let ticket = Uuid::new_v4();
    let mut pending = pending_exports()?;
    pending.retain(|_, item| item.expires > Instant::now());
    if pending.len() >= 16 {
        return Err("待确认的导出任务过多，请重试。".into());
    }
    pending.insert(
        ticket,
        PendingExport {
            zip,
            project_id,
            revision,
            expires: Instant::now() + TICKET_LIFETIME,
        },
    );
    Ok(ticket)
}

#[tauri::command(rename_all = "camelCase")]
pub async fn minimax_export(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: String,
    project: Exchange,
    target_version: TargetVersion,
    revision: u64,
    fingerprint: String,
    acknowledge_edges: bool,
) -> Result<Option<Uuid>, String> {
    let creation = state.creation.clone();
    let assets = state.assets.clone();
    tauri::async_runtime::spawn_blocking(move || {
        check_revision(&creation, &project_id, revision, None)?;
        if !project.edges.is_empty() && !acknowledge_edges {
            return Err("请确认连线以普通连接导出。".into());
        }
        let Some(file) = app
            .dialog()
            .file()
            .set_file_name("KK Design.zip")
            .add_filter("MiniMax 工程", &["zip"])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let target = file.into_path().map_err(|_| "请选择本机文件")?;
        check_revision(&creation, &project_id, revision, Some(&project))?;
        let checked = preflight(&project, &project_id, target_version, revision, &assets)?;
        if checked.fingerprint.as_deref() != Some(fingerprint.as_str()) {
            return Err("工程对象或素材已变化，请重新预检。".into());
        }
        let zip = stage_zip(&target, project, &assets, Some(&checked.originals))?;
        let ticket = remember_stage(zip, project_id, revision)?;
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(TICKET_LIFETIME).await;
            let _ = take_ticket(ticket);
        });
        Ok(Some(ticket))
    })
    .await
    .map_err(|_| "导出任务中断")?
}

fn publish_exchange(
    creation: &crate::creation_storage::SnapshotRepository,
    export: PendingExport,
) -> Result<(), String> {
    creation.with_read_lease(|read| {
        revision_project(&read, &export.project_id, export.revision)?;
        export.zip.publish()
    })
}

#[tauri::command]
pub async fn minimax_publish_exchange(
    state: State<'_, AppState>,
    ticket: Uuid,
) -> Result<(), String> {
    let creation = state.creation.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let export = take_ticket(ticket)?.ok_or("导出暂存已过期，请重新预检。")?;
        publish_exchange(&creation, export)
    })
    .await
    .map_err(|_| "导出发布任务中断")?
}

#[tauri::command]
pub fn minimax_discard_exchange(ticket: Uuid) -> Result<(), String> {
    drop(take_ticket(ticket)?);
    Ok(())
}

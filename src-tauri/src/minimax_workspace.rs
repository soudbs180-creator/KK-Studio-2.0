use crate::asset_storage::{io, shared::SharedOriginal, validation, AssetRepository};
use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
};

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub name: String,
    pub path: PathBuf,
    pub updated_at: Option<u64>,
    pub cover: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Canvas {
    #[serde(skip)]
    pub file: Option<(String, String, String)>,
    pub workspace_id: String,
    pub workspace_name: String,
    pub library: Vec<Value>,
    pub source_id: String,
    pub fingerprint: String,
    pub name: String,
    pub nodes: Vec<Value>,
    pub edges: Vec<Value>,
    pub groups: Vec<Value>,
    pub tasks: Vec<Value>,
    pub warnings: Vec<String>,
    pub chats: Vec<crate::minimax_chat::Session>,
}

pub fn discover(config: &Path) -> Result<Vec<Workspace>, String> {
    #[derive(Deserialize, Default)]
    struct Index {
        #[serde(default)]
        projects: Vec<Project>,
        #[serde(default, rename = "recentWorkspaces")]
        recent: Vec<Recent>,
    }
    #[derive(Deserialize)]
    struct Recent {
        path: PathBuf,
    }
    #[derive(Deserialize)]
    struct Project {
        name: String,
        #[serde(default, rename = "updatedAt")]
        updated_at: Option<u64>,
        #[serde(default, rename = "workspacePaths")]
        paths: Vec<PathBuf>,
    }
    let Some(bytes) = io::read(config, 16 * 1024 * 1024)? else {
        return Ok(vec![]);
    };
    let data: Index =
        serde_json::from_slice(&bytes).map_err(|_| "无法读取 MiniMax 项目目录，请手动选择")?;
    let mut result = Vec::new();
    for project in data.projects {
        for path in project.paths {
            if !path.is_absolute()
                || !path.join(".hilo").is_dir()
                || result.iter().any(|w: &Workspace| w.path == path)
            {
                continue;
            }
            result.push(Workspace {
                name: project.name.clone(),
                updated_at: project.updated_at,
                cover: None,
                path,
            });
        }
    }
    for Recent { path } in data.recent {
        if !path.is_absolute() || result.iter().any(|w| w.path == path) {
            continue;
        }
        let Some(state) = [".hilo/canvas-v3/state.sqlite", ".hilo/canvas.json"]
            .into_iter()
            .map(|p| path.join(p))
            .find(|p| p.is_file())
        else {
            continue;
        };
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let updated_at = state
            .metadata()
            .ok()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|t| t.as_millis() as u64);
        result.push(Workspace {
            path,
            name,
            updated_at,
            cover: None,
        });
    }
    Ok(result)
}

pub fn add_covers(workspaces: &mut [Workspace]) {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let mut budget = 4 * 1024 * 1024;
    for w in workspaces.iter_mut().take(80) {
        let Ok(root) = dunce::canonicalize(&w.path) else {
            continue;
        };
        let Ok(dir) = dunce::canonicalize(root.join(".hilo/.thumbnails")) else {
            continue;
        };
        if !dir.starts_with(&root) {
            continue;
        }
        let mut dirs = vec![dir];
        let mut candidates = Vec::new();
        while let Some(dir) = dirs.pop() {
            let Ok(entries) = std::fs::read_dir(&dir) else {
                continue;
            };
            for entry in entries.flatten().take(100) {
                let path = entry.path();
                let Ok(Some(meta)) = io::checked_metadata(&path) else {
                    continue;
                };
                if meta.is_dir()
                    && path.components().count() <= root.components().count() + 3
                    && dirs.len() < 16
                {
                    dirs.push(path);
                    continue;
                }
                let Some(mime) = supported_mime(&path).filter(|s| s.starts_with("image/")) else {
                    continue;
                };
                if meta.is_file() && meta.len() <= 192 * 1024 && meta.len() > 0 {
                    candidates.push((meta.modified().ok(), path, mime))
                }
            }
        }
        if let Some((_, path, mime)) = candidates.into_iter().max() {
            if let Ok(Some(bytes)) = io::read(&path, budget.min(192 * 1024)) {
                budget -= bytes.len();
                w.cover = Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)));
            }
        }
        if budget == 0 {
            break;
        }
    }
}

pub fn supported_mime(path: &Path) -> Option<&'static str> {
    Some(
        match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
            "png" => "image/png",
            "jpg" | "jpeg" => "image/jpeg",
            "webp" => "image/webp",
            "gif" => "image/gif",
            "mp4" => "video/mp4",
            "webm" => "video/webm",
            "wav" => "audio/wav",
            "mp3" => "audio/mpeg",
            "ogg" => "audio/ogg",
            _ => return None,
        },
    )
}

fn json_file(root: &Path, name: &str) -> Result<Value, String> {
    let file = SharedOriginal {
        root: root.into(),
        relative: name.into(),
    }
    .resolve()?;
    serde_json::from_slice(&io::read(&file, 32 * 1024 * 1024)?.ok_or("缺少画布文件")?)
        .map_err(|_| "画布 JSON 损坏".into())
}

fn database(root: &Path, name: &str) -> Result<Connection, String> {
    let file = SharedOriginal {
        root: root.into(),
        relative: name.into(),
    }
    .resolve()?;
    let db = Connection::open_with_flags(
        file,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(|_| "无法只读打开画布数据库")?;
    db.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN")
        .map_err(|_| "无法读取一致快照")?;
    Ok(db)
}

#[derive(Default)]
struct Resources {
    composition_names: HashMap<String, String>,
    current: HashMap<String, (String, String)>,
    members: HashMap<(String, String), (String, String)>,
    versions: HashMap<(String, String, String), (String, String)>,
    outputs: HashMap<(String, String, String), (String, String)>,
}
fn legacy_assets(root: &Path) -> Result<Resources, String> {
    if !root.join(".hilo/index.sqlite").is_file() {
        return Ok(Resources::default());
    }
    let db = database(root, ".hilo/index.sqlite")?;
    let mut st = db
        .prepare("SELECT id, COALESCE(name,''), path FROM assets WHERE soft_deleted_at IS NULL")
        .map_err(|_| "素材索引格式暂不支持")?;
    let mut result = Resources::default();
    for row in st
        .query_map([], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?))))
        .map_err(io::error)?
    {
        let (id, record) = row.map_err(io::error)?;
        result.current.insert(id, record);
    }
    Ok(result)
}
fn resources(root: &Path, archive_titles: bool) -> Result<Resources, String> {
    let db = database(root, ".hilo/index.sqlite")?;
    let mut st=db.prepare("SELECT c.composition_id, r.name, COALESCE(v.relative_path,''),m.member_id FROM compositions c JOIN composition_members m USING(composition_id) JOIN resources r USING(resource_id) LEFT JOIN resource_versions v ON r.current_version_id=v.version_id WHERE r.lifecycle='active' ORDER BY m.position").map_err(|_|"资源索引版本暂不支持")?;
    let mut result = Resources::default();
    if archive_titles {
        // JOINs by resource version use resource titles, so track each
        // composition's own display name for the archive read path.
        let has_names = db
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('compositions') WHERE name='name')",
                [],
                |row| row.get::<_, bool>(0),
            )
            .map_err(io::error)?;
        if has_names {
            let mut titles = db.prepare(
                "SELECT composition_id, name FROM compositions WHERE typeof(name)='text' AND length(trim(name)) > 0",
            ).map_err(io::error)?;
            let rows = titles
                .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(io::error)?;
            for row in rows {
                let (id, name) = row.map_err(io::error)?;
                result.composition_names.insert(id, name);
            }
        }
    }
    for row in st
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
            ))
        })
        .map_err(|_| "无法读取资源")?
    {
        let (id, name, path, member) = row.map_err(|_| "无效的资源记录")?;
        result
            .members
            .insert((id.clone(), member), (name.clone(), path.clone()));
        result.current.entry(id).or_insert((name, path));
    }
    let mut versions = db
        .prepare(
            "SELECT m.composition_id,r.resource_id,v.version_id,r.name,v.relative_path
         FROM composition_members m JOIN resources r USING(resource_id)
         JOIN resource_versions v USING(resource_id)
         WHERE r.lifecycle='active' AND v.status='ready' AND v.relative_path IS NOT NULL",
        )
        .map_err(io::error)?;
    for row in versions
        .query_map([], |r| {
            Ok(((r.get(0)?, r.get(1)?, r.get(2)?), (r.get(3)?, r.get(4)?)))
        })
        .map_err(io::error)?
    {
        let (selection, file) = row.map_err(io::error)?;
        result.versions.insert(selection, file);
    }
    let has_outputs=db.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='resource_output_reservations')",[],|r|r.get::<_,bool>(0)).map_err(io::error)?;
    if has_outputs {
        let mut reserved = db
            .prepare(
                "SELECT m.composition_id, o.task_id, o.output_key, r.name, v.relative_path
            FROM resource_output_reservations o JOIN resources r ON r.resource_id=o.resource_id
            JOIN composition_members m ON m.resource_id=r.resource_id
            JOIN resource_versions v ON v.version_id=o.version_id AND v.resource_id=r.resource_id
            WHERE r.lifecycle='active' AND v.relative_path IS NOT NULL",
            )
            .map_err(io::error)?;
        for row in reserved
            .query_map([], |r| {
                Ok(((r.get(0)?, r.get(1)?, r.get(2)?), (r.get(3)?, r.get(4)?)))
            })
            .map_err(io::error)?
        {
            let (key, entry) = row.map_err(io::error)?;
            result.outputs.insert(key, entry);
        }
    }
    Ok(result)
}

fn task_history(root: &Path) -> Result<Vec<Value>, String> {
    let db = database(root, ".hilo/index.sqlite")?;
    let has: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='tasks')",
            [],
            |r| r.get(0),
        )
        .map_err(io::error)?;
    if !has {
        return Ok(vec![]);
    }
    let mut stmt=db.prepare("SELECT id,operation,status,updated_at,json_extract(input_json,'$.provider.modelId'),json_extract(state_json,'$.billing.quote.estimatedCredits'),json_extract(state_json,'$.billing.actualCredits') FROM tasks ORDER BY updated_at,id LIMIT 10001").map_err(io::error)?;
    let rows=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"operation":r.get::<_,String>(1)?,"status":r.get::<_,String>(2)?,"updatedAt":r.get::<_,i64>(3)?,"model":r.get::<_,Option<String>>(4)?,"estimatedCredits":r.get::<_,Option<f64>>(5)?,"actualCredits":r.get::<_,Option<f64>>(6)?}))).map_err(io::error)?;
    let out = rows.collect::<Result<Vec<_>, _>>().map_err(io::error)?;
    if out.len() > 10000 {
        return Err("工程任务历史超过读取限制".into());
    }
    Ok(out)
}
fn values(value: &Value) -> Result<Vec<&Value>, String> {
    let list = match value {
        Value::Array(a) => a.iter().collect::<Vec<_>>(),
        Value::Object(o) => o.values().collect(),
        _ => return Err("节点或连线格式暂不支持".into()),
    };
    if list.len() > 10000 {
        return Err("单张画布超过节点或连线限制".into());
    }
    Ok(list)
}

fn map_canvas(
    root: &Path,
    key: &str,
    name: &str,
    doc: &Value,
    resources: &Resources,
    assets: &AssetRepository,
    date: &str,
    source_key: &str,
) -> Result<Canvas, String> {
    let mut nodes = Vec::new();
    let mut warnings = Vec::new();
    let mut archive_names = HashMap::new();
    let mut originals = HashMap::new();
    let mut groups = Vec::new();
    for n in values(&doc["nodes"])? {
        let id = n["id"]
            .as_str()
            .filter(|s| !s.is_empty())
            .ok_or("节点缺少标识")?;
        if n["kind"] == "frame" || n["kind"] == "group" {
            let name = n["title"]
                .as_str()
                .or_else(|| n["name"].as_str())
                .unwrap_or("分组");
            groups.push(json!({"id":id,"name":name,"position":n["position"],"size":n["size"],"parentId":n["parentId"],"hidden":n["hidden"],"zIndex":n["zIndex"],"collapsed":n["collapsed"],"backgroundColor":n["backgroundColor"]}));
            continue;
        }
        let composition = n["compositionId"]
            .as_str()
            .or_else(|| n["assetId"].as_str());
        let active = &n["activeItem"];
        let selected = active["type"] == "task-output";
        let resource = composition.and_then(|id| {
            if selected {
                resources.outputs.get(&(
                    id.to_owned(),
                    active["taskId"].as_str()?.to_owned(),
                    active["outputKey"].as_str()?.to_owned(),
                ))
            } else if active["type"] == "version" {
                resources.versions.get(&(
                    id.to_owned(),
                    active["resourceId"].as_str()?.to_owned(),
                    active["versionId"].as_str()?.to_owned(),
                ))
            } else if let Some(member) = active["memberId"].as_str() {
                resources.members.get(&(id.to_owned(), member.to_owned()))
            } else {
                resources.current.get(id)
            }
        });
        let data = &n["data"];
        let reference = data["path"]
            .as_str()
            .or_else(|| resource.map(|r| r.1.as_str()))
            .unwrap_or("");
        let raw_path = Path::new(reference);
        let rel = if raw_path.is_absolute() {
            raw_path.strip_prefix(root).ok()
        } else {
            Some(raw_path)
        };
        let mime = supported_mime(raw_path);
        let mut asset = None;
        let mut document_text = None;
        let mut issue = if active["type"] == "version" && resource.is_none() {
            Some("所选素材版本未保存在本机")
        } else if selected && resource.is_none() {
            Some("此历史任务的结果未保存在本机")
        } else {
            None
        };
        if let (Some(relative), Some(mime)) = (rel, mime) {
            if let Some(existing) = originals.get(relative) {
                asset = Some(String::clone(existing))
            } else {
                match assets.link_original(
                    SharedOriginal {
                        root: root.into(),
                        relative: relative.into(),
                    },
                    mime,
                    date,
                ) {
                    Ok(id) => {
                        originals.insert(relative.to_owned(), id.clone());
                        asset = Some(id)
                    }
                    Err(_) => issue = Some("共享素材缺失、已移动或超过大小限制"),
                }
            }
        } else if let Some(relative) =
            rel.filter(|p| matches!(p.extension().and_then(|s| s.to_str()), Some("md" | "txt")))
        {
            document_text = SharedOriginal {
                root: root.into(),
                relative: relative.into(),
            }
            .resolve()
            .ok()
            .and_then(|p| io::read(&p, 256 * 1024).ok().flatten())
            .and_then(|b| String::from_utf8(b).ok());
            if document_text.is_none() {
                issue = Some("未能读取文字原件");
            }
        } else if !reference.is_empty() || n["type"] == "file" {
            issue = Some("该原件的路径或格式尚不能原位打开");
        }
        let title = data["name"]
            .as_str()
            .or_else(|| resource.map(|r| r.0.as_str()).filter(|s| !s.is_empty()))
            .or_else(|| raw_path.file_name().and_then(|s| s.to_str()))
            .unwrap_or("画布对象");
        let display_name = composition
            .filter(|_| data["name"].as_str().is_none())
            .and_then(|id| resources.composition_names.get(id));
        if let Some(display_name) = display_name {
            archive_names.insert(id, display_name);
        }
        let kind = mime
            .and_then(|s| s.split('/').next())
            .or_else(|| n["expectedKind"].as_str())
            .or_else(|| n["type"].as_str())
            .unwrap_or("text");
        let pos = n
            .get("position")
            .or_else(|| n["positions"].get(doc["mode"].as_str().unwrap_or("workflow")))
            .or_else(|| n["positions"].get("workflow"));
        let mut node = json!({"id":id,"kind":kind,"name":title,"position":pos,"assetId":asset,
            "prompt":n["draft"]["prompt"].as_str().or_else(||data["prompt"].as_str()),"zIndex":n["zIndex"],"size":n["size"],"parentId":n["parentId"],"hidden":n["hidden"],"issue":issue});
        if let Some(text) = document_text.as_deref().or_else(|| data["text"].as_str()) {
            node["text"] = json!(text);
        }
        if let Some(issue) = issue {
            warnings.push(format!(
                "{} · {issue}",
                display_name.map_or(title, String::as_str)
            ));
        }
        nodes.push(node);
    }
    nodes.sort_by_key(|n| n["zIndex"].as_i64().unwrap_or(0));
    let mut edges = Vec::new();
    for e in values(&doc["edges"])? {
        if let (Some(id), Some(source), Some(target)) =
            (e["id"].as_str(), e["source"].as_str(), e["target"].as_str())
        {
            edges.push(json!({"id":id,"source":source,"target":target}));
        } else {
            return Err("存在无法识别的连线，原工程已保留".into());
        }
    }
    let fingerprint =
        validation::hash(&serde_json::to_vec(&(&nodes, &edges, doc)).map_err(io::error)?);
    // Archive display titles can improve independently of existing project IDs.
    for node in &mut nodes {
        if let Some(title) = node["id"].as_str().and_then(|id| archive_names.get(id)) {
            node["name"] = json!(title);
        }
    }
    let source_id = format!(
        "mm-{}",
        &validation::hash(format!("{source_key}\n{key}").as_bytes())[..28]
    );
    Ok(Canvas {
        file: None,
        workspace_id: format!("mm-workspace-{source_key}"),
        workspace_name: name.to_owned(),
        library: Vec::new(),
        source_id,
        fingerprint,
        name: name.to_owned(),
        nodes,
        groups,
        tasks: vec![],
        edges,
        warnings,
        chats: vec![],
    })
}

pub fn read(
    root: &Path,
    source_key: &str,
    name: &str,
    assets: &AssetRepository,
    date: &str,
) -> Result<Vec<Canvas>, String> {
    read_workspace(root, source_key, name, assets, date, false)
}

pub fn read_archive(
    root: &Path,
    source_key: &str,
    name: &str,
    assets: &AssetRepository,
    date: &str,
) -> Result<Vec<Canvas>, String> {
    read_workspace(root, source_key, name, assets, date, true)
}

fn read_workspace(
    root: &Path,
    source_key: &str,
    name: &str,
    assets: &AssetRepository,
    date: &str,
    archive_titles: bool,
) -> Result<Vec<Canvas>, String> {
    let root = dunce::canonicalize(root).map_err(io::error)?;
    let mut databases = Vec::new();
    if root.join(".hilo/canvas-v3/state.sqlite").is_file() {
        databases.push((
            "default".to_owned(),
            name.to_owned(),
            ".hilo/canvas-v3/state.sqlite".to_owned(),
        ));
    }
    if root.join(".hilo/canvases.json").is_file() {
        let catalog = json_file(&root, ".hilo/canvases.json")?;
        let list = catalog["canvases"].as_array().ok_or("画布目录损坏")?;
        if list.len() > 512 {
            return Err("画布目录过大".into());
        }
        let mut seen = std::collections::HashSet::new();
        for item in list {
            let id = item["id"]
                .as_str()
                .filter(|s| {
                    !s.is_empty()
                        && s.len() <= 160
                        && s.bytes()
                            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
                })
                .ok_or("无效的画布目录标识")?;
            if !seen.insert(id) {
                return Err("画布目录标识重复".into());
            }
            if id == "default" && !databases.is_empty() {
                if list.len() > 1 {
                    databases[0].1 = item["name"].as_str().unwrap_or(name).to_owned();
                }
                continue;
            }
            let path = [
                format!(".hilo/canvas-v3/canvases/{id}/state.sqlite"),
                format!(".hilo/canvases/{id}/state.sqlite"),
            ]
            .into_iter()
            .find(|p| root.join(p).is_file())
            .ok_or("目录引用的画布数据库缺失")?;
            databases.push((
                id.to_owned(),
                item["name"].as_str().unwrap_or(name).to_owned(),
                path,
            ));
        }
    }
    if !databases.is_empty() {
        let assets_map = resources(&root, archive_titles)?;
        let mut result = Vec::new();
        for (canvas_id, canvas_name, relative) in databases {
            let db = database(&root, &relative)?;
            let mut st=db.prepare("SELECT CAST(id AS TEXT), json, length(CAST(json AS BLOB)) FROM document ORDER BY id").map_err(|_|"不支持此画布版本")?;
            let mut rows = st.query([]).map_err(|_| "无法读取画布")?;
            while let Some(row) = rows.next().map_err(io::error)? {
                if row.get::<_, i64>(2).map_err(io::error)? > 32 * 1024 * 1024 {
                    return Err("画布过大".into());
                }
                let key: String = row.get(0).map_err(io::error)?;
                let raw: String = row.get(1).map_err(io::error)?;
                let doc: Value = serde_json::from_str(&raw).map_err(io::error)?;
                if doc["schemaVersion"] != 1 {
                    return Err("V3 画布格式版本尚未支持".into());
                }
                let mut canvas = map_canvas(
                    &root,
                    &if canvas_id == "default" {
                        key.clone()
                    } else {
                        format!("{canvas_id}/{key}")
                    },
                    &canvas_name,
                    &doc,
                    &assets_map,
                    assets,
                    date,
                    source_key,
                )?;
                canvas.workspace_name = name.to_owned();
                canvas.file = Some((relative.clone(), key, validation::hash(raw.as_bytes())));
                result.push(canvas);
            }
        }
        if result.is_empty() {
            return Err("工作区中没有可接续的画布".into());
        }
        if let Some(first) = result.first_mut() {
            first.tasks = task_history(&root)?;
            let db = database(&root, ".hilo/index.sqlite")?;
            let mut stmt = db.prepare("SELECT DISTINCT v.relative_path, r.name FROM resources r JOIN resource_versions v ON v.version_id=r.current_version_id AND v.resource_id=r.resource_id WHERE r.lifecycle='active' AND v.status='ready' AND v.relative_path IS NOT NULL ORDER BY v.relative_path, r.name").map_err(io::error)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })
                .map_err(io::error)?;
            let mut seen = std::collections::HashSet::new();
            for row in rows {
                let (path, title) = row.map_err(io::error)?;
                let raw = Path::new(&path);
                let relative = raw.strip_prefix(&root).unwrap_or(raw);
                let Some(mime) = supported_mime(relative) else {
                    continue;
                };
                if !seen.insert(relative.to_owned()) {
                    continue;
                }
                let origin = SharedOriginal {
                    root: root.clone(),
                    relative: relative.to_owned(),
                };
                match assets.link_original(origin, mime, date) {
                    Ok(id) => first.library.push(json!({"id":id, "name":if title.is_empty() { relative.file_name().and_then(|v|v.to_str()).unwrap_or("素材") } else { &title }, "type":mime.split('/').next()})),
                    Err(_) => first.warnings.push(format!("素材库原件无法读取 · {title}")),
                }
            }
        }
        Ok(result)
    } else {
        let doc = json_file(&root, ".hilo/canvas.json")?;
        Ok(vec![map_canvas(
            &root,
            "legacy",
            name,
            &doc,
            &legacy_assets(&root)?,
            assets,
            date,
            source_key,
        )?])
    }
}

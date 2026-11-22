use crate::{
    asset_storage::{io, shared::SharedOriginal, validation, AssetRepository},
    minimax_export::{self as exchange, Exchange, Node},
    minimax_workspace::Canvas,
    AppState,
};
use rusqlite::{params, Connection, OpenFlags, TransactionBehavior};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
};

#[derive(Serialize, Deserialize, Clone)]
struct Binding {
    root: PathBuf,
    file: String,
    row: String,
    hash: String,
    originals: HashMap<String, Value>,
    #[serde(default)]
    order: Vec<String>,
}
#[derive(Serialize, Deserialize)]
struct Pending {
    before: String,
    binding: Binding,
    document: String,
    compositions: Vec<String>,
}
pub fn bindings(state: &AppState) -> Result<PathBuf, String> {
    Ok(state
        .config_path
        .parent()
        .ok_or("KK 数据目录不可用")?
        .join("minimax-bindings"))
}
fn record(dir: &Path, id: &str) -> Result<PathBuf, String> {
    if id.len() != 56
        || !id.starts_with("mm-")
        || !id[3..].bytes().enumerate().all(|(i, c)| {
            if i == 28 {
                c == b'-'
            } else {
                c.is_ascii_hexdigit()
            }
        })
    {
        return Err("项目标识无效".into());
    }
    Ok(dir.join(format!("{id}.json")))
}
pub fn remember(dir: &Path, root: &Path, canvas: &Canvas) -> Result<(), String> {
    let Some((file, row, hash)) = &canvas.file else {
        return Ok(());
    };
    io::directory(dir)?;
    let id = format!("{}-{}", canvas.source_id, &canvas.fingerprint[..24]);
    let path = record(dir, &id)?;
    let _guard = io::lock(dir)?;
    if path.exists() {
        return Ok(());
    }
    let originals=canvas.nodes.iter().filter_map(|n|Some((n["id"].as_str()?.to_owned(),json!({"asset":n["assetId"],"text":n["text"],"name":n["name"],"prompt":n["prompt"]})))).collect();
    let binding = Binding {
        root: root.into(),
        file: file.clone(),
        row: row.clone(),
        hash: hash.clone(),
        originals,
        order: canvas
            .nodes
            .iter()
            .filter_map(|n| n["id"].as_str().map(str::to_owned))
            .collect(),
    };
    io::atomic_write(
        &path,
        &serde_json::to_vec(&binding).map_err(io::error)?,
        false,
    )
}
#[tauri::command]
pub fn minimax_source_bound(state: tauri::State<'_, AppState>, id: String) -> bool {
    bindings(&state)
        .and_then(|dir| record(&dir, &id))
        .is_ok_and(|path| path.is_file())
}
fn resolve(root: &Path, relative: &str) -> Result<PathBuf, String> {
    SharedOriginal {
        root: root.into(),
        relative: relative.into(),
    }
    .resolve()
}
fn open_writable(path: &Path) -> Result<Connection, String> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        fs::OpenOptions::new()
            .read(true)
            .write(true)
            .share_mode(0)
            .open(path)
            .map_err(|_| "原工程正被占用或只读。请关闭原工程后再次保存，KK 草稿已保留。")?;
    }
    let db = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(io::error)?;
    db.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;")
        .map_err(io::error)?;
    Ok(db)
}
fn place(root: &Path, name: &str) -> Result<PathBuf, String> {
    let dir = root.join(name);
    if !dir.exists() {
        fs::create_dir(&dir).map_err(io::error)?;
    }
    let meta = io::checked_metadata(&dir)?.ok_or("素材目录不存在")?;
    if !meta.is_dir()
        || !dunce::canonicalize(&dir)
            .map_err(io::error)?
            .starts_with(root)
    {
        return Err("原件目录无效".into());
    }
    Ok(dir)
}
fn store_content(
    db: &Connection,
    b: &Binding,
    n: &Node,
    assets: &AssetRepository,
    date: &str,
    canvas_id: &str,
    existing_composition: Option<&str>,
) -> Result<(String, Value), String> {
    let (path, mime, bytes) = if let Some(id) = &n.asset_id {
        let asset = assets.read(id)?.ok_or("归档原件缺失")?;
        let mime = asset.metadata["mime"]
            .as_str()
            .ok_or("原件没有类型")?
            .to_owned();
        let ext = exchange::media_extension(Some(&mime))?;
        let dir = place(&b.root, "media")?;
        exchange::publish_original(&dir, id, assets)?;
        let relative = format!("media/{id}.{ext}");
        let bytes = io::read(&resolve(&b.root, &relative)?, validation::MAX_BYTES)?
            .ok_or("共享原件丢失")?;
        (relative, mime, bytes)
    } else {
        let bytes = n.text.as_deref().unwrap_or("").as_bytes();
        if bytes.len() > 256 * 1024 {
            return Err("文稿超过 256 KiB".into());
        }
        let dir = place(&b.root, "notes")?;
        let filename = format!("{}.md", validation::hash(bytes));
        let target = dir.join(&filename);
        if let Some(existing) = io::read(&target, 256 * 1024)? {
            if existing != bytes {
                return Err("同名文稿内容冲突".into());
            }
        } else {
            io::atomic_write(&target, bytes, false)?;
        }
        (
            format!("notes/{filename}"),
            "text/markdown".into(),
            bytes.to_vec(),
        )
    };
    use rusqlite::OptionalExtension;
    let existing = db
        .query_row(
            "SELECT resource_id,version_id FROM resource_versions WHERE relative_path=? AND status='ready' ORDER BY created_at DESC,version_id LIMIT 1",
            [&path],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(io::error)?;
    let (resource, version) = match existing {
        Some(id) => id,
        None => exchange::index::add(db, &path, &n.name, &mime, &bytes, n.prompt.as_deref(), date)?,
    };
    // A second member renders as a collection in MiniMax. Keep existing compositions intact
    // for other nodes and undo; point this canvas node at a single-member composition.
    if let Some(id) = existing_composition {
        let same: bool = db.query_row(
            "SELECT COUNT(*)=1 AND COUNT(CASE WHEN resource_id=?2 THEN 1 END)=1 FROM composition_members WHERE composition_id=?1",
            params![id, resource], |row| row.get(0),
        ).map_err(io::error)?;
        if same {
            return Ok((
                id.to_owned(),
                json!({"type":"version","resourceId":resource,"versionId":version}),
            ));
        }
    }
    let composition = uuid::Uuid::new_v4().to_string();
    db.execute("INSERT INTO compositions(composition_id,name,lifecycle,created_at,updated_at,canvas_id) VALUES(?,?,'active',?,?,?)",params![composition,exchange::index::composition_name(db,&n.name,canvas_id)?,date,date,canvas_id]).map_err(io::error)?;
    db.execute("INSERT INTO composition_members(composition_id,member_id,role,resource_id,position) VALUES(?,?,'',?,0)",
        params![composition,uuid::Uuid::new_v4().to_string(),resource]).map_err(io::error)?;
    Ok((
        composition,
        json!({"type":"version","resourceId":resource,"versionId":version}),
    ))
}
fn write_revision(
    tx: &rusqlite::Transaction<'_>,
    row: &str,
    raw: &str,
    updated: &str,
    compositions: &[String],
) -> Result<(), String> {
    let before: Value = serde_json::from_str(raw).map_err(io::error)?;
    let after: Value = serde_json::from_str(updated).map_err(io::error)?;
    let revision = before["revision"].as_u64().ok_or("画布修订号无效")?;
    let (count, distinct, highest, lowest): (u64, u64, u64, u64) = tx.query_row(
        "SELECT count(*), count(DISTINCT applied_revision), coalesce(max(applied_revision),0), coalesce(min(applied_revision),0) FROM receipts",
        [], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
    ).map_err(io::error)?;
    if count != revision
        || distinct != count
        || highest != revision
        || lowest != u64::from(count > 0)
        || revision.checked_add(1) != after["revision"].as_u64()
    {
        return Err("原工程修订记录不完整，已停止写回。请从最近的完整工程副本恢复。".into());
    }
    let changes = |key: &str| -> Result<Vec<Value>, String> {
        let old = before[key].as_object().ok_or("原画布格式无效")?;
        let new = after[key].as_object().ok_or("保存画布格式无效")?;
        let ids: std::collections::BTreeSet<_> = old.keys().chain(new.keys()).collect();
        Ok(ids
            .into_iter()
            .filter(|id| old.get(*id) != new.get(*id))
            .map(|id| json!({"id":id,"before":new.get(id),"after":old.get(id)}))
            .collect())
    };
    let effects = json!({"undo":{"type":"canvas.patch","nodes":changes("nodes")?,"edges":changes("edges")?},"compositionIds":compositions});
    let hash = validation::hash(updated.as_bytes());
    tx.execute("INSERT INTO receipts(command_id,request_hash,applied_revision,effects_json) VALUES(?,?,?,?)",
        params![format!("kk-save-{hash}"), hash, after["revision"].as_u64(), effects.to_string()]).map_err(io::error)?;
    if tx
        .execute(
            "UPDATE document SET json=? WHERE id=? AND json=?",
            params![updated, row, raw],
        )
        .map_err(io::error)?
        != 1
    {
        return Err("画布已被其他应用修改".into());
    }
    Ok(())
}
fn save(dir: &Path, id: &str, project: Exchange, assets: &AssetRepository) -> Result<(), String> {
    let path = record(dir, id)?;
    let _guard = io::lock(dir)?;
    let bytes = io::read(&path, 16 * 1024 * 1024)?.ok_or("此工程未绑定原目录")?;
    let mut b: Binding = serde_json::from_slice(&bytes).map_err(io::error)?;
    if project.nodes.len() > 10000
        || project.edges.len() > 10000
        || !validation::utc_date(&project.exported_at)
    {
        return Err("保存数据无效".into());
    }
    let ids: HashSet<_> = project.nodes.iter().map(|n| n.id.as_str()).collect();
    if ids.len() != project.nodes.len()
        || project.nodes.iter().any(|n| {
            n.id.is_empty()
                || n.id.len() > 180
                || !n.x.is_finite()
                || !n.y.is_finite()
                || n.size.as_ref().is_some_and(|s| {
                    !s.width.is_finite() || !s.height.is_finite() || s.width <= 0. || s.height <= 0.
                })
                || n.parent_id.as_deref().is_some_and(|p| !ids.contains(p))
        })
        || project
            .edges
            .iter()
            .any(|e| !ids.contains(e.source.as_str()) || !ids.contains(e.target.as_str()))
    {
        return Err("节点、尺寸或连线无效".into());
    }
    let mut db = open_writable(&resolve(&b.root, &b.file)?)?;
    let journal = path.with_extension("pending");
    let mut index = open_writable(&resolve(&b.root, ".hilo/index.sqlite")?)?;
    if let Some(bytes) = io::read(&journal, 64 * 1024 * 1024)? {
        let tx = db
            .transaction_with_behavior(TransactionBehavior::Exclusive)
            .map_err(io::error)?;
        let raw: String = tx
            .query_row("SELECT json FROM document WHERE id=?", [&b.row], |r| {
                r.get(0)
            })
            .map_err(io::error)?;
        let pending: Pending = serde_json::from_slice(&bytes).map_err(io::error)?;
        let hash = validation::hash(raw.as_bytes());
        if hash == pending.binding.hash {
            b = pending.binding;
            io::atomic_write(&path, &serde_json::to_vec(&b).map_err(io::error)?, true)?;
        } else if hash == pending.before {
            let mut published = true;
            for id in &pending.compositions {
                let present:bool=index.query_row("SELECT EXISTS(SELECT 1 FROM compositions WHERE composition_id=? AND lifecycle='active')",[id],|r|r.get(0)).map_err(io::error)?;
                published &= present;
            }
            if published {
                write_revision(&tx, &b.row, &raw, &pending.document, &pending.compositions)?;
                b = pending.binding;
            }
        } else {
            return Err("原工程在保存中断后又被修改，请另存恢复草稿".into());
        }
        tx.commit().map_err(io::error)?;
        io::atomic_write(&path, &serde_json::to_vec(&b).map_err(io::error)?, true)?;
        fs::remove_file(&journal).map_err(io::error)?;
    }
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Exclusive)
        .map_err(|_| "画布已被占用")?;
    let raw: String = tx
        .query_row("SELECT json FROM document WHERE id=?", [&b.row], |r| {
            r.get(0)
        })
        .map_err(io::error)?;
    if validation::hash(raw.as_bytes()) != b.hash {
        return Err("原工程已被其他应用修改，KK 草稿已保留。请重新打开原工程或另存。".into());
    }
    let mut doc: Value = serde_json::from_str(&raw).map_err(io::error)?;
    if doc["schemaVersion"] != 1 {
        return Err("V3 格式不支持写回".into());
    }
    let canvas_id = if b.file == ".hilo/canvas-v3/state.sqlite" {
        "default"
    } else {
        Path::new(&b.file)
            .parent()
            .and_then(Path::file_name)
            .and_then(|n| n.to_str())
            .ok_or("画布路径无效")?
    }
    .to_owned();
    let resources = index
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|_| "素材索引正被使用")?;
    let nodes = doc["nodes"]
        .as_object_mut()
        .ok_or("画布节点格式不支持写回")?;
    nodes.retain(|key, _| ids.contains(key.as_str()));
    let order: Vec<String> = project
        .nodes
        .iter()
        .filter(|n| n.kind != "group")
        .map(|n| n.id.clone())
        .collect();
    let reorder = !b.order.is_empty() && order != b.order;
    let mut originals = HashMap::new();
    let mut compositions = Vec::new();
    for (layer, n) in project.nodes.iter().enumerate() {
        let prior = b.originals.get(&n.id);
        let fresh = !nodes.contains_key(&n.id);
        let node=nodes.entry(&n.id).or_insert_with(||json!({"id":n.id,"draft":null,"kind":"placeholder","expectedKind":n.kind,"size":{"width":360,"height":230},"zIndex":layer}));
        if n.kind == "group" {
            let fields = node.as_object_mut().ok_or("分组格式无效")?;
            fields.insert("kind".into(), json!("frame"));
            fields.insert("title".into(), json!(n.name));
            if let Some(collapsed) = n.collapsed {
                fields.insert("collapsed".into(), json!(collapsed));
            } else {
                fields.entry("collapsed").or_insert(json!(false));
            }
            fields.remove("name");
            fields.remove("draft");
            fields.remove("expectedKind");
        }
        if n.kind != "group" || fresh {
            // World-to-frame conversion can change an untouched coordinate by a fraction of a pixel.
            let mut position = node["position"].as_object().cloned().unwrap_or_default();
            for (axis, value) in [("x", n.x), ("y", n.y)] {
                if position
                    .get(axis)
                    .and_then(Value::as_f64)
                    .is_none_or(|old| (old - value).abs() > 1e-9)
                {
                    position.insert(axis.into(), json!(value));
                }
            }
            node["position"] = Value::Object(position);
        }
        node["parentId"] = json!(n.parent_id);
        node["hidden"] = json!(n.hidden);
        if reorder && n.kind != "group" {
            node["zIndex"] = json!(layer);
        }
        if let Some(s) = &n.size {
            node["size"] = json!({"width":s.width,"height":s.height});
        }
        if n.kind != "group"
            && (n.asset_id.is_some() || n.text.is_some())
            && (fresh
                || prior
                    .is_none_or(|o| o["asset"] != json!(n.asset_id) || o["text"] != json!(n.text)))
        {
            let (composition, selection) = store_content(
                &resources,
                &b,
                n,
                assets,
                &project.exported_at,
                &canvas_id,
                node["compositionId"].as_str(),
            )?;
            compositions.push(composition.clone());
            node["kind"] = json!("composition");
            node["compositionId"] = json!(composition);
            node["activeItem"] = selection;
            node.as_object_mut().unwrap().remove("expectedKind");
        }
        if node["activeItem"]["type"] == "member" {
            let member = node["activeItem"]["memberId"]
                .as_str()
                .ok_or("旧版素材引用缺少成员标识")?;
            let (resource, version): (String, String) = resources
                .query_row(
                    "SELECT r.resource_id,r.current_version_id FROM composition_members m
                 JOIN resources r USING(resource_id) WHERE m.composition_id=? AND m.member_id=?",
                    params![node["compositionId"].as_str(), member],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .map_err(|_| "未能定位旧版素材引用，原工程已保留")?;
            node["activeItem"] =
                json!({"type":"version","resourceId":resource,"versionId":version});
        }
        if let Some(draft) = node.get_mut("draft").and_then(Value::as_object_mut) {
            draft.entry("modelId").or_insert(Value::Null);
        }
        if prior.and_then(|o| o["prompt"].as_str()) != n.prompt.as_deref() {
            if !node["draft"].is_object() {
                node["draft"] = json!({"modelId":null,"params":{},"references":[],"outputCount":1});
            }
            node["draft"]["prompt"] = json!(n.prompt.as_deref().unwrap_or(""));
        }
        originals.insert(
            n.id.clone(),
            json!({"asset":n.asset_id,"text":n.text,"name":n.name,"prompt":n.prompt}),
        );
    }
    let edges = doc["edges"]
        .as_object_mut()
        .ok_or("画布连线格式不支持写回")?;
    let keys: HashSet<_> = project.edges.iter().map(|e| e.id.as_str()).collect();
    if keys.len() != project.edges.len() {
        return Err("连线标识重复".into());
    }
    edges.retain(|key, _| keys.contains(key.as_str()));
    for e in &project.edges {
        let edge = edges.entry(&e.id).or_insert_with(|| json!({"id":e.id}));
        edge["source"] = json!(e.source);
        edge["target"] = json!(e.target);
    }
    let revision = doc["revision"]
        .as_u64()
        .and_then(|n| n.checked_add(1))
        .ok_or("修订号无效")?;
    doc["revision"] = json!(revision);
    let updated = doc.to_string();
    // Publish immutable resources before their references. The original graph remains readable on interruption.
    let previous = b.hash.clone();
    b.hash = validation::hash(updated.as_bytes());
    b.originals = originals;
    b.order = order;
    write_revision(&tx, &b.row, &raw, &updated, &compositions)?;
    io::atomic_write(
        &journal,
        &serde_json::to_vec(&Pending {
            before: previous,
            binding: b.clone(),
            document: updated.clone(),
            compositions,
        })
        .map_err(io::error)?,
        true,
    )?;
    resources.commit().map_err(io::error)?;
    tx.commit().map_err(io::error)?;
    io::atomic_write(&path, &serde_json::to_vec(&b).map_err(io::error)?, true)?;
    fs::remove_file(journal).map_err(io::error)
}
#[tauri::command]
pub async fn minimax_save_source(
    state: tauri::State<'_, AppState>,
    id: String,
    project: Exchange,
) -> Result<(), String> {
    let dir = bindings(&state)?;
    let assets = state.assets.clone();
    tauri::async_runtime::spawn_blocking(move || save(&dir, &id, project, &assets))
        .await
        .map_err(|_| "保存原工程中断")?
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{minimax_archive, minimax_workspace};
    const DATE: &str = "2026-11-18T04:00:00.000Z";
    #[test]
    #[ignore = "reads a real sample, saves only a fresh temporary copy of its SQLite databases"]
    fn copy_real_workspace_round_trip() {
        let input =
            PathBuf::from(std::env::var_os("KK_COMPAT_SAMPLE").expect("set KK_COMPAT_SAMPLE"));
        let temp = std::env::temp_dir().join(format!("kk-real-{}", uuid::Uuid::new_v4()));
        let root = temp.join("copy");
        fs::create_dir_all(root.join(".hilo/canvas-v3")).unwrap();
        for relative in [
            ".hilo/index.sqlite",
            ".hilo/canvas-v3/state.sqlite",
            ".hilo/canvases.json",
        ] {
            fs::copy(input.join(relative), root.join(relative)).unwrap();
        }
        let store = AssetRepository::new(temp.join("assets"));
        let mut canvases = minimax_workspace::read(&root, "sample", "copy", &store, DATE).unwrap();
        let canvas = canvases.remove(0);
        assert!(!canvas.nodes.is_empty());
        let mut nodes:Vec<_>=canvas.nodes.iter().map(|n|json!({"id":n["id"],"kind":n["kind"],"name":n["name"],"prompt":n["prompt"],"assetId":n["assetId"],"text":n["text"],"x":n["position"]["x"],"y":n["position"]["y"],"size":n["size"],"hidden":n["hidden"].as_bool().unwrap_or(false),"parentId":n["parentId"]})).collect();
        nodes.extend(canvas.groups.iter().map(|n|json!({"id":n["id"],"kind":"group","name":n["name"],"x":n["position"]["x"],"y":n["position"]["y"],"size":n["size"],"parentId":n["parentId"]})));
        nodes[0]["x"] = json!(nodes[0]["x"].as_f64().unwrap() + 8.);
        let dir = temp.join("bindings");
        remember(&dir, &root, &canvas).unwrap();
        let id = format!("{}-{}", canvas.source_id, &canvas.fingerprint[..24]);
        let exchange = json!({"name":"copy","exportedAt":DATE,"nodes":nodes,"edges":canvas.edges});
        save(&dir, &id, serde_json::from_value(exchange).unwrap(), &store).unwrap();
        let reopened = minimax_workspace::read(&root, "sample", "copy", &store, DATE)
            .unwrap()
            .remove(0);
        assert_eq!(reopened.nodes[0]["position"]["x"], nodes[0]["x"]);
        assert_eq!(reopened.groups, canvas.groups);
        assert_eq!(reopened.edges, canvas.edges);
        fs::remove_dir_all(temp).unwrap();
    }
    #[test]
    fn repeated_save_preserves_unknown_data_and_detects_conflict() {
        let temp = std::env::temp_dir().join(format!("kk-v3-save-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&temp).unwrap();
        let store = AssetRepository::new(temp.join("assets"));
        let file = temp.join("test.zip");
        let project = json!({"name":"Test","exportedAt":DATE,"edges":[{"id":"link","source":"note","target":"empty"}],"nodes":[
            {"id":"note","kind":"text","name":"同名","text":"body","size":{"width":142,"height":93},"x":0,"y":0},
            {"id":"note2","kind":"text","name":"同名","text":"other","x":3,"y":10},
            {"id":"empty","kind":"video","name":"空","parentId":"frame","x":22,"y":30},
            {"id":"frame","kind":"group","name":"素材组","x":12,"y":18,"zIndex":7,"collapsed":true,"backgroundColor":"cyan"}
        ]});
        exchange::write(
            &file,
            serde_json::from_value(project.clone()).unwrap(),
            &store,
        )
        .unwrap();
        let (root, _) = minimax_archive::unpack(&file, &temp.join("cache")).unwrap();
        let state = root.join(".hilo/canvas-v3/state.sqlite");
        let read = || -> Value {
            let db = Connection::open(&state).unwrap();
            serde_json::from_str(
                &db.query_row("select json from document", [], |r| r.get::<_, String>(0))
                    .unwrap(),
            )
            .unwrap()
        };
        // Older KK exports selected a member instead of a specific resource version.
        let mut legacy = read();
        legacy["nodes"]["empty"]["position"]["x"] = json!(22.000000000000004_f64);
        let db = Connection::open(root.join(".hilo/index.sqlite")).unwrap();
        let member: String = db
            .query_row(
                "SELECT member_id FROM composition_members WHERE composition_id=?",
                [legacy["nodes"]["note2"]["compositionId"].as_str().unwrap()],
                |r| r.get(0),
            )
            .unwrap();
        drop(db);
        legacy["nodes"]["note2"]["activeItem"] = json!({"type":"member","memberId":member});
        Connection::open(&state)
            .unwrap()
            .execute("UPDATE document SET json=?", [legacy.to_string()])
            .unwrap();
        let change = |key: &str| {
            let mut v = read();
            v["foreignProperty"] = json!(key);
            Connection::open(&state)
                .unwrap()
                .execute("update document set json=?", [v.to_string()])
                .unwrap();
        };
        let exported = read();
        let exported_frame = exported["nodes"]["frame"].clone();
        assert_eq!(exported["nodes"]["note"]["activeItem"]["type"], "version");
        assert_eq!(exported_frame["kind"], "frame");
        assert_eq!(exported_frame["title"], "素材组");
        assert_eq!(exported_frame["collapsed"], true);
        assert_eq!(exported_frame["backgroundColor"], "cyan");
        assert!(exported_frame.get("expectedKind").is_none());
        change("keep");
        let canvas = minimax_workspace::read(&root, "test", "Test", &store, DATE)
            .unwrap()
            .remove(0);
        let dir = temp.join("bindings");
        remember(&dir, &root, &canvas).unwrap();
        let id = format!("{}-{}", canvas.source_id, &canvas.fingerprint[..24]);
        assert_eq!(canvas.groups.len(), 1);
        assert_eq!(canvas.groups[0]["name"], "素材组");
        assert_eq!(canvas.groups[0]["collapsed"], true);
        assert_eq!(canvas.groups[0]["backgroundColor"], "cyan");
        let mut edit = project.clone();
        edit["nodes"][0]["x"] = json!(84);
        edit["nodes"][0]["text"] = json!("new content");
        save(
            &dir,
            &id,
            serde_json::from_value(edit.clone()).unwrap(),
            &store,
        )
        .unwrap();
        let once = read();
        {
            let db = Connection::open(&state).unwrap();
            assert_eq!(
                db.pragma_query_value(None, "application_id", |r| r.get::<_, u32>(0))
                    .unwrap(),
                1212372531
            );
            assert_eq!(
                db.pragma_query_value(None, "user_version", |r| r.get::<_, u32>(0))
                    .unwrap(),
                2
            );
            let (count, revision, effects): (u64, u64, String) = db
                .query_row(
                    "SELECT COUNT(*), MAX(applied_revision), effects_json FROM receipts",
                    [],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )
                .unwrap();
            assert_eq!(Some(count), once["revision"].as_u64());
            assert_eq!(count, revision);
            let effects: Value = serde_json::from_str(&effects).unwrap();
            let undo = effects["undo"]["nodes"].as_array().unwrap();
            let note = undo.iter().find(|n| n["id"] == "note").unwrap();
            assert_eq!(note["before"]["position"]["x"], 84.0);
            assert_eq!(note["after"]["position"]["x"].as_f64(), Some(0.0));
        }
        assert_eq!(once["nodes"]["note"]["position"]["x"], 84.0);
        assert_eq!(once["foreignProperty"], "keep");
        assert_eq!(once["nodes"]["empty"]["parentId"], "frame");
        assert_eq!(
            once["nodes"]["empty"]["position"],
            legacy["nodes"]["empty"]["position"]
        );
        let original_node = &exported["nodes"]["note"];
        let updated_node = &once["nodes"]["note"];
        assert_eq!(original_node["id"], updated_node["id"]);
        assert_ne!(
            original_node["compositionId"],
            updated_node["compositionId"]
        );
        let index = Connection::open(root.join(".hilo/index.sqlite")).unwrap();
        for node in [original_node, updated_node] {
            let members: Vec<String> = index
                .prepare("SELECT resource_id FROM composition_members WHERE composition_id=?")
                .unwrap()
                .query_map([node["compositionId"].as_str().unwrap()], |r| r.get(0))
                .unwrap()
                .collect::<Result<_, _>>()
                .unwrap();
            assert_eq!(
                members,
                vec![node["activeItem"]["resourceId"].as_str().unwrap()]
            );
        }
        drop(index);
        assert_eq!(once["nodes"]["note"]["activeItem"]["type"], "version");
        assert_ne!(
            once["nodes"]["note"]["activeItem"],
            exported["nodes"]["note"]["activeItem"]
        );
        assert_eq!(once["nodes"]["frame"], exported_frame);
        assert_eq!(once["nodes"]["note2"]["activeItem"]["type"], "version");
        let reopened = minimax_workspace::read(&root, "test", "Test", &store, DATE).unwrap();
        let note = reopened[0]
            .nodes
            .iter()
            .find(|n| n["id"] == "note")
            .unwrap();
        assert_eq!(note["text"], "new content");
        assert_eq!(once["nodes"]["empty"]["kind"], "placeholder");
        assert_eq!(once["nodes"]["note"]["size"]["width"], 142.0);
        assert_eq!(once["edges"]["link"]["target"], "empty");
        save(
            &dir,
            &id,
            serde_json::from_value(edit.clone()).unwrap(),
            &store,
        )
        .unwrap();
        let original = read();
        {
            let db = Connection::open(&state).unwrap();
            db.execute("DELETE FROM receipts WHERE applied_revision=1", [])
                .unwrap();
        }
        assert!(save(
            &dir,
            &id,
            serde_json::from_value(edit.clone()).unwrap(),
            &store
        )
        .unwrap_err()
        .contains("修订记录不完整"));
        assert_eq!(read(), original);
        change("external");
        let external = read();
        assert!(
            save(&dir, &id, serde_json::from_value(edit).unwrap(), &store)
                .unwrap_err()
                .contains("其他应用")
        );
        assert_eq!(read(), external);
        fs::remove_dir_all(temp).unwrap();
    }
}

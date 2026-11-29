use crate::asset_storage::io;
use rusqlite::{params, Connection};

pub(super) fn create() -> Result<Connection, String> {
    let conn = Connection::open_in_memory().map_err(io::error)?;
    conn.execute_batch(include_str!("minimax_v3_schema.sql"))
        .map_err(io::error)?;
    for role in [
        "reference",
        "source",
        "init_image",
        "mask",
        "style",
        "subject",
        "depth",
        "pose",
        "frame",
        "audio_track",
        "subtitle",
    ] {
        conn.execute(
            "INSERT INTO asset_role_defs(role,display_name,created_at) VALUES(?,?,0)",
            params![role, role],
        )
        .map_err(io::error)?;
    }
    Ok(conn)
}

pub(crate) fn add(
    conn: &Connection,
    path: &str,
    name: &str,
    mime: &str,
    bytes: &[u8],
    prompt: Option<&str>,
    date: &str,
) -> Result<(String, String), String> {
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute("INSERT INTO assets(id,path,name,status,size,mtime_ms,mime_type,metadata,created_at,updated_at)
        VALUES(?,?,?,'active',?,0,?,?,0,0)",params![id,path,name,bytes.len() as i64,mime,serde_json::json!({"prompt":prompt}).to_string()]).map_err(io::error)?;
    let kind = match mime.split('/').next() {
        Some("image") => 2,
        Some("video") => 3,
        Some("audio") => 4,
        _ => 1,
    };
    let version = uuid::Uuid::new_v4().to_string();
    conn.execute("INSERT INTO resources(resource_id,name,kind,lifecycle,created_at,updated_at) VALUES(?,?,?,'active',?,?)",params![id,name,kind,date,date]).map_err(io::error)?;
    conn.execute("INSERT INTO resource_versions(version_id,resource_id,relative_path,source,status,created_at,updated_at) VALUES(?,?,?,'import','ready',?,?)",params![version,id,path,date,date]).map_err(io::error)?;
    conn.execute(
        "UPDATE resources SET current_version_id=? WHERE resource_id=?",
        params![version, id],
    )
    .map_err(io::error)?;
    conn.execute("INSERT INTO resource_version_import(version_id,provenance_json,created_at,updated_at) VALUES(?,?,?,?)",params![version,serde_json::json!({"prompt":prompt}).to_string(),date,date]).map_err(io::error)?;
    Ok((id, version))
}

pub(crate) fn composition_name(
    db: &Connection,
    title: &str,
    canvas: &str,
) -> Result<String, String> {
    let base = if title.trim().is_empty() {
        "画布对象"
    } else {
        title.trim()
    };
    for number in 1..=10001 {
        let candidate = if number == 1 {
            base.to_owned()
        } else {
            format!("{base} ({number})")
        };
        let exists:bool=db.query_row("SELECT EXISTS(SELECT 1 FROM compositions WHERE lifecycle='active' AND type_id IS NULL AND (canvas_id=? OR canvas_id IS NULL) AND name=? COLLATE NOCASE)",params![canvas,candidate],|r|r.get(0)).map_err(io::error)?;
        if !exists {
            return Ok(candidate);
        }
    }
    Err("同名对象过多".into())
}

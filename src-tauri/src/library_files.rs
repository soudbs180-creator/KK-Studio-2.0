use base64::{engine::general_purpose::STANDARD, Engine};
use rusqlite::{params, Connection};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::Path;
use tauri::{ipc::Response, State};

const MAX_BYTES: usize = 32 * 1024 * 1024;

#[derive(Serialize)]
pub(crate) struct LibraryFile {
    id: String,
    name: String,
}

fn database(path: &Path) -> Result<Connection, String> {
    let db = Connection::open(path).map_err(|e| e.to_string())?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS library_files (id TEXT PRIMARY KEY, name TEXT NOT NULL, original BLOB NOT NULL)")
        .map_err(|e| e.to_string())?;
    Ok(db)
}

#[tauri::command]
pub(crate) async fn store_library_file(
    state: State<'_, super::AppState>,
    name: String,
    encoded: String,
) -> Result<LibraryFile, String> {
    if name.is_empty() || name.len() > 1024 || name.contains(['/', '\\', '\0']) {
        return Err("文件名无效".into());
    }
    if encoded.len() > MAX_BYTES.div_ceil(3) * 4 {
        return Err("单个文件上限为 32 MiB".into());
    }
    let bytes = STANDARD.decode(encoded).map_err(|_| "文件传输不完整")?;
    if bytes.len() > MAX_BYTES {
        return Err("单个文件上限为 32 MiB".into());
    }
    let id = format!(
        "{:x}",
        Sha256::new()
            .chain_update(name.as_bytes())
            .chain_update([0])
            .chain_update(&bytes)
            .finalize()
    );
    let db = database(&state.library_files_path)?;
    db.execute(
        "INSERT INTO library_files VALUES (?1,?2,?3) ON CONFLICT(id) DO NOTHING",
        params![id, name, bytes],
    )
    .map_err(|e| e.to_string())?;
    Ok(LibraryFile { id, name })
}

#[tauri::command]
pub(crate) async fn list_library_files(
    state: State<'_, super::AppState>,
) -> Result<Vec<LibraryFile>, String> {
    let db = database(&state.library_files_path)?;
    let mut q = db
        .prepare("SELECT id,name FROM library_files ORDER BY rowid DESC")
        .map_err(|e| e.to_string())?;
    let rows = q
        .query_map([], |r| {
            Ok(LibraryFile {
                id: r.get(0)?,
                name: r.get(1)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn read_library_file(
    state: State<'_, super::AppState>,
    id: String,
) -> Result<Response, String> {
    let db = database(&state.library_files_path)?;
    let bytes: Vec<u8> = db
        .query_row(
            "SELECT original FROM library_files WHERE id=?1",
            [id],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    Ok(Response::new(bytes))
}

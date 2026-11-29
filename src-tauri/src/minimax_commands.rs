use crate::{
    minimax_archive,
    minimax_workspace::{self as mm, Canvas, Workspace},
    AppState,
};
use std::path::PathBuf;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

fn desktop_profile() -> Option<PathBuf> {
    std::env::var_os("KK_MINIMAX_DATA_DIR")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| dirs::data_dir().map(|dir| dir.join("@hilo/desktop")))
}

fn catalog() -> Result<Vec<Workspace>, String> {
    let Some(root) = desktop_profile() else {
        return Ok(vec![]);
    };
    mm::discover(&root.join("hub-config.json"))
}
#[tauri::command]
pub async fn minimax_shared_roots(
    state: State<'_, AppState>,
) -> Result<std::collections::BTreeMap<PathBuf, usize>, String> {
    let assets = state.assets.clone();
    tauri::async_runtime::spawn_blocking(move || assets.shared_roots())
        .await
        .map_err(|_| "读取共享目录中断")?
}
#[tauri::command]
pub async fn minimax_relink(
    app: AppHandle,
    state: State<'_, AppState>,
    old: PathBuf,
) -> Result<Option<(usize, usize)>, String> {
    let assets = state.assets.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if !assets.shared_roots()?.contains_key(&old) {
            return Err("请选择已登记的素材目录".into());
        }
        let Some(dir) = app
            .dialog()
            .file()
            .set_title("选择搬家后的工程素材根目录")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        assets
            .relink(&old, &dir.into_path().map_err(|_| "请选择本机目录")?)
            .map(Some)
    })
    .await
    .map_err(|_| "定位共享原件中断")?
}
#[tauri::command]
pub async fn minimax_workspaces() -> Result<Vec<Workspace>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut rows = catalog()?;
        mm::add_covers(&mut rows);
        Ok(rows)
    })
    .await
    .map_err(|_| "项目发现中断")?
}

#[tauri::command]
pub async fn minimax_open(
    app: AppHandle,
    state: State<'_, AppState>,
    mode: String,
    known_path: Option<PathBuf>,
    date: String,
) -> Result<Vec<Canvas>, String> {
    let assets = state.assets.clone();
    let bindings = crate::minimax_save::bindings(&state)?;
    let cache = state
        .config_path
        .parent()
        .ok_or("无法定位 KK 数据")?
        .join("minimax-archives");
    tauri::async_runtime::spawn_blocking(move || {
        let (path, name) = match mode.as_str() {
            "known" => {
                let w = catalog()?
                    .into_iter()
                    .find(|w| Some(&w.path) == known_path.as_ref())
                    .ok_or("项目目录已变化，请重新选择")?;
                (w.path, Some(w.name))
            }
            "directory" | "archive" => {
                let picker = app.dialog().file();
                let selected = if mode == "archive" {
                    picker
                        .set_title("选择 MiniMax 导出工程")
                        .blocking_pick_file()
                } else {
                    picker
                        .set_title("选择包含 .hilo 的 MiniMax 项目目录")
                        .blocking_pick_folder()
                };
                let Some(selected) = selected else {
                    return Ok(vec![]);
                };
                (
                    selected.into_path().map_err(|_| "请选择本机目录或文件")?,
                    None,
                )
            }
            _ => return Err("未知的项目打开方式".into()),
        };
        let path = dunce::canonicalize(path).map_err(|_| "无法访问项目位置")?;
        let key = minimax_archive::key(&path);
        let (dir, name) = if mode == "archive" {
            minimax_archive::unpack(&path, &cache)?
        } else {
            let name = name.unwrap_or_else(|| {
                path.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned()
            });
            (path, name)
        };
        let mut canvases = if mode == "archive" {
            mm::read_archive(&dir, &key, &name, &assets, &date)?
        } else {
            mm::read(&dir, &key, &name, &assets, &date)?
        };
        if let Some(first) = canvases.first_mut() {
            let chats = if mode == "archive" {
                crate::minimax_chat::read_archive(&dir)
            } else if let Some(local) = desktop_profile() {
                crate::minimax_chat::read(
                    &dir,
                    &local.join("ai-runtime/data-home/opencode/opencode.db"),
                )
            } else {
                Ok(Vec::new())
            };
            match chats {
                Ok(chats) => {
                    first.chats = chats;
                    first.fingerprint = crate::asset_storage::validation::hash(
                        &serde_json::to_vec(&(&first.fingerprint, &first.chats))
                            .map_err(crate::asset_storage::io::error)?,
                    );
                }
                Err(_) => first
                    .warnings
                    .push("此工程的本地对话暂不能完整读取，画布可以继续编辑".into()),
            }
        }
        if mode != "archive" {
            for canvas in &canvases {
                crate::minimax_save::remember(&bindings, &dir, canvas)?;
            }
        }
        Ok(canvases)
    })
    .await
    .map_err(|_| "接续项目中断")?
}

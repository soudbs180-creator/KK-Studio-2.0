use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelLibrary {
    pub root: PathBuf,
    pub weights: Vec<Weight>,
    pub launchable: bool,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Weight {
    pub file: String,
    pub category: String,
    pub bytes: u64,
}

fn scan(root: &Path, dir: &Path, depth: usize, weights: &mut Vec<Weight>) -> Result<(), String> {
    if depth > 5 {
        return Ok(());
    }
    for entry in fs::read_dir(dir).map_err(|_| "无法读取模型目录")? {
        let path = entry.map_err(|_| "无法读取模型")?.path();
        let Some(metadata) = crate::asset_storage::io::checked_metadata(&path)
            .ok()
            .flatten()
        else {
            continue;
        };
        if metadata.is_dir() {
            scan(root, &path, depth + 1, weights)?;
            continue;
        }
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(
            ext.as_str(),
            "safetensors" | "gguf" | "ckpt" | "pth" | "pt" | "bin" | "onnx"
        ) || metadata.len() == 0
        {
            continue;
        }
        let relative = path.strip_prefix(root).map_err(|_| "模型路径越界")?;
        weights.push(Weight {
            file: relative.to_string_lossy().into_owned(),
            category: relative
                .components()
                .next()
                .unwrap()
                .as_os_str()
                .to_string_lossy()
                .into_owned(),
            bytes: metadata.len(),
        });
        if weights.len() > 20000 {
            return Err("模型条目过多，请选择更具体的目录".into());
        }
    }
    Ok(())
}
pub fn inspect(root: PathBuf) -> Result<Option<ModelLibrary>, String> {
    let Some(dir) = [root.join("userdata/models"), root.join("models")]
        .into_iter()
        .find(|p| p.is_dir())
    else {
        return Ok(None);
    };
    let mut weights = vec![];
    scan(&dir, &dir, 0, &mut weights)?;
    weights.sort_by(|a, b| a.file.cmp(&b.file));
    let launchable = crate::comfy_runtime::launch_plan(&root).is_ok();
    Ok(Some(ModelLibrary {
        root,
        weights,
        launchable,
    }))
}
#[tauri::command]
pub async fn minimax_models() -> Result<Option<ModelLibrary>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(home) = dirs::home_dir() else {
            return Ok(None);
        };
        inspect(home.join(".hub/plugin-data/comfyui"))
    })
    .await
    .map_err(|_| "模型目录检查中断")?
}

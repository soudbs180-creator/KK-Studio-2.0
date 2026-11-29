use crate::{
    asset_storage::{io, validation},
    minimax_workspace::supported_mime,
};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
};

pub(crate) fn relative(name: &str) -> bool {
    !name.contains('\\')
        && name.split('/').all(|part| {
            !part.is_empty()
                && !part.starts_with("..")
                && part != "."
                && !part.ends_with(['.', ' '])
                && !part.contains([':', '*', '?', '<', '>', '"', '|'])
                && !part.chars().any(char::is_control)
                && {
                    let base = part.split('.').next().unwrap_or("").to_ascii_uppercase();
                    !matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
                        && !base
                            .strip_prefix("COM")
                            .or_else(|| base.strip_prefix("LPT"))
                            .is_some_and(|v| v.len() == 1 && v.as_bytes()[0].is_ascii_digit())
                }
        })
}

fn is_document(name: &str) -> bool {
    let path = Path::new(name);
    supported_mime(path).is_some()
        || path
            .extension()
            .and_then(|x| x.to_str())
            .is_some_and(|x| x.eq_ignore_ascii_case("md") || x.eq_ignore_ascii_case("txt"))
}

fn restore_aliases(staging: &Path) -> Result<(), String> {
    let Some(bytes) = io::read(&staging.join(".hub/aliases.json"), 4 * 1024 * 1024)? else {
        return Ok(());
    };
    let aliases: Value = serde_json::from_slice(&bytes).map_err(io::error)?;
    let entries = aliases["entries"]
        .as_array()
        .filter(|v| v.len() <= 25000)
        .ok_or("工程别名表不受支持")?;
    if aliases["version"] != 1 {
        return Err("工程别名版本不受支持".into());
    }
    for entry in entries {
        let alias = entry["from"].as_str().ok_or("无效的别名")?;
        let original = entry["to"].as_str().ok_or("无效的别名目标")?;
        if !relative(alias) || !relative(original) {
            return Err("工程包含无效的别名路径".into());
        }
        if !is_document(alias) || !is_document(original) {
            continue;
        }
        let from = staging.join(original);
        let to = staging.join(alias);
        if to.exists() {
            continue;
        }
        fs::create_dir_all(to.parent().ok_or("无效的别名位置")?).map_err(io::error)?;
        fs::hard_link(from, to).map_err(io::error)?;
    }
    Ok(())
}

pub fn unpack(path: &Path, cache: &Path) -> Result<(PathBuf, String), String> {
    let mut raw = fs::File::open(path).map_err(io::error)?;
    let mut digest = Sha256::new();
    std::io::copy(&mut raw, &mut digest).map_err(io::error)?;
    use std::io::Seek;
    raw.rewind().map_err(io::error)?;
    let mut zip = zip::ZipArchive::new(raw).map_err(|_| "无法读取工程包")?;
    if zip.len() > 25000 {
        return Err("项目包文件过多".into());
    }
    let mut manifest = Vec::new();
    zip.by_name("manifest.json")
        .map_err(|_| "缺少项目清单")?
        .take(65537)
        .read_to_end(&mut manifest)
        .map_err(io::error)?;
    if manifest.len() > 65536 {
        return Err("项目清单过大".into());
    }
    let m: Value = serde_json::from_slice(&manifest).map_err(io::error)?;
    if m["magic"] != "minimax-hub-project" || m["archiveFormat"] != 2 || m["manifestVersion"] != 2 {
        return Err("不支持此工程包版本".into());
    }
    let name = m["name"].as_str().unwrap_or("MiniMax 项目").to_owned();
    fs::create_dir_all(cache).map_err(io::error)?;
    let destination = cache.join(format!("v3-{:x}", digest.finalize()));
    if destination.is_dir() {
        return Ok((destination, name));
    }
    let staging = cache.join(uuid::Uuid::new_v4().to_string());
    fs::create_dir(&staging).map_err(io::error)?;
    let result = (|| {
        let mut remaining = 2u64 * 1024 * 1024 * 1024;
        for i in 0..zip.len() {
            let mut entry = zip.by_index(i).map_err(io::error)?;
            if entry.is_dir() {
                continue;
            }
            let n = entry.name().to_owned();
            if !relative(&n) {
                return Err("项目包含不安全的文件名".to_string());
            }
            if !matches!(
                n.as_str(),
                ".hilo/canvas.json"
                    | ".hilo/index.sqlite"
                    | ".hilo/canvas-v3/state.sqlite"
                    | ".hilo/canvases.json"
                    | ".hub/aliases.json"
                    | ".hub/opencode-export.json"
            ) && !matches!(
                n.split('/').collect::<Vec<_>>().as_slice(),
                [".hilo", "canvases", _, "state.sqlite"]
                    | [".hilo", "canvas-v3", "canvases", _, "state.sqlite"]
            ) && !is_document(&n)
            {
                continue;
            }
            if entry.size() > 256 * 1024 * 1024 || entry.size() > remaining {
                return Err("工程超过解包限制".into());
            }
            let dest = staging.join(&n);
            fs::create_dir_all(dest.parent().unwrap()).map_err(io::error)?;
            let mut out = fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(dest)
                .map_err(io::error)?;
            let expected = entry.size();
            let written =
                std::io::copy(&mut (&mut entry).take(expected + 1), &mut out).map_err(io::error)?;
            if written != expected {
                return Err("工程成员长度不匹配".into());
            }
            out.flush().map_err(io::error)?;
            remaining -= written;
        }
        restore_aliases(&staging)?;
        match fs::rename(&staging, &destination) {
            Ok(()) => Ok(()),
            Err(_) if destination.is_dir() => Ok(()),
            Err(e) => Err(io::error(e)),
        }
    })();
    if staging.exists() {
        let _ = fs::remove_dir_all(staging);
    }
    result?;
    Ok((destination, name))
}

pub fn key(path: &Path) -> String {
    validation::hash(path.to_string_lossy().as_bytes())
}

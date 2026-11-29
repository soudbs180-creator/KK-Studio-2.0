use crate::asset_storage::io;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;

const FORMAT: &[u8] = b"KK Design code checkpoint v1";
const TOTAL: usize = 256 * 1024 * 1024;
const FILE_LIMIT: usize = 32 * 1024 * 1024;
const COUNT: usize = 8192;
type Inventory = BTreeMap<String, String>;

fn included(part: &str) -> bool {
    let name = part.to_ascii_lowercase();
    !matches!(
        name.as_str(),
        ".git"
            | ".svn"
            | ".hg"
            | ".ssh"
            | ".aws"
            | ".azure"
            | ".gnupg"
            | ".npmrc"
            | ".netrc"
            | ".pypirc"
            | "node_modules"
            | ".venv"
            | "venv"
            | "target"
            | "dist"
            | "build"
            | "__pycache__"
            | ".next"
            | ".cache"
            | "id_rsa"
            | "id_ed25519"
    ) && !(name == ".env" || name.starts_with(".env.") && name != ".env.example")
        && ![".pem", ".key", ".p12", ".pfx", ".kkcode"]
            .iter()
            .any(|ext| name.ends_with(ext))
        && !name.starts_with(".kkcode-stage-")
}

fn visit(
    root: &Path,
    publishing: bool,
    mut consume: impl FnMut(&str, &[u8]) -> Result<(), String>,
) -> Result<(), String> {
    if !io::checked_metadata(root)?.is_some_and(|m| m.is_dir()) {
        return Err("请选择代码工程目录。".into());
    }
    let mut dirs = vec![root.to_owned()];
    let (mut count, mut bytes) = (0, 0);
    while let Some(dir) = dirs.pop() {
        for entry in fs::read_dir(&dir).map_err(io::error)? {
            let path = entry.map_err(io::error)?.path();
            let name = path
                .file_name()
                .and_then(|s| s.to_str())
                .ok_or("工程文件名无效。")?;
            if publishing
                && (name.starts_with('.')
                    || (!included(name) && !matches!(name, "dist" | "build"))
                    || matches!(
                        name.to_ascii_lowercase().as_str(),
                        "package.json" | "package-lock.json" | "credentials.json"
                    ))
            {
                return Err(format!(
                    "请仅选择可公开的静态构建目录，其中含有未发布文件：{name}"
                ));
            }
            if !publishing && !included(name) {
                continue;
            }
            let relative = path
                .strip_prefix(root)
                .map_err(io::error)?
                .to_str()
                .ok_or("无效路径")?
                .replace('\\', "/");
            if !crate::minimax_archive::relative(&relative) {
                return Err(format!("不支持的工程路径：{relative}"));
            }
            count += 1;
            if count > COUNT {
                return Err("工程文件和目录过多。".into());
            }
            let metadata = io::checked_metadata(&path)?.ok_or("工程文件发生变动，请重试。")?;
            if metadata.is_dir() {
                dirs.push(path);
                continue;
            }
            let data = io::read(&path, FILE_LIMIT.min(TOTAL - bytes))?
                .ok_or("工程文件发生变动，请重试。")?;
            bytes += data.len();
            consume(&relative, &data)?;
        }
    }
    Ok(())
}

fn checkpoint(root: &Path, output: &Path) -> Result<String, String> {
    if output.exists()
        || !output
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("kkcode"))
    {
        return Err("请选择新的 .kkcode 文件名。".into());
    }
    let parent = output
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let mut tmp = tempfile::Builder::new()
        .prefix(".kkcode-stage-")
        .tempfile_in(parent)
        .map_err(io::error)?;
    {
        let mut archive = zip::ZipWriter::new(tmp.as_file_mut());
        archive.set_raw_comment(FORMAT.into());
        visit(root, false, |name, data| {
            archive
                .start_file(
                    name,
                    SimpleFileOptions::default()
                        .compression_method(zip::CompressionMethod::Deflated),
                )
                .map_err(io::error)?;
            archive.write_all(data).map_err(io::error)
        })?;
        archive.finish().map_err(io::error)?;
    }
    tmp.as_file().sync_all().map_err(io::error)?;
    tmp.persist_noclobber(output).map_err(io::error)?;
    Ok(output.display().to_string())
}

fn read_checkpoint(
    file: &Path,
    mut consume: impl FnMut(&str, &[u8]) -> Result<(), String>,
) -> Result<(), String> {
    if !io::checked_metadata(file)?
        .is_some_and(|m| m.is_file() && m.len() <= (TOTAL + 8 * 1024 * 1024) as u64)
    {
        return Err("检查点大小或类型无效。".into());
    }
    let mut archive =
        zip::ZipArchive::new(File::open(file).map_err(io::error)?).map_err(io::error)?;
    if archive.comment() != FORMAT || archive.len() > COUNT {
        return Err("检查点格式无效。".into());
    }
    let mut remaining = TOTAL;
    let mut seen = std::collections::HashSet::new();
    for i in 0..archive.len() {
        let part = archive.by_index(i).map_err(io::error)?;
        let name = part.name().to_owned();
        if !crate::minimax_archive::relative(&name)
            || !name.split('/').all(included)
            || !seen.insert(name.to_lowercase())
            || !part.is_file()
            || part.is_symlink()
        {
            return Err("检查点包含无效路径。".into());
        }
        let limit = remaining.min(FILE_LIMIT);
        if part.size() > limit as u64 {
            return Err("检查点内容超出限制。".into());
        }
        let mut bytes = Vec::new();
        part.take(limit as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(io::error)?;
        if bytes.len() > limit {
            return Err("检查点内容超出限制。".into());
        }
        remaining -= bytes.len();
        consume(&name, &bytes)?;
    }
    Ok(())
}

fn publish_static_site(root: &Path, destination: &Path) -> Result<String, String> {
    if !io::checked_metadata(&root.join("index.html"))?.is_some_and(|entry| entry.is_file()) {
        return Err("构建目录缺少 index.html。".into());
    }
    let target = fs::canonicalize(destination).map_err(io::error)?;
    if target.starts_with(fs::canonicalize(root).map_err(io::error)?) {
        return Err("发布目录必须在构建目录之外。".into());
    }
    let release = tempfile::Builder::new()
        .prefix("kk-site-")
        .tempdir_in(target)
        .map_err(io::error)?;
    let staging = release.path().join(".pending");
    fs::create_dir(&staging).map_err(io::error)?;
    visit(root, true, |name, bytes| {
        let extension = Path::new(name)
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(
            extension.as_str(),
            "html"
                | "htm"
                | "css"
                | "js"
                | "mjs"
                | "json"
                | "webmanifest"
                | "wasm"
                | "ico"
                | "png"
                | "jpg"
                | "jpeg"
                | "webp"
                | "gif"
                | "svg"
                | "avif"
                | "woff"
                | "woff2"
                | "ttf"
                | "otf"
                | "mp4"
                | "webm"
                | "mp3"
                | "ogg"
                | "wav"
                | "txt"
                | "pdf"
                | "xml"
        ) {
            return Err(format!("静态发布不支持此文件：{name}"));
        }
        let output = staging.join(name);
        fs::create_dir_all(output.parent().ok_or("无效路径")?).map_err(io::error)?;
        File::create_new(output)
            .map_err(io::error)?
            .write_all(bytes)
            .map_err(io::error)
    })?;
    let ready = release.path().join("site");
    fs::rename(staging, &ready).map_err(io::error)?;
    let _ = release.keep();
    Ok(ready.join("index.html").display().to_string())
}

fn run(action: &str, root: &Path, file: &Path) -> Result<String, String> {
    match action {
        "publish" => publish_static_site(root, file),
        "checkpoint" => checkpoint(root, file),
        "restore" => {
            let staging = tempfile::Builder::new()
                .prefix("KK-Design-code-")
                .tempdir_in(root)
                .map_err(io::error)?;
            read_checkpoint(file, |name, data| {
                let path = staging.path().join(name);
                fs::create_dir_all(path.parent().ok_or("无效路径")?).map_err(io::error)?;
                File::create_new(path)
                    .map_err(io::error)?
                    .write_all(data)
                    .map_err(io::error)
            })?;
            Ok(staging.keep().display().to_string())
        }
        "status" => {
            let mut saved = Inventory::new();
            read_checkpoint(file, |name, data| {
                saved.insert(name.to_owned(), format!("{:x}", Sha256::digest(data)));
                Ok(())
            })?;
            let (mut added, mut modified) = (Vec::new(), Vec::new());
            visit(root, false, |name, data| {
                match saved.remove(name) {
                    None => added.push(name.to_owned()),
                    Some(hash) if hash != format!("{:x}", Sha256::digest(data)) => {
                        modified.push(name.to_owned())
                    }
                    _ => {}
                }
                Ok(())
            })?;
            added.sort();
            modified.sort();
            serde_json::to_string_pretty(&serde_json::json!({"added":added,"modified":modified,"removed":saved.keys().collect::<Vec<_>>()})).map_err(io::error)
        }
        _ => Err("可用操作为 checkpoint、status、restore、publish。".into()),
    }
}

pub fn from_args(args: Vec<std::ffi::OsString>) -> Result<String, String> {
    match args.as_slice() {
        [action, root, file] => run(
            action.to_str().unwrap_or(""),
            Path::new(root),
            Path::new(file),
        ),
        _ => Err(
            "用法：--code-project checkpoint|status|restore 工程目录或恢复目标父目录 检查点.kkcode；publish 静态构建目录 站点发布目录"
                .into(),
        ),
    }
}

#[cfg(test)]
mod publish_tests {
    use super::*;

    #[test]
    fn published_revisions_are_independent_and_failed_builds_leave_no_release() {
        let build = tempfile::tempdir().unwrap();
        let server = tempfile::tempdir().unwrap();
        let index = build.path().join("index.html");
        fs::write(&index, b"first").unwrap();
        let first = publish_static_site(build.path(), server.path()).unwrap();
        fs::write(&index, b"second").unwrap();
        let next = publish_static_site(build.path(), server.path()).unwrap();
        assert_ne!(first, next);
        assert_eq!(fs::read(first).unwrap(), b"first");
        assert_eq!(fs::read(next).unwrap(), b"second");
        fs::write(build.path().join(".env"), b"private test fixture").unwrap();
        assert!(publish_static_site(build.path(), server.path()).is_err());
        assert_eq!(server.path().read_dir().unwrap().count(), 2);
        assert!(publish_static_site(build.path(), build.path()).is_err());
    }
}

#[tauri::command]
pub async fn manage_code_project(
    app: tauri::AppHandle,
    action: String,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    if !matches!(
        action.as_str(),
        "checkpoint" | "status" | "restore" | "publish"
    ) {
        return Err("代码工程操作无效。".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let folder_title = if action == "restore" {
            "选择恢复位置，新建子目录存放代码"
        } else if action == "publish" {
            "选择已构建的网站目录（含 index.html）"
        } else {
            "选择代码工程目录"
        };
        let Some(folder) = app
            .dialog()
            .file()
            .set_title(folder_title)
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let dialog = app.dialog().file().add_filter("KK 代码检查点", &["kkcode"]);
        let file = if action == "publish" {
            app.dialog()
                .file()
                .set_title("选择站点发布目录，可使用已挂载的服务器目录")
                .blocking_pick_folder()
        } else if action == "checkpoint" {
            dialog.set_file_name("工程.kkcode").blocking_save_file()
        } else {
            dialog.blocking_pick_file()
        };
        let Some(file) = file else {
            return Ok(None);
        };
        run(
            &action,
            &folder.into_path().map_err(io::error)?,
            &file.into_path().map_err(io::error)?,
        )
        .map(Some)
    })
    .await
    .map_err(io::error)?
}

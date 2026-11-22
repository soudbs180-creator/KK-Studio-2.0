//! Read project snapshots from the former Windows client without opening its repository for writing.
use super::*;
use crate::asset_storage::io;
use sha2::{Digest, Sha256};

pub(super) fn snapshot_root(path: &Path) -> Option<&Path> {
    path.ends_with("projects/creation-v2.json")
        .then(|| path.parent()?.parent())
        .flatten()
}

// Older clients embedded the archived video or audio itself in the card preview.
pub(super) fn normalize_previews(
    snapshot: &mut Value,
    mut metadata: impl FnMut(&str) -> Result<Value, String>,
) -> Result<(), String> {
    for project in snapshot["projects"].as_array_mut().into_iter().flatten() {
        for item in project["items"].as_array_mut().into_iter().flatten() {
            let (Some(kind), Some(id), Some(preview)) = (
                item["kind"].as_str(),
                item["assetId"].as_str(),
                item["preview"].as_str(),
            ) else {
                continue;
            };
            let Some((mime, encoded)) = preview
                .strip_prefix("data:")
                .and_then(|s| s.split_once(";base64,"))
            else {
                continue;
            };
            if !matches!(kind, "video" | "audio") || mime.split_once('/').map(|s| s.0) != Some(kind)
            {
                continue;
            }
            asset_id(id)?;
            let record = metadata(id)?;
            let bytes = STANDARD
                .decode(encoded)
                .map_err(|_| failure("corrupt", "媒体预览编码无效"))?;
            if bytes.is_empty()
                || record["mime"] != mime
                || record["sha256"] != asset_validation::hash(&bytes)
            {
                return Err(failure("asset-hash-mismatch", "媒体预览与归档原件不一致"));
            }
            item["preview"] = Value::String(format!("kk-asset:{id}"));
        }
    }
    Ok(())
}

pub(super) fn read(root: &Path) -> Result<ValidatedPackage, String> {
    if root
        .components()
        .any(|c| matches!(c, Component::ParentDir | Component::CurDir))
        || !io::checked_metadata(root)?.is_some_and(|m| m.is_dir())
    {
        return Err(failure(
            "permission",
            "请选择原数据目录内的 projects/creation-v2.json",
        ));
    }
    let root = root.canonicalize().map_err(io::error)?;
    let source = "projects/creation-v2.json";
    let raw = companion::read_source(&root, source, MAX_ENTRY_BYTES as usize)?;
    let mut snapshot = strict_json::parse(&raw)?;
    snapshot_schema::validate(&snapshot)?;
    reject_secrets(&snapshot)?;
    normalize_previews(&mut snapshot, |id| {
        let record = companion::read_source(
            &root,
            &format!("assets/records/{id}.json"),
            asset_validation::MAX_RECORD_BYTES,
        )?;
        asset_validation::decode_record(&record, id)
    })?;
    let mut refs = BTreeSet::new();
    collect_references(&snapshot, &mut refs)?;
    if refs.len() >= MAX_ENTRIES {
        return Err(failure("quota", "快照引用数量超过上限"));
    }
    let mut checksum = Sha256::new();
    checksum.update(Sha256::digest(&raw));
    let mut remaining = MAX_TOTAL_BYTES as usize - raw.len();
    let mut assets = Vec::with_capacity(refs.len());
    for id in &refs {
        asset_id(id)?;
        let record = companion::read_source(
            &root,
            &format!("assets/records/{id}.json"),
            remaining.min(asset_validation::MAX_RECORD_BYTES),
        )?;
        remaining -= record.len();
        let mut metadata = asset_validation::decode_record(&record, id)?;
        reject_secrets(&metadata)?;
        let sha = metadata["sha256"].as_str().unwrap();
        let bytes = companion::read_source(
            &root,
            &format!("assets/blobs/{sha}"),
            remaining.min(asset_validation::MAX_BYTES),
        )?;
        if asset_validation::hash(&bytes) != sha {
            return Err(failure("asset-hash-mismatch", "旧版素材原件校验失败"));
        }
        remaining -= bytes.len();
        metadata["size"] = Value::from(bytes.len());
        validate_metadata(&metadata)?;
        checksum.update(Sha256::digest(&record));
        assets.push((metadata, bytes));
    }
    if companion::read_source(&root, source, MAX_ENTRY_BYTES as usize)? != raw {
        return Err(failure(
            "conflict",
            "旧版项目在读取期间发生变化，请保存并重试",
        ));
    }
    Ok(ValidatedPackage {
        summary: PackageSummary {
            checksum: format!("{:x}", checksum.finalize()),
            project_ids: project_ids(&snapshot),
            asset_ids: refs.into_iter().collect(),
        },
        snapshot,
        assets,
    })
}

use crate::asset_storage::{io, validation, AssetRepository};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Component, Path, PathBuf};

#[derive(Serialize, Deserialize)]
pub(crate) struct SharedOriginal {
    pub root: PathBuf,
    pub relative: PathBuf,
}

impl SharedOriginal {
    pub(crate) fn resolve(&self) -> Result<PathBuf, String> {
        if !self.root.is_absolute()
            || self
                .relative
                .components()
                .any(|x| !matches!(x, Component::Normal(_)))
        {
            return Err("素材路径超出项目目录".into());
        }
        let base = dunce::canonicalize(&self.root).map_err(io::error)?;
        let file = dunce::canonicalize(base.join(&self.relative)).map_err(io::error)?;
        if !file.starts_with(&base) || !file.is_file() {
            return Err("共享原件已移动或越界".into());
        }
        Ok(file)
    }
}

impl AssetRepository {
    pub(crate) fn shared_roots(
        &self,
    ) -> Result<std::collections::BTreeMap<PathBuf, usize>, String> {
        let _guard = self.access.begin(&self.lock, || self.prepare())?;
        let mut roots = std::collections::BTreeMap::new();
        for (_, original) in self.shared_entries()? {
            *roots.entry(original.root).or_insert(0) += 1;
        }
        Ok(roots)
    }
    fn shared_entries(&self) -> Result<Vec<(PathBuf, SharedOriginal)>, String> {
        let dir = self.root.join("shared");
        if !dir.is_dir() {
            return Ok(vec![]);
        }
        let mut result = vec![];
        for entry in std::fs::read_dir(dir).map_err(io::error)? {
            let p = entry.map_err(io::error)?.path();
            if !p
                .file_name()
                .and_then(|v| v.to_str())
                .is_some_and(|s| s.len() == 64 && s.bytes().all(|c| c.is_ascii_hexdigit()))
            {
                continue;
            }
            if let Some(raw) = io::read(&p, 65536)? {
                result.push((p, serde_json::from_slice(&raw).map_err(io::error)?))
            }
        }
        Ok(result)
    }
    pub(crate) fn relink(&self, old: &Path, new_root: &Path) -> Result<(usize, usize), String> {
        let root = dunce::canonicalize(new_root).map_err(io::error)?;
        let _guard = self.access.begin(&self.lock, || self.prepare())?;
        let mut ok = 0;
        let mut missing = 0;
        for (record, mut original) in self.shared_entries()? {
            if original.root != old {
                continue;
            }
            original.root = root.clone();
            let value = original
                .resolve()
                .and_then(|p| io::read(&p, validation::MAX_BYTES));
            if let Ok(Some(bytes)) = value {
                if record.file_name().and_then(|s| s.to_str())
                    == Some(validation::hash(&bytes).as_str())
                {
                    io::atomic_write(
                        &record,
                        &serde_json::to_vec(&original).map_err(io::error)?,
                        true,
                    )?;
                    ok += 1;
                    continue;
                }
            }
            missing += 1;
        }
        Ok((ok, missing))
    }
    pub(crate) fn link_original(
        &self,
        origin: SharedOriginal,
        mime: &str,
        date: &str,
    ) -> Result<String, String> {
        let file = origin.resolve()?;
        let bytes = io::read(&file, validation::MAX_BYTES)?
            .filter(|x| !x.is_empty())
            .ok_or("原件为空")?;
        let sha = validation::hash(&bytes);
        let id = format!("asset-{}", &sha[..24]);
        let metadata = json!({"assetId": id, "sha256": sha, "mime": mime, "tags": [], "source":"upload",
            "provenance":{"generatedAt":date}});
        validation::metadata(&metadata)?;
        let _transaction = self.access.begin(&self.lock, || self.prepare())?;
        let existing = self.record(&id)?;
        if existing.as_ref().is_some_and(|old| old["sha256"] != sha) {
            return Err("素材标识冲突".into());
        }
        let usable = existing
            .as_ref()
            .is_some_and(|record| self.verified_blob(record).is_ok());
        if !usable && !self.blob_path(&sha).exists() {
            let dir = self.root.join("shared");
            io::directory(&dir)?;
            io::atomic_write(
                &dir.join(&sha),
                &serde_json::to_vec(&origin).map_err(io::error)?,
                true,
            )?;
        }
        if existing.is_none() {
            self.verified_blob(&metadata)?;
            io::atomic_write(
                &self.record_path(&id),
                &serde_json::to_vec(&json!({"version":1,"metadata":metadata}))
                    .map_err(io::error)?,
                false,
            )?;
        }
        Ok(id)
    }

    pub(super) fn shared_path(&self, sha: &str) -> Result<Option<PathBuf>, String> {
        io::read(&self.root.join("shared").join(sha), 65536)?
            .map(|b| {
                serde_json::from_slice::<SharedOriginal>(&b)
                    .map_err(io::error)?
                    .resolve()
            })
            .transpose()
    }
}

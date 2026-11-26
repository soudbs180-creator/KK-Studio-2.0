use crate::asset_storage::io::checked_metadata;
use crate::creation_storage::atomic_write;
use crate::{secret_filter, with_memory_file_lock, AppState};
use serde_json::Value;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use tauri::State;

const MAX_PROFILE_BYTES: u64 = 16 * 1024 * 1024;

fn invalid() -> String {
    "视觉基因档案格式无效，原文件已保留。".to_string()
}

fn validate_profile(raw: &str) -> Result<Value, String> {
    if raw.len() as u64 > MAX_PROFILE_BYTES {
        return Err(invalid());
    }
    let value: Value = serde_json::from_str(raw).map_err(|_| invalid())?;
    if value["schemaVersion"].as_u64() != Some(1)
        || value["revision"].as_u64().is_none_or(|v| v == 0)
        || value["updatedAt"].as_str().is_none_or(str::is_empty)
    {
        return Err(invalid());
    }
    let rules = value["rules"].as_array().ok_or_else(invalid)?;
    let history = value["history"].as_array().ok_or_else(invalid)?;
    if rules.len() > 500 || history.len() > 20 {
        return Err(invalid());
    }
    for rules in
        std::iter::once(rules).chain(history.iter().filter_map(|entry| entry["rules"].as_array()))
    {
        if rules.len() > 500
            || rules.iter().any(|rule| {
                !matches!(
                    rule["scope"].as_str(),
                    Some("system_safety" | "user_global" | "brand" | "project" | "product")
                )
            })
        {
            return Err(invalid());
        }
    }
    if history.iter().any(|entry| !entry["rules"].is_array()) {
        return Err(invalid());
    }
    secret_filter::reject_secrets(&value, &invalid)?;
    Ok(value)
}

fn read_profile(path: &Path) -> Result<Option<String>, String> {
    let directory = path.parent().ok_or_else(invalid)?;
    if checked_metadata(directory)?.is_some_and(|entry| !entry.is_dir())
        || checked_metadata(path)?
            .is_some_and(|entry| !entry.is_file() || entry.len() > MAX_PROFILE_BYTES)
    {
        return Err(invalid());
    }
    let raw = match fs::read_to_string(path) {
        Ok(raw) => raw,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("无法读取视觉基因档案：{error}")),
    };
    validate_profile(&raw)?;
    Ok(Some(raw))
}

fn builtin_rules(profile: &Value) -> Vec<&Value> {
    let mut rules: Vec<_> = profile["rules"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|rule| rule["scope"] == "system_safety")
        .collect();
    rules.sort_by(|a, b| a["id"].as_str().cmp(&b["id"].as_str()));
    rules
}

fn write_profile(path: &Path, serialized: &str, expected: Option<&str>) -> Result<(), String> {
    let directory = path.parent().ok_or_else(invalid)?;
    if checked_metadata(directory)?.is_some_and(|entry| !entry.is_dir()) {
        return Err(invalid());
    }
    checked_metadata(&path.with_extension("json.lock"))?;
    let next = validate_profile(serialized)?;
    with_memory_file_lock(path, || {
        let current = read_profile(path)?;
        if current.as_deref() != expected {
            return Err("MEMORY_CONFLICT：视觉基因已在其他窗口更新。".to_string());
        }
        let revision = if let Some(raw) = current {
            let previous = validate_profile(&raw)?;
            if builtin_rules(&previous) != builtin_rules(&next) {
                return Err("系统视觉规则只读。".to_string());
            }
            previous["revision"].as_u64().and_then(|v| v.checked_add(1))
        } else {
            Some(1)
        };
        if next["revision"].as_u64() != revision {
            return Err(invalid());
        }
        atomic_write(path, serialized.as_bytes())
    })
}

fn profile_path(state: &AppState) -> Result<PathBuf, String> {
    state
        .config_path
        .parent()
        .and_then(Path::parent)
        .map(|root| root.join("visual-dna").join("profile.json"))
        .ok_or_else(invalid)
}

#[tauri::command]
pub(crate) fn visual_dna_read(state: State<AppState>) -> Result<Option<String>, String> {
    read_profile(&profile_path(&state)?)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) fn visual_dna_write(
    state: State<AppState>,
    serialized_data: String,
    expected_serialized: Option<String>,
) -> Result<(), String> {
    write_profile(
        &profile_path(&state)?,
        &serialized_data,
        expected_serialized.as_deref(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn visual_dna_atomic_write_rejects_stale_and_malformed_profiles() {
        let directory =
            std::env::temp_dir().join(format!("kk-visual-dna-{}", uuid::Uuid::new_v4()));
        let path = directory.join("visual-dna/profile.json");
        let first =
            r#"{"schemaVersion":1,"revision":1,"updatedAt":"2026-11-26","rules":[],"history":[]}"#;
        let second = first.replace("\"revision\":1", "\"revision\":2");
        assert_eq!(read_profile(&path).unwrap(), None);
        write_profile(&path, first, None).unwrap();
        write_profile(&path, &second, Some(first)).unwrap();
        assert!(write_profile(&path, &second, Some(first))
            .unwrap_err()
            .starts_with("MEMORY_CONFLICT"));
        assert!(write_profile(&path, "{}", Some(&second)).is_err());
        assert_eq!(
            read_profile(&path).unwrap().as_deref(),
            Some(second.as_str())
        );
        assert!(!directory.join("memory").exists());
        fs::remove_dir_all(directory).unwrap();
    }
}

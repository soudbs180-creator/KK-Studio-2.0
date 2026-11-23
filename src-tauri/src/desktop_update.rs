#[tauri::command]
pub fn desktop_update_enabled(app: tauri::AppHandle) -> bool {
    cfg!(windows)
        && app
            .config()
            .plugins
            .0
            .get("updater")
            .and_then(|config| config["pubkey"].as_str())
            .is_some_and(|key| !key.trim().is_empty())
}

#[cfg(windows)]
pub fn plugin(
) -> std::io::Result<tauri::plugin::TauriPlugin<tauri::Wry, tauri_plugin_updater::Config>> {
    let exe = dunce::canonicalize(std::env::current_exe()?)?;
    let directory = exe.parent().ok_or(std::io::ErrorKind::InvalidInput)?;
    // NSIS reads /D as the final unquoted argument, including spaces.
    let mut destination = std::ffi::OsString::from("/D=");
    destination.push(directory);
    Ok(tauri_plugin_updater::Builder::new()
        .installer_arg(destination)
        .build())
}

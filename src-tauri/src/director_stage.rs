use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
pub async fn open_director_stage(app: AppHandle, project_id: Option<String>) -> Result<(), String> {
    let project = project_id.as_deref().unwrap_or("home");
    if project.is_empty() || project.len() > 512 {
        return Err("项目标识无效。".into());
    }
    let key = format!("{:x}", Sha256::digest(project.as_bytes()));
    let label = format!("director-{key}");
    if let Some(window) = app.get_webview_window(&label) {
        window.show().map_err(|e| e.to_string())?;
        return window.set_focus().map_err(|e| e.to_string());
    }
    WebviewWindowBuilder::new(
        &app,
        label,
        WebviewUrl::App(format!("src/components/director/director.html?project={key}").into()),
    )
    .title("KK Design · 导演台")
    .inner_size(1160.0, 780.0)
    .build()
    .map(|_| ())
    .map_err(|e| e.to_string())
}

use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct InboundProjectRoot(Mutex<Option<PathBuf>>);

#[tauri::command]
pub async fn select_inbound_mcp_project(
    app: AppHandle,
    state: State<'_, InboundProjectRoot>,
) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_dialog::DialogExt;
        let folder = tauri::async_runtime::spawn_blocking(move || {
            app.dialog().file().blocking_pick_folder()
        })
        .await
        .map_err(|_| "无法选择项目目录。")?;
        let Some(folder) = folder else {
            return Ok(false);
        };
        let folder = folder.into_path().map_err(|_| "请选择本机目录。")?;
        let mut selected = state.0.lock().map_err(|_| "无法保存项目目录。")?;
        *selected = Some(folder);
        Ok(true)
    }
    #[cfg(not(desktop))]
    {
        let _ = (app, state);
        Err("当前平台不支持本机配置写入。".into())
    }
}

#[tauri::command]
pub async fn configure_inbound_mcp(
    app: AppHandle,
    state: State<'_, InboundProjectRoot>,
    request: Value,
) -> Result<Value, String> {
    let project_dir = state.0.lock().map_err(|_| "无法读取项目目录。")?.clone();
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || run(app, project_dir, request))
        .await
        .map_err(|_| "配置宿主未返回状态，请刷新后核对。".to_string())?;
    #[cfg(not(windows))]
    {
        let _ = (app, project_dir, request);
        Err("当前平台不支持本机配置写入。".into())
    }
}

#[cfg(windows)]
fn run(app: AppHandle, project_dir: Option<PathBuf>, request: Value) -> Result<Value, String> {
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    use zeroize::Zeroizing;

    let runtime = app
        .path()
        .resource_dir()
        .map_err(|_| "无法读取配置宿主。")?
        .join("agent-runtime");
    let runtime = dunce::simplified(&runtime);
    let node = runtime.join("node.exe");
    let entry = runtime.join("inbound-config-host.mjs");
    if !node.is_file() || !entry.is_file() {
        return Err("此桌面包缺少入站 MCP 配置宿主。".into());
    }
    let home = app.path().home_dir().map_err(|_| "无法定位用户目录。")?;
    let data = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "无法定位本机配置数据目录。")?;
    let guard = crate::provider_transaction::ProviderTransactionGuard::acquire()?;
    let vault = keyring::Entry::new("com.kkstudio.inbound-mcp", "journal-v1")
        .map_err(|_| "无法访问系统凭据库。")?;
    let key = Zeroizing::new(match vault.get_password() {
        Ok(key) => key,
        Err(keyring::Error::NoEntry) if !data.join("inbound-mcp.enc").exists() => {
            let key = format!(
                "{}{}",
                uuid::Uuid::new_v4().simple(),
                uuid::Uuid::new_v4().simple()
            );
            vault
                .set_password(&key)
                .map_err(|_| "无法保存撤销保护密钥。")?;
            key
        }
        _ => return Err("无法读取撤销保护密钥，配置文件已保留。".into()),
    });
    let request = Zeroizing::new(
        serde_json::to_vec(&serde_json::json!({
            "options": {
                "homeDir": home,
                "projectDir": project_dir,
                "stateDir": data,
                "key": key.as_str()
            },
            "request": request
        }))
        .map_err(|_| "无效的配置请求。")?,
    );
    if request.len() > 8192 {
        return Err("配置请求超过长度限制。".into());
    }
    let mut command = Command::new(node);
    command
        .arg(entry)
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    crate::agent_process::protect_node_startup(&mut command);
    let mut child = command.spawn().map_err(|_| "无法启动配置宿主。")?;
    let written = child
        .stdin
        .take()
        .is_some_and(|mut stdin| stdin.write_all(&request).is_ok());
    if !written {
        let _ = child.kill();
        let _ = child.wait();
        return Err("配置宿主未收到请求，请刷新后核对。".into());
    }
    let output = child
        .wait_with_output()
        .map_err(|_| "配置宿主未返回状态，请刷新后核对。")?;
    drop(guard);
    if !output.status.success() || output.stdout.len() > 16_384 {
        return Err("配置宿主未返回有效结果，请刷新后核对。".into());
    }
    serde_json::from_slice(&output.stdout).map_err(|_| "配置宿主返回的状态无效。".into())
}

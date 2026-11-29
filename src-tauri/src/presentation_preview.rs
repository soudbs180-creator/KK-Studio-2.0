use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
pub async fn open_presentation_preview(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("presentations") {
        window.show().map_err(|e| e.to_string())?;
        return window.set_focus().map_err(|e| e.to_string());
    }
    WebviewWindowBuilder::new(
        &app,
        "presentations",
        WebviewUrl::App("presentation.html".into()),
    )
    .on_web_resource_request(|request, response| {
        // PPTX slide positions use inline styles inside the sandboxed document.
        if request.uri().path() == "/plugins/presentation/index.html" {
            response.headers_mut().insert(
                tauri::http::header::CONTENT_SECURITY_POLICY,
                tauri::http::HeaderValue::from_static(
                    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data: blob:; font-src data: blob:; media-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
                ),
            );
        }
    })
    .title("KK Design · 演示文稿")
    .inner_size(1120.0, 780.0)
    .build()
    .map(|_| ())
    .map_err(|e| e.to_string())
}

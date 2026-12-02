//! Native image analysis uses the saved connection and verified archive originals.
use super::{append_bounded_chunk, Operation, MAX_MODEL, MAX_PROMPT};
use crate::{asset_storage::AssetRepository, credential_get, read_provider_config, AppState};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::State;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VisionRequest {
    connection_id: String,
    base_url: String,
    credential_ref: Option<String>,
    auth_mode: Option<String>,
    model: String,
    prompt: String,
    asset_ids: Vec<String>,
    json: bool,
}

impl VisionRequest {
    fn check(&self, saved: &Value) -> Result<bool, String> {
        if saved["kind"] != "user_byok"
            || matches!(saved["state"].as_str(), Some("disabled" | "quarantined"))
            || saved["baseUrl"].as_str() != Some(self.base_url.as_str())
            || saved["credentialRef"].as_str() != self.credential_ref.as_deref()
            || saved["authMode"].as_str().unwrap_or("api-key")
                != self.auth_mode.as_deref().unwrap_or("api-key")
            || saved["protocol"].as_str().unwrap_or("openai-chat") != "openai-chat"
        {
            return Err("视觉连接已变化，请重新选择。".into());
        }
        if self.asset_ids.is_empty()
            || self.asset_ids.len() > 6
            || self.prompt.trim().is_empty()
            || self.prompt.chars().count() > MAX_PROMPT
            || self.model.trim().is_empty()
            || self.model.chars().count() > MAX_MODEL
            || self.model.chars().any(char::is_control)
        {
            return Err("视觉请求的原图、模型或提示词无效。".into());
        }
        super::validate_provider_options(
            &self.base_url,
            Some("openai-chat"),
            self.auth_mode.as_deref(),
        )
    }
}

fn originals(assets: Arc<AssetRepository>, ids: Vec<String>) -> Result<Vec<Value>, String> {
    let mut parts = Vec::new();
    let mut total = 0;
    for id in ids {
        let image = assets.read(&id)?.ok_or("已归档的视觉原图缺失。")?;
        let mime = image.metadata["mime"].as_str().unwrap_or("");
        let encoded = image.data_base64.as_bytes();
        let padding = encoded
            .iter()
            .rev()
            .take_while(|&&byte| byte == b'=')
            .count();
        let size = (encoded.len() / 4 * 3).saturating_sub(padding);
        total += image.data_base64.len();
        if !matches!(
            mime,
            "image/png" | "image/jpeg" | "image/webp" | "image/gif"
        ) || !(1..=8 * 1024 * 1024).contains(&size)
            || total > 28 * 1024 * 1024
        {
            return Err("视觉原图格式或大小超限。".into());
        }
        parts.push(json!({"type":"image_url","image_url":{"url":format!("data:{mime};base64,{}", image.data_base64)}}));
    }
    Ok(parts)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn provider_vision_caption(
    app: State<'_, AppState>,
    request_id: String,
    window: tauri::Window,
    state: State<'_, crate::provider_model_requests::ModelRequests>,
    request: VisionRequest,
) -> Result<String, String> {
    state
        .claim(&request_id, window.label())?
        .run_with_timeout(
            std::time::Duration::from_secs(60),
            "视觉请求超时。",
            analyze(app, request),
        )
        .await
}

async fn analyze(app: State<'_, AppState>, request: VisionRequest) -> Result<String, String> {
    let config = read_provider_config(app.clone()).await?;
    let saved = config
        .connections
        .as_array()
        .and_then(|rows| {
            rows.iter()
                .find(|c| c["id"].as_str() == Some(&request.connection_id))
        })
        .ok_or("请重新选择已保存的视觉连接。")?;
    let needs_key = request.check(saved)?;
    let key = if needs_key {
        let reference = request
            .credential_ref
            .as_ref()
            .ok_or("视觉连接缺少凭据。")?;
        Some(zeroize::Zeroizing::new(
            credential_get(reference.clone())
                .await?
                .filter(|s| !s.trim().is_empty())
                .ok_or("视觉连接凭据不可用。")?,
        ))
    } else {
        None
    };
    let assets = Arc::clone(&app.assets);
    let mut parts = vec![json!({"type":"text","text":request.prompt})];
    parts.extend(
        tauri::async_runtime::spawn_blocking(move || originals(assets, request.asset_ids))
            .await
            .map_err(|_| "视觉原件读取中断。")??,
    );
    let url = reqwest::Url::parse(&format!(
        "{}/chat/completions",
        request.base_url.trim_end_matches('/')
    ))
    .map_err(|_| "视觉连接地址无效。")?;
    let (client, route) = app.task_host.network.client(&url).await?;
    let mut payload =
        json!({"model":request.model,"messages":[{"role":"user","content":parts}],"stream":false});
    if request.json {
        payload["response_format"] = json!({"type":"json_object"});
    }
    let mut builder = client.post(url).json(&payload);
    if let Some(secret) = key {
        builder = builder.bearer_auth(secret.as_str());
    }
    app.task_host.network.record(Operation::Text, route);
    let mut response = builder.send().await.map_err(|_| "视觉连接请求失败。")?;
    if !response.status().is_success() {
        return Err(format!(
            "视觉连接返回 HTTP {}。",
            response.status().as_u16()
        ));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "视觉响应中断。")? {
        append_bounded_chunk(&mut bytes, &chunk, 2 * 1024 * 1024)?;
    }
    parse_caption(&bytes)
}

fn parse_caption(bytes: &[u8]) -> Result<String, String> {
    let reply: Value = serde_json::from_slice(bytes).map_err(|_| "视觉响应格式无效。")?;
    let choice = &reply["choices"][0];
    if choice["finish_reason"] != "stop" {
        return Err("视觉响应未完整结束。".into());
    }
    choice["message"]["content"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= super::text::MAX_TEXT_BYTES)
        .map(str::to_owned)
        .ok_or("视觉模型未返回有效描述。".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_complete_bounded_captions() {
        let response = |reason: &str, text: &str| {
            serde_json::to_vec(
                &json!({"choices":[{"finish_reason":reason,"message":{"content":text}}]}),
            )
            .unwrap()
        };
        assert_eq!(
            parse_caption(&response("stop", "  蓝杯  ")).unwrap(),
            "蓝杯"
        );
        for data in [
            response("length", "partial"),
            response("stop", "  "),
            response("stop", &"x".repeat(super::super::text::MAX_TEXT_BYTES + 1)),
            b"{}".to_vec(),
        ] {
            assert!(parse_caption(&data).is_err());
        }
    }

    #[test]
    fn refuses_changed_receivers_and_unsupported_inputs_before_lookup() {
        let request:VisionRequest=serde_json::from_value(json!({"connectionId":"primary","baseUrl":"https://example.com/v1","credentialRef":"saved-ref","model":"visual","prompt":"describe","assetIds":["asset-1"],"json":false})).unwrap();
        let saved = json!({"id":"primary","kind":"user_byok","baseUrl":request.base_url,"credentialRef":"saved-ref"});
        assert!(request.check(&saved).unwrap());
        for (field, value) in [
            ("baseUrl", "https://other.example/v1"),
            ("credentialRef", "other"),
            ("state", "disabled"),
            ("protocol", "anthropic"),
            ("authMode", "none"),
        ] {
            let mut changed = saved.clone();
            changed[field] = json!(value);
            assert!(request.check(&changed).is_err());
        }
        let invalid = VisionRequest {
            asset_ids: vec![],
            ..request
        };
        assert!(invalid.check(&saved).is_err());
    }
}

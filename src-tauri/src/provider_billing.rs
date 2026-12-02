use reqwest::{Client, Url};
use serde::Serialize;
use serde_json::Value;
use std::time::Duration;

const MAX_BILLING_BYTES: usize = 128 * 1024;

#[derive(Serialize)]
pub(crate) struct Reply {
    status: u16,
    body: Option<Value>,
}

pub(crate) fn billing_base(value: &str) -> Result<Url, String> {
    let mut url = Url::parse(value).map_err(|_| "无效的供应商地址".to_string())?;
    if url.scheme() != "https"
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("计费查询需要不含凭据的 HTTPS 供应商地址".into());
    }
    let path = url.path().trim_end_matches('/');
    let tail = path.rsplit('/').next().unwrap_or_default();
    let version = tail.strip_prefix('v').is_some_and(|value| {
        let digits = value.split("beta").next().unwrap_or_default();
        !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit())
    });
    let path = if version {
        path.to_string()
    } else {
        format!("{path}/v1")
    };
    url.set_path(&path);
    Ok(url)
}

async fn request(client: &Client, mut endpoint: Url, suffix: &str, key: &str) -> Reply {
    let path = format!("{}{suffix}", endpoint.path());
    endpoint.set_path(&path);
    let Ok(mut response) = client.get(endpoint).bearer_auth(key).send().await else {
        return Reply {
            status: 0,
            body: None,
        };
    };
    let status = response.status().as_u16();
    if status != 200
        || response
            .content_length()
            .is_some_and(|size| size > MAX_BILLING_BYTES as u64)
    {
        return Reply { status, body: None };
    }
    let mut bytes = Vec::new();
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) if bytes.len().saturating_add(chunk.len()) <= MAX_BILLING_BYTES => {
                bytes.extend_from_slice(&chunk);
            }
            Ok(None) => {
                return Reply {
                    status,
                    body: serde_json::from_slice(&bytes).ok(),
                };
            }
            _ => {
                return Reply {
                    status: 0,
                    body: None,
                };
            }
        }
    }
}

pub(crate) async fn read(base: Url, key: &str) -> Result<[Reply; 2], String> {
    let client = Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(6))
        .build()
        .map_err(|_| "无法初始化供应商计费查询".to_string())?;
    let (usage, rate) = tokio::join!(
        request(&client, base.clone(), "/usage", key),
        request(&client, base, "/sub2api/billing", key)
    );
    Ok([usage, rate])
}

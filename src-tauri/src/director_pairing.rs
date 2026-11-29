use axum::{
    extract::{DefaultBodyLimit, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{Html, IntoResponse},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    net::{Ipv4Addr, UdpSocket},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{Manager, WebviewWindow};
use tokio::sync::oneshot;

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Description {
    #[serde(rename = "type")]
    kind: String,
    sdp: String,
}

#[derive(Clone)]
struct Exchange {
    secret: String,
    offer: Description,
    answer: Arc<Mutex<Option<Description>>>,
}
struct Active {
    exchange: Exchange,
    _close: oneshot::Sender<()>,
}
#[derive(Default)]
pub struct Pairings(Mutex<HashMap<String, Active>>);

impl Pairings {
    pub fn close(&self, label: &str) {
        if let Ok(mut sessions) = self.0.lock() {
            sessions.remove(label);
        }
    }
}
fn director(window: &WebviewWindow) -> Result<&str, String> {
    window
        .label()
        .strip_prefix("director-")
        .filter(|s| s.len() == 64 && s.bytes().all(|c| c.is_ascii_hexdigit()))
        .map(|_| window.label())
        .ok_or_else(|| "请从三维导演台发起配对。".into())
}
fn authorize(h: &HeaderMap, e: &Exchange) -> Result<(), StatusCode> {
    if h.get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        == Some(&e.secret)
    {
        Ok(())
    } else {
        Err(StatusCode::UNAUTHORIZED)
    }
}
fn valid(s: &Description, kind: &str) -> bool {
    s.kind == kind && s.sdp.len() <= 196608 && s.sdp.starts_with("v=0") && !s.sdp.contains('\0')
}
async fn offer(State(e): State<Exchange>, h: HeaderMap) -> Result<Json<Description>, StatusCode> {
    authorize(&h, &e)?;
    Ok(Json(e.offer))
}
async fn answer(
    State(e): State<Exchange>,
    h: HeaderMap,
    Json(s): Json<Description>,
) -> Result<StatusCode, StatusCode> {
    authorize(&h, &e)?;
    if !valid(&s, "answer") {
        return Err(StatusCode::BAD_REQUEST);
    }
    let mut slot = e
        .answer
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if let Some(previous) = slot.as_ref() {
        return if previous.sdp == s.sdp {
            Ok(StatusCode::NO_CONTENT)
        } else {
            Err(StatusCode::CONFLICT)
        };
    }
    *slot = Some(s);
    Ok(StatusCode::NO_CONTENT)
}
fn router(e: Exchange) -> Router {
    Router::new()
      .route("/",get(||async{Html(include_str!("../../public/director-phone.html"))}))
      .route("/tokens.css",get(||async{([(header::CONTENT_TYPE,"text/css; charset=utf-8")],include_str!("../../src/styles/tokens.css")).into_response()}))
      .route("/phone.js",get(||async{([(header::CONTENT_TYPE,"text/javascript; charset=utf-8")],include_str!("../../public/director-phone.js")).into_response()}))
      .route("/offer",get(offer)).route("/answer",post(answer))
      .layer(DefaultBodyLimit::max(220000))
      .layer(axum::middleware::map_response(|mut r:axum::response::Response|async move{
          let h=r.headers_mut();
          h.insert(header::CACHE_CONTROL,HeaderValue::from_static("no-store"));
          h.insert(header::REFERRER_POLICY,HeaderValue::from_static("no-referrer"));
          h.insert(header::CONTENT_SECURITY_POLICY,HeaderValue::from_static("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src blob:; img-src blob:; frame-ancestors 'none'; base-uri 'none'"));
          h.insert(header::X_CONTENT_TYPE_OPTIONS,HeaderValue::from_static("nosniff"));r
      })).with_state(e)
}
#[tauri::command]
pub async fn director_pair(window: WebviewWindow, offer: Description) -> Result<String, String> {
    let label = director(&window)?.to_owned();
    if !valid(&offer, "offer") {
        return Err("配对信息无效。".into());
    }
    let ip = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))
        .and_then(|s| {
            s.connect((Ipv4Addr::new(192, 0, 2, 1), 9))?;
            s.local_addr()
        })
        .map_err(|_| "没有可用的本机网络接口。")?
        .ip();
    let socket = tokio::net::TcpListener::bind((ip, 0))
        .await
        .map_err(|_| "无法在当前网络打开配对端口。")?;
    let addr = socket.local_addr().map_err(|e| e.to_string())?;
    let e = Exchange {
        secret: uuid::Uuid::new_v4().simple().to_string(),
        offer,
        answer: Default::default(),
    };
    let url = format!("http://{addr}/#{}", e.secret);
    let (tx, rx) = oneshot::channel();
    let app = window.app_handle().clone();
    let secret = e.secret.clone();
    app.state::<Pairings>()
        .0
        .lock()
        .map_err(|_| "配对状态不可用。")?
        .insert(
            label.clone(),
            Active {
                exchange: e.clone(),
                _close: tx,
            },
        );
    tauri::async_runtime::spawn(async move {
        let _ = axum::serve(socket, router(e))
            .with_graceful_shutdown(async move {
                let _ = tokio::time::timeout(Duration::from_secs(600), rx).await;
            })
            .await;
        let state = app.state::<Pairings>();
        if let Ok(mut sessions) = state.0.lock() {
            if sessions
                .get(&label)
                .is_some_and(|s| s.exchange.secret == secret)
            {
                sessions.remove(&label);
            }
        };
    });
    Ok(url)
}
#[tauri::command]
pub fn director_pair_answer(window: WebviewWindow) -> Result<Option<Description>, String> {
    let label = director(&window)?;
    let sessions = window.state::<Pairings>();
    let guard = sessions.0.lock().map_err(|_| "配对状态不可用。")?;
    let s = guard.get(label).ok_or("配对已结束或过期。")?;
    let answer = s
        .exchange
        .answer
        .lock()
        .map_err(|_| "配对状态不可用。")?
        .clone();
    Ok(answer)
}
#[tauri::command]
pub fn director_pair_close(window: WebviewWindow) -> Result<(), String> {
    window.state::<Pairings>().close(director(&window)?);
    Ok(())
}

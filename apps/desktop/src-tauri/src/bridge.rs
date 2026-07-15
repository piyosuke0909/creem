use crate::model::{BridgeRequest, CompleteRequest};
use crate::storage::Store;
use axum::{
    body::Bytes,
    extract::{DefaultBodyLimit, Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::Utc;
use serde::Deserialize;
use serde_json::{json, Value};
use std::net::SocketAddr;
use tower_http::cors::{Any, CorsLayer};

const BRIDGE_ADDRESS: &str = "127.0.0.1:38321";
type ApiError = (StatusCode, Json<Value>);

#[derive(Clone)]
struct BridgeState {
    store: Store,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RequestQuery {
    pairing_code: String,
    app: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AssetImportQuery {
    pairing_code: String,
    name: String,
}

pub async fn serve(store: Store) {
    let router = Router::new()
        .route("/health", get(health))
        .route("/v1/requests", get(list_requests))
        .route("/v1/requests/{request_id}/complete", post(complete_request))
        .route("/v1/assets/import", post(import_asset))
        .layer(DefaultBodyLimit::max(25 * 1024 * 1024))
        .layer(
            CorsLayer::new()
                .allow_origin(Any)
                .allow_methods(Any)
                .allow_headers(Any),
        )
        .with_state(BridgeState { store });
    let address: SocketAddr = BRIDGE_ADDRESS.parse().expect("fixed bridge address");
    match tokio::net::TcpListener::bind(address).await {
        Ok(listener) => {
            if let Err(error) = axum::serve(listener, router).await {
                eprintln!("CREEM bridge stopped: {error}");
            }
        }
        Err(error) => eprintln!("CREEM bridge could not start: {error}"),
    }
}

async fn import_asset(
    State(state): State<BridgeState>,
    Query(query): Query<AssetImportQuery>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let content_type = headers
        .get("content-type")
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .split(';')
        .next()
        .unwrap_or_default();
    if !["image/png", "image/jpeg"].contains(&content_type) {
        return Err(api_error(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "CanvaからはPNGまたはJPEGだけを取り込めます。",
        ));
    }
    if body.is_empty() {
        return Err(api_error(StatusCode::BAD_REQUEST, "素材データが空です。"));
    }
    let signature_is_valid = match content_type {
        "image/png" => body.starts_with(b"\x89PNG\r\n\x1a\n"),
        "image/jpeg" => body.starts_with(&[0xff, 0xd8, 0xff]),
        _ => false,
    };
    if !signature_is_valid {
        return Err(api_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "書き出された画像の形式を確認できませんでした。",
        ));
    }
    let file_stem = std::path::Path::new(&query.name)
        .file_stem()
        .and_then(|value| value.to_str())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or("canva-thumbnail");
    let extension = if content_type == "image/png" {
        "png"
    } else {
        "jpg"
    };
    let file_name = format!("{file_stem}.{extension}");
    let session = session_for_pairing(&state.store, &query.pairing_code)?;
    let (session, asset) = state
        .store
        .add_asset_bytes(&session.id, &file_name, &body, "canva")
        .map_err(internal_error)?;
    Ok((
        StatusCode::CREATED,
        Json(json!({ "asset": asset, "session": session })),
    ))
}

async fn health() -> Json<Value> {
    Json(json!({ "status": "ok", "product": "CREEM", "version": "0.1.0" }))
}

async fn list_requests(
    State(state): State<BridgeState>,
    Query(query): Query<RequestQuery>,
) -> Result<Json<Value>, ApiError> {
    if !["canva", "premiere"].contains(&query.app.as_str()) {
        return Err(api_error(
            StatusCode::BAD_REQUEST,
            "未対応の編集アプリです。",
        ));
    }
    let session = session_for_pairing(&state.store, &query.pairing_code)?;
    let current_assets = session.assets.clone();
    let requests = state
        .store
        .list_requests(&session.id)
        .map_err(internal_error)?
        .into_iter()
        .filter(|request| request.status == "pending" && request.target_app == query.app)
        .map(|mut request| {
            // A Canva export may be added after the Premiere request was queued.
            // Always hand the native app the latest shared Creator Session assets.
            request.assets = current_assets.clone();
            request
        })
        .collect::<Vec<_>>();
    Ok(Json(json!({
        "session": {
            "id": session.id,
            "projectName": session.project_name,
            "currentApp": session.current_app
        },
        "requests": requests
    })))
}

async fn complete_request(
    State(state): State<BridgeState>,
    Path(request_id): Path<String>,
    Json(input): Json<CompleteRequest>,
) -> Result<Json<Value>, ApiError> {
    let mut session = session_for_pairing(&state.store, &input.pairing_code)?;
    let path = state
        .store
        .request_file(&session.id, &request_id)
        .map_err(internal_error)?;
    let bytes = std::fs::read(&path)
        .map_err(|_| api_error(StatusCode::NOT_FOUND, "編集要求が見つかりません。"))?;
    let mut request: BridgeRequest = serde_json::from_slice(&bytes).map_err(internal_error)?;
    if request.status != "pending" {
        return Err(api_error(
            StatusCode::CONFLICT,
            "この編集要求は処理済みです。",
        ));
    }
    request.status = if input.success { "completed" } else { "failed" }.into();
    request.completed_at = Some(Utc::now().to_rfc3339());
    request.detail = input.detail.clone();
    state.store.save_request(&request).map_err(internal_error)?;

    if let Some(event) = session
        .events
        .iter_mut()
        .find(|event| event.id == request_id)
    {
        event.status = request.status.clone();
        event.detail = input.detail;
    }
    if input.success && request.kind == "apply" {
        if let Some(plan) = session.edit_plan.as_mut() {
            let remaining = state
                .store
                .list_requests(&session.id)
                .map_err(internal_error)?
                .into_iter()
                .any(|item| item.kind == "apply" && item.status == "pending");
            if !remaining {
                plan.status = "applied".into();
                plan.applied_at = Some(Utc::now().to_rfc3339());
                session.status = "applied".into();
            }
        }
    }
    if input.success && request.kind == "undo" {
        if let Some(plan) = session.edit_plan.as_mut() {
            plan.status = "draft".into();
            plan.applied_at = None;
        }
        session.status = "preview".into();
    }
    session.updated_at = Utc::now().to_rfc3339();
    state.store.save_session(&session).map_err(internal_error)?;
    Ok(Json(json!({ "ok": true, "session": session })))
}

fn session_for_pairing(
    store: &Store,
    pairing_code: &str,
) -> Result<crate::model::CreatorSession, ApiError> {
    if pairing_code.len() != 6
        || !pairing_code
            .chars()
            .all(|character| character.is_ascii_digit())
    {
        return Err(api_error(
            StatusCode::UNAUTHORIZED,
            "ペアリングコードが正しくありません。",
        ));
    }
    store
        .list_sessions()
        .map_err(internal_error)?
        .into_iter()
        .find(|session| session.bridge_pairing_code.as_deref() == Some(pairing_code))
        .ok_or_else(|| api_error(StatusCode::UNAUTHORIZED, "ペアリングコードが一致しません。"))
}

fn api_error(status: StatusCode, message: &str) -> ApiError {
    (status, Json(json!({ "error": message })))
}

fn internal_error(error: impl std::fmt::Display) -> ApiError {
    eprintln!("CREEM bridge error: {error}");
    api_error(
        StatusCode::INTERNAL_SERVER_ERROR,
        "CREEM内で処理に失敗しました。",
    )
}

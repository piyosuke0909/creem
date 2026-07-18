mod bridge;
mod model;
mod provider;
mod storage;

use chrono::Utc;
use model::{
    ApplyResult, BridgeRequest, ChatMessage, CreateSessionInput, CreatorSession, EditPlan,
    ProviderStatus, SessionEvent,
};
use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use storage::Store;
use tauri::{Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::ShortcutState;
use uuid::Uuid;

type CommandResult<T> = Result<T, String>;

fn friendly(error: impl std::fmt::Display) -> String {
    error.to_string()
}

#[tauri::command]
fn list_sessions(store: State<'_, Store>) -> CommandResult<Vec<CreatorSession>> {
    store.list_sessions().map_err(friendly)
}

#[tauri::command]
fn create_session(
    store: State<'_, Store>,
    input: CreateSessionInput,
) -> CommandResult<CreatorSession> {
    if input.idea.trim().is_empty() {
        return Err("作りたいものを一言で入力してください。".into());
    }
    store.create_session(input).map_err(friendly)
}

#[tauri::command]
fn save_session(
    store: State<'_, Store>,
    mut session: CreatorSession,
) -> CommandResult<CreatorSession> {
    // The persisted project path is authoritative and cannot be replaced by the webview.
    let existing = store.get_session(&session.id).map_err(friendly)?;
    session.project_path = existing.project_path;
    session.bridge_pairing_code = existing.bridge_pairing_code;
    session.updated_at = Utc::now().to_rfc3339();
    store.save_session(&session).map_err(friendly)
}

#[tauri::command]
fn get_session(store: State<'_, Store>, id: String) -> CommandResult<CreatorSession> {
    store.get_session(&id).map_err(friendly)
}

#[tauri::command]
async fn detect_providers() -> Vec<ProviderStatus> {
    tauri::async_runtime::spawn_blocking(provider::detect_providers)
        .await
        .unwrap_or_else(|_| Vec::new())
}

#[tauri::command]
fn connect_provider(provider: String) -> CommandResult<()> {
    provider::connect_provider(&provider).map_err(friendly)
}

#[tauri::command]
async fn generate_edit_plan(
    store: State<'_, Store>,
    session_id: String,
    provider: String,
    prompt: String,
) -> CommandResult<CreatorSession> {
    let mut session = store.get_session(&session_id).map_err(friendly)?;
    if prompt.trim().is_empty() {
        return Err("編集してほしい内容を入力してください。".into());
    }
    let status = provider::detect_providers()
        .into_iter()
        .find(|status| status.id == provider)
        .ok_or_else(|| "未対応のAIです。".to_string())?;
    let authenticated = status.authenticated == Some(true)
        || (provider == "agy" && status.installed && status.authenticated.is_none());
    if !status.installed || !authenticated {
        session.ai_provider = None;
        session.status = if session.edit_plan.is_some() {
            "preview".into()
        } else {
            "idea".into()
        };
        session.updated_at = Utc::now().to_rfc3339();
        store.save_session(&session).map_err(friendly)?;
        return Err(format!(
            "{}へのログインが完了していません。『ログイン』を押して認証後、もう一度選んでください。",
            status.label
        ));
    }
    grant_permission(&mut session, "project_read", None);
    grant_permission(&mut session, "proposal", None);
    session.ai_provider = Some(provider.clone());
    session.status = "planning".into();
    session.messages.push(ChatMessage {
        id: Uuid::new_v4().to_string(),
        role: "user".into(),
        text: prompt.clone(),
        created_at: Utc::now().to_rfc3339(),
    });
    session.updated_at = Utc::now().to_rfc3339();
    store.save_session(&session).map_err(friendly)?;

    let plan = match provider::generate_plan(&provider, &session, &prompt).await {
        Ok(plan) => plan,
        Err(error) => {
            session.status = if session.edit_plan.is_some() {
                "preview".into()
            } else {
                "idea".into()
            };
            session.messages.push(ChatMessage {
                id: Uuid::new_v4().to_string(),
                role: "assistant".into(),
                text:
                    "AIから編集案を受け取れませんでした。接続を確認して、もう一度送信してください。"
                        .into(),
                created_at: Utc::now().to_rfc3339(),
            });
            session.updated_at = Utc::now().to_rfc3339();
            store.save_session(&session).map_err(friendly)?;
            return Err(friendly(error));
        }
    };
    session.messages.push(ChatMessage {
        id: Uuid::new_v4().to_string(),
        role: "assistant".into(),
        text: plan.summary.clone(),
        created_at: Utc::now().to_rfc3339(),
    });
    session.edit_plan = Some(plan);
    session.status = "preview".into();
    session.current_step = "plan".into();
    session.updated_at = Utc::now().to_rfc3339();
    store.save_session(&session).map_err(friendly)
}

#[tauri::command]
fn add_assets(
    store: State<'_, Store>,
    session_id: String,
    paths: Vec<String>,
) -> CommandResult<CreatorSession> {
    store.add_assets(&session_id, paths).map_err(friendly)
}

#[tauri::command]
fn open_creator_app(
    store: State<'_, Store>,
    session_id: String,
    app: String,
) -> CommandResult<CreatorSession> {
    let mut session = store.get_session(&session_id).map_err(friendly)?;
    match app.as_str() {
        "canva" => open::that("https://www.canva.com/").map_err(friendly)?,
        "premiere" => open_premiere()?,
        _ => return Err("未対応の制作アプリです。".into()),
    }
    session.current_app = app.clone();
    session.next_app = (app == "canva").then(|| "premiere".into());
    session.current_step = if app == "canva" { "thumbnail" } else { "edit" }.into();
    session.status = "editing".into();
    session.updated_at = Utc::now().to_rfc3339();
    store.save_session(&session).map_err(friendly)
}

#[tauri::command]
fn apply_edit_plan(
    store: State<'_, Store>,
    session_id: String,
    mut plan: EditPlan,
) -> CommandResult<ApplyResult> {
    let mut session = store.get_session(&session_id).map_err(friendly)?;
    if plan.changes.is_empty() {
        return Err("適用できる変更がありません。".into());
    }
    store.snapshot(&session).map_err(friendly)?;
    let target_apps = plan
        .changes
        .iter()
        .map(|change| change.target_app.clone())
        .collect::<BTreeSet<_>>();
    if target_apps
        .iter()
        .any(|app| !["canva", "premiere"].contains(&app.as_str()))
    {
        return Err("編集案に未対応の制作アプリが含まれています。".into());
    }

    plan.status = "approved".into();
    plan.applied_at = None;
    let mut request_ids = Vec::new();
    for app in target_apps {
        grant_permission(&mut session, "app_write", Some(&app));
        let request_id = Uuid::new_v4().to_string();
        let mut app_plan = plan.clone();
        app_plan.changes.retain(|change| change.target_app == app);
        let request = BridgeRequest {
            request_id: request_id.clone(),
            source_request_id: None,
            session_id: session.id.clone(),
            kind: "apply".into(),
            target_app: app.clone(),
            plan: Some(app_plan),
            assets: session.assets.clone(),
            status: "pending".into(),
            created_at: Utc::now().to_rfc3339(),
            completed_at: None,
            detail: None,
        };
        store.save_request(&request).map_err(friendly)?;
        session.events.push(SessionEvent {
            id: request_id.clone(),
            action: format!("apply:{}", plan.id),
            app,
            status: "pending".into(),
            detail: Some("制作アプリでの承認待ち".into()),
            created_at: Utc::now().to_rfc3339(),
        });
        request_ids.push(request_id);
    }
    session.edit_plan = Some(plan);
    session.status = "editing".into();
    session.updated_at = Utc::now().to_rfc3339();
    let session = store.save_session(&session).map_err(friendly)?;
    Ok(ApplyResult {
        session,
        request_id: request_ids
            .into_iter()
            .next()
            .expect("at least one target app"),
        bridge_status: "queued".into(),
    })
}

#[tauri::command]
fn undo_last_change(store: State<'_, Store>, session_id: String) -> CommandResult<CreatorSession> {
    let mut session = store.get_session(&session_id).map_err(friendly)?;
    let mut target_apps = BTreeMap::new();
    for event in session
        .events
        .iter()
        .rev()
        .filter(|event| event.action.starts_with("apply:") && event.status == "completed")
    {
        target_apps
            .entry(event.app.clone())
            .or_insert_with(|| event.id.clone());
    }
    if target_apps.is_empty() {
        return Err("取り消せる適用済み編集がありません。".into());
    }
    for (app, source_request_id) in target_apps {
        let request_id = Uuid::new_v4().to_string();
        let request = BridgeRequest {
            request_id: request_id.clone(),
            source_request_id: Some(source_request_id),
            session_id: session.id.clone(),
            kind: "undo".into(),
            target_app: app.clone(),
            plan: session.edit_plan.clone(),
            assets: session.assets.clone(),
            status: "pending".into(),
            created_at: Utc::now().to_rfc3339(),
            completed_at: None,
            detail: None,
        };
        store.save_request(&request).map_err(friendly)?;
        session.events.push(SessionEvent {
            id: request_id,
            action: "undo".into(),
            app,
            status: "pending".into(),
            detail: Some("制作アプリでUndo待ち".into()),
            created_at: Utc::now().to_rfc3339(),
        });
    }
    session.updated_at = Utc::now().to_rfc3339();
    store.save_session(&session).map_err(friendly)
}

#[tauri::command]
fn show_creator_bar(app: tauri::AppHandle, session_id: String) -> CommandResult<()> {
    // Validate the id before embedding it in the local application URL.
    Uuid::parse_str(&session_id).map_err(friendly)?;
    if let Some(window) = app.get_webview_window("creator-bar") {
        window
            .eval(&format!(
                "window.location.search='?window=creator-bar&session={session_id}'"
            ))
            .map_err(friendly)?;
        window.show().map_err(friendly)?;
        window.set_focus().map_err(friendly)?;
    } else {
        let builder = WebviewWindowBuilder::new(
            &app,
            "creator-bar",
            WebviewUrl::App(format!("index.html?window=creator-bar&session={session_id}").into()),
        )
        .title("CREEM Creator Bar")
        .inner_size(720.0, 94.0)
        .min_inner_size(460.0, 80.0)
        .decorations(false)
        .resizable(true)
        .always_on_top(true)
        .skip_taskbar(true);
        // Tauri exposes transparent macOS webviews only through a private API.
        // Keep the Creator Bar opaque on macOS so a signed release remains
        // compatible with standard macOS distribution requirements.
        #[cfg(not(target_os = "macos"))]
        let builder = builder.transparent(true);
        builder.build().map_err(friendly)?;
    }
    if let Some(main) = app.get_webview_window("main") {
        main.hide().map_err(friendly)?;
    }
    Ok(())
}

#[tauri::command]
fn show_main_window(app: tauri::AppHandle, _session_id: Option<String>) -> CommandResult<()> {
    if let Some(main) = app.get_webview_window("main") {
        main.show().map_err(friendly)?;
        main.set_focus().map_err(friendly)?;
    }
    if let Some(bar) = app.get_webview_window("creator-bar") {
        bar.hide().map_err(friendly)?;
    }
    Ok(())
}

#[tauri::command]
fn resize_creator_bar(app: tauri::AppHandle, expanded: bool) -> CommandResult<()> {
    if let Some(bar) = app.get_webview_window("creator-bar") {
        let height = if expanded { 440.0 } else { 94.0 };
        bar.set_size(tauri::LogicalSize::new(720.0, height))
            .map_err(friendly)?;
    }
    Ok(())
}

#[tauri::command]
fn hide_creator_bar(app: tauri::AppHandle) -> CommandResult<()> {
    if let Some(bar) = app.get_webview_window("creator-bar") {
        bar.hide().map_err(friendly)?;
    }
    Ok(())
}

fn grant_permission(session: &mut CreatorSession, scope: &str, app: Option<&str>) {
    let now = Utc::now().to_rfc3339();
    if let Some(permission) = session
        .permissions
        .iter_mut()
        .find(|permission| permission.scope == scope && permission.app.as_deref() == app)
    {
        permission.status = "granted".into();
        permission.granted_at = Some(now);
    }
}

fn open_premiere() -> CommandResult<()> {
    if let Some(path) = find_premiere() {
        #[cfg(target_os = "macos")]
        std::process::Command::new("open")
            .arg(path)
            .spawn()
            .map_err(friendly)?;
        #[cfg(not(target_os = "macos"))]
        std::process::Command::new(path).spawn().map_err(friendly)?;
        return Ok(());
    }
    Err("Adobe Premiere Proが見つかりません。Premiere Pro 25.6以降をインストールしてから再試行してください。".into())
}

#[cfg(target_os = "windows")]
fn find_premiere() -> Option<PathBuf> {
    let program_files = std::env::var_os("ProgramFiles").map(PathBuf::from)?;
    let adobe = program_files.join("Adobe");
    let entries = std::fs::read_dir(adobe).ok()?;
    for entry in entries.flatten() {
        if !entry
            .file_name()
            .to_string_lossy()
            .starts_with("Adobe Premiere Pro")
        {
            continue;
        }
        let candidate = entry.path().join("Adobe Premiere Pro.exe");
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

#[cfg(target_os = "macos")]
fn find_premiere() -> Option<PathBuf> {
    let mut applications = vec![PathBuf::from("/Applications")];
    if let Some(home) = std::env::var_os("HOME") {
        applications.push(PathBuf::from(home).join("Applications"));
    }

    for directory in applications {
        let Ok(entries) = std::fs::read_dir(directory) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name();
            if path.is_dir()
                && path.extension().is_some_and(|extension| extension == "app")
                && name
                    .to_string_lossy()
                    .starts_with("Adobe Premiere Pro")
            {
                return Some(path);
            }
        }
    }
    None
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn find_premiere() -> Option<PathBuf> {
    None
}

#[cfg(target_os = "macos")]
fn configure_macos_provider_path() {
    let mut search_paths = Vec::new();
    if let Some(home) = std::env::var_os("HOME") {
        let home = PathBuf::from(home);
        search_paths.extend([
            home.join(".local/bin"),
            home.join(".cargo/bin"),
            home.join(".volta/bin"),
            home.join(".bun/bin"),
            home.join(".npm-global/bin"),
            home.join(".local/share/mise/shims"),
        ]);
    }
    search_paths.extend([
        PathBuf::from("/opt/homebrew/bin"),
        PathBuf::from("/usr/local/bin"),
    ]);

    let existing_paths = std::env::var_os("PATH")
        .map(|value| std::env::split_paths(&value).collect::<Vec<_>>())
        .unwrap_or_default();
    let mut paths = search_paths
        .into_iter()
        .filter(|path| path.is_dir() && !existing_paths.contains(path))
        .collect::<Vec<_>>();
    paths.extend(existing_paths);
    if let Ok(path) = std::env::join_paths(paths) {
        // Finder-launched apps do not read shell configuration files. Add common
        // package-manager locations so Codex, Claude Code, and AGY are discoverable.
        std::env::set_var("PATH", path);
    }
}

#[cfg(not(target_os = "macos"))]
fn configure_macos_provider_path() {}

pub fn run() {
    configure_macos_provider_path();
    let shortcut_plugin = tauri_plugin_global_shortcut::Builder::new()
        .with_shortcut("CommandOrControl+Shift+Space")
        .expect("valid CREEM shortcut")
        .with_handler(|app, _shortcut, event| {
            if event.state != ShortcutState::Pressed {
                return;
            }
            if let Some(bar) = app.get_webview_window("creator-bar") {
                if bar.is_visible().unwrap_or(false) {
                    let _ = show_main_window(app.clone(), None);
                } else {
                    let _ = bar.show();
                    let _ = bar.set_focus();
                    if let Some(main) = app.get_webview_window("main") {
                        let _ = main.hide();
                    }
                }
                return;
            }
            let store = app.state::<Store>();
            if let Ok(Some(session)) = store.list_sessions().map(|items| items.into_iter().next()) {
                let _ = show_creator_bar(app.clone(), session.id);
            }
        })
        .build();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(shortcut_plugin)
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            let store = Store::new(app_data_dir)?;
            app.manage(store.clone());
            tauri::async_runtime::spawn(bridge::serve(store));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_sessions,
            create_session,
            save_session,
            get_session,
            detect_providers,
            connect_provider,
            generate_edit_plan,
            add_assets,
            open_creator_app,
            apply_edit_plan,
            undo_last_change,
            show_creator_bar,
            show_main_window,
            resize_creator_bar,
            hide_creator_bar,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CREEM");
}

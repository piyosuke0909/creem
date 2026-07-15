use crate::model::{
    BridgeRequest, ChatMessage, CreateSessionInput, CreatorAsset, CreatorSession, SessionPermission,
};
use anyhow::{anyhow, Context, Result};
use chrono::Utc;
use rand::Rng;
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

#[derive(Clone)]
pub struct Store {
    root: PathBuf,
}

impl Store {
    pub fn new(app_data_dir: PathBuf) -> Result<Self> {
        let root = app_data_dir.join("projects");
        fs::create_dir_all(&root)?;
        let store = Self { root };
        store.recover_interrupted_sessions()?;
        Ok(store)
    }

    fn recover_interrupted_sessions(&self) -> Result<()> {
        for mut session in self.list_sessions()? {
            if session.status != "planning" {
                continue;
            }
            session.status = if session.edit_plan.is_some() {
                "preview".into()
            } else {
                "idea".into()
            };
            session.ai_provider = None;
            session.messages.push(ChatMessage {
                id: Uuid::new_v4().to_string(),
                role: "assistant".into(),
                text: "前回のAI処理は完了しませんでした。AIの接続を確認して、もう一度送信してください。"
                    .into(),
                created_at: Utc::now().to_rfc3339(),
            });
            session.updated_at = Utc::now().to_rfc3339();
            self.save_session(&session)?;
        }
        Ok(())
    }

    fn validated_id(id: &str) -> Result<&str> {
        Uuid::parse_str(id).map_err(|_| anyhow!("プロジェクトIDが正しくありません。"))?;
        Ok(id)
    }

    pub fn session_dir(&self, id: &str) -> Result<PathBuf> {
        Ok(self.root.join(Self::validated_id(id)?))
    }

    pub fn session_file(&self, id: &str) -> Result<PathBuf> {
        Ok(self.session_dir(id)?.join("creator-session.json"))
    }

    pub fn create_session(&self, input: CreateSessionInput) -> Result<CreatorSession> {
        let id = Uuid::new_v4().to_string();
        let project_dir = self.session_dir(&id)?;
        fs::create_dir_all(project_dir.join("assets"))?;
        fs::create_dir_all(project_dir.join("bridge").join("outbox"))?;
        fs::create_dir_all(project_dir.join("backups"))?;

        let now = Utc::now().to_rfc3339();
        let existing_codes = self
            .list_sessions()?
            .into_iter()
            .filter_map(|session| session.bridge_pairing_code)
            .collect::<std::collections::HashSet<_>>();
        let pairing_code = (0..100)
            .map(|_| format!("{:06}", rand::rng().random_range(0..1_000_000)))
            .find(|code| !existing_codes.contains(code))
            .ok_or_else(|| anyhow!("安全なペアリングコードを作成できませんでした。"))?;
        let project_name = input
            .project_name
            .filter(|name| !name.trim().is_empty())
            .unwrap_or_else(|| derive_project_name(&input.idea));
        let session = CreatorSession {
            id,
            project_name,
            idea: input.idea.clone(),
            platform: input.platform,
            target_duration: input.target_duration,
            ai_provider: None,
            ai_conversation_id: None,
            current_app: "none".into(),
            next_app: None,
            current_step: "idea".into(),
            completed_steps: vec![],
            status: "idea".into(),
            assets: vec![],
            permissions: initial_permissions(),
            messages: vec![ChatMessage {
                id: Uuid::new_v4().to_string(),
                role: "system".into(),
                text:
                    "このコンソールは、この制作だけを扱います。CREEMは実編集の前に必ず確認します。"
                        .into(),
                created_at: now.clone(),
            }],
            edit_plan: None,
            events: vec![],
            project_path: project_dir.to_string_lossy().into_owned(),
            bridge_pairing_code: Some(pairing_code),
            created_at: now.clone(),
            updated_at: now,
        };
        self.save_session(&session)
    }

    pub fn save_session(&self, session: &CreatorSession) -> Result<CreatorSession> {
        let path = self.session_file(&session.id)?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let temporary = path.with_extension("json.tmp");
        fs::write(&temporary, serde_json::to_vec_pretty(session)?)?;
        fs::rename(&temporary, &path)?;
        Ok(session.clone())
    }

    pub fn get_session(&self, id: &str) -> Result<CreatorSession> {
        let path = self.session_file(id)?;
        let bytes = fs::read(&path)
            .with_context(|| format!("プロジェクトを読み込めませんでした: {}", path.display()))?;
        Ok(serde_json::from_slice(&bytes)?)
    }

    pub fn list_sessions(&self) -> Result<Vec<CreatorSession>> {
        let mut sessions = Vec::new();
        for entry in fs::read_dir(&self.root)? {
            let entry = entry?;
            if !entry.file_type()?.is_dir() {
                continue;
            }
            let path = entry.path().join("creator-session.json");
            if let Ok(bytes) = fs::read(path) {
                if let Ok(session) = serde_json::from_slice::<CreatorSession>(&bytes) {
                    sessions.push(session);
                }
            }
        }
        sessions.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(sessions)
    }

    pub fn add_assets(&self, id: &str, paths: Vec<String>) -> Result<CreatorSession> {
        let mut session = self.get_session(id)?;
        let assets_dir = self.session_dir(id)?.join("assets");
        fs::create_dir_all(&assets_dir)?;
        for raw_path in paths {
            let source = PathBuf::from(&raw_path);
            if !source.is_file() {
                continue;
            }
            let original_name = source
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("asset")
                .to_owned();
            let asset_id = Uuid::new_v4().to_string();
            let destination = assets_dir.join(format!("{}_{}", &asset_id[..8], original_name));
            fs::copy(&source, &destination)?;
            let metadata = fs::metadata(&destination)?;
            session.assets.push(CreatorAsset {
                id: asset_id,
                name: original_name,
                path: destination.to_string_lossy().into_owned(),
                asset_type: asset_type(&source),
                source_app: None,
                size: Some(metadata.len()),
                created_at: Utc::now().to_rfc3339(),
            });
        }
        session.current_step = "assets".into();
        session.updated_at = Utc::now().to_rfc3339();
        self.save_session(&session)
    }

    pub fn add_asset_bytes(
        &self,
        id: &str,
        name: &str,
        bytes: &[u8],
        source_app: &str,
    ) -> Result<(CreatorSession, CreatorAsset)> {
        if bytes.is_empty() {
            return Err(anyhow!("素材データが空です。"));
        }
        let mut session = self.get_session(id)?;
        let assets_dir = self.session_dir(id)?.join("assets");
        fs::create_dir_all(&assets_dir)?;
        let safe_name = safe_asset_name(name);
        let asset_id = Uuid::new_v4().to_string();
        let destination = assets_dir.join(format!("{}_{}", &asset_id[..8], safe_name));
        fs::write(&destination, bytes)?;
        let asset = CreatorAsset {
            id: asset_id,
            name: safe_name,
            path: destination.to_string_lossy().into_owned(),
            asset_type: asset_type(&destination),
            source_app: Some(source_app.into()),
            size: Some(bytes.len() as u64),
            created_at: Utc::now().to_rfc3339(),
        };
        session.assets.push(asset.clone());
        session.current_step = "assets".into();
        session.updated_at = Utc::now().to_rfc3339();
        let session = self.save_session(&session)?;
        Ok((session, asset))
    }

    pub fn snapshot(&self, session: &CreatorSession) -> Result<PathBuf> {
        let stamp = Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
        let path = self
            .session_dir(&session.id)?
            .join("backups")
            .join(format!("{stamp}.json"));
        fs::write(&path, serde_json::to_vec_pretty(session)?)?;
        Ok(path)
    }

    pub fn save_request(&self, request: &BridgeRequest) -> Result<()> {
        let path = self.request_file(&request.session_id, &request.request_id)?;
        fs::write(path, serde_json::to_vec_pretty(request)?)?;
        Ok(())
    }

    pub fn request_file(&self, session_id: &str, request_id: &str) -> Result<PathBuf> {
        Uuid::parse_str(request_id).map_err(|_| anyhow!("編集要求IDが正しくありません。"))?;
        let outbox = self.session_dir(session_id)?.join("bridge").join("outbox");
        fs::create_dir_all(&outbox)?;
        Ok(outbox.join(format!("{request_id}.json")))
    }

    pub fn list_requests(&self, session_id: &str) -> Result<Vec<BridgeRequest>> {
        let outbox = self.session_dir(session_id)?.join("bridge").join("outbox");
        let mut requests = Vec::new();
        if !outbox.exists() {
            return Ok(requests);
        }
        for entry in fs::read_dir(outbox)? {
            let entry = entry?;
            if entry.path().extension().and_then(|value| value.to_str()) != Some("json") {
                continue;
            }
            if let Ok(bytes) = fs::read(entry.path()) {
                if let Ok(request) = serde_json::from_slice::<BridgeRequest>(&bytes) {
                    requests.push(request);
                }
            }
        }
        requests.sort_by(|a, b| a.created_at.cmp(&b.created_at));
        Ok(requests)
    }
}

fn derive_project_name(idea: &str) -> String {
    let compact = idea.split_whitespace().collect::<Vec<_>>().join(" ");
    let name: String = compact.chars().take(28).collect();
    if name.is_empty() {
        "新しいクリエイティブ".into()
    } else {
        name
    }
}

fn asset_type(path: &Path) -> String {
    match path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "mp4" | "mov" | "mxf" | "avi" | "webm" => "video",
        "png" | "jpg" | "jpeg" | "webp" | "gif" => "image",
        "wav" | "mp3" | "aac" | "m4a" => "audio",
        "srt" | "vtt" => "subtitle",
        _ => "other",
    }
    .into()
}

fn safe_asset_name(name: &str) -> String {
    let file_name = Path::new(name)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("canva-export.png");
    let sanitized = file_name
        .chars()
        .filter(|character| {
            !matches!(
                character,
                '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'
            )
        })
        .take(120)
        .collect::<String>();
    let trimmed = sanitized.trim().trim_matches('.');
    if trimmed.is_empty() {
        "canva-export.png".into()
    } else if Path::new(trimmed).extension().is_none() {
        format!("{trimmed}.png")
    } else {
        trimmed.into()
    }
}

fn initial_permissions() -> Vec<SessionPermission> {
    [
        ("project-read", "project_read", None),
        ("proposal", "proposal", None),
        ("canva-write", "app_write", Some("canva")),
        ("premiere-write", "app_write", Some("premiere")),
        ("export", "export", None),
        ("publish", "publish", None),
    ]
    .into_iter()
    .map(|(id, scope, app)| SessionPermission {
        id: id.into(),
        scope: scope.into(),
        app: app.map(String::from),
        status: "not_requested".into(),
        granted_at: None,
    })
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derives_a_short_project_name() {
        assert_eq!(
            derive_project_name("  朝の ルーティン 動画  "),
            "朝の ルーティン 動画"
        );
        assert_eq!(derive_project_name("   "), "新しいクリエイティブ");
    }

    #[test]
    fn identifies_creator_assets() {
        assert_eq!(asset_type(Path::new("clip.MP4")), "video");
        assert_eq!(asset_type(Path::new("captions.srt")), "subtitle");
    }

    #[test]
    fn sanitizes_bridge_asset_names() {
        assert_eq!(safe_asset_name("../../thumb:final?.png"), "thumbfinal.png");
        assert_eq!(safe_asset_name("サムネイル"), "サムネイル.png");
    }

    #[test]
    fn keeps_sessions_and_canva_assets_isolated() {
        let temp = tempfile::tempdir().unwrap();
        let store = Store::new(temp.path().to_path_buf()).unwrap();
        let first = store
            .create_session(CreateSessionInput {
                idea: "料理動画".into(),
                project_name: None,
                platform: "youtube".into(),
                target_duration: 60,
            })
            .unwrap();
        let second = store
            .create_session(CreateSessionInput {
                idea: "旅行ショート".into(),
                project_name: None,
                platform: "tiktok".into(),
                target_duration: 30,
            })
            .unwrap();

        let (updated, asset) = store
            .add_asset_bytes(&first.id, "thumbnail.png", b"png-data", "canva")
            .unwrap();
        assert_eq!(asset.source_app.as_deref(), Some("canva"));
        assert!(Path::new(&asset.path).starts_with(&updated.project_path));
        assert_eq!(store.get_session(&first.id).unwrap().assets.len(), 1);
        assert!(store.get_session(&second.id).unwrap().assets.is_empty());
        assert_ne!(first.id, second.id);
        assert_ne!(first.bridge_pairing_code, second.bridge_pairing_code);
    }

    #[test]
    fn recovers_a_project_interrupted_during_ai_planning() {
        let temp = tempfile::tempdir().unwrap();
        let store = Store::new(temp.path().to_path_buf()).unwrap();
        let mut session = store
            .create_session(CreateSessionInput {
                idea: "止まった制作".into(),
                project_name: None,
                platform: "youtube".into(),
                target_duration: 60,
            })
            .unwrap();
        session.status = "planning".into();
        store.save_session(&session).unwrap();

        let reopened = Store::new(temp.path().to_path_buf()).unwrap();
        let recovered = reopened.get_session(&session.id).unwrap();
        assert_eq!(recovered.status, "idea");
        assert!(recovered
            .messages
            .last()
            .unwrap()
            .text
            .contains("完了しませんでした"));
    }
}

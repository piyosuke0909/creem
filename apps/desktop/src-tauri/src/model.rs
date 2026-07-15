use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSessionInput {
    pub idea: String,
    pub project_name: Option<String>,
    pub platform: String,
    pub target_duration: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionPermission {
    pub id: String,
    pub scope: String,
    pub app: Option<String>,
    pub status: String,
    pub granted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatorAsset {
    pub id: String,
    pub name: String,
    pub path: String,
    #[serde(rename = "type")]
    pub asset_type: String,
    pub source_app: Option<String>,
    pub size: Option<u64>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditChange {
    #[serde(default)]
    pub id: String,
    #[serde(rename = "type")]
    pub change_type: String,
    pub label: String,
    pub description: String,
    pub target_app: String,
    pub target: Option<String>,
    pub start_seconds: Option<f64>,
    pub end_seconds: Option<f64>,
    pub value: Option<String>,
    pub risk: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditPlan {
    pub id: String,
    pub title: String,
    pub goal: String,
    pub summary: String,
    pub provider: String,
    pub changes: Vec<EditChange>,
    #[serde(default)]
    pub protected_moments: Vec<String>,
    pub status: String,
    pub created_at: String,
    pub applied_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub id: String,
    pub role: String,
    pub text: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionEvent {
    pub id: String,
    pub action: String,
    pub app: String,
    pub status: String,
    pub detail: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatorSession {
    pub id: String,
    pub project_name: String,
    pub idea: String,
    pub platform: String,
    pub target_duration: u32,
    pub ai_provider: Option<String>,
    pub ai_conversation_id: Option<String>,
    pub current_app: String,
    pub next_app: Option<String>,
    pub current_step: String,
    pub completed_steps: Vec<String>,
    pub status: String,
    pub assets: Vec<CreatorAsset>,
    pub permissions: Vec<SessionPermission>,
    pub messages: Vec<ChatMessage>,
    pub edit_plan: Option<EditPlan>,
    pub events: Vec<SessionEvent>,
    pub project_path: String,
    pub bridge_pairing_code: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatus {
    pub id: String,
    pub label: String,
    pub installed: bool,
    pub authenticated: Option<bool>,
    pub version: Option<String>,
    pub executable: Option<String>,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyResult {
    pub session: CreatorSession,
    pub request_id: String,
    pub bridge_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeRequest {
    pub request_id: String,
    pub source_request_id: Option<String>,
    pub session_id: String,
    pub kind: String,
    pub target_app: String,
    pub plan: Option<EditPlan>,
    pub assets: Vec<CreatorAsset>,
    pub status: String,
    pub created_at: String,
    pub completed_at: Option<String>,
    pub detail: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompleteRequest {
    pub pairing_code: String,
    pub success: bool,
    pub detail: Option<String>,
}

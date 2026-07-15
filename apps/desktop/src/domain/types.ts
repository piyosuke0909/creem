export type Platform = "youtube" | "instagram" | "tiktok";
export type CreatorApp = "canva" | "premiere" | "none";
export type ProviderId = "agy" | "claude-code" | "codex";
export type SessionStatus =
  | "idea"
  | "planning"
  | "preview"
  | "applied"
  | "editing"
  | "completed";

export type PermissionScope =
  | "project_read"
  | "proposal"
  | "app_write"
  | "export"
  | "publish";

export interface SessionPermission {
  id: string;
  scope: PermissionScope;
  app?: CreatorApp;
  status: "not_requested" | "granted" | "denied";
  grantedAt?: string;
}

export interface CreatorAsset {
  id: string;
  name: string;
  path: string;
  type: "video" | "image" | "audio" | "subtitle" | "other";
  sourceApp?: CreatorApp;
  size?: number;
  createdAt: string;
}

export interface EditChange {
  id: string;
  type:
    | "trim"
    | "reorder"
    | "caption"
    | "music"
    | "text"
    | "color"
    | "import"
    | "create_sequence";
  label: string;
  description: string;
  targetApp: Exclude<CreatorApp, "none">;
  target?: string;
  startSeconds?: number;
  endSeconds?: number;
  value?: string;
  risk: "safe" | "review" | "destructive";
}

export interface EditPlan {
  id: string;
  title: string;
  goal: string;
  summary: string;
  provider: ProviderId;
  changes: EditChange[];
  protectedMoments: string[];
  status: "draft" | "approved" | "applied" | "rejected";
  createdAt: string;
  appliedAt?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  createdAt: string;
}

export interface SessionEvent {
  id: string;
  action: string;
  app: CreatorApp;
  status: "pending" | "completed" | "failed";
  detail?: string;
  createdAt: string;
}

export interface CreatorSession {
  id: string;
  projectName: string;
  idea: string;
  platform: Platform;
  targetDuration: number;
  aiProvider?: ProviderId;
  aiConversationId?: string;
  currentApp: CreatorApp;
  nextApp?: CreatorApp;
  currentStep: string;
  completedSteps: string[];
  status: SessionStatus;
  assets: CreatorAsset[];
  permissions: SessionPermission[];
  messages: ChatMessage[];
  editPlan?: EditPlan;
  events: SessionEvent[];
  projectPath: string;
  bridgePairingCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  installed: boolean;
  authenticated: boolean | null;
  version?: string;
  executable?: string;
  detail?: string;
}

export interface CreateSessionInput {
  idea: string;
  projectName?: string;
  platform: Platform;
  targetDuration: number;
}

export interface ApplyResult {
  session: CreatorSession;
  requestId: string;
  bridgeStatus: "queued" | "completed";
}


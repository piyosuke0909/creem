import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  ApplyResult,
  CreateSessionInput,
  CreatorApp,
  CreatorSession,
  EditPlan,
  ProviderId,
  ProviderStatus,
} from "../domain/types";
import { createLocalSession, makeDevelopmentPlan } from "../domain/session";

const STORAGE_KEY = "creem.development.sessions";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

function readLocalSessions(): CreatorSession[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as CreatorSession[];
  } catch {
    return [];
  }
}

function writeLocalSessions(sessions: CreatorSession[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function updateLocalSession(session: CreatorSession): CreatorSession {
  const sessions = readLocalSessions();
  const next = [session, ...sessions.filter((item) => item.id !== session.id)];
  writeLocalSessions(next);
  return session;
}

export async function listSessions(): Promise<CreatorSession[]> {
  if (isTauriRuntime()) return invoke("list_sessions");
  return readLocalSessions();
}

export async function createSession(
  input: CreateSessionInput,
): Promise<CreatorSession> {
  if (isTauriRuntime()) return invoke("create_session", { input });
  return updateLocalSession(createLocalSession(input));
}

export async function saveSession(
  session: CreatorSession,
): Promise<CreatorSession> {
  if (isTauriRuntime()) return invoke("save_session", { session });
  return updateLocalSession(session);
}

export async function getSession(id: string): Promise<CreatorSession> {
  if (isTauriRuntime()) return invoke("get_session", { id });
  const session = readLocalSessions().find((item) => item.id === id);
  if (!session) throw new Error("プロジェクトを読み込めませんでした。");
  return session;
}

export async function detectProviders(): Promise<ProviderStatus[]> {
  if (isTauriRuntime()) return invoke("detect_providers");
  return [
    {
      id: "codex",
      label: "Codex",
      installed: true,
      authenticated: true,
      version: "ブラウザプレビュー",
    },
    {
      id: "claude-code",
      label: "Claude Code",
      installed: false,
      authenticated: null,
    },
    {
      id: "agy",
      label: "AGY",
      installed: false,
      authenticated: null,
    },
  ];
}

export async function generateEditPlan(
  sessionId: string,
  provider: ProviderId,
  prompt: string,
): Promise<CreatorSession> {
  if (isTauriRuntime()) {
    return invoke("generate_edit_plan", { sessionId, provider, prompt });
  }
  const session = await getSession(sessionId);
  const plan = makeDevelopmentPlan(provider, prompt);
  return updateLocalSession({
    ...session,
    aiProvider: provider,
    status: "preview",
    currentStep: "plan",
    editPlan: plan,
    messages: [
      ...session.messages,
      {
        id: crypto.randomUUID(),
        role: "user",
        text: prompt,
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        role: "assistant",
        text: plan.summary,
        createdAt: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  });
}

export async function chooseAssets(
  sessionId: string,
): Promise<CreatorSession | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: true,
    title: "CREEMへ追加する素材を選択",
    filters: [
      {
        name: "制作素材",
        extensions: [
          "mp4",
          "mov",
          "mxf",
          "wav",
          "mp3",
          "png",
          "jpg",
          "jpeg",
          "webp",
          "srt",
          "vtt",
        ],
      },
    ],
  });
  if (!selected) return null;
  const paths = Array.isArray(selected) ? selected : [selected];
  return invoke("add_assets", { sessionId, paths });
}

export async function openCreatorApp(
  sessionId: string,
  app: Exclude<CreatorApp, "none">,
): Promise<CreatorSession> {
  if (isTauriRuntime()) return invoke("open_creator_app", { sessionId, app });
  const session = await getSession(sessionId);
  return updateLocalSession({
    ...session,
    currentApp: app,
    nextApp: app === "canva" ? "premiere" : undefined,
    currentStep: app === "canva" ? "thumbnail" : "edit",
    status: "editing",
    updatedAt: new Date().toISOString(),
  });
}

export async function applyEditPlan(
  sessionId: string,
  plan: EditPlan,
): Promise<ApplyResult> {
  if (isTauriRuntime()) {
    return invoke("apply_edit_plan", { sessionId, plan });
  }
  const session = await getSession(sessionId);
  const updated: CreatorSession = {
    ...session,
    status: "applied",
    editPlan: {
      ...plan,
      status: "applied",
      appliedAt: new Date().toISOString(),
    },
    updatedAt: new Date().toISOString(),
  };
  updateLocalSession(updated);
  return {
    session: updated,
    requestId: crypto.randomUUID(),
    bridgeStatus: "queued",
  };
}

export async function undoLastChange(
  sessionId: string,
): Promise<CreatorSession> {
  if (isTauriRuntime()) return invoke("undo_last_change", { sessionId });
  const session = await getSession(sessionId);
  return updateLocalSession({
    ...session,
    status: "preview",
    editPlan: session.editPlan
      ? { ...session.editPlan, status: "draft", appliedAt: undefined }
      : undefined,
    updatedAt: new Date().toISOString(),
  });
}

export async function showCreatorBar(sessionId: string): Promise<void> {
  if (isTauriRuntime()) await invoke("show_creator_bar", { sessionId });
}

export async function showMainWindow(sessionId?: string): Promise<void> {
  if (isTauriRuntime()) await invoke("show_main_window", { sessionId });
}

export async function resizeCreatorBar(expanded: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("resize_creator_bar", { expanded });
}

export async function hideCreatorBar(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("hide_creator_bar");
}

export async function connectProvider(provider: ProviderId): Promise<void> {
  if (isTauriRuntime()) await invoke("connect_provider", { provider });
}

import { create } from "zustand";
import type {
  CreateSessionInput,
  CreatorApp,
  CreatorSession,
  EditPlan,
  ProviderId,
  ProviderStatus,
} from "../domain/types";
import * as api from "../lib/desktop-api";

interface CreatorState {
  sessions: CreatorSession[];
  activeSession?: CreatorSession;
  providers: ProviderStatus[];
  view: "home" | "console";
  loading: boolean;
  error?: string;
  initialize: () => Promise<void>;
  createProject: (input: CreateSessionInput) => Promise<void>;
  openProject: (id: string) => Promise<void>;
  refreshActiveSession: () => Promise<void>;
  returnHome: () => void;
  refreshProviders: () => Promise<void>;
  connectProvider: (provider: ProviderId) => Promise<void>;
  selectProvider: (provider: ProviderId) => Promise<void>;
  sendPrompt: (prompt: string) => Promise<void>;
  addAssets: () => Promise<void>;
  openApp: (app: Exclude<CreatorApp, "none">) => Promise<void>;
  applyPlan: (plan: EditPlan) => Promise<void>;
  rejectPlan: () => Promise<void>;
  undo: () => Promise<void>;
  collapseToBar: () => Promise<void>;
  clearError: () => void;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const useCreatorStore = create<CreatorState>((set, get) => ({
  sessions: [],
  providers: [],
  view: "home",
  loading: true,

  initialize: async () => {
    set({ loading: true, error: undefined });
    try {
      const sessions = await api.listSessions();
      set({ sessions, loading: false });
      void api
        .detectProviders()
        .then((providers) => set({ providers }))
        .catch((error) => set({ error: messageFrom(error) }));
    } catch (error) {
      set({ loading: false, error: messageFrom(error) });
    }
  },

  createProject: async (input) => {
    set({ loading: true, error: undefined });
    try {
      const activeSession = await api.createSession(input);
      set((state) => ({
        activeSession,
        sessions: [
          activeSession,
          ...state.sessions.filter((item) => item.id !== activeSession.id),
        ],
        view: "console",
        loading: false,
      }));
    } catch (error) {
      set({ loading: false, error: messageFrom(error) });
    }
  },

  openProject: async (id) => {
    set({ loading: true, error: undefined });
    try {
      const activeSession = await api.getSession(id);
      set({ activeSession, view: "console", loading: false });
    } catch (error) {
      set({ loading: false, error: messageFrom(error) });
    }
  },

  refreshActiveSession: async () => {
    const current = get().activeSession;
    if (!current) return;
    try {
      const activeSession = await api.getSession(current.id);
      set((state) => ({
        activeSession,
        sessions: state.sessions.map((item) =>
          item.id === activeSession.id ? activeSession : item,
        ),
      }));
    } catch {
      // A transient read error must not interrupt an active creative session.
    }
  },

  returnHome: () => set({ view: "home", activeSession: undefined }),

  refreshProviders: async () => {
    try {
      set({ providers: await api.detectProviders() });
    } catch (error) {
      set({ error: messageFrom(error) });
    }
  },

  connectProvider: async (provider) => {
    try {
      await api.connectProvider(provider);
      await get().refreshProviders();
    } catch (error) {
      set({ error: messageFrom(error) });
    }
  },

  selectProvider: async (provider) => {
    const session = get().activeSession;
    if (!session) return;
    try {
      const activeSession = await api.saveSession({
        ...session,
        aiProvider: provider,
        updatedAt: new Date().toISOString(),
      });
      set({ activeSession });
    } catch (error) {
      set({ error: messageFrom(error) });
    }
  },

  sendPrompt: async (prompt) => {
    const session = get().activeSession;
    if (!session) return;
    const provider =
      session.aiProvider ||
      get().providers.find((item) => item.installed && item.authenticated)?.id;
    if (!provider) {
      set({ error: "制作に使うAIを一つ接続してください。" });
      return;
    }
    set({
      activeSession: { ...session, status: "planning" },
      loading: true,
      error: undefined,
    });
    try {
      const activeSession = await api.generateEditPlan(
        session.id,
        provider,
        prompt,
      );
      set((state) => ({
        activeSession,
        sessions: state.sessions.map((item) =>
          item.id === activeSession.id ? activeSession : item,
        ),
        loading: false,
      }));
    } catch (error) {
      const activeSession = await api.getSession(session.id).catch(() => session);
      await get().refreshProviders();
      set({
        activeSession,
        loading: false,
        error: messageFrom(error),
      });
    }
  },

  addAssets: async () => {
    const session = get().activeSession;
    if (!session) return;
    try {
      const activeSession = await api.chooseAssets(session.id);
      if (activeSession) {
        set((state) => ({
          activeSession,
          sessions: state.sessions.map((item) =>
            item.id === activeSession.id ? activeSession : item,
          ),
        }));
      }
    } catch (error) {
      set({ error: messageFrom(error) });
    }
  },

  openApp: async (app) => {
    const session = get().activeSession;
    if (!session) return;
    try {
      const activeSession = await api.openCreatorApp(session.id, app);
      set({ activeSession });
      await api.showCreatorBar(session.id);
    } catch (error) {
      set({ error: messageFrom(error) });
    }
  },

  applyPlan: async (plan) => {
    const session = get().activeSession;
    if (!session) return;
    set({ loading: true, error: undefined });
    try {
      const result = await api.applyEditPlan(session.id, plan);
      set({ activeSession: result.session, loading: false });
    } catch (error) {
      set({ loading: false, error: messageFrom(error) });
    }
  },

  rejectPlan: async () => {
    const session = get().activeSession;
    if (!session?.editPlan) return;
    try {
      const activeSession = await api.saveSession({
        ...session,
        status: "idea",
        editPlan: { ...session.editPlan, status: "rejected" },
        updatedAt: new Date().toISOString(),
      });
      set({ activeSession });
    } catch (error) {
      set({ error: messageFrom(error) });
    }
  },

  undo: async () => {
    const session = get().activeSession;
    if (!session) return;
    try {
      set({ activeSession: await api.undoLastChange(session.id) });
    } catch (error) {
      set({ error: messageFrom(error) });
    }
  },

  collapseToBar: async () => {
    const session = get().activeSession;
    if (session) await api.showCreatorBar(session.id);
  },

  clearError: () => set({ error: undefined }),
}));

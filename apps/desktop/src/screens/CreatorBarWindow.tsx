import {
  ArrowUpRight,
  Check,
  ChevronUp,
  Film,
  Image,
  LoaderCircle,
  Minimize2,
  Send,
  Sparkles,
  X,
} from "../icons";
import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "../components/BrandMark";
import { useCreatorStore } from "../store/creator-store";
import {
  hideCreatorBar,
  resizeCreatorBar,
  showMainWindow,
} from "../lib/desktop-api";

export function CreatorBarWindow() {
  const {
    activeSession: session,
    initialize,
    openProject,
    sendPrompt,
    applyPlan,
    rejectPlan,
    loading,
  } = useCreatorStore();
  const [expanded, setExpanded] = useState(false);
  const [prompt, setPrompt] = useState("");
  const sessionId = useMemo(
    () => new URLSearchParams(window.location.search).get("session"),
    [],
  );

  useEffect(() => {
    void initialize().then(() => {
      if (sessionId) void openProject(sessionId);
    });
  }, [initialize, openProject, sessionId]);

  useEffect(() => {
    void resizeCreatorBar(expanded && Boolean(session?.editPlan));
  }, [expanded, session?.editPlan?.id]);

  if (!session) {
    return (
      <div className="creator-bar creator-bar--loading">
        <LoaderCircle className="spin" size={18} /> CREEMを準備しています
      </div>
    );
  }

  const plan = session.editPlan;
  const latestAsset = session.assets.at(-1);
  const contextLabel =
    session.currentApp === "premiere"
      ? "Premiere Pro"
      : session.currentApp === "canva"
        ? "Canva"
        : "CREEM";

  return (
    <div className={`creator-bar ${expanded ? "creator-bar--expanded" : ""}`}>
      <div className="creator-bar__main">
        <button
          className="bar-brand-button"
          onClick={() => void showMainWindow(session.id)}
          aria-label="CREEMホームを開く"
        >
          <BrandMark compact />
        </button>
        <span className="bar-divider" />
        <span className="bar-context">
          {session.currentApp === "premiere" ? (
            <Film size={15} />
          ) : session.currentApp === "canva" ? (
            <Image size={15} />
          ) : (
            <Sparkles size={15} />
          )}
          {contextLabel}
        </span>
        <textarea
          rows={1}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onFocus={() => setExpanded(false)}
          onKeyDown={(event) => {
            if (
              !event.nativeEvent.isComposing &&
              (event.metaKey || event.ctrlKey) &&
              event.key === "Enter"
            ) {
              event.preventDefault();
              if (prompt.trim()) {
                void sendPrompt(prompt.trim());
                setPrompt("");
                setExpanded(true);
              }
            }
          }}
          placeholder={`${contextLabel}で直したいことを書く…`}
        />
        {plan && plan.status === "draft" ? (
          <button
            className="bar-plan-button"
            onClick={() => setExpanded((value) => !value)}
          >
            変更案 <ChevronUp className={expanded ? "rotate" : ""} size={15} />
          </button>
        ) : (
          <button
            className="bar-send-button"
            disabled={!prompt.trim() || loading}
            onClick={() => {
              if (!prompt.trim()) return;
              void sendPrompt(prompt.trim());
              setPrompt("");
              setExpanded(true);
            }}
          >
            {loading ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />}
            送信
          </button>
        )}
        <button
          className="bar-icon-button"
          aria-label="最小化"
          onClick={() => void hideCreatorBar()}
        >
          <Minimize2 size={16} />
        </button>
      </div>

      {expanded && plan && (
        <div className="creator-bar__preview">
          {latestAsset && (
            <div className="bar-asset-context">
              <Image size={14} />
              <span><strong>{latestAsset.name}</strong><small>{session.assets.length}件の制作素材を共有中</small></span>
              {latestAsset.sourceApp && <em>{latestAsset.sourceApp === "canva" ? "Canva" : latestAsset.sourceApp}</em>}
            </div>
          )}
          <div className="bar-preview-heading">
            <div>
              <span className="eyebrow">変更予定</span>
              <strong>{plan.title}</strong>
            </div>
            <span className="safe-state">
              まだ反映していません
            </span>
          </div>
          <div className="bar-change-list">
            {plan.changes.slice(0, 3).map((change) => (
              <div key={change.id}>
                <Check size={14} />
                <span>
                  <strong>{change.label}</strong>
                  <small>{change.description}</small>
                </span>
              </div>
            ))}
          </div>
          <div className="bar-preview-actions">
            <button
              className="button button--primary button--small"
              onClick={() => void applyPlan(plan)}
            >
              <Check size={15} /> 反映する
            </button>
            <button
              className="button button--ghost button--small"
              onClick={() => void showMainWindow(session.id)}
            >
              修正する <ArrowUpRight size={15} />
            </button>
            <button
              className="button button--plain button--small"
              onClick={() => {
                void rejectPlan();
                setExpanded(false);
              }}
            >
              <X size={15} /> やめる
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

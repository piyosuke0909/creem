import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  FileImage,
  Film,
  FolderOpen,
  Image,
  Layers3,
  MessageSquareText,
  Minimize2,
  Paperclip,
  Play,
  Plus,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
} from "../icons";
import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "../components/BrandMark";
import { EditPlanCard } from "../components/EditPlanCard";
import { ProviderPicker } from "../components/ProviderPicker";
import { CREATION_STEPS } from "../domain/session";
import type { CreatorApp } from "../domain/types";
import { useCreatorStore } from "../store/creator-store";

const APP_LABELS: Record<CreatorApp, string> = {
  none: "未選択",
  canva: "Canva",
  premiere: "Premiere Pro",
};

export function ConsoleScreen() {
  const {
    activeSession: session,
    providers,
    loading,
    returnHome,
    selectProvider,
    connectProvider,
    refreshProviders,
    sendPrompt,
    addAssets,
    openApp,
    applyPlan,
    rejectPlan,
    undo,
    collapseToBar,
  } = useCreatorStore();
  const [prompt, setPrompt] = useState("");
  const [showProviders, setShowProviders] = useState(false);

  const activeStep = useMemo(
    () => CREATION_STEPS.findIndex((step) => step.id === session?.currentStep),
    [session?.currentStep],
  );
  const selectedProviderReady = useMemo(
    () =>
      providers.some(
        (provider) =>
          provider.id === session?.aiProvider &&
          provider.installed &&
          (provider.authenticated === true ||
            (provider.id === "agy" && provider.authenticated === null)),
      ),
    [providers, session?.aiProvider],
  );

  useEffect(() => {
    if (selectedProviderReady && !showProviders) return;
    const timer = window.setInterval(() => void refreshProviders(), 8_000);
    return () => window.clearInterval(timer);
  }, [refreshProviders, selectedProviderReady, showProviders]);

  if (!session) return null;

  const submitPrompt = async (value = prompt) => {
    if (!value.trim()) return;
    setPrompt("");
    await sendPrompt(value.trim());
  };

  return (
    <div className="console-shell">
      <aside className="console-sidebar">
        <BrandMark />
        <button className="back-button" onClick={returnHome}>
          <ArrowLeft size={16} /> ホームへ戻る
        </button>

        <div className="project-identity">
          <span className="project-identity__visual">
            <Film size={25} />
          </span>
          <div>
            <span className="eyebrow">CURRENT PROJECT</span>
            <strong>{session.projectName}</strong>
            <small>{session.platform.toUpperCase()} ・ 約{Math.round(session.targetDuration / 60)}分</small>
          </div>
        </div>

        <nav className="step-nav" aria-label="制作ステップ">
          {CREATION_STEPS.map((step, index) => {
            const completed = index < activeStep;
            const active = index === activeStep || (activeStep < 0 && index === 0);
            return (
              <div
                key={step.id}
                className={active ? "step-nav__item is-active" : "step-nav__item"}
              >
                <span>
                  {completed ? <Check size={14} /> : <Circle size={12} />}
                </span>
                <div>
                  <small>STEP {String(index + 1).padStart(2, "0")}</small>
                  <strong>{step.label}</strong>
                </div>
                {active && <ChevronRight size={16} />}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="session-safety">
            <ShieldCheck size={17} />
            <span>
              <strong>このプロジェクト専用</strong>
              別の素材や会話は混ざりません
            </span>
          </div>
          <button className="sidebar-setting" disabled title="Phase 2で追加予定">
            <Settings2 size={17} /> 設定（準備中）
          </button>
        </div>
      </aside>

      <main className="console-main">
        <header className="console-topbar">
          <div>
            <span className="app-context">
              {session.currentApp === "none" ? (
                <Layers3 size={16} />
              ) : session.currentApp === "canva" ? (
                <Image size={16} />
              ) : (
                <Film size={16} />
              )}
              {APP_LABELS[session.currentApp]}
            </span>
            <span className="context-separator">/</span>
            <strong>{session.currentStep === "idea" ? "アイデアを形にする" : "制作コンソール"}</strong>
          </div>
          <div>
            <button
              className="provider-switch"
              onClick={() => setShowProviders((value) => !value)}
            >
              <Sparkles size={15} />
              {selectedProviderReady ? session.aiProvider : "AIを接続"}
            </button>
            <button
              className="button button--ghost button--small"
              onClick={() => void collapseToBar()}
            >
              <Minimize2 size={16} /> バーにする
            </button>
          </div>
        </header>

        <div className="console-content">
          <section className="conversation-column">
            <div className="conversation-heading">
              <div>
                <span className="eyebrow">CREATOR CONSOLE</span>
                <h1>{session.projectName}</h1>
              </div>
              <span className="saved-state">
                <Check size={14} /> 保存済み
              </span>
            </div>

            {showProviders || !selectedProviderReady ? (
              <ProviderPicker
                providers={providers}
                selected={session.aiProvider}
                loading={loading}
                onSelect={(provider) => {
                  void selectProvider(provider);
                  setShowProviders(false);
                }}
                onConnect={(provider) => void connectProvider(provider)}
              />
            ) : (
              <>
                <div className="conversation">
                  {session.messages.map((message) => (
                    <article
                      key={message.id}
                      className={`message message--${message.role}`}
                    >
                      <span className="message__avatar">
                        {message.role === "assistant" ? <Sparkles size={16} /> : "YOU"}
                      </span>
                      <div>
                        <small>{message.role === "assistant" ? "CREEM" : "あなた"}</small>
                        <p>{message.text}</p>
                      </div>
                    </article>
                  ))}
                  {session.status === "planning" && (
                    <article className="message message--assistant">
                      <span className="message__avatar is-thinking">
                        <Sparkles size={16} />
                      </span>
                      <div>
                        <small>CREEM</small>
                        <p className="thinking-copy">
                          変更案を作っています
                          <span>
                            <i />
                            <i />
                            <i />
                          </span>
                        </p>
                        <em>素材や制作アプリはまだ変更していません。</em>
                      </div>
                    </article>
                  )}
                </div>

                {session.editPlan && session.editPlan.status !== "rejected" && (
                  <EditPlanCard
                    plan={session.editPlan}
                    applying={loading}
                    onApply={(plan) => void applyPlan(plan)}
                    onReject={() => void rejectPlan()}
                    onRevise={(instruction) => void submitPrompt(instruction)}
                    onUndo={() => void undo()}
                  />
                )}

                <div className="console-composer">
                  <div className="console-composer__context">
                    <span>{APP_LABELS[session.currentApp]}</span>
                    <small>このプロジェクトだけを参照します</small>
                  </div>
                  <textarea
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    onKeyDown={(event) => {
                      if (
                        !event.nativeEvent.isComposing &&
                        (event.metaKey || event.ctrlKey) &&
                        event.key === "Enter"
                      ) {
                        event.preventDefault();
                        void submitPrompt();
                      }
                    }}
                    placeholder="次に作りたいこと、直したいことを書く…"
                    rows={3}
                  />
                  <div className="console-composer__footer">
                    <button className="icon-button" onClick={() => void addAssets()}>
                      <Paperclip size={18} />
                    </button>
                    <span>Ctrl + Enterで送信</span>
                    <button
                      className="button button--primary button--send"
                      onClick={() => void submitPrompt()}
                      disabled={!prompt.trim() || loading}
                    >
                      <Send size={17} /> 送信
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          <aside className="project-panel">
            <section>
              <div className="panel-title">
                <div>
                  <span className="eyebrow">ASSETS</span>
                  <h3>素材</h3>
                </div>
                <button className="icon-button" onClick={() => void addAssets()}>
                  <Plus size={18} />
                </button>
              </div>
              {session.assets.length ? (
                <div className="asset-list">
                  {session.assets.map((asset) => (
                    <article key={asset.id}>
                      <span>
                        {asset.type === "image" ? (
                          <FileImage size={18} />
                        ) : (
                          <Film size={18} />
                        )}
                      </span>
                      <div>
                        <strong>{asset.name}</strong>
                        <small>{asset.type}</small>
                      </div>
                      <Check size={15} />
                    </article>
                  ))}
                </div>
              ) : (
                <button className="asset-drop" onClick={() => void addAssets()}>
                  <FolderOpen size={24} />
                  <strong>素材を追加</strong>
                  <span>動画・画像・音声を選択</span>
                </button>
              )}
            </section>

            <section>
              <div className="panel-title">
                <div>
                  <span className="eyebrow">WORKSPACE</span>
                  <h3>制作アプリ</h3>
                </div>
              </div>
              <div className="app-actions">
                <button onClick={() => void openApp("canva")}>
                  <span className="app-logo app-logo--canva">C</span>
                  <div>
                    <strong>Canva</strong>
                    <small>サムネイルを作る</small>
                  </div>
                  <ArrowRight size={16} />
                </button>
                <button onClick={() => void openApp("premiere")}>
                  <span className="app-logo app-logo--premiere">Pr</span>
                  <div>
                    <strong>Premiere Pro</strong>
                    <small>本編を編集する</small>
                  </div>
                  <ArrowRight size={16} />
                </button>
              </div>
              <div className="bridge-code">
                <div>
                  <ShieldCheck size={16} />
                  <span>
                    <small>アプリ接続コード</small>
                    <strong>{session.bridgePairingCode || "------"}</strong>
                  </span>
                </div>
                <p>Canva / PremiereのCREEMパネルで一度だけ入力します。</p>
              </div>
            </section>

            <section className="project-info">
              <div className="panel-title">
                <div>
                  <span className="eyebrow">SESSION</span>
                  <h3>制作状況</h3>
                </div>
              </div>
              <dl>
                <div>
                  <dt>現在</dt>
                  <dd>{APP_LABELS[session.currentApp]}</dd>
                </div>
                <div>
                  <dt>次へ</dt>
                  <dd>{session.nextApp ? APP_LABELS[session.nextApp] : "仕上げ"}</dd>
                </div>
                <div>
                  <dt>素材</dt>
                  <dd>{session.assets.length}件</dd>
                </div>
                <div>
                  <dt>更新</dt>
                  <dd>
                    <Clock3 size={13} /> 自動保存
                  </dd>
                </div>
              </dl>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

import {
  ArrowUpRight,
  Clock3,
  Film,
  Image,
  Lightbulb,
  Mic2,
  Play,
  Plus,
  Settings2,
  Sparkles,
} from "../icons";
import { useMemo, useState } from "react";
import { BrandMark } from "../components/BrandMark";
import type { Platform } from "../domain/types";
import { useCreatorStore } from "../store/creator-store";

const QUICK_STARTS = [
  {
    label: "YouTube動画",
    icon: Film,
    prompt: "YouTube向けの動画を作りたい。アイデアを一緒に整理して",
  },
  {
    label: "Shorts",
    icon: Play,
    prompt: "縦型のShorts動画を作りたい。最初の3秒を強くしたい",
  },
  {
    label: "サムネイル",
    icon: Image,
    prompt: "YouTubeのサムネイルを作りたい。伝えたい内容から整理して",
  },
  {
    label: "アイデア相談",
    icon: Lightbulb,
    prompt: "投稿したいテーマはあるけれど、動画の切り口を相談したい",
  },
] as const;

function relativeTime(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(1, Math.floor(diff / 60_000));
  if (minutes < 60) return `${minutes}分前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}時間前`;
  return `${Math.floor(hours / 24)}日前`;
}

export function HomeScreen() {
  const { sessions, createProject, openProject, loading, providers } =
    useCreatorStore();
  const [idea, setIdea] = useState("");
  const [platform, setPlatform] = useState<Platform>("youtube");
  const [targetDuration, setTargetDuration] = useState(300);
  const readyProvider = useMemo(
    () =>
      providers.find(
        (item) =>
          item.installed &&
          (item.authenticated === true ||
            (item.id === "agy" && item.authenticated === null)),
      ),
    [providers],
  );

  const start = async () => {
    if (!idea.trim()) return;
    await createProject({ idea, platform, targetDuration });
  };

  return (
    <div className="app-shell home-shell">
      <header className="topbar">
        <BrandMark />
        <nav className="topbar__nav" aria-label="主要メニュー">
          <button className="nav-link nav-link--active">ホーム</button>
          <button className="nav-link" disabled title="Phase 3で追加予定">Creator Flow</button>
          <button className="nav-link" disabled title="プロジェクト内の素材欄から追加できます">素材</button>
        </nav>
        <div className="topbar__actions">
          <span className={`connection-pill ${readyProvider ? "is-online" : ""}`}>
            <span />
            {readyProvider ? `${readyProvider.label} 接続済み` : "AI未接続"}
          </span>
          <button className="icon-button" aria-label="設定" disabled title="準備中">
            <Settings2 size={19} />
          </button>
          <span className="avatar">C</span>
        </div>
      </header>

      <main className="home-main">
        <section className="hero">
          <div className="hero__glow" aria-hidden="true" />
          <span className="hero__kicker">
            <Sparkles size={15} />
            CREATIVE COMMAND CENTER
          </span>
          <h1>
            今日は、何を
            <br />
            <em>形にしますか？</em>
          </h1>
          <p>
            アイデアを話すだけで、AIが制作のベースを作ります。
            <br />
            最後は使い慣れたアプリで、あなたらしく仕上げられます。
          </p>

          <div className="idea-composer">
            <textarea
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  void start();
                }
              }}
              placeholder="例：新しく買ったカメラを、初心者目線でレビューする動画を作りたい"
              aria-label="作りたいもの"
            />
            <div className="idea-composer__footer">
              <div className="composer-options">
                <label>
                  投稿先
                  <select
                    value={platform}
                    onChange={(event) => setPlatform(event.target.value as Platform)}
                  >
                    <option value="youtube">YouTube</option>
                    <option value="instagram">Instagram</option>
                    <option value="tiktok">TikTok</option>
                  </select>
                </label>
                <label>
                  長さ
                  <select
                    value={targetDuration}
                    onChange={(event) => setTargetDuration(Number(event.target.value))}
                  >
                    <option value={60}>約1分</option>
                    <option value={180}>約3分</option>
                    <option value={300}>約5分</option>
                    <option value={600}>約10分</option>
                  </select>
                </label>
              </div>
              <div className="composer-submit">
                <span>Ctrl + Enter</span>
                <button
                  className="button button--primary button--hero"
                  onClick={() => void start()}
                  disabled={!idea.trim() || loading}
                >
                  制作を始める <ArrowUpRight size={18} />
                </button>
              </div>
            </div>
          </div>

          <div className="quick-starts" aria-label="クイックスタート">
            {QUICK_STARTS.map(({ label, icon: Icon, prompt }) => (
              <button
                key={label}
                onClick={() => {
                  setIdea(prompt);
                  if (label === "Shorts") setTargetDuration(60);
                }}
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="project-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">IN PROGRESS</span>
              <h2>制作中のプロジェクト</h2>
            </div>
            <button className="text-button" disabled>
              最新3件を表示
            </button>
          </div>

          <div className="project-grid">
            {sessions.slice(0, 3).map((session, index) => (
              <button
                className="project-card"
                key={session.id}
                onClick={() => void openProject(session.id)}
              >
                <span className={`project-card__visual project-card__visual--${index % 3}`}>
                  {session.currentApp === "premiere" ? (
                    <Film size={29} />
                  ) : session.currentApp === "canva" ? (
                    <Image size={29} />
                  ) : (
                    <Mic2 size={29} />
                  )}
                  <small>{session.platform.toUpperCase()}</small>
                </span>
                <span className="project-card__body">
                  <span className="project-card__meta">
                    <span>
                      {session.status === "preview"
                        ? "変更案を確認中"
                        : session.currentApp === "none"
                          ? "アイデアを整理中"
                          : `${session.currentApp === "canva" ? "Canva" : "Premiere Pro"}で編集中`}
                    </span>
                    <span>
                      <Clock3 size={13} /> {relativeTime(session.updatedAt)}
                    </span>
                  </span>
                  <strong>{session.projectName}</strong>
                  <span className="progress-track">
                    <span
                      style={{
                        width:
                          session.status === "applied"
                            ? "74%"
                            : session.status === "preview"
                              ? "48%"
                              : "22%",
                      }}
                    />
                  </span>
                </span>
                <ArrowUpRight className="project-card__arrow" size={18} />
              </button>
            ))}
            <button
              className="project-card project-card--new"
              onClick={() => document.querySelector<HTMLTextAreaElement>(".idea-composer textarea")?.focus()}
            >
              <span>
                <Plus size={22} />
              </span>
              <strong>新しいアイデア</strong>
              <small>プロンプトから制作を始める</small>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

import {
  Check,
  CircleAlert,
  Download,
  ExternalLink,
  LoaderCircle,
  TerminalSquare,
} from "../icons";
import type { ProviderId, ProviderStatus } from "../domain/types";

interface ProviderPickerProps {
  providers: ProviderStatus[];
  selected?: ProviderId;
  loading?: boolean;
  onSelect: (id: ProviderId) => void;
  onConnect: (id: ProviderId) => void;
}

export function ProviderPicker({
  providers,
  selected,
  loading,
  onSelect,
  onConnect,
}: ProviderPickerProps) {
  return (
    <section className="provider-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">AI CONNECTION</span>
          <h2>制作に使うAI</h2>
        </div>
        <span className="soft-badge">1つで開始できます</span>
      </div>
      <p className="section-description">
        ターミナルは表示しません。CREEMがインストールとログイン状態を確認します。
      </p>

      <div className="provider-list">
        {providers.map((provider) => {
          const ready =
            provider.installed &&
            (provider.authenticated === true ||
              (provider.id === "agy" && provider.authenticated === null));
          const active = selected === provider.id;
          return (
            <article
              key={provider.id}
              className={`provider-card ${active ? "provider-card--active" : ""}`}
            >
              <span className="provider-card__icon">
                <TerminalSquare size={19} />
              </span>
              <div className="provider-card__copy">
                <strong>{provider.label}</strong>
                <span>
                  {provider.installed
                    ? provider.authenticated === false
                      ? "ログインが必要です"
                      : provider.version || "利用できます"
                    : "まだ見つかっていません"}
                </span>
              </div>
              {ready ? (
                <button
                  className={active ? "provider-selected" : "button button--ghost button--small"}
                  onClick={() => onSelect(provider.id)}
                  disabled={loading}
                >
                  {active ? (
                    <>
                      <Check size={15} /> 使用中
                    </>
                  ) : (
                    "このAIを使う"
                  )}
                </button>
              ) : (
                <button
                  className="button button--ghost button--small"
                  onClick={() => onConnect(provider.id)}
                  disabled={loading}
                >
                  {loading ? (
                    <LoaderCircle className="spin" size={15} />
                  ) : provider.installed ? (
                    <ExternalLink size={15} />
                  ) : (
                    <Download size={15} />
                  )}
                  {provider.installed ? "ログイン" : "セットアップ"}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {!providers.some((provider) => provider.installed) && (
        <div className="notice notice--warm">
          <CircleAlert size={17} />
          <span>
            AIはまだ接続されていません。どれか一つを選ぶと、公式セットアップを開きます。
          </span>
        </div>
      )}
    </section>
  );
}

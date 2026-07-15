import { useCallback, useEffect, useState } from "react";
import { requestExport } from "@canva/design";
import { applyCanvaDraft, undoCanvaDraft } from "./design";
import { completeRequest, fetchRequests, importCanvaAsset } from "./bridge";
import type { BridgeRequest } from "./types";

const PAIRING_KEY = "creem.canva.pairing";

export function App() {
  const [pairingCode, setPairingCode] = useState(() => localStorage.getItem(PAIRING_KEY) || "");
  const [connected, setConnected] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [request, setRequest] = useState<BridgeRequest>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const poll = useCallback(async () => {
    if (!/^\d{6}$/.test(pairingCode)) return;
    try {
      const payload = await fetchRequests(pairingCode);
      setConnected(true);
      setProjectName(payload.session.projectName);
      setRequest(payload.requests[0]);
      setError("");
    } catch (caught) {
      setConnected(false);
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [pairingCode]);

  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(poll, 2500);
    return () => window.clearInterval(timer);
  }, [connected, poll]);

  const connect = async () => {
    if (!/^\d{6}$/.test(pairingCode)) {
      setError("Creator Consoleの6桁コードを入力してください。");
      return;
    }
    localStorage.setItem(PAIRING_KEY, pairingCode);
    await poll();
  };

  const apply = async () => {
    if (!request) return;
    setBusy(true);
    setError("");
    try {
      const detail = request.kind === "undo"
        ? await undoCanvaDraft(request)
        : await applyCanvaDraft(request);
      await completeRequest(request.requestId, pairingCode, true, detail);
      setMessage(detail);
      setRequest(undefined);
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : String(caught);
      await completeRequest(request.requestId, pairingCode, false, detail).catch(() => undefined);
      setError(detail);
    } finally {
      setBusy(false);
    }
  };

  const exportToCreem = async () => {
    setBusy(true);
    setError("");
    try {
      const exported = await requestExport({
        acceptedFileTypes: [{ type: "png", zipped: "never" }],
      });
      if (exported.status === "aborted") {
        setMessage("Canvaからの書き出しをキャンセルしました。");
        return;
      }
      const title = (exported.title || projectName || "canva-thumbnail")
        .replace(/[<>:"/\\|?*]/g, "")
        .trim();
      const assets = [];
      for (const [index, exportedBlob] of exported.exportBlobs.entries()) {
        const response = await fetch(exportedBlob.url);
        if (!response.ok) throw new Error(`CanvaのPNGを読み込めませんでした (${response.status})`);
        const blob = await response.blob();
        assets.push(
          await importCanvaAsset(
            pairingCode,
            `${title || "canva-thumbnail"}${exported.exportBlobs.length > 1 ? `-${index + 1}` : ""}.png`,
            new Blob([blob], { type: "image/png" }),
          ),
        );
      }
      setMessage(`${assets.length}件のCanva素材をCreator Sessionへ追加しました。Creator BarとPremiereから使えます。`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="panel">
      <header className="brand-row">
        <span className="brand-mark">C</span>
        <div><strong>CREEM</strong><span>Canva Bridge</span></div>
        <i className={connected ? "connected" : ""}>{connected ? "接続済み" : "未接続"}</i>
      </header>

      {!connected ? (
        <section className="card pairing-card">
          <label htmlFor="pairing">Creator Consoleの6桁コード</label>
          <input
            id="pairing"
            value={pairingCode}
            maxLength={6}
            inputMode="numeric"
            placeholder="000000"
            onChange={(event) => setPairingCode(event.target.value.replace(/\D/g, ""))}
          />
          <button onClick={connect}>CREEMと接続</button>
          <p>Canvaへの書き込みは、編集案を確認して「適用」を押すまで行いません。</p>
        </section>
      ) : (
        <>
          <div className="project"><span>制作</span><strong>{projectName}</strong></div>
          {request ? (
            <section className="card request-card">
              <div className="eyebrow"><span>適用前の確認</span><em>1回でUndo</em></div>
              <h1>{request.kind === "undo" ? "CREEM Draftを取り消す" : request.plan?.title}</h1>
              <p>{request.kind === "undo" ? "この制作で追加したグループだけを削除します。" : request.plan?.summary}</p>
              <ul>
                {request.plan?.changes.map((change) => (
                  <li key={change.id}><strong>{change.label}</strong><span>{change.description}</span></li>
                ))}
              </ul>
              <div className="safe">既存要素は変更せず、編集可能なグループとして追加します。</div>
              <button disabled={busy} onClick={apply}>
                {busy ? "適用中…" : request.kind === "undo" ? "Undoを実行" : "Canvaに適用"}
              </button>
            </section>
          ) : (
            <section className="waiting">
              <span className="pulse" />
              <strong>編集案を待っています</strong>
              <p>Creator Barで指示すると、実編集の確認がここに届きます。</p>
              <button className="ghost" onClick={poll}>今すぐ確認</button>
            </section>
          )}
          <section className="card export-card">
            <div>
              <strong>Canva素材を制作へ戻す</strong>
              <p>Canva標準の書き出し画面で選んだPNGだけを、このCreator Sessionへ追加します。</p>
            </div>
            <button disabled={busy} onClick={exportToCreem}>
              {busy ? "書き出し中…" : "PNGをCREEMへ追加"}
            </button>
          </section>
        </>
      )}
      {message && <div className="notice">{message}</div>}
      {error && <div className="notice error">{error}</div>}
    </main>
  );
}

const ppro = require("premierepro");
const { entrypoints } = require("uxp");

const BRIDGE = "http://127.0.0.1:38321";
const state = { pairingCode: localStorage.getItem("creem.pairingCode") || "", request: null, timer: null };

entrypoints.setup({
  panels: {
    creemPanel: {
      show() {
        bindUi();
        if (state.pairingCode) connect(state.pairingCode);
      },
      hide() { clearInterval(state.timer); },
    },
  },
});

function bindUi() {
  const input = document.getElementById("pairing-code");
  input.value = state.pairingCode;
  document.getElementById("pair-button").onclick = () => connect(input.value.trim());
  document.getElementById("apply-button").onclick = applyCurrentRequest;
  document.getElementById("decline-button").onclick = () => renderEmpty();
}

async function connect(code) {
  if (!/^\d{6}$/.test(code)) return showResult("6桁のペアリングコードを入力してください。", true);
  state.pairingCode = code;
  localStorage.setItem("creem.pairingCode", code);
  try {
    await poll();
    document.getElementById("pairing").classList.add("hidden");
    document.getElementById("workspace").classList.remove("hidden");
    document.getElementById("connection").textContent = "接続済み";
    document.getElementById("connection").classList.add("connected");
    clearInterval(state.timer);
    state.timer = setInterval(poll, 2500);
  } catch (error) {
    showResult(`CREEMに接続できません: ${error.message}`, true);
  }
}

async function poll() {
  const response = await fetch(`${BRIDGE}/v1/requests?pairingCode=${state.pairingCode}&app=premiere`);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  document.getElementById("project-name").textContent = payload.session.projectName;
  const request = payload.requests[0];
  if (!request) return renderEmpty();
  state.request = request;
  renderRequest(request);
}

function renderRequest(request) {
  document.getElementById("empty").classList.add("hidden");
  document.getElementById("request").classList.remove("hidden");
  document.getElementById("result").classList.add("hidden");
  document.getElementById("asset-summary").innerHTML = request.assets?.length
    ? `<small>共有素材 ${request.assets.length}件</small>${request.assets
        .map((asset) => `<span><b>${asset.type === "image" ? "IMG" : asset.type === "video" ? "VIDEO" : "AUDIO"}</b>${escapeHtml(asset.name)}</span>`)
        .join("")}`
    : "<small>共有素材はまだありません</small>";
  if (request.kind === "undo") {
    document.getElementById("plan-title").textContent = "直前のCREEM編集を取り消す";
    document.getElementById("plan-summary").textContent = "CREEMが作ったDraftシーケンスを削除し、元の編集へ戻します。";
    document.getElementById("changes").innerHTML = "<li><strong>CREEM Draftを削除</strong><span>元シーケンスと素材は残ります</span></li>";
    document.getElementById("apply-button").textContent = "Undoを実行";
    return;
  }
  const plan = request.plan;
  document.getElementById("plan-title").textContent = plan.title;
  document.getElementById("plan-summary").textContent = plan.summary;
  document.getElementById("changes").innerHTML = plan.changes
    .map((change) => `<li><strong>${escapeHtml(change.label)}</strong><span>${escapeHtml(change.description)}</span></li>`)
    .join("");
  document.getElementById("apply-button").textContent = "Premiereに適用";
}

function renderEmpty() {
  state.request = null;
  document.getElementById("empty").classList.remove("hidden");
  document.getElementById("request").classList.add("hidden");
}

async function applyCurrentRequest() {
  if (!state.request) return;
  const button = document.getElementById("apply-button");
  button.disabled = true;
  button.textContent = "適用中…";
  try {
    const detail = state.request.kind === "undo"
      ? await undoDraft(state.request)
      : await applyDraft(state.request);
    await complete(state.request.requestId, true, detail);
    showResult(detail, false);
    renderEmpty();
  } catch (error) {
    await complete(state.request.requestId, false, error.message).catch(() => {});
    showResult(`適用できませんでした: ${error.message}`, true);
  } finally {
    button.disabled = false;
    button.textContent = "Premiereに適用";
  }
}

async function applyDraft(request) {
  const project = await ppro.Project.getActiveProject();
  if (!project) throw new Error("Premiereでプロジェクトを開いてください。");
  const importPaths = request.assets
    .filter((asset) => asset.type === "video" || asset.type === "audio" || asset.type === "image")
    .map((asset) => asset.path);
  const timelinePaths = request.assets
    .filter((asset) => asset.type === "video" || asset.type === "audio")
    .map((asset) => asset.path);
  if (timelinePaths.length === 0) throw new Error("動画または音声素材をCREEMに追加してください。");

  const root = await project.getRootItem();
  const imported = await project.importFiles(importPaths, true, root, false);
  if (!imported) throw new Error("素材をプロジェクトへ読み込めませんでした。");

  const clips = [];
  for (const path of timelinePaths) {
    const matches = await ppro.ClipProjectItem.findItemsMatchingMediaPath(path, false);
    if (matches.length) clips.push(ppro.ClipProjectItem.cast(matches[0]));
  }
  if (!clips.length) throw new Error("読み込んだ素材をPremiere内で確認できませんでした。");

  // Apply safe source in/out points before creating the editable rough cut.
  const trims = request.plan.changes.filter((change) => change.type === "trim");
  project.executeTransaction((compound) => {
    trims.forEach((change, index) => {
      const clip = clips[index] || clips[0];
      if (!clip || change.startSeconds == null || change.endSeconds == null) return;
      const start = ppro.TickTime.createWithSeconds(change.startSeconds);
      const end = ppro.TickTime.createWithSeconds(change.endSeconds);
      compound.addAction(clip.createSetInOutPointsAction(start, end));
    });
  }, "CREEM: 素材の使用範囲");

  const sequenceName = `CREEM Draft - ${request.plan.title}`.slice(0, 90);
  const sequence = await project.createSequenceFromMedia(sequenceName, clips, root);
  if (!sequence) throw new Error("CREEM Draftシーケンスを作成できませんでした。");
  await project.setActiveSequence(sequence);
  await project.openSequence(sequence);
  await addPlanMarkers(project, sequence, request.plan.changes);
  await project.save();
  localStorage.setItem(`creem.sequence.${request.sessionId}`, String(sequence.guid));
  return `「${sequenceName}」を作成しました。元シーケンスは変更していません。`;
}

async function addPlanMarkers(project, sequence, changes) {
  if (!ppro.Markers) return;
  const markers = await ppro.Markers.getMarkers(sequence);
  project.executeTransaction((compound) => {
    changes.filter((change) => change.type === "caption" || change.type === "reorder").forEach((change, index) => {
      const seconds = change.startSeconds == null ? index * 5 : change.startSeconds;
      const start = ppro.TickTime.createWithSeconds(seconds);
      const duration = ppro.TickTime.createWithSeconds(1);
      compound.addAction(markers.createAddMarkerAction(change.label, "Comment", start, duration, change.description));
    });
  }, "CREEM: 編集メモ");
}

async function undoDraft(request) {
  const project = await ppro.Project.getActiveProject();
  if (!project) throw new Error("Premiereでプロジェクトを開いてください。");
  const guid = localStorage.getItem(`creem.sequence.${request.sessionId}`);
  if (!guid) throw new Error("このセッションのCREEM Draftが見つかりません。");
  const sequence = project.getSequence(guid);
  if (!sequence) throw new Error("取り消すCREEM Draftシーケンスが見つかりません。");
  const removed = await project.deleteSequence(sequence);
  if (!removed) throw new Error("CREEM Draftシーケンスを削除できませんでした。");
  localStorage.removeItem(`creem.sequence.${request.sessionId}`);
  await project.save();
  return "CREEM Draftを取り消しました。元シーケンスと素材はそのままです。";
}

async function complete(requestId, success, detail) {
  const response = await fetch(`${BRIDGE}/v1/requests/${requestId}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pairingCode: state.pairingCode, success, detail }),
  });
  if (!response.ok) throw new Error(`CREEMへ結果を返せませんでした (${response.status})`);
}

function showResult(message, isError) {
  const result = document.getElementById("result");
  result.textContent = message;
  result.classList.remove("hidden");
  result.classList.toggle("error", Boolean(isError));
}

function escapeHtml(value) {
  const node = document.createElement("span");
  node.textContent = String(value);
  return node.innerHTML;
}

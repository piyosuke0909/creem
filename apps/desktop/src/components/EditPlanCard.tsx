import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  LockKeyhole,
  PencilLine,
  RotateCcw,
  ShieldCheck,
  X,
} from "../icons";
import { useState } from "react";
import type { EditPlan } from "../domain/types";

interface EditPlanCardProps {
  plan: EditPlan;
  applying?: boolean;
  onApply: (plan: EditPlan) => void;
  onReject: () => void;
  onRevise: (instruction: string) => void;
  onUndo: () => void;
}

export function EditPlanCard({
  plan,
  applying,
  onApply,
  onReject,
  onRevise,
  onUndo,
}: EditPlanCardProps) {
  const [showAll, setShowAll] = useState(false);
  const [revising, setRevising] = useState(false);
  const [instruction, setInstruction] = useState("");
  const visibleChanges = showAll ? plan.changes : plan.changes.slice(0, 3);
  const applied = plan.status === "applied";
  const queued = plan.status === "approved";

  return (
    <section className={`edit-plan ${applied ? "edit-plan--applied" : queued ? "edit-plan--queued" : ""}`}>
      <header className="edit-plan__header">
        <div className="edit-plan__title">
          <span className="edit-plan__icon">
            {applied ? <Check size={20} /> : queued ? <Clock3 size={20} /> : <ShieldCheck size={20} />}
          </span>
          <div>
            <span className="eyebrow">
              {applied ? "APPLIED" : queued ? "WAITING IN APP" : "CHANGE PREVIEW"}
            </span>
            <h2>
              {applied
                ? "制作アプリへ反映しました"
                : queued
                  ? "制作アプリで最終確認してください"
                  : plan.title}
            </h2>
          </div>
        </div>
        <span className="provider-label">{plan.provider}</span>
      </header>

      <p className="edit-plan__summary">{plan.summary}</p>

      {!applied && !queued && (
        <div className="safe-state">
          <LockKeyhole size={16} />
          <span>まだ制作アプリには反映していません。</span>
        </div>
      )}

      {queued && (
        <div className="safe-state safe-state--queued">
          <Clock3 size={16} />
          <span>書き込み権限は承認済みです。Canva / PremiereのCREEMパネルで内容を確認すると実編集されます。</span>
        </div>
      )}

      <div className="change-list">
        {visibleChanges.map((change, index) => (
          <div className="change-item" key={change.id}>
            <span className="change-item__number">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <strong>{change.label}</strong>
              <p>{change.description}</p>
            </div>
            <span className="app-chip">
              {change.targetApp === "premiere" ? "Premiere Pro" : "Canva"}
            </span>
          </div>
        ))}
      </div>

      {plan.changes.length > 3 && (
        <button
          className="text-button"
          type="button"
          onClick={() => setShowAll((value) => !value)}
        >
          <ChevronDown className={showAll ? "rotate" : ""} size={16} />
          {showAll ? "重要な3項目だけ表示" : `すべて見る（${plan.changes.length}件）`}
        </button>
      )}

      {plan.protectedMoments.length > 0 && (
        <div className="protected-note">
          <LockKeyhole size={16} />
          <div>
            <strong>変更しないこと</strong>
            <span>{plan.protectedMoments.join("、")}</span>
          </div>
        </div>
      )}

      {revising && !applied && !queued && (
        <form
          className="revise-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!instruction.trim()) return;
            onRevise(instruction.trim());
            setInstruction("");
            setRevising(false);
          }}
        >
          <input
            autoFocus
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="残したい場面や変えたい内容を書く"
          />
          <button className="button button--dark button--small" type="submit">
            修正版を作る <ArrowRight size={15} />
          </button>
        </form>
      )}

      <footer className="edit-plan__actions">
        {applied ? (
          <>
            <button className="button button--ghost" onClick={onUndo}>
              <RotateCcw size={17} /> 取り消す
            </button>
            <button
              className="button button--dark"
              onClick={() => setRevising(true)}
            >
              <PencilLine size={17} /> もう一度調整する
            </button>
          </>
        ) : queued ? (
          <span className="edit-plan__waiting"><Clock3 size={16} /> 制作アプリからの完了通知を待っています</span>
        ) : (
          <>
            <button
              className="button button--primary"
              onClick={() => onApply(plan)}
              disabled={applying}
            >
              <Check size={17} />
              {applying ? "反映を準備中…" : "この内容を反映"}
            </button>
            <button
              className="button button--ghost"
              onClick={() => setRevising((value) => !value)}
            >
              <PencilLine size={17} /> 修正する
            </button>
            <button className="button button--plain" onClick={onReject}>
              <X size={17} /> やめる
            </button>
          </>
        )}
      </footer>
    </section>
  );
}

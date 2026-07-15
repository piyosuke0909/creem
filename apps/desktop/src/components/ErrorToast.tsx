import { AlertCircle, X } from "../icons";

interface ErrorToastProps {
  message?: string;
  onClose: () => void;
}

export function ErrorToast({ message, onClose }: ErrorToastProps) {
  if (!message) return null;
  return (
    <div className="error-toast" role="alert">
      <AlertCircle size={19} />
      <div>
        <strong>ここで止まりました</strong>
        <p>{message}</p>
        <small>プロジェクトや素材は消えていません。</small>
      </div>
      <button className="icon-button" onClick={onClose} aria-label="閉じる">
        <X size={18} />
      </button>
    </div>
  );
}

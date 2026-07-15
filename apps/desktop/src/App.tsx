import { useEffect } from "react";
import { ErrorToast } from "./components/ErrorToast";
import { ConsoleScreen } from "./screens/ConsoleScreen";
import { CreatorBarWindow } from "./screens/CreatorBarWindow";
import { HomeScreen } from "./screens/HomeScreen";
import { useCreatorStore } from "./store/creator-store";

export default function App() {
  const {
    initialize,
    refreshActiveSession,
    activeSession,
    view,
    loading,
    error,
    clearError,
  } = useCreatorStore();
  const isBar =
    new URLSearchParams(window.location.search).get("window") === "creator-bar";

  useEffect(() => {
    if (!isBar) void initialize();
  }, [initialize, isBar]);

  useEffect(() => {
    if (!activeSession) return;
    const timer = window.setInterval(() => void refreshActiveSession(), 2_000);
    return () => window.clearInterval(timer);
  }, [activeSession?.id, refreshActiveSession]);

  if (isBar) return <CreatorBarWindow />;

  return (
    <>
      {loading && view === "home" ? (
        <div className="boot-screen">
          <span className="boot-mark">C</span>
          <strong>CREEM</strong>
          <small>制作環境を準備しています</small>
        </div>
      ) : view === "home" ? (
        <HomeScreen />
      ) : (
        <ConsoleScreen />
      )}
      <ErrorToast message={error} onClose={clearError} />
    </>
  );
}

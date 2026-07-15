import React from "react";
import ReactDOM from "react-dom/client";
import { AppUiProvider } from "@canva/app-ui-kit";
import { prepareDesignEditor } from "@canva/intents/design";
import "@canva/app-ui-kit/styles.css";
import { App } from "./App";
import "./styles.css";

prepareDesignEditor({
  render() {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <AppUiProvider>
          <App />
        </AppUiProvider>
      </React.StrictMode>,
    );
  },
});

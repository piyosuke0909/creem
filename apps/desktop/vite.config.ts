import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    // Tauri 2 ships on WebView2. Keeping modern syntax also avoids Vite 8's
    // deprecated esbuild down-level pass, while WebView2 remains fully capable
    // of executing the generated bundle.
    target: "esnext",
    minify: "esbuild",
    cssMinify: true,
    // The managed Windows workspace can deny Vite's native recursive cleanup.
    // Hashed assets remain safe; release scripts clean the directory explicitly.
    emptyOutDir: false,
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 8080,
    host: "127.0.0.1",
    strictPort: true,
    cors: true,
  },
  build: {
    target: "esnext",
    minify: "esbuild",
    cssMinify: true,
    // Managed Windows workspaces can deny Vite's native recursive cleanup.
    // Hashed outputs are safely overwritten while packaging performs its own cleanup.
    emptyOutDir: false,
  },
});

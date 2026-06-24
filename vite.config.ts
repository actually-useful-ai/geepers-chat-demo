import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

// `--mode capacitor` produces the native app bundle: assets are referenced
// relatively (base "./") so they resolve under capacitor://localhost, and
// client/src/lib/api-base.ts picks up VITE_API_ORIGIN (.env.capacitor) to send
// API calls to the hosted backend. The default (web) build is unchanged.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  // `root` points Vite at client/, which would otherwise become the env dir;
  // pin envDir to the project root so .env.capacitor loads.
  envDir: import.meta.dirname,
  base: mode === "capacitor" ? "./" : "/geepers/",
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": "http://localhost:3461",
      "/geepers/api": {
        target: "http://localhost:3461",
        rewrite: path => path.replace(/^\/geepers/, ""),
      },
    },
  },
}));

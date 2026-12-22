/// <reference types="vitest/config" />
// Cliente web do Anko. Dev: `npm run dev` (5173) com proxy para o servidor Python (8000).
// Build: `npm run build` -> dist/, servido pelo FastAPI em produção (ANKO_CLIENTE).
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const servidor = process.env.ANKO_SERVIDOR || "http://127.0.0.1:8000";
const proxy = Object.fromEntries(
  ["/api", "/arquivo", "/health"].map((p) => [p, { target: servidor, changeOrigin: false }]),
);

export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 4173, proxy },
  build: { outDir: "dist", emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 900 },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"] },
});

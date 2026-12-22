import { defineConfig } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { releaseNotesPlugin } from "./release-notes-plugin";

/**
 * Em desenvolvimento local (`vite dev`), o HMR do Vite + React Refresh requer script inline e
 * WebSocket local. Este plugin só roda em `serve` — o build de produção (`dist/index.html`)
 * preserva a CSP rígida com `script-src 'self'` e `connect-src 'none'` intacta.
 */
function devCspPlugin(): Plugin {
  return {
    name: "audita-reforma-dev-csp",
    apply: "serve",
    transformIndexHtml(html) {
      return html.replace(
        /content="default-src 'self';[^"]*"/,
        `content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; form-action 'none'"`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), releaseNotesPlugin(), devCspPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("packages/dados") || id.includes("packages\\dados")) {
            return "dados-oficiais";
          }
          if (id.includes("node_modules/react") || id.includes("node_modules\\react")) {
            return "react-vendor";
          }
          return undefined;
        },
      },
    },
  },
});

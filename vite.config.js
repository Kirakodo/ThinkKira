import { defineConfig } from "vite";

// Gemeinsame Oberfläche für PC (Electron) und Android (Capacitor).
// THINKKIRA_VERSION setzen die Workflows (X.Y.N aus .github/scripts/version.sh).
// /ghdl: nur für „npm run dev“ im Browser (GitHub-Downloads ohne CORS), im Programm lädt PC/Android selbst.
export default defineConfig({
  root: "app",
  base: "./",
  define: { __TK_VERSION__: JSON.stringify(process.env.THINKKIRA_VERSION || "dev") },
  build: { outDir: "../dist", emptyOutDir: true },
  server: {
    proxy: {
      "/ghdl": { target: "https://github.com", changeOrigin: true, followRedirects: true, rewrite: (p) => p.replace(/^\/ghdl/, "") },
    },
  },
  preview: {
    proxy: {
      "/ghdl": { target: "https://github.com", changeOrigin: true, followRedirects: true, rewrite: (p) => p.replace(/^\/ghdl/, "") },
    },
  },
});

import { defineConfig } from "vite";

// Gemeinsame Oberfläche für PC (Electron) und Android (Capacitor).
// THINKKIRA_VERSION setzen die Workflows (X.Y.N aus .github/scripts/version.sh).
export default defineConfig({
  root: "app",
  base: "./",
  define: { __TK_VERSION__: JSON.stringify(process.env.THINKKIRA_VERSION || "dev") },
  build: { outDir: "../dist", emptyOutDir: true },
});

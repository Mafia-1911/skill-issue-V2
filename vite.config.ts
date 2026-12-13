import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const API_PORT = process.env.PORT ?? "8787";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
  build: {
    // Small font subsets would otherwise be inlined as data: URLs, which the CSP (font-src 'self') blocks.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  server: {
    port: 8080,
    // Same-origin API in dev: cookies and the Google OAuth redirect go through Vite.
    proxy: { "/api": `http://localhost:${API_PORT}` },
  },
  preview: {
    port: 8080,
    proxy: { "/api": `http://localhost:${API_PORT}` },
  },
});

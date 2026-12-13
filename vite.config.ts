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

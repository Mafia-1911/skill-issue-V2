import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App";
import { queryClient } from "./lib/query-client";
import "./index.css";

const root = document.getElementById("root")!;
const app = (
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
);

// The landing page ships prerendered (scripts/prerender.ts) for search engines
// and a fast first paint; hydrate it. Every other route starts from an empty shell.
if (root.hasChildNodes() && window.location.pathname === "/") {
  hydrateRoot(root, app);
} else {
  root.replaceChildren();
  createRoot(root).render(app);
}

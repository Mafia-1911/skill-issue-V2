import { serveStatic } from "@hono/node-server/serve-static";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { AiError } from "./ai/provider.ts";
import { type AppEnv, requireAuth, sessionMiddleware } from "./auth/middleware.ts";
import { authRoutes } from "./auth/routes.ts";
import { env, isProd } from "./env.ts";
import { aiRoutes } from "./routes/ai.ts";
import { dashboardRoutes } from "./routes/dashboard.ts";
import { goalRoutes } from "./routes/goals.ts";
import { moodRoutes } from "./routes/mood.ts";
import { planRoutes, taskRoutes } from "./routes/plans.ts";
import { profileRoutes } from "./routes/profile.ts";
import { sessionRoutes } from "./routes/sessions.ts";
import { translationRoutes } from "./routes/translations.ts";
import { typingRoutes } from "./routes/typing.ts";

const json413 = (c: Context) => c.json({ error: "Request body too large" }, 413);
const smallBody = bodyLimit({ maxSize: 64 * 1024, onError: json413 });
// Long texts for the translation and typing trainers (Vercel caps bodies at 4.5 MB).
const largeBody = bodyLimit({ maxSize: 2 * 1024 * 1024, onError: json413 });
const LARGE_BODY_PATHS = /^\/api\/(translations|typing\/texts)(\/|$)/;

export function createApp() {
  const app = new Hono<AppEnv>();

  if (env.NODE_ENV !== "test") app.use(logger());

  app.use(
    secureHeaders({
      // Only the built SPA is served by this process in production; Vite serves it in dev.
      contentSecurityPolicy: isProd
        ? {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "https://*.googleusercontent.com"],
            fontSrc: ["'self'"],
            connectSrc: ["'self'"],
            frameAncestors: ["'none'"],
            formAction: ["'self'"],
          }
        : undefined,
    }),
  );

  app.use(
    "/api/*",
    (c, next) => (LARGE_BODY_PATHS.test(c.req.path) ? largeBody : smallBody)(c, next),
    // Rejects cross-site form posts. JSON requests are already protected by
    // CORS preflight (none is enabled) and by SameSite=Lax session cookies.
    csrf({ origin: env.APP_URL }),
    sessionMiddleware,
  );

  app.get("/api/health", (c) => c.json({ ok: true }));
  app.route("/api/auth", authRoutes);

  const api = new Hono<AppEnv>()
    .use(requireAuth)
    .route("/profile", profileRoutes)
    .route("/goals", goalRoutes)
    .route("/sessions", sessionRoutes)
    .route("/mood", moodRoutes)
    .route("/plans", planRoutes)
    .route("/tasks", taskRoutes)
    .route("/dashboard", dashboardRoutes)
    .route("/ai", aiRoutes)
    .route("/translations", translationRoutes)
    .route("/typing", typingRoutes);
  app.route("/api", api);
  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  // On Vercel the CDN serves dist/ (see scripts/build-vercel.ts); elsewhere this process does.
  if (isProd && !env.VERCEL) {
    app.use(
      "/assets/*",
      serveStatic({
        root: "./dist",
        onFound: (_path, c) => c.header("Cache-Control", "public, max-age=31536000, immutable"),
      }),
    );
    app.use(serveStatic({ root: "./dist" }));
    // The landing page is prerendered into index.html; every other route gets the plain app shell.
    app.get("*", serveStatic({ path: "./dist/app.html" }));
  }

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message || "Request failed" }, err.status);
    if (err instanceof AiError) return c.json({ error: err.message }, err.status);
    console.error(`[api] ${c.req.method} ${c.req.path} failed:`, err);
    return c.json({ error: "Something went wrong on our side. Please try again." }, 500);
  });

  return app;
}

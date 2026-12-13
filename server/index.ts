import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { deleteExpiredSessions } from "./auth/session.ts";
import { migrate } from "./db/migrate.ts";
import { pool } from "./db/pool.ts";
import { env, googleEnabled } from "./env.ts";

try {
  await migrate();
} catch (err) {
  console.error("[db] could not run migrations. Is Postgres running? (npm run db:up)\n", (err as Error).message);
  process.exit(1);
}

if (!googleEnabled) console.warn("[auth] GOOGLE_CLIENT_ID/SECRET not set: Google sign-in is disabled.");
if (env.AI_PROVIDER === "gemini" && !env.GEMINI_API_KEY) {
  console.warn("[ai] GEMINI_API_KEY not set: AI features will return 503. Use AI_PROVIDER=mock for local testing.");
}

const server = serve({ fetch: createApp().fetch, port: env.PORT }, (info) => {
  console.log(`[api] listening on http://localhost:${info.port} (${env.NODE_ENV}, AI: ${env.AI_PROVIDER})`);
});

const sweep = setInterval(() => deleteExpiredSessions().catch(() => {}), 60 * 60 * 1000);
sweep.unref();

function shutdown(signal: string) {
  console.log(`[api] ${signal} received, shutting down`);
  server.close(() => void pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

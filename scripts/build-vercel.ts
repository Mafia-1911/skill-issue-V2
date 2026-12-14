// Builds the project into Vercel's Build Output API layout (.vercel/output):
//   static/            the Vite build (prerendered landing page + app shell)
//   functions/api.func the Hono API bundled into one CommonJS file
//   config.json        routing: /api/* → function, files from the CDN, SPA fallback
// Also applies database migrations when DATABASE_URL is available at build time.
// Vercel runs this as the build command (see vercel.json).

import { execSync } from "node:child_process";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { rolldown } from "rolldown";

const OUT = ".vercel/output";
const FN = `${OUT}/functions/api.func`;

const run = (cmd: string) => execSync(cmd, { stdio: "inherit" });

await rm(OUT, { recursive: true, force: true });

// 1. Web app (vite build + landing page prerender).
run("npm run build");
await cp("dist", `${OUT}/static`, { recursive: true });

// 2. API function: one self-contained file, no node_modules needed at runtime.
const bundle = await rolldown({
  input: "server/vercel.ts",
  platform: "node",
  external: ["pg-native"], // optional native driver that pg only loads on request
  logLevel: "warn",
});
await bundle.write({ file: `${FN}/index.js`, format: "cjs", exports: "auto", codeSplitting: false });
await bundle.close();
await writeFile(`${FN}/package.json`, JSON.stringify({ type: "commonjs" }));
await writeFile(
  `${FN}/.vc-config.json`,
  JSON.stringify(
    {
      runtime: "nodejs24.x",
      handler: "index.js",
      launcherType: "Nodejs",
      shouldAddHelpers: false, // Hono reads the raw body itself
      // Gemini can take 30 s+ per call and the planner may retry once. With fluid compute,
      // time spent waiting on I/O is cheap; 300 s is the Hobby plan maximum.
      maxDuration: 300,
    },
    null,
    2,
  ),
);

// 3. Routing and headers for static files (the API sets its own headers).
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.googleusercontent.com",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
].join("; ");
const config = {
  version: 3,
  routes: [
    { src: "^/assets/(.*)$", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
    {
      src: "^/(?!api(?:/|$)).*$",
      headers: {
        "content-security-policy": csp,
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "x-frame-options": "DENY",
      },
      continue: true,
    },
    { handle: "filesystem" },
    { src: "^/api(?:/.*)?$", dest: "/api" },
    { src: "^/.*$", dest: "/app.html" },
  ],
};
await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/config.json`, JSON.stringify(config, null, 2));

// 4. Database migrations (skipped when there's no database configured for this build).
// The runner holds a session-level advisory lock, which a transaction-mode pooler
// (e.g. Neon's pooled URL) doesn't support, so prefer the direct connection.
const migrationUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (migrationUrl && !process.env.SKIP_MIGRATIONS) {
  process.env.DATABASE_URL = migrationUrl; // read by server/env.ts on import below
  const { migrate } = await import("../server/db/migrate.ts");
  const { pool } = await import("../server/db/pool.ts");
  await migrate();
  await pool.end();
  console.log("[build] migrations applied");
} else {
  console.log("[build] DATABASE_URL not set: skipped migrations");
}

console.log(`[build] Vercel output ready in ${OUT}`);

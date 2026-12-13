# Skill Issue

An AI study planner. Set a career goal, and Skill Issue breaks it into skills, schedules a weekly study plan around the hours you have, and eases off when your daily mood check-ins show you're heading for burnout. Two practice tools sit alongside the planner:

- **Translation trainer** (`/translate`): translate a text sentence by sentence (or as one paragraph), then review your version beside a reference translation. You get a word-level diff and a similarity score, can edit all three columns, keep per-sentence notes (export as `.md`/`.txt`), and listen to the reference. A floating accent keyboard is there for French and other languages.
- **Typing trainer** (`/typing`): shadow prose, vocabulary lists or code by typing over it. It tracks WPM, accuracy and your most-missed keys, offers an optional timer, saves progress per text and resumes it, and colours code by syntax.

Practice time counts as learning sessions, so it feeds your hours, your streak and skill-goal progress. Both trainers report their metrics on the dashboard.

- **Frontend:** React 19, Vite 8, Tailwind CSS 4, React Query, Radix UI, Motion, three.js (landing page)
- **Backend:** Node.js 24 + Hono, PostgreSQL, self-hosted auth (email/password + Google)
- **AI:** Google Gemini (pluggable provider, with a mock provider for offline development). For translations, also Google Translate, DeepL, Claude and ChatGPT.

## Quick start

Prerequisites: Node.js ≥ 22.18 (24 recommended) and Docker.

```sh
npm install
cp .env.example .env        # then fill in the values you need (see below)
npm run db:up               # starts Postgres in Docker
npm run dev                 # API on :8787 + web on :8080 (migrations run automatically)
```

Open http://localhost:8080.

No API keys yet? Set `AI_PROVIDER=mock` in `.env`, and every AI feature and translation provider returns deterministic sample data.

## Configuration (`.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_URL` | yes (except on Vercel) | Public origin the browser uses (`http://localhost:8080` in dev). Used for CSRF checks and the OAuth redirect URI. On Vercel it defaults to the deployment's URL. |
| `DATABASE_URL` | yes | Postgres connection string. The default matches `docker-compose.yml`. |
| `PORT` | no | API port (default `8787`). |
| `AI_PROVIDER` | no | `gemini` (default) or `mock`. |
| `GEMINI_API_KEY` | for AI | Key from Google AI Studio. |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.8-flash`. Gemini model ids are retired regularly, so update this when Google deprecates one. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for Google sign-in | The "Continue with Google" button only appears when both are set. |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | no | Enables **Claude** in the translation trainer's provider picker. |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | no | Enables **ChatGPT**. |
| `DEEPL_API_KEY` | no | Enables **DeepL** (free `…:fx` keys and Pro keys both work). |
| `GOOGLE_TRANSLATE_API_KEY` | no | Enables **Google Translate** (Cloud Translation v2). |
| `SITE_URL` | no | Build time: public URL for the landing page's canonical/Open Graph tags and `sitemap.xml`. Defaults to the Vercel production domain. |
| `TRUST_PROXY` | no | `true` only behind a reverse proxy that sets `X-Forwarded-For`. On Vercel this is automatic. |

Provider keys live on the server. Users never enter their own.

### Setting up Google sign-in

1. In Google Cloud Console → **APIs & Services → Credentials**, create an **OAuth client ID** of type *Web application*.
2. Add an **Authorized redirect URI** of `${APP_URL}/api/auth/google/callback`, for example `http://localhost:8080/api/auth/google/callback` for local dev. Add the production one too (`https://your-domain/api/auth/google/callback`).
3. Put the client ID and secret in `.env` and restart `npm run dev`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API (auto-restarts on change) and Vite dev server together |
| `npm run build` | Production build into `dist/`, with the landing page prerendered to static HTML for SEO |
| `npm run build:vercel` | `build`, plus the Vercel Build Output (`.vercel/output`) and database migrations |
| `npm start` | Production server: API plus the built app from `dist/` on one port |
| `npm run db:up` | Start the local Postgres container |
| `npm run db:migrate` | Apply pending SQL migrations (also runs on server start) |
| `npm test` | Unit and component tests (Vitest) |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |

## Deploying

### Vercel

The repo deploys to Vercel as is. `vercel.json` runs `npm run build:vercel`, which writes Vercel's [Build Output API](https://vercel.com/docs/build-output-api/v3) layout:

- `static/`: the web app. `/` is the prerendered landing page; every other route falls back to `app.html`.
- `functions/api.func`: the Hono API bundled into one Node.js 24 function, serving `/api/*`.
- `config.json`: routing, long-lived caching for `/assets/*`, and security headers.

Steps:

1. **Database.** Create a Postgres database, for example Neon from the Vercel Marketplace. If the provider gives a pooled and a direct URL, set `DATABASE_URL` to the **pooled** one and `DATABASE_URL_UNPOOLED` to the direct one. Migrations run during the build over the direct connection. Set `SKIP_MIGRATIONS=1` to turn that off.
2. **Import the repo** in Vercel (Framework preset: *Other*; the build and install commands come from `vercel.json`).
3. **Environment variables** (Production, and Preview if you use it): `DATABASE_URL`, `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, and optionally `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, the translation provider keys, and `APP_URL` when you use a custom domain.
4. **Google sign-in:** add `https://<your-domain>/api/auth/google/callback` to the OAuth client's redirect URIs.
5. Deploy. To use the CLI instead: `npx vercel link`, `npx vercel env pull`, then `npx vercel deploy --prod`.

Notes:

- Rate limits are in memory, per function instance. On Vercel they are best effort, not strict.
- Expired sessions are swept by the long-running server only. On Vercel they are rejected on use and can be cleaned up with `DELETE FROM sessions WHERE expires_at < now()` (for example from a cron job).

### A single Node server

```sh
npm ci && npm run build
NODE_ENV=production npm start
```

Serve it over HTTPS (session cookies are `Secure` in production) and set `APP_URL` to the public origin. Any managed Postgres works for `DATABASE_URL`.

## Project layout

```
server/            Hono API (runs on Node directly; no build step)
  auth/            sessions, password hashing, Google OAuth/OIDC, auth routes
  ai/              AI provider (Gemini / mock), planner prompts, translation providers
  routes/          profile, goals, sessions, plans/tasks, mood, dashboard, ai, translations, typing
  db/              pg pool, migration runner, migrations/*.sql
  vercel.ts        Vercel Function entry
shared/            API contract (types.ts) and logic shared by server and client:
                   sentence splitting, similarity scoring, typing targets, languages
src/               React app (pages, components, hooks, lib)
  entry-server.tsx landing-page prerender entry
scripts/           prerender.ts, build-vercel.ts
```

See [AGENTS.md](AGENTS.md) for architecture details and conventions.

## Migrating data from the old Supabase project

The tables and columns match the old Supabase schema, but the user table changed: Supabase `auth.users` became `users`, and `user_id` foreign keys now point there. To bring old data across:

1. Export the `public` tables from Supabase with `pg_dump --data-only --schema=public`.
2. Insert the matching rows into `users` first: `id` and `email` from `auth.users`, with `password_hash` left `NULL`. Users then sign in with Google, or you can add a password-reset flow. Supabase's bcrypt hashes aren't compatible.
3. Load the dump. Columns that were removed (`weekly_plans.total_*_hours`) are now computed at read time, so drop them from the dump.

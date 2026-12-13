# Skill Issue

An AI study planner. Set a career goal, and Skill Issue breaks it into skills, schedules a weekly study plan around the hours you have, and eases off when your daily mood check-ins show you're heading for burnout.

- **Frontend:** React 19, Vite 8, Tailwind CSS 4, React Query, Radix UI, Motion
- **Backend:** Node.js 24 + Hono, PostgreSQL, self-hosted auth (email/password + Google)
- **AI:** Google Gemini (pluggable provider; a mock provider for offline development)

## Quick start

Prerequisites: Node.js ≥ 22.18 (24 recommended) and Docker.

```sh
npm install
cp .env.example .env        # then fill in the values you need (see below)
npm run db:up               # starts Postgres in Docker
npm run dev                 # API on :8787 + web on :8080 (migrations run automatically)
```

Open http://localhost:8080.

No API keys yet? Set `AI_PROVIDER=mock` in `.env` and every AI feature returns deterministic sample data.

## Configuration (`.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_URL` | yes | Public origin the browser uses (`http://localhost:8080` in dev). Used for CSRF checks and the OAuth redirect URI. |
| `DATABASE_URL` | yes | Postgres connection string. The default matches `docker-compose.yml`. |
| `PORT` | no | API port (default `8787`). |
| `AI_PROVIDER` | no | `gemini` (default) or `mock`. |
| `GEMINI_API_KEY` | for AI | Key from Google AI Studio. |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.8-flash`. Gemini model ids are retired regularly, so update this when Google deprecates one. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for Google sign-in | The "Continue with Google" button only appears when both are set. |
| `TRUST_PROXY` | no | `true` only behind a reverse proxy that sets `X-Forwarded-For`. |

### Setting up Google sign-in

1. In Google Cloud Console → **APIs & Services → Credentials**, create an **OAuth client ID** of type *Web application*.
2. Add an **Authorized redirect URI** of `${APP_URL}/api/auth/google/callback`, for example `http://localhost:8080/api/auth/google/callback` for local dev.
3. Put the client ID and secret in `.env` and restart `npm run dev`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API (auto-restarts on change) and Vite dev server together |
| `npm run build` | Production build of the web app into `dist/` |
| `npm start` | Production server: API plus the built SPA from `dist/` on one port |
| `npm run db:up` | Start the local Postgres container |
| `npm run db:migrate` | Apply pending SQL migrations (also runs on server start) |
| `npm test` | Unit and component tests (Vitest) |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |

## Deploying

The production server is a single Node process:

```sh
npm ci && npm run build
NODE_ENV=production npm start
```

Serve it over HTTPS (session cookies are `Secure` in production) and set `APP_URL` to the public origin. Any managed Postgres works for `DATABASE_URL`.

## Project layout

```
server/            Hono API (runs on Node directly; no build step)
  auth/            sessions, password hashing, Google OAuth/OIDC, auth routes
  ai/              AI provider (Gemini / mock) and the planner functions
  routes/          profile, goals, sessions, plans/tasks, mood, dashboard, ai
  db/              pg pool, migration runner, migrations/*.sql
shared/types.ts    API contract shared by server and client
src/               React app (pages, components, hooks, lib)
```

See [AGENTS.md](AGENTS.md) for architecture details and conventions.

## Migrating data from the old Supabase project

The tables and columns match the old Supabase schema, but the user table changed: Supabase `auth.users` became `users`, and `user_id` foreign keys now point there. To bring old data across:

1. Export the `public` tables from Supabase with `pg_dump --data-only --schema=public`.
2. Insert the matching rows into `users` first: `id` and `email` from `auth.users`, with `password_hash` left `NULL`. Users then sign in with Google, or you can add a password-reset flow. Supabase's bcrypt hashes aren't compatible.
3. Load the dump. Columns that were removed (`weekly_plans.total_*_hours`) are now computed at read time, so drop them from the dump.

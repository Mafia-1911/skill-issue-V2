# AGENTS.md: Skill Issue

Guide for AI coding agents (Claude Code, Gemini/Antigravity, Codex…) working in this repo. Read it before changing code. Human-facing setup lives in [README.md](README.md).

## What the app does

Learners set a **career goal** → AI breaks it into **skill goals** → AI generates a **weekly plan** of daily study tasks → learners complete or reschedule tasks, log **learning sessions**, and do daily **mood check-ins**. Check-ins produce a **burnout score** that shortens and lightens future plans.

Two practice tools sit beside the planner: a **translation trainer** (`/translate`) and a **typing/shadowing trainer** (`/typing`). Their time is logged as learning sessions and their metrics appear on the dashboard. See [Practice features](#practice-features).

Signed-out visitors land on a marketing page at `/` (prerendered for SEO). **Get started** leads to `/auth?mode=signup`.

## Stack

| Layer | Tech |
| --- | --- |
| Web | React 19, Vite 8 (Rolldown), Tailwind CSS 4, React Query 5, React Router 7 (`react-router` package), Radix UI (`radix-ui` package), Motion (`motion/react`), Sonner, Recharts 3, lucide-react, three.js (landing hero only, lazy-loaded) |
| API | Node ≥ 22.18 running TypeScript directly (type stripping), Hono 5, `pg`, Zod 4 |
| DB | PostgreSQL 18 (Docker for dev); plain SQL migrations |
| Auth | Self-hosted: scrypt password hashes, opaque session tokens in an HttpOnly cookie, Google OAuth 2.0 + OIDC (PKCE) implemented in `server/auth/google.ts` |
| AI | Provider interface in `server/ai/provider.ts`: Gemini REST API, or `mock`. Translation providers in `server/ai/translate.ts`: Google Translate v2, DeepL, Claude (Anthropic Messages API), ChatGPT (OpenAI), and Gemini via the AI provider |
| Hosting | Vercel (Build Output API v3: static files + one Node.js function for `/api`), or a single Node server (`npm start`) |
| Tests | Vitest 5 (two projects: `web` on jsdom, `server` on node), Testing Library |

There is **no Supabase** anymore. Do not reintroduce `@supabase/*` or direct-from-browser DB access.

## Commands

```sh
npm run db:up        # Postgres in Docker (once)
npm run dev          # API :8787 + Vite :8080 (Vite proxies /api)
npm test             # all tests
npm run typecheck    # tsc -b over app, server and config projects
npm run lint
npm run build        # web build → dist/ (+ prerendered landing page)
npm run build:vercel # build + .vercel/output (static + API function) + migrations
```

Before finishing a change, run `npm run typecheck && npm run lint && npm test`. Set `AI_PROVIDER=mock` to exercise AI flows without a key.

## Layout

```
server/
  index.ts             boot: migrate → serve → session sweeper (long-running server only)
  vercel.ts            Vercel Function entry: getRequestListener(createApp().fetch)
  app.ts               middleware order: secureHeaders → bodyLimit → csrf → session → routes → onError
  env.ts               all env parsing (Zod). Read config only through `env`.
  auth/                password.ts, session.ts, google.ts, middleware.ts (AppEnv, requireAuth, userIdOf), routes.ts
  ai/                  provider.ts (AiProvider, AiError, Gemini, Mock), planner.ts (prompts + output sanitising),
                       translate.ts (translation providers, batching, alignment)
  routes/              one Hono router per resource; loaders.ts holds shared SELECTs and column mappings;
                       translations.ts, typing.ts, practice-stats.ts (dashboard metrics for both trainers)
  lib/                 dates.ts (tz-aware calendar maths), burnout.ts, rate-limit.ts, http.ts (parseBody, httpError)
  db/                  pool.ts (query/queryOne/transaction), migrate.ts, migrations/NNNN_name.sql
shared/
  types.ts             API contract (DTOs). Server and client both import it.
  languages.ts         supported languages (DeepL/Google codes, speech locale, accent keys), code languages
  sentences.ts         splitSentences (abbreviations, decimals, French spacing), alignSentences
  similarity.ts        similarityScore (word-level, accent-tolerant), diffSentences
  typing-target.ts     parseVocab, buildTypingTarget, chunkEnd/nextStart
scripts/
  prerender.ts         renders the landing page into dist/index.html; dist/app.html is the SPA shell
  build-vercel.ts      writes .vercel/output (static, functions/api.func, config.json), runs migrations
src/
  lib/api.ts           fetch wrapper: same-origin, JSON, sends X-Timezone, throws ApiError
  lib/query-client.ts  global 401 handling and default error toasts for mutations
  hooks/useAuth.ts     session state (GET /api/auth/me) and sign-in/up/out mutations
  hooks/api.ts         every query and mutation hook. Add new data access here.
  components/ui/       small shadcn-style primitives (Tailwind 4, no forwardRef)
  pages/               route components (lazy-loaded except Landing/Auth/NotFound)
  pages/Landing.tsx    marketing page; components/landing/ holds HeroScene (three.js) and Demos
  entry-server.tsx     renderToString entry used by scripts/prerender.ts
  lib/typing.ts        typing engine (pure functions); lib/highlight.ts code tokenizer; lib/practice.ts helpers
```

## Conventions

### Server
- **Imports use explicit `.ts` extensions** and only erasable TS syntax (no `enum`, no constructor parameter properties, no namespaces). Node runs these files directly. `tsconfig.server.json` enforces it.
- **Every query is scoped by `user_id`** taken from `userIdOf(c)`. There is no row-level security; the API layer is the only guard. A missing or foreign row returns 404.
- Validate bodies with `parseBody(c, zodSchema)`. Throw `httpError(status, message)` for expected failures; messages are shown to users verbatim.
- Multi-step writes go in `transaction()`. Prefer a single `INSERT … SELECT FROM unnest(...)` over insert loops.
- Responses are camelCase DTOs from `shared/types.ts`, produced by aliasing columns in SQL (see `loaders.ts`).
- **Dates:** calendar dates are `YYYY-MM-DD` strings in the user's time zone. The browser sends the zone as `X-Timezone`, and `c.get("tz")` is validated with a UTC fallback. Use `server/lib/dates.ts` and `AT TIME ZONE` in SQL. Never use `toISOString().split("T")[0]` for a user-facing date. `pg` is configured to return DATE columns as strings.
- **AI output is untrusted input.** Validate it with Zod and sanitise it (clamp durations, drop unknown ids and out-of-range dates) before writing. Retry only on `AiError.retryable`.
- Rate-limit anything expensive with `RateLimiter` (in-memory, single-instance; best effort on Vercel).
- Practice time is written to `learning_sessions` with a `source` (`manual`, `task`, `translation`, `typing`). Translations log once when completed; typing upserts one "Typing practice" row per local day.
- Code must run both as a long-lived server and as a Vercel Function: no work at import time beyond config, no reliance on in-process timers, and keep `pg` pools small (`server/db/pool.ts` already does this on Vercel).

### Auth model
- `sessions.id` = SHA-256 of the cookie token. The cookie is `si_session`: HttpOnly, SameSite=Lax, and Secure in production. Sessions last 30 days with sliding renewal.
- Google login never auto-merges into an existing email account. Password sign-ups aren't email-verified, so auto-merging would allow account takeover. Users link Google from Settings (`/api/auth/google?mode=link`).
- CSRF: Hono `csrf()` checks Origin on form-type requests. JSON endpoints rely on SameSite cookies plus the lack of CORS. Don't enable CORS with credentials.

### Web
- Data access only through hooks in `src/hooks/api.ts` (React Query). Mutations call `refreshAll(qc)` to invalidate app data. Errors toast automatically unless `meta: { silent: true }`.
- Don't seed form state from query data in an effect. Mount the form once the data exists and pass it as `initial` (see `CareerGoalForm`, `ProfileForm`).
- Tailwind 4: the important modifier is a suffix (`text-sm!`), and classes must be static strings (no `` `${color}/15` ``).
- Imports: `react-router` (not `-dom`), `motion/react`, `radix-ui` namespaces (`import { Select as SelectPrimitive } from "radix-ui"`).
- The landing page is server-rendered at build time and hydrated, so it must render the same on server and client. Browser-only things (WebGL, `window`, `localStorage`) go in effects or behind `useSyncExternalStore`, as `HeroScene` does. Its above-the-fold entrance uses CSS (`animate-in …`), not Motion `initial`, so the static HTML is visible before JS loads.
- Keep the CSP intact: no inline scripts, no third-party origins, no `data:` fonts (Vite is told not to inline them).

### Design language
"Ink & highlighter": a near-black ink background, warm off-white text, a soft **lavender** primary, and a **lime highlighter** accent. It should look like a well-kept notebook, not a generic AI template.
- **Maintainer's direction (keep to it):**
  - Clean, modern and sleek, with smooth motion.
  - Avoid the stock "AI product" look: no purple-to-pink gradients, no neon glows, no serif-italic accents, no overused fonts.
  - Buttons and cards are rectangles with slightly rounded corners, not pills or bubbles.
- **Type:**
  - **IBM Plex Sans** (variable) for UI and headings.
  - **JetBrains Mono** for code, numbers, labels and the `eyebrow` utility, with ligatures off so `=>` looks like the keys you type.
  - Both are self-hosted via `@fontsource-variable`.
- **Radii** are deliberately small: `--radius` tokens run from 2 to 8 px. Use `rounded-md` for controls and `rounded-lg` for cards. Don't use `rounded-full` except for avatars, dots and switches.
- **Accent word:** mark at most one word or phrase per heading with the `highlight` utility (a highlighter-pen stroke). `PageHeader`'s `accent` prop does this.
- **Background:** dotted-notebook paper (`dot-grid`) plus `components/Backdrop.tsx`. A canvas there lights up small clusters of dots that flicker on and off (lavender, sometimes lime). It pauses in hidden tabs and stays still with `prefers-reduced-motion`.
- **Daily check-in** is a dialog (`MoodCheckinDialog`), not an inline card. It opens once a day on the dashboard unless already logged or snoozed ("Later"), and from the "Daily check-in" button.
- **Landing page (`/`):**
  - Content: SEO-friendly copy describing every feature, the hero's three.js skill constellation (lazy, paused off-screen, reduced-motion aware), scroll-linked graphics, live demos of each feature, FAQ, and JSON-LD.
  - Behaviour: everything leads to **Get started → `/auth?mode=signup`**. Signed-in visitors see "Open dashboard".
- Tokens live in `src/index.css` (`:root` + `@theme inline`). Use them (`text-primary`, `bg-card`, `text-brand`, `bg-brand`, `bg-accent`) instead of raw colours. Buttons have a lime `accent` variant for the main call to action.
- The app is dark-only.

## Adding an API endpoint (checklist)
1. Add or extend DTOs in `shared/types.ts`.
2. Add a route in `server/routes/<resource>.ts`, validate with Zod, scope by `userIdOf(c)`, and mount it in `server/app.ts` if it's a new router.
3. Schema change → new `server/db/migrations/NNNN_description.sql`. Never edit an applied migration.
4. Add a hook in `src/hooks/api.ts`.
5. Add tests for any non-trivial logic (`server/**/*.test.ts` or `src/**/*.test.tsx`).

## Gotchas
- The working copy may sit on an NTFS drive, where git reports mode changes on every file. Use `git -c core.fileMode=false status`.
- Gemini model ids get retired (1.5 and 2.0 Flash are gone). If AI calls 404, update `GEMINI_MODEL`.
- `/` is static HTML in production. Every other route is served `app.html` (the empty shell), which mounts with `createRoot`. Don't assume `#root` is empty.
- On Vercel, migrations run during the build (`DATABASE_URL_UNPOOLED` if set, else `DATABASE_URL`), not at function start.
- Commits: authored by the maintainer only. **Do not add `Co-Authored-By` trailers or any AI-attribution lines** to commits or PR descriptions.

---

## Practice features
the following features-1 , 2 should be implemented once the necessary migrations and optimizations and enhancements are done 
The features should should on the left and the metrics coming from the features should be shown in dashboard 

once the features are ready, deploy the project in vercel 

Source notes from the maintainer (authoritative; this section summarises them): [`feature_plan.md`](feature_plan.md), [`Feature-1_TranslatingSkill`](Feature-1_TranslatingSkill), [`Feature-2_writingSkill`](Feature-2_writingSkill).

**Status:** both features are implemented (v1), shown in the sidebar under **Practice**, and reported on the dashboard. The open questions were settled with the defaults listed under each feature's **v1 decisions**; the maintainer can override them. Deployed on Vercel at **https://skill-issue-omega.vercel.app** (project `nsu-232/skill-issue`, Neon database `skill-issue-db` in iad1).

**Deploying:** the Vercel project is connected to `Mafia-1911/skill-issue-V2`, so every push to `main` makes a production deploy, and migrations run in that build. Other branches get preview deploys that share the same database. Don't push untested migrations to any branch.

**Shared requirements** (from `feature_plan.md`):
- Each feature gets its own entry in the left sidebar (and the mobile bottom nav).
- Each feature's metrics appear on the Dashboard.
- Practice time should count as learning sessions, so it feeds hours, streak and skill-goal progress.

### Feature 1: Translation trainer (`/translate`)

**For:** anyone learning to read and write a modern language. Designed with **French** in mind, but language-agnostic. No input length limits for now; a premium tier may add free-tier limits later.

**Workflow**
1. **Input:**
   - Box 1: the source text (e.g. English), any length.
   - Box 2: the reference ("accurate") translation. The user pastes it, or clicks **Generate translation** and picks a provider: Google Translate, DeepL, ChatGPT, Claude or Gemini.
2. **Start:** the source is split into sentences at full stops. For each sentence the user types their own translation into an input; finished sentences accumulate above it so both are visible. **Continue** moves to the next sentence. Alternatively the user can type the whole translation as one paragraph. Both modes are allowed. **Finish** appears when the last sentence is done.
3. **Review / comparison:** a three-column view showing original · user translation · reference translation. Every column is editable, so the user can correct their version against the reference. Review goes one sentence at a time (Continue → next) until the whole text is done, then **Save**.
4. **Notes:** while comparing a sentence, a notes field captures phrasal and vocabulary notes. Notes from all sentences merge and export as one `.txt` or `.md` file.
5. **Floating accent keyboard** above every input (é è ê ë à â ç î ï ô û ù ü œ æ « »).

The guiding idea is a *loss function*: seeing your sentence directly above the correct one shows how far off you are, and correcting it closes the gap.

**Implementation:**
- **Tables:** `translation_sessions` and `translation_segments` (migration `0002_practice.sql`).
- **API:** `server/routes/translations.ts`. Attempts lock once review starts (409). Scores are recomputed on save. Completing a session logs a learning session.
- **Providers:** `server/ai/translate.ts`.
- **Pages:** `TranslateNew.tsx` (input), `TranslateSession.tsx` (translate, review and summary steps), `Translate.tsx` (list and stats).
- **Shared UI:** `AccentKeyboard.tsx` and `LossView.tsx`.

**Suggested enhancements** (✅ = shipped in v1):
- ✅ **Visual "loss":** a word-level diff between attempt and reference, plus a per-sentence similarity score and an overall score per session. The score trend over time is the headline dashboard metric.
- **AI error explanations:** for each sentence, a short explanation of *why* it differs, tagged by error type (gender/agreement, tense, preposition, word order, vocabulary, accents). The dashboard shows the user's most common error types.
- **Notes → flashcards:** turn saved vocab and phrase notes into spaced-repetition cards (SM-2), with reviews appearing as tasks in the weekly plan.
- **Mistake-driven drills:** cloze (fill-the-blank) exercises generated from the user's past mistakes, and a reverse direction (FR → EN).
- ✅ **Listen:** text-to-speech of the reference sentence (Web Speech API, `fr-FR`) for listening and shadowing.
- **Accent shortcuts:** keyboard shortcuts in addition to the floating keyboard (e.g. hold `e` → é/è/ê, or `Alt` combos).
- **Difficulty estimate:** a CEFR level (A1–C2) for the source text, so progress can be tracked by level.

**Dashboard metrics:** sentences translated, average similarity score (trend), top error types, notes and flashcards due.

**v1 decisions:**
- **Providers:** all five ship. Keys are server-side env vars (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `DEEPL_API_KEY`, `GOOGLE_TRANSLATE_API_KEY`). A provider without a key shows as unavailable. Generation is rate-limited to 30 per user per hour and capped at 100k characters.
- **Sentence splitting:**
  - Splits at `.`, `!`, `?` and `…`, and at paragraph breaks.
  - Doesn't split after titles and short abbreviations (*M.*, *Mme*, *Dr.*, *cf.*, *vol.*), initials, dotted forms like *e.g.*, or decimals. *etc.* is left alone because it often ends a sentence, and handles French spacing before punctuation and guillemets.
  - A reference with a different sentence count is padded or merged so the review still lines up.
- **Reference:** optional. Without one, the review shows no score and the user compares against nothing, or adds a reference while reviewing.
- **Re-opening:** saved sessions can be re-opened. Completed ones open on the summary, with "Review again" to edit finals and notes.
- **Dashboard metrics shipped:** sessions completed, sentences, notes, and the average score with a trend sparkline.

### Feature 2: Typing / shadowing trainer (`/typing`)

**For:** improving typing speed and accuracy while *shadowing* material the user wants to master, such as vocabulary, sentences, or blocks of code (HTML, CSS, JavaScript, React…). Its mechanics are inspired by Monkeytype. **Use Skill Issue's own visual design; don't copy Monkeytype's branding or themes.**

**Workflow**
1. **Input screen:** the user enters or pastes the text to shadow (or uploads a `.txt` file), then clicks Save.
2. **Typing screen:** the text is shown with a smooth caret moving through it.
   - Wrong characters are marked as wrong.
   - Backspace moves the caret back.
   - Optional timer.
3. **Results:** WPM, accuracy, the keys mistyped most often, and other stats.
4. **Vocab mode:** e.g. a GRE list shown as word → meaning → 3 example sentences, which the user shadows by typing. French word lists work the same way.
5. **Resume:** if the text came from a file, progress is saved per text, and the user picks up where they left off after logging back in.
6. **Code mode:** syntax-coloured text, with key colours that differ by token type.

**Implementation:**
- **Tables:** `typing_texts` and `typing_runs`.
- **API:** `server/routes/typing.ts`. `POST /runs` saves the run and the text's progress, and upserts the day's learning session.
- **Engine:** `src/lib/typing.ts`, pure functions with tests.
- **Pages:**
  - `Typing.tsx`: library, stats, and the "New text" dialog with file upload and samples.
  - `TypingPractice.tsx`: trainer, caret, results.
- **Code mode:** auto-types leading indentation. Colours come from the small tokenizer in `src/lib/highlight.ts`, with no Shiki dependency.

**Suggested enhancements** (✅ = shipped in v1):
- **Error heatmap and drills:** a per-key heatmap drawn on a keyboard diagram, plus a "weak keys" drill generated from the user's most-missed keys and words.
- ✅ (partly) **More stats:** raw vs net WPM and a WPM-over-time sparkline per run ship; consistency doesn't yet.
- **Code-friendly typing:** auto-skip leading indentation, enter-to-newline, smart bracket handling, and a lightweight highlighter (e.g. Shiki) for colours.
- **Vocab imports:** CSV/TXT import (`word | meaning | sentence…`), shared with Feature 1's flashcards so a word missed in translation shows up in typing practice.
- ✅ **French input:** the same accent keyboard and shortcuts as Feature 1.

**Dashboard metrics:** WPM and accuracy trends, minutes practised (also logged as learning sessions), top mistyped keys.

**v1 decisions:**
- **GRE lists:** none is bundled, because of licensing. Users paste or upload their own (`word | meaning | sentence | sentence | sentence`, tab-separated, or blank-line-separated blocks). A small original starter set ships as a sample, alongside French verbs, a React hook and a CSS snippet.
- **Learning sessions:** typing time counts, merged into one "Typing practice" session per day, so it feeds hours and streak. Typing texts aren't linked to skill goals yet; translations can be.
- **Timer:** off (run to the end of the chunk) or 15/30/60/120 s. The choice is remembered per browser.
- **Resume:** progress is saved for every text, not only uploaded files.
- **Dashboard metrics shipped:** runs, minutes, best and average WPM, average accuracy, a WPM trend sparkline, and the top missed keys.

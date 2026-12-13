-- Skill Issue: initial schema (replaces the Supabase-managed auth.users + RLS setup).
-- Authorization is enforced in the API layer: every query is scoped by user_id.

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ── Identity ────────────────────────────────────────────────────────────────

CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL,
  email_verified  BOOLEAN NOT NULL DEFAULT false,
  password_hash   TEXT,                       -- null for Google-only accounts
  avatar_url      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Federated identities (Google today; other OIDC providers fit the same shape).
CREATE TABLE oauth_accounts (
  provider          TEXT NOT NULL,
  provider_user_id  TEXT NOT NULL,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_user_id),
  UNIQUE (user_id, provider)
);

-- Server-side sessions. `id` is the SHA-256 of the cookie token, so a leaked
-- database dump cannot be replayed as a cookie.
CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_agent  TEXT,
  ip          TEXT
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

-- ── App data ────────────────────────────────────────────────────────────────

CREATE TABLE profiles (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  full_name                 TEXT NOT NULL DEFAULT '',
  career_goal               TEXT,
  available_hours_per_week  NUMERIC NOT NULL DEFAULT 10
                            CHECK (available_hours_per_week > 0 AND available_hours_per_week <= 80),
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE skill_goals (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT,
  priority     INTEGER NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
  progress     NUMERIC NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX skill_goals_user_idx ON skill_goals (user_id, priority);
CREATE TRIGGER skill_goals_updated_at BEFORE UPDATE ON skill_goals FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Planned/completed hours are derived from daily_tasks at read time, so they
-- can never drift out of sync with the tasks themselves.
CREATE TABLE weekly_plans (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start  DATE NOT NULL,
  week_end    DATE NOT NULL,
  summary     TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start)
);

CREATE TABLE daily_tasks (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekly_plan_id              UUID REFERENCES weekly_plans(id) ON DELETE CASCADE,
  skill_goal_id               UUID REFERENCES skill_goals(id) ON DELETE SET NULL,
  title                       TEXT NOT NULL,
  description                 TEXT,
  scheduled_date              DATE NOT NULL,
  scheduled_duration_minutes  INTEGER NOT NULL DEFAULT 30 CHECK (scheduled_duration_minutes > 0),
  status                      TEXT NOT NULL DEFAULT 'pending'
                              CHECK (status IN ('pending', 'completed', 'missed', 'rescheduled')),
  completed_at                TIMESTAMPTZ,
  rescheduled_to              DATE,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX daily_tasks_user_date_idx ON daily_tasks (user_id, scheduled_date);

CREATE TABLE learning_sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id           UUID REFERENCES daily_tasks(id) ON DELETE SET NULL,
  skill_goal_id     UUID REFERENCES skill_goals(id) ON DELETE SET NULL,
  title             TEXT NOT NULL,
  duration_minutes  INTEGER NOT NULL CHECK (duration_minutes > 0),
  notes             TEXT,
  logged_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX learning_sessions_user_logged_idx ON learning_sessions (user_id, logged_at DESC);

CREATE TABLE mood_checkins (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood_score    INTEGER NOT NULL CHECK (mood_score BETWEEN 1 AND 5),
  energy_level  INTEGER NOT NULL CHECK (energy_level BETWEEN 1 AND 5),
  stress_level  INTEGER NOT NULL CHECK (stress_level BETWEEN 1 AND 5),
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX mood_checkins_user_created_idx ON mood_checkins (user_id, created_at DESC);

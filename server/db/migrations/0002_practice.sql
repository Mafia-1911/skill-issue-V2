-- Practice features: the translation trainer and the typing trainer.

-- Where a learning session came from. Practice time is logged as sessions so it
-- counts toward hours, streak and skill-goal progress.
ALTER TABLE learning_sessions
  ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'task', 'translation', 'typing'));
UPDATE learning_sessions SET source = 'task' WHERE task_id IS NOT NULL;
CREATE INDEX learning_sessions_source_idx ON learning_sessions (user_id, source, logged_at DESC);

-- ── Translation trainer ─────────────────────────────────────────────────────

CREATE TABLE translation_sessions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_goal_id        UUID REFERENCES skill_goals(id) ON DELETE SET NULL,
  learning_session_id  UUID REFERENCES learning_sessions(id) ON DELETE SET NULL,
  title                TEXT NOT NULL,
  source_lang          TEXT NOT NULL,
  target_lang          TEXT NOT NULL,
  provider             TEXT,
  status               TEXT NOT NULL DEFAULT 'translating' CHECK (status IN ('translating', 'reviewing', 'completed')),
  score                NUMERIC CHECK (score BETWEEN 0 AND 100),
  active_seconds       INTEGER NOT NULL DEFAULT 0 CHECK (active_seconds >= 0),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at         TIMESTAMPTZ
);
CREATE INDEX translation_sessions_user_idx ON translation_sessions (user_id, updated_at DESC);
CREATE TRIGGER translation_sessions_updated_at BEFORE UPDATE ON translation_sessions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Segments carry no user_id: every query reaches them through a session owned by the user.
CREATE TABLE translation_segments (
  session_id  UUID NOT NULL REFERENCES translation_sessions(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL CHECK (position >= 0),
  source      TEXT NOT NULL,
  reference   TEXT NOT NULL DEFAULT '',
  attempt     TEXT NOT NULL DEFAULT '',
  final       TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  score       NUMERIC CHECK (score BETWEEN 0 AND 100),
  attempted   BOOLEAN NOT NULL DEFAULT false,
  reviewed    BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (session_id, position)
);

-- ── Typing trainer ──────────────────────────────────────────────────────────

CREATE TABLE typing_texts (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  kind               TEXT NOT NULL CHECK (kind IN ('text', 'vocab', 'code')),
  language           TEXT NOT NULL,
  origin             TEXT NOT NULL DEFAULT 'paste' CHECK (origin IN ('paste', 'file', 'sample')),
  content            TEXT NOT NULL,
  length             INTEGER NOT NULL CHECK (length > 0),
  progress           INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_practiced_at  TIMESTAMPTZ
);
CREATE INDEX typing_texts_user_idx ON typing_texts (user_id, updated_at DESC);
CREATE TRIGGER typing_texts_updated_at BEFORE UPDATE ON typing_texts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE typing_runs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text_id           UUID REFERENCES typing_texts(id) ON DELETE SET NULL,
  start_offset      INTEGER NOT NULL CHECK (start_offset >= 0),
  end_offset        INTEGER NOT NULL CHECK (end_offset >= start_offset),
  duration_seconds  NUMERIC NOT NULL CHECK (duration_seconds > 0),
  time_limit        INTEGER CHECK (time_limit > 0),
  typed_chars       INTEGER NOT NULL CHECK (typed_chars >= 0),
  correct_chars     INTEGER NOT NULL CHECK (correct_chars >= 0),
  error_count       INTEGER NOT NULL CHECK (error_count >= 0),
  wpm               NUMERIC NOT NULL CHECK (wpm >= 0),
  raw_wpm           NUMERIC NOT NULL CHECK (raw_wpm >= 0),
  accuracy          NUMERIC NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
  key_errors        JSONB NOT NULL DEFAULT '{}',
  wpm_series        JSONB NOT NULL DEFAULT '[]',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX typing_runs_user_idx ON typing_runs (user_id, created_at DESC);
CREATE INDEX typing_runs_text_idx ON typing_runs (text_id, created_at DESC);

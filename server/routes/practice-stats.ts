// Aggregates for the practice features, shown on the Dashboard and the trainers' pages.

import type { TranslationStats, TypingStats } from "../../shared/types.ts";
import { query, queryOne } from "../db/pool.ts";

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export async function loadTranslationStats(userId: string, tz: string): Promise<TranslationStats> {
  const [sessions, segments, trend] = await Promise.all([
    queryOne<{ completed: number; inProgress: number; averageScore: number | null }>(
      `SELECT COUNT(*) FILTER (WHERE status = 'completed') AS completed,
              COUNT(*) FILTER (WHERE status <> 'completed') AS "inProgress",
              ROUND(AVG(score) FILTER (WHERE status = 'completed')) AS "averageScore"
         FROM translation_sessions WHERE user_id = $1`,
      [userId],
    ),
    queryOne<{ sentences: number; notes: number }>(
      `SELECT COUNT(*) FILTER (WHERE x.attempted) AS sentences, COUNT(*) FILTER (WHERE x.notes <> '') AS notes
         FROM translation_segments x JOIN translation_sessions s ON s.id = x.session_id
        WHERE s.user_id = $1`,
      [userId],
    ),
    query<{ date: string; score: number }>(
      `SELECT (completed_at AT TIME ZONE $2)::date AS date, ROUND(score) AS score
         FROM translation_sessions
        WHERE user_id = $1 AND status = 'completed' AND score IS NOT NULL
        ORDER BY completed_at DESC LIMIT 12`,
      [userId, tz],
    ),
  ]);
  return {
    completed: sessions?.completed ?? 0,
    inProgress: sessions?.inProgress ?? 0,
    averageScore: sessions?.averageScore ?? null,
    sentences: segments?.sentences ?? 0,
    notes: segments?.notes ?? 0,
    trend: trend.reverse(),
  };
}

export async function loadTypingStats(userId: string, tz: string): Promise<TypingStats> {
  const [totals, recent, keys] = await Promise.all([
    queryOne<{ runs: number; seconds: number; bestWpm: number | null }>(
      `SELECT COUNT(*) AS runs, COALESCE(SUM(duration_seconds), 0) AS seconds, MAX(wpm) AS "bestWpm"
         FROM typing_runs WHERE user_id = $1`,
      [userId],
    ),
    query<{ date: string; wpm: number; accuracy: number }>(
      `SELECT (created_at AT TIME ZONE $2)::date AS date, wpm, accuracy
         FROM typing_runs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [userId, tz],
    ),
    // Most-missed keys over the last 50 runs.
    query<{ key: string; count: number }>(
      `SELECT e.key, SUM(e.value::int) AS count
         FROM (SELECT key_errors FROM typing_runs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50) r,
              jsonb_each_text(r.key_errors) AS e
        GROUP BY e.key ORDER BY count DESC, e.key LIMIT 6`,
      [userId],
    ),
  ]);
  const avgWpm = mean(recent.map((r) => r.wpm));
  const avgAcc = mean(recent.map((r) => r.accuracy));
  return {
    runs: totals?.runs ?? 0,
    minutes: Math.round((totals?.seconds ?? 0) / 60),
    bestWpm: totals?.bestWpm == null ? null : round1(totals.bestWpm),
    averageWpm: avgWpm == null ? null : round1(avgWpm),
    averageAccuracy: avgAcc == null ? null : round1(avgAcc),
    trend: recent.reverse().map((r) => ({ date: r.date, wpm: round1(r.wpm), accuracy: round1(r.accuracy) })),
    topMissedKeys: keys,
  };
}

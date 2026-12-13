import { Hono } from "hono";
import type { DashboardData, LearningSession } from "../../shared/types.ts";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { query, queryOne } from "../db/pool.ts";
import { addDays, localDate, weekOf } from "../lib/dates.ts";
import { loadBurnout, loadProfile, loadTasks, SESSION_COLUMNS } from "./loaders.ts";
import { loadTranslationStats, loadTypingStats } from "./practice-stats.ts";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Consecutive days with at least one session, ending today (or yesterday, if nothing is logged yet today). */
export function computeStreak(daysDesc: string[], today: string): number {
  const days = new Set(daysDesc);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

// One round-trip for the whole dashboard. This replaces five separate client
// queries, a random-number "weekly activity" chart, a hard-coded streak of 0
// and a "total hours" that only summed the last 5 sessions.
export const dashboardRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const userId = userIdOf(c);
  const tz = c.get("tz");
  const today = localDate(tz);
  const { weekStart, dates } = weekOf(today);

  const [profile, activeGoals, totals, sessionDays, weekRows, todayTasks, recentSessions, burnout, translation, typing] = await Promise.all([
    loadProfile(userId),
    queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM skill_goals WHERE user_id = $1 AND status = 'active'", [userId]),
    queryOne<{ minutes: number }>(
      "SELECT COALESCE(SUM(duration_minutes), 0) AS minutes FROM learning_sessions WHERE user_id = $1",
      [userId],
    ),
    query<{ day: string }>(
      `SELECT DISTINCT (logged_at AT TIME ZONE $2)::date AS day FROM learning_sessions
        WHERE user_id = $1 AND logged_at > now() - interval '400 days' ORDER BY day DESC`,
      [userId, tz],
    ),
    query<{ day: string; minutes: number }>(
      `SELECT (logged_at AT TIME ZONE $2)::date AS day, SUM(duration_minutes) AS minutes
         FROM learning_sessions
        WHERE user_id = $1
          AND logged_at >= ($3::date)::timestamp AT TIME ZONE $2
          AND logged_at <  ($3::date + 7)::timestamp AT TIME ZONE $2
        GROUP BY day`,
      [userId, tz, weekStart],
    ),
    loadTasks(userId, today, today),
    query<LearningSession>(
      `SELECT ${SESSION_COLUMNS} FROM learning_sessions s LEFT JOIN skill_goals g ON g.id = s.skill_goal_id
        WHERE s.user_id = $1 ORDER BY s.logged_at DESC LIMIT 5`,
      [userId],
    ),
    loadBurnout(userId, tz),
    loadTranslationStats(userId, tz),
    loadTypingStats(userId, tz),
  ]);

  const minutesByDay = new Map(weekRows.map((r) => [r.day, r.minutes]));
  const visibleTasks = todayTasks.filter((t) => t.status !== "rescheduled");

  const data: DashboardData = {
    profile,
    stats: {
      activeGoals: activeGoals?.n ?? 0,
      todayCompleted: visibleTasks.filter((t) => t.status === "completed").length,
      todayTotal: visibleTasks.length,
      totalHours: Math.round(((totals?.minutes ?? 0) / 60) * 10) / 10,
      streak: computeStreak(
        sessionDays.map((r) => r.day),
        today,
      ),
    },
    week: dates.map((date, i) => ({
      date,
      label: DAY_LABELS[i],
      hours: Math.round(((minutesByDay.get(date) ?? 0) / 60) * 10) / 10,
    })),
    todayTasks: visibleTasks,
    recentSessions,
    burnout,
    practice: { translation, typing },
  };
  return c.json(data);
});

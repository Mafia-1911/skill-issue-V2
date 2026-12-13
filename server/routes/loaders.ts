import type { BurnoutSummary, DailyTask, MoodCheckin, Profile, SkillGoal, WeekView, WeeklyPlan } from "../../shared/types.ts";
import { query, queryOne, type Queryable, pool } from "../db/pool.ts";
import { burnoutLevel, burnoutScore, moodTrend } from "../lib/burnout.ts";
import { localDate, weekOf } from "../lib/dates.ts";

// Column lists that map snake_case rows onto the camelCase API types.
export const GOAL_COLUMNS = `id, title, description, priority, progress, status, created_at AS "createdAt"`;

export const SESSION_COLUMNS = `s.id, s.source, s.title, s.duration_minutes AS "durationMinutes", s.notes, s.logged_at AS "loggedAt",
  s.task_id AS "taskId", s.skill_goal_id AS "skillGoalId", g.title AS "skillGoalTitle"`;

export const TASK_COLUMNS = `t.id, t.weekly_plan_id AS "weeklyPlanId", t.skill_goal_id AS "skillGoalId", g.title AS "skillGoalTitle",
  t.title, t.description, t.scheduled_date AS "scheduledDate", t.scheduled_duration_minutes AS "durationMinutes",
  t.status, t.completed_at AS "completedAt", t.rescheduled_to AS "rescheduledTo"`;

export async function loadProfile(userId: string, db: Queryable = pool): Promise<Profile> {
  const row = await queryOne<Profile>(
    `SELECT full_name AS "fullName", career_goal AS "careerGoal", available_hours_per_week AS "availableHoursPerWeek"
       FROM profiles WHERE user_id = $1`,
    [userId],
    db,
  );
  // Every user gets a profile at sign-up; this is a defensive fallback.
  return row ?? { fullName: "", careerGoal: null, availableHoursPerWeek: 10 };
}

export async function loadActiveGoals(userId: string): Promise<SkillGoal[]> {
  return query<SkillGoal>(
    `SELECT ${GOAL_COLUMNS} FROM skill_goals WHERE user_id = $1 AND status = 'active' ORDER BY priority, created_at`,
    [userId],
  );
}

/** Check-ins from the last 7 days (newest first) plus the derived burnout numbers. */
export async function loadBurnout(userId: string, tz: string): Promise<BurnoutSummary> {
  const rows = await query<MoodCheckin & { isToday: boolean }>(
    `SELECT id, mood_score AS mood, energy_level AS energy, stress_level AS stress, note, created_at AS "createdAt",
            (created_at AT TIME ZONE $2)::date = $3::date AS "isToday"
       FROM mood_checkins
      WHERE user_id = $1 AND created_at >= now() - interval '7 days'
      ORDER BY created_at DESC`,
    [userId, tz, localDate(tz)],
  );
  const score = burnoutScore(rows);
  let latest: MoodCheckin | null = null;
  if (rows[0]) {
    const { isToday: _, ...checkin } = rows[0];
    latest = checkin;
  }
  return {
    score,
    level: burnoutLevel(score),
    trend: moodTrend(rows),
    latest,
    checkedInToday: rows.some((r) => r.isToday),
  };
}

export async function loadTasks(userId: string, from: string, to: string): Promise<DailyTask[]> {
  return query<DailyTask>(
    `SELECT ${TASK_COLUMNS}
       FROM daily_tasks t LEFT JOIN skill_goals g ON g.id = t.skill_goal_id
      WHERE t.user_id = $1 AND t.scheduled_date BETWEEN $2 AND $3
      ORDER BY t.scheduled_date, t.created_at`,
    [userId, from, to],
  );
}

/** The Monday–Sunday week containing "today" in the user's time zone. */
export async function loadWeekView(userId: string, tz: string): Promise<WeekView> {
  const today = localDate(tz);
  const { weekStart, weekEnd } = weekOf(today);
  const [plan, tasks] = await Promise.all([
    queryOne<WeeklyPlan>(
      `SELECT p.id, p.week_start AS "weekStart", p.week_end AS "weekEnd", p.summary,
              ROUND(COALESCE(SUM(t.scheduled_duration_minutes) FILTER (WHERE t.status <> 'rescheduled'), 0) / 60.0, 1) AS "plannedHours",
              ROUND(COALESCE(SUM(t.scheduled_duration_minutes) FILTER (WHERE t.status = 'completed'), 0) / 60.0, 1) AS "completedHours"
         FROM weekly_plans p LEFT JOIN daily_tasks t ON t.weekly_plan_id = p.id
        WHERE p.user_id = $1 AND p.week_start = $2
        GROUP BY p.id`,
      [userId, weekStart],
    ),
    loadTasks(userId, weekStart, weekEnd),
  ]);
  return { today, weekStart, weekEnd, plan, tasks };
}

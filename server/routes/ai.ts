// Replaces the Supabase edge function `ai-planner`. Differences that matter:
//  • requires a signed-in user (the edge function had verify_jwt = false, so
//    anyone on the internet could spend the Gemini quota) and is rate-limited;
//  • loads the user's data and writes the results itself, in one transaction,
//    instead of the browser inserting rows one-by-one afterwards;
//  • plans only the remaining days of the user's week, in their time zone.
import { Hono } from "hono";
import { z } from "zod";
import type { SkillGoal } from "../../shared/types.ts";
import { generateSkillBreakdown, generateWeeklyPlan, type Wellbeing } from "../ai/planner.ts";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { query, queryOne, transaction } from "../db/pool.ts";
import { LOAD_FACTOR } from "../lib/burnout.ts";
import { isWeekend, localDate, weekOf } from "../lib/dates.ts";
import { httpError, parseBody } from "../lib/http.ts";
import { rateLimit, RateLimiter } from "../lib/rate-limit.ts";
import { GOAL_COLUMNS, loadActiveGoals, loadBurnout, loadProfile, loadWeekView } from "./loaders.ts";
import { hoursPerWeek } from "./profile.ts";

const aiLimiter = new RateLimiter({ windowMs: 60 * 60_000, max: 20 });

const breakdownSchema = z.object({
  careerGoal: z.string().trim().min(3, "Describe your career goal first").max(500),
  availableHoursPerWeek: hoursPerWeek,
});

/** Minutes to schedule for the rest of this week, scaled down when burnout is elevated. */
export function targetMinutes(hoursPerWeek: number, remainingDates: string[], load: number): number {
  const weekdaysLeft = remainingDates.filter((d) => !isWeekend(d)).length;
  const share = weekdaysLeft > 0 ? weekdaysLeft / 5 : remainingDates.length / 7;
  const minutes = hoursPerWeek * 60 * load * Math.min(1, share);
  return Math.max(30, Math.round(minutes / 15) * 15);
}

export const aiRoutes = new Hono<AppEnv>()
  .use(rateLimit(aiLimiter, (c) => `ai:${c.get("userId")}`, "AI request limit reached (20 per hour). Try again later."))

  .post("/skill-breakdown", async (c) => {
    const userId = userIdOf(c);
    const body = await parseBody(c, breakdownSchema);

    // Persist the goal too: before, "AI Breakdown" without "Save Goal" left the
    // profile empty, and generating a weekly plan then failed with "set up first".
    await query("UPDATE profiles SET career_goal = $2, available_hours_per_week = $3 WHERE user_id = $1", [
      userId,
      body.careerGoal,
      body.availableHoursPerWeek,
    ]);
    const existing = await query<{ title: string }>("SELECT title FROM skill_goals WHERE user_id = $1", [userId]);

    const skills = await generateSkillBreakdown({
      careerGoal: body.careerGoal,
      availableHours: body.availableHoursPerWeek,
      existingTitles: existing.map((g) => g.title),
    });

    const created =
      skills.length === 0
        ? []
        : await query<SkillGoal>(
            `INSERT INTO skill_goals (user_id, title, description, priority)
             SELECT $1, s.title, s.description, s.priority
               FROM unnest($2::text[], $3::text[], $4::int[]) AS s(title, description, priority)
             RETURNING ${GOAL_COLUMNS}`,
            [userId, skills.map((s) => s.title), skills.map((s) => s.description), skills.map((s) => s.priority)],
          );
    return c.json({ created });
  })

  .post("/weekly-plan", async (c) => {
    const userId = userIdOf(c);
    const tz = c.get("tz");
    const today = localDate(tz);
    const { weekStart, weekEnd, dates } = weekOf(today);
    const remaining = dates.filter((d) => d >= today);

    const [profile, goals, burnout] = await Promise.all([
      loadProfile(userId),
      loadActiveGoals(userId),
      loadBurnout(userId, tz),
    ]);
    if (!profile.careerGoal) httpError(400, "Set your career goal on the Goals page first.");
    if (goals.length === 0) httpError(400, "Add at least one active skill goal first.");

    const wellbeing: Wellbeing | null =
      burnout.score !== null && burnout.level && burnout.latest
        ? {
            score: burnout.score,
            level: burnout.level,
            trend: burnout.trend,
            mood: burnout.latest.mood,
            energy: burnout.latest.energy,
            stress: burnout.latest.stress,
          }
        : null;

    const plan = await generateWeeklyPlan({
      careerGoal: profile.careerGoal,
      skills: goals.map((g) => ({ id: g.id, title: g.title, priority: g.priority, progress: g.progress })),
      dates: remaining,
      targetMinutes: targetMinutes(profile.availableHoursPerWeek, remaining, LOAD_FACTOR[wellbeing?.level ?? "healthy"]),
      wellbeing,
    });

    await transaction(async (db) => {
      // Regenerating replaces this week's still-pending tasks; completed and
      // rescheduled history is kept.
      await query(
        "DELETE FROM daily_tasks WHERE user_id = $1 AND scheduled_date BETWEEN $2 AND $3 AND status = 'pending'",
        [userId, weekStart, weekEnd],
        db,
      );
      const row = await queryOne<{ id: string }>(
        `INSERT INTO weekly_plans (user_id, week_start, week_end, summary) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, week_start) DO UPDATE SET summary = EXCLUDED.summary
         RETURNING id`,
        [userId, weekStart, weekEnd, plan.summary],
        db,
      );
      const t = plan.tasks;
      await query(
        `INSERT INTO daily_tasks (user_id, weekly_plan_id, skill_goal_id, title, description, scheduled_date, scheduled_duration_minutes)
         SELECT $1, $2, x.goal, x.title, x.description, x.day, x.minutes
           FROM unnest($3::uuid[], $4::text[], $5::text[], $6::date[], $7::int[]) AS x(goal, title, description, day, minutes)`,
        [
          userId,
          row!.id,
          t.map((x) => x.skillGoalId),
          t.map((x) => x.title),
          t.map((x) => x.description),
          t.map((x) => x.date),
          t.map((x) => x.durationMinutes),
        ],
        db,
      );
    });

    return c.json(await loadWeekView(userId, tz));
  });

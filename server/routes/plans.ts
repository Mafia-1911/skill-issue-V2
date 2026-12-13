import { Hono } from "hono";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { query, queryOne, transaction } from "../db/pool.ts";
import { addDays, localDate } from "../lib/dates.ts";
import { httpError, parseId } from "../lib/http.ts";
import { loadWeekView } from "./loaders.ts";
import { PROGRESS_PER_SESSION } from "./sessions.ts";

const RESCHEDULED_PREFIX = "[Rescheduled] ";

async function assertTaskExists(id: string, userId: string): Promise<never> {
  const row = await queryOne<{ status: string }>("SELECT status FROM daily_tasks WHERE id = $1 AND user_id = $2", [
    id,
    userId,
  ]);
  if (!row) httpError(404, "Task not found");
  httpError(409, `This task is already ${row.status}`);
}

export const planRoutes = new Hono<AppEnv>().get("/current", async (c) =>
  c.json(await loadWeekView(userIdOf(c), c.get("tz"))),
);

export const taskRoutes = new Hono<AppEnv>()
  // Mark done → log a learning session → bump the skill's progress. One
  // transaction, and only from "pending", so a double-click can't log twice.
  .post("/:id/complete", async (c) => {
    const id = parseId(c);
    const userId = userIdOf(c);
    const done = await transaction(async (db) => {
      const task = await queryOne<{ title: string; skill_goal_id: string | null; minutes: number }>(
        `UPDATE daily_tasks SET status = 'completed', completed_at = now()
          WHERE id = $1 AND user_id = $2 AND status = 'pending'
          RETURNING title, skill_goal_id, scheduled_duration_minutes AS minutes`,
        [id, userId],
        db,
      );
      if (!task) return false;
      await query(
        `INSERT INTO learning_sessions (user_id, task_id, skill_goal_id, title, duration_minutes, source)
         VALUES ($1, $2, $3, $4, $5, 'task')`,
        [userId, id, task.skill_goal_id, task.title.replace(RESCHEDULED_PREFIX, ""), task.minutes],
        db,
      );
      if (task.skill_goal_id) {
        await query("UPDATE skill_goals SET progress = LEAST(100, progress + $3) WHERE id = $1 AND user_id = $2", [
          task.skill_goal_id,
          userId,
          PROGRESS_PER_SESSION,
        ], db);
      }
      return true;
    });
    if (!done) await assertTaskExists(id, userId);
    return c.body(null, 204);
  })

  // Move a pending task to tomorrow as a slightly lighter version.
  .post("/:id/reschedule", async (c) => {
    const id = parseId(c);
    const userId = userIdOf(c);
    const today = localDate(c.get("tz"));
    const moved = await transaction(async (db) => {
      const task = await queryOne<{
        weekly_plan_id: string | null;
        skill_goal_id: string | null;
        title: string;
        description: string | null;
        scheduled_date: string;
        minutes: number;
      }>(
        `SELECT weekly_plan_id, skill_goal_id, title, description, scheduled_date, scheduled_duration_minutes AS minutes
           FROM daily_tasks WHERE id = $1 AND user_id = $2 AND status = 'pending' FOR UPDATE`,
        [id, userId],
        db,
      );
      if (!task) return null;
      // The day after the later of (scheduled day, today): never move into the past.
      const target = addDays(task.scheduled_date > today ? task.scheduled_date : today, 1);
      await query("UPDATE daily_tasks SET status = 'rescheduled', rescheduled_to = $2 WHERE id = $1", [id, target], db);
      await query(
        `INSERT INTO daily_tasks (user_id, weekly_plan_id, skill_goal_id, title, description, scheduled_date, scheduled_duration_minutes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          userId,
          task.weekly_plan_id,
          task.skill_goal_id,
          task.title.startsWith(RESCHEDULED_PREFIX) ? task.title : RESCHEDULED_PREFIX + task.title,
          task.description,
          target,
          Math.max(15, task.minutes - 10),
        ],
        db,
      );
      return target;
    });
    if (!moved) await assertTaskExists(id, userId);
    return c.json({ rescheduledTo: moved });
  });

import { Hono } from "hono";
import { z } from "zod";
import type { LearningSession } from "../../shared/types.ts";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { query, queryOne, transaction } from "../db/pool.ts";
import { httpError, parseBody, parseId } from "../lib/http.ts";
import { SESSION_COLUMNS } from "./loaders.ts";

/** Progress added to a skill goal for each logged session / completed task. */
export const PROGRESS_PER_SESSION = 5;

const createSchema = z.object({
  title: z.string().trim().min(1, "Say what you studied").max(160),
  durationMinutes: z.coerce.number().int().min(1, "Duration must be at least 1 minute").max(24 * 60),
  notes: z.string().trim().max(2000).nullish(),
  skillGoalId: z.uuid().nullish(),
});

export async function selectSession(id: string, userId: string): Promise<LearningSession | null> {
  return queryOne<LearningSession>(
    `SELECT ${SESSION_COLUMNS} FROM learning_sessions s LEFT JOIN skill_goals g ON g.id = s.skill_goal_id
      WHERE s.id = $1 AND s.user_id = $2`,
    [id, userId],
  );
}

export const sessionRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const limit = Math.min(200, Math.max(1, Number(c.req.query("limit")) || 50));
    const sessions = await query<LearningSession>(
      `SELECT ${SESSION_COLUMNS} FROM learning_sessions s LEFT JOIN skill_goals g ON g.id = s.skill_goal_id
        WHERE s.user_id = $1 ORDER BY s.logged_at DESC LIMIT $2`,
      [userIdOf(c), limit],
    );
    return c.json(sessions);
  })

  .post("/", async (c) => {
    const userId = userIdOf(c);
    const body = await parseBody(c, createSchema);
    const id = await transaction(async (db) => {
      let goalId: string | null = null;
      if (body.skillGoalId) {
        // Bump progress atomically (the old client read-modify-write could lose updates).
        const goal = await queryOne<{ id: string }>(
          "UPDATE skill_goals SET progress = LEAST(100, progress + $3) WHERE id = $1 AND user_id = $2 RETURNING id",
          [body.skillGoalId, userId, PROGRESS_PER_SESSION],
          db,
        );
        if (!goal) httpError(400, "That skill goal does not exist");
        goalId = goal.id;
      }
      const row = await queryOne<{ id: string }>(
        `INSERT INTO learning_sessions (user_id, skill_goal_id, title, duration_minutes, notes)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [userId, goalId, body.title, body.durationMinutes, body.notes || null],
        db,
      );
      return row!.id;
    });
    return c.json(await selectSession(id, userId), 201);
  })

  .delete("/:id", async (c) => {
    const rows = await query("DELETE FROM learning_sessions WHERE id = $1 AND user_id = $2 RETURNING id", [
      parseId(c),
      userIdOf(c),
    ]);
    if (rows.length === 0) httpError(404, "Session not found");
    return c.body(null, 204);
  });

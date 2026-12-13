import { Hono } from "hono";
import { z } from "zod";
import type { SkillGoal } from "../../shared/types.ts";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { query, queryOne } from "../db/pool.ts";
import { httpError, parseBody, parseId } from "../lib/http.ts";
import { GOAL_COLUMNS } from "./loaders.ts";

const createSchema = z.object({
  title: z.string().trim().min(1, "Give the skill a title").max(120),
  description: z.string().trim().max(500).nullish(),
  priority: z.coerce.number().int().min(1).max(5).optional(),
});

const patchSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).nullable(),
    priority: z.coerce.number().int().min(1).max(5),
    status: z.enum(["active", "completed", "paused"]),
  })
  .partial();

export const goalRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const goals = await query<SkillGoal>(
      `SELECT ${GOAL_COLUMNS} FROM skill_goals WHERE user_id = $1
        ORDER BY (status = 'active') DESC, priority, created_at`,
      [userIdOf(c)],
    );
    return c.json(goals);
  })

  .post("/", async (c) => {
    const body = await parseBody(c, createSchema);
    const goal = await queryOne<SkillGoal>(
      `INSERT INTO skill_goals (user_id, title, description, priority) VALUES ($1, $2, $3, $4) RETURNING ${GOAL_COLUMNS}`,
      [userIdOf(c), body.title, body.description || null, body.priority ?? 3],
    );
    return c.json(goal, 201);
  })

  .patch("/:id", async (c) => {
    const id = parseId(c);
    const body = await parseBody(c, patchSchema);
    const entries = Object.entries(body).filter(([, v]) => v !== undefined);
    if (entries.length === 0) httpError(400, "Nothing to update");

    const sets = entries.map(([k], i) => `${k} = $${i + 3}`); // keys are column names here
    // Completing a goal pins its progress at 100%.
    if (body.status === "completed") sets.push("progress = 100");
    const goal = await queryOne<SkillGoal>(
      `UPDATE skill_goals SET ${sets.join(", ")} WHERE id = $1 AND user_id = $2 RETURNING ${GOAL_COLUMNS}`,
      [id, userIdOf(c), ...entries.map(([, v]) => v)],
    );
    if (!goal) httpError(404, "Goal not found");
    return c.json(goal);
  })

  .delete("/:id", async (c) => {
    const rows = await query("DELETE FROM skill_goals WHERE id = $1 AND user_id = $2 RETURNING id", [
      parseId(c),
      userIdOf(c),
    ]);
    if (rows.length === 0) httpError(404, "Goal not found");
    return c.body(null, 204);
  });

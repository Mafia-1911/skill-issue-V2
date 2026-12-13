import { Hono } from "hono";
import { z } from "zod";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { query } from "../db/pool.ts";
import { httpError, parseBody } from "../lib/http.ts";
import { loadProfile } from "./loaders.ts";

export const hoursPerWeek = z.coerce
  .number()
  .min(1, "Study hours must be at least 1")
  .max(80, "Study hours can be at most 80 per week");

const patchSchema = z
  .object({
    fullName: z.string().trim().max(100),
    careerGoal: z.string().trim().max(500).nullable(),
    availableHoursPerWeek: hoursPerWeek,
  })
  .partial();

const COLUMNS = {
  fullName: "full_name",
  careerGoal: "career_goal",
  availableHoursPerWeek: "available_hours_per_week",
} as const;

export const profileRoutes = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await loadProfile(userIdOf(c))))

  .patch("/", async (c) => {
    const userId = userIdOf(c);
    const body = await parseBody(c, patchSchema);
    const entries = Object.entries(body).filter(([, v]) => v !== undefined) as [keyof typeof COLUMNS, unknown][];
    if (entries.length === 0) httpError(400, "Nothing to update");

    const sets = entries.map(([k], i) => `${COLUMNS[k]} = $${i + 2}`);
    const values = entries.map(([k, v]) => (k === "careerGoal" && v === "" ? null : v));
    await query(`UPDATE profiles SET ${sets.join(", ")} WHERE user_id = $1`, [userId, ...values]);
    return c.json(await loadProfile(userId));
  });

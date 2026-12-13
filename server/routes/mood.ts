import { Hono } from "hono";
import { z } from "zod";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { query } from "../db/pool.ts";
import { parseBody } from "../lib/http.ts";
import { loadBurnout } from "./loaders.ts";

const scale = z.coerce.number().int().min(1).max(5);
const checkinSchema = z.object({
  mood: scale,
  energy: scale,
  stress: scale,
  note: z.string().trim().max(500).nullish(),
});

export const moodRoutes = new Hono<AppEnv>()
  .get("/summary", async (c) => c.json(await loadBurnout(userIdOf(c), c.get("tz"))))

  .post("/", async (c) => {
    const userId = userIdOf(c);
    const body = await parseBody(c, checkinSchema);
    await query(
      "INSERT INTO mood_checkins (user_id, mood_score, energy_level, stress_level, note) VALUES ($1, $2, $3, $4, $5)",
      [userId, body.mood, body.energy, body.stress, body.note || null],
    );
    return c.json(await loadBurnout(userId, c.get("tz")), 201);
  });

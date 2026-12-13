import { Hono } from "hono";
import { z } from "zod";
import { CODE_LANGUAGE_CODES, LANGUAGE_CODES } from "../../shared/languages.ts";
import { buildTypingTarget } from "../../shared/typing-target.ts";
import type { TypingRun, TypingText, TypingTextSummary } from "../../shared/types.ts";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { type Queryable, query, queryOne, transaction } from "../db/pool.ts";
import { localDate } from "../lib/dates.ts";
import { httpError, parseBody, parseId } from "../lib/http.ts";
import { loadTypingStats } from "./practice-stats.ts";

/** Largest text the trainer stores (about 100 pages of prose). */
export const MAX_TEXT_CHARS = 500_000;

const SUMMARY_SELECT = `
  SELECT t.id, t.title, t.kind, t.language, t.origin, t.length, t.progress,
         t.created_at AS "createdAt", t.last_practiced_at AS "lastPracticedAt",
         r.runs, r."bestWpm", r."lastWpm"
    FROM typing_texts t
   CROSS JOIN LATERAL (
     SELECT COUNT(*) AS runs, ROUND(MAX(wpm), 1) AS "bestWpm",
            (SELECT ROUND(wpm, 1) FROM typing_runs l WHERE l.text_id = t.id ORDER BY l.created_at DESC LIMIT 1) AS "lastWpm"
       FROM typing_runs x WHERE x.text_id = t.id
   ) r`;

const RUN_COLUMNS = `id, text_id AS "textId", start_offset AS "startOffset", end_offset AS "endOffset",
  duration_seconds AS "durationSeconds", time_limit AS "timeLimit", typed_chars AS "typedChars",
  correct_chars AS "correctChars", error_count AS "errorCount", wpm, raw_wpm AS "rawWpm", accuracy,
  key_errors AS "keyErrors", wpm_series AS "wpmSeries", created_at AS "createdAt"`;

const createSchema = z
  .object({
    title: z.string().trim().min(1, "Give the text a title").max(120),
    kind: z.enum(["text", "vocab", "code"]),
    language: z.string(),
    origin: z.enum(["paste", "file", "sample"]).default("paste"),
    content: z
      .string()
      .min(1, "Paste or upload something to type")
      .max(MAX_TEXT_CHARS, `Texts can be up to ${MAX_TEXT_CHARS.toLocaleString("en")} characters`),
  })
  .superRefine((b, ctx) => {
    const allowed: readonly string[] = b.kind === "code" ? CODE_LANGUAGE_CODES : LANGUAGE_CODES;
    if (!allowed.includes(b.language)) ctx.addIssue({ code: "custom", path: ["language"], message: "Pick a language" });
  });

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  progress: z.number().int().min(0).optional(),
});

const count = z.number().int().min(0).max(1_000_000);
const runSchema = z
  .object({
    textId: z.uuid().nullish(),
    startOffset: count,
    endOffset: count,
    durationSeconds: z.number().positive().max(60 * 60),
    timeLimit: z.number().int().positive().max(600).nullish(),
    typedChars: count,
    correctChars: count,
    errorCount: count,
    wpm: z.number().min(0).max(400),
    rawWpm: z.number().min(0).max(500),
    accuracy: z.number().min(0).max(100),
    keyErrors: z
      .record(z.string().min(1).max(2), z.number().int().min(1).max(100_000))
      .refine((o) => Object.keys(o).length <= 200, "Too many keys"),
    wpmSeries: z.array(z.number().min(0).max(500)).max(1200).default([]),
  })
  .refine((b) => b.endOffset >= b.startOffset, { message: "endOffset is before startOffset", path: ["endOffset"] })
  .refine((b) => b.correctChars <= b.typedChars, { message: "More correct characters than typed", path: ["correctChars"] });

async function loadText(id: string, userId: string, db?: Queryable): Promise<TypingText> {
  const row = await queryOne<TypingText>(
    `${SUMMARY_SELECT.replace("t.progress,", "t.progress, t.content,")} WHERE t.id = $1 AND t.user_id = $2`,
    [id, userId],
    db,
  );
  if (!row) httpError(404, "Text not found");
  return row;
}

/**
 * Typing practice is logged as one "Typing practice" learning session per day,
 * whose duration grows with each run, rather than one session per 30-second run.
 */
async function logDailyPractice(db: Queryable, userId: string, tz: string): Promise<void> {
  const today = localDate(tz);
  await query("SELECT pg_advisory_xact_lock(hashtextextended('typing:' || $1, 0))", [userId], db);
  const totals = await queryOne<{ seconds: number; runs: number }>(
    `SELECT COALESCE(SUM(duration_seconds), 0) AS seconds, COUNT(*) AS runs FROM typing_runs
      WHERE user_id = $1 AND (created_at AT TIME ZONE $2)::date = $3`,
    [userId, tz, today],
    db,
  );
  const minutes = Math.round((totals?.seconds ?? 0) / 60);
  if (minutes < 1) return;
  const notes = `${totals!.runs} typing ${totals!.runs === 1 ? "run" : "runs"}`;
  const updated = await query(
    `UPDATE learning_sessions SET duration_minutes = $4, notes = $5, logged_at = now()
      WHERE id = (SELECT id FROM learning_sessions
                   WHERE user_id = $1 AND source = 'typing' AND (logged_at AT TIME ZONE $2)::date = $3
                   ORDER BY logged_at DESC LIMIT 1)
      RETURNING id`,
    [userId, tz, today, minutes, notes],
    db,
  );
  if (updated.length === 0) {
    await query(
      `INSERT INTO learning_sessions (user_id, title, duration_minutes, notes, source)
       VALUES ($1, 'Typing practice', $2, $3, 'typing')`,
      [userId, minutes, notes],
      db,
    );
  }
}

export const typingRoutes = new Hono<AppEnv>()
  .get("/stats", async (c) => c.json(await loadTypingStats(userIdOf(c), c.get("tz"))))

  .get("/texts", async (c) => {
    const rows = await query<TypingTextSummary>(
      `${SUMMARY_SELECT} WHERE t.user_id = $1 ORDER BY COALESCE(t.last_practiced_at, t.created_at) DESC LIMIT 200`,
      [userIdOf(c)],
    );
    return c.json(rows);
  })

  .post("/texts", async (c) => {
    const userId = userIdOf(c);
    const body = await parseBody(c, createSchema);
    const { target } = buildTypingTarget(body.content, body.kind);
    if (!target) {
      httpError(
        400,
        body.kind === "vocab"
          ? "Couldn't find any words. Put one per line as: word | meaning | example sentence"
          : "There's nothing to type in that text.",
      );
    }
    const row = await queryOne<{ id: string }>(
      `INSERT INTO typing_texts (user_id, title, kind, language, origin, content, length)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [userId, body.title, body.kind, body.language, body.origin, body.content, target.length],
    );
    return c.json(await loadText(row!.id, userId), 201);
  })

  .get("/texts/:id", async (c) => c.json(await loadText(parseId(c), userIdOf(c))))

  .patch("/texts/:id", async (c) => {
    const userId = userIdOf(c);
    const id = parseId(c);
    const body = await parseBody(c, patchSchema);
    const row = await queryOne(
      `UPDATE typing_texts SET title = COALESCE($3, title), progress = LEAST(length, COALESCE($4, progress))
        WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, userId, body.title ?? null, body.progress ?? null],
    );
    if (!row) httpError(404, "Text not found");
    return c.json(await loadText(id, userId));
  })

  .delete("/texts/:id", async (c) => {
    const rows = await query("DELETE FROM typing_texts WHERE id = $1 AND user_id = $2 RETURNING id", [
      parseId(c),
      userIdOf(c),
    ]);
    if (rows.length === 0) httpError(404, "Text not found");
    return c.body(null, 204);
  })

  .post("/runs", async (c) => {
    const userId = userIdOf(c);
    const body = await parseBody(c, runSchema);

    const result = await transaction(async (db) => {
      let progress: number | null = null;
      if (body.textId) {
        const text = await queryOne<{ length: number }>(
          "SELECT length FROM typing_texts WHERE id = $1 AND user_id = $2 FOR UPDATE",
          [body.textId, userId],
          db,
        );
        if (!text) httpError(404, "Text not found");
        progress = Math.min(text.length, body.endOffset);
        await query("UPDATE typing_texts SET progress = $2, last_practiced_at = now() WHERE id = $1", [body.textId, progress], db);
      }
      const run = await queryOne<TypingRun>(
        `INSERT INTO typing_runs (user_id, text_id, start_offset, end_offset, duration_seconds, time_limit, typed_chars,
                                  correct_chars, error_count, wpm, raw_wpm, accuracy, key_errors, wpm_series)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING ${RUN_COLUMNS}`,
        [
          userId,
          body.textId ?? null,
          body.startOffset,
          body.endOffset,
          body.durationSeconds,
          body.timeLimit ?? null,
          body.typedChars,
          body.correctChars,
          body.errorCount,
          body.wpm,
          body.rawWpm,
          body.accuracy,
          JSON.stringify(body.keyErrors),
          JSON.stringify(body.wpmSeries),
        ],
        db,
      );
      await logDailyPractice(db, userId, c.get("tz"));
      return { run: run!, progress };
    });
    return c.json(result, 201);
  });

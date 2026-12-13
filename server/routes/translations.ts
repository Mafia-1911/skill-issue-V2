import { Hono } from "hono";
import { z } from "zod";
import { LANGUAGE_CODES } from "../../shared/languages.ts";
import { similarityScore } from "../../shared/similarity.ts";
import type { TranslationSegment, TranslationSession, TranslationSummary } from "../../shared/types.ts";
import { PROVIDER_IDS, translateSentences, translationProviders, unsupportedReason } from "../ai/translate.ts";
import { type AppEnv, userIdOf } from "../auth/middleware.ts";
import { type Queryable, query, queryOne, transaction } from "../db/pool.ts";
import { httpError, parseBody, parseId } from "../lib/http.ts";
import { RateLimiter, rateLimit } from "../lib/rate-limit.ts";
import { PROGRESS_PER_SESSION } from "./sessions.ts";

/** Most characters one "Generate translation" request may send to a paid provider. */
export const MAX_GENERATE_CHARS = 100_000;
const MAX_SENTENCE = 5000;

const generateLimiter = new RateLimiter({ windowMs: 60 * 60 * 1000, max: 30 });

const SUMMARY_SELECT = `
  SELECT s.id, s.title, s.source_lang AS "sourceLang", s.target_lang AS "targetLang", s.provider, s.status,
         ROUND(s.score) AS score, s.skill_goal_id AS "skillGoalId", s.active_seconds AS "activeSeconds",
         s.created_at AS "createdAt", s.updated_at AS "updatedAt", s.completed_at AS "completedAt",
         c."segmentCount", c."attemptedCount", c."reviewedCount", c."notesCount"
    FROM translation_sessions s
   CROSS JOIN LATERAL (
     SELECT COUNT(*) AS "segmentCount",
            COUNT(*) FILTER (WHERE attempted) AS "attemptedCount",
            COUNT(*) FILTER (WHERE reviewed) AS "reviewedCount",
            COUNT(*) FILTER (WHERE notes <> '') AS "notesCount"
       FROM translation_segments x WHERE x.session_id = s.id
   ) c`;

const SEGMENT_COLUMNS = "position, source, reference, attempt, final, notes, ROUND(score) AS score, attempted, reviewed";

async function loadSession(id: string, userId: string, db?: Queryable): Promise<TranslationSession> {
  const summary = await queryOne<TranslationSession>(`${SUMMARY_SELECT} WHERE s.id = $1 AND s.user_id = $2`, [id, userId], db);
  if (!summary) httpError(404, "Translation not found");
  summary.segments = await query<TranslationSegment>(
    `SELECT ${SEGMENT_COLUMNS} FROM translation_segments WHERE session_id = $1 ORDER BY position`,
    [id],
    db,
  );
  return summary;
}

/** Locks the session row for the rest of the transaction and returns its status. */
async function lockSession(db: Queryable, id: string, userId: string) {
  const row = await queryOne<{ status: string; title: string; learningSessionId: string | null; skillGoalId: string | null; activeSeconds: number }>(
    `SELECT status, title, learning_session_id AS "learningSessionId", skill_goal_id AS "skillGoalId",
            active_seconds AS "activeSeconds"
       FROM translation_sessions WHERE id = $1 AND user_id = $2 FOR UPDATE`,
    [id, userId],
    db,
  );
  if (!row) httpError(404, "Translation not found");
  return row;
}

function defaultTitle(source: string): string {
  const words = source.split(/\s+/).slice(0, 8).join(" ");
  return words.length > 60 ? `${words.slice(0, 57)}…` : words;
}

const lang = z.enum(LANGUAGE_CODES, "Pick a language");
const activeSeconds = z.number().int().min(0).max(900).optional(); // a heartbeat delta, not a total

const generateSchema = z
  .object({
    provider: z.enum(PROVIDER_IDS),
    sourceLang: lang,
    targetLang: lang,
    sentences: z.array(z.string().trim().min(1).max(MAX_SENTENCE)).min(1, "Add some text to translate").max(2000),
  })
  .refine((b) => b.sourceLang !== b.targetLang, { message: "Pick two different languages", path: ["targetLang"] });

const createSchema = z
  .object({
    title: z.string().trim().max(120).optional(),
    sourceLang: lang,
    targetLang: lang,
    provider: z.enum(PROVIDER_IDS).nullish(),
    skillGoalId: z.uuid().nullish(),
    segments: z
      .array(
        z.object({
          source: z.string().trim().min(1, "A sentence is empty").max(MAX_SENTENCE),
          reference: z.string().trim().max(MAX_SENTENCE).default(""),
        }),
      )
      .min(1, "Add some text to translate")
      .max(2000, "That's over 2,000 sentences. Split it into smaller texts."),
  })
  .refine((b) => b.sourceLang !== b.targetLang, { message: "Pick two different languages", path: ["targetLang"] });

const segmentPatch = z.object({
  source: z.string().trim().min(1).max(MAX_SENTENCE).optional(),
  reference: z.string().trim().max(MAX_SENTENCE).optional(),
  attempt: z.string().trim().max(MAX_SENTENCE).optional(),
  final: z.string().trim().max(MAX_SENTENCE).optional(),
  notes: z.string().max(5000).optional(),
  reviewed: z.boolean().optional(),
  activeSeconds,
});

const sessionPatch = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  status: z.enum(["reviewing", "completed"]).optional(),
  /** Paragraph mode: the whole translation, already split and aligned to the segments. */
  attempts: z.array(z.string().trim().max(MAX_SENTENCE * 4)).optional(),
  activeSeconds,
});

export const translationRoutes = new Hono<AppEnv>()
  .get("/providers", (c) => c.json(translationProviders()))

  .post(
    "/generate",
    rateLimit(generateLimiter, (c) => `translate:${userIdOf(c)}`, "You've generated a lot of translations. Try again later."),
    async (c) => {
      const body = await parseBody(c, generateSchema);
      const chars = body.sentences.reduce((n, s) => n + s.length, 0);
      if (chars > MAX_GENERATE_CHARS) {
        httpError(413, `Generate works on up to ${MAX_GENERATE_CHARS.toLocaleString("en")} characters at a time. Split the text or paste your own reference.`);
      }
      const reason = unsupportedReason(body.provider, body.sourceLang, body.targetLang);
      if (reason) httpError(400, reason);
      const translations = await translateSentences(body.provider, body.sentences, body.sourceLang, body.targetLang);
      return c.json({ translations });
    },
  )

  .get("/", async (c) => {
    const rows = await query<TranslationSummary>(
      `${SUMMARY_SELECT} WHERE s.user_id = $1 ORDER BY s.updated_at DESC LIMIT 100`,
      [userIdOf(c)],
    );
    return c.json(rows);
  })

  .post("/", async (c) => {
    const userId = userIdOf(c);
    const body = await parseBody(c, createSchema);
    const id = await transaction(async (db) => {
      if (body.skillGoalId) {
        const goal = await queryOne("SELECT 1 FROM skill_goals WHERE id = $1 AND user_id = $2", [body.skillGoalId, userId], db);
        if (!goal) httpError(400, "That skill goal does not exist");
      }
      const row = await queryOne<{ id: string }>(
        `INSERT INTO translation_sessions (user_id, skill_goal_id, title, source_lang, target_lang, provider)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          userId,
          body.skillGoalId ?? null,
          body.title || defaultTitle(body.segments[0].source),
          body.sourceLang,
          body.targetLang,
          body.provider ?? null,
        ],
        db,
      );
      await query(
        `INSERT INTO translation_segments (session_id, position, source, reference)
         SELECT $1, t.ord - 1, t.source, t.reference
           FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS t(source, reference, ord)`,
        [row!.id, body.segments.map((s) => s.source), body.segments.map((s) => s.reference)],
        db,
      );
      return row!.id;
    });
    return c.json(await loadSession(id, userId), 201);
  })

  .get("/:id", async (c) => c.json(await loadSession(parseId(c), userIdOf(c))))

  .patch("/:id", async (c) => {
    const userId = userIdOf(c);
    const id = parseId(c);
    const body = await parseBody(c, sessionPatch);

    await transaction(async (db) => {
      const session = await lockSession(db, id, userId);

      if (body.attempts) {
        if (session.status !== "translating") httpError(409, "Your first attempt is locked once review starts.");
        const segments = await query<{ reference: string }>(
          "SELECT reference FROM translation_segments WHERE session_id = $1 ORDER BY position",
          [id],
          db,
        );
        if (body.attempts.length !== segments.length) httpError(400, "The translation doesn't line up with the sentences.");
        await query(
          `UPDATE translation_segments x
              SET attempt = t.attempt, final = t.attempt, attempted = true, score = t.score
             FROM unnest($2::text[], $3::numeric[]) WITH ORDINALITY AS t(attempt, score, ord)
            WHERE x.session_id = $1 AND x.position = t.ord - 1`,
          [id, body.attempts, body.attempts.map((a, i) => similarityScore(a, segments[i].reference))],
          db,
        );
      }

      const sets: string[] = [];
      const params: unknown[] = [id];
      const set = (sql: string, value: unknown) => {
        params.push(value);
        sets.push(sql.replace("?", `$${params.length}`));
      };
      if (body.title) set("title = ?", body.title);
      if (body.activeSeconds) set("active_seconds = active_seconds + ?", body.activeSeconds);

      if (body.status === "reviewing") {
        set("status = ?", "reviewing");
        await query("UPDATE translation_segments SET final = attempt WHERE session_id = $1 AND final = ''", [id], db);
      }

      if (body.status === "completed") {
        if (session.status === "translating") httpError(409, "Finish translating before saving the review.");
        const avg = await queryOne<{ score: number | null }>(
          "SELECT AVG(score) AS score FROM translation_segments WHERE session_id = $1 AND score IS NOT NULL",
          [id],
          db,
        );
        set("status = ?", "completed");
        set("score = ?", avg?.score ?? null);
        sets.push("completed_at = COALESCE(completed_at, now())");

        // Count the practice once, as a learning session (feeds hours, streak and goal progress).
        if (!session.learningSessionId) {
          const seconds = session.activeSeconds + (body.activeSeconds ?? 0);
          const sentences = await queryOne<{ n: number }>(
            "SELECT COUNT(*) AS n FROM translation_segments WHERE session_id = $1 AND attempted",
            [id],
            db,
          );
          const scoreText = avg?.score == null ? "" : ` · ${Math.round(avg.score)}% match`;
          const learning = await queryOne<{ id: string }>(
            `INSERT INTO learning_sessions (user_id, skill_goal_id, title, duration_minutes, notes, source)
             VALUES ($1, $2, $3, $4, $5, 'translation') RETURNING id`,
            [
              userId,
              session.skillGoalId,
              `Translation: ${body.title ?? session.title}`.slice(0, 160),
              Math.max(1, Math.round(seconds / 60)),
              `${sentences?.n ?? 0} sentences translated${scoreText}`,
            ],
            db,
          );
          set("learning_session_id = ?", learning!.id);
          if (session.skillGoalId) {
            await query(
              "UPDATE skill_goals SET progress = LEAST(100, progress + $3) WHERE id = $1 AND user_id = $2",
              [session.skillGoalId, userId, PROGRESS_PER_SESSION],
              db,
            );
          }
        }
      }

      if (sets.length) await query(`UPDATE translation_sessions SET ${sets.join(", ")} WHERE id = $1`, params, db);
    });

    return c.json(await loadSession(id, userId));
  })

  .patch("/:id/segments/:position", async (c) => {
    const userId = userIdOf(c);
    const id = parseId(c);
    const position = Number(c.req.param("position"));
    if (!Number.isInteger(position) || position < 0) httpError(404, "Sentence not found");
    const body = await parseBody(c, segmentPatch);

    const segment = await transaction(async (db) => {
      const session = await lockSession(db, id, userId);
      if (body.attempt !== undefined && session.status !== "translating") {
        httpError(409, "Your first attempt is locked once review starts. Edit your corrected version instead.");
      }
      const current = await queryOne<TranslationSegment>(
        `SELECT ${SEGMENT_COLUMNS} FROM translation_segments WHERE session_id = $1 AND position = $2`,
        [id, position],
        db,
      );
      if (!current) httpError(404, "Sentence not found");

      const next = { ...current };
      if (body.source !== undefined) next.source = body.source;
      if (body.reference !== undefined) next.reference = body.reference;
      if (body.attempt !== undefined) {
        next.attempt = body.attempt;
        next.final = body.attempt;
        next.attempted = true;
      }
      if (body.final !== undefined) next.final = body.final;
      if (body.notes !== undefined) next.notes = body.notes.trimEnd();
      if (body.reviewed !== undefined) next.reviewed = body.reviewed;
      next.score = next.attempted ? similarityScore(next.attempt, next.reference) : null;

      const row = await queryOne<TranslationSegment>(
        `UPDATE translation_segments
            SET source = $3, reference = $4, attempt = $5, final = $6, notes = $7, attempted = $8, reviewed = $9, score = $10
          WHERE session_id = $1 AND position = $2
         RETURNING ${SEGMENT_COLUMNS}`,
        [id, position, next.source, next.reference, next.attempt, next.final, next.notes, next.attempted, next.reviewed, next.score],
        db,
      );
      // Touch the session (updated_at) and add any active time.
      await query("UPDATE translation_sessions SET active_seconds = active_seconds + $2 WHERE id = $1", [id, body.activeSeconds ?? 0], db);
      return row!;
    });
    return c.json(segment);
  })

  .delete("/:id", async (c) => {
    const rows = await query("DELETE FROM translation_sessions WHERE id = $1 AND user_id = $2 RETURNING id", [
      parseId(c),
      userIdOf(c),
    ]);
    if (rows.length === 0) httpError(404, "Translation not found");
    return c.body(null, 204);
  });

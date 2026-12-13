import { createHash, randomBytes } from "node:crypto";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { isProd } from "../env.ts";
import { pool, query, queryOne, type Queryable } from "../db/pool.ts";

export const SESSION_COOKIE = "si_session";
const DAY = 24 * 60 * 60 * 1000;
const SESSION_TTL = 30 * DAY;
const RENEW_WHEN_LEFT = 15 * DAY; // sliding expiry: active users stay signed in

export interface SessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(
  userId: string,
  meta: { userAgent?: string; ip?: string },
  db: Queryable = pool,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL);
  await query(
    "INSERT INTO sessions (id, user_id, expires_at, user_agent, ip) VALUES ($1, $2, $3, $4, $5)",
    [hashToken(token), userId, expiresAt, meta.userAgent?.slice(0, 300) ?? null, meta.ip ?? null],
    db,
  );
  return { token, expiresAt };
}

/** Look up a session by its cookie token. Expired sessions are deleted; near-expiry ones are extended. */
export async function validateSession(token: string): Promise<{ session: SessionRecord; renewed: boolean } | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const id = hashToken(token);
  const row = await queryOne<{ user_id: string; expires_at: Date }>(
    "SELECT user_id, expires_at FROM sessions WHERE id = $1",
    [id],
  );
  if (!row) return null;

  const now = Date.now();
  if (row.expires_at.getTime() <= now) {
    await query("DELETE FROM sessions WHERE id = $1", [id]);
    return null;
  }
  let expiresAt = row.expires_at;
  let renewed = false;
  if (expiresAt.getTime() - now < RENEW_WHEN_LEFT) {
    expiresAt = new Date(now + SESSION_TTL);
    await query("UPDATE sessions SET expires_at = $2 WHERE id = $1", [id, expiresAt]);
    renewed = true;
  }
  return { session: { id, userId: row.user_id, expiresAt }, renewed };
}

export async function invalidateSession(sessionId: string): Promise<void> {
  await query("DELETE FROM sessions WHERE id = $1", [sessionId]);
}

export async function deleteExpiredSessions(): Promise<number> {
  const res = await pool.query("DELETE FROM sessions WHERE expires_at < now()");
  return res.rowCount ?? 0;
}

export function readSessionCookie(c: Context): string | undefined {
  return getCookie(c, SESSION_COOKIE);
}

export function setSessionCookie(c: Context, token: string, expiresAt: Date): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "Lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: "/", secure: isProd });
}

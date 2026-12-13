import { createMiddleware } from "hono/factory";
import { resolveTimeZone } from "../lib/dates.ts";
import { clearSessionCookie, readSessionCookie, setSessionCookie, validateSession } from "./session.ts";

export type AppEnv = {
  Variables: {
    /** Set when the request carries a valid session cookie. */
    userId: string | null;
    sessionId: string | null;
    /** IANA time zone from the X-Timezone header (falls back to UTC). */
    tz: string;
  };
};

/** Resolves the session cookie (if any) and the caller's time zone. Never rejects. */
export const sessionMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  c.set("tz", resolveTimeZone(c.req.header("x-timezone")));
  c.set("userId", null);
  c.set("sessionId", null);

  const token = readSessionCookie(c);
  if (token) {
    const result = await validateSession(token);
    if (result) {
      c.set("userId", result.session.userId);
      c.set("sessionId", result.session.id);
      if (result.renewed) setSessionCookie(c, token, result.session.expiresAt);
    } else {
      clearSessionCookie(c);
    }
  }
  await next();
});

/** Rejects unauthenticated requests with 401. */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.get("userId")) return c.json({ error: "Not signed in" }, 401);
  await next();
});

/** Use inside handlers behind requireAuth. */
export function userIdOf(c: { get(key: "userId"): string | null }): string {
  const id = c.get("userId");
  if (!id) throw new Error("userIdOf() called on an unauthenticated request");
  return id;
}

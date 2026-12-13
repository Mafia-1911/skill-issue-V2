import type { Context } from "hono";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { AuthUser, MeResponse } from "../../shared/types.ts";
import { query, queryOne, transaction } from "../db/pool.ts";
import { googleEnabled, isProd } from "../env.ts";
import { httpError, parseBody } from "../lib/http.ts";
import { clientIp, rateLimit, RateLimiter } from "../lib/rate-limit.ts";
import { createAuthorizationUrl, exchangeCode, randomToken, type GoogleClaims } from "./google.ts";
import type { AppEnv } from "./middleware.ts";
import { burnPasswordCheck, hashPassword, verifyPassword } from "./password.ts";
import { clearSessionCookie, createSession, invalidateSession, setSessionCookie } from "./session.ts";

const MINUTE = 60_000;
const loginIpLimiter = new RateLimiter({ windowMs: 15 * MINUTE, max: 30 });
const loginEmailLimiter = new RateLimiter({ windowMs: 15 * MINUTE, max: 8 });
const signupLimiter = new RateLimiter({ windowMs: 60 * MINUTE, max: 10 });
const oauthLimiter = new RateLimiter({ windowMs: 15 * MINUTE, max: 30 });

const OAUTH_COOKIE = "si_oauth";
const OAUTH_COOKIE_PATH = "/api/auth/google";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address"));
const signupSchema = z.object({
  email,
  password: z.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long"),
  fullName: z.string().trim().min(1, "Enter your name").max(100),
});
const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(128) });

export async function getAuthUser(userId: string): Promise<AuthUser | null> {
  const row = await queryOne<{
    id: string;
    email: string;
    avatar_url: string | null;
    has_password: boolean;
    full_name: string | null;
    providers: string[];
  }>(
    `SELECT u.id, u.email, u.avatar_url, u.password_hash IS NOT NULL AS has_password, p.full_name,
            COALESCE(array_agg(o.provider) FILTER (WHERE o.provider IS NOT NULL), '{}') AS providers
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       LEFT JOIN oauth_accounts o ON o.user_id = u.id
      WHERE u.id = $1
      GROUP BY u.id, p.full_name`,
    [userId],
  );
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name ?? "",
    avatarUrl: row.avatar_url,
    hasPassword: row.has_password,
    providers: row.providers,
  };
}

/** Issue a fresh session (never reuse the old one: prevents session fixation). */
async function startSession(c: Context<AppEnv>, userId: string) {
  const previous = c.get("sessionId");
  if (previous) await invalidateSession(previous);
  const { token, expiresAt } = await createSession(userId, {
    userAgent: c.req.header("user-agent"),
    ip: clientIp(c),
  });
  setSessionCookie(c, token, expiresAt);
}

interface OAuthFlow {
  state: string;
  codeVerifier: string;
  nonce: string;
  mode: "login" | "link";
}

function parseFlowCookie(raw: string | undefined): OAuthFlow | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<OAuthFlow>;
    if (typeof v.state !== "string" || typeof v.codeVerifier !== "string" || typeof v.nonce !== "string") return null;
    return { state: v.state, codeVerifier: v.codeVerifier, nonce: v.nonce, mode: v.mode === "link" ? "link" : "login" };
  } catch {
    return null;
  }
}

const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === "23505";

export const authRoutes = new Hono<AppEnv>()
  .get("/me", async (c) => {
    const userId = c.get("userId");
    const user = userId ? await getAuthUser(userId) : null;
    return c.json<MeResponse>({ user, providers: { google: googleEnabled } });
  })

  .post("/signup", rateLimit(signupLimiter, clientIp), async (c) => {
    const body = await parseBody(c, signupSchema);
    const passwordHash = await hashPassword(body.password);
    let userId: string;
    try {
      userId = await transaction(async (db) => {
        const user = await queryOne<{ id: string }>(
          "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
          [body.email, passwordHash],
          db,
        );
        await query("INSERT INTO profiles (user_id, full_name) VALUES ($1, $2)", [user!.id, body.fullName], db);
        return user!.id;
      });
    } catch (err) {
      if (isUniqueViolation(err)) httpError(409, "An account with this email already exists. Try signing in.");
      throw err;
    }
    await startSession(c, userId);
    return c.json({ user: await getAuthUser(userId) }, 201);
  })

  .post("/login", rateLimit(loginIpLimiter, clientIp), async (c) => {
    const body = await parseBody(c, loginSchema);
    const retryAfter = loginEmailLimiter.hit(body.email);
    if (retryAfter > 0) {
      c.header("Retry-After", String(retryAfter));
      httpError(429, "Too many sign-in attempts for this account. Try again in a few minutes.");
    }

    const row = await queryOne<{ id: string; password_hash: string | null; has_google: boolean }>(
      `SELECT u.id, u.password_hash,
              EXISTS (SELECT 1 FROM oauth_accounts o WHERE o.user_id = u.id AND o.provider = 'google') AS has_google
         FROM users u WHERE lower(u.email) = $1`,
      [body.email],
    );
    if (!row?.password_hash) {
      await burnPasswordCheck(body.password);
      if (row?.has_google) httpError(401, "This account uses Google sign-in. Use “Continue with Google”.");
      httpError(401, "Invalid email or password");
    }
    if (!(await verifyPassword(body.password, row.password_hash))) httpError(401, "Invalid email or password");

    loginEmailLimiter.reset(body.email);
    await startSession(c, row.id);
    return c.json({ user: await getAuthUser(row.id) });
  })

  .post("/logout", async (c) => {
    const sessionId = c.get("sessionId");
    if (sessionId) await invalidateSession(sessionId);
    clearSessionCookie(c);
    return c.body(null, 204);
  })

  // ── Google ────────────────────────────────────────────────────────────────
  // mode=login (default): sign in or create an account.
  // mode=link: attach Google to the signed-in account (from Settings).
  .get("/google", rateLimit(oauthLimiter, clientIp), (c) => {
    if (!googleEnabled) return c.redirect("/auth?error=google_disabled");
    const mode = c.req.query("mode") === "link" ? "link" : "login";
    if (mode === "link" && !c.get("userId")) return c.redirect("/auth");

    const flow = { state: randomToken(), codeVerifier: randomToken(), nonce: randomToken(), mode };
    setCookie(c, OAUTH_COOKIE, Buffer.from(JSON.stringify(flow)).toString("base64url"), {
      httpOnly: true,
      secure: isProd,
      sameSite: "Lax", // must survive the top-level redirect back from Google
      path: OAUTH_COOKIE_PATH,
      maxAge: 10 * 60,
    });
    return c.redirect(createAuthorizationUrl(flow));
  })

  .get("/google/callback", rateLimit(oauthLimiter, clientIp), async (c) => {
    const raw = getCookie(c, OAUTH_COOKIE);
    deleteCookie(c, OAUTH_COOKIE, { path: OAUTH_COOKIE_PATH, secure: isProd });

    const flow = parseFlowCookie(raw);
    const back = flow?.mode === "link" ? "/settings" : "/auth";
    const fail = (code: string) => c.redirect(`${back}?error=${code}`);

    if (!googleEnabled) return fail("google_disabled");
    if (c.req.query("error")) return fail("google_cancelled");
    const code = c.req.query("code");
    if (!flow || !code || c.req.query("state") !== flow.state) return fail("google_state");

    let claims: GoogleClaims;
    try {
      claims = await exchangeCode(code, flow.codeVerifier, flow.nonce);
    } catch (err) {
      console.error("[auth] Google sign-in failed:", (err as Error).message);
      return fail("google_failed");
    }
    if (!claims.emailVerified) return fail("google_unverified");

    if (flow.mode === "link") {
      const userId = c.get("userId");
      if (!userId) return c.redirect("/auth");
      const owner = await queryOne<{ user_id: string }>(
        "SELECT user_id FROM oauth_accounts WHERE provider = 'google' AND provider_user_id = $1",
        [claims.sub],
      );
      if (owner && owner.user_id !== userId) return fail("google_in_use");
      if (!owner) {
        try {
          await query("INSERT INTO oauth_accounts (provider, provider_user_id, user_id) VALUES ('google', $1, $2)", [
            claims.sub,
            userId,
          ]);
        } catch (err) {
          if (isUniqueViolation(err)) return fail("google_already_linked");
          throw err;
        }
      }
      await query("UPDATE users SET avatar_url = COALESCE(avatar_url, $2) WHERE id = $1", [userId, claims.picture]);
      return c.redirect("/settings?linked=google");
    }

    const result = await transaction(async (db) => {
      const linked = await queryOne<{ user_id: string }>(
        "SELECT user_id FROM oauth_accounts WHERE provider = 'google' AND provider_user_id = $1",
        [claims.sub],
        db,
      );
      if (linked) {
        await query("UPDATE users SET avatar_url = COALESCE(avatar_url, $2) WHERE id = $1", [linked.user_id, claims.picture], db);
        return { userId: linked.user_id };
      }
      // An unlinked account already uses this email. Password sign-ups are not
      // email-verified, so silently merging would let whoever registered the
      // address first take over the Google user's account. Ask them to sign in
      // and link Google from Settings instead.
      const existing = await queryOne("SELECT 1 FROM users WHERE lower(email) = $1", [claims.email], db);
      if (existing) return { conflict: true as const };

      const user = await queryOne<{ id: string }>(
        "INSERT INTO users (email, email_verified, avatar_url) VALUES ($1, true, $2) RETURNING id",
        [claims.email, claims.picture],
        db,
      );
      await query("INSERT INTO profiles (user_id, full_name) VALUES ($1, $2)", [user!.id, claims.name ?? ""], db);
      await query("INSERT INTO oauth_accounts (provider, provider_user_id, user_id) VALUES ('google', $1, $2)", [
        claims.sub,
        user!.id,
      ], db);
      return { userId: user!.id };
    });

    if ("conflict" in result) return fail("account_exists");
    await startSession(c, result.userId);
    return c.redirect("/dashboard");
  });

import type { Context, MiddlewareHandler } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";
import { env } from "../env.ts";

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window, in-memory rate limiter. Good enough for a single instance;
 * swap the Map for Redis if you ever run several API processes.
 */
export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private readonly windowMs: number;
  private readonly max: number;

  constructor(opts: { windowMs: number; max: number }) {
    this.windowMs = opts.windowMs;
    this.max = opts.max;
    const sweep = setInterval(() => this.sweep(), Math.max(this.windowMs, 60_000));
    sweep.unref();
  }

  /** Count a hit. Returns seconds until reset if the limit is exceeded, else 0. */
  hit(key: string, now = Date.now()): number {
    let b = this.buckets.get(key);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, b);
    }
    b.count++;
    return b.count > this.max ? Math.ceil((b.resetAt - now) / 1000) : 0;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  private sweep(now = Date.now()) {
    for (const [k, b] of this.buckets) if (b.resetAt <= now) this.buckets.delete(k);
  }
}

export function clientIp(c: Context): string {
  // Vercel's edge sets X-Forwarded-For itself, so it can be trusted there.
  if (env.TRUST_PROXY || env.VERCEL) {
    const fwd = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    if (fwd) return fwd;
  }
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown";
  }
}

export function rateLimit(
  limiter: RateLimiter,
  key: (c: Context) => string,
  message = "Too many requests. Please slow down and try again shortly.",
): MiddlewareHandler {
  return async (c, next) => {
    const retryAfter = limiter.hit(key(c));
    if (retryAfter > 0) {
      c.header("Retry-After", String(retryAfter));
      return c.json({ error: message }, 429);
    }
    await next();
  };
}

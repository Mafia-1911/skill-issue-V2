import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8787),
  APP_URL: z.url().default("http://localhost:8080").transform((u) => u.replace(/\/+$/, "")),
  TRUST_PROXY: bool,
  /** Set by Vercel on its build machines and functions. */
  VERCEL: bool,
  DATABASE_URL: z.string().min(1).default("postgres://skillissue:skillissue@localhost:5432/skillissue"),

  GOOGLE_CLIENT_ID: z.string().optional().transform((v) => v || undefined),
  GOOGLE_CLIENT_SECRET: z.string().optional().transform((v) => v || undefined),

  AI_PROVIDER: z.enum(["gemini", "mock"]).default("gemini"),
  GEMINI_API_KEY: z.string().optional().transform((v) => v || undefined),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.8-flash"),

  // Extra providers for the translation trainer's "Generate translation". Each is
  // optional; a provider shows as unavailable until its key is set.
  ANTHROPIC_API_KEY: z.string().optional().transform((v) => v || undefined),
  ANTHROPIC_MODEL: z.string().min(1).default("claude-sonnet-5-5"),
  OPENAI_API_KEY: z.string().optional().transform((v) => v || undefined),
  OPENAI_MODEL: z.string().min(1).default("gpt-5-mini"),
  DEEPL_API_KEY: z.string().optional().transform((v) => v || undefined),
  GOOGLE_TRANSLATE_API_KEY: z.string().optional().transform((v) => v || undefined),
});

// On Vercel, APP_URL defaults to the deployment's own URL (production domain, or the preview URL).
const vercelHost =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const parsed = schema.safeParse({
  ...process.env,
  APP_URL: process.env.APP_URL || (vercelHost ? `https://${vercelHost}` : undefined),
});
if (!parsed.success) {
  console.error("Invalid environment configuration:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

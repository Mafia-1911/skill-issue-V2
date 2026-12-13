import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export function httpError(status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502 | 503, message: string): never {
  throw new HTTPException(status, { message });
}

/** Parse and validate a JSON body; responds 400 with a readable message on failure. */
export async function parseBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    httpError(400, "Request body must be valid JSON");
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    httpError(400, `${where}${issue?.message ?? "Invalid request"}`);
  }
  return result.data;
}

export const uuidParam = z.uuid();

export function parseId(c: Context, name = "id"): string {
  const r = uuidParam.safeParse(c.req.param(name));
  if (!r.success) httpError(404, "Not found");
  return r.data;
}

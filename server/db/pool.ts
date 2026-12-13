import pg from "pg";
import { env } from "../env.ts";

// Return DATE columns as plain "YYYY-MM-DD" strings. The default parser builds a
// JS Date at local midnight, which silently shifts days across time zones.
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
// NUMERIC → number (values here are small: hours, progress percentages).
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number.parseFloat(v));
// COUNT(*) / SUM(int) come back as BIGINT; they comfortably fit in a JS number.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number.parseInt(v, 10));

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  // Serverless instances are many and short-lived: keep each one's share small
  // (use the database's pooled connection string on Vercel).
  max: env.VERCEL ? 3 : 10,
  idleTimeoutMillis: env.VERCEL ? 5_000 : 30_000,
});

pool.on("error", (err) => {
  // An idle client errored (e.g. the DB restarted). The pool discards it.
  console.error("[db] idle client error:", err.message);
});

export type Queryable = Pick<pg.PoolClient, "query">;

/** Run a query and return the rows. */
export async function query<T extends pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
  db: Queryable = pool,
): Promise<T[]> {
  const res = await db.query<T>(text, params);
  return res.rows;
}

/** Run a query and return the first row, or null. */
export async function queryOne<T extends pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
  db: Queryable = pool,
): Promise<T | null> {
  const rows = await query<T>(text, params, db);
  return rows[0] ?? null;
}

/** Run `fn` inside a transaction; rolls back if it throws. */
export async function transaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

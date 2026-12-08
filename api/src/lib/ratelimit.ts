import { db } from "../db";
import { keyedHash } from "./secrets";

export const forget = (key: string) => db().query("DELETE FROM rate_limits WHERE key = $1", [keyedHash(key)]);

// Counts one attempt. Returns 0 if it is within the limit, otherwise the seconds left in the window.
export async function waitFor(key: string, limit: number, seconds: number): Promise<number> {
  const { rows } = await db().query(
    `INSERT INTO rate_limits AS r (key, window_start, hits) VALUES ($1, now(), 1)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN r.window_start < now() - make_interval(secs => $2) THEN 1 ELSE r.hits + 1 END,
       window_start = CASE WHEN r.window_start < now() - make_interval(secs => $2) THEN now() ELSE r.window_start END
     RETURNING hits, ceil(extract(epoch FROM r.window_start + make_interval(secs => $2) - now()))::integer AS left`,
    [keyedHash(key), seconds],
  );
  return rows[0].hits <= limit ? 0 : Math.max(1, rows[0].left);
}

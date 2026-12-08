import { db } from "../db";
import { keyedHash } from "./secrets";

// Counts one attempt and says whether it is still within the limit for the current window.
export async function allow(key: string, limit: number, seconds: number): Promise<boolean> {
  const { rows } = await db().query(
    `INSERT INTO rate_limits AS r (key, window_start, hits) VALUES ($1, now(), 1)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN r.window_start < now() - make_interval(secs => $2) THEN 1 ELSE r.hits + 1 END,
       window_start = CASE WHEN r.window_start < now() - make_interval(secs => $2) THEN now() ELSE r.window_start END
     RETURNING hits`,
    [keyedHash(key), seconds],
  );
  return rows[0].hits <= limit;
}

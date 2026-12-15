// One-time upgrade for a database made before the optional assignment number existed. Safe to run again.
// Usage:  DATABASE_URL=... node scripts/add-assignment-no.mjs   (an admin connection)
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("ALTER TABLE submissions ADD COLUMN IF NOT EXISTS assignment_no integer CHECK (assignment_no BETWEEN 1 AND 999)");
  await client.query("ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_assignment_no_rule");
  await client.query("ALTER TABLE submissions ADD CONSTRAINT submissions_assignment_no_rule CHECK (assignment_no IS NULL OR purpose = 'Assignment')");
  await client.query("COMMIT");
  console.log("assignment number ready");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

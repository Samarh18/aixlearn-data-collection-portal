// One-time upgrade for a database made before the self-check existed: adds the health_checks table.
// Safe to run again. Usage:  DATABASE_URL=... node scripts/add-health-checks.mjs   (an admin connection)
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(`CREATE TABLE IF NOT EXISTS health_checks (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ran_at        timestamptz NOT NULL DEFAULT now(),
    trigger       text NOT NULL CHECK (trigger IN ('daily','manual')),
    files_total   integer NOT NULL,
    files_checked integer NOT NULL,
    problem_count integer NOT NULL,
    problems      jsonb NOT NULL DEFAULT '[]',
    orphan_files  integer,
    seconds       numeric(8,1) NOT NULL)`);
  // The app's own role may add rows but not change tables. Skipped on a local database that has no such role.
  const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'aixapp'");
  if (role.rowCount) await client.query("GRANT SELECT, INSERT, DELETE ON health_checks TO aixapp");
  await client.query("COMMIT");
  console.log(`health_checks ready${role.rowCount ? " (aixapp granted)" : ""}`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

// One-time upgrade for a database made before question versions existed: adds the versions table, wraps today's
// questions as "Version 1" (live) for each kind of question, and adds the version stamp to the answer tables.
// Safe to run again. Needs an admin connection. Usage: DATABASE_URL=... node scripts/add-question-versions.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(`CREATE TABLE IF NOT EXISTS question_sets (
    id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    scope        text NOT NULL CHECK (scope IN ('Profile','Each upload','Survey')),
    name         text NOT NULL,
    status       text NOT NULL CHECK (status IN ('draft','live','archived')),
    based_on     integer REFERENCES question_sets,
    questions    jsonb,
    created_at   timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz)`);
  await client.query("CREATE UNIQUE INDEX IF NOT EXISTS question_sets_one_live ON question_sets (scope) WHERE status = 'live'");
  await client.query("CREATE UNIQUE INDEX IF NOT EXISTS question_sets_one_draft ON question_sets (scope) WHERE status = 'draft'");
  for (const scope of ["Profile", "Survey", "Each upload"]) {
    await client.query(
      `INSERT INTO question_sets (scope, name, status, published_at)
       SELECT $1::text, 'Version 1', 'live', now() WHERE NOT EXISTS (SELECT 1 FROM question_sets WHERE scope = $1::text AND status = 'live')`, [scope]);
  }
  for (const [table, scope] of [["profiles", "Profile"], ["surveys", "Survey"], ["submissions", "Each upload"]]) {
    await client.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS question_set integer REFERENCES question_sets`);
    // Everything collected so far was answered under Version 1 (the old waves included: their questions became Version 1's).
    await client.query(`UPDATE ${table} SET question_set = (SELECT id FROM question_sets WHERE scope = $1 AND status = 'live') WHERE question_set IS NULL`, [scope]);
  }
  const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'aixapp'");
  if (role.rowCount) await client.query("GRANT SELECT, INSERT, UPDATE, DELETE ON question_sets TO aixapp");
  await client.query("COMMIT");
  console.log("question versions ready");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
process.exit(0);

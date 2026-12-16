// One-time upgrade: researchers can add speaker labels. Safe to run again. Needs an admin connection.
// Usage: DATABASE_URL=... node scripts/add-speaker-labels.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
await client.query(`CREATE TABLE IF NOT EXISTS speaker_labels (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  speaker  text NOT NULL CHECK (speaker IN ('student','model')),
  label    text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 30),
  added_by text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now())`);
await client.query("CREATE UNIQUE INDEX IF NOT EXISTS speaker_labels_one ON speaker_labels (lower(label))");
const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'aixapp'");
if (role.rowCount) await client.query("GRANT SELECT, INSERT, UPDATE, DELETE ON speaker_labels TO aixapp");
console.log("speaker labels ready");
process.exit(0);

// One-time upgrade: every student gets the upload reminder unless they unsubscribe through the link in the email.
// Run after add-reminders.mjs. Safe to run again: it never re-subscribes anyone who left. Needs an admin connection.
// Usage: DATABASE_URL=... node scripts/add-unsubscribe.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
await client.query("BEGIN");
const { rows } = await client.query(
  "SELECT column_default FROM information_schema.columns WHERE table_name = 'participants' AND column_name = 'remind_uploads'");
// The old default shows the upgrade has not run yet: the "false" rows are boxes nobody ticked, not people who left.
if (rows[0]?.column_default === "false") {
  await client.query("ALTER TABLE participants ALTER COLUMN remind_uploads SET DEFAULT true");
  await client.query("UPDATE participants SET remind_uploads = true");
}
await client.query("COMMIT");
console.log("unsubscribe ready");
process.exit(0);

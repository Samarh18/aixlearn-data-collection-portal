// Removes every fake student added by seed-fake-students.mjs (addresses ending @fake.invalid): their profiles,
// consents, answers and conversations go, their stored files are queued for deletion, and any lottery draw that
// picked a fake student is deleted too. RUN THIS BEFORE LAUNCH. Safe to run again.
// Usage: DATABASE_URL=... node scripts/remove-fake-students.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
const like = "%@fake.invalid";
await client.query("BEGIN");
const draws = await client.query(
  `DELETE FROM draws WHERE id IN (SELECT w.draw_id FROM draw_winners w JOIN participants p ON p.id = w.participant_id WHERE p.email LIKE $1)`, [like]);
const gone = await client.query("DELETE FROM participants WHERE email LIKE $1", [like]);
await client.query("INSERT INTO audit_log (actor, action, target) VALUES ('system', 'fake students removed', $1)", [`${gone.rowCount} students`]);
await client.query("COMMIT");
const left = (await client.query("SELECT count(*)::int AS n FROM participants WHERE email LIKE $1", [like])).rows[0].n;
console.log(`removed ${gone.rowCount} fake students and ${draws.rowCount} draw(s) that picked them; ${left} left. Their files are cleaned up within 15 minutes.`);
await client.end();
process.exit(0);

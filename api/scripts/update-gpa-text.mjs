// One-time upgrade: shortens the wording of the GPA question in Hebrew and Arabic ("cumulative" is dropped).
// Done the way the Questions tab does it: the live Profile questions are archived as a snapshot and a new live
// version takes their place. Safe to run again.
// Usage: DATABASE_URL=... node scripts/update-gpa-text.mjs
import pg from "pg";

const HE = "מהו הממוצע שלכם? (אם אין עדיין, הזינו 0)";
const AR = "ما هو معدلك حتى الآن؟ (إن لم يكن لديك بعد، أدخل 0)";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
await client.query("BEGIN");
const { rows: [q] } = await client.query("SELECT text FROM questions WHERE id = 'q_gpa' FOR UPDATE");
if (q.text.he === HE && q.text.ar === AR) { console.log("GPA wording already up to date"); await client.query("ROLLBACK"); process.exit(0); }
const text = { ...q.text, he: HE, ar: AR };
const before = (await client.query(
  `SELECT id, type, text, options AS opts, core, required, answer_key AS key FROM questions WHERE scope = 'Profile' AND NOT retired ORDER BY position, id`)).rows;
const old = (await client.query("SELECT id FROM question_sets WHERE scope = 'Profile' AND status = 'live'")).rows[0];
await client.query("UPDATE question_sets SET status = 'archived', questions = $2 WHERE id = $1", [old.id, JSON.stringify(before)]);
const n = (await client.query("SELECT count(*)::int AS n FROM question_sets WHERE scope = 'Profile'")).rows[0].n;
await client.query("INSERT INTO question_sets (scope, name, status, based_on, published_at) VALUES ('Profile', $1, 'live', $2, now())", [`Version ${n + 1}`, old.id]);
await client.query("UPDATE questions SET text = $1 WHERE id = 'q_gpa'", [JSON.stringify(text)]);
await client.query("INSERT INTO audit_log (actor, action, target) VALUES ('system', 'question version published', $1)", [`Profile Version ${n + 1} (GPA wording)`]);
await client.query("COMMIT");
console.log(`GPA wording updated; profile questions are now Version ${n + 1}`);
process.exit(0);

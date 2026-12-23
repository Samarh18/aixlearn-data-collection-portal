// One-time upgrade: adds the faculties and programs that appear in the course list but were missing from the profile's
// faculty question. Done the way the Questions tab does it: the live Profile questions are archived as a snapshot and a
// new live version takes their place, so old answers keep their version. Safe to run again.
// Usage: DATABASE_URL=... node scripts/add-faculties.mjs
import pg from "pg";

const NEW = [
  { v: "Applied Science (Jacobs-Cornell)", he: "מדע יישומי (ג'ייקובס-קורנל)", ar: "العلوم التطبيقية (جاكوبس-كورنيل)" },
  { v: "Nano-science & Nano-technology", he: "ננו-מדעים וננו-טכנולוגיה", ar: "علوم وتقنيات النانو" },
  { v: "Autonomous Systems & Robotics", he: "מערכות אוטונומיות ורובוטיקה", ar: "الأنظمة المستقلة والروبوتات" },
  { v: "Energy", he: "תוכנית האנרגיה", ar: "الطاقة" },
  { v: "Marine Engineering", he: "הנדסה ימית", ar: "الهندسة البحرية" },
].map(o => ({ ...o, en: o.v, locked: false }));

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
await client.query("BEGIN");
const { rows: [q] } = await client.query("SELECT options FROM questions WHERE id = 'q_faculty' FOR UPDATE");
const have = new Set(q.options.map(o => o.v));
const add = NEW.filter(o => !have.has(o.v));
if (!add.length) { console.log("faculties already up to date"); await client.query("ROLLBACK"); process.exit(0); }
const options = [...q.options.filter(o => o.v !== "Other"), ...add, ...q.options.filter(o => o.v === "Other")];
const before = (await client.query(
  `SELECT id, type, text, options AS opts, core, required, answer_key AS key FROM questions WHERE scope = 'Profile' AND NOT retired ORDER BY position, id`)).rows;
const old = (await client.query("SELECT id FROM question_sets WHERE scope = 'Profile' AND status = 'live'")).rows[0];
await client.query("UPDATE question_sets SET status = 'archived', questions = $2 WHERE id = $1", [old.id, JSON.stringify(before)]);
const n = (await client.query("SELECT count(*)::int AS n FROM question_sets WHERE scope = 'Profile'")).rows[0].n;
await client.query("INSERT INTO question_sets (scope, name, status, based_on, published_at) VALUES ('Profile', $1, 'live', $2, now())", [`Version ${n + 1}`, old.id]);
await client.query("UPDATE questions SET options = $1 WHERE id = 'q_faculty'", [JSON.stringify(options)]);
await client.query("INSERT INTO audit_log (actor, action, target) VALUES ('system', 'question version published', $1)", [`Profile Version ${n + 1} (faculties added)`]);
await client.query("COMMIT");
console.log(`added ${add.length} faculties; profile questions are now Version ${n + 1}`);
process.exit(0);

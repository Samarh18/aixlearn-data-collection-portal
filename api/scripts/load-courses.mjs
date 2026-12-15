// Loads the Technion course list (data/courses.json) into a database. Safe to run again:
// it also brings an older database up to date (faculty columns, 8-digit numbers, no "target" flag).
// Courses already in the database are updated; courses a conversation points to are never removed.
// Usage: DATABASE_URL=... node scripts/load-courses.mjs
import { readFileSync } from "node:fs";
import pg from "pg";

const list = JSON.parse(readFileSync(new URL("../data/courses.json", import.meta.url), "utf8"));
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("ALTER TABLE courses ADD COLUMN IF NOT EXISTS faculty_en text");
  await client.query("ALTER TABLE courses ADD COLUMN IF NOT EXISTS faculty_he text");
  await client.query("ALTER TABLE courses DROP COLUMN IF EXISTS target");
  // Old sample courses (6-digit numbers) that no conversation uses go away.
  await client.query("DELETE FROM courses WHERE num !~ '^[0-9]{8}$' AND num NOT IN (SELECT course_num FROM submissions WHERE course_num IS NOT NULL)");
  await client.query("ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_num_check");
  await client.query("ALTER TABLE courses ADD CONSTRAINT courses_num_check CHECK (num ~ '^[0-9]{8}$')");
  await client.query("UPDATE courses SET faculty_en = '', faculty_he = '' WHERE faculty_en IS NULL");
  await client.query("ALTER TABLE courses ALTER COLUMN faculty_en SET NOT NULL, ALTER COLUMN faculty_he SET NOT NULL");
  await client.query(
    `INSERT INTO courses (num, name_en, name_he, faculty_en, faculty_he)
     SELECT * FROM jsonb_to_recordset($1::jsonb) AS c(num text, en text, he text, "facultyEn" text, "facultyHe" text)
     ON CONFLICT (num) DO UPDATE SET name_en = EXCLUDED.name_en, name_he = EXCLUDED.name_he,
       faculty_en = EXCLUDED.faculty_en, faculty_he = EXCLUDED.faculty_he`,
    [JSON.stringify(list)],
  );
  await client.query("COMMIT");
  const { rows } = await client.query("SELECT count(*)::int AS n FROM courses");
  console.log(`courses ready: ${rows[0].n}`);
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  await client.end();
}

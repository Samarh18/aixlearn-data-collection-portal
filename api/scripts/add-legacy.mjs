// One-time upgrade for a database made before the earlier waves (Qualtrics Feb/July 2026, Moodle) could be imported.
// Safe to run again. Usage:  DATABASE_URL=... node scripts/add-legacy.mjs   (an admin connection)
//
// What it changes (nothing is deleted, no rows are touched):
//  - participants: the email may be empty (earlier waves kept no addresses) + legacy_source
//  - profiles: year, faculty, gpa and previous_participation may be empty
//  - rounds, submissions.created_at, consents.given_at: may be empty (Moodle has no dates)
//  - submissions: purpose may be empty; new columns source and task; the portal's rules (course, exam period,
//    joint submission, 40-character course text) now apply to source = 'portal' only
//  - participant_tickets: only portal uploads earn tickets
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("ALTER TABLE participants ALTER COLUMN email DROP NOT NULL");
  await client.query("ALTER TABLE participants ADD COLUMN IF NOT EXISTS legacy_source text CHECK (legacy_source IN ('qualtrics','moodle'))");
  for (const column of ["year", "faculty", "gpa", "previous_participation"]) {
    await client.query(`ALTER TABLE profiles ALTER COLUMN ${column} DROP NOT NULL`);
  }
  await client.query("ALTER TABLE submissions ALTER COLUMN purpose DROP NOT NULL");
  // Moodle files have no dates yet: the round's dates, each file's date and the consent date may be empty.
  for (const [table, column] of [["rounds", "opens"], ["rounds", "closes"], ["submissions", "created_at"], ["consents", "given_at"]]) {
    await client.query(`ALTER TABLE ${table} ALTER COLUMN ${column} DROP NOT NULL`);
  }
  await client.query(`ALTER TABLE submissions
    ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'portal' CHECK (source IN ('portal','qualtrics-feb','qualtrics-july','moodle')),
    ADD COLUMN IF NOT EXISTS task text`);

  // Replace the portal-only rules (found by what they say, because they were created without names).
  const old = await client.query(
    `SELECT conname FROM pg_constraint WHERE conrelid = 'submissions'::regclass AND contype = 'c' AND (
       pg_get_constraintdef(oid) LIKE '%course_num IS NULL) <> (course_other IS NULL)%'
       OR pg_get_constraintdef(oid) LIKE '%purpose = ''Exam prep''%moed IS NOT NULL%'
       OR pg_get_constraintdef(oid) LIKE '%purpose = ''Assignment''%joint IS NOT NULL%'
       OR pg_get_constraintdef(oid) LIKE '%char_length(course_other)%')`);
  for (const { conname } of old.rows) await client.query(`ALTER TABLE submissions DROP CONSTRAINT "${conname}"`);
  for (const name of ["course_other_len", "course_rule", "moed_rule", "joint_rule", "course_both"]) {
    await client.query(`ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_${name}`);   // so a second run is harmless
  }
  await client.query(`ALTER TABLE submissions
    ADD CONSTRAINT submissions_course_other_len CHECK (char_length(course_other) BETWEEN 1 AND CASE WHEN source = 'portal' THEN 40 ELSE 200 END),
    ADD CONSTRAINT submissions_course_rule CHECK (source <> 'portal' OR (course_num IS NULL) <> (course_other IS NULL)),
    ADD CONSTRAINT submissions_moed_rule CHECK (source <> 'portal' OR (purpose = 'Exam prep') = (moed IS NOT NULL)),
    ADD CONSTRAINT submissions_joint_rule CHECK (source <> 'portal' OR (purpose = 'Assignment') = (joint IS NOT NULL)),
    ADD CONSTRAINT submissions_course_both CHECK (course_num IS NULL OR course_other IS NULL)`);

  await client.query(`CREATE OR REPLACE VIEW participant_tickets AS
    SELECT p.id AS participant_id,
           (count(s.id) + count(DISTINCT coalesce(a.text_sha256, a.sha256)))::integer AS tickets
    FROM participants p
    LEFT JOIN submissions s ON s.participant_id = p.id AND s.source = 'portal'
    LEFT JOIN assignment_files a ON a.submission_id = s.id
    GROUP BY p.id`);
  await client.query("COMMIT");
  console.log(`legacy support ready (replaced ${old.rowCount} old rule(s))`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

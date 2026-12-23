// One-time upgrade: finishing the general questionnaire earns one ticket (kept for good once earned).
// Adds surveys.completed_at, fills it for questionnaires that are complete today, and updates the tickets view.
// Safe to run again. Needs an admin connection. Usage: DATABASE_URL=... node scripts/add-survey-ticket.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
await client.query("ALTER TABLE surveys ADD COLUMN IF NOT EXISTS completed_at timestamptz");
const filled = await client.query(
  `UPDATE surveys SET completed_at = updated_at
   WHERE completed_at IS NULL AND NOT EXISTS (
     SELECT 1 FROM questions q WHERE q.scope = 'Survey' AND NOT q.retired AND q.required AND q.type <> 'note'
       AND (answers -> q.id IS NULL OR answers ->> q.id = '' OR answers -> q.id = '[]'::jsonb))`);
await client.query(`CREATE OR REPLACE VIEW participant_tickets AS
SELECT p.id AS participant_id,
       (count(s.id) + count(DISTINCT coalesce(a.text_sha256, a.sha256))
         + CASE WHEN p.legacy_source IS NULL AND coalesce((SELECT c.grades FROM consents c WHERE c.participant_id = p.id ORDER BY c.id DESC LIMIT 1), false)
                THEN 1 ELSE 0 END
         + CASE WHEN p.legacy_source IS NULL AND EXISTS (SELECT 1 FROM surveys v WHERE v.participant_id = p.id AND v.completed_at IS NOT NULL)
                THEN 1 ELSE 0 END)::integer AS tickets
FROM participants p
LEFT JOIN submissions s ON s.participant_id = p.id AND s.source = 'portal'
LEFT JOIN assignment_files a ON a.submission_id = s.id
GROUP BY p.id`);
console.log(`questionnaire ticket ready; ${filled.rowCount} existing completed questionnaire(s) marked`);
process.exit(0);

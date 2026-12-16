// One-time upgrade: agreeing to share the grades earns one more ticket (people from earlier waves excluded).
// Safe to run again. Needs an admin connection. Usage: DATABASE_URL=... node scripts/add-grades-ticket.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
await client.query(`CREATE OR REPLACE VIEW participant_tickets AS
SELECT p.id AS participant_id,
       (count(s.id) + count(DISTINCT coalesce(a.text_sha256, a.sha256))
         + CASE WHEN p.legacy_source IS NULL AND coalesce((SELECT c.grades FROM consents c WHERE c.participant_id = p.id ORDER BY c.id DESC LIMIT 1), false)
                THEN 1 ELSE 0 END)::integer AS tickets
FROM participants p
LEFT JOIN submissions s ON s.participant_id = p.id AND s.source = 'portal'
LEFT JOIN assignment_files a ON a.submission_id = s.id
GROUP BY p.id`);
console.log("tickets view updated");
process.exit(0);

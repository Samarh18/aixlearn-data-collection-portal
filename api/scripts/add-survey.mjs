// One-time upgrade for a database made before the general questionnaire existed: allows the new question kinds,
// adds the answers table and the questionnaire's questions. Safe to run again. Needs an admin connection.
// Usage: DATABASE_URL=... node scripts/add-survey.mjs
import pg from "pg";
import { addSurveyQuestions } from "../db/survey-questions.mjs";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_scope_check");
  await client.query("ALTER TABLE questions ADD CONSTRAINT questions_scope_check CHECK (scope IN ('Profile','Each upload','Survey'))");
  await client.query("ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_type_check");
  await client.query("ALTER TABLE questions ADD CONSTRAINT questions_type_check CHECK (type IN ('choice','multi','text','number','course','note'))");
  await client.query(`CREATE TABLE IF NOT EXISTS surveys (
    participant_id bigint PRIMARY KEY REFERENCES participants ON DELETE CASCADE,
    answers        jsonb NOT NULL DEFAULT '{}',
    updated_at     timestamptz NOT NULL DEFAULT now())`);
  const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'aixapp'");
  if (role.rowCount) await client.query("GRANT SELECT, INSERT, UPDATE, DELETE ON surveys TO aixapp");
  await client.query("ALTER TABLE questions ADD COLUMN IF NOT EXISTS answer_key jsonb");
  const added = await addSurveyQuestions(client);
  await client.query("COMMIT");
  console.log(`questionnaire ready: ${added} question(s) added${role.rowCount ? ", aixapp granted" : ""}`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

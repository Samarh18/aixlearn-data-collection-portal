// Adds the per-conversation questions to a database. Safe to run again.
// Usage: DATABASE_URL=... node scripts/add-conversation-questions.mjs
import pg from "pg";
import { addConversationQuestions } from "../db/conversation-questions.mjs";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  console.log(`${await addConversationQuestions(client)} question(s) added`);
} finally {
  await client.end();
}

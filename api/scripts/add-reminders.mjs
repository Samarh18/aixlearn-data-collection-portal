// One-time upgrade: students can ask for weekly emails reminding them to upload. Safe to run again. Needs an admin connection.
// Usage: DATABASE_URL=... node scripts/add-reminders.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
await client.query("ALTER TABLE participants ADD COLUMN IF NOT EXISTS remind_uploads boolean NOT NULL DEFAULT false");
await client.query("ALTER TABLE participants ADD COLUMN IF NOT EXISTS reminded_at timestamptz");
console.log("reminders ready");
process.exit(0);

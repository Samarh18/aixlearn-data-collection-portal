// Adds the drawn-signature column to consents on an existing database. Safe to run again.
// Usage: DATABASE_URL=... node scripts/add-signature.mjs
import pg from "pg";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query("ALTER TABLE consents ADD COLUMN IF NOT EXISTS signature bytea");
console.log("consents.signature ready");
await client.end();

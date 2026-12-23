// One-time upgrade: partners named on joint assignments are kept as research codes (the same code a participant has),
// not as email addresses. Safe to run again. Needs an admin connection and the pseudonym key.
// Usage: DATABASE_URL=... PSEUDONYM_KEY=... node scripts/add-partner-codes.mjs
import { createHmac } from "node:crypto";
import pg from "pg";

const key = (process.env.PSEUDONYM_KEY ?? "").trim();
if (!/^[0-9a-f]{64}$/i.test(key)) { console.error("PSEUDONYM_KEY must be 64 hex characters"); process.exit(1); }
const code = email => "P_" + createHmac("sha256", Buffer.from(key, "hex")).update(email.trim().toLowerCase()).digest("hex");

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
const has = (await client.query("SELECT 1 FROM information_schema.columns WHERE table_name = 'partners' AND column_name = 'email'")).rowCount === 1;
if (!has) { console.log("partners already hold codes"); process.exit(0); }
await client.query("BEGIN");
await client.query("ALTER TABLE partners ADD COLUMN code text");
const { rows } = await client.query("SELECT submission_id, email FROM partners");
for (const r of rows) await client.query("UPDATE partners SET code = $3 WHERE submission_id = $1 AND email = $2", [r.submission_id, r.email, code(r.email)]);
await client.query("ALTER TABLE partners DROP CONSTRAINT partners_pkey");
await client.query("DROP INDEX IF EXISTS partners_email_idx");
await client.query("ALTER TABLE partners DROP COLUMN email");
await client.query("ALTER TABLE partners ALTER COLUMN code SET NOT NULL");
await client.query("ALTER TABLE partners ADD CONSTRAINT partners_code_check CHECK (code ~ '^P_[0-9a-f]{64}$')");
await client.query("ALTER TABLE partners ADD PRIMARY KEY (submission_id, code)");
await client.query("CREATE INDEX partners_code_idx ON partners (code)");
await client.query("COMMIT");
console.log(`partners converted to codes: ${rows.length} row(s)`);
process.exit(0);

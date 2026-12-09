// One-time upgrade for a database made before research codes existed: adds participants.code and fills it in.
// Safe to run again. Usage (the key is never printed):
//   DATABASE_URL=... PSEUDONYM_KEY=... node scripts/add-codes.mjs
import pg from "pg";
import { createHmac } from "node:crypto";

const hex = (process.env.PSEUDONYM_KEY ?? "").trim();
if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("PSEUDONYM_KEY must be 64 hex characters");
const key = Buffer.from(hex, "hex");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("ALTER TABLE participants ADD COLUMN IF NOT EXISTS code text");
  const { rows } = await client.query("SELECT id, email FROM participants WHERE code IS NULL");
  for (const { id, email } of rows) {
    const code = "P_" + createHmac("sha256", key).update(email.trim().toLowerCase()).digest("hex");
    await client.query("UPDATE participants SET code = $1 WHERE id = $2", [code, id]);
  }
  await client.query("ALTER TABLE participants ALTER COLUMN code SET NOT NULL");
  await client.query("ALTER TABLE participants DROP CONSTRAINT IF EXISTS participants_code_key");
  await client.query("ALTER TABLE participants ADD CONSTRAINT participants_code_key UNIQUE (code)");
  await client.query("ALTER TABLE participants DROP CONSTRAINT IF EXISTS participants_code_check");
  await client.query("ALTER TABLE participants ADD CONSTRAINT participants_code_check CHECK (code ~ '^P_[0-9a-f]{64}$')");
  await client.query("COMMIT");
  console.log(`codes added for ${rows.length} participant(s)`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

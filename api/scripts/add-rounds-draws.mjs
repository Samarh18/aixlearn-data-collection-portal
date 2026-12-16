// One-time upgrade: rounds and lottery draws are saved by the server. Makes sure the app's database role may use the tables.
// Safe to run again. Needs an admin connection. Usage: DATABASE_URL=... node scripts/add-rounds-draws.mjs
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'aixapp'");
if (role.rowCount) {
  await client.query("GRANT SELECT, INSERT, UPDATE ON rounds TO aixapp");
  await client.query("GRANT SELECT, INSERT, UPDATE, DELETE ON draws, draw_winners TO aixapp");
}
const check = await client.query(
  `SELECT t, has_table_privilege('aixapp', t, 'INSERT') AS ins FROM unnest(ARRAY['rounds','draws','draw_winners']) AS t`);
console.log("rounds and draws ready", JSON.stringify(check.rows));
process.exit(0);

// Loads the private old-waves/ folder (made by legacy-import.mjs --export) into a database and its file storage.
// Safe to run again: what is already there is skipped. Needs add-legacy.mjs (or a database made from schema.sql) first.
//   DATABASE_URL=... STORAGE_CONNECTION=... node scripts/legacy-load.mjs [old-waves folder]
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { store } from "./legacy-store.mjs";

const dir = process.argv[2] ?? fileURLToPath(new URL("../../old-waves", import.meta.url));
if (!existsSync(join(dir, "manifest.json"))) { console.log(`No old-waves data in ${dir}: nothing to load.`); process.exit(0); }
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const people = manifest.people;
const rows = manifest.conversations.map(c => ({ ...c, person: people[c.person], blob: readFileSync(join(dir, "conversations", `${c.hex}.txt`)) }));
const ok = await store(rows, { databaseUrl: process.env.DATABASE_URL, storageConnection: process.env.STORAGE_CONNECTION });
process.exit(ok ? 0 : 1);

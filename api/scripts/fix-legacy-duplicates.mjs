// Old-wave conversations that were sent twice: the importer kept one copy, and now also takes the exam sitting and the
// real course number from the dropped copy when the kept copy lacked them. This brings rows that were loaded earlier
// in line. Reads a manifest made by legacy-import.mjs --export. Only fills what is empty (sitting) or typed text
// (course). Safe to run again.
//   DATABASE_URL=... node scripts/fix-legacy-duplicates.mjs <manifest.json>
import { readFileSync } from "node:fs";
import pg from "pg";
const m = JSON.parse(readFileSync(process.argv[2], "utf8"));
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const courseNums = new Set((await client.query("SELECT num FROM courses")).rows.map(r => r.num));
let sittings = 0, courses = 0;
for (const c of m.conversations) {
  const hash = Buffer.from(c.hex, "hex");
  if (c.moed && c.purpose === "Exam prep")
    sittings += (await client.query(`UPDATE submissions SET moed = $1 WHERE text_sha256 = $2 AND moed IS NULL AND purpose = 'Exam prep' AND source <> 'portal'`, [c.moed, hash])).rowCount;
  if (c.courseNumber) {                                               // same rule as the loader
    const number = /^\d{6}$/.test(c.courseNumber) ? `0${c.courseNumber.slice(0, 3)}0${c.courseNumber.slice(3)}` : c.courseNumber;
    const asCourse = courseNums.has(number);
    courses += (await client.query(`UPDATE submissions SET course_num = $1, course_other = $2 WHERE text_sha256 = $3 AND course_num IS NULL AND source <> 'portal' AND course_other IS DISTINCT FROM $2 AND ($1::text IS NOT NULL OR course_other IS NOT NULL)`,
      [asCourse ? number : null, asCourse ? null : c.course_other, hash])).rowCount;
  }
}
console.log("sittings set:", sittings, "| courses set:", courses);
await client.end();
process.exit(0);

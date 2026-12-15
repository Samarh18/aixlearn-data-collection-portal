// Puts the earlier waves' conversations and people into a database and its file storage. Used by legacy-import.mjs
// (to check the result of an import) and legacy-load.mjs (to load the local old-waves/ folder).
//
// A "row" is one conversation: { hex, blob, source, round, task, date, course_num..., result, person }.
// A person is { code | null, legacy, anon, files: [{ wave, date }], profile }. No names, emails or Qualtrics ids anywhere.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import pg from "pg";

const { checkText, decodeText } = createRequire(import.meta.url)("../dist/lib/transcript.js");

export const WAVE = {
  feb: { round: "FEB26", source: "qualtrics-feb", consent: "qualtrics-feb-2026", folder: "feb_2026", name: { en: "Qualtrics February 2026 (pre-portal)", he: "Qualtrics פברואר 2026 (לפני הפורטל)", ar: "Qualtrics فبراير 2026 (قبل البوابة)" } },
  july: { round: "JUL26", source: "qualtrics-july", consent: "qualtrics-july-2026", folder: "july_2026", name: { en: "Qualtrics July 2026 (pre-portal)", he: "Qualtrics יולי 2026 (לפני הפורטל)", ar: "Qualtrics يوليو 2026 (قبل البوابة)" } },
  moodle: { round: "MOODLE26", source: "moodle", consent: "moodle-2026", name: { en: "Moodle pre-portal", he: "Moodle (לפני הפורטל)", ar: "Moodle (قبل البوابة)" } },
};
export const ANY_TURNS = { minStudent: 0, minModel: 0 };      // the portal's minimum number of turns does not apply to earlier waves
export const fingerprint = text => createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest();
const sha = data => createHash("sha256").update(data).digest();
const ORDER = { feb: 0, july: 1, moodle: 2 };

// The numbers the self-check later compares, from a file checker result.
export const summary = r => ({
  turns: r.turns.length, format: r.format, studentTurns: r.studentTurns, modelTurns: r.modelTurns, studentWords: r.studentWords,
  modelWords: r.modelWords, studentLabels: r.delimiters.student, modelLabels: r.delimiters.model, warnings: r.warnings,
});

// One transaction for the database. Files are saved first and removed again if anything fails. Safe to run again:
// conversations that are already there (same text) are skipped.
export async function store(rows, { databaseUrl, storageConnection }) {
  const { BlobServiceClient } = await import("@azure/storage-blob");
  const container = BlobServiceClient.fromConnectionString(storageConnection).getContainerClient("uploads");
  await container.createIfNotExists();
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  const uploaded = [];
  let counts = null;
  try {
    const ready = await client.query("SELECT 1 FROM information_schema.columns WHERE table_name = 'submissions' AND column_name = 'source'");
    if (!ready.rowCount) throw new Error("run scripts/add-legacy.mjs first");
    const have = new Set((await client.query("SELECT encode(text_sha256, 'hex') AS h FROM submissions")).rows.map(r => r.h));
    const fresh = rows.filter(r => !have.has(r.hex));
    console.log(`Already in the database: ${rows.length - fresh.length}. To add now: ${fresh.length}.`);

    const paths = new Map();
    let next = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (next < fresh.length) {
        const r = fresh[next++], path = `conversations/${randomUUID()}.txt`;
        await container.getBlockBlobClient(path).uploadData(r.blob);
        uploaded.push(path); paths.set(r, path);
      }
    }));

    await client.query("BEGIN");
    for (const w of Object.values(WAVE)) {
      // Moodle files have no dates: left empty (to be filled in later).
      const dates = rows.filter(r => r.source === w.source && r.date).map(r => r.date).sort();
      await client.query(`INSERT INTO rounds (id, name, opens, closes, is_open) VALUES ($1,$2,$3,$4,false)
        ON CONFLICT (id) DO UPDATE SET opens = coalesce(rounds.opens, EXCLUDED.opens), closes = coalesce(rounds.closes, EXCLUDED.closes)`,
        [w.round, JSON.stringify(w.name), dates[0]?.slice(0, 10) ?? null, dates.at(-1)?.slice(0, 10) ?? null]);
    }
    const courseNums = new Set((await client.query("SELECT num FROM courses")).rows.map(r => r.num));
    const ids = new Map();
    for (const r of fresh) {
      const p = r.person;
      if (!ids.has(p)) {
        const code = p.code ?? `P_${randomBytes(32).toString("hex")}`;
        let id = (await client.query("SELECT id FROM participants WHERE code = $1", [code])).rows[0]?.id;
        if (!id) {
          const waves = [...new Set(p.files.map(f => f.wave))].sort((a, b) => ORDER[a] - ORDER[b]);
          id = (await client.query("INSERT INTO participants (code, joined_round, legacy_source) VALUES ($1,$2,$3) RETURNING id", [code, WAVE[waves[0]].round, p.legacy])).rows[0].id;
          for (const w of waves) {
            const when = p.files.filter(f => f.wave === w && f.date).map(f => f.date).sort()[0];
            await client.query(
              `INSERT INTO consents (participant_id, version, language, participate, grades, recontact, given_at)
               VALUES ($1,$2,'he',true,true,false, CASE WHEN $2 = 'moodle-2026' THEN NULL ELSE coalesce(($3::text)::timestamp AT TIME ZONE 'Asia/Jerusalem', now()) END)`,
              [id, WAVE[w].consent, when ?? null]);
          }
          const f = p.profile;
          if (f && (f.year || f.faculty || f.gpa !== null || f.prev)) {
            await client.query(
              "INSERT INTO profiles (participant_id, year, year_other, faculty, faculty_other, gpa, previous_participation) VALUES ($1,$2,$3,$4,$5,$6,$7)",
              [id, f.year, f.year_other, f.faculty, f.faculty_other, f.gpa, f.prev]);
          }
        }
        ids.set(p, id);
      }
      // The earlier waves wrote 6-digit numbers (234114); the portal's list uses 8 digits (02340114).
      const number = /^\d{6}$/.test(r.courseNumber ?? "") ? `0${r.courseNumber.slice(0, 3)}0${r.courseNumber.slice(3)}` : r.courseNumber;
      const res = r.res, asCourse = number && courseNums.has(number);
      await client.query(
        `INSERT INTO submissions (participant_id, round_id, course_num, course_other, tool, tool_other, purpose, moed, turns, format,
           student_turns, model_turns, student_words, model_words, student_labels, model_labels, warnings, text_sha256, blob_path,
           created_at, source, task)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,
           CASE WHEN $21 = 'moodle' THEN NULL ELSE coalesce(($20::text)::timestamp AT TIME ZONE 'Asia/Jerusalem', now()) END, $21,$22)`,
        [ids.get(p), r.round, asCourse ? number : null, asCourse ? null : r.course_other, r.tool, r.tool_other, r.purpose, r.moed,
          res.turns, res.format, res.studentTurns, res.modelTurns, res.studentWords, res.modelWords, res.studentLabels, res.modelLabels,
          res.warnings, Buffer.from(r.hex, "hex"), paths.get(r), r.date, r.source, r.task]);
    }
    // Checks before saving: every number must match the plan.
    counts = Object.fromEntries((await client.query("SELECT source, count(*)::int AS n FROM submissions GROUP BY source")).rows.map(r => [r.source, r.n]));
    for (const w of Object.values(WAVE)) {
      const want = rows.filter(r => r.source === w.source).length;
      if ((counts[w.source] ?? 0) !== want) throw new Error(`${w.source}: ${counts[w.source] ?? 0} in the database, ${want} planned`);
    }
    await client.query("COMMIT");
    console.log("Saved:", JSON.stringify(counts));
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    for (const path of uploaded) await container.getBlockBlobClient(path).deleteIfExists().catch(() => {});
    console.error("Nothing was saved:", error.message);
    await client.end();
    return false;
  }

  // Read every saved file back and compare it with what the database says.
  const { rows: saved } = await client.query("SELECT id, blob_path, text_sha256, turns, student_turns, model_turns FROM submissions WHERE source <> 'portal'");
  let bad = 0;
  for (const r of saved) {
    const text = decodeText(await container.getBlockBlobClient(r.blob_path).downloadToBuffer());
    const c = checkText(text.text, null, ANY_TURNS);
    if ((text.problem && text.problem !== "encoding") || !fingerprint(text.text).equals(r.text_sha256) || c.turns.length !== r.turns || c.studentTurns !== r.student_turns || c.modelTurns !== r.model_turns) { bad++; console.error("MISMATCH", r.id); }
  }
  await client.end();
  console.log(`Read back ${saved.length} files: ${bad ? bad + " problems" : "all match"}.`);
  return bad === 0;
}

import { createHash } from "node:crypto";
import { db } from "../db";
import { getFile, listFiles } from "./storage";
import { loadLabels } from "./checks";
import { checkText, decodeText, Labels } from "./transcript";
import { sidOf } from "./records";

// The self-check: read every stored file again, run the file checker on it, and compare with what was saved
// at upload (counts, labels, warnings, fingerprint). Expected result: no problems.

export type Problem = { sid: string; issue: string };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sha = (data: Uint8Array | string) => createHash("sha256").update(data).digest();

async function inspect(row: Record<string, any>, labels: Labels): Promise<string[]> {
  const issues: string[] = [];
  let bytes: Buffer | null = null;
  try { bytes = await getFile(row.blob_path); } catch { issues.push("the stored conversation file is missing or cannot be read"); }
  if (bytes) {
    const { text, problem } = decodeText(bytes);
    if (problem && (row.source === "portal" || problem === "empty")) issues.push(`the stored file now reads as "${problem}"`);
    if (!sha(text.replace(/\s+/g, " ").trim()).equals(row.text_sha256)) issues.push("the file's text no longer matches the fingerprint saved at upload");
    const r = checkText(text, row.source === "portal" ? problem : null, undefined, labels);
    const differs = (name: string, stored: unknown, now: unknown) => { if (!same(stored, now)) issues.push(`${name}: saved ${JSON.stringify(stored)}, now ${JSON.stringify(now)}`); };
    differs("turns", row.turns, r.turns.length);
    differs("student turns", row.student_turns, r.studentTurns);
    differs("AI turns", row.model_turns, r.modelTurns);
    differs("student words", row.student_words, r.studentWords);
    differs("AI words", row.model_words, r.modelWords);
    differs("speaker labels (student)", row.student_labels, r.delimiters.student);
    differs("speaker labels (AI)", row.model_labels, r.delimiters.model);
    differs("warnings", row.warnings, r.warnings);
  }
  if (row.pdf_path) {
    try {
      if (!sha(await getFile(row.pdf_path)).equals(row.pdf_sha256)) issues.push("the assignment PDF no longer matches the fingerprint saved at upload");
    } catch { issues.push("the stored assignment PDF is missing or cannot be read"); }
  }
  return issues;
}

// Stops starting new files after budgetMs (a manual run has to finish within the website's time limit).
export async function runHealthCheck(trigger: "daily" | "manual", budgetMs: number) {
  const started = Date.now(), deadline = started + budgetMs;
  const { rows } = await db().query(
    `SELECT s.id, s.source, s.blob_path, s.text_sha256, s.turns, s.student_turns, s.model_turns, s.student_words, s.model_words,
            s.student_labels, s.model_labels, s.warnings, a.blob_path AS pdf_path, a.sha256 AS pdf_sha256
     FROM submissions s LEFT JOIN assignment_files a ON a.submission_id = s.id ORDER BY s.id`);
  const problems: Problem[] = [];
  const labels = await loadLabels();
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < rows.length && Date.now() < deadline) {
      const row = rows[next++];
      let issues: string[];
      try { issues = await inspect(row, labels); } catch (error) { issues = [`the check itself failed: ${(error as Error).message}`]; }
      for (const issue of issues) problems.push({ sid: sidOf(row.id), issue });
    }
  }));
  const checked = next;

  // Files in storage that no record points to (ignoring very recent ones: an upload saves the file first).
  let orphans: number | null = null;
  if (checked === rows.length) {
    const known = new Set((await db().query(
      `SELECT blob_path FROM submissions UNION SELECT blob_path FROM assignment_files UNION SELECT blob_path FROM blob_deletions`)).rows.map(r => r.blob_path));
    const cutoff = Date.now() - 60 * 60 * 1000;
    orphans = (await listFiles()).filter(f => !known.has(f.name) && f.modified.getTime() < cutoff).length;
    if (orphans) problems.push({ sid: "—", issue: `${orphans} file(s) in storage have no record pointing to them` });
  }
  problems.sort((a, b) => a.sid.localeCompare(b.sid));
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const saved = await db().query(
    `INSERT INTO health_checks (trigger, files_total, files_checked, problem_count, problems, orphan_files, seconds)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [trigger, rows.length, checked, problems.length, JSON.stringify(problems.slice(0, 200)), orphans, seconds]);
  await db().query("DELETE FROM health_checks WHERE ran_at < now() - interval '90 days'");
  return { id: saved.rows[0].id as number, filesTotal: rows.length, filesChecked: checked, problemCount: problems.length, seconds };
}

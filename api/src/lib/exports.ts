import { db } from "../db";
import { loadSubmissions, shortCodeMap, sidOf } from "./records";
import { getFile } from "./storage";
import { countWords, decodeText, parseTranscript } from "./transcript";

// The downloads in the researcher dashboard. Every column name follows the words the website uses.
// No names, emails or ID numbers are ever included: students are only their code.

type Cell = string | number | boolean | null | undefined;

export const csvText = (rows: Cell[][]): string =>
  rows.map(r => r.map(v => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n") + (rows.length ? "\r\n" : "");

const customQuestions = async (scope: "Profile" | "Each upload") =>
  (await db().query("SELECT id FROM questions WHERE NOT core AND scope = $1 ORDER BY position, id", [scope])).rows.map(r => r.id as string);

const names = async () => ({
  courses: new Map((await db().query("SELECT num, name_en FROM courses")).rows.map(r => [r.num, r.name_en])),
  rounds: new Map((await db().query("SELECT id, name->>'en' AS name FROM rounds")).rows.map(r => [r.id, r.name ?? r.id])),
  codes: new Map((await db().query("SELECT id, code FROM participants")).rows.map(r => [`P${r.id}`, r.code])),
});

export const parseIds = (values: unknown, prefix: "S" | "P"): number[] | null => {
  if (!Array.isArray(values) || values.length > 500) return null;
  const out = values.map(v => new RegExp(`^${prefix}(\\d{1,15})$`).exec(String(v))?.[1]);
  return out.every(Boolean) ? out.map(Number) : null;
};

export async function conversationsCsv(ids: number[], header: boolean): Promise<string> {
  const [custom, n, list] = [await customQuestions("Each upload"), await names(), await loadSubmissions(undefined, ids)];
  const rows: Cell[][] = header ? [[
    "participant_id", "short_code", "submission_id", "file_name", "round", "date", "course_number", "course_name", "course_other",
    "ai_tool", "ai_tool_other", "purpose", "exam_sitting", "exam_sitting_reason", "exam_sitting_reason_other",
    "submitted_with_partner", "partner_participant_ids", "partners_not_registered", "has_assignment_pdf",
    "total_turns", "student_turns", "model_turns", "total_words", "student_words", "model_words", "warnings", ...custom,
  ]] : [];
  for (const s of list) {
    rows.push([
      s.code, s.short, s.sid, s.file, n.rounds.get(s.round) ?? s.round, s.date, s.course, n.courses.get(s.course) ?? "", s.courseText,
      s.tool, s.toolOther, s.purpose, s.purpose === "Exam prep" ? s.moed : "", s.reason, s.reasonOther,
      s.partner, s.partnerPids.map(p => n.codes.get(p) ?? "").join(";"), s.partner === "Yes" ? s.unregistered.length : "", s.pdf ? "Yes" : "No",
      s.turns, s.studentTurns, s.modelTurns, s.studentWords + s.modelWords, s.studentWords, s.modelWords, (s.warnings ?? []).join("; "),
      ...custom.map(q => (s.custom ?? {})[q]),
    ]);
  }
  return csvText(rows);
}

// The text of each stored file, exactly as the checker read it (so Hebrew and Arabic come out right).
export async function readConversations(ids: number[]) {
  const list = await loadSubmissions(undefined, ids);
  const out: { sid: string; file: string; text: string; s: (typeof list)[number] }[] = [];
  for (let i = 0; i < list.length; i += 10) {
    const part = list.slice(i, i + 10);
    const blobs = (await db().query("SELECT id, blob_path FROM submissions WHERE id = ANY($1)", [part.map(s => Number(s.sid.slice(1)))])).rows;
    const path = new Map(blobs.map(b => [sidOf(b.id), b.blob_path as string]));
    const texts = await Promise.all(part.map(async s => decodeText(await getFile(path.get(s.sid)!)).text));
    part.forEach((s, j) => out.push({ sid: s.sid, file: s.file, text: texts[j], s }));
  }
  return out;
}

export async function turnsCsv(ids: number[], header: boolean): Promise<string> {
  const n = await names();
  const rows: Cell[][] = header ? [[
    "turn_id", "participant_id", "submission_id", "file_name", "round", "purpose", "exam_sitting", "course_number", "course_name",
    "turn_index", "category", "category_turn_index", "word_count", "text", "code", "notes",
  ]] : [];
  for (const { file, text, s } of await readConversations(ids)) {
    const seen = { student: 0, model: 0 };
    parseTranscript(text).turns.forEach(([who, body], i) => {
      rows.push([
        `${file.replace(/\.txt$/, "")}-${i + 1}`, s.code, s.sid, file, n.rounds.get(s.round) ?? s.round, s.purpose,
        s.purpose === "Exam prep" ? s.moed : "", s.course, n.courses.get(s.course) ?? "",
        i + 1, who, ++seen[who], countWords(body), body, "", "",
      ]);
    });
  }
  return csvText(rows);
}

export async function participantsCsv(ids: number[], header: boolean): Promise<string> {
  const custom = await customQuestions("Profile");
  const { rows: list } = await db().query(
    `SELECT p.id, p.code, p.joined_round AS round, f.faculty, f.faculty_other, f.year, f.year_other, f.gpa::float AS gpa,
            f.previous_participation AS prev, f.custom, c.grades, c.recontact,
            (SELECT count(*) FROM submissions s WHERE s.participant_id = p.id)::int AS conversations
     FROM participants p JOIN profiles f ON f.participant_id = p.id
     JOIN LATERAL (SELECT grades, recontact FROM consents WHERE participant_id = p.id ORDER BY id DESC LIMIT 1) c ON true
     WHERE p.id = ANY($1) ORDER BY p.id`, [ids]);
  const n = await names();
  const codes = await shortCodeMap();
  const rows: Cell[][] = header ? [[
    "participant_id", "short_code", "round", "faculty", "faculty_other", "year", "year_other", "gpa", "previous_participation",
    "consent_grades", "recontact", "conversations", ...custom,
  ]] : [];
  for (const p of list) {
    rows.push([p.code, codes.get(p.code) ?? p.code, n.rounds.get(p.round) ?? p.round, p.faculty, p.faculty_other, p.year, p.year_other,
      p.gpa, p.prev, p.grades, p.recontact, p.conversations, ...custom.map(q => (p.custom ?? {})[q])]);
  }
  return csvText(rows);
}

import { db } from "../db";
import { loadSubmissions, shortCodeMap, sidOf } from "./records";
import { getFile } from "./storage";
import { loadLabels } from "./checks";
import { countWords, decodeText, parseTranscript } from "./transcript";

// The downloads in the researcher dashboard. Every column name follows the words the website uses.
// No names, emails or ID numbers are ever included: students are only their code.

type Cell = string | number | boolean | null | undefined;

// Text a spreadsheet would run as a formula (starting with = + - @ or a tab) gets a leading apostrophe; plain numbers are left alone.
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s) ? `'${s}` : s);

export const csvText = (rows: Cell[][]): string =>
  rows.map(r => r.map(v => {
    const s = v === null || v === undefined ? "" : typeof v === "string" ? safe(v) : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n") + (rows.length ? "\r\n" : "");

// The researchers' own questions as columns: one per question, plus one for the typed text of "Other" where it exists.
type Column = { id: string; other: boolean };
const customQuestions = async (scope: "Profile" | "Each upload" | "Survey"): Promise<Column[]> =>
  (await db().query("SELECT id, options FROM questions WHERE NOT core AND scope = $1 AND type <> 'note' ORDER BY position, id", [scope]))
    .rows.map(r => ({ id: r.id as string, other: (r.options as { v: string }[]).some(o => o.v === "Other") }));
const headers = (columns: Column[]) => columns.flatMap(c => (c.other ? [c.id, `${c.id}_other`] : [c.id]));
const cells = (answers: Record<string, unknown> | null | undefined, columns: Column[]): Cell[] =>
  columns.flatMap(c => {
    const a = (answers ?? {})[c.id];
    return [Array.isArray(a) ? a.join(";") : (a as Cell), ...(c.other ? [(answers ?? {})[`${c.id}_other`] as Cell] : [])];
  });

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
  // The version of the per-conversation questions each conversation was answered under.
  const versions = new Map((await db().query(
    "SELECT s.id, q.name FROM submissions s JOIN question_sets q ON q.id = s.question_set WHERE s.id = ANY($1)", [ids])).rows.map(r => [sidOf(r.id), r.name as string]));
  const rows: Cell[][] = header ? [[
    "participant_id", "short_code", "submission_id", "file_name", "source", "moodle_task", "round", "date", "course_number", "course_name", "course_other",
    "ai_tool", "ai_tool_other", "purpose", "exam_sitting", "exam_sitting_reason", "exam_sitting_reason_other",
    "assignment_number", "submitted_with_partner", "partner_participant_ids", "partners_not_registered", "has_assignment_pdf",
    "total_turns", "student_turns", "model_turns", "total_words", "student_words", "model_words", "warnings", "question_version", ...headers(custom),
  ]] : [];
  for (const s of list) {
    rows.push([
      s.code, s.short, s.sid, s.file, s.source, s.task, n.rounds.get(s.round) ?? s.round, s.date, s.course, n.courses.get(s.course) ?? "", s.courseText,
      s.tool, s.toolOther, s.purpose, s.purpose === "Exam prep" ? s.moed : "", s.reason, s.reasonOther,
      s.assignmentNo ?? "", s.partner, s.partnerPids.map(p => n.codes.get(p) ?? "").join(";"), s.partner === "Yes" ? s.unregisteredCount : "", s.pdf ? "Yes" : "No",
      s.turns, s.studentTurns, s.modelTurns, s.studentWords + s.modelWords, s.studentWords, s.modelWords, (s.warnings ?? []).join("; "), versions.get(s.sid) ?? "",
      ...cells(s.custom, custom),
    ]);
  }
  return csvText(rows);
}

// One row for each assignment PDF: which file it is and whose, so the PDFs can be matched to students.
export async function assignmentsCsv(ids: number[], header: boolean): Promise<string> {
  const [n, list] = [await names(), (await loadSubmissions(undefined, ids)).filter(s => s.pdf)];
  const rows: Cell[][] = header ? [[
    "pdf_file_name", "conversation_file_name", "participant_id", "short_code", "submission_id", "round", "date", "course_number", "course_name",
    "course_other", "assignment_number", "submitted_with_partner", "partner_short_codes",
  ]] : [];
  for (const s of list) {
    rows.push([
      s.pdf!.name, s.file, s.code, s.short, s.sid, n.rounds.get(s.round) ?? s.round, s.date, s.course, n.courses.get(s.course) ?? "", s.courseText,
      s.assignmentNo ?? "", s.partner, s.partnerPids.map(p => n.codes.get(p) ?? "").join(";"),
    ]);
  }
  return csvText(rows);
}

// The assignment PDFs themselves, as the students uploaded them (base64, one name each).
export async function readPdfs(ids: number[]) {
  const list = (await loadSubmissions(undefined, ids)).filter(s => s.pdf);
  const paths = (await db().query("SELECT submission_id, blob_path FROM assignment_files WHERE submission_id = ANY($1)", [list.map(s => Number(s.sid.slice(1)))])).rows;
  const path = new Map(paths.map(p => [sidOf(p.submission_id), p.blob_path as string]));
  return Promise.all(list.map(async s => ({ name: s.pdf!.name, data: (await getFile(path.get(s.sid)!)).toString("base64") })));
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

// `who` limits the file to one side of the conversation: the student's turns or the AI's.
export async function turnsCsv(ids: number[], header: boolean, who?: string): Promise<string> {
  const n = await names();
  const rows: Cell[][] = header ? [[
    "turn_id", "participant_id", "submission_id", "file_name", "round", "purpose", "exam_sitting", "course_number", "course_name",
    "turn_index", "category", "category_turn_index", "word_count", "text", "code", "notes",
  ]] : [];
  const labels = await loadLabels();
  for (const { file, text, s } of await readConversations(ids)) {
    const seen = { student: 0, model: 0 };
    parseTranscript(text, labels).turns.forEach(([side, body], i) => {
      const nth = ++seen[side];
      if ((who === "student" || who === "model") && side !== who) return;
      rows.push([
        `${file.replace(/\.txt$/, "")}-${i + 1}`, s.code, s.sid, file, n.rounds.get(s.round) ?? s.round, s.purpose,
        s.purpose === "Exam prep" ? s.moed : "", s.course, n.courses.get(s.course) ?? "",
        i + 1, side, nth, countWords(body), body, "", "",
      ]);
    });
  }
  return csvText(rows);
}

export async function participantsCsv(ids: number[], header: boolean): Promise<string> {
  const [custom, survey] = [await customQuestions("Profile"), await customQuestions("Survey")];
  const { rows: list } = await db().query(
    `SELECT p.id, p.code, p.joined_round AS round, f.faculty, f.faculty_other, f.year, f.year_other, f.gpa::float AS gpa,
            f.previous_participation AS prev, f.custom, c.grades, c.recontact,
            (SELECT answers FROM surveys v WHERE v.participant_id = p.id) AS survey,
            (SELECT count(*) FROM submissions s WHERE s.participant_id = p.id)::int AS conversations,
            (SELECT count(*) FROM submissions s WHERE s.participant_id = p.id AND s.joint)::int AS joint_conversations,
            -- registered students this one worked with: named on their conversations, or naming them on theirs
            ARRAY(SELECT x.pid FROM (
                SELECT p2.id AS pid FROM submissions s JOIN partners pr ON pr.submission_id = s.id JOIN participants p2 ON p2.code = pr.code WHERE s.participant_id = p.id
              UNION
                SELECT s.participant_id FROM partners pr JOIN submissions s ON s.id = pr.submission_id WHERE pr.code = p.code
              ) x ORDER BY x.pid) AS partner_ids,
            (SELECT count(*) FROM submissions s JOIN partners pr ON pr.submission_id = s.id
              WHERE s.participant_id = p.id AND NOT EXISTS (SELECT 1 FROM participants p2 WHERE p2.code = pr.code))::int AS partners_not_registered,
            (SELECT q.name FROM question_sets q WHERE q.id = f.question_set) AS profile_version,
            (SELECT q.name FROM surveys v JOIN question_sets q ON q.id = v.question_set WHERE v.participant_id = p.id) AS questionnaire_version
     FROM participants p LEFT JOIN profiles f ON f.participant_id = p.id
     JOIN LATERAL (SELECT grades, recontact FROM consents WHERE participant_id = p.id ORDER BY id DESC LIMIT 1) c ON true
     WHERE p.id = ANY($1) ORDER BY p.id`, [ids]);
  const n = await names();
  const codes = await shortCodeMap();
  const rows: Cell[][] = header ? [[
    "participant_id", "short_code", "round", "faculty", "faculty_other", "year", "year_other", "gpa", "previous_participation",
    "consent_grades", "recontact", "conversations", "joint_conversations", "partner_participant_ids", "partner_short_codes", "partners_not_registered", "profile_version", "questionnaire_version", ...headers(custom), ...headers(survey),
  ]] : [];
  for (const p of list) {
    rows.push([p.code, codes.get(p.code) ?? p.code, n.rounds.get(p.round) ?? p.round, p.faculty, p.faculty_other, p.year, p.year_other,
      p.gpa, p.prev, p.grades, p.recontact, p.conversations, p.joint_conversations,
      (p.partner_ids as number[]).map(id => n.codes.get(`P${id}`) ?? "").join(";"),
      (p.partner_ids as number[]).map(id => codes.get(n.codes.get(`P${id}`) ?? "") ?? "").join(";"), p.partners_not_registered, p.profile_version, p.questionnaire_version, ...cells(p.custom, custom), ...cells(p.survey, survey)]);
  }
  return csvText(rows);
}

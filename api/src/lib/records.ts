import { db } from "../db";
import { shortCodes } from "./secrets";

export const sidOf = (id: string | number) => `S${String(id).padStart(4, "0")}`;

// Every participant's short code (the shortest prefix, at least 8 characters, that no other code shares).
export async function shortCodeMap(): Promise<Map<string, string>> {
  return shortCodes((await db().query("SELECT code FROM participants")).rows.map(r => r.code));
}

// Submissions in the shape the website's pages use. With a participant (a student's own list) only portal uploads
// come back: earlier-wave files are for researchers only. Without one (researchers) everything comes back.
export async function loadSubmissions(participantId?: string, ids?: number[]) {
  const { rows } = await db().query(
    `SELECT s.*, p.code, encode(coalesce(a.text_sha256, a.sha256), 'hex') AS pdf_id,
            to_char(s.created_at AT TIME ZONE 'Asia/Jerusalem', 'YYYY-MM-DD') AS day,
            ARRAY(SELECT q.id FROM partners x JOIN participants q ON q.code = x.code
                  WHERE x.submission_id = s.id ORDER BY q.id) AS partner_ids,
            (SELECT count(*) FROM partners x WHERE x.submission_id = s.id
             AND NOT EXISTS (SELECT 1 FROM participants q WHERE q.code = x.code))::int AS unregistered_count
     FROM submissions s JOIN participants p ON p.id = s.participant_id
     LEFT JOIN assignment_files a ON a.submission_id = s.id
     WHERE ($1::bigint IS NULL OR (s.participant_id = $1 AND s.source = 'portal')) AND ($2::bigint[] IS NULL OR s.id = ANY($2))
     ORDER BY s.id`,
    [participantId ?? null, ids ?? null],
  );
  const short = await shortCodeMap();
  return rows.map(r => {
    // A conversation with only one side is accepted but flagged. Worked out here, not stored, so older files get it too.
    const oneSided = [...(r.student_turns === 0 ? ["no student message"] : []), ...(r.model_turns === 0 ? ["no AI message"] : [])];
    const sid = sidOf(r.id), pid = `P${r.participant_id}`, course = r.course_num ?? "other", code = short.get(r.code) ?? r.code;
    return {
      sid, pid, code: r.code, short: code, course, courseText: r.course_other ?? "", tool: r.tool, toolOther: r.tool_other ?? "",
      purpose: r.purpose, moed: r.moed ?? "", reason: r.moed_reason ?? "", reasonOther: r.moed_reason_other ?? "",
      partner: r.joint === null ? "" : r.joint ? "Yes" : "No", assignmentNo: (r.assignment_no ?? null) as number | null, date: r.day, round: r.round_id, custom: r.custom,
      source: r.source as string, task: (r.task ?? "") as string, prePortal: r.source !== "portal",
      ok: true, error: "", turns: r.turns, studentTurns: r.student_turns, modelTurns: r.model_turns,
      studentWords: r.student_words, modelWords: r.model_words, warnings: [...oneSided, ...r.warnings],
      format: r.format, studentLabels: r.student_labels, modelLabels: r.model_labels,
      file: `AIX-${sid}-${code}-${course}.txt`,
      pdf: r.pdf_id ? { id: r.pdf_id, name: `AIX-${sid}-${code}-${course}-assignment.pdf` } : null,
      partnerPids: (r.partner_ids as string[]).map(id => `P${id}`), unregisteredCount: r.unregistered_count as number,
    };
  });
}

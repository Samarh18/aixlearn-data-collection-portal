import { db } from "../db";

export const sidOf = (id: string | number) => `S${String(id).padStart(4, "0")}`;

// Submissions in the shape the website's pages use.
export async function loadSubmissions(participantId?: string) {
  const { rows } = await db().query(
    `SELECT s.*, encode(coalesce(a.text_sha256, a.sha256), 'hex') AS pdf_id,
            to_char(s.created_at AT TIME ZONE 'Asia/Jerusalem', 'YYYY-MM-DD') AS day,
            ARRAY(SELECT q.id FROM partners x JOIN participants q ON q.email = x.email
                  WHERE x.submission_id = s.id ORDER BY q.id) AS partner_ids,
            ARRAY(SELECT x.email FROM partners x WHERE x.submission_id = s.id
                  AND NOT EXISTS (SELECT 1 FROM participants q WHERE q.email = x.email) ORDER BY x.email) AS unregistered
     FROM submissions s LEFT JOIN assignment_files a ON a.submission_id = s.id
     WHERE $1::bigint IS NULL OR s.participant_id = $1
     ORDER BY s.id`,
    [participantId ?? null],
  );
  return rows.map(r => {
    const sid = sidOf(r.id), pid = `P${r.participant_id}`, course = r.course_num ?? "other";
    return {
      sid, pid, course, courseText: r.course_other ?? "", tool: r.tool, toolOther: r.tool_other ?? "",
      purpose: r.purpose, moed: r.moed ?? "", reason: r.moed_reason ?? "", reasonOther: r.moed_reason_other ?? "",
      partner: r.joint === null ? "" : r.joint ? "Yes" : "No", date: r.day, round: r.round_id, custom: r.custom,
      ok: true, error: "", turns: r.turns, studentTurns: r.student_turns, modelTurns: r.model_turns,
      studentWords: r.student_words, modelWords: r.model_words, warnings: r.warnings,
      file: `AIX-${sid}-${pid}-${course}.txt`,
      pdf: r.pdf_id ? { id: r.pdf_id, name: `AIX-${sid}-${pid}-${course}-assignment.pdf` } : null,
      partnerPids: (r.partner_ids as string[]).map(id => `P${id}`), unregistered: r.unregistered as string[],
    };
  });
}

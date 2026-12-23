import { db } from "../db";
import { assignmentsCsv, conversationsCsv, parseIds, participantsCsv, readConversations, readPdfs, turnsCsv } from "../lib/exports";
import { fail, readJson, str } from "../lib/http";
import { loadSubmissions, shortCodeMap } from "../lib/records";
import { audit, researcherRoute } from "../lib/researcher";
import { getFile } from "../lib/storage";
import { decodeText } from "../lib/transcript";

const numberFrom = (value: string, prefix: string) => new RegExp(`^${prefix}(\\d{1,15})$`).exec(value)?.[1] ?? null;

// Research data only: no names, emails or ID numbers.
researcherRoute("research-data", "research/data", ["GET"], async () => {
  const participants = await db().query(
    `SELECT 'P' || p.id AS pid, p.code, f.faculty, coalesce(f.faculty_other, '') AS "facultyOther", f.year,
            coalesce(f.year_other, '') AS "yearOther", f.gpa::float AS gpa, f.previous_participation AS prev, f.custom,
            p.joined_round AS joined, (SELECT answers FROM surveys v WHERE v.participant_id = p.id) AS survey,
            c.grades AS "consentGrades", c.recontact, false AS withdrawn,
            EXISTS (SELECT 1 FROM surveys v WHERE v.participant_id = p.id AND v.completed_at IS NOT NULL) AS "surveyTicket",
            p.legacy_source AS "legacySource"
     FROM participants p
     LEFT JOIN profiles f ON f.participant_id = p.id
     JOIN LATERAL (SELECT grades, recontact FROM consents WHERE participant_id = p.id ORDER BY id DESC LIMIT 1) c ON true
     ORDER BY p.id`);
  const rounds = await db().query(
    `SELECT id, name, to_char(opens, 'YYYY-MM-DD') AS opens, to_char(closes, 'YYYY-MM-DD') AS closes, is_open AS open
     FROM rounds ORDER BY opens DESC NULLS LAST`);
  const submissions = await loadSubmissions();
  const short = await shortCodeMap();
  return {
    jsonBody: {
      participants: participants.rows.map(p => ({ ...p, short: short.get(p.code) ?? p.code })),
      submissions, rounds: rounds.rows,
    },
  };
});

researcherRoute("research-identity", "research/identity/{pid}", ["POST"], async (request, session) => {
  const id = numberFrom(request.params.pid, "P");
  if (id) await audit(session.email, "identity shown", `P${id}`);
  const { rows } = id
    ? await db().query(
      `SELECT i.first_name AS first, i.last_name AS last, p.email FROM participants p
       JOIN identities i ON i.participant_id = p.id WHERE p.id = $1`, [id])
    : { rows: [] };
  if (!rows[0]) {
    // People from the earlier waves have no stored identity: say so instead of failing.
    const old = id ? (await db().query("SELECT 1 FROM participants WHERE id = $1 AND legacy_source IS NOT NULL", [id])).rowCount : 0;
    if (!old) return fail(404, "notFound");
    return { jsonBody: { first: "No name stored", last: "(earlier wave)", email: "no email stored" } };
  }
  return { jsonBody: rows[0] };
});

researcherRoute("research-transcript", "research/submissions/{sid}/text", ["GET"], async (request, session) => {
  const id = numberFrom(request.params.sid, "S");
  const row = id ? (await db().query("SELECT blob_path FROM submissions WHERE id = $1", [id])).rows[0] : null;
  if (!row) return fail(404, "notFound");
  await audit(session.email, "conversation opened", `S${id}`);
  return { jsonBody: { text: decodeText(await getFile(row.blob_path)).text } };
});

researcherRoute("research-recontact", "research/recontact", ["POST"], async (_request, session) => {
  const { rows } = await db().query(
    `SELECT p.id, p.email FROM participants p
     WHERE (SELECT recontact FROM consents WHERE participant_id = p.id ORDER BY id DESC LIMIT 1) ORDER BY p.id`);
  await audit(session.email, "recontact emails downloaded", `${rows.length} address(es)`);
  return { jsonBody: { emails: Object.fromEntries(rows.map(r => [`P${r.id}`, r.email])) } };
});

// Downloads. The page asks for a few at a time, so any number of conversations can be downloaded.
// Each request is written to the audit log (what and how many). The assignment PDFs are student uploads and are not virus-scanned.
const KINDS = {
  conversations: { prefix: "S" },
  turns: { prefix: "S" },
  files: { prefix: "S" },
  participants: { prefix: "P" },
  assignments: { prefix: "S" },
  pdfs: { prefix: "S" },
} as const;

researcherRoute("research-export", "research/export", ["POST"], async (request, session) => {
  const body = await readJson(request);
  const kind = typeof body?.kind === "string" && body.kind in KINDS ? (body.kind as keyof typeof KINDS) : null;
  const ids = kind ? parseIds(body?.ids, KINDS[kind].prefix) : null;
  if (!kind || !ids?.length) return fail(400, "badRequest");
  const header = body?.header !== false;
  await audit(session.email, "download", `${kind}, ${ids.length} item(s)`);
  if (kind === "files") return { jsonBody: { files: (await readConversations(ids)).map(({ file, text }) => ({ name: file, text })) } };
  if (kind === "pdfs") return { jsonBody: { files: await readPdfs(ids) } };
  const build = { conversations: conversationsCsv, turns: turnsCsv, participants: participantsCsv, assignments: assignmentsCsv }[kind];
  return { jsonBody: { csv: kind === "turns" ? await turnsCsv(ids, header, str(body?.who)) : await build(ids, header) } };
});

// A course that is missing from the list. The number is 8 digits, as in the Technion's own list.
researcherRoute("research-courses", "research/courses", ["POST"], async (request, session) => {
  const body = await readJson(request);
  const num = str(body?.num), en = str(body?.name), he = str(body?.he), facEn = str(body?.fac), facHe = str(body?.facHe);
  if (!/^\d{8}$/.test(num) || !en || !he || !facEn || !facHe || [en, he, facEn, facHe].some(v => v.length > 200)) return fail(400, "invalid");
  const { rowCount } = await db().query(
    `INSERT INTO courses (num, name_en, name_he, faculty_en, faculty_he) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (num) DO NOTHING`,
    [num, en, he, facEn, facHe]);
  if (!rowCount) return fail(409, "exists");
  await audit(session.email, "course added", num);
  return { jsonBody: { ok: true } };
});

// The audit log, newest first (read only).
researcherRoute("research-audit", "research/audit", ["GET"], async () => {
  const { rows } = await db().query(
    `SELECT to_char(at AT TIME ZONE 'Asia/Jerusalem', 'YYYY-MM-DD HH24:MI:SS') AS at, actor, action, coalesce(target, '') AS target
     FROM audit_log ORDER BY id DESC LIMIT 2000`);
  const { rows: [{ n }] } = await db().query("SELECT count(*)::int AS n FROM audit_log");
  return { jsonBody: { entries: rows, total: n } };
});

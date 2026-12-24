import { app, HttpRequest, HttpResponseInit } from "@azure/functions";
import { db, transaction } from "../db";
import { fail, readJson, str } from "../lib/http";
import { Profile, readProfile } from "../lib/profile";
import { loadQuestions } from "../lib/questions";
import { decryptId, encryptId, pseudonymCode } from "../lib/secrets";
import { surveyDone } from "../lib/survey";
import { clearedCookie, getSession, Session } from "../lib/session";
import { purgeFiles } from "../lib/storage";

// Which consent text a student agreed to. Change this when the approved text goes in.
const CONSENT_VERSION = "2026-12-v1";

// The drawn signature arrives as a PNG data URL. Only the format and size are checked here (the page checks it is not blank).
function readSignature(value: unknown): Buffer | null {
  const m = typeof value === "string" ? /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(value) : null;
  const png = m ? Buffer.from(m[1], "base64") : null;
  return png && png.length >= 50 && png.length <= 200_000 && png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? png : null;
}

// Only ever looks up the signed-in address, so one student can't reach another's records.
async function readMe({ email, role }: Session): Promise<HttpResponseInit> {
  if (role !== "student") return { jsonBody: { email, role } };
  const { rows } = await db().query(
    `SELECT p.id, i.first_name, i.last_name, i.id_number_enc, i.backup_email, f.*,
            (SELECT recontact FROM consents c WHERE c.participant_id = p.id ORDER BY c.id DESC LIMIT 1) AS recontact,
            (SELECT grades FROM consents c WHERE c.participant_id = p.id ORDER BY c.id DESC LIMIT 1) AS grades,
            p.remind_uploads AS remind, t.tickets, (SELECT answers FROM surveys v WHERE v.participant_id = p.id) AS survey,
            EXISTS (SELECT 1 FROM surveys v WHERE v.participant_id = p.id AND v.completed_at IS NOT NULL) AS survey_ticket
     FROM participants p
     JOIN identities i ON i.participant_id = p.id
     JOIN profiles f ON f.participant_id = p.id
     JOIN participant_tickets t ON t.participant_id = p.id
     WHERE p.email = $1`,
    [email],
  );
  const r = rows[0];
  if (!r) return { jsonBody: { email, role, profile: null } };
  const profile: Profile = {
    first: r.first_name, last: r.last_name, idnum: decryptId(r.id_number_enc, r.id), backup: r.backup_email ?? "",
    year: r.year, yearOther: r.year_other ?? "", faculty: r.faculty, facultyOther: r.faculty_other ?? "",
    gpa: Number(r.gpa), prev: r.previous_participation, recontact: r.recontact, remind: r.remind === true, custom: r.custom,
  };
  const answers = r.survey ?? {};
  const survey = { answers, done: surveyDone(answers, await loadQuestions()) };
  return { jsonBody: { email, role, pid: `P${r.id}`, tickets: r.tickets, consentGrades: r.grades === true, surveyTicket: r.survey_ticket === true, profile, survey } };
}

async function register(session: Session, body: Record<string, unknown>): Promise<HttpResponseInit> {
  const { profile: p, bad } = readProfile(body, await loadQuestions());
  // Taking part and the signature are required; agreeing to the grades is a separate choice.
  const signature = readSignature(body.consentSignature);
  if (body.consentParticipate !== true || !signature) bad.push("consent");
  const grades = body.consentGrades === true;
  if (bad.length) return fail(400, "invalid", { fields: bad });
  const language = ["he", "ar", "en"].includes(str(body.language)) ? str(body.language) : "he";

  const created = await transaction(async client => {
    // Someone from an earlier wave already has a record under the same code (but no address): link it to this address.
    const code = pseudonymCode(session.email);
    const claimed = await client.query("UPDATE participants SET email = $1 WHERE code = $2 AND email IS NULL RETURNING id", [session.email, code]);
    const inserted = claimed.rows[0] ? claimed : await client.query(
      `INSERT INTO participants (email, code, joined_round)
       VALUES ($1, $2, (SELECT id FROM rounds WHERE is_open AND current_date BETWEEN opens AND closes ORDER BY opens DESC LIMIT 1))
       ON CONFLICT DO NOTHING RETURNING id`,
      [session.email, code],
    );
    const id: string | undefined = inserted.rows[0]?.id;
    if (!id) return false;
    await client.query("UPDATE participants SET remind_uploads = $2 WHERE id = $1", [id, p.remind]);
    await client.query(
      "INSERT INTO identities (participant_id, first_name, last_name, id_number_enc, backup_email) VALUES ($1,$2,$3,$4,$5)",
      [id, p.first, p.last, encryptId(p.idnum, id), p.backup || null],
    );
    await client.query(
      `INSERT INTO profiles (participant_id, year, year_other, faculty, faculty_other, gpa, previous_participation, custom, question_set)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, (SELECT id FROM question_sets WHERE scope = 'Profile' AND status = 'live'))
       ON CONFLICT (participant_id) DO UPDATE SET year = EXCLUDED.year, year_other = EXCLUDED.year_other,
         faculty = EXCLUDED.faculty, faculty_other = EXCLUDED.faculty_other, gpa = EXCLUDED.gpa,
         previous_participation = EXCLUDED.previous_participation, custom = EXCLUDED.custom,
         question_set = EXCLUDED.question_set`,
      [id, p.year, p.yearOther || null, p.faculty, p.facultyOther || null, p.gpa, p.prev, p.custom],
    );
    await client.query(
      "INSERT INTO consents (participant_id, version, language, participate, grades, recontact, signature) VALUES ($1,$2,$3,true,$4,$5,$6)",
      [id, CONSENT_VERSION, language, grades, p.recontact, signature],
    );
    return true;
  });
  return created ? { ...(await readMe(session)), status: 201 } : fail(409, "alreadyRegistered");
}

async function update(session: Session, body: Record<string, unknown>): Promise<HttpResponseInit> {
  const questions = await loadQuestions();
  const { profile: p, bad } = readProfile(body, questions);
  if (bad.length) return fail(400, "invalid", { fields: bad });

  const found = await transaction(async client => {
    const { rows } = await client.query(
      `SELECT p.id, f.custom FROM participants p JOIN profiles f ON f.participant_id = p.id
       WHERE p.email = $1 FOR UPDATE`,
      [session.email],
    );
    if (!rows[0]) return false;
    const { id, custom: before } = rows[0];
    // Keep answers to questions that have since been retired.
    const retired = questions.filter(q => q.retired).flatMap(q => [q.id, `${q.id}_other`]);
    const kept = Object.fromEntries(Object.entries(before).filter(([key]) => retired.includes(key)));
    await client.query("UPDATE participants SET remind_uploads = $2 WHERE id = $1", [id, p.remind]);

    await client.query(
      "UPDATE identities SET first_name=$2, last_name=$3, id_number_enc=$4, backup_email=$5 WHERE participant_id=$1",
      [id, p.first, p.last, encryptId(p.idnum, id), p.backup || null],
    );
    await client.query(
      `UPDATE profiles SET year=$2, year_other=$3, faculty=$4, faculty_other=$5, gpa=$6, previous_participation=$7, custom=$8, question_set=(SELECT id FROM question_sets WHERE scope = 'Profile' AND status = 'live')
       WHERE participant_id=$1`,
      [id, p.year, p.yearOther || null, p.faculty, p.facultyOther || null, p.gpa, p.prev, { ...kept, ...p.custom }],
    );
    // A change of mind about recontact or sharing the grades is a new consent record, so the history stays.
    const grades = typeof body.consentGrades === "boolean" ? body.consentGrades : null;
    await client.query(
      `INSERT INTO consents (participant_id, version, language, participate, grades, recontact)
       SELECT participant_id, version, language, participate, coalesce($3::boolean, grades), $2 FROM consents
       WHERE participant_id = $1 AND (recontact <> $2 OR ($3::boolean IS NOT NULL AND grades <> $3::boolean))
         AND id = (SELECT max(id) FROM consents WHERE participant_id = $1)`,
      [id, p.recontact, grades],
    );
    return true;
  });
  return found ? readMe(session) : fail(404, "notRegistered");
}

// Withdrawal deletes everything about the person, including their code on classmates' uploads.
async function withdraw({ email }: Session): Promise<HttpResponseInit> {
  const found = await transaction(async client => {
    const { rows } = await client.query("SELECT id, code FROM participants WHERE email = $1 FOR UPDATE", [email]);
    if (!rows[0]) return false;
    await client.query("DELETE FROM partners WHERE code = $1", [rows[0].code]);
    await client.query("DELETE FROM participants WHERE id = $1", [rows[0].id]);
    await client.query("DELETE FROM sessions WHERE email = $1 AND role = 'student'", [email]);
    await client.query("DELETE FROM sign_in_codes WHERE email = $1", [email]);
    await client.query("INSERT INTO audit_log (actor, action, target) VALUES ('participant', 'withdrew', $1)", [`P${rows[0].id}`]);
    return true;
  });
  if (!found) return fail(404, "notRegistered");
  await purgeFiles();
  return { jsonBody: { ok: true }, cookies: [clearedCookie()] };
}

app.http("me", {
  methods: ["GET", "POST", "PUT", "DELETE"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const session = await getSession(request);
    if (!session) return fail(401, "signedOut");
    if (request.method === "GET") return readMe(session);
    if (session.role !== "student") return fail(403, "studentsOnly");
    if (request.method === "DELETE") return withdraw(session);
    // Registering carries the drawn signature, so it may be larger than other requests.
    const body = await readJson(request, request.method === "POST" ? 300_000 : 20_000);
    if (!body) return fail(400, "badRequest");
    return request.method === "POST" ? register(session, body) : update(session, body);
  },
});

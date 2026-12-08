import { app, HttpRequest, HttpResponseInit } from "@azure/functions";
import { PoolClient } from "pg";
import { db } from "../db";
import { fail, readJson, str } from "../lib/http";
import { Profile, Question, readProfile } from "../lib/profile";
import { decryptId, encryptId } from "../lib/secrets";
import { getSession, Session } from "../lib/session";

// Which consent text a student agreed to. Change this when the approved text goes in.
const CONSENT_VERSION = "placeholder";

const loadQuestions = async (): Promise<Question[]> =>
  (await db().query("SELECT id, scope, type, options, core, required, retired FROM questions")).rows;

async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Only ever looks up the signed-in address, so one student can't reach another's records.
async function readMe({ email, role }: Session): Promise<HttpResponseInit> {
  if (role !== "student") return { jsonBody: { email, role } };
  const { rows } = await db().query(
    `SELECT p.id, i.first_name, i.last_name, i.id_number_enc, i.backup_email, f.*,
            (SELECT recontact FROM consents c WHERE c.participant_id = p.id ORDER BY c.id DESC LIMIT 1) AS recontact,
            t.tickets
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
    gpa: Number(r.gpa), prev: r.previous_participation, recontact: r.recontact, custom: r.custom,
  };
  return { jsonBody: { email, role, pid: `P${r.id}`, tickets: r.tickets, profile } };
}

async function register(session: Session, body: Record<string, unknown>): Promise<HttpResponseInit> {
  const { profile: p, bad } = readProfile(body, await loadQuestions());
  if (body.consentParticipate !== true || body.consentGrades !== true) bad.push("consent");
  if (bad.length) return fail(400, "invalid", { fields: bad });
  const language = ["he", "ar", "en"].includes(str(body.language)) ? str(body.language) : "he";

  const created = await transaction(async client => {
    const inserted = await client.query(
      `INSERT INTO participants (email, joined_round)
       VALUES ($1, (SELECT id FROM rounds WHERE is_open AND current_date BETWEEN opens AND closes ORDER BY opens DESC LIMIT 1))
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [session.email],
    );
    const id: string | undefined = inserted.rows[0]?.id;
    if (!id) return false;
    await client.query(
      "INSERT INTO identities (participant_id, first_name, last_name, id_number_enc, backup_email) VALUES ($1,$2,$3,$4,$5)",
      [id, p.first, p.last, encryptId(p.idnum, id), p.backup || null],
    );
    await client.query(
      `INSERT INTO profiles (participant_id, year, year_other, faculty, faculty_other, gpa, previous_participation, custom)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, p.year, p.yearOther || null, p.faculty, p.facultyOther || null, p.gpa, p.prev, p.custom],
    );
    await client.query(
      "INSERT INTO consents (participant_id, version, language, participate, grades, recontact) VALUES ($1,$2,$3,true,true,$4)",
      [id, CONSENT_VERSION, language, p.recontact],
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

    await client.query(
      "UPDATE identities SET first_name=$2, last_name=$3, id_number_enc=$4, backup_email=$5 WHERE participant_id=$1",
      [id, p.first, p.last, encryptId(p.idnum, id), p.backup || null],
    );
    await client.query(
      `UPDATE profiles SET year=$2, year_other=$3, faculty=$4, faculty_other=$5, gpa=$6, previous_participation=$7, custom=$8
       WHERE participant_id=$1`,
      [id, p.year, p.yearOther || null, p.faculty, p.facultyOther || null, p.gpa, p.prev, { ...kept, ...p.custom }],
    );
    // A change of mind about recontact is a new consent record, so the history stays.
    await client.query(
      `INSERT INTO consents (participant_id, version, language, participate, grades, recontact)
       SELECT participant_id, version, language, participate, grades, $2 FROM consents
       WHERE participant_id = $1 AND recontact <> $2
         AND id = (SELECT max(id) FROM consents WHERE participant_id = $1)`,
      [id, p.recontact],
    );
    return true;
  });
  return found ? readMe(session) : fail(404, "notRegistered");
}

app.http("me", {
  methods: ["GET", "POST", "PUT"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const session = await getSession(request);
    if (!session) return fail(401, "signedOut");
    if (request.method === "GET") return readMe(session);
    if (session.role !== "student") return fail(403, "studentsOnly");
    const body = await readJson(request);
    if (!body) return fail(400, "badRequest");
    return request.method === "POST" ? register(session, body) : update(session, body);
  },
});

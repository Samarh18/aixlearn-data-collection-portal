import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { randomUUID } from "node:crypto";
import { db, transaction } from "../db";
import { loadLabels, loadLimits } from "../lib/checks";
import { readDetails } from "../lib/details";
import { checkConversation, MAX_BOTH_BYTES, MAX_PDF_BYTES, MAX_TEXT_BYTES } from "../lib/files";
import { fail } from "../lib/http";
import { checkPdf } from "../lib/pdf";
import { loadQuestions } from "../lib/questions";
import { waitFor } from "../lib/ratelimit";
import { loadSubmissions, sidOf } from "../lib/records";
import { getSession, Session } from "../lib/session";
import { pseudonymCode } from "../lib/secrets";
import { purgeFiles, putFile } from "../lib/storage";
import { surveyDone } from "../lib/survey";

type Student = Session & { id: string };
type Form = Awaited<ReturnType<HttpRequest["formData"]>>;

// The signed-in, registered student, or the reason to refuse.
async function student(request: HttpRequest): Promise<Student | HttpResponseInit> {
  const session = await getSession(request);
  if (!session) return fail(401, "signedOut");
  if (session.role !== "student") return fail(403, "studentsOnly");
  const { rows } = await db().query("SELECT id FROM participants WHERE email = $1", [session.email]);
  return rows[0] ? { ...session, id: rows[0].id } : fail(404, "notRegistered");
}

// A custom header means another website can't post here with a plain form.
async function readForm(request: HttpRequest): Promise<Form | HttpResponseInit> {
  if (request.headers.get("x-aixlearn") !== "1") return fail(400, "badRequest");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BOTH_BYTES + 100_000) {
    return fail(413, "vTooBigBoth", { params: { mb: MAX_BOTH_BYTES / 1024 / 1024 } });
  }
  try {
    return await request.formData();
  } catch {
    return fail(400, "badRequest");
  }
}

async function readFile(form: Form, field: string): Promise<{ name: string; bytes: Buffer } | null> {
  const value = form.get(field);
  if (!value || typeof value === "string") return null;
  return { name: value.name, bytes: Buffer.from(await value.arrayBuffer()) };
}

const pdfTooBig = () => fail(422, "vTooBig", { params: { mb: MAX_PDF_BYTES / 1024 / 1024 } });

// Checks a file the moment it is chosen. Nothing is stored.
app.http("files-check", {
  route: "files/check",
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const who = await student(request);
    if (!("id" in who)) return who;
    if (await waitFor(`check:${who.email}`, 200, 3600)) return fail(429, "errUploads");
    const form = await readForm(request);
    if (!("get" in form)) return form;
    const file = await readFile(form, "file");
    if (!file) return fail(400, "badRequest");

    if (form.get("kind") === "pdf") {
      if (file.bytes.length > MAX_PDF_BYTES) return pdfTooBig();
      const pdf = await checkPdf(file.name, file.bytes);
      return pdf.ok
        ? { jsonBody: { id: (pdf.textSha256 ?? pdf.sha256).toString("hex") } }
        : fail(422, pdf.key);
    }
    const conversation = await checkConversation(file.name, file.bytes, await loadLimits(), await loadLabels());
    return conversation.ok
      ? { jsonBody: { turns: conversation.result.turns.length } }
      : fail(422, conversation.key, { params: conversation.params });
  },
});

async function submit(request: HttpRequest, who: Student): Promise<HttpResponseInit> {
  if (await waitFor(`upload:${who.email}`, 60, 3600)) return fail(429, "errUploads");
  const form = await readForm(request);
  if (!("get" in form)) return form;

  const round = (await db().query(
    "SELECT id FROM rounds WHERE is_open AND current_date BETWEEN opens AND closes ORDER BY opens DESC LIMIT 1")).rows[0];
  if (!round) return fail(409, "errClosed");

  let answers: Record<string, unknown>;
  try {
    answers = JSON.parse(String(form.get("details") ?? ""));
  } catch {
    return fail(400, "badRequest");
  }
  const courses = (await db().query("SELECT num FROM courses")).rows.map(r => r.num);
  const questions = await loadQuestions();
  // Everyone completes the general questionnaire before uploading.
  const survey = (await db().query("SELECT answers FROM surveys WHERE participant_id = $1", [who.id])).rows[0]?.answers ?? {};
  if (!surveyDone(survey, questions)) return fail(403, "errSurvey");
  const { details: d, bad } = readDetails(answers ?? {}, questions, courses, who.email);
  if (bad.length) return fail(400, "invalid", { fields: bad });

  const file = await readFile(form, "file");
  if (!file) return fail(400, "invalid", { fields: ["file"] });
  const conversation = await checkConversation(file.name, file.bytes, await loadLimits(), await loadLabels());
  if (!conversation.ok) return fail(422, conversation.key, { params: conversation.params });

  const attached = d.purpose === "Assignment" ? await readFile(form, "pdf") : null;
  let pdf: { sha256: Buffer; textSha256: Buffer | null; bytes: Buffer } | null = null;
  if (attached) {
    if (attached.bytes.length > MAX_PDF_BYTES) return pdfTooBig();
    if (attached.bytes.length + file.bytes.length > MAX_BOTH_BYTES) return fail(422, "vTooBigBoth", { params: { mb: MAX_BOTH_BYTES / 1024 / 1024 } });
    const checked = await checkPdf(attached.name, attached.bytes);
    if (!checked.ok) return fail(422, checked.key);
    pdf = { ...checked, bytes: attached.bytes };
  }

  // List the files for deletion first; saving the records takes them off the list again.
  const textPath = `conversations/${randomUUID()}.txt`;
  const pdfPath = pdf ? `assignments/${randomUUID()}.pdf` : null;
  const paths = pdfPath ? [textPath, pdfPath] : [textPath];
  await db().query("INSERT INTO blob_deletions (blob_path, not_before) SELECT unnest($1::text[]), now() + interval '1 hour'", [paths]);
  await putFile(textPath, file.bytes);
  if (pdf && pdfPath) await putFile(pdfPath, pdf.bytes);

  const r = conversation.result;
  try {
    const id = await transaction(async client => {
      const inserted = await client.query(
        `INSERT INTO submissions (participant_id, round_id, course_num, course_other, tool, tool_other, purpose, moed,
           moed_reason, moed_reason_other, joint, custom, turns, format, student_turns, model_turns, student_words,
           model_words, student_labels, model_labels, warnings, text_sha256, blob_path, assignment_no, question_set)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24, (SELECT id FROM question_sets WHERE scope = 'Each upload' AND status = 'live')) RETURNING id`,
        [who.id, round.id, d.course === "Other" ? null : d.course, d.courseOther || null, d.tool, d.toolOther || null,
          d.purpose, d.moed || null, d.reason || null, d.reasonOther || null, d.partner ? d.partner === "Yes" : null,
          d.custom, r.turns.length, r.format, r.studentTurns, r.modelTurns, r.studentWords, r.modelWords,
          r.delimiters.student, r.delimiters.model, r.warnings, conversation.fingerprint, textPath, d.assignmentNo],
      );
      const submissionId = inserted.rows[0].id;
      if (pdf) {
        await client.query("INSERT INTO assignment_files (submission_id, sha256, text_sha256, blob_path) VALUES ($1,$2,$3,$4)",
          [submissionId, pdf.sha256, pdf.textSha256, pdfPath]);
      }
      for (const email of d.partnerEmails) {
        await client.query("INSERT INTO partners (submission_id, code) VALUES ($1, $2)", [submissionId, pseudonymCode(email)]);
      }
      await client.query("DELETE FROM blob_deletions WHERE blob_path = ANY($1)", [paths]);
      return submissionId;
    });
    return { status: 201, jsonBody: { sid: sidOf(id), turns: r.turns.length, submissions: await loadSubmissions(who.id) } };
  } catch (error) {
    // Someone else saved the same conversation in the meantime.
    if ((error as { code?: string }).code !== "23505") throw error;
    await db().query("UPDATE blob_deletions SET not_before = now() WHERE blob_path = ANY($1)", [paths]);
    await purgeFiles();
    return fail(422, "vDup");
  }
}

app.http("submissions", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const who = await student(request);
    if (!("id" in who)) return who;
    return request.method === "POST" ? submit(request, who) : { jsonBody: { submissions: await loadSubmissions(who.id) } };
  },
});

app.http("submission-remove", {
  route: "submissions/{sid}",
  methods: ["DELETE"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const who = await student(request);
    if (!("id" in who)) return who;
    const id = /^S(\d{1,15})$/.exec(request.params.sid)?.[1];
    // Only their own: another student's number simply isn't found.
    const removed = id ? await db().query("DELETE FROM submissions WHERE id = $1 AND participant_id = $2 AND source = 'portal'", [id, who.id]) : null;
    if (!removed?.rowCount) return fail(404, "notFound");
    await purgeFiles();
    return { jsonBody: { submissions: await loadSubmissions(who.id) } };
  },
});

// Retries any file deletion that didn't finish.
app.timer("purge-files", {
  schedule: "0 */15 * * * *",
  handler: async (_timer, context: InvocationContext) => {
    const removed = await purgeFiles();
    if (removed) context.log(`removed ${removed} file(s)`);
  },
});

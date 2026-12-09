// Uploads, tickets, removal, withdrawal and the researcher views. Every person and file is made up.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { BlobServiceClient } from "@azure/storage-blob";

const API = process.env.API;
const psql = sql => execFileSync(`${process.env.PGBIN ?? "/opt/homebrew/opt/postgresql@16/bin"}/psql`,
  ["-tA", "-d", process.env.DATABASE_URL, "-c", sql]).toString().trim();
const lastCode = email => readFileSync(process.env.MAIL_FILE, "utf8").trim().split("\n")
  .map(line => JSON.parse(line)).filter(m => m.email === email).at(-1)?.code;
const storedFiles = async () => {
  const paths = [];
  const container = BlobServiceClient.fromConnectionString(process.env.STORAGE_CONNECTION).getContainerClient("uploads");
  if (await container.exists()) for await (const blob of container.listBlobsFlat()) paths.push(blob.name);
  return paths;
};

async function call(method, path, { body, form, cookie, header = "1" } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body) headers["content-type"] = "application/json";
  if (form && header) headers["x-aixlearn"] = header;
  const res = await fetch(`${API}${path}`, { method, headers, body: form ?? (body && JSON.stringify(body)) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: res.headers.get("set-cookie") ?? "" };
}
async function signIn(email, role = "student") {
  psql("DELETE FROM rate_limits");
  await call("POST", "/auth/code", { body: { email, role } });
  const res = await call("POST", "/auth/verify", { body: { email, role, code: lastCode(email) } });
  assert.equal(res.status, 200);
  return res.setCookie.split(";")[0];
}
const register = (cookie, first) => call("POST", "/me", { cookie, body: {
  first, last: "Mock", idnum: "000000000", year: "Year 1", faculty: "Physics", gpa: 0, prev: "No",
  recontact: true, consentParticipate: true, consentGrades: true } });

// A tiny valid PDF with the given page drawing.
function pdf(drawing, { locked = false } = {}) {
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 400]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${drawing.length}>>\nstream\n${drawing}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  if (locked) objects.push(`<</Filter/Standard/V 1/R 2/O<${"11".repeat(32)}>/U<${"22".repeat(32)}>/P -4>>`);
  let out = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R${locked ? `/Encrypt 6 0 R/ID[<${"33".repeat(16)}><${"33".repeat(16)}>]` : ""}>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
const lines = words => words.map((w, i) => `BT /F1 10 Tf 20 ${380 - i * 14} Td (${w}) Tj ET`).join("\n");
const SHEET = lines(Array.from({ length: 8 }, (_, i) => `Made up question ${i}: compute the probability of event ${i}.`));
const chat = tag => `User: question ${tag}\nAI: answer ${tag}\nUser: thanks ${tag}`;

function formOf({ details, text, name = "chat.txt", sheet, sheetName = "sheet.pdf", kind }) {
  const form = new FormData();
  if (details) form.append("details", JSON.stringify(details));
  if (kind) form.append("kind", kind);
  if (text !== undefined) form.append("file", new Blob([text]), name);
  if (sheet) form.append(details ? "pdf" : "file", new Blob([sheet]), sheetName);
  return form;
}
const exam = { course: "104031", tool: "Claude", purpose: "Exam prep", moed: "Moed A" };
const assignment = { course: "Other", courseOther: "Made-up course", tool: "ChatGPT", purpose: "Assignment", partner: "No" };
const upload = (cookie, details, text, sheet) => call("POST", "/submissions", { cookie, form: formOf({ details, text, sheet }) });
const tickets = async cookie => (await call("GET", "/me", { cookie })).body.tickets;

const A = "upload.a@campus.technion.ac.il", B = "upload.b@campus.technion.ac.il", OUTSIDE = "not.registered@campus.technion.ac.il";
const R = "researcher.test@technion.ac.il";
let a, b;

before(async () => {
  psql("UPDATE check_settings SET min_student_turns = 2, min_model_turns = 1");
  psql(`INSERT INTO researchers (email) VALUES ('${R}') ON CONFLICT DO NOTHING`);
  a = await signIn(A); await register(a, "Student A");
  b = await signIn(B); await register(b, "Student B");
});

test("files are checked when chosen, without storing anything", async () => {
  const check = (options, header) => call("POST", "/files/check", { cookie: a, form: formOf(options), header });
  assert.equal((await check({ text: chat("check") })).body.turns, 3);
  assert.equal((await check({ text: "User: q\nAI: a" })).body.error, "vTurns");
  assert.equal((await check({ text: chat("x"), name: "chat.docx" })).body.error, "vNotTxt");

  const sheet = (bytes, sheetName) => check({ kind: "pdf", sheet: bytes, sheetName });
  assert.match((await sheet(pdf(SHEET))).body.id, /^[0-9a-f]{64}$/);
  assert.equal((await sheet(pdf(""))).body.error, "vPdfBlank");
  assert.equal((await sheet(pdf(`1 1 1 rg\n${SHEET}`))).body.error, "vPdfBlank", "white text on white");
  assert.equal((await sheet(pdf(SHEET, { locked: true }))).body.error, "vPdfLocked");
  assert.equal((await sheet(Buffer.from("%PDF-1.4 nothing here"))).body.error, "vPdfBroken");
  assert.equal((await sheet(Buffer.from("plain text"))).body.error, "vNotPdf");
  assert.equal((await sheet(pdf(SHEET), "sheet.txt")).body.error, "vNotPdf");

  assert.equal((await check({ text: chat("x") }, "")).status, 400, "needs the custom header");
  assert.equal((await call("POST", "/files/check", { form: formOf({ text: chat("x") }) })).status, 401);
  assert.deepEqual(await storedFiles(), []);
});

test("a conversation is saved once, and earns one ticket", async () => {
  const first = await upload(a, exam, chat("one"));
  assert.equal(first.status, 201);
  assert.equal(first.body.submissions.length, 1);
  assert.deepEqual([first.body.submissions[0].course, first.body.submissions[0].moed], ["104031", "Moed A"]);
  assert.equal(await tickets(a), 1);

  // Same words, different spacing, another student.
  assert.equal((await upload(b, exam, chat("one").replace(/\n/g, "\n\n"))).body.error, "vDup");
  assert.equal((await storedFiles()).length, 1);
  assert.equal(psql("SELECT count(*) FROM blob_deletions"), "0");
  assert.equal(psql("SELECT student_turns || ' ' || model_turns || ' ' || format FROM submissions"), "2 1 B");
});

test("the form's answers are re-checked", async () => {
  const bad = await upload(a, { course: "999999", tool: "Nope", purpose: "Assignment", partner: "Yes", partnerEmails: [A] }, chat("bad"));
  assert.deepEqual(bad.body.fields.sort(), ["course", "partnerEmails", "tool"]);
  assert.equal((await upload(a, exam, "no markers at all")).body.error, "vMarkers");
  assert.equal((await upload(a, assignment, chat("blank"), pdf(""))).body.error, "vPdfBlank");
  assert.equal((await storedFiles()).length, 1, "nothing is kept from a refused upload");
});

test("one extra ticket for each different assignment file", async () => {
  await upload(a, { ...assignment, partner: "Yes", partnerEmails: [B, OUTSIDE] }, chat("two"), pdf(SHEET));
  assert.equal(await tickets(a), 3);
  await upload(a, assignment, chat("three"), pdf(SHEET));
  assert.equal(await tickets(a), 4, "same file again: only the conversation counts");
  await upload(a, assignment, chat("four"), pdf(`${SHEET}\n% saved again`));
  assert.equal(await tickets(a), 5, "same text in a re-saved file: no extra ticket");
  await upload(b, assignment, chat("five"), pdf(SHEET));
  assert.equal(await tickets(b), 2, "a classmate gets their own ticket");
});

test("researchers see ids, not identities, and reveals are logged", async () => {
  const r = await signIn(R, "researcher");
  assert.equal((await call("GET", "/research/data", { cookie: a })).status, 403);
  const data = (await call("GET", "/research/data", { cookie: r })).body;
  assert.equal(JSON.stringify(data).includes("@"), false, "no email addresses");
  assert.equal(JSON.stringify(data).includes("Student A"), false, "no names");
  const mine = data.participants.find(p => p.pid === data.submissions[0].pid);
  assert.match(mine.code, /^P_[0-9a-f]{64}$/);
  assert.equal(mine.short, mine.code.slice(0, 10));
  assert.ok(data.submissions[0].file.includes(`-${mine.short}-`), "file names carry the short code");
  const joint = data.submissions.find(s => s.partner === "Yes");
  assert.equal(joint.partnerPids.length, 1);
  assert.equal(joint.unregisteredCount, 1);

  assert.deepEqual((await call("POST", `/research/partners/${joint.sid}`, { cookie: r, body: {} })).body.emails, [OUTSIDE]);
  assert.equal((await call("POST", `/research/identity/${joint.pid}`, { cookie: r, body: {} })).body.email, A);
  assert.equal((await call("GET", `/research/submissions/${joint.sid}/text`, { cookie: r })).body.text, chat("two"));
  assert.equal((await call("GET", `/research/submissions/${joint.sid}/text`, { cookie: a })).status, 403);
  assert.ok(Object.values((await call("POST", "/research/recontact", { cookie: r, body: {} })).body.emails).includes(A));
  assert.equal(psql("SELECT count(*) FROM audit_log WHERE action IN ('identity shown','partner identity shown','recontact emails downloaded')"), "3");
});

test("researchers download CSVs and files for chosen conversations, and each download is logged", async () => {
  const r = await signIn(R, "researcher");
  const ids = (await call("GET", "/research/data", { cookie: r })).body.submissions.map(s => s.sid);
  const ask = (kind, list, header) => call("POST", "/research/export", { cookie: r, body: { kind, ids: list, header } });
  const before = Number(psql("SELECT count(*) FROM audit_log"));

  assert.equal((await call("POST", "/research/export", { cookie: a, body: { kind: "turns", ids } })).status, 403);
  assert.equal((await ask("turns", ["S1; DROP"])).status, 400);
  assert.equal((await ask("nonsense", ids)).status, 400);

  const conv = (await ask("conversations", ids)).body.csv.split("\r\n");
  assert.match(conv[0], /^participant_id,short_code,submission_id,file_name,round,date,course_number,course_name,/);
  assert.equal(conv[0].includes("format"), false);
  assert.equal(conv.length - 2, ids.length, "one row each, then the empty end");
  assert.match(conv[1], /^P_[0-9a-f]{64},P_[0-9a-f]{8},S\d{4},AIX-S\d{4}-P_[0-9a-f]{8}-/);
  assert.equal((await ask("conversations", ids, false)).body.csv.split("\r\n").length - 1, ids.length, "no header when joining chunks");

  const turns = (await ask("turns", ids)).body.csv.split("\r\n");
  assert.match(turns[0], /^turn_id,participant_id,submission_id,file_name,round,purpose,exam_sitting,course_number,course_name,turn_index,category,category_turn_index,word_count,text,code,notes$/);
  assert.equal(turns.filter(l => /,student,/.test(l)).length > 0 && turns.filter(l => /,model,/.test(l)).length > 0, true);
  assert.match(turns[1], /,1,student,1,\d+,.*,,$/);

  const files = (await ask("files", ids)).body.files;
  assert.equal(files.length, ids.length);
  assert.ok(files.some(f => f.text === chat("two")));
  assert.match(files[0].name, /^AIX-S\d{4}-P_[0-9a-f]{8}-.*\.txt$/);

  const people = (await call("GET", "/research/data", { cookie: r })).body.participants.map(p => p.pid);
  const part = (await ask("participants", people)).body.csv;
  assert.match(part.split("\r\n")[0], /^participant_id,short_code,round,faculty,faculty_other,year,year_other,gpa,previous_participation,consent_grades,recontact,conversations/);
  for (const text of [conv.join(""), turns.join(""), part]) {
    assert.equal(text.includes("@"), false, "no email addresses");
    assert.equal(/Student [AB]/.test(text), false, "no names");
  }
  assert.equal(psql("SELECT count(*) FROM audit_log") - before, 5, "one log entry per request");
  assert.match(psql("SELECT action FROM audit_log ORDER BY id DESC LIMIT 1"), /participants CSV downloaded/);
});

test("the self-check finds nothing wrong, and notices damage", async () => {
  const r = await signIn(R, "researcher");
  const run = async () => (await call("POST", "/research/health", { cookie: r, body: {} })).body.runs[0];
  assert.equal((await call("POST", "/research/health", { cookie: a, body: {} })).status, 403);
  assert.equal((await call("GET", "/research/health", { cookie: a })).status, 403);

  const clean = await run();
  assert.equal(clean.problemCount, 0, JSON.stringify(clean.problems));
  assert.equal(clean.filesChecked, clean.filesTotal);
  assert.ok(clean.filesTotal > 0);
  assert.equal(clean.orphanFiles, 0);
  assert.equal(clean.trigger, "manual");

  const id = psql("SELECT id FROM submissions ORDER BY id LIMIT 1");
  psql(`UPDATE submissions SET student_words = student_words + 1 WHERE id = ${id}`);
  const counts = await run();
  assert.equal(counts.problemCount, 1);
  assert.match(counts.problems[0].issue, /^student words: saved \d+, now \d+$/);
  psql(`UPDATE submissions SET student_words = student_words - 1 WHERE id = ${id}`);

  const path = psql(`SELECT blob_path FROM submissions WHERE id = ${id}`);
  psql(`UPDATE submissions SET blob_path = 'conversations/gone.txt' WHERE id = ${id}`);
  const missing = await run();
  assert.ok(missing.problems.some(p => /missing or cannot be read/.test(p.issue)));
  psql(`UPDATE submissions SET blob_path = '${path}' WHERE id = ${id}`);

  assert.equal((await run()).problemCount, 0, "clean again once repaired");
  const history = (await call("GET", "/research/health", { cookie: r })).body.runs;
  assert.equal(history.length, 4);
  assert.equal(history[1].problems, undefined, "only the latest run lists its problems");
  assert.equal(psql("SELECT count(*) FROM audit_log WHERE action = 'self-check run'"), "4");
});

test("students remove only their own conversations, and the files go too", async () => {
  a = await signIn(A); b = await signIn(B);
  const mine = (await call("GET", "/submissions", { cookie: a })).body.submissions;
  const joint = mine.find(s => s.partner === "Yes");
  assert.equal((await call("DELETE", `/submissions/${joint.sid}`, { cookie: b })).status, 404);

  const files = (await storedFiles()).length;
  const left = await call("DELETE", `/submissions/${joint.sid}`, { cookie: a });
  assert.equal(left.body.submissions.length, mine.length - 1);
  assert.equal((await storedFiles()).length, files - 2, "conversation and assignment file");
  assert.equal(await tickets(a), 4, "the assignment ticket moves to another upload with that file");
  assert.equal((await upload(a, exam, chat("two"))).status, 201, "a removed conversation can be uploaded again");
});

test("no uploads while the round is closed", async () => {
  psql("UPDATE rounds SET is_open = false");
  assert.equal((await upload(a, exam, chat("late"))).body.error, "errClosed");
  psql("UPDATE rounds SET is_open = true");
});

test("withdrawing deletes everything about the student", async () => {
  await upload(b, { ...assignment, partner: "Yes", partnerEmails: [A] }, chat("six"));
  const pid = (await call("GET", "/me", { cookie: a })).body.pid.slice(1);
  assert.equal((await call("DELETE", "/me", { cookie: a })).status, 200);
  assert.equal((await call("GET", "/me", { cookie: a })).status, 401);
  for (const table of ["participants WHERE id", "identities WHERE participant_id", "profiles WHERE participant_id",
    "consents WHERE participant_id", "submissions WHERE participant_id"]) {
    assert.equal(psql(`SELECT count(*) FROM ${table} = ${pid}`), "0", table);
  }
  assert.equal(psql(`SELECT count(*) FROM partners WHERE email = '${A}'`), "0");
  // Only B's two conversations and one assignment file remain.
  assert.equal((await storedFiles()).length, 3);
  assert.equal(psql("SELECT count(*) FROM blob_deletions"), "0");
});

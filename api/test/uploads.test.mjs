// Uploads, tickets, removal, withdrawal and the researcher views. Every person and file is made up.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { BlobServiceClient } from "@azure/storage-blob";

const API = process.env.API;
const pseudonym = email => "P_" + createHmac("sha256", Buffer.from(process.env.PSEUDONYM_KEY.trim(), "hex")).update(email).digest("hex");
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
  recontact: true, consentSignature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", consentParticipate: true, consentGrades: false } });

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
const exam = { course: "01040031", tool: "Claude", purpose: "Exam prep", moed: "Moed A" };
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
  assert.deepEqual([first.body.submissions[0].course, first.body.submissions[0].moed], ["01040031", "Moed A"]);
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
  for (const no of [0, 1000, "abc", 2.5]) {
    assert.deepEqual((await upload(a, { ...assignment, assignmentNo: no }, chat("badno"), pdf(SHEET))).body.fields, ["assignmentNo"], `assignment number ${no}`);
  }
  assert.equal((await storedFiles()).length, 1, "nothing is kept from a refused upload");
});

test("one extra ticket for each different assignment file", async () => {
  await upload(a, { ...assignment, partner: "Yes", partnerEmails: [B, OUTSIDE] }, chat("two"), pdf(SHEET));
  assert.equal(await tickets(a), 3);
  await upload(a, { ...assignment, assignmentNo: 7 }, chat("three"), pdf(SHEET));
  assert.equal(await tickets(a), 4, "same file again: only the conversation counts");
  assert.equal(psql("SELECT string_agg(assignment_no::text, ',') FROM submissions WHERE assignment_no IS NOT NULL"), "7", "the optional assignment number is kept");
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

  assert.equal(psql("SELECT count(*) FROM partners WHERE code !~ '^P_[0-9a-f]{64}$'"), "0", "partners are kept as codes");
  assert.equal(psql("SELECT count(*) FROM information_schema.columns WHERE table_name = 'partners' AND column_name = 'email'"), "0", "no address column");
  assert.equal(psql(`SELECT count(*) FROM partners WHERE code = '${pseudonym(OUTSIDE)}'`), "1", "the outside partner is kept as a code");
  assert.equal((await call("POST", `/research/partners/${joint.sid}`, { cookie: r, body: {} })).status, 404, "no way to see partner addresses");
  assert.equal((await call("POST", `/research/identity/${joint.pid}`, { cookie: r, body: {} })).body.email, A);
  assert.equal((await call("GET", `/research/submissions/${joint.sid}/text`, { cookie: r })).body.text, chat("two"));
  assert.equal((await call("GET", `/research/submissions/${joint.sid}/text`, { cookie: a })).status, 403);
  assert.ok(Object.values((await call("POST", "/research/recontact", { cookie: r, body: {} })).body.emails).includes(A));
  assert.equal(psql("SELECT count(*) FROM audit_log WHERE action IN ('identity shown','conversation opened','recontact emails downloaded')"), "3");
  const log = await call("GET", "/research/audit", { cookie: r });
  assert.equal(log.status, 200);
  assert.ok(log.body.entries.some(e => e.action === "identity shown" && e.actor === R && e.target === joint.pid));
  assert.equal(log.body.entries.filter(e => e.target.includes("@")).length, 0, "targets never hold addresses");
  assert.equal((await call("GET", "/research/audit", { cookie: a })).status, 403);
});

test("researchers download CSVs and files for chosen conversations, and each request is logged", async () => {
  const r = await signIn(R, "researcher");
  const ids = (await call("GET", "/research/data", { cookie: r })).body.submissions.map(s => s.sid);
  const ask = (kind, list, header) => call("POST", "/research/export", { cookie: r, body: { kind, ids: list, header } });
  const before = Number(psql("SELECT count(*) FROM audit_log"));

  assert.equal((await call("POST", "/research/export", { cookie: a, body: { kind: "turns", ids } })).status, 403);
  assert.equal((await ask("turns", ["S1; DROP"])).status, 400);
  assert.equal((await ask("nonsense", ids)).status, 400);

  const conv = (await ask("conversations", ids)).body.csv.split("\r\n");
  assert.match(conv[0], /^participant_id,short_code,submission_id,file_name,source,moodle_task,round,date,course_number,course_name,/);
  assert.equal(conv[0].includes("format"), false);
  assert.ok(conv[0].includes(",assignment_number,"));
  assert.ok(conv.slice(1).some(l => l.includes(",7,")), "the assignment number is in the file");
  assert.equal(conv.length - 2, ids.length, "one row each, then the empty end");
  assert.match(conv[1], /^P_[0-9a-f]{64},P_[0-9a-f]{8},S\d{4},AIX-S\d{4}-P_[0-9a-f]{8}-/);
  assert.equal((await ask("conversations", ids, false)).body.csv.split("\r\n").length - 1, ids.length, "no header when joining chunks");

  const turns = (await ask("turns", ids)).body.csv.split("\r\n");
  assert.match(turns[0], /^turn_id,participant_id,submission_id,file_name,round,purpose,exam_sitting,course_number,course_name,turn_index,category,category_turn_index,word_count,text,code,notes$/);
  assert.equal(turns.filter(l => /,student,/.test(l)).length > 0 && turns.filter(l => /,model,/.test(l)).length > 0, true);
  assert.match(turns[1], /,1,student,1,\d+,.*,,$/);
  const only = who => call("POST", "/research/export", { cookie: r, body: { kind: "turns", ids, who } }).then(x => x.body.csv.split("\r\n").slice(1, -1));
  const students = await only("student"), models = await only("model");
  assert.ok(students.length > 0 && models.length > 0 && students.length + models.length === turns.length - 2);
  assert.ok(students.every(l => /,student,/.test(l)) && models.every(l => /,model,/.test(l)));

  const withPdf = (await call("GET", "/research/data", { cookie: r })).body.submissions.filter(s => s.pdf).map(s => s.sid);
  assert.ok(withPdf.length >= 3, "the test has assignments with PDFs");
  const list = (await ask("assignments", ids)).body.csv.split("\r\n");
  assert.match(list[0], /^pdf_file_name,conversation_file_name,participant_id,short_code,submission_id,round,date,course_number,course_name,course_other,assignment_number,/);
  assert.equal(list.length - 2, withPdf.length, "one row for each PDF");
  assert.match(list[1], /^AIX-S\d{4}-P_[0-9a-f]{8}-.*-assignment\.pdf,AIX-S\d{4}-/);
  assert.ok(list.some(l => /,7,/.test(l)), "the assignment number is in the list");
  const one = (await ask("pdfs", [withPdf[0]])).body.files;
  assert.equal(one.length, 1);
  assert.match(one[0].name, /-assignment\.pdf$/);
  assert.equal(Buffer.from(one[0].data, "base64").subarray(0, 4).toString(), "%PDF");
  assert.deepEqual((await ask("pdfs", ids.filter(id => !withPdf.includes(id)).slice(0, 1))).body.files, [], "a conversation without a PDF gives nothing");

  const files = (await ask("files", ids)).body.files;
  assert.equal(files.length, ids.length);
  assert.ok(files.some(f => f.text === chat("two")));
  assert.match(files[0].name, /^AIX-S\d{4}-P_[0-9a-f]{8}-.*\.txt$/);

  const people = (await call("GET", "/research/data", { cookie: r })).body.participants.map(p => p.pid);
  const part = (await ask("participants", people)).body.csv;
  assert.match(part.split("\r\n")[0], /^participant_id,short_code,round,faculty,faculty_other,year,year_other,gpa,previous_participation,consent_grades,recontact,conversations/);
  // Who partnered with whom shows in both students' rows (A named B on a joint conversation), and the count of the others.
  const rowsOf = part.split("\r\n").slice(1, -1).map(l => l.split(","));
  const cols = part.split("\r\n")[0].split(",");
  const [ja, ps, np] = ["joint_conversations", "partner_short_codes", "partners_not_registered"].map(c => cols.indexOf(c));
  const withPartner = rowsOf.filter(row => row[ps]);
  assert.equal(withPartner.length, 2, "A and B both list each other");
  assert.ok(withPartner.every(row => /^P_[0-9a-f]{8}$/.test(row[ps])));
  assert.ok(rowsOf.some(row => Number(row[ja]) >= 1 && Number(row[np]) >= 1), "the joint conversation also named someone not registered");
  for (const text of [conv.join(""), turns.join(""), part]) {
    assert.equal(text.includes("@"), false, "no email addresses");
    assert.equal(/Student [AB]/.test(text), false, "no names");
  }
  assert.match(psql("SELECT string_agg(target, ';') FROM audit_log WHERE action = 'download'"), /turns, \d+ item\(s\)/);
  assert.ok(Number(psql("SELECT count(*) FROM audit_log")) - before >= 1, "downloads are logged");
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

test("researchers add speaker labels by hand; they apply to new uploads", async () => {
  const r = await signIn(R, "researcher");
  const label = (method, path, body, cookie = r) => call(method, `/research/labels${path}`, { cookie, body });
  const odd = tag => `Zed: question ${tag}\nQux: answer ${tag}\nZed: thanks ${tag}`;
  assert.equal((await label("POST", "", { speaker: "student", label: "Zed" }, b)).status, 403);
  assert.equal((await upload(b, exam, odd("one"))).body.error, "vMarkers", "unknown labels are refused");
  for (const bad of [{ speaker: "x", label: "Zed" }, { speaker: "student", label: "Z" }, { speaker: "student", label: "a:b" }, { speaker: "student", label: "x".repeat(31) }])
    assert.equal((await label("POST", "", bad)).status, 400, JSON.stringify(bad));
  assert.equal((await label("POST", "", { speaker: "student", label: "user" })).status, 409, "already built in");
  const zed = (await label("POST", "", { speaker: "student", label: "Zed" })).body.label;
  const qux = (await label("POST", "", { speaker: "model", label: "Qux" })).body.label;
  assert.equal((await label("POST", "", { speaker: "model", label: "zed" })).status, 409, "same label twice");
  assert.deepEqual((await call("GET", "/research/checks", { cookie: r })).body.custom.map(x => x.label), ["Zed", "Qux"]);
  assert.deepEqual((await call("GET", "/catalog")).body.labels, { student: ["Zed"], model: ["Qux"] });
  const saved = await upload(b, exam, odd("two"));
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  const sid = saved.body.sid;
  assert.equal(psql(`SELECT student_labels::text || model_labels::text FROM submissions WHERE id = ${Number(sid.slice(1))}`), "{Zed}{Qux}");
  assert.match((await call("POST", "/research/export", { cookie: r, body: { kind: "turns", ids: [sid] } })).body.csv, /,student,1,\d+,question two,/);
  assert.equal((await label("DELETE", `/${zed.id}`)).status, 409, "a stored file was read with it");
  await call("DELETE", `/submissions/${sid}`, { cookie: b });
  assert.equal((await label("DELETE", `/${zed.id}`)).status, 200);
  assert.equal((await label("DELETE", `/${qux.id}`)).status, 200);
  assert.equal((await label("DELETE", `/${qux.id}`)).status, 404);
  assert.equal((await upload(b, exam, odd("three"))).body.error, "vMarkers");
});

test("rounds are kept by the server, one open at a time; draws are run and recorded by the server", async () => {
  const r = await signIn(R, "researcher");
  const post = (path, body, cookie = r) => call("POST", path, { cookie, body });
  const data = async () => (await call("GET", "/research/data", { cookie: r })).body.rounds;

  assert.equal((await post("/research/rounds", { name: "X", opens: "2027-01-01", closes: "2027-02-01" }, b)).status, 403);
  for (const bad of [{ name: "", opens: "2027-01-01", closes: "2027-02-01" }, { name: "X", opens: "2027-03-01", closes: "2027-02-01" }, { name: "X", opens: "tomorrow", closes: "2027-02-01" }])
    assert.equal((await post("/research/rounds", bad)).status, 400, JSON.stringify(bad));
  const added = (await post("/research/rounds", { name: "Autumn 2027", opens: "2027-10-01", closes: "2028-02-01" })).body.round;
  assert.deepEqual([added.id, added.open, added.opens], ["R_AUTUMN_2027", false, "2027-10-01"]);
  assert.equal((await post("/research/rounds", { name: "Autumn 2027", opens: "2027-10-01", closes: "2028-02-01" })).body.round.id, "R_AUTUMN_2027_2");
  assert.ok((await data()).some(x => x.id === added.id && x.name.en === "Autumn 2027"));

  const wasOpen = psql("SELECT string_agg(id, ',') FROM rounds WHERE is_open");
  assert.equal((await post(`/research/rounds/${added.id}`, { open: true }, b)).status, 403);
  assert.equal((await post("/research/rounds/NOPE", { open: true })).status, 404);
  assert.equal((await post(`/research/rounds/${added.id}`, { open: "yes" })).status, 400);
  assert.equal((await post(`/research/rounds/${added.id}`, { open: true })).status, 200);
  assert.equal(psql("SELECT string_agg(id, ',') FROM rounds WHERE is_open"), added.id, "opening one closes the others");
  assert.equal((await post(`/research/rounds/${added.id}`, { open: false })).status, 200);
  assert.equal(psql("SELECT count(*) FROM rounds WHERE is_open"), "0");
  psql("UPDATE rounds SET is_open = true WHERE id = ANY(string_to_array('" + wasOpen + "', ','))");
  psql("DELETE FROM rounds WHERE id LIKE 'R_AUTUMN_2027%'");

  // Draws: everyone with a ticket is in the pool, each winner once, and the draw is on record.
  assert.equal((await post("/research/draws", { winners: 1 }, b)).status, 403);
  for (const bad of [0, -1, 1.5, "x", 500]) assert.equal((await post("/research/draws", { winners: bad })).status, 400, String(bad));
  const pool = Number(psql("SELECT count(*) FROM participant_tickets WHERE tickets > 0"));
  assert.ok(pool >= 2);
  const first = (await post("/research/draws", { winners: 1 })).body.draw;
  assert.equal(first.winners.length, 1);
  assert.match(first.winners[0].pid, /^P\d+$/);
  assert.match(first.winners[0].short, /^P_[0-9a-f]{8}$/);
  const all = (await post("/research/draws", { winners: 200 })).body.draw;
  assert.equal(all.winners.length, pool, "more winners asked than people: everyone, once");
  assert.equal(new Set(all.winners.map(w => w.pid)).size, pool);
  const listed = (await call("GET", "/research/draws", { cookie: r })).body.draws;
  assert.deepEqual(listed.map(d => d.id).slice(0, 2), [all.id, first.id], "newest first");
  assert.equal((await call("GET", "/research/draws", { cookie: b })).status, 403);
  assert.match(psql("SELECT string_agg(action, ',' ORDER BY id) FROM audit_log WHERE action LIKE 'round %' OR action = 'draw run'"), /round added.*round opened.*round closed.*draw run/);
  psql("DELETE FROM draws");
});

test("a conversation with only one side is flagged for researchers", async () => {
  const cookie = await signIn(R, "researcher");
  const [id, turns] = psql("SELECT id || ' ' || model_turns FROM submissions ORDER BY id LIMIT 1").split(" ");
  const load = async () => (await call("GET", "/research/data", { cookie })).body.submissions.find(s => s.sid === `S${id.padStart(4, "0")}`);
  assert.ok(!(await load()).warnings.includes("no AI message"));
  psql(`UPDATE submissions SET model_turns = 0 WHERE id = ${id}`);
  const flagged = await load();
  psql(`UPDATE submissions SET model_turns = ${turns} WHERE id = ${id}`);
  assert.ok(flagged.warnings.includes("no AI message"), "counted with the other warnings, also in the CSV");
});

test("weekly reminders: students who have not unsubscribed, who have not uploaded for a week, while a round is open, once a week", async () => {
  const r = await signIn(R, "researcher");
  const mails = () => readFileSync(process.env.MAIL_FILE, "utf8").trim().split("\n").map(l => JSON.parse(l)).filter(m => m.reminder);
  const list = async () => (await call("GET", "/research/reminders", { cookie: r })).body;
  const counts = async () => { const { subscribed, due } = await list(); return { subscribed, due }; };
  const send = () => call("POST", "/research/reminders", { cookie: r, body: {} });
  const pid = async cookie => Number((await call("GET", "/me", { cookie })).body.pid.slice(1));

  assert.equal((await call("GET", "/research/reminders", { cookie: a })).status, 403);
  assert.equal((await call("POST", "/research/reminders", { cookie: a })).status, 403);
  psql("UPDATE participants SET remind_uploads = false, reminded_at = NULL");
  assert.deepEqual(await counts(), { subscribed: 0, due: 0 });
  assert.equal((await send()).body.sent, 0, "everyone unsubscribed");

  // Both have uploaded in the last 7 days: nobody is due, even when subscribed.
  psql(`UPDATE participants SET remind_uploads = true WHERE id IN (${await pid(a)}, ${await pid(b)})`);
  assert.deepEqual(await counts(), { subscribed: 2, due: 0 });

  // A's last conversation was ten days ago; B unsubscribed.
  psql(`UPDATE submissions SET created_at = now() - interval '10 days' WHERE participant_id = ${await pid(a)}`);
  psql(`UPDATE participants SET remind_uploads = false WHERE id = ${await pid(b)}`);
  assert.deepEqual(await counts(), { subscribed: 1, due: 1 });
  // The list shows why: how many conversations, when the last one was, and whether a reminder is due.
  const row = (await list()).students.find(s => s.due);
  assert.match(row.short, /^P_[0-9a-f]{8}$/);
  assert.deepEqual([row.conversations >= 1, /^\d{4}-\d{2}-\d{2}$/.test(row.lastUpload), row.remindedAt, row.due], [true, true, null, true]);
  psql("UPDATE rounds SET is_open = false");
  assert.equal((await counts()).due, 0, "no open round, no reminders");
  psql("UPDATE rounds SET is_open = true");
  const before = mails().length;
  assert.deepEqual((await send()).body, { sent: 1, failed: 0 });
  const mail = mails().at(-1);
  assert.equal(mails().length, before + 1);
  assert.equal(mail.email, A);
  assert.match(mail.text, /כרטיס/, "always in Hebrew");
  const link = mail.text.match(/https:\/\/portal\.test\/api(\/unsubscribe\?t=\S+)/)?.[1];
  assert.ok(link, "the email has an unsubscribe link");
  assert.match(mail.text, /aixlearn\.research@gmail\.com/, "the team address");
  assert.equal((await send()).body.sent, 0, "not twice in the same week");
  assert.equal((await counts()).due, 0);
  psql(`UPDATE participants SET reminded_at = now() - interval '8 days' WHERE id = ${await pid(a)}`);
  assert.equal((await counts()).due, 1, "a week later they are due again");

  // The link works without signing in. Opening it changes nothing; pressing the button does.
  const api = process.env.API, id = await pid(a);
  const subscribed = () => psql(`SELECT remind_uploads FROM participants WHERE id = ${id}`);
  assert.equal((await fetch(api + link)).status, 200);
  assert.equal(subscribed(), "t", "opening the link is not enough");
  const forged = link.replace(`t=${id}.`, `t=${await pid(b)}.`);
  assert.equal((await fetch(api + forged, { method: "POST" })).status, 400, "a link only works for its own student");
  assert.equal((await fetch(`${api}/unsubscribe`, { method: "POST" })).status, 400);
  const form = { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "" };
  assert.equal((await fetch(api + link, form)).status, 200);
  assert.equal(subscribed(), "f");
  assert.equal((await counts()).due, 0, "no more reminders");
  assert.equal((await list()).students.find(s => s.pid === `P${id}`).subscribed, false, "still listed, as unsubscribed");

  // Someone who took part in an earlier wave and registered again is reminded like everyone else.
  psql(`UPDATE participants SET remind_uploads = true, legacy_source = 'qualtrics' WHERE id = ${id}`);
  assert.equal((await counts()).due, 1);
  psql(`UPDATE participants SET legacy_source = NULL WHERE id = ${id}`);
  psql("UPDATE participants SET remind_uploads = false, reminded_at = NULL");
  psql(`UPDATE submissions SET created_at = now() WHERE participant_id = ${await pid(a)}`);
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
  assert.equal(psql(`SELECT count(*) FROM partners WHERE code = '${pseudonym(A)}'`), "0");
  // Only B's two conversations and one assignment file remain.
  assert.equal((await storedFiles()).length, 3);
  assert.equal(psql("SELECT count(*) FROM blob_deletions"), "0");
});

test("question versions: drafts, publishing, wording fixes; and the per-conversation questions are required", async () => {
  const r = await signIn(R, "researcher");
  const sets = path => call("GET", `/research/question-sets${path}`, { cookie: r });
  const send = (method, path, body, cookie = r) => call(method, `/research/question-sets${path}`, { cookie, body });
  const all = async () => (await call("GET", "/research/questions", { cookie: r })).body.questions;
  const shown = async () => (await call("GET", "/catalog")).body.questions.map(q => q.id);
  const text = { he: "שאלה", ar: "سؤال", en: "Made up question" };
  const opt = n => ({ he: `ה${n}`, ar: `ع${n}`, en: `Choice ${n}` });
  const live = async scope => (await sets("")).body.sets.find(x => x.scope === scope && x.status === "live");

  assert.equal((await call("GET", "/research/questions", { cookie: b })).status, 403);
  assert.equal((await send("GET", "", undefined, b)).status, 403);
  assert.equal((await send("POST", "", { scope: "Each upload", from: "empty" }, b)).status, 403);
  assert.deepEqual((await sets("")).body.sets.map(x => [x.scope, x.name, x.status]).sort(),
    [["Each upload", "Version 1", "live"], ["Profile", "Version 1", "live"], ["Survey", "Version 1", "live"]]);
  const v1 = await live("Each upload");

  // A live version only allows wording fixes.
  const tool = (await all()).find(q => q.id === "q_tool");
  const ask = (id, body) => call("POST", `/research/questions/${id}`, { cookie: r, body });
  const fixed = (await ask("q_tool", { text: { ...tool.text, en: "Which AI tool?" }, options: tool.opts })).body.question;
  assert.equal(fixed.text.en, "Which AI tool?");
  assert.equal((await ask("q_tool", { text: tool.text, options: tool.opts.slice(1) })).status, 400, "an option removed");
  assert.equal((await ask("q_tool", { text: tool.text, options: [...tool.opts].reverse() })).status, 400, "options reordered");
  assert.equal((await ask("q_tool", { text: { ...tool.text, ar: " " }, options: tool.opts })).status, 400);
  assert.equal((await ask("nonexistent", { text })).status, 404);
  await ask("q_tool", { text: tool.text, options: tool.opts });

  // A new version: only one draft per kind of question; "empty" keeps the core questions.
  assert.equal((await send("POST", "", { scope: "Nowhere", from: "empty" })).status, 400);
  const empty = (await send("POST", "", { scope: "Each upload", from: "empty" })).body.set;
  assert.equal(empty.name, "Version 2");
  assert.equal((await send("POST", "", { scope: "Each upload", from: "current" })).status, 409);
  const coreIds = (await sets(`/${empty.id}`)).body.set.questions.map(q => q.id);
  assert.deepEqual(coreIds.sort(), ["q_course", "q_moed", "q_partner", "q_purpose", "q_reason", "q_tool"]);
  assert.equal((await send("DELETE", `/${v1.id}`)).status, 409, "a live version can't be deleted");
  assert.equal((await send("DELETE", `/${empty.id}`)).status, 200);
  const draft = (await send("POST", "", { scope: "Each upload", from: "current" })).body.set;
  const start = (await sets(`/${draft.id}`)).body.set.questions;
  assert.deepEqual(start.map(q => q.id), (await all()).filter(q => q.scope === "Each upload" && !q.retired).map(q => q.id));

  // Saving: core questions can't be dropped or changed in structure; the draft can be incomplete, publishing can't.
  const asked = (await send("PUT", `/${draft.id}`, { questions: [
    { type: "choice", required: true, text: { he: "שאלה", ar: "", en: "Made up question" }, opts: [opt(1), { he: "", ar: "", en: "" }] },
    { id: "q_tool", type: "text", required: false, text: tool.text, opts: tool.opts },
  ] })).body.set.questions;
  assert.equal(asked[0].id, undefined);
  assert.equal(asked[1].id, "q_tool");
  assert.equal(asked.find(q => q.id === "q_tool").type, "choice");
  assert.equal(asked.find(q => q.id === "q_tool").required, true);
  assert.equal(asked.filter(q => q.core).length, 6, "core questions came back");
  assert.equal((await send("PUT", `/${draft.id}`, { questions: [{ id: "sv_age", type: "text", text }] })).status, 400, "a question of another kind");
  assert.equal((await send("PUT", `/${draft.id}`, { questions: [{ type: "multi", text, opts: [] }] })).status, 400, "several answers only in the questionnaire");
  const blocked = await send("POST", `/${draft.id}/publish`);
  assert.equal(blocked.status, 400);
  assert.equal(blocked.body.error, "incomplete");
  assert.ok(blocked.body.problems.some(x => /Arabic/.test(x)) && blocked.body.problems.some(x => /option 2/.test(x)), blocked.body.problems.join("; "));
  assert.equal((await live("Each upload")).id, v1.id, "still version 1");
  assert.equal((await shown()).includes("cq_made_up_question"), false, "students don't see a draft");

  // Complete it and publish: new question gets an id, kept ones keep theirs, the old version is archived.
  const done = asked.map(q => q.id ? q : { ...q, text, opts: [opt(1), opt(2)] });
  await send("PUT", `/${draft.id}`, { questions: done.map((q, i) => i ? q : { ...q, text }) });
  const pub = await send("POST", `/${draft.id}/publish`);
  assert.equal(pub.status, 200, JSON.stringify(pub.body));
  const v2 = await live("Each upload");
  assert.equal(v2.id, draft.id);
  assert.equal((await sets(`/${v1.id}`)).body.set.status, "archived");
  assert.ok((await sets(`/${v1.id}`)).body.set.questions.some(q => q.id === "q_tool"));
  assert.ok((await shown()).includes("cq_made_up_question"));
  const madeQ = (await all()).find(q => q.id === "cq_made_up_question");
  assert.deepEqual(madeQ.opts.map(o => o.v), ["Choice 1", "Choice 2"]);
  assert.equal((await send("PUT", `/${draft.id}`, { questions: [] })).status, 409, "published versions are locked");

  // Next version from the current one: leaving a question out retires it; the answers it had are kept.
  const next = (await send("POST", "", { scope: "Each upload", from: "current" })).body.set;
  const keep = (await sets(`/${next.id}`)).body.set.questions.filter(q => q.id !== "cq_made_up_question");
  await send("PUT", `/${next.id}`, { questions: keep });
  assert.equal((await send("POST", `/${next.id}/publish`)).status, 200);
  assert.equal((await shown()).includes("cq_made_up_question"), false);
  assert.equal(psql("SELECT retired FROM questions WHERE id = 'cq_made_up_question'"), "t");
  assert.deepEqual((await sets("")).body.sets.filter(x => x.scope === "Each upload").map(x => [x.name, x.status]),
    [["Version 1", "archived"], ["Version 2", "archived"], ["Version 3", "live"]]);
  assert.match(psql("SELECT string_agg(action || ':' || target, ', ' ORDER BY id) FROM audit_log WHERE action LIKE 'question %'"),
    /question wording changed:q_tool.*question version started:Each upload Version 2 \(empty\).*question version published:Each upload Version 2/);

  // The real per-conversation questions: all required, answers must be one of the options.
  psql("DELETE FROM questions WHERE NOT core");
  execFileSync(process.execPath, ["scripts/add-conversation-questions.mjs"], { env: process.env });
  assert.equal(psql("SELECT count(*) FROM questions WHERE NOT core AND required AND scope = 'Each upload'"), "2");
  const answers = { q_goal_reached: "4", q_learning_contribution: "3" };
  const missing = await upload(b, { ...exam, custom: {} }, chat("alpha"));
  assert.equal(missing.status, 400, "answers are required");
  assert.deepEqual(missing.body.fields.sort(), Object.keys(answers).sort());
  assert.deepEqual((await upload(b, { ...exam, custom: { ...answers, q_goal_reached: "9" } }, chat("alpha"))).body.fields, ["q_goal_reached"], "not one of the options");
  const saved = await upload(b, { ...exam, custom: answers }, chat("alpha"));
  assert.equal(saved.status, 201);
  assert.equal(JSON.parse(psql(`SELECT custom FROM submissions WHERE id = ${Number(saved.body.sid.slice(1))}`)).q_learning_contribution, "3");
  assert.equal(psql(`SELECT question_set FROM submissions WHERE id = ${Number(saved.body.sid.slice(1))}`), String((await live("Each upload")).id), "stamped with the live version");

  // They come out in the conversations CSV, in the order they were added.
  const csv = (await call("POST", "/research/export", { cookie: r, body: { kind: "conversations", ids: [saved.body.sid] } })).body.csv.split("\r\n");
  assert.match(csv[0], /,warnings,question_version,q_goal_reached,q_learning_contribution$/);
  assert.match(csv[1], /,Version \d+,4,3$/);
  psql("DELETE FROM questions WHERE NOT core");
});

test("the general questionnaire: required before uploading, editable afterwards, in the researchers' files", async () => {
  const r = await signIn(R, "researcher");
  execFileSync(process.execPath, ["scripts/add-survey.mjs"], { env: process.env });
  assert.equal(psql("SELECT count(*) FROM questions WHERE scope = 'Survey' AND type <> 'note' AND required"), "11");
  const survey = (cookie = b) => call("GET", "/me/survey", { cookie });
  const pidOf = async cookie => Number((await call("GET", "/me", { cookie })).body.pid.slice(1));
  const put = (answers, cookie = b) => call("PUT", "/me/survey", { cookie, body: { answers } });
  const answers = {
    sv_age: "25-34", sv_gender: "Female", sv_ai_frequency: "Rarely", sv_ai_uses: ["Studying for exams", "Other"], sv_ai_uses_other: "Debugging",
    sv_ai_tools: ["ChatGPT", "Claude"], sv_k_programming: "No", sv_k_prompt_wording: "False",
    sv_k_ai_technologies: ["Social networks", "Streaming services"], sv_k_wrong_info: "True", sv_k_how_it_answers: "True", sv_k_varied_answers: "True" };

  assert.equal(psql("SELECT count(*) FROM questions WHERE id IN ('sv_gender', 'sv_k_ai_technologies') AND options @> '[{\"v\": \"Prefer not to say\"}]' OR options @> '[{\"v\": \"None\"}]' AND id = 'sv_k_ai_technologies'"), "2");
  assert.equal((await survey()).body.done, false);
  assert.equal((await call("GET", "/me", { cookie: b })).body.survey.done, false);
  const blocked = await upload(b, exam, chat("survey one"));
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error, "errSurvey");
  assert.equal((await call("GET", "/me/survey", {})).status, 401);
  assert.equal((await call("GET", "/me/survey", { cookie: r })).status, 403, "researchers have no questionnaire");

  const { sv_age, ...withoutAge } = answers;
  assert.deepEqual((await put(withoutAge)).body.fields, ["sv_age"], "required");
  assert.deepEqual((await put({ ...answers, sv_k_wrong_info: "Maybe" })).body.fields, ["sv_k_wrong_info"], "not an option");
  assert.deepEqual((await put({ ...answers, sv_ai_tools: ["None", "Claude"] })).body.fields, ["sv_ai_tools"], "'I don't use AI' can't go with a tool");
  assert.deepEqual((await put({ ...answers, sv_ai_tools: ["Claude", "Claude"] })).body.fields, ["sv_ai_tools"], "no repeats");
  assert.deepEqual((await put({ ...answers, sv_ai_uses_other: "x".repeat(41) })).body.fields, ["sv_ai_uses_other"], "the text behind Other has a length limit");
  assert.deepEqual((await put({ ...answers, sv_ai_tools: [] })).body.fields, ["sv_ai_tools"], "several-answer questions need one");
  assert.equal((await put(answers, a)).status, 401, "withdrawn student");

  const ticketsBefore = (await call("GET", "/me", { cookie: b })).body.tickets;
  assert.equal((await call("GET", "/me", { cookie: b })).body.surveyTicket, false);
  // "Other" without any text is fine: it is counted as Other.
  const saved = await put({ ...answers, sv_ai_uses_other: "" });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.done, true);
  assert.equal(saved.body.answers.sv_ai_uses_other, undefined);
  assert.deepEqual(saved.body.answers.sv_ai_uses, ["Studying for exams", "Other"]);
  assert.equal(psql(`SELECT answers->>'sv_ai_uses_other' IS NULL FROM surveys WHERE participant_id = ${await pidOf(b)}`), "t");
  // finishing the questionnaire earns one ticket, once
  const me = (await call("GET", "/me", { cookie: b })).body;
  assert.equal(me.surveyTicket, true);
  assert.equal(me.tickets, ticketsBefore + 1);
  assert.equal((await put(answers)).status, 200);
  assert.equal((await call("GET", "/me", { cookie: b })).body.tickets, ticketsBefore + 1, "editing the answers does not earn it again");
  assert.equal(psql(`SELECT answers->>'sv_ai_uses_other' FROM surveys WHERE participant_id = ${await pidOf(b)}`), "Debugging", "an edit is saved in the database");
  assert.deepEqual((await survey()).body.answers.sv_ai_tools, ["ChatGPT", "Claude"]);
  assert.equal((await call("GET", "/me", { cookie: b })).body.survey.done, true);
  assert.equal((await upload(b, exam, chat("survey one"))).status, 201, "uploads open once it's done");

  // Editing later replaces the answers.
  assert.equal((await put({ ...answers, sv_ai_frequency: "Every day", sv_ai_tools: ["None"] })).status, 200);
  assert.equal((await survey()).body.answers.sv_ai_frequency, "Every day");
  assert.equal(psql(`SELECT answers->>'sv_ai_frequency' FROM surveys WHERE participant_id = ${await pidOf(b)}`), "Every day", "the edit is in the database");

  // The researchers see it, as a column per question and no identities.
  const data = (await call("GET", "/research/data", { cookie: r })).body;
  assert.equal(data.participants.find(p => p.survey).survey.sv_ai_frequency, "Every day");
  const pid = data.participants.find(p => p.survey).pid;
  const csv = (await call("POST", "/research/export", { cookie: r, body: { kind: "participants", ids: [pid] } })).body.csv.split("\r\n");
  assert.match(csv[0], /,conversations,joint_conversations,partner_participant_ids,partner_short_codes,partners_not_registered,profile_version,questionnaire_version,sv_age,sv_gender,sv_ai_frequency,sv_ai_uses,sv_ai_uses_other,sv_ai_tools,sv_ai_tools_other,sv_k_programming,sv_k_prompt_wording,sv_k_ai_technologies,sv_k_wrong_info,sv_k_how_it_answers,sv_k_varied_answers$/);
  assert.match(csv[1], /,Version \d+,Version \d+,.*25-34,Female,Every day,Studying for exams;Other,Debugging,None,,No,False,Social networks;Streaming services,True,True,True$/);
  assert.equal(csv.join("").includes("@"), false);

  // A new questionnaire version with a required question: students are asked again, and the answers are stamped.
  const text = { he: "שאלה", ar: "سؤال", en: "Added later" };
  const opt = n => ({ he: `ה${n}`, ar: `ع${n}`, en: `Choice ${n}` });
  const sets = path => call("GET", `/research/question-sets${path}`, { cookie: r });
  const send = (method, path, body) => call(method, `/research/question-sets${path}`, { cookie: r, body });
  const before = (await sets("")).body.sets.find(x => x.scope === "Survey" && x.status === "live");
  assert.equal(psql(`SELECT question_set FROM surveys WHERE participant_id = ${Number(pid.slice(1))}`), String(before.id));
  const draft = (await send("POST", "", { scope: "Survey", from: "current" })).body.set;
  const kept = (await sets(`/${draft.id}`)).body.set.questions;
  await send("PUT", `/${draft.id}`, { questions: [...kept,
    { type: "multi", required: true, text, opts: [opt(1), opt(2)] },
    { type: "note", required: true, text: { he: "הערה", ar: "ملاحظة", en: "A note" }, opts: [] }] });
  assert.equal((await survey()).body.done, true, "nothing changes until it is published");
  assert.equal((await send("POST", `/${draft.id}/publish`)).status, 200);
  const published = (await sets(`/${draft.id}`)).body.set.questions;
  assert.equal(published.find(q => q.type === "note").required, false, "notes are never required");
  assert.equal((await survey()).body.done, false, "asked again, only the new question is missing");
  assert.equal((await upload(b, exam, chat("survey two"))).status, 403);
  const added = (await call("GET", "/research/questions", { cookie: r })).body.questions.find(q => q.id === "cq_added_later");
  assert.equal(added.required, true);
  const retire = (await send("POST", "", { scope: "Survey", from: "current" })).body.set;
  await send("PUT", `/${retire.id}`, { questions: (await sets(`/${retire.id}`)).body.set.questions.filter(q => q.id !== "cq_added_later") });
  assert.equal((await send("POST", `/${retire.id}/publish`)).status, 200);
  assert.equal((await survey()).body.done, true);
  psql("DELETE FROM questions WHERE scope = 'Survey'");
});

test("the answer key of the knowledge questions is for researchers only", async () => {
  const r = await signIn(R, "researcher");
  execFileSync(process.execPath, ["scripts/add-survey.mjs"], { env: process.env });
  const mine = (await call("GET", "/research/questions", { cookie: r })).body.questions;
  assert.deepEqual(mine.find(q => q.id === "sv_k_programming").key, ["No"]);
  assert.deepEqual(mine.find(q => q.id === "sv_k_ai_technologies").key, ["Social networks", "Streaming services"]);
  assert.equal(mine.filter(q => q.key).length, 6);
  const shown = (await call("GET", "/catalog")).body.questions;
  assert.ok(shown.some(q => q.id === "sv_k_programming"));
  assert.equal(JSON.stringify(shown).includes("answer_key") || shown.some(q => "key" in q), false, "students never get the key");
});

test("every Technion course is on the list, and researchers can add a missing one", async () => {
  const list = (await call("GET", "/catalog")).body.courses;
  assert.equal(list.length >= 1280, true);
  const one = list.find(c => c.num === "02340114");
  assert.deepEqual([one.name, one.fac], ["Introduction to Computer Science", "Faculty of Computer Science"]);
  assert.match(one.he, /^מבוא למדעי המחשב/);

  const r = await signIn(R, "researcher");
  const course = { num: "09990001", name: "Test course", he: "קורס בדיקה", fac: "Faculty of Mathematics", facHe: "הפקולטה למתמטיקה" };
  assert.equal((await call("POST", "/research/courses", { cookie: r, body: { ...course, num: "99999" } })).status, 400);
  assert.equal((await call("POST", "/research/courses", { cookie: r, body: course })).status, 200);
  assert.equal((await call("POST", "/research/courses", { cookie: r, body: course })).status, 409);
  assert.equal((await call("GET", "/catalog")).body.courses.some(c => c.num === course.num), true);
  const s = await signIn(A);
  assert.equal((await call("POST", "/research/courses", { cookie: s, body: { ...course, num: "09990002" } })).status, 403);
});

test("many uploads at once: different conversations all save, the same one saves once, no stray files", async () => {
  const c = await signIn("upload.c@campus.technion.ac.il"); await register(c, "Student C");
  const before = (await storedFiles()).length;
  psql("UPDATE questions SET required = false WHERE scope = 'Survey'");   // the questionnaire isn't what is tested here
  const different = await Promise.all(Array.from({ length: 20 }, (_, i) => upload(c, exam, chat(`parallel-${i}`))));
  assert.deepEqual(different.map(r => r.status), Array(20).fill(201));
  const same = await Promise.all(Array.from({ length: 10 }, () => upload(c, exam, chat("parallel-same"))));
  psql("UPDATE questions SET required = true WHERE scope = 'Survey' AND type <> 'note'");
  assert.equal(same.filter(r => r.status === 201).length, 1);
  assert.deepEqual([...new Set(same.filter(r => r.status !== 201).map(r => r.body.error))], ["vDup"]);
  psql("UPDATE blob_deletions SET not_before = now()");
  await call("GET", "/me", { cookie: c });
  assert.equal(psql("SELECT count(*) FROM submissions WHERE text_sha256 IS NOT NULL AND participant_id = (SELECT id FROM participants WHERE email = 'upload.c@campus.technion.ac.il')"), "21");
  // Every stored file belongs to a record (the losing uploads' files are removed by the clean-up).
  const known = new Set(psql("SELECT blob_path FROM submissions UNION SELECT blob_path FROM assignment_files UNION SELECT blob_path FROM blob_deletions").split("\n"));
  const stray = (await storedFiles()).filter(p => !known.has(p));
  assert.deepEqual(stray, [], `stray files: ${stray.length}, started with ${before}`);
});

test("size limits: 25 MB for each file, 28 MB for a conversation and its PDF together", async () => {
  const c = await signIn("upload.c@campus.technion.ac.il");
  const filler = n => "User: q\nAI: " + "a".repeat(n) + "\nUser: thanks\n";
  const check = text => call("POST", "/files/check", { cookie: c, form: formOf({ text }) });
  assert.equal((await check(filler(26 * 1024 * 1024))).body.error, "vTooBig");
  assert.equal((await check(filler(10 * 1024 * 1024))).status, 200);
  const sheet = Buffer.concat([pdf(SHEET), Buffer.alloc(14 * 1024 * 1024)]);   // junk after the end of a valid PDF
  const both = await upload(c, assignment, filler(15 * 1024 * 1024), sheet);
  assert.deepEqual([both.status, both.body.error], [413, "vTooBigBoth"], "refused before reading it");
  psql("UPDATE questions SET required = false WHERE scope = 'Survey'");   // the questionnaire isn't what is tested here
  const close = await upload(c, assignment, filler(14 * 1024 * 1024), Buffer.concat([pdf(SHEET), Buffer.alloc(14 * 1024 * 1024 + 20_000)]));
  assert.deepEqual([close.status, close.body.error], [422, "vTooBigBoth"], "just over the limit");
});

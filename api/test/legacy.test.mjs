// People and conversations from the earlier waves (Qualtrics, Moodle): researcher-only, never on a student's pages,
// no tickets, and linked to a student who registers later. Every person and file is made up.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";

const API = process.env.API;
const psql = sql => execFileSync(`${process.env.PGBIN ?? "/opt/homebrew/opt/postgresql@16/bin"}/psql`,
  ["-tA", "-d", process.env.DATABASE_URL, "-c", sql]).toString().trim();
const lastCode = email => readFileSync(process.env.MAIL_FILE, "utf8").trim().split("\n")
  .map(line => JSON.parse(line)).filter(m => m.email === email).at(-1)?.code;
async function call(method, path, { body, form, cookie } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body) headers["content-type"] = "application/json";
  if (form) headers["x-aixlearn"] = "1";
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
const fingerprint = text => createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest("hex");
const chat = tag => `User: question ${tag}\nAI: answer ${tag}\nUser: thanks ${tag}`;

const OLD = "old.student@campus.technion.ac.il", NEW = "new.student@campus.technion.ac.il", R = "researcher.legacy@technion.ac.il";
const ANON = `P_${"c".repeat(64)}`;
let old, fresh, researcher, oldPid;

before(async () => {
  psql("UPDATE check_settings SET min_student_turns = 2, min_model_turns = 1");
  psql(`INSERT INTO researchers (email) VALUES ('${R}') ON CONFLICT DO NOTHING`);
  old = await signIn(OLD);
  const registered = await call("POST", "/me", { cookie: old, body: {
    first: "Old", last: "Student", idnum: "000000000", year: "Year 1", faculty: "Physics", gpa: 90, prev: "No",
    recontact: false, consentSignature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", consentParticipate: true, consentGrades: true } });
  assert.equal(registered.status, 201);
  oldPid = registered.body.pid;
  // Turn them into someone from an earlier wave: same code, no address, no name, an old profile, two old conversations.
  const id = oldPid.slice(1);
  psql(`UPDATE participants SET email = NULL, legacy_source = 'qualtrics' WHERE id = ${id}`);
  psql(`DELETE FROM identities WHERE participant_id = ${id}`);
  psql(`UPDATE profiles SET year = 'Year 3', faculty = 'Mathematics', gpa = NULL WHERE participant_id = ${id}`);
  for (const [tag, source] of [["old1", "qualtrics-july"], ["old2", "qualtrics-feb"]]) {
    psql(`INSERT INTO submissions (participant_id, round_id, tool, turns, student_turns, model_turns, text_sha256, blob_path, source)
          VALUES (${id}, 'DEV', 'Unknown', 3, 2, 1, '\\x${fingerprint(chat(tag))}', 'conversations/legacy-${tag}', '${source}')`);
  }
  // A Moodle submission: nobody behind it, no profile.
  psql(`INSERT INTO participants (code, legacy_source) VALUES ('${ANON}', 'moodle')`);
  const anon = psql(`SELECT id FROM participants WHERE code = '${ANON}'`);
  psql(`INSERT INTO consents (participant_id, version, language, participate, grades, recontact) VALUES (${anon}, 'moodle-2026', 'he', true, true, false)`);
  psql(`INSERT INTO submissions (participant_id, round_id, course_other, tool, purpose, turns, text_sha256, blob_path, source, task)
        VALUES (${anon}, 'DEV', 'Fourier', 'Unknown', 'Assignment', 2, '\\x${fingerprint(chat("moodle"))}', 'conversations/legacy-moodle', 'moodle', 'task3')`);
  researcher = await signIn(R, "researcher");
});

after(() => {
  psql(`DELETE FROM participants WHERE code = '${ANON}' OR id = ${oldPid.slice(1)} OR email = '${NEW}'`);
  psql("DELETE FROM audit_log");
  psql("DELETE FROM blob_deletions");   // withdrawing queues the (made-up) files for removal
});

test("a student who registers later is linked to their earlier-wave record, which stays hidden from them", async () => {
  assert.equal((await call("GET", "/me", { cookie: old })).body.profile, null, "no address was stored, so they start as new");
  const again = await call("POST", "/me", { cookie: old, body: {
    first: "Old", last: "Student", idnum: "000000000", year: "Year 4", faculty: "Mathematics", gpa: 91, prev: "Yes",
    recontact: true, consentSignature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", consentParticipate: true, consentGrades: true } });
  assert.equal(again.status, 201);
  assert.equal(again.body.pid, oldPid, "same person, same record");
  assert.equal(psql(`SELECT count(*) FROM participants WHERE code = (SELECT code FROM participants WHERE id = ${oldPid.slice(1)})`), "1");
  assert.equal(psql(`SELECT year FROM profiles WHERE participant_id = ${oldPid.slice(1)}`), "Year 4", "the new answers replace the old profile");
  assert.equal(again.body.tickets, 0, "earlier conversations earn no tickets");
  assert.equal((await call("GET", "/submissions", { cookie: old })).body.submissions.length, 0, "not on their list");
  const third = await call("POST", "/me", { cookie: old, body: {
    first: "Old", last: "Student", idnum: "000000000", year: "Year 4", faculty: "Mathematics", gpa: 91, prev: "Yes",
    recontact: true, consentSignature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", consentParticipate: true, consentGrades: true } });
  assert.equal(third.status, 409, "registering twice is still refused");

  const sid = `S${String(psql("SELECT id FROM submissions WHERE source = 'qualtrics-july'")).padStart(4, "0")}`;
  await call("DELETE", `/submissions/${sid}`, { cookie: old });
  assert.equal(psql(`SELECT count(*) FROM submissions WHERE participant_id = ${oldPid.slice(1)}`), "2", "they cannot delete it");
});

test("the same conversation cannot be uploaded again as a new one", async () => {
  fresh = await signIn(NEW);
  await call("POST", "/me", { cookie: fresh, body: {
    first: "New", last: "Student", idnum: "000000000", year: "Year 1", faculty: "Physics", gpa: 80, prev: "No",
    recontact: false, consentSignature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", consentParticipate: true, consentGrades: true } });
  const form = new FormData();
  form.append("file", new Blob([chat("old1")]), "chat.txt");
  const res = await call("POST", "/files/check", { cookie: fresh, form });
  assert.equal(res.body.error, "vDup");
});

test("researchers see earlier-wave files marked as such, and people without an address or profile", async () => {
  const data = (await call("GET", "/research/data", { cookie: researcher })).body;
  const sources = Object.fromEntries(data.submissions.filter(s => s.prePortal).map(s => [s.source, s]));
  assert.deepEqual(Object.keys(sources).sort(), ["moodle", "qualtrics-feb", "qualtrics-july"]);
  assert.equal(sources.moodle.task, "task3");
  assert.equal(sources.moodle.courseText, "Fourier");
  assert.equal(JSON.stringify(data).includes("@"), false, "still no addresses");
  const anon = data.participants.find(p => p.code === ANON);
  assert.equal(anon.hasIdentity, false);
  assert.equal(anon.faculty, null);
  assert.equal(anon.legacySource, "moodle");

  // identity: a note instead of an error
  const shown = await call("POST", `/research/identity/${anon.pid}`, { cookie: researcher, body: {} });
  assert.equal(shown.status, 200);
  assert.equal(shown.body.email, "no email stored");
  // and the recontact list never includes them
  assert.equal(Object.keys((await call("POST", "/research/recontact", { cookie: researcher, body: {} })).body.emails).includes(anon.pid), false);
});

test("the downloads include earlier-wave files and people", async () => {
  const data = (await call("GET", "/research/data", { cookie: researcher })).body;
  const csv = async (kind, ids) => (await call("POST", "/research/export", { cookie: researcher, body: { kind, ids } })).body.csv;
  const rows = await csv("conversations", data.submissions.filter(s => s.prePortal).map(s => s.sid));
  assert.match(rows.split("\r\n")[0], /file_name,source,moodle_task,round/);
  assert.match(rows, /,moodle,task3,/);
  const people = await csv("participants", data.participants.map(p => p.pid));
  assert.equal(people.split("\r\n").filter(Boolean).length, data.participants.length + 1, "one row per person, including those without a profile");
});

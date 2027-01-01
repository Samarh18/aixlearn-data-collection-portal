// Sign-in and registration against a running API. Every name and number here is made up.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const API = process.env.API;
const psql = sql => execFileSync(`${process.env.PGBIN ?? "/opt/homebrew/opt/postgresql@16/bin"}/psql`,
  ["-tA", "-d", process.env.DATABASE_URL, "-c", sql]).toString().trim();
const lastCode = email => readFileSync(process.env.MAIL_FILE, "utf8").trim().split("\n")
  .map(line => JSON.parse(line)).filter(m => m.email === email).at(-1)?.code;
const wrong = code => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

async function call(method, path, { body, cookie, type = "application/json", address = "10.0.0.1" } = {}) {
  const headers = { "x-forwarded-for": address };
  if (body) headers["content-type"] = type;
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${API}${path}`, { method, headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: res.headers.get("set-cookie") ?? "" };
}
async function signIn(email, role = "student") {
  psql("DELETE FROM rate_limits");
  await call("POST", "/auth/code", { body: { email, role, language: "en" } });
  const res = await call("POST", "/auth/verify", { body: { email, role, code: lastCode(email) } });
  assert.equal(res.status, 200);
  return res.setCookie.split(";")[0];
}

const form = {
  first: "Samar", last: "Test", idnum: "000000000", backup: "", year: "Year 2", faculty: "Other",
  facultyOther: "Made-up faculty", gpa: 0, prev: "No", recontact: false, custom: {},
  consentSignature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", consentParticipate: true, consentGrades: false, language: "ar",
};
const A = "student.a@campus.technion.ac.il";
const B = "student.b@campus.technion.ac.il";

test("only Technion addresses get a code", async () => {
  for (const email of ["someone@example.com", "x@technion.ac.il.example.com", ""]) {
    const res = await call("POST", "/auth/code", { body: { email } });
    assert.deepEqual([res.status, res.body.error], [400, "errEmail"]);
  }
});

test("non-JSON requests are refused", async () => {
  const res = await call("POST", "/auth/code", { body: { email: A }, type: "text/plain" });
  assert.equal(res.status, 400);
});

test("a code works once, and the database holds no readable code", async () => {
  psql("DELETE FROM rate_limits");
  await call("POST", "/auth/code", { body: { email: A } });
  const code = lastCode(A);
  assert.match(code, /^\d{6}$/);
  assert.equal(psql(`SELECT position(convert_to('${code}','UTF8') in code_hash) FROM sign_in_codes`), "0");

  const first = await call("POST", "/auth/verify", { body: { email: A, code } });
  assert.deepEqual(first.body, { role: "student", registered: false });
  assert.match(first.setCookie, /HttpOnly/i);
  assert.match(first.setCookie, /Secure/i);
  assert.match(first.setCookie, /SameSite=Strict/i);
  const again = await call("POST", "/auth/verify", { body: { email: A, code } });
  assert.equal(again.body.error, "errCode");
});

test("after using a code, a new one can be requested at once", async () => {
  psql("DELETE FROM rate_limits");
  await call("POST", "/auth/code", { body: { email: A } });
  assert.equal((await call("POST", "/auth/verify", { body: { email: A, code: lastCode(A) } })).status, 200);
  assert.equal((await call("POST", "/auth/code", { body: { email: A } })).status, 200);
});

test("five wrong guesses kill the code", async () => {
  psql("DELETE FROM rate_limits");
  await call("POST", "/auth/code", { body: { email: A } });
  const code = lastCode(A);
  for (let i = 0; i < 5; i++) await call("POST", "/auth/verify", { body: { email: A, code: wrong(code) } });
  const res = await call("POST", "/auth/verify", { body: { email: A, code } });
  assert.equal(res.body.error, "errCode");
});

test("an expired code is refused", async () => {
  psql("DELETE FROM rate_limits");
  await call("POST", "/auth/code", { body: { email: A } });
  psql("UPDATE sign_in_codes SET expires_at = now() - interval '1 second'");
  const res = await call("POST", "/auth/verify", { body: { email: A, code: lastCode(A) } });
  assert.equal(res.body.error, "errCode");
});

test("codes are rate limited per address and per network", async () => {
  psql("DELETE FROM rate_limits");
  assert.equal((await call("POST", "/auth/code", { body: { email: A } })).status, 200);
  const soon = (await call("POST", "/auth/code", { body: { email: A } })).body;
  assert.equal(soon.error, "errWait");
  assert.ok(soon.retryAfter > 50 && soon.retryAfter <= 60);
  let last;
  for (let i = 0; i < 101; i++) last = await call("POST", "/auth/code", { body: { email: `n${i}@technion.ac.il` }, address: "10.9.9.9" });
  assert.deepEqual([last.status, last.body.error], [429, "errBusy"]);
});

test("register, read back, edit", async () => {
  const cookie = await signIn(A);
  assert.equal((await call("GET", "/me", { cookie })).body.profile, null);

  const noConsent = await call("POST", "/me", { cookie, body: { ...form, consentSignature: "" } });
  assert.deepEqual(noConsent.body.fields, ["consent"]);
  const bad = await call("POST", "/me", { cookie, body: { ...form, idnum: "12", year: "Year 9", gpa: 101, facultyOther: "x".repeat(41) } });
  assert.deepEqual(bad.body.fields.sort(), ["facultyOther", "gpa", "idnum", "year"]);

  const made = await call("POST", "/me", { cookie, body: form });
  assert.equal(made.status, 201);
  assert.match(made.body.pid, /^P\d+$/);
  assert.equal(made.body.tickets, 0);
  assert.equal(made.body.profile.idnum, "000000000");
  assert.equal((await call("POST", "/me", { cookie, body: form })).status, 409);

  // The ID number is not stored readably.
  assert.equal(psql("SELECT position(convert_to('000000000','UTF8') in id_number_enc) FROM identities"), "0");
  assert.equal(psql("SELECT version || ' ' || language FROM consents"), "2026-12-v1 ar");

  const edited = await call("PUT", "/me", { cookie, body: { ...form, first: "Edited", recontact: true } });
  assert.deepEqual([edited.body.profile.first, edited.body.profile.recontact], ["Edited", true]);
  assert.equal(psql("SELECT count(*) FROM consents"), "2");
  // The edits are in the database, and "Other" without text is allowed (kept as Other, no text).
  assert.equal(psql("SELECT first_name FROM identities"), "Edited");
  const again = await call("PUT", "/me", { cookie, body: { ...form, facultyOther: "", gpa: 77 } });
  assert.equal(again.status, 200);
  assert.equal(psql("SELECT faculty || '|' || coalesce(faculty_other, '(none)') || '|' || gpa FROM profiles"), "Other|(none)|77.00");
});

test("custom questions are checked, and retired answers are kept", async () => {
  psql(`INSERT INTO questions (id, scope, type, text, options, position) VALUES
        ('q_test', 'Profile', 'choice', '{"en":"Test?"}', '[{"v":"Yes"},{"v":"No"}]', 99)`);
  const cookie = await signIn(A);
  assert.deepEqual((await call("PUT", "/me", { cookie, body: form })).body.fields, ["q_test"]);
  const ok = await call("PUT", "/me", { cookie, body: { ...form, custom: { q_test: "Yes", stray: "x" } } });
  assert.deepEqual(ok.body.profile.custom, { q_test: "Yes" });
  psql("UPDATE questions SET retired = true WHERE id = 'q_test'");
  const later = await call("PUT", "/me", { cookie, body: form });
  assert.deepEqual(later.body.profile.custom, { q_test: "Yes" });
});

test("students only see themselves, and signing out ends the session", async () => {
  const cookie = await signIn(B);
  assert.equal((await call("GET", "/me", { cookie })).body.profile, null);
  assert.equal((await call("PUT", "/me", { cookie, body: form })).status, 404);
  await call("POST", "/auth/signout", { cookie });
  assert.equal((await call("GET", "/me", { cookie })).status, 401);
  assert.equal((await call("GET", "/me")).status, 401);
});

test("researchers change the turn limits; students can't", async () => {
  const student = await signIn(B);
  assert.equal((await call("GET", "/research/checks", { cookie: student })).status, 403);
  assert.equal((await call("PUT", "/research/checks", { cookie: student, body: { minStudent: 0, minModel: 0 } })).status, 403);
  assert.equal((await call("GET", "/research/checks")).status, 401);

  const cookie = await signIn("researcher.test@technion.ac.il", "researcher");
  assert.deepEqual((await call("GET", "/research/checks", { cookie })).body.limits, { minStudent: 2, minModel: 1 });
  for (const minStudent of [-1, 51, 1.5, "3"]) {
    assert.equal((await call("PUT", "/research/checks", { cookie, body: { minStudent, minModel: 1 } })).status, 400);
  }
  const changed = await call("PUT", "/research/checks", { cookie, body: { minStudent: 3, minModel: 2 } });
  assert.deepEqual(changed.body.limits, { minStudent: 3, minModel: 2 });
  assert.ok(changed.body.rules.rejected.some(rule => rule.includes("3 student turn(s) or 2 model turn(s)")));
  assert.deepEqual((await call("GET", "/catalog")).body.limits, { minStudent: 3, minModel: 2 });
  assert.equal(psql("SELECT target FROM audit_log WHERE action = 'check limits changed'"), "student 3, model 2");
});

test("only listed researchers get a researcher code", async () => {
  psql("DELETE FROM rate_limits");
  const res = await call("POST", "/auth/code", { body: { email: B, role: "researcher" } });
  assert.deepEqual(res.body, { ok: true });
  assert.equal(psql(`SELECT count(*) FROM sign_in_codes WHERE email = '${B}'`), "0");

  const email = "researcher.test@technion.ac.il";
  const cookie = await signIn(email, "researcher");
  assert.equal((await call("GET", "/me", { cookie })).body.role, "researcher");
  assert.equal((await call("POST", "/me", { cookie, body: form })).status, 403);
  psql(`DELETE FROM researchers WHERE email = '${email}'`);
  assert.equal((await call("GET", "/me", { cookie })).status, 401);
});

test("a researcher may use a non-Technion address, a student may not", async () => {
  const outside = "outside.researcher@example.com";
  psql("DELETE FROM rate_limits");
  const asStudent = await call("POST", "/auth/code", { body: { email: outside, role: "student" } });
  assert.deepEqual([asStudent.status, asStudent.body.error], [400, "errEmail"]);

  psql("DELETE FROM rate_limits");
  const unlisted = await call("POST", "/auth/code", { body: { email: outside, role: "researcher" } });
  assert.deepEqual(unlisted.body, { ok: true });
  assert.equal(psql(`SELECT count(*) FROM sign_in_codes WHERE email = '${outside}'`), "0");

  psql(`INSERT INTO researchers (email) VALUES ('${outside}') ON CONFLICT DO NOTHING`);
  const cookie = await signIn(outside, "researcher");
  assert.equal((await call("GET", "/me", { cookie })).body.role, "researcher");
  psql(`DELETE FROM researchers WHERE email = '${outside}'`);
  assert.equal((await call("GET", "/me", { cookie })).status, 401);
});

test("consent: the signature is required, the grades box is optional, the recontact box is separate", async () => {
  const C = "student.consent@campus.technion.ac.il";
  const cookie = await signIn(C);
  const noSignature = { ...form, consentSignature: undefined };
  assert.deepEqual([(await call("POST", "/me", { cookie, body: noSignature })).status, (await call("POST", "/me", { cookie, body: noSignature })).body.fields], [400, ["consent"]]);
  for (const bad of ["", "data:image/png;base64,AAAA", "data:image/jpeg;base64,/9j/4AAQSkZJRg==", "<script>"]) {
    assert.equal((await call("POST", "/me", { cookie, body: { ...form, consentSignature: bad } })).status, 400);
  }
  assert.equal((await call("POST", "/me", { cookie, body: { ...form, consentParticipate: false } })).status, 400);
  const done = await call("POST", "/me", { cookie, body: { ...form, consentGrades: false, recontact: true } });
  assert.equal(done.status, 201);
  assert.equal(psql(`SELECT version||' '||participate||' '||grades||' '||recontact||' '||(signature IS NOT NULL) FROM consents c JOIN participants p ON p.id = c.participant_id WHERE p.email = '${C}'`), "2026-12-v1 true false true true");
  psql(`DELETE FROM participants WHERE email = '${C}'`);
});

test("a new student is on the reminder list, and saving the profile does not change that", async () => {
  const C = "student.remind@campus.technion.ac.il";
  const cookie = await signIn(C);
  const subscribed = () => psql(`SELECT remind_uploads FROM participants WHERE email = '${C}'`);
  await call("POST", "/me", { cookie, body: form });
  assert.equal(subscribed(), "t");
  await call("PUT", "/me", { cookie, body: { ...form, remind: false } });
  assert.equal(subscribed(), "t", "only the link in the email unsubscribes");
  psql(`UPDATE participants SET remind_uploads = false WHERE email = '${C}'`);
  await call("PUT", "/me", { cookie, body: { ...form, remind: true } });
  assert.equal(subscribed(), "f", "nor does saving subscribe them again");
  psql(`DELETE FROM participants WHERE email = '${C}'`);
});

test("agreeing to share the grades earns one ticket, and declining does not", async () => {
  const C = "student.grades@campus.technion.ac.il";
  const cookie = await signIn(C);
  const made = await call("POST", "/me", { cookie, body: { ...form, consentGrades: true } });
  assert.equal(made.status, 201);
  assert.equal(made.body.tickets, 1);
  const again = (await call("GET", "/me", { cookie })).body;
  assert.deepEqual([again.tickets, again.consentGrades], [1, true]);
  // Changing it later from the profile adds a consent record and moves the ticket; leaving it out changes nothing.
  const off = await call("PUT", "/me", { cookie, body: { ...form, consentGrades: false } });
  assert.deepEqual([off.body.tickets, off.body.consentGrades], [0, false]);
  const kept = await call("PUT", "/me", { cookie, body: { ...form } });
  assert.deepEqual([kept.body.tickets, kept.body.consentGrades], [0, false]);
  const on = await call("PUT", "/me", { cookie, body: { ...form, consentGrades: true } });
  assert.deepEqual([on.body.tickets, on.body.consentGrades], [1, true]);
  assert.equal(psql(`SELECT count(*) FROM consents c JOIN participants p ON p.id = c.participant_id WHERE p.email = '${C}'`).trim(), "3");
  psql(`DELETE FROM participants WHERE email = '${C}'`);
  const declined = await call("POST", "/me", { cookie: await signIn(C), body: { ...form, consentGrades: false } });
  assert.deepEqual([declined.body.tickets, (await call("GET", "/me", { cookie: await signIn(C) })).body.consentGrades], [0, false]);
  psql(`DELETE FROM participants WHERE email = '${C}'`);
});

test("a realistic drawn signature (tens of kilobytes) registers; an enormous one is refused", async () => {
  const C = "student.bigsig@campus.technion.ac.il";
  const png = n => "data:image/png;base64," + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(n, 7)]).toString("base64");
  const cookie = await signIn(C);
  assert.equal((await call("POST", "/me", { cookie, body: { ...form, consentSignature: png(250_000) } })).status, 400);
  const done = await call("POST", "/me", { cookie, body: { ...form, consentSignature: png(60_000) } });
  assert.equal(done.status, 201);
  assert.equal(psql(`SELECT length(signature) FROM consents c JOIN participants p ON p.id = c.participant_id WHERE p.email = '${C}'`), "60008");
  psql(`DELETE FROM participants WHERE email = '${C}'`);
});

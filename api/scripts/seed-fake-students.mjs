// TEST DATA ONLY. Adds made-up students with profiles, consents, questionnaire answers and conversations (with real
// stored text files), so the dashboard can be tried with something in it. Every fake student's address ends in
// @fake.invalid, which is how scripts/remove-fake-students.mjs finds and deletes them again. REMOVE THEM BEFORE LAUNCH.
// Needs an admin connection, the storage connection and the pseudonym and ID keys (run `npm run build` first).
// Usage: DATABASE_URL=... STORAGE_CONNECTION=... PSEUDONYM_KEY=... ID_KEY=... node scripts/seed-fake-students.mjs [students]
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { BlobServiceClient } from "@azure/storage-blob";
import pg from "pg";

const require = createRequire(import.meta.url);
const { checkText } = require("../dist/lib/transcript.js");
const { encryptId, pseudonymCode } = require("../dist/lib/secrets.js");
const COUNT = Number(process.argv[2] ?? 40), DOMAIN = "fake.invalid", CONSENT_VERSION = "2026-12-v1";

let seed = 20261217;                                     // the same fake data every time
const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const chance = p => rnd() < p;
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 30000 });
await client.connect();
if ((await client.query("SELECT 1 FROM participants WHERE email LIKE $1 LIMIT 1", [`%@${DOMAIN}`])).rowCount) {
  console.error("Fake students already exist. Run scripts/remove-fake-students.mjs first."); process.exit(1);
}
const container = BlobServiceClient.fromConnectionString(process.env.STORAGE_CONNECTION).getContainerClient("uploads");
await container.createIfNotExists();

const round = (await client.query("SELECT id FROM rounds WHERE is_open ORDER BY opens DESC NULLS LAST LIMIT 1")).rows[0]?.id
  ?? (await client.query("SELECT id FROM rounds ORDER BY opens DESC NULLS LAST LIMIT 1")).rows[0].id;
const questions = (await client.query("SELECT id, scope, type, options, core FROM questions WHERE NOT retired ORDER BY position")).rows;
const opts = q => (q.options ?? []).map(o => o.v);
const byId = id => questions.find(q => q.id === id);
const courses = (await client.query("SELECT num FROM courses ORDER BY random() LIMIT 14")).rows.map(r => r.num);
const answer = q => q.type === "multi" ? opts(q).filter(() => chance(0.4)) : q.type === "choice" ? pick(opts(q).filter(v => v !== "Other")) : null;
const customFor = scope => Object.fromEntries(questions.filter(q => q.scope === scope && !q.core && (q.type === "choice")).map(q => [q.id, answer(q)]));

const WORDS = "limits derivative matrix vector probability variance proof induction graph tree recursion pointer thread memory energy force field circuit signal filter sample design review assignment exam practice concept example question answer step method result".split(" ");
const sentence = n => Array.from({ length: n }, () => pick(WORDS)).join(" ");
function conversation(tag) {
  const pairs = int(3, 14), lines = [];
  for (let i = 0; i < pairs; i++) {
    lines.push(`User: ${sentence(int(5, 25))}? (${tag}-${i})`);
    lines.push(`AI: ${sentence(int(20, 90))}. (${tag}-${i})`);
  }
  return lines.join("\n");
}

const people = [];
for (let n = 1; n <= COUNT; n++) {
  const email = `fake.student.${String(n).padStart(2, "0")}@${DOMAIN}`;
  const faculty = pick(opts(byId("q_faculty")).filter(v => v !== "Other").concat(["Other"]));
  const p = { n, email, code: pseudonymCode(email), faculty, language: pick(["he", "he", "he", "ar", "en"]), grades: chance(0.6), recontact: chance(0.5) };
  const { rows } = await client.query("INSERT INTO participants (email, code, joined_round) VALUES ($1,$2,$3) RETURNING id", [email, p.code, round]);
  p.id = rows[0].id;
  await client.query("INSERT INTO identities (participant_id, first_name, last_name, id_number_enc) VALUES ($1,$2,$3,$4)", [p.id, "Fake", `Student ${n}`, encryptId("000000000", String(p.id))]);
  await client.query(
    `INSERT INTO profiles (participant_id, year, faculty, faculty_other, gpa, previous_participation, custom, question_set)
     VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT id FROM question_sets WHERE scope = 'Profile' AND status = 'live'))`,
    [p.id, pick(opts(byId("q_year")).filter(v => v !== "Other")), faculty, faculty === "Other" ? "Biotechnology" : null, Math.round((62 + rnd() * 36) * 10) / 10,
      pick(opts(byId("q_prev"))), JSON.stringify(customFor("Profile"))]);
  await client.query("INSERT INTO consents (participant_id, version, language, participate, grades, recontact) VALUES ($1,$2,$3,true,$4,$5)", [p.id, CONSENT_VERSION, p.language, p.grades, p.recontact]);
  if (chance(0.65)) {
    const survey = {};
    for (const q of questions.filter(x => x.scope === "Survey")) { const a = answer(q); if (a !== null) survey[q.id] = a; }
    await client.query("INSERT INTO surveys (participant_id, answers, question_set) VALUES ($1,$2,(SELECT id FROM question_sets WHERE scope = 'Survey' AND status = 'live'))", [p.id, JSON.stringify(survey)]);
  }
  people.push(p);
}

const tools = opts(byId("q_tool")).filter(v => v !== "Other"), reasons = opts(byId("q_reason")).filter(v => v !== "Other");
let made = 0;
for (const p of people) {
  const howMany = chance(0.15) ? 0 : int(1, 6);
  for (let k = 0; k < howMany; k++) {
    const exam = chance(0.55), joint = !exam && chance(0.4), tag = `f${p.n}-${k}`;
    const text = conversation(tag), r = checkText(text);
    if (!r.ok) throw new Error("fake conversation was rejected: " + r.reason);
    const path = `conversations/${randomUUID()}.txt`;
    await container.getBlockBlobClient(path).uploadData(Buffer.from(text, "utf8"));
    const when = new Date(Date.now() - int(0, 27) * 86400000 - int(0, 80000) * 1000);
    const asOther = chance(0.1), moed = exam ? pick(["Moed A", "Moed A", "Moed B"]) : null;
    const { rows } = await client.query(
      `INSERT INTO submissions (participant_id, round_id, course_num, course_other, tool, tool_other, purpose, moed, moed_reason, joint, custom,
         turns, format, student_turns, model_turns, student_words, model_words, student_labels, model_labels, warnings, text_sha256, blob_path,
         assignment_no, question_set, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,(SELECT id FROM question_sets WHERE scope = 'Each upload' AND status = 'live'),$24)
       RETURNING id`,
      [p.id, round, asOther ? null : pick(courses), asOther ? "Made-up course" : null, chance(0.1) ? "Other" : pick(tools), null,
        exam ? "Exam prep" : "Assignment", moed, moed === "Moed B" ? pick(reasons) : null, exam ? null : joint, JSON.stringify(customFor("Each upload")),
        r.turns.length, r.format, r.studentTurns, r.modelTurns, r.studentWords, r.modelWords, r.delimiters.student, r.delimiters.model, r.warnings,
        createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest(), path, exam ? null : int(1, 6), when]);
    if (rows.length && joint) {
      const others = people.filter(x => x !== p), partners = new Set([chance(0.7) ? pick(others).code : pseudonymCode(`outside.${p.n}.${k}@${DOMAIN}`)]);
      if (chance(0.25)) partners.add(pick(others).code);
      for (const code of partners) await client.query("INSERT INTO partners (submission_id, code) VALUES ($1,$2) ON CONFLICT DO NOTHING", [rows[0].id, code]);
    }
    made++;
  }
}
await client.query("INSERT INTO audit_log (actor, action, target) VALUES ('system', 'fake students added', $1)", [`${COUNT} students, ${made} conversations`]);
console.log(`added ${COUNT} fake students and ${made} conversations (round ${round}). Remove them before launch: node scripts/remove-fake-students.mjs`);
await client.end();
process.exit(0);

// Imports the earlier waves (Qualtrics Feb 2026, July 2026, Moodle) as "pre-portal" records.
//
//   node scripts/legacy-import.mjs <qualtrics_data dir> <moodle_files dir> <report dir>            PLAN: nothing is written
//   DATABASE_URL=... STORAGE_CONNECTION=... node scripts/legacy-import.mjs ... <report dir> --apply  writes (one transaction)
//
// Needs `npm run build` and `node scripts/add-legacy.mjs` first. The source folders are only read.
// What goes in: Qualtrics used_for_research + manual_corrections (both waves) and Moodle conform/. Each conversation once
// (same text = same conversation). People are only their research code: no names, no emails, no Qualtrics ids.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { collect } from "./legacy-source.mjs";
import { ANY_TURNS, fingerprint, store, summary, WAVE } from "./legacy-store.mjs";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const EXPORT = args.includes("--export") ? args[args.indexOf("--export") + 1] : null;
const [Q, M, OUT] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--export");
if (!Q || !M || !OUT) { console.error("usage: legacy-import.mjs <qualtrics_data> <moodle_files> <report dir> [--apply]"); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const { checkText, decodeText } = createRequire(import.meta.url)("../dist/lib/transcript.js");

// ---- decisions made with the researcher -----------------------------------------------------------------------
const NOT_IMPORTED = [/^medical\/task3\/[^/]*657695_assignsubmission_file\//];   // Moodle file the researcher chose to discard
const YEAR = { "א": "Year 1", "ב": "Year 2", "ג": "Year 3", "ד": "Year 4", "תואר שני": "Master's", "אחר": "Other" };
const PRIOR = { "כן": "Yes", "לא": "No" };
const FACULTY = {
  "מדעי הנתונים וההחלטות": "Data & Decision Sciences", "מדעי הנתונים": "Data & Decision Sciences", "הנדסת חשמל ומחשבים": "Electrical & Computer Eng.",
  "מדעי המחשב": "Computer Science", "רפואה": "Medicine", "הנדסת אוירונאוטיקה וחלל": "Aerospace Eng.", "פיזיקה": "Physics",
  "הנדסת מכונות": "Mechanical Eng.", "מתמטיקה": "Mathematics", "ארכיטקטורה ובינוי ערים": "Architecture & Town Planning",
  "הנדסת ביוטכנולוגיה ומזון": "Biotechnology & Food Eng.", "הנדסה אזרחית וסביבתית": "Civil & Environmental Eng.", "כימיה": "Chemistry",
  "הנדסה ביו-רפואית": "Biomedical Eng.", "הנדסה כימית": "Chemical Eng.", "מדע והנדסה של חומרים": "Materials Science & Eng.",
};
const TOOLS = { gemini: ["Gemini"], chatgpt: ["ChatGPT"], claude: ["Claude"], "claude code": ["Other", "Claude Code"], "": ["Unknown"], "n/a": ["Unknown"] };
const tool = raw => {
  const key = (raw ?? "").trim().toLowerCase();
  if (TOOLS[key]) return TOOLS[key];
  if (/^no?e?t?e?book\s*lm$/.test(key.replace(/\s+/g, " ")) || /^noebook\s*lm$/.test(key)) return ["Other", "NotebookLM"];
  return ["Other", raw.trim().slice(0, 40)];
};
const MOED = { "מועד א": "Moed A", "מועד ב": "Moed B" };
const prettyCourse = folder => { const s = folder.replace(/_/g, " "); return s[0].toUpperCase() + s.slice(1); };

// ---- 1. what is there ------------------------------------------------------------------------------------------
const { items, convBy, subBy, responses, waveName, SLOTS } = collect(Q, M);
const problems = [], notes = [];
const PID = /^(P_[0-9a-f]{64})/;

for (const it of items) {
  it.wave = it.source;                                                    // feb | july | moodle
  const bytes = readFileSync(it.abs);
  let decoded = decodeText(bytes);
  // A few stray bytes that are not text become the replacement character and the rest of the file is kept
  // (the original file is never changed).
  if (decoded.problem === "encoding") {
    let valid = true;
    try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { valid = false; }
    // Valid UTF-8 that the checker finds suspicious (e.g. a student pasted text that was already scrambled): kept as it is.
    if (valid) { decoded = { text: new TextDecoder("utf-8").decode(bytes), problem: null }; it.suspicious = true; }
  }
  if (decoded.problem === "encoding") {
    const text = new TextDecoder("utf-8").decode(bytes).replace(/\uFEFF/g, "");     // also drops a byte-order mark left in the middle
    if ((text.match(/\uFFFD/g) ?? []).length <= text.length / 100) { decoded = { text, problem: null }; it.repaired = true; }
  }
  it.text = decoded.problem ? null : decoded.text;
  it.blob = it.repaired ? Buffer.from(it.text, "utf8") : bytes;
  if (it.text === null) { it.skip = decoded.problem === "empty" ? "empty file" : "unreadable text"; continue; }
  if (NOT_IMPORTED.some(re => re.test(it.rel))) { it.skip = "discarded by the researcher"; continue; }
  const stored = decodeText(it.blob);                                       // what the self-check will see later
  const r = checkText(stored.text, it.suspicious ? null : stored.problem, ANY_TURNS);
  if (!r.ok) { it.skip = `file checker: ${r.reason}`; continue; }
  it.result = r;
  it.fingerprint = fingerprint(stored.text);
  it.hex = it.fingerprint.toString("hex");

  if (it.wave === "moodle") { it.pid = ""; continue; }
  const stem = basename(it.rel, ".txt");
  it.pid = PID.exec(stem)?.[1] ?? "";
  const named = /_(R_[A-Za-z0-9]+)$/.exec(stem)?.[1];
  const meta = convBy.get(`${waveName[it.wave]}|${it.rel}`);
  if (meta) {
    Object.assign(it, { response_id: meta.response_id, purposeRaw: meta.purpose, course_number: meta.course_number.trim(), course_name: meta.course_name.trim(), exam_sitting: meta.exam_sitting, toolRaw: meta.ai_tool_used });
  } else {
    // a hand-corrected Feb file: the answers are in the wave's own response export
    const slot = it.rel.split("/")[1], def = SLOTS[slot];
    const rows = (responses[it.wave].get(it.pid) ?? []).filter(x => def && (x[`${slot}_Id`] || x[`${slot}_Name`]) && (!named || x.ResponseId === named));
    if (rows.length === 1 && def) Object.assign(it, { response_id: rows[0].ResponseId, purposeRaw: def[0], course_number: rows[0][def[1]].trim(), course_name: rows[0][def[2]].trim(), toolRaw: "", exam_sitting: "", endDate: rows[0].EndDate || rows[0].RecordedDate || "" });
    else problems.push(`no answers found for ${it.wave}/${it.rel} (${rows.length} matches)`);
  }
  const sub = subBy.get(`${waveName[it.wave]}|${it.response_id}`);
  if (sub) Object.assign(it, { year: sub.year_of_study, field: sub.field_of_study, gpa: sub.gpa, prior: sub.prior_research_participation, date: sub.submission_date });
  it.date ||= (it.endDate || "").slice(0, 19);
}

// ---- 2. each conversation once ----------------------------------------------------------------------------------
const usable = items.filter(i => !i.skip);
const rank = i => [i.wave === "july" ? 0 : i.wave === "feb" ? 1 : 2, i.pid ? 0 : 1, i.origin === "used_for_research" ? 0 : i.origin === "manual_correction" ? 1 : 2, i.rel];
const cmp = (a, b) => { const x = rank(a), y = rank(b); for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1; return 0; };
const groups = new Map();
for (const it of usable) groups.set(it.hex, [...(groups.get(it.hex) ?? []), it]);
const keep = [], dropped = [], review = [];
for (const g of groups.values()) {
  g.sort(cmp);
  // The same conversation sent twice: the kept copy takes the exam sitting, and a real course number, from the other copies if it lacks them from the other copies.
  for (const f of ["exam_sitting"])
    if (!String(g[0][f] ?? "").trim()) { const o = g.slice(1).find(x => String(x[f] ?? "").trim()); if (o) g[0][f] = o[f]; }
  // and the real course number, when the kept copy only has typed text for the course
  if (!/^\d{5,8}$/.test((g[0].course_number ?? "").trim())) { const o = g.slice(1).find(x => /^\d{5,8}$/.test((x.course_number ?? "").trim())); if (o) { g[0].course_number = o.course_number; g[0].course_name = o.course_name; } }
  keep.push(g[0]);
  for (const d of g.slice(1)) dropped.push({ ...d, keptRel: g[0].rel, keptWave: g[0].wave });
  const pids = new Set(g.map(x => x.pid).filter(Boolean));
  if (g.length > 1) {
    const waves = new Set(g.map(x => x.wave));
    const kind = pids.size > 1 ? "DIFFERENT STUDENTS" : waves.size > 1 ? `in two sources (${[...waves].sort().join(" and ")}): the ${g[0].wave} copy is kept`
      : g.every(x => x.wave === "moodle") ? "Moodle only" : g.some(x => !x.pid) && g.some(x => x.pid) ? "one file has no student code: the one with a code is kept" : "same student";
    review.push({ kind, files: g.map(x => `${x.wave}:${x.rel}`).join(" | ") });
  }
}
const hardConflicts = review.filter(r => r.kind === "DIFFERENT STUDENTS");
keep.sort((a, b) => (a.wave + a.rel).localeCompare(b.wave + b.rel));

// ---- 3. rows ----------------------------------------------------------------------------------------------------
const gpaOf = raw => { const n = Number.parseFloat(String(raw ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 && n <= 100 ? n : null; };
const unmapped = new Set();
function profileOf(rowsOfStudent) {
  const latest = field => rowsOfStudent.filter(i => (i[field] ?? "").trim() !== "").sort((a, b) => (a.wave === "july" ? 0 : 1) - (b.wave === "july" ? 0 : 1)).map(i => i[field].trim())[0] ?? null;
  const year = latest("year"), field = latest("field"), prior = latest("prior");
  const gpa = rowsOfStudent.filter(i => gpaOf(i.gpa) !== null).sort((a, b) => (a.wave === "july" ? 0 : 1) - (b.wave === "july" ? 0 : 1)).map(i => gpaOf(i.gpa))[0] ?? null;
  if (year && !YEAR[year]) unmapped.add(`year: ${year}`);
  if (prior && !PRIOR[prior]) unmapped.add(`previous participation: ${prior}`);
  const facultyKnown = field && FACULTY[field];
  return {
    year: year ? YEAR[year] ?? null : null, year_other: null,
    faculty: field ? (facultyKnown ?? "Other") : null, faculty_other: field && !facultyKnown ? field.slice(0, 40) : null,
    gpa, prev: prior ? PRIOR[prior] ?? null : null,
  };
}
const people = new Map();                      // key -> person
const person = (key, make) => { if (!people.has(key)) people.set(key, { key, ...make(), files: [] }); return people.get(key); };
for (const it of keep) {
  const who = it.wave === "moodle" ? person(`moodle:${it.hex}`, () => ({ code: null, legacy: "moodle", anon: true }))
    : it.pid ? person(it.pid, () => ({ code: it.pid, legacy: "qualtrics", anon: false }))
    : person(`anon:${it.wave}:${it.response_id || it.rel}`, () => ({ code: null, legacy: "qualtrics", anon: true }));
  who.files.push(it);
}
// all the student's answers, from every file they appear in (including files dropped as duplicates)
const answersOf = new Map();
for (const it of usable) if (it.pid) answersOf.set(it.pid, [...(answersOf.get(it.pid) ?? []), it]);

const clean = n => /^\d{5,8}$/.test(n);
function submissionRow(it) {
  const w = WAVE[it.wave];
  const base = { source: w.source, round: w.round, hex: it.hex, blob: it.blob, result: it.result, task: null, date: it.date || null, course_num: null, course_other: null, tool: "Unknown", tool_other: null, purpose: null, moed: null };
  if (it.wave === "moodle") {
    return { ...base, task: it.task, course_other: prettyCourse(it.course), purpose: "Assignment" };
  }
  if (it.origin === "emailed") return base;                                  // purpose, course and tool are unknown for emailed files
  const [t, other] = tool(it.toolRaw ?? "");
  const number = (it.course_number ?? "").trim(), name = (it.course_name ?? "").trim();
  const text = number ? (name ? `${number} ${name}` : number) : name;
  return {
    ...base, tool: t, tool_other: other ?? null, course_other: text ? text.slice(0, 200) : null, courseNumber: clean(number) ? number : null,
    purpose: it.purposeRaw === "exam_prep" ? "Exam prep" : it.purposeRaw === "homework" ? "Assignment" : null,
    moed: it.purposeRaw === "exam_prep" ? MOED[(it.exam_sitting ?? "").trim()] ?? null : null,
  };
}
const rows = [];
for (const p of people.values()) {
  p.profile = p.anon ? null : profileOf(answersOf.get(p.code) ?? []);
  for (const f of p.files) rows.push({ person: p, ...submissionRow(f), file: f });
}

// ---- 4. report --------------------------------------------------------------------------------------------------
const tally = (list, key) => { const m = new Map(); for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1); return [...m].sort((a, b) => String(a[0]).localeCompare(String(b[0]))); };
const out = [];
const say = (...l) => out.push(...l);
say(`# Old-wave import: ${APPLY ? "APPLIED" : "plan (nothing written)"}`, "");
say("| Wave | Files found | Skipped | Duplicates dropped | To import |", "|---|---|---|---|---|");
for (const w of ["feb", "july", "moodle"]) {
  const all = items.filter(i => i.wave === w);
  say(`| ${w} | ${all.length} | ${all.filter(i => i.skip).length} | ${dropped.filter(i => i.wave === w).length} | ${keep.filter(i => i.wave === w).length} |`);
}
say("", `Total to import: ${keep.length} conversations from ${people.size} people (${[...people.values()].filter(p => !p.anon).length} with a student code, ${[...people.values()].filter(p => p.anon).length} anonymous).`);
say("", "## Skipped files", "", ...items.filter(i => i.skip).map(i => `- ${i.wave}: ${i.rel}: ${i.skip}`));
say("", "## Files read with stray bytes replaced by �", "", ...keep.filter(i => i.repaired).map(i => `- ${i.wave}: ${i.rel} (${(i.text.match(/�/g) ?? []).length} characters)`));
say("", "## Files kept although the checker finds the text suspicious (valid UTF-8 that looks like scrambled Hebrew inside)", "", ...keep.filter(i => i.suspicious).map(i => `- ${i.wave}: ${i.rel}`));
say("", "## Duplicate groups (same text)", "", ...tally(review, r => r.kind).map(([k, n]) => `- ${k}: ${n}`), "", ...review.filter(r => r.kind === "DIFFERENT STUDENTS" || r.kind.startsWith("one file has no student code")).map(r => `- **${r.kind}**: ${r.files}`));
say("", "## What is stored for each conversation", "");
for (const [label, key] of [["Purpose", r => r.purpose ?? "(unknown)"], ["Exam period", r => r.moed ?? "-"], ["AI tool", r => r.tool + (r.tool_other ? `: ${r.tool_other}` : "")], ["Course as a portal course", r => r.courseNumber ?? "(kept as text)"]]) {
  say(`- ${label}: ${tally(rows, key).map(([k, n]) => `${k} ${n}`).slice(0, 12).join(", ")}`);
}
say("", `Turns: ${rows.filter(r => r.result.studentTurns < 2).length} conversations have fewer than 2 student turns, ${rows.filter(r => r.result.modelTurns < 1).length} have no model turn.`);
say("", "## Profiles", "", `People with a profile: ${[...people.values()].filter(p => p.profile && (p.profile.year || p.profile.faculty || p.profile.gpa !== null || p.profile.prev)).length}`, `Unmapped answers: ${[...unmapped].join("; ") || "none"}`);
say("", "## Problems", "", ...(problems.length ? problems.map(p => `- ${p}`) : ["none"]), ...hardConflicts.map(r => `- different students share a conversation: ${r.files}`));
writeFileSync(join(OUT, "IMPORT-PLAN.md"), out.join("\n") + "\n");
console.log(out.join("\n"));
const csv = (name, list) => { const cols = Object.keys(list[0] ?? {}); writeFileSync(join(OUT, name), [cols.join(","), ...list.map(r => cols.map(c => /[",\n]/.test(String(r[c] ?? "")) ? `"${String(r[c]).replaceAll('"', '""')}"` : r[c] ?? "").join(","))].join("\n") + "\n"); };
csv("import-files.csv", rows.map(r => ({ wave: r.file.wave, file: r.file.rel, person: r.person.code ? "student code" : "anonymous", source: r.source, round: r.round, task: r.task, purpose: r.purpose, moed: r.moed, tool: r.tool, tool_other: r.tool_other, course: r.courseNumber ?? r.course_other, date: r.date, turns: r.result.turns.length, student_turns: r.result.studentTurns, model_turns: r.result.modelTurns, repaired: r.file.repaired })));
csv("import-dropped-duplicates.csv", dropped.map(d => ({ wave: d.wave, file: d.rel, kept_instead: `${d.keptWave}:${d.keptRel}` })));

if (hardConflicts.length || problems.length || unmapped.size) { console.error("\nStopping: see Problems above."); process.exit(2); }
for (const r of rows) r.res = summary(r.result);

// ---- 5a. --export <folder>: a private copy of exactly these conversations, for local use -------------------------------
if (EXPORT) {
  const people_ = [...people.values()], index = new Map(people_.map((p, i) => [p, i]));
  mkdirSync(join(EXPORT, "conversations"), { recursive: true });
  for (const r of rows) writeFileSync(join(EXPORT, "conversations", `${r.hex}.txt`), r.blob);
  const manifest = {
    note: "Private research data from the earlier waves. Not for Git, not for Azure. Rebuilt by api/scripts/legacy-import.mjs --export.",
    people: people_.map(p => ({ code: p.code, legacy: p.legacy, anon: p.anon, profile: p.profile, files: p.files.map(f => ({ wave: f.wave, date: f.date || null })) })),
    conversations: rows.map(({ person, blob, result, file, ...r }) => ({ ...r, person: index.get(person), blob: undefined })),
  };
  writeFileSync(join(EXPORT, "manifest.json"), JSON.stringify(manifest));
  console.log(`\nWrote ${rows.length} conversations and manifest.json to ${EXPORT}`);
}

// ---- 5b. --apply: straight into a database (not used while the data stays out of Azure) ------------------------------
if (APPLY) {
  const ok = await store(rows, { databaseUrl: process.env.DATABASE_URL, storageConnection: process.env.STORAGE_CONNECTION });
  if (!ok) process.exitCode = 1;
}

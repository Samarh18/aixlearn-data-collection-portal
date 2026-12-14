// Reads the earlier waves' folders (read-only) and lists every conversation file to consider, with what the
// Qualtrics sheets say about it. Shared by the import. No database, no writing.
import { readdirSync, readFileSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";

export function collect(Q, M) {
// ---- helpers -------------------------------------------------------------------------------------
function parseCsv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const readCsv = path => {
  const [head, ...body] = parseCsv(readFileSync(path, "utf8").replace(/^﻿/, ""));
  return body.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
};
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.name.startsWith(".") ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
const PID = /^(P_[0-9a-f]{64})/;

// ---- 1. what the import would contain ---------------------------------------------------------------
const WAVES = { feb: "qualtrics_data_feb_2026", july: "qualtrics_data_july_2026" };
const items = [];          // one per conversation file
const skipped = [];        // files looked at and not importable (not .txt)
for (const [wave, dir] of Object.entries(WAVES)) {
  const base = join(Q, dir, "processed_submissions");
  const used = join(base, "used_for_research"), manual = join(base, "manual_corrections");
  const seen = new Set();
  for (const file of walk(used)) {
    const rel = relative(used, file);
    if (extname(file).toLowerCase() !== ".txt") { if (!/qualtrics_pseudonymized_responses\.csv$/.test(file)) skipped.push({ source: wave, where: "used_for_research", file: rel, why: "not a .txt file" }); continue; }
    seen.add(rel);
    items.push({ source: wave, origin: rel.startsWith("emailed_uploads") ? "emailed" : "used_for_research", rel, abs: file });
  }
  for (const file of walk(manual)) {
    const rel = relative(manual, file);
    if (extname(file).toLowerCase() !== ".txt") continue;                       // CHANGELOG.md etc.
    if (seen.has(rel)) continue;                                                // already inside used_for_research (July)
    items.push({ source: wave, origin: "manual_correction", rel, abs: file });
  }
}
const moodle = join(M, "conform");
for (const file of walk(moodle)) {
  const rel = relative(moodle, file), parts = rel.split("/");
  if (parts[0] === "parse_output") continue;
  if (extname(file).toLowerCase() !== ".txt" || parts.length !== 4) { skipped.push({ source: "moodle", where: "conform", file: rel, why: "unexpected file" }); continue; }
  items.push({ source: "moodle", origin: "conform", rel, abs: file, course: parts[0], task: parts[1] });
}

// ---- 2. look up what we know about each Qualtrics file ------------------------------------------------
const conv = readCsv(join(Q, "combined/data/conversations_all.csv"));
const convBy = new Map(conv.map(r => [`${r.wave}|${r.filename}`, r]));
const subs = readCsv(join(Q, "combined/data/submissions_all_statuses.csv"));
const subBy = new Map(subs.map(r => [`${r.wave}|${r.response_id}`, r]));
const responses = {};       // wave -> participant -> rows (for files that are not in the combined sheet)
const SLOTS = { upload_1: ["exam_prep", "Q25", "Q14_which_course"], upload_2: ["exam_prep", "Q48", "Q38"], upload_3: ["homework", "Q39", "Q23"], upload_4: ["homework", "Q41", "Q27"], upload_5: ["homework", "Q42", "Q30"] };
for (const [wave, dir] of Object.entries(WAVES)) {
  responses[wave] = new Map();
  for (const r of readCsv(join(Q, dir, "processed_submissions/used_for_research/qualtrics_pseudonymized_responses.csv")))
    responses[wave].set(r.participant_id, [...(responses[wave].get(r.participant_id) ?? []), r]);
}
const waveName = { feb: "feb_2026", july: "july_2026" };


  return { items, skipped, convBy, subBy, responses, waveName, SLOTS };
}

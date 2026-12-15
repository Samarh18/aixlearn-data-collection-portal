import { db, transaction } from "../db";
import { fail, readJson } from "../lib/http";
import { audit, researcherRoute } from "../lib/researcher";

// Versions of the questions. The `questions` table always holds the LIVE questions, so the student forms, the checks
// and the analysis are unchanged. Researchers prepare a new version as a draft (one per kind of question), and
// publishing it makes it live: the old live version is kept as a snapshot, questions that are in both versions keep
// their id (so the analysis combines their answers), and questions left out are retired (their answers stay).

type Option = { v?: string; he: string; ar: string; en: string; locked: boolean };
type Draft = { id?: string; tmp?: string; type: string; text: Record<string, string>; opts: Option[]; core: boolean; required: boolean; key?: unknown };

const LANGS = ["he", "ar", "en"];
const SCOPES = ["Profile", "Each upload", "Survey"];
const TYPES = ["choice", "multi", "text", "number", "note"];
const hasOptions = (type: string) => type === "choice" || type === "multi";
const OTHER = "Other";
const MAX_QUESTIONS = 120;

const liveQuestions = async (scope: string): Promise<Draft[]> => (await db().query(
  `SELECT id, type, text, options AS opts, core, required, answer_key AS key
   FROM questions WHERE scope = $1 AND NOT retired ORDER BY position, id`, [scope])).rows;

const words = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);

// Reads a working copy sent by the browser. Wording may still be incomplete here (publishing checks it); the things
// the rest of the system depends on are not negotiable: a question that exists keeps its type, and core questions stay.
async function readDraft(input: unknown, scope: string): Promise<Draft[] | null> {
  if (!Array.isArray(input) || input.length > MAX_QUESTIONS) return null;
  const stored = new Map((await db().query(
    "SELECT id, scope, type, options AS opts, core, required, answer_key AS key FROM questions")).rows.map(q => [q.id, q]));
  const out: Draft[] = [];
  for (const raw of input) {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const old = typeof o.id === "string" ? stored.get(o.id) : undefined;
    if (typeof o.id === "string" && o.id && (!old || old.scope !== scope)) return null;
    if (old && out.some(x => x.id === old.id)) continue;
    const type = old ? old.type : String(o.type);
    if (!old && (!TYPES.includes(type) || ((type === "multi" || type === "note") && scope !== "Survey"))) return null;
    const t = (o.text && typeof o.text === "object" ? o.text : {}) as Record<string, unknown>;
    const text = Object.fromEntries(LANGS.map(l => [l, words(t[l], 300)]));
    let opts: Option[] = [];
    if (hasOptions(type)) {
      if (!Array.isArray(o.opts) || o.opts.length > 30) return null;
      const known = new Map<string, Option>(((old?.opts ?? []) as Option[]).map(x => [x.v!, x]));
      for (const r of o.opts) {
        const p = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
        const before = typeof p.v === "string" ? known.get(p.v) : undefined;
        // A new "Other" option (with a text box for the answer) is the only new option that has a value of its own.
        const other = !before && p.v === OTHER && p.locked === true && !opts.some(x => x.v === OTHER);
        opts.push({ ...(before ? { v: before.v } : other ? { v: OTHER } : {}), he: words(p.he, 60), ar: words(p.ar, 60), en: words(p.en, 60), locked: before?.locked ?? other });
      }
    }
    out.push({
      ...(old ? { id: old.id } : { tmp: words(o.tmp, 40) || `n${out.length}_${Math.random().toString(36).slice(2, 8)}` }),
      type, text, opts, core: old?.core ?? false,
      required: old?.core ? true : type === "note" ? false : o.required === true,
      ...(old?.key ? { key: old.key } : {}),
    });
  }
  // Core questions can never be left out; a draft that lost one gets it back at the end.
  for (const q of await liveQuestions(scope)) {
    if (q.core && !out.some(x => x.id === q.id)) out.push(q);
  }
  // Locked options (the "Other" choice) can't be removed from a question.
  for (const q of out) {
    const old = q.id ? stored.get(q.id) : undefined;
    for (const lock of ((old?.opts ?? []) as Option[]).filter(x => x.locked)) {
      if (!q.opts.some(x => x.v === lock.v)) q.opts.push({ ...lock });
    }
  }
  return out;
}

// What is missing before a draft may go live.
function problems(list: Draft[]): string[] {
  const out: string[] = [];
  list.forEach((q, i) => {
    const name = q.text.en || q.text.he || q.text.ar || `question ${i + 1}`;
    const missing = LANGS.filter(l => !q.text[l]);
    if (missing.length) out.push(`"${name}": wording missing in ${missing.map(l => ({ he: "Hebrew", ar: "Arabic", en: "English" })[l]).join(", ")}`);
    if (hasOptions(q.type)) {
      if (q.opts.length < 2) out.push(`"${name}": needs at least 2 options`);
      q.opts.forEach((o, n) => {
        const lost = LANGS.filter(l => !(o as unknown as Record<string, string>)[l]);
        if (lost.length) out.push(`"${name}", option ${n + 1}: wording missing in ${lost.map(l => ({ he: "Hebrew", ar: "Arabic", en: "English" })[l]).join(", ")}`);
      });
    }
  });
  if (!list.length) out.push("the version has no questions");
  return out;
}

const summary = `id, scope, name, status, based_on AS "basedOn", created_at AS "createdAt", published_at AS "publishedAt"`;

researcherRoute("research-question-sets", "research/question-sets", ["GET", "POST"], async (request, session) => {
  if (request.method === "GET") {
    return { jsonBody: { sets: (await db().query(`SELECT ${summary} FROM question_sets ORDER BY scope, id`)).rows } };
  }
  const body = await readJson(request);
  const scope = String(body?.scope);
  if (!SCOPES.includes(scope) || (body?.from !== "current" && body?.from !== "empty")) return fail(400, "invalid");
  if ((await db().query("SELECT 1 FROM question_sets WHERE scope = $1 AND status = 'draft'", [scope])).rowCount) return fail(409, "draftExists");
  const live = (await db().query("SELECT id FROM question_sets WHERE scope = $1 AND status = 'live'", [scope])).rows[0];
  const all = await liveQuestions(scope);
  const start = body.from === "current" ? all : all.filter(q => q.core);
  const n = (await db().query("SELECT count(*)::int AS n FROM question_sets WHERE scope = $1", [scope])).rows[0].n;
  const { rows } = await db().query(
    `INSERT INTO question_sets (scope, name, status, based_on, questions) VALUES ($1, $2, 'draft', $3, $4) RETURNING ${summary}`,
    [scope, `Version ${n + 1}`, live?.id ?? null, JSON.stringify(start)]);
  await audit(session.email, "question version started", `${scope} ${rows[0].name} (${body.from})`);
  return { status: 201, jsonBody: { set: rows[0] } };
});

researcherRoute("research-question-set", "research/question-sets/{id}", ["GET", "PUT", "DELETE"], async (request, session) => {
  const id = Number(request.params.id);
  const set = Number.isInteger(id) ? (await db().query(`SELECT ${summary}, questions FROM question_sets WHERE id = $1`, [id])).rows[0] : undefined;
  if (!set) return fail(404, "notFound");
  if (request.method === "GET") {
    const questions = set.status === "live" ? await liveQuestions(set.scope) : set.questions;
    return { jsonBody: { set: { ...set, questions } } };
  }
  if (set.status !== "draft") return fail(409, "notDraft");
  if (request.method === "DELETE") {
    await db().query("DELETE FROM question_sets WHERE id = $1", [id]);
    await audit(session.email, "question version deleted", `${set.scope} ${set.name}`);
    return { jsonBody: { ok: true } };
  }
  const body = await readJson(request, 400_000);
  const questions = body ? await readDraft(body.questions, set.scope) : null;
  if (!questions) return fail(400, "invalid");
  await db().query("UPDATE question_sets SET questions = $2 WHERE id = $1", [id, JSON.stringify(questions)]);
  return { jsonBody: { set: { ...set, questions } } };
});

researcherRoute("research-question-set-publish", "research/question-sets/{id}/publish", ["POST"], async (request, session) => {
  const id = Number(request.params.id);
  const set = Number.isInteger(id) ? (await db().query("SELECT id, scope, name, status, questions FROM question_sets WHERE id = $1", [id])).rows[0] : undefined;
  if (!set) return fail(404, "notFound");
  if (set.status !== "draft") return fail(409, "notDraft");
  const list: Draft[] = set.questions;
  const missing = problems(list);
  if (missing.length) return fail(400, "incomplete", { problems: missing });

  await transaction(async client => {
    const scope: string = set.scope;
    const now = (await client.query("SELECT id, type, scope, options AS opts FROM questions")).rows;
    const taken = new Set<string>(now.map(q => q.id));
    const base = (await client.query("SELECT coalesce(max(position), -1) + 1 AS n FROM questions")).rows[0].n as number;
    // The snapshot of the version being replaced.
    const before = (await client.query(
      `SELECT id, type, text, options AS opts, core, required, answer_key AS key
       FROM questions WHERE scope = $1 AND NOT retired ORDER BY position, id`, [scope])).rows;
    await client.query("UPDATE question_sets SET status = 'archived', questions = $2 WHERE scope = $1 AND status = 'live'", [scope, JSON.stringify(before)]);

    const keep: string[] = [];
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      const options = hasOptions(q.type) ? q.opts.map(o => ({ ...o })) : [];
      for (const o of options) {
        if (o.v) continue;
        let v = o.en === OTHER ? "Other option" : o.en;
        for (let n = 2; options.some(x => x.v === v); n++) v = `${o.en} (${n})`;
        o.v = v;
      }
      if (q.id) {
        await client.query(
          "UPDATE questions SET text = $2, options = $3, required = $4, retired = false, position = $5 WHERE id = $1",
          [q.id, JSON.stringify(q.text), JSON.stringify(options), q.required, base + i]);
        keep.push(q.id);
      } else {
        let qid = "cq_" + (slug(q.text.en) || "question");
        for (let n = 2; taken.has(qid); n++) qid = `cq_${slug(q.text.en) || "question"}_${n}`;
        taken.add(qid);
        await client.query(
          `INSERT INTO questions (id, scope, type, text, options, core, required, retired, position)
           VALUES ($1,$2,$3,$4,$5,false,$6,false,$7)`,
          [qid, scope, q.type, JSON.stringify(q.text), JSON.stringify(options), q.required, base + i]);
        keep.push(qid);
      }
    }
    await client.query("UPDATE questions SET retired = true WHERE scope = $1 AND NOT core AND NOT (id = ANY($2))", [scope, keep]);
    await client.query("UPDATE question_sets SET status = 'live', questions = NULL, published_at = now() WHERE id = $1", [id]);
  });
  await audit(session.email, "question version published", `${set.scope} ${set.name}`);
  return { jsonBody: { ok: true } };
});

import { db } from "../db";
import { fail, readJson } from "../lib/http";
import { audit, researcherRoute } from "../lib/researcher";

// The live questions, and fixes to their wording. Everything else (new questions, options, required, order,
// retiring) happens in a new version: see questionSets.ts.

type Option = { v: string; he: string; ar: string; en: string; locked: boolean };
const LANGS = ["he", "ar", "en"] as const;

const clean = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim().length >= 1 && value.trim().length <= max ? value.trim() : null;

function readText(input: unknown): Record<(typeof LANGS)[number], string> | null {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const text = { he: clean(o.he, 300), ar: clean(o.ar, 300), en: clean(o.en, 300) };
  return text.he && text.ar && text.en ? (text as Record<(typeof LANGS)[number], string>) : null;
}

const columns = `id, scope, type, text, options AS opts, core, required, retired`;
// Researchers also see the answer key of the knowledge questions (students never do: the catalog does not select it).
const withKey = `${columns}, answer_key AS key`;
const withOptions = (type: string) => type === "choice" || type === "multi";

researcherRoute("research-questions", "research/questions", ["GET"], async () => ({
  jsonBody: { questions: (await db().query(`SELECT ${withKey} FROM questions ORDER BY position, id`)).rows },
}));

// A live question can only have its wording fixed (typos, clearer phrasing). Anything structural (adding, removing,
// reordering, options, required) is done in a new version, so every answer still means what it meant when it was given.
researcherRoute("research-question", "research/questions/{id}", ["POST"], async (request, session) => {
  const id = request.params.id;
  const { rows } = await db().query(`SELECT ${columns} FROM questions WHERE id = $1`, [id]);
  const q = rows[0];
  if (!q) return fail(404, "notFound");
  const body = await readJson(request);
  const text = readText(body?.text);
  if (!text) return fail(400, "invalid");
  let options: Option[] = q.opts;
  if (withOptions(q.type)) {
    const sent = body?.options;
    if (!Array.isArray(sent) || sent.length !== q.opts.length) return fail(400, "invalid");
    const reworded: Option[] = [];
    for (let i = 0; i < sent.length; i++) {
      const o = (sent[i] && typeof sent[i] === "object" ? sent[i] : {}) as Record<string, unknown>;
      const he = clean(o.he, 60), ar = clean(o.ar, 60), en = clean(o.en, 60);
      if (o.v !== q.opts[i].v || !he || !ar || !en) return fail(400, "invalid");
      reworded.push({ ...q.opts[i], he, ar, en });
    }
    options = reworded;
  }
  const updated = await db().query(
    `UPDATE questions SET text = $2, options = $3 WHERE id = $1 RETURNING ${columns}`, [id, JSON.stringify(text), JSON.stringify(options)]);
  await audit(session.email, "question wording changed", id);
  return { jsonBody: { question: updated.rows[0] } };
});

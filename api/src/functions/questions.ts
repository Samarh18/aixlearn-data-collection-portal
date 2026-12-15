import { db } from "../db";
import { fail, readJson } from "../lib/http";
import { audit, researcherRoute } from "../lib/researcher";

// Researchers manage the questions students see: wording in three languages, options, required or not,
// retiring and order. Retiring hides a question and keeps every past answer. Changes apply to new answers only.

type Option = { v: string; he: string; ar: string; en: string; locked: boolean };
const LANGS = ["he", "ar", "en"] as const;
const OTHER = "Other";

const clean = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim().length >= 1 && value.trim().length <= max ? value.trim() : null;

function readText(input: unknown): Record<(typeof LANGS)[number], string> | null {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const text = { he: clean(o.he, 300), ar: clean(o.ar, 300), en: clean(o.en, 300) };
  return text.he && text.ar && text.en ? (text as Record<(typeof LANGS)[number], string>) : null;
}

// Existing options keep their stored value (answers refer to it). New ones take their English wording as the value.
function readOptions(input: unknown, stored: Option[]): Option[] | null {
  if (!Array.isArray(input) || input.length < 2 || input.length > 30) return null;
  const known = new Map(stored.map(o => [o.v, o]));
  const out: Option[] = [];
  for (const raw of input) {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const he = clean(o.he, 60), ar = clean(o.ar, 60), en = clean(o.en, 60);
    if (!he || !ar || !en) return null;
    const old = typeof o.v === "string" ? known.get(o.v) : undefined;
    if (typeof o.v === "string" && o.v && !old) return null;
    let v = old?.v;
    if (!v) {
      v = en === OTHER ? "Other option" : en;
      for (let n = 2; out.some(x => x.v === v) || known.has(v); n++) v = `${en} (${n})`;
    }
    if (out.some(x => x.v === v)) return null;
    out.push({ v, he, ar, en, locked: old?.locked ?? false });
  }
  return stored.every(o => !o.locked || out.some(x => x.v === o.v)) ? out : null;
}

const columns = `id, scope, type, text, options AS opts, core, required, retired`;
// Researchers also see the answer key of the knowledge questions (students never do: the catalog does not select it).
const withKey = `${columns}, answer_key AS key`;
const SCOPES = ["Profile", "Each upload", "Survey"];
const TYPES = ["choice", "multi", "text", "number", "note"];
const withOptions = (type: string) => type === "choice" || type === "multi";

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);

researcherRoute("research-questions", "research/questions", ["GET", "POST"], async (request, session) => {
  if (request.method === "GET") {
    return { jsonBody: { questions: (await db().query(`SELECT ${withKey} FROM questions ORDER BY position, id`)).rows } };
  }
  const body = await readJson(request);
  const scope = String(body?.scope), type = String(body?.type);
  const text = readText(body?.text);
  if (!SCOPES.includes(scope) || !TYPES.includes(type) || !text || typeof body?.required !== "boolean") return fail(400, "invalid");
  // Several-answer questions and text blocks belong to the general questionnaire only.
  if ((type === "multi" || type === "note") && scope !== "Survey") return fail(400, "invalid");
  let options: Option[] = [];
  if (withOptions(type)) {
    const read = readOptions(body?.options, []);
    if (!read) return fail(400, "invalid");
    options = body?.other === true ? [...read, { v: OTHER, he: "אחר", ar: "آخر", en: OTHER, locked: true }] : read;
  }
  let id = "cq_" + (slug(text.en) || "question");
  for (let n = 2; (await db().query("SELECT 1 FROM questions WHERE id = $1", [id])).rowCount; n++) id = `cq_${slug(text.en) || "question"}_${n}`;
  const { rows } = await db().query(
    `INSERT INTO questions (id, scope, type, text, options, core, required, retired, position)
     VALUES ($1,$2,$3,$4,$5,false,$6,false,(SELECT coalesce(max(position), -1) + 1 FROM questions)) RETURNING ${columns}`,
    [id, scope, type, JSON.stringify(text), JSON.stringify(options), type === "note" ? false : body.required]);
  await audit(session.email, "question added", id);
  return { status: 201, jsonBody: { question: rows[0] } };
});

researcherRoute("research-question", "research/questions/{id}", ["POST"], async (request, session) => {
  const id = request.params.id;
  const { rows } = await db().query(`SELECT ${columns}, position, scope FROM questions WHERE id = $1`, [id]);
  const q = rows[0];
  if (!q) return fail(404, "notFound");
  const body = await readJson(request);
  if (!body) return fail(400, "invalid");

  if (body.move === "up" || body.move === "down") {
    // Swap places with the neighbouring question of the same kind that the researchers added.
    const list = (await db().query(
      "SELECT id, position FROM questions WHERE scope = $1 AND NOT core ORDER BY position, id", [q.scope])).rows;
    const at = list.findIndex(x => x.id === id), other = list[at + (body.move === "up" ? -1 : 1)];
    if (q.core || !other) return fail(400, "invalid");
    await db().query("UPDATE questions SET position = CASE id WHEN $1 THEN $4::int WHEN $2 THEN $3::int END WHERE id IN ($1, $2)",
      [id, other.id, list[at].position, other.position]);
    await audit(session.email, "question moved", `${id} ${body.move}`);
    return { jsonBody: { ok: true } };
  }

  const text = readText(body.text);
  const options = withOptions(q.type) ? readOptions(body.options, q.opts) : [];
  const required = q.core ? q.required : q.type === "note" ? false : body.required;
  const retired = q.core ? false : body.retired;
  if (!text || !options || typeof required !== "boolean" || typeof retired !== "boolean") return fail(400, "invalid");

  const updated = await db().query(
    `UPDATE questions SET text = $2, options = $3, required = $4, retired = $5 WHERE id = $1 RETURNING ${columns}`,
    [id, JSON.stringify(text), JSON.stringify(withOptions(q.type) ? options : q.opts), required, retired]);
  await audit(session.email, retired !== q.retired ? (retired ? "question retired" : "question restored") : "question changed", id);
  return { jsonBody: { question: updated.rows[0] } };
});

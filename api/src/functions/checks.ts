import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { db } from "../db";
import { loadCustomLabels, loadLimits } from "../lib/checks";
import { runHealthCheck } from "../lib/health";
import { fail, readJson } from "../lib/http";
import { getSession } from "../lib/session";
import { describeRules, LABELS } from "../lib/transcript";

const isLimit = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 50;

// Researchers read the current file rules and change the minimum number of turns.
app.http("research-checks", {
  route: "research/checks",
  methods: ["GET", "PUT"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const session = await getSession(request);
    if (!session) return fail(401, "signedOut");
    if (session.role !== "researcher") return fail(403, "researchersOnly");

    if (request.method === "PUT") {
      const body = await readJson(request);
      const { minStudent, minModel } = body ?? {};
      if (!isLimit(minStudent) || !isLimit(minModel)) return fail(400, "invalid");
      // The change and its record are one statement.
      await db().query(
        `WITH changed AS (
           UPDATE check_settings SET min_student_turns = $1, min_model_turns = $2, updated_by = $3, updated_at = now() RETURNING 1)
         INSERT INTO audit_log (actor, action, target) SELECT $3, 'check limits changed', $4 FROM changed`,
        [minStudent, minModel, session.email, `student ${minStudent}, model ${minModel}`],
      );
    }
    const limits = await loadLimits();
    return { jsonBody: { limits, rules: describeRules(limits), custom: (await loadCustomLabels()).rows } };
  },
});

// The self-check: results for the Checks tab, and a button to run it now.
const RUN_NOW_MS = 25_000; // a manual run has to finish before the website's 45 second limit
app.http("research-health", {
  route: "research/health",
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const session = await getSession(request);
    if (!session) return fail(401, "signedOut");
    if (session.role !== "researcher") return fail(403, "researchersOnly");
    if (request.method === "POST") {
      await db().query("INSERT INTO audit_log (actor, action, target) VALUES ($1, 'self-check run', 'manual')", [session.email]);
      await runHealthCheck("manual", RUN_NOW_MS);
    }
    const { rows } = await db().query(
      `SELECT id, ran_at AS "at", trigger, files_total AS "filesTotal", files_checked AS "filesChecked", problem_count AS "problemCount",
              orphan_files AS "orphanFiles", seconds::float AS seconds, problems
       FROM health_checks ORDER BY id DESC LIMIT 30`);
    return { jsonBody: { runs: rows.map((r, i) => (i === 0 ? r : { ...r, problems: undefined })) } };
  },
});

// Every night (01:00 UTC, early morning in Israel).
app.timer("daily-health-check", {
  schedule: "0 0 1 * * *",
  handler: async (_timer, context: InvocationContext) => {
    const r = await runHealthCheck("daily", 8 * 60_000);
    if (r.problemCount) context.error(`self-check found ${r.problemCount} problem(s)`);
    else context.log(`self-check: ${r.filesChecked} file(s), no problems`);
  },
});

// Speaker labels researchers add by hand. They apply to new uploads; stored files keep the labels they were read with.
const clean = (value: unknown): string | null => {
  const v = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return v.length >= 2 && v.length <= 30 && !/[:;：；\u0000-\u001f]/.test(v) ? v : null;
};
app.http("research-labels", {
  route: "research/labels/{id?}",
  methods: ["POST", "DELETE"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const session = await getSession(request);
    if (!session) return fail(401, "signedOut");
    if (session.role !== "researcher") return fail(403, "researchersOnly");

    if (request.method === "DELETE") {
      const id = Number(request.params.id);
      const row = Number.isInteger(id) ? (await db().query("SELECT id, speaker, label FROM speaker_labels WHERE id = $1", [id])).rows[0] : undefined;
      if (!row) return fail(404, "notFound");
      // A stored conversation was read with this label: removing it would make the daily self-check fail.
      const used = await db().query("SELECT 1 FROM submissions WHERE $1 = ANY(student_labels) OR $1 = ANY(model_labels) LIMIT 1", [row.label]);
      if (used.rowCount) return fail(409, "inUse");
      await db().query("DELETE FROM speaker_labels WHERE id = $1", [id]);
      await db().query("INSERT INTO audit_log (actor, action, target) VALUES ($1, 'speaker label removed', $2)", [session.email, `${row.speaker}: ${row.label}`]);
      return { jsonBody: { ok: true } };
    }
    const body = await readJson(request);
    const label = clean(body?.label), speaker = body?.speaker;
    if (!label || (speaker !== "student" && speaker !== "model")) return fail(400, "invalid");
    const builtIn = [...LABELS.student, ...LABELS.model].some(l => l.toLowerCase() === label.toLowerCase());
    if (builtIn) return fail(409, "exists");
    const added = await db().query(
      "INSERT INTO speaker_labels (speaker, label, added_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id, speaker, label",
      [speaker, label, session.email]);
    if (!added.rows[0]) return fail(409, "exists");
    await db().query("INSERT INTO audit_log (actor, action, target) VALUES ($1, 'speaker label added', $2)", [session.email, `${speaker}: ${label}`]);
    return { status: 201, jsonBody: { label: added.rows[0] } };
  },
});

import { app, HttpRequest, HttpResponseInit } from "@azure/functions";
import { db } from "../db";
import { loadLimits } from "../lib/checks";
import { fail, readJson } from "../lib/http";
import { getSession } from "../lib/session";
import { describeRules } from "../lib/transcript";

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
    return { jsonBody: { limits, rules: describeRules(limits) } };
  },
});

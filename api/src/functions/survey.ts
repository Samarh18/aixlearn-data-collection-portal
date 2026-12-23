import { app, HttpRequest, HttpResponseInit } from "@azure/functions";
import { db } from "../db";
import { fail, readJson } from "../lib/http";
import { loadQuestions } from "../lib/questions";
import { getSession } from "../lib/session";
import { Answers, readSurvey, surveyDone } from "../lib/survey";

// A student reads and edits their own answers to the general questionnaire.
app.http("survey", {
  route: "me/survey",
  methods: ["GET", "PUT"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const session = await getSession(request);
    if (!session) return fail(401, "signedOut");
    if (session.role !== "student") return fail(403, "studentsOnly");
    const person = (await db().query("SELECT id FROM participants WHERE email = $1", [session.email])).rows[0];
    if (!person) return fail(404, "notRegistered");
    const questions = await loadQuestions();
    const stored = (): Promise<Answers> =>
      db().query("SELECT answers FROM surveys WHERE participant_id = $1", [person.id]).then(r => r.rows[0]?.answers ?? {});

    if (request.method === "PUT") {
      const body = await readJson(request);
      if (!body) return fail(400, "badRequest");
      const { answers, bad } = readSurvey(body.answers, questions);
      if (bad.length) return fail(400, "invalid", { fields: bad });
      // Keep answers to questions that have since been retired.
      const retired = questions.filter(q => q.retired && q.scope === "Survey").flatMap(q => [q.id, `${q.id}_other`]);
      const before = await stored();
      const kept = Object.fromEntries(Object.entries(before).filter(([key]) => retired.includes(key)));
      const all = { ...kept, ...answers };
      const done = surveyDone(all, questions);
      await db().query(
        `INSERT INTO surveys (participant_id, answers, question_set, completed_at) VALUES ($1, $2, (SELECT id FROM question_sets WHERE scope = 'Survey' AND status = 'live'), CASE WHEN $3 THEN now() END)
         ON CONFLICT (participant_id) DO UPDATE SET answers = $2, question_set = EXCLUDED.question_set, updated_at = now(),
           completed_at = CASE WHEN $3 THEN coalesce(surveys.completed_at, now()) ELSE surveys.completed_at END`,
        [person.id, JSON.stringify(all), done]);
      return { jsonBody: { answers: all, done, surveyTicket: done || (await db().query("SELECT 1 FROM surveys WHERE participant_id = $1 AND completed_at IS NOT NULL", [person.id])).rowCount === 1 } };
    }
    const answers = await stored();
    return { jsonBody: { answers, done: surveyDone(answers, questions) } };
  },
});

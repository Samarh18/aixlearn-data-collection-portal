import { app, HttpResponseInit } from "@azure/functions";
import { db } from "../db";
import { loadCustomLabels, loadLimits } from "../lib/checks";

// Public, non-personal data the forms need: courses, active questions, the open round, turn limits.
app.http("catalog", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (): Promise<HttpResponseInit> => {
    const [courses, questions, round, limits, custom] = await Promise.all([
      db().query("SELECT num, name_en AS name, name_he AS he, faculty_en AS fac, faculty_he AS \"facHe\" FROM courses ORDER BY num"),
      db().query("SELECT id, scope, type, text, options AS opts, core, required FROM questions WHERE NOT retired ORDER BY position"),
      db().query("SELECT id, name FROM rounds WHERE is_open AND current_date BETWEEN opens AND closes ORDER BY opens DESC LIMIT 1"),
      loadLimits(),
      loadCustomLabels(),
    ]);
    return { jsonBody: { courses: courses.rows, questions: questions.rows, round: round.rows[0] ?? null, limits, labels: { student: custom.student, model: custom.model } } };
  },
});

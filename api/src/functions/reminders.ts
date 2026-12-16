import { app, InvocationContext } from "@azure/functions";
import { db } from "../db";
import { Language, sendReminder } from "../lib/mail";
import { shortCodeMap } from "../lib/records";
import { audit, researcherRoute } from "../lib/researcher";

// Once a week, an email to every student who asked for reminders and has not uploaded a conversation in the last
// 7 days, while a round is open. Nobody gets two in the same week (reminded_at), and nobody who withdrew is
// left in the database to be written to.
type Logger = Pick<InvocationContext, "log" | "error">;
const due = `FROM participants p
     WHERE p.remind_uploads AND p.email IS NOT NULL AND p.legacy_source IS NULL
       AND EXISTS (SELECT 1 FROM rounds WHERE is_open AND current_date BETWEEN opens AND closes)
       AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.participant_id = p.id AND s.source = 'portal' AND s.created_at > now() - interval '7 days')
       AND (p.reminded_at IS NULL OR p.reminded_at < now() - interval '6 days')`;

export async function sendReminders(context: Logger): Promise<{ sent: number; failed: number }> {
  const { rows } = await db().query(
    `SELECT p.id, p.email,
            coalesce((SELECT c.language FROM consents c WHERE c.participant_id = p.id ORDER BY c.id DESC LIMIT 1), 'he') AS language
     ${due} ORDER BY p.id`);
  let sent = 0, failed = 0;
  for (const r of rows) {
    try {
      await sendReminder(r.email, (["he", "ar", "en"].includes(r.language) ? r.language : "he") as Language, context);
      await db().query("UPDATE participants SET reminded_at = now() WHERE id = $1", [r.id]);
      sent++;
    } catch (error) {
      failed++;
      context.error(`reminder to participant ${r.id} failed: ${error instanceof Error ? error.message : error}`);
    }
  }
  return { sent, failed };
}

// Sundays at 06:00 UTC (morning in Israel).
app.timer("weekly-reminders", {
  schedule: "0 0 6 * * 0",
  handler: async (_timer, context: InvocationContext) => {
    const r = await sendReminders(context);
    context.log(`upload reminders: ${r.sent} sent, ${r.failed} failed`);
  },
});

// Researchers see how many students asked for reminders and how many would get one now, and can send them now.
researcherRoute("research-reminders", "research/reminders", ["GET", "POST"], async (request, session) => {
  if (request.method === "GET") {
    // Everyone who asked, with what the reminder is based on: how many conversations, and when the last one was.
    const dueIds = new Set((await db().query(`SELECT p.id ${due}`)).rows.map(r => String(r.id)));
    const { rows } = await db().query(
      `SELECT p.id, p.code, p.reminded_at AS "remindedAt",
              count(s.id)::int AS conversations, to_char(max(s.created_at), 'YYYY-MM-DD') AS "lastUpload"
       FROM participants p LEFT JOIN submissions s ON s.participant_id = p.id AND s.source = 'portal'
       WHERE p.remind_uploads GROUP BY p.id ORDER BY max(s.created_at) NULLS FIRST, p.id`);
    const short = await shortCodeMap();
    const students = rows.map(r => ({ pid: `P${r.id}`, short: short.get(r.code) ?? r.code, conversations: r.conversations, lastUpload: r.lastUpload,
      remindedAt: r.remindedAt, due: dueIds.has(String(r.id)) }));
    return { jsonBody: { optedIn: students.length, due: dueIds.size, students } };
  }
  const r = await sendReminders({ log: console.log, error: console.error } as Logger);
  await audit(session.email, "reminders sent", `${r.sent} sent, ${r.failed} failed`);
  return { jsonBody: r };
});

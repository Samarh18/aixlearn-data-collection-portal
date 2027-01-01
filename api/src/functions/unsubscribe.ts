import { app, HttpRequest, HttpResponseInit } from "@azure/functions";
import { db } from "../db";
import { readUnsubscribeToken } from "../lib/unsubscribe";

// Opening the link only shows a button: mail scanners open links on their own, and must not unsubscribe anyone.
// Pressing it takes the student off the reminder list. Hebrew, like the emails.
const page = (status: number, title: string, content: string): HttpResponseInit => ({
  status,
  headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" },
  body: `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;padding:48px 16px;background:#f3f6f5;color:#142321;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;text-align:center;">
<h1 style="font-size:22px;">${title}</h1>
${content}
</body></html>`,
});

app.http("unsubscribe", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const token = request.query.get("t") ?? "";
    const id = readUnsubscribeToken(token);
    if (!id) return page(400, "הקישור אינו תקין", "<p>אפשר לכתוב לנו: aixlearn.research@gmail.com</p>");
    if (request.method === "GET") {
      return page(200, "להפסיק לקבל תזכורות?", `<p>לא נשלח לכם יותר תזכורות להעלות שיחה.</p>
<form method="post" action="?t=${token}"><button type="submit" style="font:inherit;font-weight:600;padding:12px 28px;border:0;border-radius:10px;background:#0d6b5f;color:#fff;cursor:pointer;">הסרה מרשימת התפוצה</button></form>`);
    }
    await db().query("UPDATE participants SET remind_uploads = false WHERE id = $1", [id]);
    return page(200, "הוסרתם מרשימת התפוצה", "<p>לא תקבלו יותר תזכורות מאיתנו. ההשתתפות במחקר ממשיכה כרגיל.</p>");
  },
});

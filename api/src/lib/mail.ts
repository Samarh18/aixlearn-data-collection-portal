import { EmailClient } from "@azure/communication-email";
import { InvocationContext } from "@azure/functions";
import { appendFile } from "node:fs/promises";
import { unsubscribeUrl } from "./unsubscribe";

export type Language = "he" | "ar" | "en";

// The sign-in email, in the language the student is using. Plain text is always sent too, and the page
// has no links or images (nothing to load, and nothing for a spam filter to dislike).
type Words = { subject: string; title: string; intro: string; expires: string; ignore: string; tagline: string };
const WORDS: Record<Language, Words> = {
  he: {
    subject: "\u200Fקוד הכניסה שלכם ל־AIxLearn\u200F",
    title: "קוד הכניסה שלכם",
    intro: "הזינו את הקוד הזה בדף הכניסה של \u200FAIxLearn\u200F.",
    expires: "הקוד תקף ל־10 דקות.",
    ignore: "אם לא ביקשתם קוד, אפשר להתעלם מההודעה.",
    tagline: "מחקר על האופן שבו סטודנטים בטכניון משתמשים בכלי בינה מלאכותית (AI) ללמידה",
  },
  ar: {
    subject: "رمز الدخول إلى AIxLearn",
    title: "رمز الدخول الخاص بك",
    intro: "أدخل هذا الرمز في صفحة الدخول إلى AIxLearn.",
    expires: "الرمز صالح لمدة 10 دقائق.",
    ignore: "إذا لم تطلب رمزًا، يمكنك تجاهل هذه الرسالة.",
    tagline: "بحث حول كيفية استخدام طلاب التخنيون لأدوات الذكاء الاصطناعي (AI) في التعلّم",
  },
  en: {
    subject: "Your AIxLearn sign-in code",
    title: "Your sign-in code",
    intro: "Enter this code on the AIxLearn sign-in page.",
    expires: "It expires in 10 minutes.",
    ignore: "If you didn't ask for a code, you can ignore this email.",
    tagline: "Research on how Technion students use AI tools for learning",
  },
};

const text = (w: Words, code: string) => `${w.title}: ${code}\n${w.expires}\n${w.ignore}`;

// Table layout and inline styles, because email programs ignore most other CSS. Right-to-left for Hebrew and Arabic.
function html(language: Language, w: Words, code: string): string {
  const rtl = language !== "en";
  const align = rtl ? "right" : "left";
  const dir = rtl ? "rtl" : "ltr"; // repeated on the cells: some mail programs drop it from <html>
  const font = "-apple-system,'Segoe UI',Roboto,Arial,'Noto Sans Hebrew','Noto Sans Arabic',sans-serif";
  return `<!DOCTYPE html>
<html lang="${language}" dir="${rtl ? "rtl" : "ltr"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${w.subject}</title></head>
<body style="margin:0;padding:0;background:#f3f6f5;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${w.title}: ${code}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f5;"><tr><td align="center" style="padding:24px 12px;">
 <table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #d6dfdc;border-radius:12px;overflow:hidden;font-family:${font};color:#142321;">
  <tr><td dir="${dir}" style="background:#10302b;padding:20px 28px;font-size:22px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;text-align:${align};"><span dir="ltr" style="unicode-bidi:isolate;">AI<span style="color:#5cc4b1;">x</span>Learn</span></td></tr>
  <tr><td dir="${dir}" style="padding:28px 28px 8px;text-align:${align};">
   <p style="margin:0 0 6px;font-size:16px;font-weight:600;">${w.title}</p>
   <p style="margin:0;font-size:15px;line-height:1.5;color:#5a6a66;">${w.intro}</p>
  </td></tr>
  <tr><td align="center" style="padding:16px 28px;">
   <div dir="ltr" style="display:inline-block;padding:14px 28px;background:#e0efeb;border:1px solid #b9d9d1;border-radius:10px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',monospace;font-size:34px;font-weight:700;letter-spacing:0.28em;color:#09524a;">${code}</div>
  </td></tr>
  <tr><td dir="${dir}" style="padding:4px 28px 24px;text-align:${align};font-size:14px;line-height:1.6;color:#5a6a66;">${w.expires}<br>${w.ignore}</td></tr>
  <tr><td dir="${dir}" style="padding:14px 28px;background:#f3f6f5;border-top:1px solid #d6dfdc;text-align:${align};font-size:12px;line-height:1.5;color:#5a6a66;">${w.tagline}</td></tr>
 </table>
</td></tr></table>
</body>
</html>`;
}

export const CODE_MAIL = Object.fromEntries((Object.keys(WORDS) as Language[]).map(l => [l, {
  subject: WORDS[l].subject,
  body: (code: string) => text(WORDS[l], code),
  html: (code: string) => html(l, WORDS[l], code),
}])) as Record<Language, { subject: string; body: (code: string) => string; html: (code: string) => string }>;

// On Azure the code goes by email. On a developer's machine (MAIL_MODE=local) it is only logged.
// The email is always in Hebrew, whatever language the student uses on the site.
export async function sendCode(email: string, code: string, _language: Language, context: InvocationContext): Promise<void> {
  const language: Language = "he";
  const mail = CODE_MAIL[language];
  if (process.env.MAIL_MODE === "local" && !process.env.WEBSITE_SITE_NAME) {
    context.log(`LOCAL MAIL to ${email}: ${mail.subject}\n${mail.body(code)}`);
    if (process.env.MAIL_FILE) await appendFile(process.env.MAIL_FILE, JSON.stringify({ email, code, language, html: mail.html(code) }) + "\n");
    return;
  }
  const { MAIL_CONNECTION, MAIL_SENDER } = process.env;
  if (!MAIL_CONNECTION || !MAIL_SENDER) throw new Error("email sending is not set up");
  // Few, short retries: at the sending limit the student should hear about it, not wait for minutes.
  client ??= new EmailClient(MAIL_CONNECTION, { retryOptions: { maxRetries: 1, maxRetryDelayInMs: 2000 } });
  await client.beginSend({
    senderAddress: MAIL_SENDER,
    content: { subject: mail.subject, plainText: mail.body(code), html: mail.html(code) },
    recipients: { to: [{ address: email }] },
  });
}

let client: EmailClient | undefined;

// The weekly reminder to upload. Hebrew only. Plain, with no images. The address of
// the site is added as plain text when SITE_URL is set.
const TEAM_EMAIL = "aixlearn.research@gmail.com";
type ReminderWords = { subject: string; hi: string; lines: string[]; link: string; sign: string; contact: string; stop: string; unsubscribe: string };
const REMINDER: ReminderWords = {
    subject: "\u200Fתזכורת מצוות AIxLearn\u200F",
    hi: "היי!",
    lines: ["כאן צוות AIxLearn מהטכניון.",
      "שמנו לב שבשבוע האחרון לא העליתם שיחה עם כלי בינה מלאכותית (AI), ונשמח מאוד לשיחה חדשה מכם!",
      "להזכיר: כל קובץ שמתקבל מוסיף כרטיס להגרלת שוברי BuyMe."],
    link: "כניסה לאתר",
    sign: "תודה שאתם חלק מהמחקר, זה עוזר לנו מאוד!\nצוות AIxLearn",
    contact: "שאלות או בעיה? אפשר לכתוב לנו:",
    stop: "לא רוצים לקבל תזכורות?",
    unsubscribe: "הסרה מרשימת התפוצה",
};

export function reminderMail(unsubscribe: string, siteUrl = process.env.SITE_URL ?? "") {
  const w = REMINDER, language = "he", dir = "rtl", align = "right";
  const url = siteUrl.startsWith("https://") ? siteUrl : "";
  const body = [w.hi, ...w.lines, ...(url ? [`${w.link}: ${url}`] : []), w.sign, `${w.contact} ${TEAM_EMAIL}`, `${w.stop} ${w.unsubscribe}: ${unsubscribe}`].join("\n\n");
  const font = "-apple-system,'Segoe UI',Roboto,Arial,'Noto Sans Hebrew','Noto Sans Arabic',sans-serif";
  const para = (s: string, extra = "") => `<p dir="${dir}" style="margin:0 0 14px;font-size:15px;line-height:1.6;text-align:${align};${extra}">${s}</p>`;
  const [intro, noticed, tickets] = w.lines;
  const html = `<!DOCTYPE html>
<html lang="${language}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${w.subject}</title></head>
<body style="margin:0;padding:0;background:#f3f6f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f5;"><tr><td align="center" style="padding:24px 12px;">
 <table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #d6dfdc;border-radius:12px;overflow:hidden;font-family:${font};color:#142321;">
  <tr><td dir="${dir}" style="background:#10302b;padding:20px 28px;font-size:22px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;text-align:${align};"><span dir="ltr" style="unicode-bidi:isolate;">AI<span style="color:#5cc4b1;">x</span>Learn</span></td></tr>
  <tr><td dir="${dir}" style="padding:28px 28px 8px;text-align:${align};">
   <p dir="${dir}" style="margin:0 0 4px;font-size:22px;font-weight:700;line-height:1.3;text-align:${align};">${w.hi}</p>
   ${para(intro, "color:#5a6a66;")}${para(noticed)}
   <table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;"><tr><td dir="${dir}" style="background:#fcefd8;border:1px solid #f0d9a8;border-radius:10px;padding:12px 16px;font-size:15px;line-height:1.55;color:#7a4a00;text-align:${align};">${tickets}</td></tr></table>
  </td></tr>
  ${url ? `<tr><td align="center" style="padding:0 28px 8px;"><a href="${url}" style="display:inline-block;background:#0d6b5f;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:13px 32px;border-radius:10px;">${w.link}</a></td></tr>` : ""}
  <tr><td dir="${dir}" style="padding:20px 28px 8px;text-align:${align};">
   ${para(w.sign.split("\n").join("<br>"), "font-weight:600;")}
  </td></tr>
  <tr><td dir="${dir}" style="padding:4px 28px 24px;text-align:${align};border-top:1px solid #e3ebe8;">
   <p dir="${dir}" style="margin:16px 0 8px;font-size:14px;line-height:1.6;color:#5a6a66;text-align:${align};">${w.contact} <a href="mailto:${TEAM_EMAIL}" style="color:#0b6b5c;">${TEAM_EMAIL}</a></p>
   <p dir="${dir}" style="margin:0;font-size:13px;line-height:1.6;color:#7b8985;text-align:${align};">${w.stop} <a href="${unsubscribe}" style="color:#0b6b5c;">${w.unsubscribe}</a></p>
  </td></tr>
 </table>
</td></tr></table>
</body></html>`;
  return { subject: w.subject, body, html };
}

export async function sendReminder(email: string, participantId: string, context: Pick<InvocationContext, "log">): Promise<void> {
  // A reminder must always offer a way out, so without the site's address nothing is sent.
  const siteUrl = process.env.SITE_URL ?? "";
  if (!/^(https:\/\/|http:\/\/localhost[:/])/.test(siteUrl)) throw new Error("SITE_URL must be set: the unsubscribe link needs it");
  const mail = reminderMail(unsubscribeUrl(siteUrl, participantId));
  if (process.env.MAIL_MODE === "local" && !process.env.WEBSITE_SITE_NAME) {
    context.log(`LOCAL MAIL to ${email}: ${mail.subject}\n${mail.body}`);
    if (process.env.MAIL_FILE) await appendFile(process.env.MAIL_FILE, JSON.stringify({ email, reminder: true, text: mail.body }) + "\n");
    return;
  }
  const { MAIL_CONNECTION, MAIL_SENDER } = process.env;
  if (!MAIL_CONNECTION || !MAIL_SENDER) throw new Error("email sending is not set up");
  client ??= new EmailClient(MAIL_CONNECTION, { retryOptions: { maxRetries: 1, maxRetryDelayInMs: 2000 } });
  await client.beginSend({
    senderAddress: MAIL_SENDER,
    content: { subject: mail.subject, plainText: mail.body, html: mail.html },
    recipients: { to: [{ address: email }] },
  });
}

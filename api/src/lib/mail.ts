import { EmailClient } from "@azure/communication-email";
import { InvocationContext } from "@azure/functions";
import { appendFile } from "node:fs/promises";

export type Language = "he" | "ar" | "en";

export const CODE_MAIL: Record<Language, { subject: string; body: (code: string) => string }> = {
  he: {
    subject: "הקוד שלכם לכניסה ל־AIxLearn",
    body: code => `קוד הכניסה שלכם: ${code}\nהקוד תקף ל־10 דקות.\nאם לא ביקשתם קוד, אפשר להתעלם מההודעה.`,
  },
  ar: {
    subject: "رمز الدخول إلى AIxLearn",
    body: code => `رمز الدخول الخاص بك: ${code}\nالرمز صالح لمدة 10 دقائق.\nإذا لم تطلب رمزًا، يمكنك تجاهل هذه الرسالة.`,
  },
  en: {
    subject: "Your AIxLearn sign-in code",
    body: code => `Your sign-in code is: ${code}\nIt expires in 10 minutes.\nIf you didn't ask for a code, you can ignore this email.`,
  },
};

// On Azure the code goes by email. On a developer's machine (MAIL_MODE=local) it is only logged.
export async function sendCode(email: string, code: string, language: Language, context: InvocationContext): Promise<void> {
  const mail = CODE_MAIL[language];
  if (process.env.MAIL_MODE === "local" && !process.env.WEBSITE_SITE_NAME) {
    context.log(`LOCAL MAIL to ${email}: ${mail.subject}\n${mail.body(code)}`);
    if (process.env.MAIL_FILE) await appendFile(process.env.MAIL_FILE, JSON.stringify({ email, code }) + "\n");
    return;
  }
  const { MAIL_CONNECTION, MAIL_SENDER } = process.env;
  if (!MAIL_CONNECTION || !MAIL_SENDER) throw new Error("email sending is not set up");
  // Few, short retries: at the sending limit the student should hear about it, not wait for minutes.
  client ??= new EmailClient(MAIL_CONNECTION, { retryOptions: { maxRetries: 1, maxRetryDelayInMs: 2000 } });
  await client.beginSend({
    senderAddress: MAIL_SENDER,
    content: { subject: mail.subject, plainText: mail.body(code) },
    recipients: { to: [{ address: email }] },
  });
}

let client: EmailClient | undefined;

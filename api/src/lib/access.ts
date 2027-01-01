// Who may sign in at all. ALLOWED_EMAILS is a comma-separated list, or "*" for every Technion address.
// On Azure a missing list lets nobody in, so a forgotten setting can't open the site to everyone.
// "name+test@host" counts as "name@host", so one inbox can test several accounts.
const base = (email: string) => email.replace(/\+[^@]*@/, "@");

export function mayEnter(email: string): boolean {
  const list = process.env.ALLOWED_EMAILS?.trim();
  if (!list) return !process.env.WEBSITE_SITE_NAME;
  return list === "*" || list.toLowerCase().split(",").some(a => base(a.trim()) === base(email));
}

// Non-Technion addresses allowed to sign in as students while testing (TEST_STUDENT_EMAILS, comma-separated, exact).
// Leave it empty at launch.
export function isTestStudent(email: string): boolean {
  return (process.env.TEST_STUDENT_EMAILS ?? "").toLowerCase().split(",").some(a => a.trim() !== "" && a.trim() === email);
}

// Who gets upload reminders (the REMINDERS app setting). Off unless set, so nothing goes out before launch:
// "on" for every subscribed student, or a comma-separated list of addresses to try it on those only.
export function reminderMode(): "off" | "test" | "on" {
  const value = (process.env.REMINDERS ?? "").trim().toLowerCase();
  return value === "on" ? "on" : value.includes("@") ? "test" : "off";
}
export function mayRemind(email: string): boolean {
  const mode = reminderMode();
  return mode === "on" || (mode === "test" && (process.env.REMINDERS ?? "").toLowerCase().split(",").some(a => a.trim() === email));
}

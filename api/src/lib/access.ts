// Who may sign in at all. ALLOWED_EMAILS is a comma-separated list, or "*" for every Technion address.
// On Azure a missing list lets nobody in, so a forgotten setting can't open the site to everyone.
export function mayEnter(email: string): boolean {
  const list = process.env.ALLOWED_EMAILS?.trim();
  if (!list) return !process.env.WEBSITE_SITE_NAME;
  return list === "*" || list.toLowerCase().split(",").some(a => a.trim() === email);
}

// Copies the website into the folder given, set up to talk to the real server.
// Only index.html, the icons, css, js and fonts are published: never docs/, api/ or local files.
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("../../", import.meta.url));
const out = process.argv[2];
if (!out) throw new Error("usage: node make-site.mjs <empty folder>");
for (const item of ["index.html", "favicon.svg", "apple-touch-icon.png", "css", "js", "fonts"]) {
  cpSync(join(site, item), join(out, item), { recursive: true, filter: from => !from.endsWith(".DS_Store") });
}

const config = join(out, "js/config.js");
let text = readFileSync(config, "utf8");
for (const [name, value] of [["LIVE", "true"], ["ADMINS", "[]"], ["DEMO_CODE", '""']]) {
  const line = new RegExp(`^const ${name}=.*;$`, "m");
  if (!line.test(text)) throw new Error(`config.js: ${name} not found`);
  text = text.replace(line, `const ${name}=${value};`);
}
writeFileSync(config, text);
// Files are fetched from the site root, so the page also works when opened at /researcher/.
const page = join(out, "index.html");
writeFileSync(page, readFileSync(page, "utf8").replace(/(href|src)="(css|js|fonts)\//g, '$1="/$2/'));
writeFileSync(join(out, "js/mock/participants.js"), "let participants=[];\n");

writeFileSync(join(out, "staticwebapp.config.json"), JSON.stringify({
  routes: [
    // The researcher sign-in is the same page, opened at /researcher (the script reads the address). /researcher/ is the same route to Azure.
    { route: "/researcher", rewrite: "/index.html" },
  ],
  globalHeaders: {
    "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    // Remove at launch if the portal should appear in search engines.
    "X-Robots-Tag": "noindex, nofollow",
  },
}, null, 2));

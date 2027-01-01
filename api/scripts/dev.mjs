// Local development: database, storage emulator, API and website on one address.
// Test data and throwaway keys live in ~/.aixlearn-dev, outside the repo.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const api = fileURLToPath(new URL("..", import.meta.url));
const site = join(api, "..");
const home = process.env.AIXLEARN_DEV_DIR ?? join(homedir(), ".aixlearn-dev");
const pgBin = process.env.PGBIN ?? "/opt/homebrew/opt/postgresql@16/bin";
const SITE_PORT = Number(process.env.SITE_PORT ?? 8000), API_PORT = Number(process.env.API_PORT ?? 7088);
const PG_PORT = Number(process.env.PG_PORT ?? 5498), STORAGE_PORT = Number(process.env.STORAGE_PORT ?? 10010);
const pg = (tool, args) => execFileSync(join(pgBin, tool), args, { stdio: ["ignore", "ignore", "inherit"] });

if (process.argv.includes("--reset")) rmSync(home, { recursive: true, force: true });
mkdirSync(home, { recursive: true, mode: 0o700 });

const keysFile = join(home, "keys.json");
if (!existsSync(keysFile)) {
  writeFileSync(keysFile, JSON.stringify({ auth: randomBytes(32).toString("hex"), id: randomBytes(32).toString("base64"), pseudonym: randomBytes(32).toString("hex") }), { mode: 0o600 });
}
const keys = JSON.parse(readFileSync(keysFile, "utf8"));
// Older key files have no pseudonym key yet. This is a throwaway one, never the key of the real waves.
if (!keys.pseudonym) {
  keys.pseudonym = randomBytes(32).toString("hex");
  writeFileSync(keysFile, JSON.stringify(keys), { mode: 0o600 });
}
const database = `postgres://localhost:${PG_PORT}/aixlearn_dev`;
// A storage emulator of its own, with a new account key every run.
const key = randomBytes(64).toString("base64");
const endpoint = (name, offset) => `${name}Endpoint=http://127.0.0.1:${STORAGE_PORT + offset}/aixdev;`;
const storage = `DefaultEndpointsProtocol=http;AccountName=aixdev;AccountKey=${key};${endpoint("Blob", 0)}${endpoint("Queue", 1)}${endpoint("Table", 2)}`;
const mailFile = join(home, "mail.jsonl");
writeFileSync(mailFile, "");

const data = join(home, "pg"), fresh = !existsSync(data);
if (fresh) pg("initdb", ["-D", data]);
pg("pg_ctl", ["-D", data, "-o", `-p ${PG_PORT} -c unix_socket_directories=''`, "-l", join(home, "pg.log"), "-w", "start"]);
const children = [];
const stop = () => {
  children.forEach(c => c.kill());
  try { pg("pg_ctl", ["-D", data, "-m", "fast", "stop"]); } catch {}
  process.exit();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

if (fresh) {
  pg("createdb", ["-h", "localhost", "-p", String(PG_PORT), "aixlearn_dev"]);
  const admins = [...readFileSync(join(site, "js/config.js"), "utf8").match(/const ADMINS=(\[.*?\])/)[1].matchAll(/"([^"]+)"/g)];
  for (const file of ["db/schema.sql", "db/seed.sql"]) pg("psql", ["-q", "-v", "ON_ERROR_STOP=1", "-d", database, "-f", join(api, file)]);
  // The per-conversation questions, so the local site asks what the real one does.
  execFileSync(process.execPath, [join(api, "scripts/add-conversation-questions.mjs")], { env: { ...process.env, DATABASE_URL: database }, stdio: "inherit" });
  execFileSync(process.execPath, [join(api, "scripts/add-survey.mjs")], { env: { ...process.env, DATABASE_URL: database }, stdio: "inherit" });
  for (const [, email] of admins) {
    pg("psql", ["-q", "-d", database, "-c", `INSERT INTO researchers (email) VALUES ('${email.toLowerCase().replace(/'/g, "''")}') ON CONFLICT DO NOTHING`]);
  }
}
// A local database made before the signature column existed gets it now (safe to repeat).
execFileSync(process.execPath, [join(api, "scripts/add-signature.mjs")], { env: { ...process.env, DATABASE_URL: database }, stdio: "inherit" });

// Likewise the default that puts every student on the reminder list.
execFileSync(process.execPath, [join(api, "scripts/add-unsubscribe.mjs")], { env: { ...process.env, DATABASE_URL: database }, stdio: "inherit" });

// The course list is loaded (or brought up to date) on every start, also on an older local database.
execFileSync(process.execPath, [join(api, "scripts/load-courses.mjs")], { env: { ...process.env, DATABASE_URL: database }, stdio: "inherit" });

const log = name => openSync(join(home, `${name}.log`), "w");
children.push(spawn("azurite", ["--silent", "--skipApiVersionCheck", "--location", join(home, "azurite"),
  "--blobPort", String(STORAGE_PORT), "--queuePort", String(STORAGE_PORT + 1), "--tablePort", String(STORAGE_PORT + 2)],
  { stdio: ["ignore", log("azurite"), log("azurite-err")], env: { ...process.env, AZURITE_ACCOUNTS: `aixdev:${key}` } }));
const funcLog = log("func");
children.push(spawn("func", ["start", "--port", String(API_PORT)], {
  cwd: api, stdio: ["ignore", funcLog, funcLog],
  env: { ...process.env, FUNCTIONS_WORKER_RUNTIME: "node", AzureWebJobsStorage: storage, STORAGE_CONNECTION: storage,
    DATABASE_URL: database, AUTH_SECRET: keys.auth, ID_KEY: keys.id, PSEUDONYM_KEY: keys.pseudonym, MAIL_MODE: "local", MAIL_FILE: mailFile, SITE_URL: `http://localhost:${SITE_PORT}`, REMINDERS: "on" },
}));
children.forEach(c => c.on("error", error => { console.error(error.message); stop(); }));

// The earlier waves (private folder old-waves/ at the project root, not in Git): loaded into this local database once
// the storage emulator is up. Does nothing when the folder is not there. Adds nothing twice.
const oldWaves = join(site, "old-waves");
if (existsSync(join(oldWaves, "manifest.json"))) {
  const env = { ...process.env, DATABASE_URL: database, STORAGE_CONNECTION: storage };
  const run = script => spawnSync(process.execPath, [join(api, "scripts", script)], { env, stdio: "inherit" });
  const wait = setInterval(() => {
    fetch(`http://127.0.0.1:${STORAGE_PORT}/`).then(() => {
      clearInterval(wait);
      console.log("\n  Loading the earlier waves (old-waves/) for the researcher dashboard...");
      run("add-legacy.mjs");
      run("legacy-load.mjs");
      console.log("  Earlier waves ready.\n");
    }, () => {});
  }, 500);
}

// Sign-in codes are printed here instead of being emailed.
let seen = 0;
setInterval(() => {
  if (statSync(mailFile).size === seen) return;
  const text = readFileSync(mailFile, "utf8");
  for (const line of text.slice(seen).trim().split("\n")) {
    const { email, code } = JSON.parse(line);
    console.log(`\n  Sign-in code for ${email}:  ${code}`);
  }
  seen = statSync(mailFile).size;
}, 500);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2" };
createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path.startsWith("/api/")) {
    const forward = request({ port: API_PORT, path: req.url, method: req.method, headers: { ...req.headers, "x-forwarded-for": "127.0.0.1" } },
      answer => { res.writeHead(answer.statusCode, answer.headers); answer.pipe(res); });
    forward.on("error", () => { res.writeHead(503).end(); });
    req.pipe(forward);
    return;
  }
  // Only the website's own files: never api/, docs/ or .git.
  const file = normalize(join(site, path === "/" || /^\/researcher\/?$/.test(path) ? "index.html" : path));
  const allowed = file === join(site, "index.html") || ["css", "js", "fonts"].some(d => file.startsWith(join(site, d) + sep));
  if (!allowed || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
  let body = readFileSync(file);
  if (file === join(site, "js", "config.js")) body = body.toString().replace("const LIVE=false;", "const LIVE=true;");
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
}).listen(SITE_PORT, "localhost", () => console.log(`Starting... open http://localhost:${SITE_PORT} in a few seconds. Ctrl+C stops everything.`));

import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { randomInt, timingSafeEqual } from "node:crypto";
import { db } from "../db";
import { isTestStudent, mayEnter } from "../lib/access";
import { clientAddress, fail, isTechnion, readJson, str } from "../lib/http";
import { CODE_MAIL, Language, sendCode } from "../lib/mail";
import { forget, waitFor } from "../lib/ratelimit";
import { keyedHash } from "../lib/secrets";
import { clearedCookie, getSession, Role, startSession } from "../lib/session";

const MINUTES = 10;
const MAX_ATTEMPTS = 5;

const isResearcher = async (email: string) =>
  (await db().query("SELECT 1 FROM researchers WHERE email = $1", [email])).rowCount === 1;

function readWho(body: Record<string, unknown>): { email: string; role: Role } | null {
  const email = str(body.email).toLowerCase();
  const role: Role = body.role === "researcher" ? "researcher" : "student";
  // Students must use a Technion address. A researcher may use any address, but only one on the researchers list
  // gets a code (checked below), so this lets no one else in.
  const shapeOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  return email.length <= 100 && (role === "researcher" ? shapeOk : isTechnion(email) || (shapeOk && isTestStudent(email))) ? { email, role } : null;
}

app.http("auth-code", {
  route: "auth/code",
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
    const body = await readJson(request);
    if (!body) return fail(400, "badRequest");
    const who = readWho(body);
    if (!who) return fail(400, "errEmail");
    const language: Language = Object.hasOwn(CODE_MAIL, str(body.language)) ? (str(body.language) as Language) : "he";

    await db().query("DELETE FROM sign_in_codes WHERE expires_at < now()");
    await db().query("DELETE FROM sessions WHERE expires_at < now()");
    await db().query("DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'");

    // Per network is generous: many students share one campus address.
    for (const [key, limit, seconds, error] of [
      [`net:${clientAddress(request)}`, 100, 3600, "errBusy"],
      [`gap:${who.email}`, 1, 60, "errWait"],
      [`mail:${who.email}`, 5, 3600, "errTooMany"],
    ] as const) {
      const retryAfter = await waitFor(key, limit, seconds);
      if (retryAfter) return fail(429, error, { retryAfter });
    }

    if (!mayEnter(who.email)) return fail(403, "errNotOpen");
    // Same answer whether or not an address is on the researcher list.
    if (who.role === "researcher" && !(await isResearcher(who.email))) return { jsonBody: { ok: true } };

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await db().query(
      `INSERT INTO sign_in_codes (email, code_hash, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))
       ON CONFLICT (email) DO UPDATE SET code_hash = $2, expires_at = excluded.expires_at, attempts = 0, sent_at = now()`,
      [who.email, keyedHash(`code:${who.email}:${code}`), MINUTES],
    );
    try {
      await sendCode(who.email, code, language, context);
    } catch (error) {
      context.error("could not send the sign-in code", error);
      return fail(502, "errSend");
    }
    return { jsonBody: { ok: true } };
  },
});

app.http("auth-verify", {
  route: "auth/verify",
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const body = await readJson(request);
    if (!body) return fail(400, "badRequest");
    const who = readWho(body);
    const code = str(body.code);
    if (!who || !/^\d{6}$/.test(code)) return fail(400, "errCode");

    // Counting the attempt and reading the hash is one statement, so parallel guesses can't skip the limit.
    const { rows } = await db().query(
      `UPDATE sign_in_codes SET attempts = attempts + 1
       WHERE email = $1 AND expires_at > now() AND attempts < $2 RETURNING code_hash`,
      [who.email, MAX_ATTEMPTS],
    );
    if (!rows[0] || !timingSafeEqual(rows[0].code_hash, keyedHash(`code:${who.email}:${code}`))) return fail(400, "errCode");
    // Single use: only the request that removes the code gets a session.
    const used = await db().query("DELETE FROM sign_in_codes WHERE email = $1 AND code_hash = $2", [who.email, rows[0].code_hash]);
    if (used.rowCount !== 1) return fail(400, "errCode");
    if (!mayEnter(who.email)) return fail(400, "errCode");
    if (who.role === "researcher" && !(await isResearcher(who.email))) return fail(400, "errCode");
    // A used code lifts the one-a-minute wait, so signing out and back in works. The hourly limit stays.
    await forget(`gap:${who.email}`);

    const registered =
      who.role === "student" &&
      (await db().query("SELECT 1 FROM participants WHERE email = $1", [who.email])).rowCount === 1;
    return { jsonBody: { role: who.role, registered }, cookies: [await startSession(who.email, who.role)] };
  },
});

app.http("auth-signout", {
  route: "auth/signout",
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const session = await getSession(request);
    if (session) await db().query("DELETE FROM sessions WHERE token_hash = $1", [session.tokenHash]);
    return { jsonBody: { ok: true }, cookies: [clearedCookie()] };
  },
});

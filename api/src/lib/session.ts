import { Cookie, HttpRequest } from "@azure/functions";
import { randomBytes } from "node:crypto";
import { db } from "../db";
import { sha256 } from "./secrets";

export type Role = "student" | "researcher";
export type Session = { email: string; role: Role; tokenHash: Buffer };

// A cookie scripts can't read. (Static Web Apps overwrites the Authorization header, so no bearer tokens.)
const NAME = "aix_session";
const HOURS = 12;
const cookie = (value: string, maxAge?: number): Cookie => ({
  name: NAME, value, path: "/api", httpOnly: true, secure: true, sameSite: "Strict",
  ...(maxAge === undefined ? {} : { maxAge }),
});
export const clearedCookie = (): Cookie => cookie("", 0);

// No maxAge: closing the browser drops it (shared computers). The server also expires it.
export async function startSession(email: string, role: Role): Promise<Cookie> {
  const token = randomBytes(32).toString("base64url");
  await db().query(
    "INSERT INTO sessions (token_hash, email, role, expires_at) VALUES ($1, $2, $3, now() + make_interval(hours => $4))",
    [sha256(token), email, role, HOURS],
  );
  return cookie(token);
}

export async function getSession(request: HttpRequest): Promise<Session | null> {
  const token = new RegExp(`(?:^|;\\s*)${NAME}=([^;]+)`).exec(request.headers.get("cookie") ?? "")?.[1];
  if (!token) return null;
  // Researchers are re-checked against the allow-list every time, so removing one takes effect at once.
  const { rows } = await db().query(
    `SELECT email, role FROM sessions s WHERE token_hash = $1 AND expires_at > now()
       AND (role = 'student' OR EXISTS (SELECT 1 FROM researchers r WHERE r.email = s.email))`,
    [sha256(token)],
  );
  return rows[0] ? { ...rows[0], tokenHash: sha256(token) } : null;
}

import { createHash } from "node:crypto";
import { db } from "../db";
import { checkText, decodeText, Labels, Limits, Result } from "./transcript";

export const MAX_TEXT_BYTES = 25 * 1024 * 1024;
export const MAX_PDF_BYTES = 25 * 1024 * 1024;
// A conversation and its PDF travel in one request, and Azure refuses requests over 30 MB.
export const MAX_BOTH_BYTES = 28 * 1024 * 1024;

export type Rejection = { ok: false; key: string; params?: Record<string, number> };
export type Conversation = { ok: true; result: Result; fingerprint: Buffer };

const KEYS = { empty: "vEmpty", encoding: "vEnc", markers: "vMarkers", markersInline: "vMarkersInline", noText: "vNoText", turns: "vTurns" } as const;

export async function checkConversation(name: string, bytes: Buffer, limits: Limits, labels?: Labels): Promise<Conversation | Rejection> {
  if (!/\.txt$/i.test(name)) return { ok: false, key: "vNotTxt" };
  if (bytes.length > MAX_TEXT_BYTES) return { ok: false, key: "vTooBig", params: { mb: MAX_TEXT_BYTES / 1024 / 1024 } };
  const { text, problem } = decodeText(bytes);
  const result = checkText(text, problem, limits, labels);
  if (!result.ok) {
    return { ok: false, key: KEYS[result.reason!], params: { s: limits.minStudent, m: limits.minModel, fs: result.studentTurns, fm: result.modelTurns } };
  }
  // The same conversation by any student, ignoring spacing and line breaks.
  const fingerprint = createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest();
  const taken = await db().query("SELECT 1 FROM submissions WHERE text_sha256 = $1", [fingerprint]);
  return taken.rowCount ? { ok: false, key: "vDup" } : { ok: true, result, fingerprint };
}

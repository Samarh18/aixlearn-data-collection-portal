import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

// Both keys come from app settings (Key Vault on Azure). They are never in the repo.
function authSecret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be set (at least 32 characters)");
  return value;
}
function idKey(): Buffer {
  const key = Buffer.from(process.env.ID_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("ID_KEY must be 32 random bytes in base64");
  return key;
}

// The student's research code: "P_" + HMAC-SHA256 of the lowercase email, the same scheme as the earlier Qualtrics
// waves, so a returning student keeps the same code. The key is the old waves' key (64 hex characters).
function pseudonymKey(): Buffer {
  const hex = (process.env.PSEUDONYM_KEY ?? "").trim();
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("PSEUDONYM_KEY must be 64 hex characters");
  return Buffer.from(hex, "hex");
}
export const pseudonymCode = (email: string): string =>
  "P_" + createHmac("sha256", pseudonymKey()).update(email.trim().toLowerCase()).digest("hex");

// The short form used in file names: the first 8 characters of the code, longer only if two codes would clash.
export function shortCodes(codes: string[]): Map<string, string> {
  const sorted = [...new Set(codes)].sort();
  const common = (a: string, b: string) => { let i = 2; while (i < a.length && a[i] === b[i]) i++; return i - 2; };
  return new Map(sorted.map((code, i) => {
    const length = Math.max(8, (i > 0 ? common(sorted[i - 1], code) : 0) + 1, (i < sorted.length - 1 ? common(code, sorted[i + 1]) : 0) + 1);
    return [code, code.slice(0, 2 + length)];
  }));
}

// Keyed, so a copy of the database alone is not enough to guess a 6-digit code or an email.
export const keyedHash = (value: string): Buffer => createHmac("sha256", authSecret()).update(value).digest();
export const sha256 = (value: string): Buffer => createHash("sha256").update(value).digest();

// ID numbers: AES-256-GCM, bound to the participant so a value can't be moved to another row.
export function encryptId(idNumber: string, participantId: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", idKey(), iv);
  cipher.setAAD(Buffer.from(participantId));
  const body = Buffer.concat([cipher.update(idNumber, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
export function decryptId(stored: Buffer, participantId: string): string {
  const decipher = createDecipheriv("aes-256-gcm", idKey(), stored.subarray(0, 12));
  decipher.setAAD(Buffer.from(participantId));
  decipher.setAuthTag(stored.subarray(12, 28));
  return Buffer.concat([decipher.update(stored.subarray(28)), decipher.final()]).toString("utf8");
}

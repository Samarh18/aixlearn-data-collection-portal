import { HttpRequest, HttpResponseInit } from "@azure/functions";

export const fail = (status: number, error: string, extra: object = {}): HttpResponseInit => ({
  status,
  jsonBody: { error, ...extra },
});

// JSON only (a plain cross-site form can't send it), and small.
export async function readJson(request: HttpRequest, maxChars = 20_000): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const text = await request.text();
  if (text.length > maxChars) return null;
  try {
    const body: unknown = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export const isTechnion = (email: string): boolean => /^[^\s@]+@([a-z0-9-]+\.)*technion\.ac\.il$/.test(email);

// Behind Static Web Apps the list ends "visitor, Microsoft proxy" (checked on Azure, December 2026).
// Anything before those two was sent by the visitor and can be forged, so count from the end.
export const clientAddress = (request: HttpRequest): string => {
  const parts = (request.headers.get("x-forwarded-for") ?? "").split(",").map(p => p.trim());
  const entry = parts.at(-2) ?? parts[0];
  return /^(?:\[(.+)\]|([\d.]+))(?::\d+)?$/.exec(entry)?.slice(1).find(Boolean) ?? (entry || "unknown");
};

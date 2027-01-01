import { timingSafeEqual } from "node:crypto";
import { keyedHash } from "./secrets";

// The link in a reminder email. It works without signing in, so it carries the participant's number and a keyed
// signature of it: nobody can make a link for someone else, and no table of links is needed.
const sign = (id: string) => keyedHash(`unsubscribe:${id}`).toString("base64url");

export const unsubscribeUrl = (siteUrl: string, id: string) => `${siteUrl.replace(/\/+$/, "")}/api/unsubscribe?t=${id}.${sign(id)}`;

// The participant number, or null if the link was not made here.
export function readUnsubscribeToken(token: string): string | null {
  const [, id, signature] = /^(\d{1,18})\.([A-Za-z0-9_-]{43})$/.exec(token) ?? [];
  return id && timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id))) ? id : null;
}

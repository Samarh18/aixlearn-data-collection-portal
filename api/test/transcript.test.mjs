// The file checker, on made-up conversations only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const T = createRequire(import.meta.url)("../dist/lib/transcript.js");
const utf8 = s => new TextEncoder().encode(s);
// Build single-byte encodings by reading each byte back.
const encode = (text, encoding) => {
  const byte = new Map(Array.from({ length: 256 }, (_, b) => [new TextDecoder(encoding).decode(Uint8Array.of(b)), b]));
  return Uint8Array.from(text, c => byte.get(c));
};
const check = (body, limits) => T.checkFile(typeof body === "string" ? utf8(body) : body, limits);
const chat = (student, model) => `${student}: q one\n${model}: a one\n${student}: q two\n${model}: a two`;

test("accepted marker styles", () => {
  for (const body of [
    "BEGIN_LLM_TRANSCRIPT_1\n<<<USER_TURN>>>\nq\n<<<LLM_TURN>>>\na\n<<<USER_TURN>>>\nq2\nEND_LLM_TRANSCRIPT_1",
    chat("User", "AI"), chat("אני", "ChatGPT"), chat("أنا", "المساعد"), chat("المستخدم", "الذكاء الاصطناعي"),
    "###USER###\nq\n###LLM###\na\n###USER###\nq2", "You said:\nq\nChatGPT said:\na\nYou said:\nq2",
    chat("**User**", "**ChatGPT**"), chat("**User:**", "__AI__"), chat("[User]", "[AI]"), "**You** said:\nq\n**ChatGPT** said:\na\n**You** said:\nq2",
  ]) assert.equal(check(body).reason, null, body);
});

test("wrapper lines are removed from the turns", () => {
  const r = check("BEGIN_LLM_TRANSCRIPT_1\n<<<USER_TURN>>>\nq\n<<<LLM_TURN>>>\na\nEND_LLM_TRANSCRIPT_1\n<<<USER_TURN>>>\nq2");
  assert.deepEqual(r.turns, [["student", "q"], ["model", "a"], ["student", "q2"]]);
});

test("one message with text is enough; researchers can ask for more", () => {
  assert.equal(check("User: q").reason, null);
  assert.equal(check("AI: a").reason, null);
  assert.equal(check("User: q\nAI:").reason, null);
  assert.equal(check("User:\nAI:").reason, "noText");
  const two = { minStudent: 2, minModel: 1 };
  assert.equal(check("User: q\nAI: a\nUser: q2", two).reason, null);
  assert.equal(check("User: q\nAI:\nUser: q2", two).reason, "turns", "an empty reply does not count");
  assert.equal(check(chat("User", "AI"), { minStudent: 3, minModel: 1 }).reason, "turns");
});

test("markers in the middle of a line get their own message", () => {
  const r = check("Pplm lam kmwe AI:ksnfnew user: snkfnkf chatGPT:nrrjkn me: klelieli");
  assert.equal(r.reason, "markersInline");
  assert.equal(check("User: hi\nAI: hello\nUser: more\nAI: ok").reason, null);
  assert.equal(check("I asked about Bayes and it explained.").reason, "markers");
});

test("files without speaker markers", () => {
  assert.equal(check("Topic: Bayes\nDate: today\nsome notes").reason, "markers");
  assert.equal(check("I asked about Bayes and it explained.").reason, "markers");
});

test("empty files", () => {
  assert.equal(check(new Uint8Array()).reason, "empty");
  assert.equal(check("  \n \n").reason, "empty");
});

test("encodings: Hebrew windows-1255 is read, garbled text is refused", () => {
  const hebrew = "אני: איך פותרים את השאלה?\nמודל: נתחיל מהמשוואה\nאני: תודה רבה לך";
  assert.equal(check(encode(hebrew, "windows-1255")).reason, null);
  assert.equal(check(encode("User: ما هو الحل لهذا السؤال\nAI: نبدأ بالمعادلة\nUser: شكرا", "windows-1256")).reason, "encoding");
  assert.equal(check(encode("User: café\nAI: très bien, à côté\nUser: déjà", "windows-1252")).reason, "encoding");
  // Hebrew that was opened with the wrong encoding and saved again.
  const damaged = new TextDecoder("windows-1252").decode(utf8(hebrew));
  assert.equal(check(`User: ${damaged}\nAI: ok\nUser: ok`).reason, "encoding");
  assert.equal(check(Uint8Array.of(0, 1, 2, 3, 80, 75, 3, 4, 0, 0)).reason, "encoding");
});

test("ordinary maths and symbols are not mistaken for garbled text", () => {
  assert.equal(check("User: 3×4÷2 ≈ ? ✓ — “yes” 😀\nAI: ∑ x² ± √2 → ∞\nUser: ok").reason, null);
});

test("counts and warnings", () => {
  const r = check("User: one two three\nAI: four five\nAI: six\nUser: seven AI: eight");
  assert.deepEqual([r.studentTurns, r.modelTurns, r.studentWords, r.modelWords], [2, 2, 6, 3]);
  assert.ok(r.warnings.includes("turns do not alternate"));
  assert.ok(r.warnings.some(w => w.includes("mid-line")));
});

test("every example shown to students passes the default rules", async () => {
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const ctx = { T: {} };
  vm.createContext(ctx);
  for (const lang of ["he", "ar", "en"]) {
    vm.runInContext(readFileSync(new URL(`../../js/i18n/${lang}.js`, import.meta.url), "utf8"), ctx);
    for (const [title, body] of ctx.T[lang].examples) assert.equal(check(body).reason, null, `${lang}: ${title}`);
  }
});

test("bold labels split cleanly, and bold words are not labels", () => {
  assert.deepEqual(check("**User**: q\n**AI**: a\n**User**: q2").turns, [["student", "q"], ["model", "a"], ["student", "q2"]]);
  assert.equal(check("**Topic**: Bayes\n**Date**: today\nI * 2: notes").reason, "markers");
});

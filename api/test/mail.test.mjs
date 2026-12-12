// The sign-in email, in every language. Nothing is sent.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const { CODE_MAIL } = createRequire(import.meta.url)("../dist/lib/mail.js");

test("every language has a subject, plain text and a styled page with the code", () => {
  for (const language of ["he", "ar", "en"]) {
    const mail = CODE_MAIL[language];
    const html = mail.html("123456");
    assert.ok(mail.subject.includes("AIxLearn"));
    assert.ok(mail.body("123456").includes("123456"));
    assert.ok(html.includes(">123456</div>"), language);
    assert.match(html, new RegExp(`<html lang="${language}" dir="${language === "en" ? "ltr" : "rtl"}">`));
    assert.match(html, /<div dir="ltr"[^>]*>123456<\/div>/, "the digits always read left to right");
    assert.equal(/https?:|<img|<script|<a /i.test(html), false, "no links, images or scripts");
  }
});

test("the code is the only thing that changes between two emails", () => {
  const a = CODE_MAIL.en.html("111111"), b = CODE_MAIL.en.html("222222");
  assert.equal(a.replaceAll("111111", "x"), b.replaceAll("222222", "x"));
});

// CSV downloads: text a spreadsheet would run as a formula is neutralised, everything else is untouched.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const { csvText } = createRequire(import.meta.url)("../dist/lib/exports.js");

test("formula-looking text gets an apostrophe; numbers, plain text and quotes do not", () => {
  const out = csvText([["=1+1", "+cmd", "-2", "@SUM(A1)", "-3.5", "hello", 'say "hi"', 7, null]]);
  assert.equal(out, `'=1+1,'+cmd,-2,'@SUM(A1),-3.5,hello,"say ""hi""",7,\r\n`);
});

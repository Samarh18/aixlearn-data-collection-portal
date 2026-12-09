import assert from "node:assert/strict";
import { test } from "node:test";
import secrets from "../dist/lib/secrets.js";

test("the code matches what the earlier waves' scheme gives (reference made with Python's hmac)", () => {
  process.env.PSEUDONYM_KEY = "00".repeat(32) + "\n";
  assert.equal(secrets.pseudonymCode("  Test.Person@Technion.ac.il "), "P_45ec8dacd82420d3ebec90276540a1b6821a31dfaa53bf7da297d68dc8d24b06");
});

test("a missing or malformed key stops the server instead of making wrong codes", () => {
  for (const bad of ["", "abc", "zz".repeat(32)]) {
    process.env.PSEUDONYM_KEY = bad;
    assert.throws(() => secrets.pseudonymCode("a@technion.ac.il"), /PSEUDONYM_KEY/);
  }
});

test("short codes are 8 characters, longer only when two codes would clash", () => {
  const a = "P_" + "a".repeat(64), b = "P_" + "b".repeat(64);
  const same = "P_" + "c".repeat(10) + "1".repeat(54), other = "P_" + "c".repeat(10) + "2".repeat(54);
  const map = secrets.shortCodes([a, b, same, other]);
  assert.equal(map.get(a), "P_aaaaaaaa");
  assert.equal(map.get(b), "P_bbbbbbbb");
  assert.equal(map.get(same), "P_cccccccccc1");
  assert.equal(map.get(other), "P_cccccccccc2");
});

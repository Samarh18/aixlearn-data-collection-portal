import assert from "node:assert/strict";
import { test } from "node:test";
import access from "../dist/lib/access.js";
import http from "../dist/lib/http.js";

const withEnv = (env, run) => {
  const before = { ...process.env };
  Object.assign(process.env, env);
  try { run(); } finally { process.env = before; }
};

test("only listed addresses may sign in", () => {
  withEnv({ ALLOWED_EMAILS: "one.test@technion.ac.il, Two.Test@technion.ac.il" }, () => {
    assert.equal(access.mayEnter("two.test@technion.ac.il"), true);
    assert.equal(access.mayEnter("other.test@technion.ac.il"), false);
    assert.equal(access.mayEnter("two.test+test3@technion.ac.il"), true);
    assert.equal(access.mayEnter("other.test+test3@technion.ac.il"), false);
  });
});

test("a missing list closes the site on Azure and not on a developer's machine", () => {
  withEnv({ ALLOWED_EMAILS: "", WEBSITE_SITE_NAME: "some-app" }, () => assert.equal(access.mayEnter("one.test@technion.ac.il"), false));
  withEnv({ ALLOWED_EMAILS: "", WEBSITE_SITE_NAME: "" }, () => assert.equal(access.mayEnter("one.test@technion.ac.il"), true));
  withEnv({ ALLOWED_EMAILS: "*", WEBSITE_SITE_NAME: "some-app" }, () => assert.equal(access.mayEnter("one.test@technion.ac.il"), true));
});

test("the visitor address ignores what the visitor claims", () => {
  const from = value => http.clientAddress({ headers: new Headers(value ? { "x-forwarded-for": value } : {}) });
  assert.equal(from("203.0.113.7, 198.51.100.4:33798, 192.0.2.1:39086"), "198.51.100.4");
  assert.equal(from("198.51.100.4:33814, 192.0.2.1:63830"), "198.51.100.4");
  assert.equal(from("[2001:db8::1]:443, 192.0.2.1:1"), "2001:db8::1");
  assert.equal(from("198.51.100.4"), "198.51.100.4");
  assert.equal(from(""), "unknown");
});

test("test students: only the listed non-Technion addresses", () => {
  withEnv({ TEST_STUDENT_EMAILS: "tester@example.com" }, () => {
    assert.equal(access.isTestStudent("tester@example.com"), true);
    assert.equal(access.isTestStudent("other@example.com"), false);
  });
  withEnv({ TEST_STUDENT_EMAILS: "" }, () => assert.equal(access.isTestStudent("tester@example.com"), false));
});

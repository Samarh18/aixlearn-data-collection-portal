// The switch that keeps reminders off until launch. Nothing is sent.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const { mayRemind, reminderMode } = createRequire(import.meta.url)("../dist/lib/access.js");

test("reminders are off unless switched on, and a list of addresses limits them to those", () => {
  const before = process.env.REMINDERS;
  const at = value => {
    if (value === undefined) delete process.env.REMINDERS; else process.env.REMINDERS = value;
    return [reminderMode(), mayRemind("a@technion.ac.il"), mayRemind("b@technion.ac.il")];
  };
  for (const value of [undefined, "", "off", "true"]) assert.deepEqual(at(value), ["off", false, false], String(value));
  assert.deepEqual(at("on"), ["on", true, true]);
  assert.deepEqual(at(" A@technion.ac.il "), ["test", true, false]);
  assert.deepEqual(at("a@technion.ac.il, b@technion.ac.il"), ["test", true, true]);
  if (before === undefined) delete process.env.REMINDERS; else process.env.REMINDERS = before;
});

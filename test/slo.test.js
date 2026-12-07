import test from "node:test";
import assert from "node:assert/strict";
import { errorBudget, formatMinutes, NINES, readinessScore } from "../lib/slo.js";

test("99.9% over 30 days is 43.2 minutes", () => {
  const r = errorBudget(99.9, 30, 0);
  assert.equal(Math.round(r.budgetMinutes * 10) / 10, 43.2);
  assert.equal(r.status, "healthy");
});

test("burn rate and exhaustion", () => {
  assert.equal(errorBudget(99.9, 30, 30, 10).status, "burning");
  assert.equal(errorBudget(99.9, 30, 60, 30).status, "exhausted");
});

test("formatting and nines table", () => {
  assert.equal(formatMinutes(43.2), "43 min 12 s");
  assert.equal(formatMinutes(90), "1 h 30 min");
  assert.equal(NINES.length, 5);
  assert.throws(() => errorBudget(100), /between 0 and 100/);
});

test("readiness score", () => {
  const r = readinessScore({ uptime: true, rollback: true });
  assert.equal(r.done, 2);
  assert.equal(r.total, 15);
});

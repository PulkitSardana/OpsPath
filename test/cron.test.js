import test from "node:test";
import assert from "node:assert/strict";
import { describeCron, lintCron, nextRuns, parseCron } from "../lib/cron.js";

test("parses lists, ranges, steps and names", () => {
  const c = parseCron("*/15 9-17 * JAN,JUL MON-FRI");
  assert.deepEqual(c.minute.values, [0, 15, 30, 45]);
  assert.deepEqual(c.hour.values, [9, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.deepEqual(c.month.values, [1, 7]);
  assert.deepEqual(c.dow.values, [1, 2, 3, 4, 5]);
});

test("macros and 7 as Sunday", () => {
  assert.equal(parseCron("@daily").expression, "0 0 * * *");
  assert.deepEqual(parseCron("0 0 * * 7").dow.values, [0]);
});

test("describes common schedules", () => {
  assert.equal(describeCron("*/5 * * * *"), "Every 5 minutes (UTC)");
  assert.equal(describeCron("30 9 * * 1-5"), "At 09:30, Monday to Friday (UTC)");
  assert.equal(describeCron("0 * * * *"), "Every hour, on the hour (UTC)");
  assert.match(describeCron("0 3 1 * *"), /day 1 of the month/);
  assert.equal(describeCron("*/15 9-17 * * MON-FRI"), "Every 15 minutes from 09:00 to 17:45, Monday to Friday (UTC)");
});

test("next runs are correct in UTC", () => {
  const from = new Date(Date.UTC(2026, 11, 7, 10, 2));
  const runs = nextRuns("0 */6 * * *", 3, from).map((d) => d.toISOString());
  assert.deepEqual(runs, ["2026-12-07T12:00:00.000Z", "2026-12-07T18:00:00.000Z", "2026-12-08T00:00:00.000Z"]);
});

test("day-of-month OR day-of-week semantics", () => {
  const from = new Date(Date.UTC(2026, 0, 1, 0, 0)); // Thursday
  const runs = nextRuns("0 12 15 * MON", 2, from).map((d) => d.toISOString().slice(0, 10));
  assert.deepEqual(runs, ["2026-01-05", "2026-01-12"]);
});

test("readable errors", () => {
  assert.throws(() => parseCron("* * *"), /5 fields/);
  assert.throws(() => parseCron("61 * * * *"), /between 0 and 59/);
  assert.throws(() => parseCron("*/0 * * * *"), /positive/);
});

test("lint warns about every-minute and day 31", () => {
  assert.ok(lintCron("* * * * *").some((n) => n.message.includes("every minute")));
  assert.ok(lintCron("0 0 31 * *").some((n) => n.message.includes("29 to 31")));
});

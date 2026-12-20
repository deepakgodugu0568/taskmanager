const assert = require("node:assert/strict");
const test = require("node:test");
const { getReminderWindow } = require("../utils/reminderScheduler");

test("due reminder window covers the one-hour-before mark and short scheduler delays", () => {
  const now = new Date("2026-12-14T10:00:00.000Z");
  const { start, end } = getReminderWindow(now);

  assert.equal(start.toISOString(), "2026-12-14T10:58:00.000Z");
  assert.equal(end.toISOString(), "2026-12-14T11:01:00.000Z");
  assert.ok(start < new Date("2026-12-14T11:00:00.000Z"));
  assert.ok(end > new Date("2026-12-14T11:00:00.000Z"));
});

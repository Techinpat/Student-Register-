import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDashboardApplicationDate } from "./dashboardDate";

test("formats the dashboard API date field", () => {
  const date = "2026-06-15T09:30:00.000Z";
  assert.equal(
    formatDashboardApplicationDate({ date }),
    new Date(date).toLocaleDateString("th-TH"),
  );
});

test("uses the Apps Script registration createdAt ISO timestamp", () => {
  const createdAt = "2026-06-15T09:30:00.000Z";
  assert.equal(
    formatDashboardApplicationDate({ createdAt }),
    new Date(createdAt).toLocaleDateString("th-TH"),
  );
});

test("tries createdAt when date is invalid and returns a placeholder for invalid or missing dates", () => {
  const createdAt = "2026-06-15T09:30:00.000Z";
  assert.equal(
    formatDashboardApplicationDate({ date: "not-a-date", createdAt }),
    new Date(createdAt).toLocaleDateString("th-TH"),
  );
  assert.equal(formatDashboardApplicationDate({ date: "not-a-date" }), "-");
  assert.equal(formatDashboardApplicationDate({}), "-");
});

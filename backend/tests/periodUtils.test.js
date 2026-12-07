const test = require("node:test");
const assert = require("node:assert");

const { detectPeriod, getEthiopianToday } = require("../src/ai/period.utils");

// A fixed reference time: 2026-12-07 10:00 Ethiopian time (07:00 UTC).
const NOW = new Date("2026-12-07T07:00:00.000Z");

test("getEthiopianToday returns the Ethiopian calendar date", () => {
  assert.strictEqual(getEthiopianToday(NOW), "2026-12-07");
});

test("this month is detected", () => {
  const period = detectPeriod("show me sales this month", NOW);
  assert.strictEqual(period.label, "This month");
  assert.strictEqual(period.startDate, "2026-12-01");
  assert.strictEqual(period.endDate, "2026-12-07");
});

test("monthly questions map to this month", () => {
  const period = detectPeriod("monthly sales", NOW);
  assert.strictEqual(period.label, "This month");
  assert.strictEqual(period.startDate, "2026-12-01");
});

test("last month covers the whole previous calendar month", () => {
  const period = detectPeriod("what were my expenses last month", NOW);
  assert.strictEqual(period.label, "Last month");
  assert.strictEqual(period.startDate, "2026-11-01");
  assert.strictEqual(period.endDate, "2026-11-30");
});

test("last 3 months starts at the beginning of the third month back", () => {
  const period = detectPeriod("profit for the last 3 months", NOW);
  assert.strictEqual(period.label, "Last 3 months");
  assert.strictEqual(period.startDate, "2026-10-01");
  assert.strictEqual(period.endDate, "2026-12-07");
});

test("past 6 months starts six months back", () => {
  const period = detectPeriod("past 6 months performance", NOW);
  assert.strictEqual(period.label, "Last 6 months");
  assert.strictEqual(period.startDate, "2026-07-01");
});

test("a named month with a year is detected", () => {
  const period = detectPeriod("sales in January 2025", NOW);
  assert.strictEqual(period.label, "January 2025");
  assert.strictEqual(period.startDate, "2025-01-01");
  assert.strictEqual(period.endDate, "2025-01-31");
});

test("a future named month resolves to last year", () => {
  // December is the current month; November is in the past.
  const period = detectPeriod("what about sales in August", NOW);
  // August 2026 has passed, so the year stays 2026.
  assert.strictEqual(period.startDate, "2026-08-01");
  assert.strictEqual(period.endDate, "2026-08-31");
});

test("the word may is not mistaken for the month May", () => {
  const period = detectPeriod("how much money may I make", NOW);
  assert.strictEqual(period, null);
});

test("last quarter spans the previous calendar quarter", () => {
  const period = detectPeriod("last quarter sales", NOW);
  assert.strictEqual(period.label, "Q3 2026");
  assert.strictEqual(period.startDate, "2026-07-01");
  assert.strictEqual(period.endDate, "2026-09-30");
});

test("this quarter is detected", () => {
  const period = detectPeriod("sales this quarter", NOW);
  assert.strictEqual(period.label, "Q4 2026");
  assert.strictEqual(period.startDate, "2026-10-01");
  assert.strictEqual(period.endDate, "2026-12-07");
});

test("q1 2024 is detected", () => {
  const period = detectPeriod("profit in q1 2024", NOW);
  assert.strictEqual(period.label, "Q1 2024");
  assert.strictEqual(period.startDate, "2024-01-01");
  assert.strictEqual(period.endDate, "2024-03-31");
});

test("this year and last year are detected", () => {
  const thisYear = detectPeriod("sales this year", NOW);
  assert.strictEqual(thisYear.label, "2026");
  assert.strictEqual(thisYear.startDate, "2026-01-01");
  assert.strictEqual(thisYear.endDate, "2026-12-07");

  const lastYear = detectPeriod("how did last year go", NOW);
  assert.strictEqual(lastYear.startDate, "2025-01-01");
  assert.strictEqual(lastYear.endDate, "2025-12-31");
});

test("a contextual year is detected", () => {
  const period = detectPeriod("show me sales in 2024", NOW);
  assert.strictEqual(period.label, "2024");
  assert.strictEqual(period.startDate, "2024-01-01");
  assert.strictEqual(period.endDate, "2024-12-31");
});

test("existing day and week periods still work", () => {
  assert.strictEqual(detectPeriod("sales today", NOW).label, "Today");
  assert.strictEqual(detectPeriod("yesterday", NOW).label, "Yesterday");
  assert.strictEqual(detectPeriod("last 7 days", NOW).startDate, "2026-12-01");
  assert.strictEqual(detectPeriod("this week", NOW).label, "This week");
  assert.strictEqual(detectPeriod("last week", NOW).label, "Last week");
});

test("messages without a period return null", () => {
  assert.strictEqual(detectPeriod("hello there", NOW), null);
  assert.strictEqual(detectPeriod("show me my inventory", NOW), null);
});

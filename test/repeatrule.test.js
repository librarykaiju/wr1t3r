import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRule, ruleText, ruleLabel, ruleDays, firstDay, repeatChoices, rrule, fromRrule } from "../src/repeatrule.js";

const take = (gen, n) => { const out = []; for (const d of gen) { out.push(d); if (out.length >= n) break; } return out; };

test("rules read from words, and write back the same", () => {
	for (const t of ["daily", "weekly", "monthly", "yearly", "every 3 days", "every weekday", "every 2 weeks", "every week on Monday and Thursday", "every 2 weeks on Monday, Wednesday and Friday", "every month on the second Tuesday", "every month on the last Friday", "every 2 years"]) {
		assert.equal(ruleText(parseRule(t)), t, t);
	}
	assert.equal(ruleText(parseRule("Every other week on tue, thurs")), "every 2 weeks on Tuesday and Thursday");
	assert.equal(ruleText(parseRule("every month on the 2nd wed")), "every month on the second Wednesday");
	assert.equal(ruleText(parseRule("every day")), "daily");
	assert.equal(ruleText(parseRule("weekdays")), "every weekday");
	for (const bad of ["", "sometimes", "every week on Funday", "every month on the fifth Monday", "every 0 days", "every year on the first Monday"]) assert.equal(parseRule(bad), null, bad);
});

test("labels for people", () => {
	assert.equal(ruleLabel(parseRule("weekly")), "Every week");
	assert.equal(ruleLabel(parseRule("every 2 weeks on Monday"), { times: 5 }), "Every 2 weeks on Monday, 5 times");
	assert.match(ruleLabel(parseRule("daily"), { until: "2027-06-30" }), /^Every day, until /);
});

test("the days a rule falls on", () => {
	assert.deepEqual(take(ruleDays(parseRule("every 3 days"), "2026-12-30"), 3), ["2026-12-30", "2027-01-02", "2027-01-05"]);
	// Starting on a Wednesday: that week's Friday, then every other week's Mon and Fri.
	assert.deepEqual(take(ruleDays(parseRule("every 2 weeks on Monday and Friday"), "2026-12-02"), 4), ["2026-12-04", "2026-12-14", "2026-12-18", "2026-12-28"]);
	assert.deepEqual(take(ruleDays(parseRule("every weekday"), "2026-12-04"), 3), ["2026-12-04", "2026-12-07", "2026-12-08"]);
	assert.deepEqual(take(ruleDays(parseRule("every month on the second Tuesday"), "2026-12-08"), 3), ["2026-12-08", "2027-01-12", "2027-02-09"]);
	assert.deepEqual(take(ruleDays(parseRule("every month on the last Friday"), "2026-12-25"), 3), ["2026-12-25", "2027-01-29", "2027-02-26"]);
	assert.deepEqual(take(ruleDays(parseRule("monthly"), "2027-01-31"), 3), ["2027-01-31", "2027-02-28", "2027-03-31"]);
	assert.deepEqual(take(ruleDays(parseRule("every 2 years"), "2024-02-29"), 2), ["2024-02-29", "2026-02-28"]);
	// Jumping ahead lands on the same days as walking there.
	const r = parseRule("every 2 weeks on Tuesday");
	const walked = take(ruleDays(r, "2020-01-07"), 400).filter((d) => d >= "2026-06-01").slice(0, 3);
	assert.deepEqual(take(ruleDays(r, "2020-01-07", "2026-06-01"), 400).filter((d) => d >= "2026-06-01").slice(0, 3), walked);
});

test("a start moves to the first day the rule falls on", () => {
	assert.equal(firstDay(parseRule("every week on Monday"), "2026-12-04"), "2026-12-07");
	assert.equal(firstDay(parseRule("every month on the first Tuesday"), "2026-12-04"), "2027-01-05");
	assert.equal(firstDay(parseRule("daily"), "2026-12-04"), "2026-12-04");
});

test("the form's choices follow the start day", () => {
	const c = repeatChoices("2026-12-29"); // the fifth Tuesday is the last
	assert.deepEqual(c.map((x) => x.value), ["daily", "weekdays", "weekly", "monthly", "monthly-last", "yearly"]);
	assert.equal(c.find((x) => x.value === "weekly").label, "Every week on Tuesday");
	assert.equal(c.find((x) => x.value === "monthly").label, "Every month on the 29th");
	assert.equal(c.find((x) => x.value === "monthly-last").label, "Every month on the last Tuesday");
	assert.deepEqual(repeatChoices("2026-12-08").map((x) => x.value), ["daily", "weekdays", "weekly", "monthly", "monthly-nth", "yearly"]);
});

test("RRULEs out and back", () => {
	assert.equal(rrule(parseRule("every 2 weeks on Friday and Monday"), { until: "2027-03-01" }), "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;UNTIL=20270301");
	assert.equal(rrule(parseRule("every month on the last Friday"), { times: 6 }), "RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=6");
	assert.match(rrule(parseRule("daily"), { until: "2027-03-01", allDay: false }), /^RRULE:FREQ=DAILY;UNTIL=2027030\dT\d{6}Z$/);
	const p = (s) => ({ interval: 1, byday: [], other: [], monthday: "", month: "", ...s });
	assert.equal(ruleText(fromRrule(p({ freq: "daily", byday: ["MO", "TU", "WE", "TH", "FR"] }), "2026-12-04")), "every weekday");
	assert.equal(ruleText(fromRrule(p({ freq: "yearly", other: ["BYMONTH", "BYMONTHDAY"], month: "12", monthday: "4" }), "2026-12-04")), "yearly");
	assert.equal(fromRrule(p({ freq: "monthly", other: ["BYSETPOS"], byday: ["MO", "TU"] }), "2026-12-04"), null);
});

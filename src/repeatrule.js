// How a calendar event repeats, written in plain words in the event's note
// (src/notecal.js) and turned into an iCalendar RRULE for Google and Nextcloud.
//
//   repeat: daily                              every day
//   repeat: every 3 days
//   repeat: every weekday                      Monday to Friday
//   repeat: weekly                             on the start's weekday
//   repeat: every 2 weeks on Monday and Thursday
//   repeat: monthly                            on the start's day of the month
//   repeat: every month on the second Tuesday  (first ... fourth, or last)
//   repeat: yearly
//   until: 2027-06-30                          optional: the last day it can fall on
//   times: 10                                  optional: how many times in all
//
// A rule is { freq: "daily"|"weekly"|"monthly"|"yearly", interval, days,
// nth, weekday }: days are the weekdays of a weekly rule (0 Sunday ... 6
// Saturday, empty for the start's own), nth (1-4, or -1 for the last) and
// weekday the "second Tuesday" of a monthly one.

export const FREQS = ["daily", "weekly", "monthly", "yearly"];
const UNITS = { daily: "day", weekly: "week", monthly: "month", yearly: "year" };
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ICAL_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const ORDINALS = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, last: -1 };
const ORDINAL_WORDS = { 1: "first", 2: "second", 3: "third", 4: "fourth", "-1": "last" };
const WEEKDAYS = [1, 2, 3, 4, 5];

const pad = (n) => String(n).padStart(2, "0");
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Days as UTC midnights, so daylight saving never moves one.
const toDate = (key) => new Date(key + "T00:00:00Z");
const toKey = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const plusDays = (key, n) => { const d = toDate(key); d.setUTCDate(d.getUTCDate() + n); return toKey(d); };
const weekdayOf = (key) => toDate(key).getUTCDay();
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const dayNumber = (word) => {
	const w = word.toLowerCase();
	if (w.length < 2) return -1;
	return WEEKDAY_NAMES.findIndex((n) => n.toLowerCase().startsWith(w.slice(0, 3)) && n.toLowerCase().startsWith(w.replace(/s$/, "")));
};

// The rule in a note's `repeat:` value, or null if it isn't one.
export function parseRule(text) {
	const t = String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
	if (!t) return null;
	if (FREQS.includes(t)) return { freq: t, interval: 1, days: [], nth: 0, weekday: 0 };
	if (/^(every )?weekdays?$/.test(t)) return { freq: "weekly", interval: 1, days: [...WEEKDAYS], nth: 0, weekday: 0 };
	const m = /^every (?:(other|\d+) )?(day|week|month|year)s?(?: on (.+))?$/.exec(t);
	if (!m) return null;
	const interval = m[1] === "other" ? 2 : m[1] ? Number(m[1]) : 1;
	if (!(interval >= 1 && interval <= 999)) return null;
	const freq = FREQS.find((f) => UNITS[f] === m[2]);
	const rule = { freq, interval, days: [], nth: 0, weekday: 0 };
	if (!m[3]) return rule;
	if (freq === "weekly") {
		const words = m[3].split(/,\s*|\s+and\s+|\s+/).filter(Boolean);
		const days = words.map(dayNumber);
		if (!days.length || days.includes(-1)) return null;
		rule.days = [...new Set(days)].sort((a, b) => a - b);
		return rule;
	}
	if (freq === "monthly") {
		const n = /^(?:the )?(first|second|third|fourth|last|1st|2nd|3rd|4th) (\w+)$/.exec(m[3]);
		const wd = n ? dayNumber(n[2]) : -1;
		if (!n || wd < 0) return null;
		rule.nth = ORDINALS[n[1]];
		rule.weekday = wd;
		return rule;
	}
	return null;
}

const list = (words) => (words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words[words.length - 1]);
const isWeekdays = (r) => r.freq === "weekly" && r.interval === 1 && r.days.length === 5 && WEEKDAYS.every((d) => r.days.includes(d));

// The rule as a note's `repeat:` value: the single words daily, weekly,
// monthly and yearly when that's all it is, else "every ...".
export function ruleText(r) {
	if (!r) return "";
	if (r.interval === 1 && !r.days.length && !r.nth) return r.freq;
	return wordsFor(r);
}

function wordsFor(r) {
	if (isWeekdays(r)) return "every weekday";
	let s = `every ${r.interval > 1 ? r.interval + " " : ""}${UNITS[r.freq]}${r.interval > 1 ? "s" : ""}`;
	if (r.freq === "weekly" && r.days.length) s += " on " + list([...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAY_NAMES[d]));
	if (r.freq === "monthly" && r.nth) s += ` on the ${ORDINAL_WORDS[r.nth]} ${WEEKDAY_NAMES[r.weekday]}`;
	return s;
}

// What the app says about the rule: "Every 2 weeks on Monday, until Jun 30".
export function ruleLabel(r, { until = "", times = 0 } = {}) {
	if (!r) return "";
	const s = wordsFor(r);
	let out = s[0].toUpperCase() + s.slice(1);
	if (until) out += ", until " + new Date(until + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
	if (times) out += `, ${times} time${times === 1 ? "" : "s"}`;
	return out;
}

// The nth (1-4, or -1 for the last) weekday of a month (0-based, may run
// past 11), as a day key.
function nthWeekday(year, month, nth, weekday) {
	if (nth > 0) {
		const first = new Date(Date.UTC(year, month, 1));
		const d = 1 + ((weekday - first.getUTCDay() + 7) % 7) + 7 * (nth - 1);
		return toKey(new Date(Date.UTC(year, month, d)));
	}
	const last = new Date(Date.UTC(year, month + 1, 0));
	return toKey(new Date(Date.UTC(year, month + 1, -((last.getUTCDay() - weekday + 7) % 7))));
}

// The same day of the month `months` on, the 31st becoming a shorter
// month's last day.
function monthsOn(key, months) {
	const d = toDate(key);
	const y = d.getUTCFullYear(), m = d.getUTCMonth() + months;
	const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
	return toKey(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))));
}

// The days the rule falls on from `first` (the event's first day), in order,
// for ever (the caller stops). `near`, a day key, lets daily and weekly rules
// start close to it instead of from the first day; leave it out when
// counting.
export function* ruleDays(r, first, near = "") {
	if (r.freq === "daily") {
		let k = near > first ? Math.max(0, Math.floor(daysBetween(first, near) / r.interval) - 1) : 0;
		for (;; k++) yield plusDays(first, k * r.interval);
	}
	if (r.freq === "weekly") {
		const days = (r.days.length ? r.days : [weekdayOf(first)]).map((d) => (d + 6) % 7).sort((a, b) => a - b); // Monday first
		const monday = plusDays(first, -((weekdayOf(first) + 6) % 7));
		let w = near > first ? Math.max(0, Math.floor(daysBetween(monday, near) / 7 / r.interval) - 1) : 0;
		for (;; w++) {
			const base = plusDays(monday, w * 7 * r.interval);
			for (const d of days) { const key = plusDays(base, d); if (key >= first) yield key; }
		}
	}
	const d = toDate(first);
	for (let k = 0; ; k++) {
		if (r.freq === "monthly" && r.nth) {
			const key = nthWeekday(d.getUTCFullYear(), d.getUTCMonth() + k * r.interval, r.nth, r.weekday);
			if (key >= first) yield key;
		} else yield monthsOn(first, (r.freq === "yearly" ? 12 : 1) * k * r.interval);
	}
}

// The first day on or after `day` that the rule can start on: a weekly
// rule's next chosen weekday, a monthly one's next "second Tuesday".
export function firstDay(r, day) {
	if (!r || !DATE.test(day)) return day;
	if (r.freq === "weekly" && r.days.length) { let d = day; while (!r.days.includes(weekdayOf(d))) d = plusDays(d, 1); return d; }
	if (r.freq === "monthly" && r.nth) {
		const d = toDate(day);
		const here = nthWeekday(d.getUTCFullYear(), d.getUTCMonth(), r.nth, r.weekday);
		return here >= day ? here : nthWeekday(d.getUTCFullYear(), d.getUTCMonth() + 1, r.nth, r.weekday);
	}
	return day;
}

// The ways the add-event form offers to repeat from a start day, in order:
// [{ value, label, rule }]. Like a paper planner's: same weekday, same day of
// the month, or the "second Tuesday".
export function repeatChoices(day) {
	if (!DATE.test(day)) return [];
	const d = toDate(day), wd = d.getUTCDay(), date = d.getUTCDate();
	const name = WEEKDAY_NAMES[wd];
	const nth = Math.ceil(date / 7);
	const lastWeek = date + 7 > new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
	const r = (freq, extra = {}) => ({ freq, interval: 1, days: [], nth: 0, weekday: 0, ...extra });
	const out = [
		{ value: "daily", label: "Every day", rule: r("daily") },
		{ value: "weekdays", label: "Every weekday (Mon to Fri)", rule: r("weekly", { days: [...WEEKDAYS] }) },
		{ value: "weekly", label: `Every week on ${name}`, rule: r("weekly") },
		{ value: "monthly", label: `Every month on the ${ordinalNumber(date)}`, rule: r("monthly") },
	];
	if (nth <= 4) out.push({ value: "monthly-nth", label: `Every month on the ${ORDINAL_WORDS[nth]} ${name}`, rule: r("monthly", { nth, weekday: wd }) });
	if (lastWeek) out.push({ value: "monthly-last", label: `Every month on the last ${name}`, rule: r("monthly", { nth: -1, weekday: wd }) });
	out.push({ value: "yearly", label: `Every year on ${d.toLocaleDateString(undefined, { month: "long", day: "numeric", timeZone: "UTC" })}`, rule: r("yearly") });
	return out;
}
const ordinalNumber = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

// The RRULE line for Google or Nextcloud. until is a day; for a timed event
// it becomes the end of that day on this device, in UTC, as iCalendar wants.
export function rrule(r, { until = "", times = 0, allDay = true } = {}) {
	const parts = [`FREQ=${r.freq.toUpperCase()}`];
	if (r.interval > 1) parts.push(`INTERVAL=${r.interval}`);
	if (r.freq === "weekly" && r.days.length) parts.push("BYDAY=" + [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => ICAL_DAYS[d]).join(","));
	if (r.freq === "monthly" && r.nth) parts.push(`BYDAY=${r.nth}${ICAL_DAYS[r.weekday]}`);
	if (times > 0) parts.push(`COUNT=${times}`);
	else if (DATE.test(until)) {
		if (allDay) parts.push("UNTIL=" + until.replace(/-/g, ""));
		else {
			const [y, m, d] = until.split("-").map(Number);
			parts.push("UNTIL=" + new Date(y, m - 1, d, 23, 59, 59).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""));
		}
	}
	return "RRULE:" + parts.join(";");
}

// A rule from an RRULE's parts (src/ics.js: { freq, interval, byday, other,
// monthday, month }), or null when the notebook's words can't say it.
export function fromRrule(p, start) {
	const freq = FREQS.includes(p.freq) ? p.freq : "";
	if (!freq || !DATE.test(start)) return null;
	const d = toDate(start);
	const other = p.other.filter((k) => !(k === "BYMONTHDAY" && (freq === "monthly" || freq === "yearly") && Number(p.monthday) === d.getUTCDate()) && !(k === "BYMONTH" && freq === "yearly" && Number(p.month) === d.getUTCMonth() + 1));
	if (other.length) return null;
	const rule = { freq, interval: p.interval || 1, days: [], nth: 0, weekday: 0 };
	if (!p.byday.length) return rule;
	const plain = p.byday.every((x) => ICAL_DAYS.includes(x));
	if (freq === "weekly" && plain) { rule.days = [...new Set(p.byday.map((x) => ICAL_DAYS.indexOf(x)))].sort((a, b) => a - b); return rule; }
	if (freq === "daily" && plain && rule.interval === 1) {
		const days = [...new Set(p.byday.map((x) => ICAL_DAYS.indexOf(x)))];
		if (days.length === 7) return rule;
		return { ...rule, freq: "weekly", days: days.sort((a, b) => a - b) };
	}
	const nth = /^([+-]?\d)(SU|MO|TU|WE|TH|FR|SA)$/.exec(p.byday.length === 1 ? p.byday[0] : "");
	if (freq === "monthly" && nth && (Number(nth[1]) === -1 || (Number(nth[1]) >= 1 && Number(nth[1]) <= 4))) {
		return { ...rule, nth: Number(nth[1]), weekday: ICAL_DAYS.indexOf(nth[2]) };
	}
	return null;
}

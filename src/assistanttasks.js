// The AI assistant's view of the task lists, and its one edit to a task:
// ticking it. Pure text work, shared by the Worker's GET /api/assistant/tasks
// and POST /api/assistant/done and the tests.
//
// The lists are every #crit and #todo task in the vault, wherever it's
// written (src/tasklists.js), so the assistant reads them the way the
// Critical Tasks and To Do's cards show them. Ticking sets the box to [x] and
// adds the ✅ date, the same change as ticking it in a list (src/tasks.js);
// the task's words never change, and nothing is ever unticked or removed.

import { tasksTagged, isCrit } from "./tasklists.js";
import { taskMark, setTaskLine } from "./tasks.js";

// Health notes ("2026-12-30 Health.md") hold no tasks for the assistant.
export const isHealthNote = (path) => /(^|\/)[^/]* Health\.md$/i.test(String(path));

// Open #crit and #todo tasks in notes ({ path: text }):
// [{ path, line, text, due, list }], list "crit" (tagged #crit, or a #todo
// due today or later) or "todo". Critical ones first, then by due date.
export function openTasks(notes, today) {
	const seen = new Set();
	const out = [];
	for (const tag of ["crit", "todo"]) {
		for (const t of tasksTagged(notes, tag, today)) {
			const id = t.path + "\0" + t.line;
			if (t.done || t.status !== " " || seen.has(id)) continue;
			seen.add(id);
			out.push({ path: t.path, line: t.line, text: t.text, due: t.due, list: isCrit(t, today) ? "crit" : "todo" });
		}
	}
	const rank = (t) => (t.list === "crit" ? 0 : 1);
	return out.sort((a, b) => rank(a) - rank(b) || (a.due || "9999").localeCompare(b.due || "9999") || a.path.localeCompare(b.path) || a.line - b.line);
}

const TAGGED = /(^|\s)#(crit|todo)(?:\/[^\s#]*)?(?=$|[\s.,;:!?)])/i;
const words = (lineText) => { const m = taskMark(lineText); return m ? lineText.slice(m.at + 2).trim() : null; };

// The note's text with one open #crit or #todo task ticked, done on `day`
// ("YYYY-MM-DD"). The task is the line whose words are `taskText`: at `line`
// if it's there, else the only such line in the note.
// -> { text, line, task } or { error, status }.
export function tickTask(noteText, line, taskText, day) {
	const want = String(taskText ?? "").trim();
	if (!want) return { error: "Send the task's text", status: 400 };
	const nl = noteText.includes("\r\n") ? "\r\n" : "\n";
	const lines = noteText.split(/\r?\n/);
	let i = Number.isInteger(line) && line >= 0 && line < lines.length && words(lines[line]) === want ? line : -1;
	if (i < 0) {
		const hits = lines.map((l, n) => (words(l) === want ? n : -1)).filter((n) => n >= 0);
		if (hits.length > 1) return { error: "That task is in the note more than once; send its line", status: 409 };
		if (hits.length === 1) i = hits[0];
	}
	if (i < 0) return { error: "No such task in that note (it may have changed)", status: 404 };
	const mark = taskMark(lines[i]);
	if (!TAGGED.test(want)) return { error: "Only #crit and #todo tasks can be ticked", status: 400 };
	if (mark.char !== " ") return { error: "That task isn't open", status: 409 };
	const [y, m, d] = day.split("-").map(Number);
	lines[i] = setTaskLine(lines[i], "x", new Date(y, m - 1, d, 12));
	return { text: lines.join(nl), line: i, task: lines[i] };
}

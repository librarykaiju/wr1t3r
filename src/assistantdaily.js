// The AI assistant's one way to write outside its own folder: adding lines
// to today's daily note, under its own heading. Pure text work, shared by the
// Worker's POST /api/assistant/daily and the tests.
//
// What the assistant sends goes at the end of its own section, "## From the
// assistant" unless ASSISTANT_HEADING names it (made at the end of the note
// the first time). Nothing already in
// the note changes, so a #todo or #crit line it adds shows in the task lists
// the way any other tagged task does.

export const ASSISTANT_HEADING = "## From the assistant";
export const MAX_ADD = 20000;

// The lines to add: trimmed, line endings evened out, no empty result, no
// line that would start a new top-level section of the note (a "# " or
// "## " heading), so everything stays inside the assistant's section.
export function cleanAddition(text) {
	const t = String(text ?? "").replace(/\r\n?/g, "\n").replace(/^\n+|\s+$/g, "");
	if (!t) return null;
	if (t.length > MAX_ADD) return null;
	return t
		.split("\n")
		.map((l) => (/^#{1,2}\s/.test(l) ? "#" + l.replace(/^#+/, "##") : l))
		.join("\n");
}

// The note's text with `addition` at the end of the assistant's section.
// Keeps the note's own line endings.
export function appendToSection(note, addition, heading = ASSISTANT_HEADING) {
	const crlf = /\r\n/.test(note);
	const text = note.replace(/\r\n/g, "\n");
	const lines = text.split("\n");
	const start = lines.findIndex((l) => l.trim() === heading);
	let out;
	if (start < 0) {
		const body = text.replace(/\s+$/, "");
		out = (body ? body + "\n\n" : "") + heading + "\n" + addition + "\n";
	} else {
		let end = lines.length;
		for (let i = start + 1; i < lines.length; i++) if (/^#{1,2}\s/.test(lines[i])) { end = i; break; }
		const section = lines.slice(start + 1, end);
		while (section.length && !section[section.length - 1].trim()) section.pop();
		const rest = lines.slice(end);
		out = [...lines.slice(0, start + 1), ...section, ...addition.split("\n"), ...(rest.length ? ["", ...rest] : [""])].join("\n");
	}
	return crlf ? out.replace(/\n/g, "\r\n") : out;
}

// ASSISTANT_HEADING as set: a "## " heading, else the default.
export function headingFrom(setting) {
	const h = String(setting || "").trim();
	return /^##\s+\S/.test(h) && !/^###/.test(h) && !/[\r\n]/.test(h) ? h.replace(/\s+/g, " ") : ASSISTANT_HEADING;
}

// New tasks for the To Do's list: only open task lines ("- [ ] ..."), each
// tagged #todo or #crit (#todo added when it has neither). Null if any line
// isn't a task, so nothing but tasks lands in the list.
export function cleanTasks(text) {
	const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
	if (!lines.length || lines.join("\n").length > MAX_ADD) return null;
	if (!lines.every((l) => /^[-*+] \[ \] \S/.test(l))) return null;
	return lines.map((l) => (/(^|\s)#(todo|crit)\b/i.test(l) ? l : l.replace(/(\s+(📅|\^)[\s\S]*)?$/u, (m) => " #todo" + m))).join("\n");
}

// The list note with the tasks added at its end. Keeps line endings.
export function appendTasks(note, tasks) {
	const crlf = /\r\n/.test(note);
	const body = note.replace(/\r\n/g, "\n").replace(/\s+$/, "");
	const out = (body ? body + "\n" : "") + tasks + "\n";
	return crlf ? out.replace(/\n/g, "\r\n") : out;
}

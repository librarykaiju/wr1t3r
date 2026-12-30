// The AI assistant's one way to write outside its own folder: adding lines
// to today's daily note, under its own heading. Pure text work, shared by the
// Worker's POST /api/assistant/daily and the tests.
//
// What the assistant sends goes at the end of the "## From the assistant"
// section (made at the end of the note the first time). Nothing already in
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
export function appendToSection(note, addition) {
	const crlf = /\r\n/.test(note);
	const text = note.replace(/\r\n/g, "\n");
	const lines = text.split("\n");
	const start = lines.findIndex((l) => l.trim() === ASSISTANT_HEADING);
	let out;
	if (start < 0) {
		const body = text.replace(/\s+$/, "");
		out = (body ? body + "\n\n" : "") + ASSISTANT_HEADING + "\n" + addition + "\n";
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

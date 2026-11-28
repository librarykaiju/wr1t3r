// Commands > Fix HTML codes in media logs: logs made from a bookstore that sent
// titles and names with HTML codes ("A Winter&#39;s Promise", "Brigands &amp;
// Breadknives") get the real characters back, in their properties and in a
// file name that was made from the title.

import { parseFrontmatter } from "./dvpage.js";
import { setProperty } from "./bases.js";
import { fileName } from "./imports.js";
import { decodeEntities, hasEntities } from "./entities.js";

// The log with every text property (or list of texts) decoded; null when
// nothing in its properties had HTML codes. title: the title before and after.
export function fixEntities(text) {
	const p = parseFrontmatter(text || "");
	let t = text, changed = false;
	for (const [k, v] of Object.entries(p)) {
		if (typeof v === "string" && hasEntities(v)) t = setProperty(t, k, decodeEntities(v));
		else if (Array.isArray(v) && v.every((x) => typeof x === "string") && v.some(hasEntities)) t = setProperty(t, k, v.map(decodeEntities));
		else continue;
		changed = true;
	}
	if (!changed) return null;
	const before = typeof p.title === "string" ? p.title : "";
	return { text: t, title: { before, after: decodeEntities(before) } };
}

// The new path for a log whose file name was made from its old title, or null
// to leave the name alone (named by hand, or the same either way).
export function fixedPath(path, before, after) {
	const at = path.lastIndexOf("/") + 1, base = path.slice(at).replace(/\.md$/i, "");
	if (!before || before === after || base !== fileName(before)) return null;
	const name = fileName(after);
	return name === base ? null : path.slice(0, at) + name + ".md";
}

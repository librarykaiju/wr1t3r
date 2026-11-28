// Book details from Reader (librarykaiju/reader) into book logs, for
// Commands > Fill book details from Reader. Reader's GET /api/export?all=1
// (the same read-only NOTES_TOKEN as Pull notes from Reader) lists every book
// in its library, one row per format, each with its record (jacket copy, page
// count, appeal terms, catalog subjects) and its tags.
//
// A log already matched to a Reader book (its reader: id, else its title and
// author, as src/readernotes.js planImport matches them) gets what Reader has
// in each property it has nothing in: summary, pages, the five appeal terms,
// subjects, genre, series, volume, format. Nothing already written changes.
// A book with no log can get a new one, shelved TBR (or Currently Reading /
// Finished from what Reader knows), once it's been picked from a list.

import { parseFrontmatter } from "./dvpage.js";
import { setProperty } from "./bases.js";
import { splitAuthors, logFormats } from "./readernotes.js";
import { APPEAL_KEYS } from "../worker/appeal.js";
import { genresFromSubjects } from "../worker/genres.js";

// Reader's appeal factor names -> the log's properties.
const READER_APPEAL = { pacing: "pacing", tone: "tone", style: "writingStyle", characters: "characters", story: "storyline" };

const list = (v) => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).map((x) => String(x ?? "").trim()).filter(Boolean);
const uniq = (a) => { const seen = new Set(); return a.filter((x) => { const k = x.toLowerCase(); return seen.has(k) ? false : (seen.add(k), true); }); };
const empty = (v) => v == null || (Array.isArray(v) ? !v.some((x) => String(x ?? "").trim()) : !String(v).trim());

// One book's appeal terms in the log's property names.
export function appealFromReader(a) {
	const out = {};
	if (!a || typeof a !== "object") return out;
	for (const [from, to] of Object.entries(READER_APPEAL)) {
		const terms = list(a[from] ?? a[to]);
		if (terms.length) out[to] = terms.slice(0, 3);
	}
	return out;
}

// Where a book is on its shelf, from Reader: finished, opened, or not yet.
function shelfOf(parts) {
	if (parts.some((p) => p.finished_at)) return "Finished";
	if (parts.some((p) => p.last_opened_at || Number(p.position) > 0)) return "Currently Reading";
	return "TBR";
}

// Reader's export -> [book]: one per Library entry (an audiobook paired with
// its ebook is one book), with what a log can take from it.
export function booksFromExport(data) {
	const rows = Array.isArray(data?.books) ? data.books : [];
	const groups = new Map();
	for (const r of rows) {
		const entry = r.entry ?? r.id;
		if (!groups.has(entry)) groups.set(entry, []);
		groups.get(entry).push(r);
	}
	return [...groups].map(([entry, parts]) => {
		const head = parts.find((p) => p.id === entry) || parts[0];
		const ordered = [head, ...parts.filter((p) => p !== head)];
		const rec = (p) => p.record || {};
		const appeal = appealFromReader(ordered.map((p) => rec(p).appeal).find((a) => a && Object.keys(appealFromReader(a)).length));
		const catalogSubjects = uniq(ordered.flatMap((p) => list(rec(p).catalog?.subjects)));
		const tags = uniq(ordered.flatMap((p) => list(p.tags)));
		const subjects = (catalogSubjects.length ? catalogSubjects : tags).slice(0, 15);
		const pages = ordered.filter((p) => p.type !== "audiobook").map((p) => Number(rec(p).pages || p.pages)).find((n) => Number.isInteger(n) && n > 0) || null;
		return {
			id: Number(entry),
			title: String(head.title || "").trim() || "Untitled",
			authors: splitAuthors(head.author),
			series: head.series ? String(head.series) : null,
			volume: head.volume != null && head.volume !== "" ? String(head.volume) : null,
			formats: [...new Set(parts.map((p) => p.type).filter(Boolean))],
			shelf: shelfOf(parts),
			summary: String(ordered.map((p) => rec(p).blurb).find((b) => b && String(b).trim()) || "").trim(),
			pages,
			appeal,
			subjects,
			genre: genresFromSubjects([...tags, ...catalogSubjects]),
		};
	});
}

// The log with the book's details in each property it has nothing in, and
// reader: set when it isn't. -> { text, filled: [property names] }.
export function fillDetails(text, book) {
	const p = parseFrontmatter(text || "");
	let t = text;
	const filled = [];
	const put = (key, value) => {
		if (empty(value) || !empty(p[key])) return;
		t = setProperty(t, key, value);
		filled.push(key);
	};
	put("summary", book.summary);
	put("pages", book.pages);
	for (const k of APPEAL_KEYS) put(k, book.appeal?.[k] || []);
	put("subjects", book.subjects);
	put("genre", book.genre);
	put("series", book.series ? [book.series] : []);
	put("volume", book.volume && /^\d+(\.\d+)?$/.test(book.volume) ? Number(book.volume) : book.volume);
	put("format", book.formats.length ? logFormats(book.formats) : []);
	if (p.reader == null || p.reader === "") t = setProperty(t, "reader", book.id);
	return { text: t, filled };
}

// What src/storygraph.js bookNote needs for a new log of the book.
export function newLogBook(book, today) {
	return {
		title: book.title, authors: book.authors, format: null, appeal: book.appeal, tags: [], review: "", rating: null,
		shelf: book.shelf, finished: null, added: today,
	};
}

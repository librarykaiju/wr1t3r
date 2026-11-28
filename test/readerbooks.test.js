import { test } from "node:test";
import assert from "node:assert/strict";
import { booksFromExport, fillDetails, appealFromReader, newLogBook } from "../src/readerbooks.js";
import { planImport } from "../src/readernotes.js";
import { bookNote } from "../src/storygraph.js";
import { parseFrontmatter } from "../src/dvpage.js";

const EXPORT = { books: [
	{ id: 7, entry: 7, title: "Piranesi", author: "Susanna Clarke", series: null, volume: null, type: "epub", pages: 245, last_opened_at: 1, finished_at: 2,
		record: { blurb: "A house of endless halls.", pages: 272, appeal: { pacing: ["Unhurried"], tone: ["Haunting", "Atmospheric"], style: ["Lyrical"], characters: [], story: ["Mystery to solve"] }, catalog: { subjects: ["Fantasy fiction", "Labyrinths"] } },
		tags: ["Fantasy"] },
	{ id: 9, entry: 7, title: "Piranesi", author: "Susanna Clarke", type: "audiobook", record: { blurb: "", pages: null, appeal: null, catalog: {} }, tags: ["Audiobook club"] },
	{ id: 12, title: "Kings of the Wyld", author: "Nicholas Eames", series: "The Band", volume: "1", type: "epub", record: { blurb: "", appeal: null, catalog: {} }, tags: [] },
] };

test("Reader's export as one book per Library entry, with its details", () => {
	const [p, k] = booksFromExport(EXPORT);
	assert.equal(p.id, 7);
	assert.deepEqual(p.formats, ["epub", "audiobook"]);
	assert.equal(p.shelf, "Finished");
	assert.equal(p.summary, "A house of endless halls.");
	assert.equal(p.pages, 272);
	assert.deepEqual(p.appeal, { pacing: ["Unhurried"], tone: ["Haunting", "Atmospheric"], writingStyle: ["Lyrical"], storyline: ["Mystery to solve"] });
	assert.deepEqual(p.subjects, ["Fantasy fiction", "Labyrinths"]);
	assert.ok(p.genre.length, "genres from tags and subjects");
	assert.equal(k.shelf, "TBR", "never opened");
	assert.equal(k.series, "The Band");
	assert.deepEqual(appealFromReader(null), {});
});

test("a matched log gets only what it has nothing in, and its reader: id", () => {
	const [p] = booksFromExport(EXPORT);
	const log = "---\ntitle: Piranesi\nauthor:\n  - Susanna Clarke\nsummary: My own words.\npages:\ntone:\n  - Wry\ngenre: []\n---\n\n## Notes\n";
	const r = fillDetails(log, p);
	const f = parseFrontmatter(r.text);
	assert.equal(f.summary, "My own words.");
	assert.equal(f.pages, 272);
	assert.deepEqual(f.tone, ["Wry"], "terms already there stay");
	assert.deepEqual(f.pacing, ["Unhurried"]);
	assert.deepEqual(f.format, ["📱Ebook", "🎧Audiobook"]);
	assert.equal(f.reader, 7);
	assert.ok(!r.filled.includes("summary") && r.filled.includes("pacing"));
	assert.ok(r.text.endsWith("## Notes\n"));
	assert.deepEqual(fillDetails(r.text, p).filled, [], "a second run changes nothing");
	assert.equal(fillDetails(r.text, p).text, r.text);
});

test("books with no log are planned as new, and a new log carries the details", () => {
	const books = booksFromExport(EXPORT);
	const plan = planImport(books, [{ path: "logs/books/Piranesi.md", text: "---\ntitle: Piranesi\nauthor:\n  - Susanna Clarke\n---\n" }]);
	assert.deepEqual(plan.map((x) => x.how), ["matched", "new"]);
	const k = plan[1].book;
	const text = fillDetails(bookNote(newLogBook(k, "2026-11-28"), "2026-11-28"), k).text;
	const f = parseFrontmatter(text);
	assert.deepEqual(f.shelf, ["TBR"]);
	assert.deepEqual(f.series, ["The Band"]);
	assert.equal(f.volume, 1);
	assert.equal(f.reader, 12);
});

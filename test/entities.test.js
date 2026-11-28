import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeEntities } from "../src/entities.js";
import { fixEntities, fixedPath } from "../src/entityfix.js";
import { parseFrontmatter } from "../src/dvpage.js";
import { appleBookSearch, plainText } from "../worker/media.js";

test("HTML codes back to characters, anything else left alone", () => {
	assert.equal(decodeEntities("A Winter&#39;s Promise"), "A Winter's Promise");
	assert.equal(decodeEntities("Brigands &amp; Breadknives"), "Brigands & Breadknives");
	assert.equal(decodeEntities("It Can&#x2019;t &rsquo; &bogus; & 5 &#0;"), "It Can’t ’ &bogus; & 5 &#0;");
	assert.equal(plainText("<p>Tom &amp; Jerry&#39;s &ldquo;day&rdquo;</p>"), "Tom & Jerry's “day”");
});

test("fixing a log: every text property decoded, the file renamed only when named from its title", () => {
	const t = "---\ntitle: \"A Winter&#39;s Promise\"\nauthor:\n  - Christelle Dabos\ngenre:\n  - Fantasy &amp; Magic\npages: 400\n---\nNotes &amp; such\n";
	const r = fixEntities(t);
	const p = parseFrontmatter(r.text);
	assert.equal(p.title, "A Winter's Promise");
	assert.deepEqual(p.genre, ["Fantasy & Magic"]);
	assert.equal(p.pages, 400);
	assert.ok(r.text.endsWith("Notes &amp; such\n"), "the body is the writer's own");
	assert.equal(fixEntities("---\ntitle: Piranesi\n---\n"), null);
	assert.equal(fixedPath("logs/books/A Winter&-39;s Promise.md", r.title.before, r.title.after), "logs/books/A Winter's Promise.md");
	assert.equal(fixedPath("logs/books/Winter.md", r.title.before, r.title.after), null, "named by hand");
	assert.equal(fixedPath("logs/books/Brigands &amp; Breadknives.md", "Brigands &amp; Breadknives", "Brigands & Breadknives"), "logs/books/Brigands & Breadknives.md");
});

test("Apple Books results come in decoded", async () => {
	const real = globalThis.fetch;
	globalThis.fetch = async () => new Response(JSON.stringify({ results: [{ trackName: "Brigands &amp; Breadknives", artistName: "Travis Baldree", genres: ["Sci-Fi &amp; Fantasy"], releaseDate: "2025-11-04" }] }));
	try {
		const r = await appleBookSearch("brigands");
		const hit = (r.results || r)[0];
		assert.equal(hit.title, "Brigands & Breadknives");
		assert.deepEqual(hit.ref.authors, ["Travis Baldree"]);
		assert.deepEqual(hit.ref.subjects, ["Sci-Fi & Fantasy"]);
	} finally { globalThis.fetch = real; }
});

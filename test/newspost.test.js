import test from "node:test";
import assert from "node:assert/strict";
import { readNews, newsBody, newsNote, newsFileName, commentaryAt } from "../src/newspost.js";

const b64url = (bytes) => Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function deflate(text) {
	return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
}
const noon = Date.UTC(2026, 10, 28, 18);
const sample = {
	v: 1,
	h: "City council passes  budget",
	w: { who: "The city council.", what: "Passed a $2.5 billion budget.", when: "Tuesday night.", where: "City Hall.", why: "", how: "A 7–2 vote." },
	s: [
		{ t: "Council OKs budget [updated]", u: "https://news.example/a", o: "The Example", d: noon },
		{ t: "Budget passes", u: "https://other.example/b_(x)", o: "Other", d: null },
		{ t: "bad", u: "javascript:alert(1)", o: "x" },
	],
	m: "llama-3.3-70b-instruct-fp8-fast",
};

test("Reader's payload reads back, compressed or not", async () => {
	const z = await readNews("z" + b64url(await deflate(JSON.stringify(sample))));
	const j = await readNews("j" + b64url(new TextEncoder().encode(JSON.stringify(sample))));
	assert.deepEqual(z, j);
	assert.equal(z.headline, "City council passes budget");
	assert.equal(z.parts.why, "");
	assert.equal(z.sources.length, 2, "a source that isn't a web address is dropped");
	assert.equal(z.sources[1].at, null);
});

test("anything else is refused", async () => {
	const enc = (o) => "j" + b64url(new TextEncoder().encode(JSON.stringify(o)));
	await assert.rejects(readNews(enc({ u: "https://x", h: "<p>" })), /Send to wr1t3r/);
	await assert.rejects(readNews(enc({ ...sample, s: [{ u: "ftp://x" }] })), /no article/);
	await assert.rejects(readNews("zAAAA"), /damaged/);
});

test("the post: summary callout, room for commentary, sources callout", async () => {
	const news = await readNews("j" + b64url(new TextEncoder().encode(JSON.stringify(sample))));
	const body = newsBody(news);
	assert.equal(body, [
		"# City council passes budget",
		"",
		"> [!summary] Summary",
		"> **Who:** The city council.",
		">",
		"> **What:** Passed a $2.5 billion budget.",
		">",
		"> **When:** Tuesday night.",
		">",
		"> **Where:** City Hall.",
		">",
		"> **How:** A 7–2 vote.",
		"",
		"",
		"",
		"> [!cite] Sources",
		`> - [Council OKs budget \\[updated\\]](https://news.example/a), The Example, ${new Date(noon).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`,
		"> - [Budget passes](<https://other.example/b_(x)>), Other",
		"",
	].join("\n"));
	assert.equal(body.slice(commentaryAt(body)).startsWith("\n\n> [!cite]"), true);
	assert.equal(body.slice(0, commentaryAt(body)).endsWith("A 7–2 vote.\n\n"), true);
});

test("with no answers the summary callout is left out", () => {
	const body = newsBody({ headline: "H", parts: {}, sources: [{ title: "", url: "https://a.example/", outlet: "", at: null }] });
	assert.ok(!body.includes("[!summary]"));
	assert.ok(body.includes("> - [https://a.example/](https://a.example/)"));
});

test("the frontmatter goes first; a template's body doesn't come along", () => {
	const news = { headline: "H", parts: { what: "W" }, sources: [{ title: "T", url: "https://a.example/", outlet: "", at: null }] };
	const note = newsNote(news, "---\ntitle: \"H\"\npublish: false\n---\n# <% tp.file.title %>\nPrompt text\n");
	assert.ok(note.startsWith("---\ntitle: \"H\"\npublish: false\ntags:\n  - news-commentary\n---\n\n# H\n"), note);
	assert.ok(!note.includes("Prompt text"));
	assert.ok(newsNote(news, "").startsWith("---\ntags:\n  - news-commentary\n---\n\n# H\n"));
});

test("the news-commentary tag joins the template's tags, once", () => {
	const news = { headline: "H", parts: {}, sources: [{ title: "T", url: "https://a.example/", outlet: "", at: null }] };
	const fm = (n) => n.slice(0, n.indexOf("\n---\n") + 5);
	assert.equal(fm(newsNote(news, "---\ntags:\n  - journal\n---\n")), "---\ntags:\n  - journal\n  - news-commentary\n---\n");
	assert.equal(fm(newsNote(news, "---\ntags: [journal, news-commentary]\n---\n")).match(/news-commentary/g).length, 1);
	assert.match(fm(newsNote(news, "---\ntitle: x\ntags:\nstatus: seed\n---\n")), /tags:\n  - news-commentary\nstatus: seed/);
});

test("a headline as a file name", () => {
	assert.equal(newsFileName('U.S. says "no": 2.5% rise?'), "U.S. says no 2.5% rise");
	assert.equal(newsFileName("  "), "News");
	assert.ok(newsFileName("word ".repeat(40)).length <= 100);
});

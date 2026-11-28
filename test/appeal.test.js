import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { APPEAL, cleanAppeal, appealPrompt, storyGraphAppeal } from "../worker/appeal.js";
import { appealRequest, withAppeal } from "../src/appealfill.js";
import { parseFrontmatter } from "../src/dvpage.js";

crypto.subtle.timingSafeEqual ??= (a, b) => Buffer.from(a).equals(Buffer.from(b));

const post = (e, body) => worker.fetch(new Request("https://w/api/media/appeal", {
	method: "POST", headers: { Authorization: "Bearer t", "Content-Type": "application/json" }, body: JSON.stringify(body),
}), e);

function fakeClaude(answer, status = 200) {
	const real = globalThis.fetch, seen = [];
	globalThis.fetch = async (url, init) => {
		seen.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
		return new Response(JSON.stringify(answer), { status });
	};
	return { seen, restore: () => (globalThis.fetch = real) };
}
const text = (o) => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(o) }] });

test("the same five factors and terms as Reader", () => {
	assert.deepEqual(Object.keys(APPEAL), ["pacing", "tone", "writingStyle", "characters", "storyline"]);
	assert.ok(APPEAL.tone.includes("Darkly humorous") && APPEAL.storyline.includes("World-building"));
});

test("only allowed terms, three at most, matched loosely", () => {
	assert.deepEqual(cleanAppeal({ pacing: ["fast paced", "Breakneck"], tone: ["dark", "Bleak", "Creepy", "Gritty"], characters: "Complex" }),
		{ pacing: ["Fast-paced"], tone: ["Dark", "Bleak", "Creepy"] });
	assert.equal(cleanAppeal({ tone: ["Cozy"] }), null);
	assert.equal(cleanAppeal(null), null);
});

test("the prompt: the log's details and summary", () => {
	const p = appealPrompt({ title: "Leviathan Wakes", author: ["James S. A. Corey"], series: ["The Expanse"], volume: 1, genre: ["Science Fiction"], summary: "" });
	assert.match(p, /^Title: Leviathan Wakes\nAuthor: James S\. A\. Corey\nSeries: The Expanse, book 1\nGenres: Science Fiction\n\nNo summary\./);
});

test("POST /api/media/appeal asks Claude, and a book it doesn't know gets nothing", async () => {
	assert.equal((await post({ WR1T3R_TOKEN: "t" }, { title: "X" })).status, 501, "no key and no AI binding");
	const e = { WR1T3R_TOKEN: "t", ANTHROPIC_API_KEY: " sk " };
	assert.equal((await post(e, { title: " " })).status, 400);
	let web = fakeClaude(text({ known: true, pacing: ["Fast-paced"], tone: ["Suspenseful"], writingStyle: ["Compelling"], characters: [], storyline: ["Plot-driven", "Twisty"] }));
	try {
		const r = await (await post(e, { title: "Gone Girl", author: ["Gillian Flynn"] })).json();
		assert.deepEqual(r.appeal, { pacing: ["Fast-paced"], tone: ["Suspenseful"], writingStyle: ["Compelling"], storyline: ["Plot-driven", "Twisty"] });
		assert.equal(r.model, "claude-opus-5-5");
		assert.equal(web.seen[0].headers["x-api-key"], "sk");
		assert.deepEqual(web.seen[0].body.thinking, { type: "adaptive" });
		assert.deepEqual(web.seen[0].body.output_config.format.schema.properties.pacing.items.enum, APPEAL.pacing);
	} finally { web.restore(); }
	web = fakeClaude(text({ known: false, pacing: ["Steady"], tone: [], writingStyle: [], characters: [], storyline: [] }));
	try {
		const r = await (await post(e, { title: "Untitled Draft" })).json();
		assert.equal(r.appeal, null, "unknown: no guessed terms");
		assert.match(r.reason, /didn't know this book/);
	} finally { web.restore(); }
	web = fakeClaude({ stop_reason: "refusal", content: [] });
	try {
		assert.equal((await post(e, { title: "X" })).status, 502);
	} finally { web.restore(); }
	web = fakeClaude({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, 401);
	try {
		const r = await post(e, { title: "X" });
		assert.equal(r.status, 503, "a refused key stops the fill command");
		assert.match((await r.json()).error, /ANTHROPIC_API_KEY was refused \(401: invalid x-api-key\).*wrangler secret put/);
	} finally { web.restore(); }
});

test("Workers AI when there's no Anthropic key", async () => {
	let asked;
	const e = { WR1T3R_TOKEN: "t", AI: { run: async (model, input) => { asked = { model, input }; return { response: 'Sure: {"known": true, "pacing": ["leisurely"], "tone": ["Nostalgic", "Sad"]}' }; } } };
	const r = await (await post(e, { title: "Stoner", author: ["John Williams"] })).json();
	assert.deepEqual(r.appeal, { pacing: ["Leisurely"], tone: ["Nostalgic"] });
	assert.match(asked.input.messages[0].content, /Allowed terms, by factor:\npacing: Fast-paced, Steady/);
});

test("StoryGraph's moods, pace and plot or character", () => {
	assert.deepEqual(storyGraphAppeal(["Dark", "Tense"], "medium", "a mix"), { tone: ["Dark", "Tense"], pacing: ["Steady"] });
	assert.deepEqual(storyGraphAppeal([], "", "character"), { storyline: ["Character-driven"] });
});

test("filling older logs: only ones with no appeal terms, only empty factors written", () => {
	const old = "---\ntitle: Dune\nauthor:\n  - Frank Herbert\nseries: []\ngenre:\n  - Science Fiction\nvibesAndThemes:\n  - Epic\nsummary: Spice.\n---\n\nNotes.\n";
	assert.deepEqual(appealRequest(old), { title: "Dune", author: ["Frank Herbert"], series: [], volume: "", summary: "Spice.", genre: ["Science Fiction"] });
	assert.equal(appealRequest("---\ntitle: Dune\nauthor: Frank Herbert\ntone:\n  - Dark\n---\n"), null, "StoryGraph moods already there");
	assert.equal(appealRequest("---\ntitle: Reading list\n---\n"), null, "not a book log");
	const filled = withAppeal(old, { pacing: ["Slow-building"], tone: ["Epic"], storyline: ["World-building", "Political intrigue"] });
	const p = parseFrontmatter(filled);
	assert.deepEqual(p.pacing, ["Slow-building"]);
	assert.deepEqual(p.storyline, ["World-building", "Political intrigue"]);
	assert.deepEqual(p.vibesAndThemes, ["Epic"], "older vibes stay");
	assert.match(filled, /\n---\n\nNotes\.\n$/);
	assert.equal(appealRequest(filled), null, "done once");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { RETRY_WAITS } from "../worker/media.js";
import { searchTrouble } from "../src/media.js";

RETRY_WAITS.fill(0);

function stubPage(route) {
	const store = { "wr1t3r-token": "t" };
	globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem() {}, removeItem() {} };
	const real = globalThis.fetch, seen = [];
	globalThis.fetch = async (url) => {
		const u = new URL(url, "https://w");
		seen.push(u);
		return route(u);
	};
	return { seen, restore: () => { globalThis.fetch = real; delete globalThis.localStorage; } };
}
const json = (d, status = 200) => new Response(JSON.stringify(d), { status });
const serial = { collectionName: "Serial", artistName: "This American Life", artworkUrl100: "https://a/100x100bb.jpg", genres: ["News"] };

test("podcast search: Apple from the page, the Worker only when Apple fails, answers kept", async () => {
	const { api } = await import("../src/api.js");
	let apple = () => json({ results: [serial] });
	let worker = () => json({ results: [{ title: "Critical Magic Theory", subtitle: "Someone", ref: { title: "Critical Magic Theory" } }] });
	const web = stubPage((u) => (u.hostname === "itunes.apple.com" ? apple() : worker()));
	try {
		assert.deepEqual((await api.mediaSearch("podcast", "serial")).map((r) => r.title), ["Serial"]);
		assert.ok(!web.seen.some((u) => u.pathname === "/api/media/search"), "Apple answered: the Worker isn't asked");

		const before = web.seen.length;
		await api.mediaSearch("podcast", "Serial ");
		assert.equal(web.seen.length, before, "the same search again is answered from memory");

		apple = () => json({}, 429);
		web.seen.length = 0;
		assert.deepEqual((await api.mediaSearch("podcast", "Critical magic theory")).map((r) => r.title), ["Critical Magic Theory"]);
		assert.equal(web.seen.filter((u) => u.hostname === "itunes.apple.com").length, 3, "Apple tried three times before giving up");
		assert.equal(web.seen.find((u) => u.pathname === "/api/media/search").searchParams.get("apple"), "page");

		worker = () => json({ results: [] });
		await assert.rejects(api.mediaSearch("podcast", "nothing at all"), /429/, "nothing found and Apple failed: say so");

		worker = () => json({}, 401);
		await assert.rejects(api.mediaSearch("podcast", "signed out"), /token/);
	} finally { web.restore(); }
});

test("a 429 on the page is retried and gets through", async () => {
	const { api } = await import("../src/api.js");
	let n = 0;
	const web = stubPage((u) => (u.hostname === "itunes.apple.com" ? (++n === 1 ? json({}, 429) : json({ results: [serial] })) : json({}, 500)));
	try {
		assert.deepEqual((await api.mediaSearch("podcast", "serial retry")).map((r) => r.title), ["Serial"]);
		assert.equal(n, 2);
	} finally { web.restore(); }
});

test("search failures read as advice", () => {
	assert.match(searchTrouble(new Error("itunes.apple.com answered 429"), "Start a blank podcast log"), /busy.*Wait a minute.*blank log/);
	assert.match(searchTrouble(new Error("api.fyyd.de answered 503")), /aren't answering/);
	assert.match(searchTrouble(new TypeError("Failed to fetch")), /connection/);
	assert.equal(searchTrouble(new Error("q: what to search for")), "Search failed: q: what to search for");
});

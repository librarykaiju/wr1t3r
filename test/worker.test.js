import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

// Node's WebCrypto lacks Workers' timingSafeEqual extension.
crypto.subtle.timingSafeEqual ??= (a, b) => Buffer.from(a).equals(Buffer.from(b));

// Just enough of an R2 bucket for the Worker.
function fakeBucket(files) {
	const m = new Map(Object.entries(files).map(([k, v]) => [k, { body: new TextEncoder().encode(v), etag: "e-" + k }]));
	const obj = (key) => ({ key, etag: m.get(key).etag, size: m.get(key).body.length, arrayBuffer: async () => m.get(key).body });
	return {
		map: m,
		async list() { return { objects: [...m.keys()].map(obj), truncated: false }; },
		async get(k) { return m.has(k) ? obj(k) : null; },
		async head(k) { return m.has(k) ? obj(k) : null; },
		async put(k, body) { m.set(k, { body, etag: "e2-" + k }); return obj(k); },
		async delete(k) { m.delete(k); },
	};
}

const call = (env, path, init = {}) =>
	worker.fetch(new Request("https://w" + path, { ...init, headers: { Authorization: "Bearer t", ...init.headers } }), env);

const env = () => ({
	WR1T3R_TOKEN: "t",
	EXCLUDE: "_includes/, content/404.md",
	VAULT: fakeBucket({ "content/a.md": "A", "content/404.md": "404", "content/404.md.bak/x.md": "Y", "_includes/snippets/marquee.md": "M", "_Includes/x.md": "X", "content/img/p.png": "PNG", "_includes/i.png": "I", ".obsidian/icon.png": "O", "content/x.exe": "E" }),
});

test("excluded folders and files are left out of the list, whatever their case", async () => {
	const r = await call(env(), "/api/files");
	assert.deepEqual((await r.json()).files.map((f) => f.path), ["content/404.md.bak/x.md", "content/a.md"], "a file entry hides only that file");
});

test("excluded folders can't be read, written or deleted", async () => {
	const e = env();
	const read = await call(e, "/api/files/read", { method: "POST", body: JSON.stringify({ paths: ["_includes/snippets/marquee.md"] }) });
	assert.equal(read.status, 400);
	const put = await call(e, "/api/file?path=" + encodeURIComponent("_includes/snippets/marquee.md"), {
		method: "PUT", headers: { "If-Match": '"e-_includes/snippets/marquee.md"' }, body: "hacked",
	});
	assert.equal(put.status, 400);
	const create = await call(e, "/api/file?path=" + encodeURIComponent("_INCLUDES/new.md"), { method: "PUT", headers: { "If-None-Match": "*" }, body: "x" });
	assert.equal(create.status, 400);
	const del = await call(e, "/api/file?path=" + encodeURIComponent("_includes/snippets/marquee.md"), {
		method: "DELETE", headers: { "If-Match": '"e-_includes/snippets/marquee.md"' },
	});
	assert.equal(del.status, 400);
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("_includes/snippets/marquee.md").body), "M");
});

test("other notes still work, and the token is required", async () => {
	const e = env();
	assert.equal((await call(e, "/api/files", { headers: { Authorization: "Bearer nope" } })).status, 401);
	const put = await call(e, "/api/file?path=content%2Fa.md", { method: "PUT", headers: { "If-Match": '"e-content/a.md"' }, body: "A2" });
	assert.equal(put.status, 200);
});

test("the clipper's fetch refuses private addresses and needs the token", async () => {
	const e = env();
	for (const u of ["http://127.0.0.1/", "http://169.254.169.254/latest", "http://[::1]/", "file:///etc/passwd"]) {
		const r = await call(e, "/api/fetch?url=" + encodeURIComponent(u));
		assert.ok(r.status === 403 || r.status === 400, u + " -> " + r.status);
	}
	assert.equal((await call(e, "/api/fetch?url=https%3A%2F%2Fexample.com", { headers: { Authorization: "Bearer nope" } })).status, 401);
});

test("attachments are listed and read with their type, never excluded or hidden ones", async () => {
	const e = env();
	const list = await (await call(e, "/api/attachments")).json();
	assert.deepEqual(list.files.map((f) => f.path), ["content/img/p.png"]);
	const r = await call(e, "/api/attachment?path=content%2Fimg%2Fp.png");
	assert.equal(r.status, 200);
	assert.equal(r.headers.get("Content-Type"), "image/png");
	assert.match(r.headers.get("Content-Security-Policy"), /sandbox/);
	assert.equal(await r.text(), "PNG");
	for (const p of ["_includes/i.png", ".obsidian/icon.png", "content/x.exe", "content/a.md", "content/../x.png"]) {
		assert.equal((await call(e, "/api/attachment?path=" + encodeURIComponent(p))).status, 400, p);
	}
	assert.equal((await call(e, "/api/attachment?path=content%2Fnope.png")).status, 404);
	assert.equal((await call(e, "/api/attachments", { headers: { Authorization: "Bearer nope" } })).status, 401);
});

test("pictures can be added, never replaced, and only as pictures", async () => {
	const e = env();
	const put = (path, headers = { "If-None-Match": "*" }) => call(e, "/api/attachment?path=" + encodeURIComponent(path), { method: "PUT", headers, body: "PNGDATA" });
	assert.equal((await put("content/img/new.png")).status, 200);
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("content/img/new.png").body), "PNGDATA");
	assert.equal((await put("content/img/x.png", {})).status, 428, "must say it's a new file");
	assert.equal((await put("content/img/x.svg")).status, 400, "no SVG");
	assert.equal((await put("_includes/x.png")).status, 400, "not in excluded folders");
	assert.equal((await put(".obsidian/x.png")).status, 400);
	assert.equal((await put("content/x.md")).status, 400);
});

test("the vault's attachment settings are read from .obsidian/app.json", async () => {
	const e = env();
	assert.deepEqual(await (await call(e, "/api/obsidian")).json(), {});
	e.VAULT.map.set(".obsidian/app.json", { body: new TextEncoder().encode('{"attachmentFolderPath":"./","useMarkdownLinks":false,"vimMode":true}'), etag: "x" });
	assert.deepEqual(await (await call(e, "/api/obsidian")).json(), { attachmentFolderPath: "./", useMarkdownLinks: false });
});

test("USDA search: needs a key, scales to a serving, and maps categories", async () => {
	const none = await call(env(), "/api/usda/search?q=jif");
	assert.equal(none.status, 404);
	assert.match((await none.json()).error, /USDA_API_KEY/);

	const real = globalThis.fetch;
	let asked = null;
	globalThis.fetch = async (u) => {
		asked = new URL(u);
		return new Response(JSON.stringify({ foods: [
			{ fdcId: 1, description: "PEANUT BUTTER, CREAMY", dataType: "Branded", brandName: "JIF", foodCategory: "Nut & Seed Butters", servingSize: 32, servingSizeUnit: "g", householdServingFullText: "2 Tbsp",
				foodNutrients: [{ nutrientId: 1008, unitName: "KCAL", value: 594 }, { nutrientId: 1004, value: 50 }, { nutrientId: 1005, value: 21.9 }, { nutrientId: 1003, value: 21.9 }, { nutrientId: 1079, value: 6.2 }] },
			{ fdcId: 2, description: "Broccoli, raw", dataType: "SR Legacy", foodCategory: "Vegetables and Vegetable Products",
				foodMeasures: [{ disseminationText: "Quantity not specified", gramWeight: 50, rank: 1 }, { disseminationText: "1 cup chopped", gramWeight: 91, rank: 2 }],
				foodNutrients: [{ nutrientId: 1008, unitName: "KCAL", value: 34 }, { nutrientId: 1003, value: 2.82 }] },
			{ fdcId: 3, description: "Eggs, Grade A, Large", dataType: "Foundation", foodCategory: "Dairy and Egg Products",
				foodNutrients: [{ nutrientId: 1062, unitName: "kJ", value: 600 }, { nutrientId: 2047, unitName: "KCAL", value: 148 }] },
		] }), { headers: { "Content-Type": "application/json" } });
	};
	try {
		const r = await call({ ...env(), USDA_API_KEY: "k" }, "/api/usda/search?q=" + encodeURIComponent("peanut butter"));
		assert.equal(r.status, 200);
		assert.equal(asked.searchParams.get("api_key"), "k");
		assert.equal(asked.searchParams.get("query"), "peanut butter");
		const [pb, broc, egg] = (await r.json()).results;
		assert.deepEqual(pb, { fdcId: 1, dataType: "Branded", brand: "Jif", serving: "2 Tbsp (32g)", name: "Peanut Butter, Creamy (Jif)", calories: 190, fat: 16, carbs: 7, protein: 7, fiber: 2, group: "Fat/Protein", aliases: ["peanut butter, creamy"] });
		assert.equal(broc.serving, "1 cup chopped (91g)");
		assert.equal(broc.calories, 31);
		assert.equal(broc.protein, 2.6);
		assert.equal(broc.group, "Produce");
		assert.equal(egg.serving, "100g");
		assert.equal(egg.calories, 148);
		assert.equal(egg.group, "Dairy");
	} finally {
		globalThis.fetch = real;
	}
});

test("USDA food groups: survey categories, and the name when the category says nothing", async () => {
	const { groupOf } = await import("../worker/usda.js");
	const cases = [
		["Bananas", "", "Produce"], ["Onions", "", "Produce"], ["Corn", "", "Produce"],
		["Potato chips", "", "Snack"], ["Tortilla, corn, other chips", "", "Snack"],
		["Apple juice", "", "Beverage"], ["Liquor and cocktails", "", "Beverage"], ["Fruit drinks", "", "Beverage"],
		["Salad dressings and vegetable oils", "", "Fat/Oil"], ["Pasta sauces, tomato-based", "", "Condiment"],
		["Cakes and pies", "", "Sweetener"], ["Doughnuts, sweet rolls, pastries", "", "Sweetener"],
		["Bagels and English muffins", "", "Grain"], ["Macaroni and cheese", "", "Grain"],
		["Pizza", "", "Other"], ["Burritos and tacos", "", "Other"],
		// SR Legacy's stay where they were.
		["Fruits and Fruit Juices", "", "Produce"], ["Fats and Oils", "", "Fat/Oil"], ["Dairy and Egg Products", "", "Dairy"], ["Soups, Sauces, and Gravies", "", "Condiment"],
		// No category: the name's first words.
		["", "Broccoli, frozen, cooked", "Produce"], ["", "Vodka", "Beverage"], ["", "Cheeseburger (Burger King)", "Other"], ["", "Unknown thing", "Other"],
	];
	for (const [category, name, want] of cases) assert.equal(groupOf(category, name), want, `${category || name}`);
});

test("POST /api/health sets the day's Apple Health lines, with WR1T3R_TOKEN or HEALTH_TOKEN", async () => {
	const e = { WR1T3R_TOKEN: "t", HEALTH_TOKEN: "h", VAULT: fakeBucket({ "content/_templates/Daily.md": "x", "content/daily/2026-11-20.md": "day" }) };
	const body = JSON.stringify({ date: "2026-11-20", steps: "8,432", active_kcal: 412, sleep_min: 444, weight: "" });
	const r = await worker.fetch(new Request("https://w/api/health", { method: "POST", body, headers: { Authorization: "Bearer h" } }), e);
	assert.equal(r.status, 200);
	assert.equal((await r.json()).path, "content/daily/2026-11-20 Health.md");
	const text = new TextDecoder().decode(e.VAULT.map.get("content/daily/2026-11-20 Health.md").body);
	assert.match(text, /- ⌚ Apple Health \| 8432 steps \| 412 cal/);
	assert.match(text, /- 7\.4 h \| Apple Health/);
	assert.doesNotMatch(text, /Weight/);
	const again = await call(e, "/api/health", { method: "POST", body });
	assert.equal((await again.json()).unchanged, true);
	const files = await worker.fetch(new Request("https://w/api/files", { headers: { Authorization: "Bearer h" } }), e);
	assert.equal(files.status, 401, "HEALTH_TOKEN opens nothing else");
	const bad = await worker.fetch(new Request("https://w/api/health", { method: "POST", body, headers: { Authorization: "Bearer nope" } }), e);
	assert.equal(bad.status, 401);
});

test("POST /api/capture also takes CAPTURE_TOKEN, which opens nothing else", async () => {
	const e = { WR1T3R_TOKEN: "t", CAPTURE_TOKEN: "c", VAULT: fakeBucket({}) };
	const r = await worker.fetch(new Request("https://w/api/capture", { method: "POST", body: JSON.stringify({ text: "buy stamps" }), headers: { Authorization: "Bearer c" } }), e);
	assert.equal(r.status, 200);
	assert.match(new TextDecoder().decode(e.VAULT.map.get("content/Inbox.md").body), /- \[ \] .*buy stamps/);
	const files = await worker.fetch(new Request("https://w/api/files", { headers: { Authorization: "Bearer c" } }), e);
	assert.equal(files.status, 401);
	const health = await worker.fetch(new Request("https://w/api/health", { method: "POST", body: "{}", headers: { Authorization: "Bearer c" } }), e);
	assert.equal(health.status, 401);
});

test("PUT /api/file also takes TRANSCRIPTS_TOKEN, only to make a new note in docs/transcripts/", async () => {
	const e = { WR1T3R_TOKEN: "t", ARTICLES_TOKEN: "a", TRANSCRIPTS_TOKEN: "v", VAULT: fakeBucket({ "docs/transcripts/old.md": "old" }) };
	const put = (path, headers = { "If-None-Match": "*" }, token = "v") =>
		worker.fetch(new Request("https://w/api/file?path=" + encodeURIComponent(path), { method: "PUT", body: "# T", headers: { Authorization: "Bearer " + token, ...headers } }), e);
	assert.equal((await put("docs/transcripts/2026-12-05 A talk.md")).status, 200);
	assert.equal((await put("docs/transcripts/old.md", { "If-Match": "e-docs/transcripts/old.md" })).status, 401, "no replacing");
	assert.equal((await put("docs/articles/x.md")).status, 401, "not the articles folder");
	assert.equal((await put("docs/transcripts/y.md", undefined, "a")).status, 401, "ARTICLES_TOKEN doesn't open it");
	const moved = { ...e, TRANSCRIPTS_FOLDER: "content/docs/transcripts" };
	const r = await worker.fetch(new Request("https://w/api/file?path=" + encodeURIComponent("content/docs/transcripts/z.md"), { method: "PUT", body: "z", headers: { Authorization: "Bearer v", "If-None-Match": "*" } }), moved);
	assert.equal(r.status, 200, "TRANSCRIPTS_FOLDER moves it");
});

test("PUT /api/file also takes ARTICLES_TOKEN, only to make a new note in docs/articles/", async () => {
	const e = { WR1T3R_TOKEN: "t", ARTICLES_TOKEN: "a", VAULT: fakeBucket({ "docs/articles/old.md": "old", "content/a.md": "A" }) };
	const put = (path, headers = { "If-None-Match": "*" }, token = "a") =>
		worker.fetch(new Request("https://w/api/file?path=" + encodeURIComponent(path), { method: "PUT", body: "# Hi", headers: { Authorization: "Bearer " + token, ...headers } }), e);
	const r = await put("docs/articles/2026-11-30 A story.md");
	assert.equal(r.status, 200);
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("docs/articles/2026-11-30 A story.md").body), "# Hi");
	// (A create over an existing note is a 412 from the store itself; test/storage.test.js.)
	assert.equal((await put("docs/articles/old.md", { "If-Match": "e-docs/articles/old.md" })).status, 401, "no replacing");
	assert.equal((await put("content/b.md")).status, 401, "nowhere else");
	assert.equal((await put("docs/articles/../x.md")).status, 401);
	assert.equal((await put("docs/articlesX/x.md")).status, 401);
	const del = await worker.fetch(new Request("https://w/api/file?path=docs%2Farticles%2Fold.md", { method: "DELETE", headers: { Authorization: "Bearer a", "If-Match": "e-docs/articles/old.md" } }), e);
	assert.equal(del.status, 401, "no deleting");
	const files = await worker.fetch(new Request("https://w/api/files", { headers: { Authorization: "Bearer a" } }), e);
	assert.equal(files.status, 401, "no listing");
	assert.equal((await put("docs/articles/n.md", undefined, "t")).status, 200, "WR1T3R_TOKEN still works");
	const moved = { ...e, ARTICLES_FOLDER: "Reading/Saved" };
	const r2 = await worker.fetch(new Request("https://w/api/file?path=" + encodeURIComponent("Reading/Saved/x.md"), { method: "PUT", body: "x", headers: { Authorization: "Bearer a", "If-None-Match": "*" } }), moved);
	assert.equal(r2.status, 200, "ARTICLES_FOLDER moves it");
});

test("ASSISTANT_TOKEN lists, reads and writes notes in content/assistant/ only", async () => {
	const files = {
		"content/assistant/owners-manual.md": "me",
		"content/assistant/routines/morning.md": "am",
		"content/daily/2026-12-30.md": "day",
		"content/health/2026-12-30 Health.md": "steps",
		"content/assistantX/x.md": "x",
		"Content/assistant/y.md": "y",
		"content/assistant/p.png": "PNG",
	};
	const e = { WR1T3R_TOKEN: "t", ASSISTANT_TOKEN: "s", ARTICLES_TOKEN: "a", VAULT: fakeBucket(files) };
	const as = (path, init = {}, token = "s") => worker.fetch(new Request("https://w" + path, { ...init, headers: { Authorization: "Bearer " + token, ...init.headers } }), e);
	const put = (path, headers) => as("/api/file?path=" + encodeURIComponent(path), { method: "PUT", body: "new", headers });
	const read = (paths) => as("/api/files/read", { method: "POST", body: JSON.stringify({ paths }) });

	const list = await as("/api/files");
	assert.equal(list.status, 200);
	assert.deepEqual((await list.json()).files.map((f) => f.path), ["content/assistant/owners-manual.md", "content/assistant/routines/morning.md"], "only its folder's notes");

	const r = await read(["content/assistant/owners-manual.md"]);
	assert.equal(r.status, 200);
	assert.equal(Buffer.from((await r.json()).files[0].data, "base64").toString(), "me");
	for (const p of ["content/daily/2026-12-30.md", "content/health/2026-12-30 Health.md", "content/assistantX/x.md", "Content/assistant/y.md", "content/assistant/../daily/2026-12-30.md"])
		assert.equal((await read([p])).status, 400, "can't read " + p);
	assert.equal((await read(["content/assistant/owners-manual.md", "content/daily/2026-12-30.md"])).status, 400, "one path outside fails the batch");

	assert.equal((await put("content/assistant/log/2026-12-30.md", { "If-None-Match": "*" })).status, 200, "creates");
	assert.equal((await put("content/assistant/owners-manual.md", { "If-Match": "e-content/assistant/owners-manual.md" })).status, 200, "replaces with If-Match");
	// (A stale If-Match is a 412 from the store itself; test/storage.test.js.)
	assert.equal((await put("content/assistant/routines/morning.md")).status, 428, "a blind write is refused");
	for (const p of ["content/daily/new.md", "content/assistantX/new.md", "Content/assistant/new.md", "content/assistant/../daily/new.md", "content/assistant/.hidden.md"])
		assert.equal((await put(p, { "If-None-Match": "*" })).status, 400, "can't write " + p);
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("content/daily/2026-12-30.md").body), "day", "nothing outside changed");

	const del = await as("/api/file?path=" + encodeURIComponent("content/assistant/owners-manual.md"), { method: "DELETE", headers: { "If-Match": "e2-content/assistant/owners-manual.md" } });
	assert.equal(del.status, 401, "no deleting");
	assert.equal((await as("/api/attachments")).status, 401, "no attachments");
	assert.equal((await as("/api/attachment?path=content%2Fassistant%2Fp.png")).status, 401);
	assert.equal((await as("/api/capture", { method: "POST", body: "x" })).status, 401, "no other routes");
	assert.equal((await as("/api/backup")).status, 401);
	assert.equal((await as("/api/calendar/agenda")).status, 401);
	assert.equal((await as("/api/files", {}, "a")).status, 401, "ARTICLES_TOKEN doesn't open it");
	assert.equal((await as("/api/files", {}, "t")).status, 200, "WR1T3R_TOKEN still sees everything");
});

test("ASSISTANT_FOLDER moves the assistant's folder, and EXCLUDE still applies inside it", async () => {
	const e = { WR1T3R_TOKEN: "t", ASSISTANT_TOKEN: "s", ASSISTANT_FOLDER: "/Notes/AI", EXCLUDE: "Notes/AI/private/", VAULT: fakeBucket({ "Notes/AI/a.md": "a", "Notes/AI/private/b.md": "b", "content/assistant/c.md": "c" }) };
	const r = await worker.fetch(new Request("https://w/api/files", { headers: { Authorization: "Bearer s" } }), e);
	assert.deepEqual((await r.json()).files.map((f) => f.path), ["Notes/AI/a.md"]);
});

test("ASSISTANT_TOKEN does nothing when ASSISTANT_FOLDER is the whole vault, or when the secret is unset", async () => {
	const whole = { WR1T3R_TOKEN: "t", ASSISTANT_TOKEN: "s", ASSISTANT_FOLDER: "/", VAULT: fakeBucket({ "content/a.md": "a" }) };
	const r = await worker.fetch(new Request("https://w/api/files", { headers: { Authorization: "Bearer s" } }), whole);
	assert.equal(r.status, 500);
	const unset = { WR1T3R_TOKEN: "t", VAULT: fakeBucket({ "content/assistant/a.md": "a" }) };
	const r2 = await worker.fetch(new Request("https://w/api/files", { headers: { Authorization: "Bearer " } }), unset);
	assert.equal(r2.status, 401);
});

test("ASSISTANT_READ lets ASSISTANT_TOKEN list and read more notes, never write them", async () => {
	const files = {
		"content/assistant/dashboard.md": "dash",
		"content/docs/Critical Tasks.md": "crit",
		"content/docs/To Do's.md": "todo",
		"content/docs/Shopping.md": "milk",
		"content/Daily/2026-12-30.md": "day",
		"content/Daily/2026-12-30 Health.md": "steps",
		"content/Daily/old/2026-01-01.md": "nested",
		"content/daily/2026-12-29.md": "lower",
		"content/People/Mom/Meds/2026-12-30 meds.md": "meds",
	};
	const e = { ASSISTANT_TOKEN: "s", ASSISTANT_READ: "content/docs/Critical Tasks.md, content/docs/To Do's.md, content/Daily/????-??-??.md, content/notes/", VAULT: fakeBucket({ ...files, "content/notes/a.md": "n" }) };
	const as = (path, init = {}) => worker.fetch(new Request("https://w" + path, { ...init, headers: { Authorization: "Bearer s", ...init.headers } }), e);
	const read = (paths) => as("/api/files/read", { method: "POST", body: JSON.stringify({ paths }) });

	const list = await (await as("/api/files")).json();
	assert.deepEqual(list.files.map((f) => f.path), ["content/Daily/2026-12-30.md", "content/assistant/dashboard.md", "content/docs/Critical Tasks.md", "content/docs/To Do's.md", "content/notes/a.md"]);

	const r = await read(["content/docs/To Do's.md", "content/Daily/2026-12-30.md", "content/notes/a.md"]);
	assert.equal(r.status, 200);
	assert.deepEqual((await r.json()).files.map((f) => Buffer.from(f.data, "base64").toString()), ["todo", "day", "n"]);
	for (const p of ["content/Daily/2026-12-30 Health.md", "content/Daily/old/2026-01-01.md", "content/daily/2026-12-29.md", "content/docs/Shopping.md", "content/People/Mom/Meds/2026-12-30 meds.md"])
		assert.equal((await read([p])).status, 400, "can't read " + p);

	for (const p of ["content/docs/To Do's.md", "content/Daily/2026-12-30.md", "content/Daily/2026-12-31.md", "content/notes/b.md"]) {
		const w = await as("/api/file?path=" + encodeURIComponent(p), { method: "PUT", body: "x", headers: p.endsWith("31.md") || p.endsWith("b.md") ? { "If-None-Match": "*" } : { "If-Match": "e-" + p } });
		assert.equal(w.status, 400, "can't write " + p);
	}
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("content/docs/To Do's.md").body), "todo");
	assert.equal(e.VAULT.map.has("content/Daily/2026-12-31.md"), false);
});

test("POST /api/assistant/daily adds to today's daily note, made from the template, and nothing else", async () => {
	const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
	const e = {
		ASSISTANT_TOKEN: "s",
		VAULT: fakeBucket({ "content/_templates/daily.md": "---\ndate: <% tp.date.now(\"YYYY-MM-DD\") %>\n---\n# <% tp.file.title %>\n", "content/daily/2026-01-01.md": "old", [`content/daily/${day} Health.md`]: "steps" }),
	};
	const add = (text, token = "s") => worker.fetch(new Request("https://w/api/assistant/daily", { method: "POST", body: JSON.stringify({ text }), headers: { Authorization: "Bearer " + token } }), e);
	const r = await add("- [ ] call Sam #todo");
	assert.equal(r.status, 200);
	const out = await r.json();
	assert.equal(out.path, `content/daily/${day}.md`);
	assert.equal(out.created, true);
	const made = new TextDecoder().decode(e.VAULT.map.get(out.path).body);
	assert.equal(made, `---\ndate: ${day}\n---\n# ${day}\n\n## From the assistant\n- [ ] call Sam #todo\n`);
	assert.equal((await (await add("- noted")).json()).created, false);
	assert.ok(new TextDecoder().decode(e.VAULT.map.get(out.path).body).endsWith("- [ ] call Sam #todo\n- noted\n"));
	assert.equal(new TextDecoder().decode(e.VAULT.map.get(`content/daily/${day} Health.md`).body), "steps", "health note untouched");
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("content/daily/2026-01-01.md").body), "old");
	assert.equal((await add("")).status, 400);
	assert.equal((await add("x", "nope")).status, 401);
	const other = await worker.fetch(new Request("https://w/api/assistant/daily", { method: "POST", body: "{}", headers: { Authorization: "Bearer c" } }), { ...e, CAPTURE_TOKEN: "c" });
	assert.equal(other.status, 401, "other narrow tokens don't open it");
});

test("POST /api/assistant/todo adds task lines to the To Do's note only", async () => {
	const e = { ASSISTANT_TOKEN: "s", ASSISTANT_HEADING: "## From Apollo", VAULT: fakeBucket({ "content/docs/To Do's.md": "- [ ] old #todo\n", "content/docs/Critical Tasks.md": "- [ ] c #crit\n" }) };
	const post = (text, path = "/api/assistant/todo") => worker.fetch(new Request("https://w" + path, { method: "POST", body: JSON.stringify({ text }), headers: { Authorization: "Bearer s" } }), e);
	const r = await post("- [ ] buy filter\n- [ ] call Sam #crit 📅 2026-12-30");
	assert.equal(r.status, 200);
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("content/docs/To Do's.md").body), "- [ ] old #todo\n- [ ] buy filter #todo\n- [ ] call Sam #crit 📅 2026-12-30\n");
	assert.equal((await post("just a note")).status, 400, "tasks only");
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("content/docs/Critical Tasks.md").body), "- [ ] c #crit\n", "other lists untouched");
	const d = await (await post("- noted", "/api/assistant/daily")).json();
	assert.ok(new TextDecoder().decode(e.VAULT.map.get(d.path).body).includes("## From Apollo\n- noted\n"), "ASSISTANT_HEADING names the daily section");
});

test("ASSISTANT_TOKEN reads every open list task and ticks one, nothing more", async () => {
	const e = {
		ASSISTANT_TOKEN: "s",
		EXCLUDE: "content/private/",
		ASSISTANT_TASKS_SKIP: "content/journal/",
		VAULT: fakeBucket({
			"content/projects/roof.md": "# Roof\n- [ ] call roofer #crit\n- [ ] plain\n",
			"content/docs/To Do's.md": "- [ ] buy filter #todo\n",
			"content/daily/2026-12-30 Health.md": "- [ ] meds #crit\n",
			"content/private/x.md": "- [ ] secret #crit\n",
			"content/journal/j.md": "- [ ] journal #todo\n",
		}),
	};
	const as = (path, init = {}) => worker.fetch(new Request("https://w" + path, { ...init, headers: { Authorization: "Bearer s", ...init.headers } }), e);
	const r = await as("/api/assistant/tasks");
	assert.equal(r.status, 200);
	const { tasks } = await r.json();
	assert.deepEqual(tasks.map((t) => t.text), ["call roofer #crit", "buy filter #todo"], "no health, excluded or skipped notes");
	const done = (body) => as("/api/assistant/done", { method: "POST", body: JSON.stringify(body) });
	const ok = await done({ path: "content/projects/roof.md", line: 1, text: "call roofer #crit" });
	assert.equal(ok.status, 200);
	assert.match(new TextDecoder().decode(e.VAULT.map.get("content/projects/roof.md").body), /^# Roof\n- \[x\] call roofer #crit ✅ \d{4}-\d{2}-\d{2}\n- \[ \] plain\n$/);
	assert.equal((await done({ path: "content/projects/roof.md", line: 1, text: "call roofer #crit" })).status, 404, "its words changed, so it's not found again");
	assert.equal((await done({ path: "content/projects/roof.md", text: "plain" })).status, 400, "untagged");
	for (const path of ["content/daily/2026-12-30 Health.md", "content/private/x.md", "content/journal/j.md", "content/x.png"])
		assert.equal((await done({ path, text: "meds #crit" })).status, 400, path);
	assert.equal(new TextDecoder().decode(e.VAULT.map.get("content/daily/2026-12-30 Health.md").body), "- [ ] meds #crit\n");
});

test("ASSISTANT_TOKEN may read and add calendar events, never delete or import", async () => {
	const e = { ASSISTANT_TOKEN: "s", VAULT: fakeBucket({}) };
	const as = (path, method = "GET") => worker.fetch(new Request("https://w" + path, { method, headers: { Authorization: "Bearer s" }, ...(method === "POST" ? { body: "{}" } : {}) }), e);
	// Not set up here, so the calendar route itself answers 404, past the key check.
	assert.equal((await as("/api/calendar/events?from=2026-12-30&to=2026-12-31")).status, 404);
	assert.equal((await as("/api/calendar/events", "POST")).status, 404);
	assert.equal((await as("/api/calendar/events?calendar=c&id=i", "DELETE")).status, 401);
	assert.equal((await as("/api/calendar/import", "POST")).status, 401);
});

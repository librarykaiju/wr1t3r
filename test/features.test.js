import { test } from "node:test";
import assert from "node:assert/strict";
import { readSettings, writeSettings, cleanFolder, commandArea, settingsPath, FEATURE_AREAS, FOLDER_SETTINGS, SETTINGS_BODY } from "../src/features.js";

const defaults = readSettings("");

test("no Settings note means everything on and today's folders", () => {
	assert.ok(FEATURE_AREAS.every((a) => defaults.features[a.id] === (a.auto ? null : true)));
	assert.deepEqual(defaults.folders, { inbox: "Inbox.md", uploads: "uploads/", clippings: "docs/clippings/", compiled: "compiled/", lists: "docs/" });
	assert.deepEqual(readSettings("just text, no properties"), defaults);
});

test("only false turns an area off; folders are cleaned", () => {
	const s = readSettings("---\nfeatures:\n  health: false\n  media: no\n  calendar: 0\nfolders:\n  uploads: /Imports\n  inbox: Captures/Inbox\n  clippings: ../escape/\n---\n");
	assert.equal(s.features.health, false);
	assert.equal(s.features.calendar, true, "only false counts");
	assert.equal(s.folders.uploads, "Imports/");
	assert.equal(s.folders.inbox, "Captures/Inbox.md");
	assert.equal(s.folders.clippings, "docs/clippings/", "a path climbing out falls back to the default");
});

test("written settings leave out defaults and read back the same", () => {
	const want = { features: { ...defaults.features, health: false, ocr: false }, folders: { ...defaults.folders, lists: "Tasks/" }, icons: {}, layout: "classic" };
	const text = writeSettings("", want);
	assert.equal(text, `---\nfeatures:\n  health: false\n  ocr: false\nfolders:\n  lists: Tasks/\n---\n${SETTINGS_BODY}`);
	assert.deepEqual(readSettings(text), want);
	assert.equal(writeSettings("", defaults), `---\n---\n${SETTINGS_BODY}`);
});

test("layout: notebook tabs writes only when chosen, and cleanly turns back to classic", () => {
	assert.equal(defaults.layout, "classic");
	const want = { ...defaults, layout: "notebooks" };
	const text = writeSettings("", want);
	assert.equal(text, `---\nlayout: notebooks\n---\n${SETTINGS_BODY}`);
	assert.equal(readSettings(text).layout, "notebooks");
	assert.equal(writeSettings(text, { ...want, layout: "classic" }), `---\n---\n${SETTINGS_BODY}`);
	assert.equal(readSettings("---\nlayout: something-else\n---\n").layout, "classic");
	const back = writeSettings("---\ntitle: Mine\nlayout: notebooks\nfeatures:\n  health: false\n---\n", { ...defaults, layout: "classic" });
	assert.equal(back, "---\ntitle: Mine\n---\n");
});

test("rewriting keeps other properties and the body, and replaces the old blocks", () => {
	const text = "---\ntitle: Mine\nfeatures:\n  media: false\n  health: false\nfolders:\n  uploads: X/\ntags: [a]\n---\nMy notes.\n";
	const out = writeSettings(text, { features: { ...defaults.features, media: false }, folders: defaults.folders });
	assert.equal(out, "---\ntitle: Mine\ntags: [a]\nfeatures:\n  media: false\n---\nMy notes.\n");
});

test("folder icons are written and read back, and replaced on rewrite", () => {
	const want = { ...defaults, icons: { Drafts: "✏️", "Story: one/Old": "📦" } };
	const text = writeSettings("", want);
	assert.equal(text, `---\nicons:\n  "Drafts": "✏️"\n  "Story: one/Old": "📦"\n---\n${SETTINGS_BODY}`);
	assert.deepEqual(readSettings(text).icons, want.icons);
	assert.equal(writeSettings(text, { ...defaults, icons: { Drafts: "🌸" } }), `---\nicons:\n  "Drafts": "🌸"\n---\n${SETTINGS_BODY}`);
	assert.deepEqual(readSettings("---\nicons:\n  Drafts: a very long word indeed\n  /Ideas/: 💡\n---\n").icons, { Ideas: "💡" });
});

test("odd folder names are quoted so they read back", () => {
	const want = { features: defaults.features, folders: { ...defaults.folders, uploads: "Files: imported/" } };
	assert.deepEqual(readSettings(writeSettings("", want)).folders.uploads, "Files: imported/");
});

test("cleanFolder", () => {
	assert.equal(cleanFolder("uploads", ""), "uploads/");
	assert.equal(cleanFolder("uploads", " a\\b "), "a/b/");
	assert.equal(cleanFolder("inbox", "Inbox.MD"), "Inbox.MD");
	assert.equal(cleanFolder("inbox", "/"), "Inbox.md");
	assert.equal(cleanFolder("nope", "x"), null);
	assert.ok(FOLDER_SETTINGS.every((s) => cleanFolder(s.id, s.dflt) === s.dflt));
});

test("commands map to their areas; core commands to none", () => {
	assert.equal(commandArea("Open storyboard"), "longform");
	assert.equal(commandArea("New project"), "longform");
	assert.equal(commandArea("Log food"), "health");
	assert.equal(commandArea("New comic log"), "media");
	assert.equal(commandArea("New note"), null);
});

test("the Settings note sits beside Home unless one exists", () => {
	assert.equal(settingsPath(["content/a.md"], "content/_wr1t3r/"), "content/_wr1t3r/Settings.md");
	assert.equal(settingsPath(["x/_wr1t3r/settings.md", "content/a.md"], "content/_wr1t3r/"), "x/_wr1t3r/settings.md");
});

test("the website is unset until someone picks, and both picks are written", () => {
	assert.equal(defaults.features.website, null);
	for (const on of [true, false]) {
		const text = writeSettings("", { ...defaults, features: { ...defaults.features, website: on } });
		assert.equal(text, `---\nfeatures:\n  website: ${on}\n---\n${SETTINGS_BODY}`);
		assert.equal(readSettings(text).features.website, on);
	}
	assert.equal(readSettings("---\nfeatures:\n  website: maybe\n---\n").features.website, null);
	assert.equal(commandArea("Add this note to my website"), "website");
});

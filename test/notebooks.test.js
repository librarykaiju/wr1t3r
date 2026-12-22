import { test } from "node:test";
import assert from "node:assert/strict";
import { NOTEBOOKS, notebookById, notebookForArea, notebookAreas, notebookAvailable, visibleNotebooks, notebookSections, noteInNotebook } from "../src/notebooks.js";
import { FEATURE_AREAS } from "../src/features.js";

const allOn = Object.fromEntries(FEATURE_AREAS.map((a) => [a.id, true]));
const allOff = Object.fromEntries(FEATURE_AREAS.map((a) => [a.id, false]));

test("every feature area belongs to a notebook", () => {
	assert.deepEqual(NOTEBOOKS.map((n) => n.id), ["notes", "write", "planner", "journal"]);
	for (const a of FEATURE_AREAS) {
		const id = notebookForArea(a.id);
		assert.ok(NOTEBOOKS.some((n) => n.id === id && n.areas.includes(a.id)), a.id);
	}
	assert.deepEqual(NOTEBOOKS.flatMap((n) => n.areas).sort(), FEATURE_AREAS.map((a) => a.id).sort());
	assert.equal(notebookForArea("longform"), "write");
	assert.equal(notebookForArea("daily"), "planner");
	assert.equal(notebookForArea("health"), "journal");
	assert.equal(notebookForArea("website"), "notes");
	assert.equal(notebookForArea("nope"), "notes");
});

test("notebooks hide when all their areas are off, but Notes stays", () => {
	assert.deepEqual(visibleNotebooks(allOn).map((n) => n.id), ["notes", "write", "planner", "journal"]);
	assert.deepEqual(visibleNotebooks(allOff).map((n) => n.id), ["notes"]);
	assert.equal(notebookAvailable(notebookById("write"), { ...allOn, longform: false }), false);
	assert.equal(notebookAvailable(notebookById("planner"), { ...allOn, weekly: false }), true);
	assert.deepEqual(notebookAreas("planner", { ...allOn, weekly: false }), ["daily", "monthly", "calendar", "reminders"]);
	assert.deepEqual(notebookSections("journal", FEATURE_AREAS, { ...allOn, media: false }).map((a) => a.id), ["health"]);
});

test("notes fall in each notebook's tree by default", () => {
	const ctx = { binderFolders: ["content/My Story/"], logFolders: ["content/logs/books/"] };
	const inNb = (id, path) => noteInNotebook(id, path, ctx);
	// Notes is everything.
	assert.ok(inNb("notes", "content/Projects.md"));
	// Write: project folders and their notes.
	assert.ok(inNb("write", "content/My Story/Chapter 1.md"));
	assert.ok(inNb("write", "content/My Story/_Binder.md"));
	assert.ok(!inNb("write", "content/Projects.md"));
	// Planner: daily, weekly and task lists.
	for (const p of ["content/daily/2026-12-21.md", "content/_daily/2026.12.21.md", "content/weekly/2026-W51.md", "content/docs/Critical Tasks.md", "content/docs/To Do's List.md"]) assert.ok(inNb("planner", p), p);
	assert.ok(!inNb("planner", "content/Projects.md"));
	assert.ok(!inNb("planner", "content/journal/2026-12-20.md")); // a dated journal entry isn't a daily note
	// Journal: media log folders, health/food and journal notes.
	for (const p of ["content/logs/books/Dune.md", "content/daily/2026-12-21 Health.md", "content/Medications.md", "content/Nutrition Database.md", "content/Recipes/Soup.md", "content/journal/2026-12-21.md", "content/journals/prompts/Journal Prompt - Quiet.md", "content/reviews/2026-12 Review.md"]) assert.ok(inNb("journal", p), p);
	assert.ok(!inNb("journal", "content/Projects.md"));
	assert.ok(!inNb("journal", "content/daily/2026-12-21.md"));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { NOTEBOOKS, notebookById, notebookForArea, notebookAreas, notebookAvailable, visibleNotebooks, notebookSections } from "../src/notebooks.js";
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

import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanAddition, appendToSection, ASSISTANT_HEADING } from "../src/assistantdaily.js";

test("appendToSection makes the assistant's section at the end the first time", () => {
	assert.equal(appendToSection("# 2026-12-30\n\nmy notes\n", "- [ ] call Sam #todo"), `# 2026-12-30\n\nmy notes\n\n${ASSISTANT_HEADING}\n- [ ] call Sam #todo\n`);
	assert.equal(appendToSection("", "x"), `${ASSISTANT_HEADING}\nx\n`);
});

test("appendToSection adds to the end of an existing section, before the next heading", () => {
	const note = `# day\n${ASSISTANT_HEADING}\n- one\n\n## Later\nmine\n`;
	assert.equal(appendToSection(note, "- two"), `# day\n${ASSISTANT_HEADING}\n- one\n- two\n\n## Later\nmine\n`);
	const sub = `${ASSISTANT_HEADING}\n- one\n### detail\n- a\n`;
	assert.equal(appendToSection(sub, "- two"), `${ASSISTANT_HEADING}\n- one\n### detail\n- a\n- two\n`, "### stays inside the section");
});

test("appendToSection keeps the note's own text and line endings", () => {
	const note = "---\ndate: x\n---\r\n".replace(/\n/g, "\r\n").replace(/\r\r/g, "\r") + "body\r\n";
	const out = appendToSection(note, "- a");
	assert.ok(out.startsWith(note.replace(/\s+$/, "")));
	assert.ok(!/[^\r]\n/.test(out), "CRLF throughout");
});

test("cleanAddition refuses empty or huge text and keeps headings inside the section", () => {
	assert.equal(cleanAddition("  \n "), null);
	assert.equal(cleanAddition("x".repeat(20001)), null);
	assert.equal(cleanAddition("# Big\n## Mid\n### small\nok"), "### Big\n### Mid\n### small\nok");
	assert.equal(cleanAddition("a\r\nb\n\n"), "a\nb");
});

import { headingFrom, cleanTasks, appendTasks } from "../src/assistantdaily.js";

test("headingFrom takes a ## heading and nothing else", () => {
	assert.equal(headingFrom("## From Apollo"), "## From Apollo");
	assert.equal(headingFrom(""), ASSISTANT_HEADING);
	assert.equal(headingFrom("# Big"), ASSISTANT_HEADING);
	assert.equal(headingFrom("### small"), ASSISTANT_HEADING);
	assert.equal(appendToSection("x\n", "- a", "## From Apollo"), "x\n\n## From Apollo\n- a\n");
});

test("cleanTasks takes open task lines only and tags untagged ones #todo", () => {
	assert.equal(cleanTasks("- [ ] call Sam\n- [ ] fix roof #crit 📅 2026-12-30\n"), "- [ ] call Sam #todo\n- [ ] fix roof #crit 📅 2026-12-30");
	assert.equal(cleanTasks("- [ ] renew card 📅 2027-01-04"), "- [ ] renew card #todo 📅 2027-01-04");
	assert.equal(cleanTasks("- [ ] a\nsome note"), null, "a non-task line refuses the lot");
	assert.equal(cleanTasks("- [x] done"), null);
	assert.equal(cleanTasks("## Heading"), null);
	assert.equal(cleanTasks(""), null);
});

test("appendTasks adds to the end and keeps the note's text", () => {
	assert.equal(appendTasks("# To Do's\n- [ ] old #todo\n\n", "- [ ] new #todo"), "# To Do's\n- [ ] old #todo\n- [ ] new #todo\n");
	assert.equal(appendTasks("", "- [ ] new #todo"), "- [ ] new #todo\n");
});

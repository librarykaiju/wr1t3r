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

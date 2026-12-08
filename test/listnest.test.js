import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { markdown, markdownLanguage, insertNewlineContinueMarkup } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { nestItem, unnestItem, continueOutline, parseItem, emptyNestedItem } from "../src/listnest.js";
import { syntaxTree } from "@codemirror/language";

// "|" marks the cursor.
const stateOf = (doc) => {
	const at = doc.indexOf("|");
	const s = EditorState.create({ doc: doc.replace("|", ""), selection: { anchor: at }, extensions: markdown({ base: markdownLanguage, extensions: [emptyNestedItem] }) });
	ensureSyntaxTree(s, 1e9);
	return s;
};
const run = (cmd, doc) => {
	let s = stateOf(doc);
	const ran = cmd({ state: s, dispatch: (tr) => { s = tr.state; } });
	if (!ran) return null;
	const h = s.selection.main.head;
	return s.sliceDoc(0, h) + "|" + s.sliceDoc(h);
};

test("Tab under a numbered item makes a bullet", () => {
	assert.equal(run(nestItem, "1. Eggs\n2. |"), "1. Eggs\n\t- |");
	assert.equal(run(nestItem, "1. Eggs\n2. Mi|lk"), "1. Eggs\n\t- Mi|lk");
	// The numbers after it close up again.
	assert.equal(run(nestItem, "1. Eggs\n2. |\n3. Milk\n4. Flour"), "1. Eggs\n\t- |\n2. Milk\n3. Flour");
});

test("Tab joins items already nested there, in their style", () => {
	assert.equal(run(nestItem, "1. Eggs\n\ta. Brown\n2. |"), "1. Eggs\n\ta. Brown\n\tb. |");
	assert.equal(run(nestItem, "1. Eggs\n\t1. Brown\n2. |"), "1. Eggs\n\t1. Brown\n\t2. |");
	assert.equal(run(nestItem, "1. Eggs\n\t- Brown\n2. |"), "1. Eggs\n\t- Brown\n\t- |");
	assert.equal(run(nestItem, "1. Eggs\n\ti. Brown\n\tii. White\n2. |"), "1. Eggs\n\ti. Brown\n\tii. White\n\tiii. |");
});

test("Tab is left alone where there's nothing to nest under", () => {
	assert.equal(run(nestItem, "1. |"), null);
	assert.equal(run(nestItem, "- Eggs\n- |"), null); // bullets indent as usual
	assert.equal(run(nestItem, "Some text|"), null);
	assert.equal(run(nestItem, "Intro\n1. |"), null);
});

test("Shift-Tab brings an item back out with the next marker", () => {
	assert.equal(run(unnestItem, "1. Eggs\n\t- |"), "1. Eggs\n2. |");
	assert.equal(run(unnestItem, "1. Eggs\n\ta. Brown\n\tb. |"), "1. Eggs\n\ta. Brown\n2. |");
	assert.equal(run(unnestItem, "- Eggs\n\t1. |"), "- Eggs\n- |");
	// Numbers after it move up to make room.
	assert.equal(run(unnestItem, "1. Eggs\n\t- |\n2. Milk"), "1. Eggs\n2. |\n3. Milk");
	assert.equal(run(unnestItem, "1. |"), null);
});

test("Enter continues nested letters and roman numerals", () => {
	assert.equal(run(continueOutline, "1. Eggs\n\ta. Brown|"), "1. Eggs\n\ta. Brown\n\tb. |");
	assert.equal(run(continueOutline, "1. Eggs\n\tA) Brown|"), "1. Eggs\n\tA) Brown\n\tB) |");
	assert.equal(run(continueOutline, "1. Eggs\n\ti. Brown|"), "1. Eggs\n\ti. Brown\n\tii. |");
	assert.equal(run(continueOutline, "1. Eggs\n\tiii. Brown|"), "1. Eggs\n\tiii. Brown\n\tiv. |");
	assert.equal(run(continueOutline, "1. Eggs\n\tIX. Brown|"), "1. Eggs\n\tIX. Brown\n\tX. |");
	// "h." then "i." is a letter, so "j." comes next.
	assert.equal(run(continueOutline, "1. Eggs\n\th. Brown\n\ti. White|"), "1. Eggs\n\th. Brown\n\ti. White\n\tj. |");
	// Splitting an item in the middle; the letters after it move along.
	assert.equal(run(continueOutline, "1. Eggs\n\ta. Brown |White\n\tb. Blue"), "1. Eggs\n\ta. Brown\n\tb. |White\n\tc. Blue");
});

test("Enter on an empty nested letter ends the sublist", () => {
	assert.equal(run(continueOutline, "1. Eggs\n\ta. Brown\n\tb. |"), "1. Eggs\n\ta. Brown\n2. |");
});

test("Enter leaves numbers, bullets, top-level text and code to markdown", () => {
	assert.equal(run(continueOutline, "1. Eggs\n\t1. Brown|"), null);
	assert.equal(run(continueOutline, "1. Eggs\n\t- Brown|"), null);
	assert.equal(run(continueOutline, "a. Eggs|"), null);
	assert.equal(run(continueOutline, "Text\n\n\ta. code|"), null);
	assert.equal(run(continueOutline, "1. Eggs\n\ta.| Brown"), null);
	// Markdown's own Enter still counts on at the same level.
	assert.equal(run(insertNewlineContinueMarkup, "1. Eggs|"), "1. Eggs\n2. |");
});

test("parseItem", () => {
	assert.deepEqual(parseItem("\tb) Milk"), { indent: "\t", col: 4, bullet: null, mark: "b", close: ")", space: " ", rest: "Milk" });
	assert.equal(parseItem("Dr. Who"), null);
	assert.equal(parseItem("e.g. this"), null);
});

const nodes = (doc) => {
	const s = stateOf(doc + "|");
	const out = [];
	syntaxTree(s).iterate({ enter: (n) => { out.push(n.name); } });
	return out;
};

test("an empty bullet under a list item is a nested item, not a heading underline", () => {
	const doc = "## Learning\n1. Kinda love this guy.\n\t- ";
	assert.ok(!nodes(doc).includes("SetextHeading2"));
	assert.equal(nodes(doc).filter((n) => n === "ListItem").length, 2);
	assert.ok(!nodes("- Eggs\n\t-").includes("SetextHeading2"));
	// Outside lists, a "-" underline is still a heading.
	assert.ok(nodes("Title\n-").includes("SetextHeading2"));
	assert.ok(nodes("Title\n---").includes("SetextHeading2"));
	assert.ok(nodes("1. Item\n\t---").includes("SetextHeading2") || nodes("1. Item\n\t---").includes("HorizontalRule"));
});

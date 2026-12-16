import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { insertBracket, deleteBracketPair } from "@codemirror/autocomplete";
import { autoClose, setAutoClose } from "../src/writing.js";
import { linkSource } from "../src/linkcomplete.js";
import { vaultHost, notePath } from "../src/vault.js";

// "|" marks the cursor. Types each character as closeBrackets would see it.
const stateOf = (doc) => {
	const at = doc.indexOf("|");
	return EditorState.create({ doc: doc.replace("|", ""), selection: { anchor: at }, extensions: [markdown({ base: markdownLanguage }), autoClose] });
};
const show = (s) => { const h = s.selection.main.head; return s.sliceDoc(0, h) + "|" + s.sliceDoc(h); };
function type(doc, keys) {
	let s = stateOf(doc);
	for (const k of keys) {
		const tr = insertBracket(s, k);
		const h = s.selection.main.head;
		s = tr ? tr.state : s.update({ changes: { from: h, insert: k }, selection: { anchor: h + 1 } }).state;
	}
	return show(s);
}

test("an opening bracket adds its closer with the cursor between", () => {
	assert.equal(type("|", "("), "(|)");
	assert.equal(type("|", "["), "[|]");
	assert.equal(type("|", "{"), "{|}");
});

test("[[ makes an empty wikilink with the cursor inside", () => {
	assert.equal(type("|", "[["), "[[|]]");
	assert.equal(type("|", "[[Note]]"), "[[Note]]|");
});

test("typing the closer steps over the one it added", () => {
	assert.equal(type("|", "(x)"), "(x)|");
	assert.equal(type("|", "[text](url)"), "[text](url)|");
	assert.equal(type("- |", "[ ]"), "- [ ]|");
});

test("no closer before a word", () => {
	assert.equal(type("|word", "("), "(|word");
});

test("quotes are left to smart punctuation", () => {
	assert.equal(insertBracket(stateOf("|"), '"'), null);
	assert.equal(insertBracket(stateOf("|"), "'"), null);
});

test("Backspace in an empty pair removes both", () => {
	let s = stateOf("[|]");
	deleteBracketPair({ state: s, dispatch: (tr) => { s = tr.state; } });
	assert.equal(show(s), "|");
});

test("turned off, nothing is added", () => {
	setAutoClose(false);
	try { assert.equal(type("|", "(["), "([|"); } finally { setAutoClose(true); }
});

test("picking a note inside an auto-closed [[]] doesn't double the ]] and leaves the cursor after it", () => {
	const host = { paths: () => ["Here.md", "Recipes/Soup.md"], text: () => "" };
	for (const [doc, want] of [["[[So|]]", "[[Soup]]|"], ["[[So|", "[[Soup]]|"]]) {
		const at = doc.indexOf("|");
		let state = EditorState.create({ doc: doc.replace("|", ""), selection: { anchor: at }, extensions: [vaultHost.of(host), notePath.of("Here.md")] });
		const result = linkSource({ state, pos: at });
		const soup = result.options.find((o) => o.label === "Soup");
		const view = { get state() { return state; }, dispatch: (spec) => { state = state.update(spec).state; } };
		soup.apply(view, soup, result.from, at);
		assert.equal(show(state), want);
	}
});

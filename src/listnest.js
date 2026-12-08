// Nesting list items the way a word processor does. Tab on a numbered item
// nests it under the item above as a "- " bullet, or in the style of the
// items already nested there ("a.", "i.", "1." ...). Shift-Tab brings it back
// out with the next marker of the list it rejoins. Enter on a nested "a." or
// "iv." item continues the letters or roman numerals, which markdown itself
// doesn't know as lists. Numbers that follow are kept in sequence.

import { EditorSelection } from "@codemirror/state";
import { syntaxTree } from "@codemirror/language";
import { completionStatus, hasNextSnippetField, hasPrevSnippetField } from "@codemirror/autocomplete";

const ITEM = /^([ \t]*)(?:([-+*])|(\d{1,9}|[a-zA-Z]|[ivxlcdm]+|[IVXLCDM]+)([.)]))([ \t]+)(.*)$/;

const column = (indent) => {
	let col = 0;
	for (const ch of indent) col = ch === "\t" ? col + 4 - (col % 4) : col + 1;
	return col;
};

// A list item's parts, or null: indent, its column, the marker ("-", "3",
// "b", "iv"), its closing "." or ")", the space after it and the text.
export function parseItem(text) {
	const m = ITEM.exec(text);
	if (!m) return null;
	const [, indent, bullet, mark, close, space, rest] = m;
	return { indent, col: column(indent), bullet: bullet || null, mark: mark || null, close: close || "", space, rest };
}

const ROMAN = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
const toRoman = (n) => ROMAN.reduce((out, [v, s]) => { while (n >= v) { out += s; n -= v; } return out; }, "");
const fromRoman = (s) => {
	let n = 0, rest = s.toLowerCase();
	for (const [v, sym] of ROMAN) while (rest.startsWith(sym)) { n += v; rest = rest.slice(sym.length); }
	return !rest && n > 0 && toRoman(n) === s.toLowerCase() ? n : null;
};
const fromAlpha = (s) => [...s.toLowerCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 96, 0);
const toAlpha = (n) => { let s = ""; while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); } return s; };
const caseLike = (s, like) => (like === like.toUpperCase() ? s.toUpperCase() : s);

// Lines as an array plus a lookup from line number, so the helpers below
// work on a plain list of strings (and are easy to test).
const linesOf = (state) => {
	const out = [];
	for (let i = 1; i <= state.doc.lines; i++) out.push(state.doc.line(i).text);
	return out;
};

// The item before line i at the same depth, skipping deeper lines (its
// children and their text) and blank lines; null at the list's start.
function prevSibling(lines, i, col) {
	for (let j = i - 1; j >= 0; j--) {
		if (!lines[j].trim()) continue;
		const it = parseItem(lines[j]);
		const c = it ? it.col : column(/^[ \t]*/.exec(lines[j])[0]);
		if (c > col) continue;
		return c === col && it ? j : null;
	}
	return null;
}

// The item that line i is nested under: the nearest item above it that sits
// less deep. Null if a plain line at the same or a lower depth comes first.
function parentOf(lines, i, col) {
	for (let j = i - 1; j >= 0; j--) {
		if (!lines[j].trim()) continue;
		const it = parseItem(lines[j]);
		const c = it ? it.col : column(/^[ \t]*/.exec(lines[j])[0]);
		if (c >= col) { if (!it && c === col) return null; continue; }
		return it ? j : null;
	}
	return null;
}

// What kind of marker line i has: "bullet", "number", "alpha" or "roman",
// with its value. A lone "i", "v", "x" ... is a letter when it follows on
// from the letter before it ("h." then "i."), otherwise a roman numeral if
// it's "i" or follows on from one; any other single letter is a letter.
function kindOf(lines, i, depth = 0) {
	const it = parseItem(lines[i]);
	if (!it) return null;
	if (it.bullet) return { kind: "bullet" };
	const m = it.mark;
	if (/^\d+$/.test(m)) return { kind: "number", value: +m };
	const roman = fromRoman(m);
	if (m.length > 1) return roman ? { kind: "roman", value: roman } : null;
	const alpha = fromAlpha(m);
	if (roman) {
		const p = depth < 50 ? prevSibling(lines, i, it.col) : null;
		const prev = p != null ? kindOf(lines, p, depth + 1) : null;
		if (prev?.kind === "alpha" && prev.value + 1 === alpha) return { kind: "alpha", value: alpha };
		if (prev?.kind === "roman" && prev.value + 1 === roman) return { kind: "roman", value: roman };
		if (m.toLowerCase() === "i") return { kind: "roman", value: 1 };
	}
	return { kind: "alpha", value: alpha };
}

// The marker that follows line i's (with its "." and space), or one with
// the value given.
function markerAfter(lines, i, value) {
	const it = parseItem(lines[i]);
	const k = kindOf(lines, i);
	if (!k || k.kind === "bullet") return it.bullet + it.space.replace(/^\t+$/, " ");
	const n = value ?? k.value + 1;
	const mark = k.kind === "number" ? String(n) : caseLike(k.kind === "roman" ? toRoman(n) : toAlpha(n), it.mark);
	return mark + it.close + " ";
}

// Changes that shift the numbers (or letters) of the items after line i at
// its depth by delta, as long as they run on in sequence from start.
function renumber(state, lines, i, col, start, delta) {
	const changes = [];
	let expect = start;
	for (let j = i + 1; j < lines.length; j++) {
		if (!lines[j].trim()) continue;
		const it = parseItem(lines[j]);
		const c = it ? it.col : column(/^[ \t]*/.exec(lines[j])[0]);
		if (c > col) continue;
		if (c < col || !it || it.bullet) break;
		const k = kindOf(lines, j);
		if (!k || k.value !== expect) break;
		const line = state.doc.line(j + 1);
		const from = line.from + it.indent.length;
		changes.push({ from, to: from + it.mark.length, insert: markerAfter(lines, j, k.value + delta).slice(0, -1 - it.close.length) });
		expect++;
	}
	return changes;
}

const kindAt = (lines, i) => kindOf(lines, i)?.kind;
const busy = (state) => completionStatus(state) === "active" || hasNextSnippetField(state) || hasPrevSnippetField(state);
const oneLine = (state) => {
	const r = state.selection.main;
	return state.selection.ranges.length === 1 && state.doc.lineAt(r.from).number === state.doc.lineAt(r.to).number;
};

// Tab on an item with a number or letter: nest it under the item above,
// as a bullet unless items are already nested there.
export function nestItem({ state, dispatch }) {
	if (state.readOnly || busy(state) || !oneLine(state)) return false;
	const line = state.doc.lineAt(state.selection.main.head);
	const it = parseItem(line.text);
	if (!it || it.bullet) return false;
	const lines = linesOf(state), i = line.number - 1;
	const parent = prevSibling(lines, i, it.col);
	if (parent == null) return false;
	const indent = it.indent + "\t", col = column(indent);
	// Items already nested under the parent set the style.
	let style = null;
	for (let j = parent + 1; j < i; j++) {
		const sib = parseItem(lines[j]);
		if (sib && sib.col === col) style = j;
	}
	const marker = style != null ? markerAfter(lines, style) : "- ";
	const head = indent + marker;
	const old = it.indent.length + (it.bullet || it.mark).length + it.close.length + it.space.length;
	const changes = [{ from: line.from, to: line.from + old, insert: head }];
	const k = kindOf(lines, i);
	if (k && k.kind !== "bullet") changes.push(...renumber(state, lines, i, it.col, k.value + 1, -1));
	const cur = state.selection.main;
	const map = (pos) => Math.max(line.from + head.length, pos - old + head.length);
	dispatch(state.update({ changes, selection: EditorSelection.range(map(cur.anchor), map(cur.head)), scrollIntoView: true, userEvent: "input.indent" }));
	return true;
}

// Shift-Tab on a nested item: bring it out a level, carrying on the list it
// rejoins ("2." after "1.", "- " after "- ").
export function unnestItem({ state, dispatch }) {
	if (state.readOnly || busy(state) || !oneLine(state)) return false;
	const line = state.doc.lineAt(state.selection.main.head);
	const it = parseItem(line.text);
	if (!it || !it.col) return false;
	const lines = linesOf(state), i = line.number - 1;
	const parent = parentOf(lines, i, it.col);
	if (parent == null) return false;
	const p = parseItem(lines[parent]);
	const head = p.indent + markerAfter(lines, parent);
	const old = it.indent.length + (it.bullet || it.mark).length + it.close.length + it.space.length;
	const changes = [{ from: line.from, to: line.from + old, insert: head }];
	const k = kindOf(lines, i);
	if (k && k.kind !== "bullet") changes.push(...renumber(state, lines, i, it.col, k.value + 1, -1));
	const pk = kindOf(lines, parent);
	if (pk && pk.kind !== "bullet") changes.push(...renumber(state, lines, i, p.col, pk.value + 1, 1));
	const cur = state.selection.main;
	const map = (pos) => Math.max(line.from + head.length, pos - old + head.length);
	dispatch(state.update({ changes, selection: EditorSelection.range(map(cur.anchor), map(cur.head)), scrollIntoView: true, userEvent: "delete.dedent" }));
	return true;
}

const inCode = (state, pos) => {
	for (let n = syntaxTree(state).resolveInner(pos, 1); n; n = n.parent)
		if (/^(FencedCode|CodeBlock|HTMLBlock)$/.test(n.name)) return true;
	return false;
};

// Enter on a nested "a." or "iv." item: the next line gets the next letter
// or numeral. On an empty one, the item comes out a level instead, the way
// markdown lists end. Numbers and bullets are left to markdown's own Enter.
export function continueOutline(view) {
	const { state, dispatch } = view;
	if (state.readOnly || busy(state)) return false;
	const r = state.selection.main;
	if (state.selection.ranges.length > 1 || !r.empty) return false;
	const line = state.doc.lineAt(r.head);
	const it = parseItem(line.text);
	if (!it || !it.col || it.bullet) return false;
	const lines = linesOf(state), i = line.number - 1;
	const kind = kindAt(lines, i);
	if (kind !== "alpha" && kind !== "roman") return false;
	if (parentOf(lines, i, it.col) == null || inCode(state, line.from + it.indent.length)) return false;
	const markEnd = line.from + it.indent.length + it.mark.length + it.close.length + it.space.length;
	if (r.head < markEnd) return false;
	if (!it.rest.trim()) return unnestItem(view);
	let from = r.head;
	while (from > markEnd && /[ \t]/.test(state.sliceDoc(from - 1, from))) from--;
	const k = kindOf(lines, i);
	const insert = state.lineBreak + it.indent + markerAfter(lines, i);
	const changes = [...renumber(state, lines, i, it.col, k.value + 1, 1), { from, to: r.head, insert }];
	dispatch(state.update({ changes, selection: { anchor: from + insert.length }, scrollIntoView: true, userEvent: "input" }));
	return true;
}

export const listNestKeymap = [
	{ key: "Tab", run: nestItem, shift: unnestItem },
	{ key: "Enter", run: continueOutline },
];

// Markdown reads a bare "-" under a line of text as that line's heading
// underline, so the empty bullet Tab or Enter makes under a list item would
// turn the item above into a heading until you typed something. Inside a
// list item, a lone "-", "+" or "*" starts a nested item instead. Outside
// lists, "Title" over "-" is still a heading.
export const emptyNestedItem = {
	parseBlock: [{
		name: "EmptyNestedItem",
		parse: () => false,
		endLeaf(cx, line) {
			return line.depth === cx.depth && cx.depth > 0 && cx.parentType().name === "ListItem" &&
				/^[-+*][ \t]*$/.test(line.text.slice(line.pos));
		},
	}],
};

// Filling in appeal terms (pacing, tone, writing style, characters,
// storyline; worker/appeal.js) on book logs made before there were any, for
// Commands > Fill book appeal terms. The Worker asks the model; this decides
// which logs to ask about and writes the answer in.

import { parseFrontmatter } from "./dvpage.js";
import { setProperty } from "./bases.js";
import { APPEAL_KEYS } from "../worker/appeal.js";

const empty = (v) => v == null || (Array.isArray(v) ? !v.some((x) => String(x ?? "").trim()) : !String(v).trim());
const list = (v) => (Array.isArray(v) ? v : empty(v) ? [] : [v]).map((x) => String(x ?? "").trim()).filter(Boolean);
const one = (v) => list(v)[0] || "";

// What to send the Worker for a book log with a title and no appeal terms at
// all; null for any other note (one with even one factor filled, by hand or
// from StoryGraph, is left alone).
export function appealRequest(text) {
	const p = parseFrontmatter(text || "");
	const title = one(p.title);
	if (!title || empty(p.author) || APPEAL_KEYS.some((k) => !empty(p[k]))) return null;
	return { title, author: list(p.author), series: list(p.series), volume: one(p.volume), summary: one(p.summary), genre: list(p.genre) };
}

// The log with the terms written into each factor it has nothing in.
export function withAppeal(text, appeal) {
	const p = parseFrontmatter(text);
	let t = text;
	for (const k of APPEAL_KEYS) if (appeal?.[k]?.length && empty(p[k])) t = setProperty(t, k, appeal[k]);
	return t;
}

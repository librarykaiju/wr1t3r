// A journal post from Reader's "Send to wr1t3r" (librarykaiju/reader, the
// "Send to wr1t3r" parts of its src/index.js). Reader asks the same AI that
// writes its coverage digests for the who, what, when, where, why and how of
// a story, from the article and every other feed's article on it, and opens
// wr1t3r at #news=<payload>. The payload is the clip bookmarklet's kind
// (src/clippayload.js): "z" + base64url(deflate-raw(JSON)) or "j" +
// base64url(JSON). JSON: { v: 1, h: headline, w: { who, what, when, where,
// why, how } (text, "" for one no source answers), s: [{ t: title, u: link,
// o: outlet, d: published, as ms }], m: the model that wrote it }.
//
// The post: the note's properties (the journal template's, or a new note's),
// the news-commentary tag, a "# headline", the brief in a summary callout, an empty paragraph for the
// commentary, and a Sources callout listing every article it came from.
// src/main.js (newsFromHash) makes it in journal/, as a draft (publish:
// false unless the template says otherwise).

import { decodePayload } from "./clippayload.js";
import { parseFrontmatter } from "./dvpage.js";
import { setProperty } from "./bases.js";

// Every news post gets this tag, beside any the template gives it.
export const NEWS_TAG = "news-commentary";

export const NEWS_PARTS = [["who", "Who"], ["what", "What"], ["when", "When"], ["where", "Where"], ["why", "Why"], ["how", "How"]];

const oneLine = (v, max = 1000) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
// A web address as the URL parser writes it (spaces encoded), or "".
function webAddress(u) {
	try { const x = new URL(String(u ?? "").trim()); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch { return ""; }
}

// The payload -> { headline, parts: { who... }, sources: [{ title, url,
// outlet, at }], model }. Throws an Error saying what's wrong.
export async function readNews(payload) {
	const data = await decodePayload(payload);
	if (data?.v !== 1 || !data.w || typeof data.w !== "object" || !Array.isArray(data.s)) throw new Error("that link isn't from Reader's Send to wr1t3r");
	const sources = data.s
		.map((s) => ({ title: oneLine(s?.t, 300), url: webAddress(oneLine(s?.u, 2000)), outlet: oneLine(s?.o, 200), at: Number.isFinite(s?.d) && s.d > 0 ? s.d : null }))
		.filter((s) => s.url);
	if (!sources.length) throw new Error("that link names no article");
	const parts = Object.fromEntries(NEWS_PARTS.map(([k]) => [k, oneLine(data.w[k])]));
	const headline = oneLine(data.h, 300) || sources[0].title || "News";
	return { headline, parts, sources, model: oneLine(data.m, 100) };
}

// A headline as a note name: without the characters a file name can't have.
export function newsFileName(headline) {
	const n = String(headline).replace(/[*"\\/<>:|?#^[\]]/g, "").replace(/\s+/g, " ").trim();
	return (n.length > 100 ? n.slice(0, 100).replace(/\s+\S*$/, "") : n) || "News";
}

// Words for inside a link's [text]: brackets escaped.
const linkText = (s) => s.replace(/([[\]\\])/g, "\\$1");
const linkTarget = (u) => (/[\s()<>]/.test(u) ? `<${u.replace(/[<>]/g, encodeURIComponent)}>` : u);

function longDate(ms) {
	return new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

// The body below the properties.
export function newsBody(news) {
	const brief = NEWS_PARTS.filter(([k]) => news.parts[k]).map(([k, label]) => `> **${label}:** ${news.parts[k]}`);
	const lines = [`# ${news.headline}`, ""];
	if (brief.length) lines.push("> [!summary] Summary", ...brief.flatMap((l, i) => (i ? [">", l] : [l])), "");
	lines.push("", "");
	lines.push("> [!cite] Sources");
	for (const s of news.sources) {
		const bits = [`[${linkText(s.title || s.url)}](${linkTarget(s.url)})`];
		if (s.outlet) bits.push(s.outlet);
		if (s.at) bits.push(longDate(s.at));
		lines.push(`> - ${bits.join(", ")}`);
	}
	return lines.join("\n") + "\n";
}

// Where the commentary goes: the empty line between the two callouts.
export function commentaryAt(text) {
	const at = text.indexOf("\n\n\n> [!cite] Sources");
	return at < 0 ? text.length : at + 1;
}

// The whole note: frontmatter (a "---" block, or "") with NEWS_TAG added to
// its tags, then the body.
export function newsNote(news, frontmatter) {
	let fm = String(frontmatter || "").match(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/)?.[0] || "";
	const had = parseFrontmatter(fm).tags;
	const tags = (Array.isArray(had) ? had : String(had ?? "").split(/[,\s]+/)).map((t) => String(t ?? "").trim().replace(/^#/, "")).filter(Boolean);
	if (!tags.some((t) => t.toLowerCase() === NEWS_TAG)) tags.push(NEWS_TAG);
	fm = setProperty(fm, "tags", tags);
	return fm.replace(/\r?\n?$/, "\n") + "\n" + newsBody(news);
}

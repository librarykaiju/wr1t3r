// Appeal terms for a book: the readers' advisory words a librarian uses to
// say what a book feels like to read (Joyce Saricks' appeal factors, as
// NoveList has them): pacing, tone, writing style, characters and storyline.
// The same lists and rules as Reader's family library records
// (librarykaiju/reader, "Book records"), so a book is described the same way
// in both.
//
// No free catalog has these, so a model picks them from the fixed lists
// below, from what it knows of the book and its summary: Claude when
// ANTHROPIC_API_KEY is set (it knows far more books), else Workers AI (the AI
// binding). A book the model doesn't know and has nothing on gets no terms
// rather than guessed ones.
//
// Each factor is its own list property on a book log:
//   pacing, tone, writingStyle, characters, storyline
//
//   POST /api/media/appeal {title, author?, series?, summary?, genre?}
//     -> {appeal: {pacing: [...], ...} | null, model, reason?} (reason: why
//        there are none, for Settings > Logs)

import { HttpError } from "./util.js";

export const APPEAL = {
	pacing: ["Fast-paced", "Steady", "Leisurely", "Slow-building", "Unhurried", "Episodic"],
	tone: ["Adventurous", "Atmospheric", "Bleak", "Creepy", "Dark", "Darkly humorous", "Epic", "Funny", "Gritty", "Haunting",
		"Heartwarming", "Hopeful", "Intense", "Melancholy", "Menacing", "Moving", "Nostalgic", "Offbeat", "Playful",
		"Reflective", "Romantic", "Suspenseful", "Thought-provoking", "Upbeat", "Whimsical", "Wry"],
	writingStyle: ["Accessible", "Archaic", "Compelling", "Conversational", "Dense", "Descriptive", "Dialogue-rich", "Engaging",
		"Informative", "Lyrical", "Poetic", "Richly detailed", "Scholarly", "Spare", "Stylistically complex", "Witty"],
	characters: ["Antihero", "Complex", "Ensemble cast", "Flawed", "Larger than life", "Likeable", "Memorable villain",
		"Morally ambiguous", "Quirky", "Strong female lead", "Sympathetic", "Unreliable narrator", "Well-developed"],
	storyline: ["Action-packed", "Character-driven", "Coming-of-age", "Interconnected stories", "Intricately plotted",
		"Issue-oriented", "Mystery to solve", "Multiple perspectives", "Nonlinear", "Open-ended", "Plot-driven",
		"Political intrigue", "Quest", "Survival", "Sweeping", "Twisty", "World-building"],
};
// The log properties, in the order they're written.
export const APPEAL_KEYS = Object.keys(APPEAL);

export const APPEAL_MODEL = "claude-opus-5-5";
// Workers AI's model when there's no Anthropic key (the same one Reader uses).
const AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const SYSTEM = `You are a readers' advisory librarian. For one book in someone's reading log, you pick its appeal terms: the words a librarian uses to say what a book feels like to read (Joyce Saricks' appeal factors, as NoveList uses them), so someone can tell if it suits them.

Rules:
- Base it on what you know of this book (title, author, series) and on the summary if there is one. Describe this book, not its genre in general.
- Pick from the allowed terms only: one to three per factor, the ones that fit best. Leave a factor empty if none fits (poetry and reference books often have no characters or storyline).
- If you don't recognize the book and the summary is missing or tells you too little, set "known" to false and leave every factor empty. Never guess from the title alone.`;

const SCHEMA = {
	type: "object",
	additionalProperties: false,
	required: ["known", ...APPEAL_KEYS],
	properties: {
		known: { type: "boolean", description: "Whether you know enough about this book to describe it." },
		...Object.fromEntries(Object.entries(APPEAL).map(([k, terms]) => [k, { type: "array", items: { type: "string", enum: terms } }])),
	},
};
// Workers AI's JSON mode gives up on a schema this size with enums, so its
// schema has plain strings, the allowed terms go in the prompt, and
// cleanAppeal keeps only those.
const AI_SCHEMA = {
	type: "object",
	required: SCHEMA.required,
	properties: { known: { type: "boolean" }, ...Object.fromEntries(APPEAL_KEYS.map((k) => [k, { type: "array", items: { type: "string" } }])) },
};

const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => str(String(x ?? ""), 100)).filter(Boolean);

export function appealPrompt(book) {
	const author = list(book.author).join(", "), series = list(book.series).join(", "), genre = list(book.genre).slice(0, 8);
	const lines = [
		`Title: ${str(book.title, 300)}`,
		author && `Author: ${author}`,
		series && `Series: ${series}${book.volume ? `, book ${str(String(book.volume), 10)}` : ""}`,
		genre.length && `Genres: ${genre.join(", ")}`,
	].filter(Boolean);
	const summary = str(book.summary, 4000);
	return `${lines.join("\n")}\n\n${summary ? `<summary>\n${summary}\n</summary>` : "No summary."}\n\nPick this book's appeal terms.`;
}

// Only known factors, each one to three of its allowed terms (a model's
// "fast paced" is the list's "Fast-paced"). null when nothing's left.
export function cleanAppeal(a) {
	if (!a || typeof a !== "object") return null;
	const out = {}, key = (t) => String(t).toLowerCase().replace(/[^a-z]+/g, "");
	for (const [k, terms] of Object.entries(APPEAL)) {
		const got = Array.isArray(a[k]) ? a[k] : [];
		const named = [...new Set(got.map((t) => terms.find((x) => key(x) === key(t))).filter(Boolean))].slice(0, 3);
		if (named.length) out[k] = named;
	}
	return Object.keys(out).length ? out : null;
}

async function claudeJSON(env, user, fetchFn) {
	let res;
	try {
		res = await fetchFn("https://api.anthropic.com/v1/messages", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-api-key": String(env.ANTHROPIC_API_KEY).trim(),
				"anthropic-version": "2023-06-01",
				// If a safety check declines, the API retries on another model by itself.
				"anthropic-beta": "server-side-fallback-2026-07-01",
			},
			body: JSON.stringify({
				model: APPEAL_MODEL,
				max_tokens: 4000,
				fallbacks: "default",
				thinking: { type: "adaptive" },
				output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
				system: SYSTEM,
				messages: [{ role: "user", content: user }],
			}),
		});
	} catch (err) {
		throw new HttpError(502, `Couldn't reach the Anthropic API: ${err?.message || err}`);
	}
	const data = await res.json().catch(() => ({}));
	// A refused key fails every book the same way, so it gets its own status
	// (503) and the fill command stops at the first one.
	if (res.status === 401 || res.status === 403) throw new HttpError(503, `The Worker's ANTHROPIC_API_KEY was refused (${res.status}: ${data.error?.message || "no details"}). Set a new key with: npx wrangler secret put ANTHROPIC_API_KEY`);
	if (!res.ok) throw new HttpError(502, `The Anthropic API answered ${res.status}: ${data.error?.message || "no details"}`);
	if (data.stop_reason === "refusal") throw new HttpError(502, "The model declined to answer.");
	if (data.stop_reason === "max_tokens") throw new HttpError(502, "The model's answer was cut off.");
	const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
	try { return JSON.parse(text); } catch { throw new HttpError(502, "The model's answer wasn't readable."); }
}

async function workersAI(env, user) {
	const lists = Object.entries(APPEAL).map(([k, terms]) => `${k}: ${terms.join(", ")}`).join("\n");
	const out = await env.AI.run(AI_MODEL, {
		messages: [{ role: "system", content: `${SYSTEM}\n\nAllowed terms, by factor:\n${lists}` }, { role: "user", content: user }],
		response_format: { type: "json_schema", json_schema: AI_SCHEMA },
		max_tokens: 800,
	});
	const raw = out?.response;
	return typeof raw === "string" ? JSON.parse((/\{[\s\S]*\}/.exec(raw) || [raw])[0]) : raw;
}

// Whether there's a model to ask.
export const appealReady = (env) => !!(env.ANTHROPIC_API_KEY || env.AI);

// book: {title, author, series, volume, summary, genre} -> {appeal, model},
// appeal null when the model didn't know the book; null with no model.
export async function appealTerms(env, book, fetchFn = fetch) {
	if (!appealReady(env) || !str(book?.title, 300)) return null;
	const user = appealPrompt(book);
	const claude = !!env.ANTHROPIC_API_KEY;
	const answer = claude ? await claudeJSON(env, user, fetchFn) : await workersAI(env, user);
	if (!answer || typeof answer !== "object") throw new HttpError(502, "No answer from the model.");
	const model = claude ? APPEAL_MODEL : AI_MODEL.replace(/^@cf\/[^/]+\//, "");
	if (answer.known === false) return { appeal: null, model, reason: `${model} didn't know this book well enough` };
	const appeal = cleanAppeal(answer);
	return appeal ? { appeal, model } : { appeal: null, model, reason: `${model} answered, but with no terms from the lists` };
}

// StoryGraph's own answers (Moods, Pace, Character- or Plot-Driven?) in these
// properties: pace in Reader's words, plot or character in storyline, and
// moods as StoryGraph names them in tone (StoryGraph's moods are its own
// list, so they're kept as they are rather than forced onto this one).
const PACE_WORDS = { fast: "Fast-paced", medium: "Steady", slow: "Leisurely" };
export function storyGraphAppeal(moods, pace, driven) {
	const out = {};
	const tone = moods.filter(Boolean);
	if (tone.length) out.tone = tone;
	if (PACE_WORDS[pace]) out.pacing = [PACE_WORDS[pace]];
	if (/^plot/.test(driven)) out.storyline = ["Plot-driven"];
	else if (/^character/.test(driven)) out.storyline = ["Character-driven"];
	return out;
}

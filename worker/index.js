// wr1t3r: the Worker. Serves the built page from dist/ (static assets) and a
// small file API over the vault. The browser keeps its own copy of every note
// and syncs through this API; see src/sync.js.
//
// Settings (wrangler.toml / Cloudflare dashboard -> this Worker -> Settings):
//   WR1T3R_TOKEN   secret; any long random string, entered once on the page
//   BACKEND        "r2" (default) or "github"
//   VAULT          R2 bucket binding (backend "r2")
//   VAULT_PREFIX   key prefix of the vault inside the bucket or repo, e.g.
//                  "content/"; "" for the whole bucket or repo
//   GITHUB_TOKEN   secret (backend "github"); a fine-grained token with
//                  Contents read/write on GITHUB_REPO only
//   GITHUB_REPO    "owner/name"
//   GITHUB_BRANCH  default "main"
//   EXCLUDE        folders and files wr1t3r must never list, read or write,
//                  comma separated, e.g. "_includes/,content/404.md"; paths
//                  as the page sees them
//
// Routes (all need "Authorization: Bearer <WR1T3R_TOKEN>"). Paths are relative
// to the vault root; every note has a version (R2 etag or git blob sha) that
// writes must name, so nothing is overwritten that the caller hasn't seen.
//   GET    /api/files              -> {"files": [{path, version, size}]}
//   POST   /api/files/read         {paths: [...]} (max 25) ->
//                                  {"files": [{path, version, data (base64)} | {path, missing: true}]}
//   PUT    /api/file?path=         body = the note's bytes; header
//                                  If-Match: <version> to replace, or
//                                  If-None-Match: * to create -> {"version"}
//                                  412 {"error", "version"} if the note has moved on
//   DELETE /api/file?path=         header If-Match: <version> -> 204, 412 as above
//   GET    /api/attachments        -> {"files": [{path, version, size}]} for images,
//                                  PDFs, audio and video
//   GET    /api/attachment?path=   that file's bytes, with its Content-Type
//   PUT    /api/attachment?path=   body = a new picture's bytes (png, jpg, gif, webp,
//                                  avif, bmp; up to 20 MB); header If-None-Match: *
//                                  (pictures are only ever added) -> {"version"},
//                                  412 if the name is taken
//   GET    /api/obsidian           the vault's attachment settings from
//                                  .obsidian/app.json -> {attachmentFolderPath,
//                                  useMarkdownLinks, newLinkFormat} (those set)
//   GET    /api/fetch?url=         a public web page for the clipper -> its body and
//                                  Content-Type, and X-Final-URL after redirects
//   GET    /api/feed?url=          a site's feed for Neighbors -> its posts' titles,
//                                  links, dates and summaries; see worker/feed.js
//   GET    /api/sites?url=         a site's blogroll or a webring's members; same file
//   /api/neocities/{info,list,upload,delete}  Publish to Neocities, passed through
//                                  with the X-Neocities-Key header; see worker/neocities.js
//   /api/calendar/...              Google Calendar agenda; see worker/calendar.js
//   /api/media/...                 movie, book, music, game, comic and podcast
//                                  lookups for media notes; see worker/media.js
//   /api/usda/search?q=            USDA FoodData Central food search for the
//                                  planner's Food button; see worker/usda.js
//   POST   /api/capture           JSON {title?, text?, url?} (or plain text) -> adds
//                                  an open task to the end of the Inbox note
//                                  (CAPTURE_NOTE, default content/Inbox.md),
//                                  stamped in TIMEZONE (default America/Chicago)
//                                  -> {"path", "version"}. Also takes CAPTURE_TOKEN,
//                                  a secret that opens only this route.
//   POST   /api/health            JSON {date?, steps?, active_kcal?, sleep_min? | sleep_h?,
//                                  weight?, weight_unit?} from an iPhone Shortcut -> sets
//                                  the day's Apple Health lines in its health note (made
//                                  if need be; see src/healthpush.js); date defaults to
//                                  today in TIMEZONE -> {"path", "version"}. Also takes
//                                  HEALTH_TOKEN, a secret that opens only this route.
//   /api/push/..., /api/reminders  task reminders as notifications; see worker/push.js
//   POST   /api/transcribe         body = 16 kHz mono WAV -> a transcript with
//                                  speakers; see worker/transcribe.js
//   /api/ocr                       text read from pictures and PDFs, for search;
//                                  see worker/ocr.js
//   GET    /api/define?word=       dictionary and thesaurus; see worker/define.js
//   /api/backup                    the vault's backup to Google Drive; see worker/backup.js
//   GET    /api/reader/notes       highlights and bookmarks from Reader, fetched with
//                                  READER_NOTES_TOKEN; see worker/readernotes.js
//   PUT    /api/file?path=         (as above) also takes ARTICLES_TOKEN, a secret that opens
//                                  only this: making a new note (If-None-Match: *) inside
//                                  ARTICLES_FOLDER (default docs/articles/). Reader's Save
//                                  writes each saved article there (librarykaiju/reader,
//                                  "Saved articles in wr1t3r"). TRANSCRIPTS_TOKEN opens the
//                                  same inside TRANSCRIPTS_FOLDER (default docs/transcripts/),
//                                  for video transcripts made at home (Reader's adfinder/)
//   ASSISTANT_TOKEN                a secret for an AI assistant's own folder,
//                                  ASSISTANT_FOLDER (default content/assistant/): it opens
//                                  GET /api/files, POST /api/files/read and PUT /api/file
//                                  (create or replace, with the usual If-Match), and only
//                                  for notes inside that folder. ASSISTANT_READ adds notes it
//                                  may list and read but never write (comma separated; "*"
//                                  and "?" match within one folder level). No delete, no
//                                  attachments, no other route. It also opens
//   POST   /api/assistant/daily    JSON {text} -> adds the lines under "## From the
//                                  assistant" at the end of today's daily note (in
//                                  TIMEZONE), made from _templates/daily.md if need be
//                                  -> {"path", "version", "created"}. Adds only: nothing
//                                  already in the note changes. ASSISTANT_HEADING sets the
//                                  section's heading. See src/assistantdaily.js.
//   POST   /api/assistant/todo     JSON {text}: open task lines ("- [ ] ...") only, added
//                                  to the end of ASSISTANT_TODO (default
//                                  content/docs/To Do's.md), #todo added where a line has
//                                  neither #todo nor #crit -> {"path", "version"}. Adds only.
//   GET    /api/assistant/tasks    every open #crit and #todo task in the vault, the way
//                                  the task lists gather them (not health notes, templates
//                                  or ASSISTANT_TASKS_SKIP) -> {"today", "tasks": [{path,
//                                  line, text, due, list}]}. Read only.
//   POST   /api/assistant/done     JSON {path, text, line?}: ticks that open #crit or #todo
//                                  task ([x] and ✅ today), the only change to the note.
//                                  Never unticks. See src/assistanttasks.js.
//   GET    /api/calendar/events    and POST (add an event), as for the main token; never
//                                  DELETE or /api/calendar/import.

import { r2Backend } from "./r2.js";
import { githubBackend } from "./github.js";
import { feedApi } from "./feed.js";
import { neocitiesApi } from "./neocities.js";
import { proxyFetch } from "./fetch.js";
import { calendarApi } from "./calendar.js";
import { mediaApi } from "./media.js";
import { usdaApi } from "./usda.js";
import { transcribeApi } from "./transcribe.js";
import { pushApi, sendDue } from "./push.js";
import { ocrApi } from "./ocr.js";
import { defineApi } from "./define.js";
import { readerNotesApi } from "./readernotes.js";
import { grammarApi } from "./grammar.js";
import { backupApi, backupBehind, backupConfigured, runBackup } from "./backup.js";
import { HttpError, toBase64 } from "./util.js";
import { isNotePath, isAttachmentPath, attachmentType } from "../src/paths.js";
import { INBOX, captureEntry, appendCapture, stamp } from "../src/capture.js";
import { readPush, hasData, applyPush, healthNotePath, newHealthNote } from "../src/healthpush.js";
import { findTemplate, renderTemplate, DAILY_FOLDER } from "../src/daily.js";
import { ownFolderIn } from "../src/build.js";
import { cleanAddition, appendToSection, headingFrom, cleanTasks, appendTasks } from "../src/assistantdaily.js";
import { openTasks, tickTask, isHealthNote } from "../src/assistanttasks.js";

// Matches READ_BATCH in src/sync.js.
const READ_BATCH = 25;
// Pictures pasted or dropped into a note. No SVG: it can carry scripts.
const UPLOAD_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp"]);
const MAX_UPLOAD = 20 * 1024 * 1024;
const EVERY_MINUTE = "* * * * *";

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		if (!url.pathname.startsWith("/api/")) return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: "Not found" }, 404);
		const health = url.pathname === "/api/health" && request.method === "POST";
		const capturing = url.pathname === "/api/capture" && request.method === "POST";
		const article = isNewNoteIn(request, url, env.ARTICLES_FOLDER || ARTICLES_FOLDER);
		const transcript = isNewNoteIn(request, url, env.TRANSCRIPTS_FOLDER || TRANSCRIPTS_FOLDER);
		if (!(await authorized(request, env.WR1T3R_TOKEN))) {
			if (isAssistantRoute(request, url) && (await authorized(request, env.ASSISTANT_TOKEN))) return await assistantApi(request, env, url);
			if (!(health && (await authorized(request, env.HEALTH_TOKEN))) && !(capturing && (await authorized(request, env.CAPTURE_TOKEN))) && !(article && (await authorized(request, env.ARTICLES_TOKEN))) && !(transcript && (await authorized(request, env.TRANSCRIPTS_TOKEN)))) return json({ error: "Unauthorized" }, 401);
		}
		try {
			if (url.pathname === "/api/fetch" && request.method === "GET") return await proxyFetch(url.searchParams.get("url"), env);
			const feed = await feedApi(request, env, url);
			if (feed) return json(feed);
			const neo = await neocitiesApi(request, env, url);
			if (neo) return neo;
			const cal = await calendarApi(request, env, url);
			if (cal) return json(cal);
			const media = await mediaApi(request, env, url);
			if (media) return json(media);
			const usda = await usdaApi(request, env, url);
			if (usda) return json(usda);
			const push = await pushApi(request, env, url);
			if (push) return json(push);
			const transcript = await transcribeApi(request, env, url);
			if (transcript) return json(transcript);
			const ocr = await ocrApi(request, env, url, () => backend(env), excluded(env));
			if (ocr) return json(ocr);
			const def = await defineApi(request, env, url);
			if (def) return json(def);
			const grammar = await grammarApi(request, env, url);
			if (grammar) return json(grammar);
			const backup = await backupApi(request, env, url);
			if (backup) return json(backup);
			const readerNotes = await readerNotesApi(request, env, url);
			if (readerNotes) return json(readerNotes);
			if (health) return json(await healthPush(request, backend(env), env, excluded(env)));
			if (url.pathname === "/api/capture" && request.method === "POST") return json(await capture(request, backend(env), env, excluded(env)));
			return (await api(request, backend(env), url, excluded(env))) || json({ error: "Not found" }, 404);
		} catch (err) {
			if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, err.status);
			return json({ error: String(err?.message || err) }, 500);
		}
	},
	// [triggers] in wrangler.toml: every minute, task reminders that are due,
	// plus another batch of the Google Drive backup while it's behind; the
	// hourly one, a batch of the backup.
	async scheduled(event, env, ctx) {
		if (event.cron === EVERY_MINUTE) {
			ctx.waitUntil(sendDue(env));
			// Leaves room in the run's subrequests for the reminders.
			ctx.waitUntil(backupBehind(env).then((behind) => behind && runBackup(env, Date.now(), Math.min(Number(env.BACKUP_CALLS) || 45, 30))));
		} else if (backupConfigured(env)) ctx.waitUntil(runBackup(env));
	},
};

// A new note inside ARTICLES_FOLDER, the one thing ARTICLES_TOKEN opens: a
// create (never a replace or a delete), so Reader can only add articles.
// TRANSCRIPTS_TOKEN is the same for TRANSCRIPTS_FOLDER: the homelab's
// transcriber (Reader's adfinder/) adds a note for each video transcribed.
const ARTICLES_FOLDER = "docs/articles/";
const TRANSCRIPTS_FOLDER = "docs/transcripts/";
function isNewNoteIn(request, url, folderSetting) {
	if (url.pathname !== "/api/file" || request.method !== "PUT" || request.headers.get("If-None-Match") !== "*" || request.headers.has("If-Match")) return false;
	let folder = String(folderSetting).trim().replace(/^\/+/, "");
	if (!folder.endsWith("/")) folder += "/";
	const path = url.searchParams.get("path") || "";
	return folder !== "/" && path.startsWith(folder) && isNotePath(path);
}

// ASSISTANT_TOKEN's routes: list, read and write notes, inside
// ASSISTANT_FOLDER only. Everything else that folder's notes don't pass
// through counts as excluded, so the list leaves it out and a read or write
// of it is refused, the same way EXCLUDE works. The match is exact-case:
// R2 keys are, so "Content/assistant/x.md" is another note, outside.
const ASSISTANT_FOLDER = "content/assistant/";
function isAssistantRoute(request, url) {
	const m = request.method;
	const p = url.pathname;
	return (p === "/api/files" && m === "GET") || (p === "/api/files/read" && m === "POST") || (p === "/api/file" && m === "PUT")
		|| ((p === "/api/assistant/daily" || p === "/api/assistant/todo" || p === "/api/assistant/done") && m === "POST")
		|| (p === "/api/assistant/tasks" && m === "GET")
		// Google Calendar through the Worker's own sign-in: read events and add
		// one. Never delete or import.
		|| (p === "/api/calendar/events" && (m === "GET" || m === "POST"));
}
function assistantFolder(env) {
	let folder = String(env.ASSISTANT_FOLDER || ASSISTANT_FOLDER).trim().replace(/^\/+/, "");
	if (!folder.endsWith("/")) folder += "/";
	return folder;
}
async function assistantApi(request, env, url) {
	const folder = assistantFolder(env);
	if (folder === "/") return json({ error: "ASSISTANT_FOLDER can't be the whole vault" }, 500);
	const isExcluded = excluded(env);
	const readable = request.method === "PUT" ? () => false : readOnlyMatcher(env.ASSISTANT_READ);
	const outside = (path) => isExcluded(path) || !(String(path).startsWith(folder) || readable(String(path)));
	try {
		if (url.pathname === "/api/assistant/daily") return json(await assistantDaily(request, backend(env), env, isExcluded));
		if (url.pathname === "/api/assistant/todo") return json(await assistantTodo(request, backend(env), env, isExcluded));
		if (url.pathname === "/api/assistant/tasks") return json(await assistantTasks(backend(env), env, isExcluded));
		if (url.pathname === "/api/assistant/done") return json(await assistantDone(request, backend(env), env, isExcluded));
		if (url.pathname === "/api/calendar/events") return json(await calendarApi(request, env, url));
		return (await api(request, backend(env), url, outside)) || json({ error: "Not found" }, 404);
	} catch (err) {
		if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, err.status);
		return json({ error: String(err?.message || err) }, 500);
	}
}

// ASSISTANT_READ as a test: each entry is a note path, a folder (ends in
// "/", everything under it), or a pattern where "*" is any run of characters
// and "?" one character, neither crossing a "/" ("content/Daily/????-??-??.md"
// is the daily notes but not "2026-12-30 Health.md" beside them). Exact case,
// like the folder.
function readOnlyMatcher(setting) {
	const entries = String(setting || "")
		.split(",")
		.map((e) => e.trim().replace(/^\/+/, ""))
		.filter(Boolean);
	const tests = entries.map((e) => {
		if (e.endsWith("/")) return (p) => p.startsWith(e);
		if (!/[*?]/.test(e)) return (p) => p === e;
		const re = new RegExp("^" + e.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]") + "$");
		return (p) => re.test(p);
	});
	return (path) => tests.some((t) => t(path));
}

function backend(env) {
	const prefix = env.VAULT_PREFIX || "";
	if ((env.BACKEND || "r2") === "github") return githubBackend(env, prefix);
	if (!env.VAULT) throw new HttpError(500, "No VAULT bucket bound");
	return r2Backend(env.VAULT, prefix);
}

// Returns a test for paths inside an EXCLUDE folder, or naming an EXCLUDE
// file (an entry with an extension, like "content/404.md"). Matching ignores
// case, since some devices' file systems do too.
function excluded(env) {
	const entries = (env.EXCLUDE || "")
		.split(",")
		.map((f) => f.trim().replace(/^\/+/, "").toLowerCase())
		.filter(Boolean);
	const files = new Set(entries.filter((f) => /\.[a-z0-9]+$/.test(f)));
	const folders = entries.filter((f) => !files.has(f)).map((f) => (f.endsWith("/") ? f : f + "/"));
	return (path) => {
		const p = path.toLowerCase();
		return files.has(p) || folders.some((f) => p.startsWith(f));
	};
}

async function authorized(request, token) {
	if (!token) return false;
	const given = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
	// Hash both sides so the constant-time compare always sees equal lengths.
	const enc = new TextEncoder();
	const [a, b] = await Promise.all([
		crypto.subtle.digest("SHA-256", enc.encode(given)),
		crypto.subtle.digest("SHA-256", enc.encode(token.trim())),
	]);
	return crypto.subtle.timingSafeEqual(a, b);
}

async function api(request, store, url, isExcluded) {
	const checkPath = (path) => {
		if (!isNotePath(path) || isExcluded(path)) throw new HttpError(400, "Not a note path: " + String(path).slice(0, 200));
	};
	const m = request.method;
	const p = url.pathname;

	if (p === "/api/files" && m === "GET") {
		const files = (await store.list()).filter((f) => isNotePath(f.path) && !isExcluded(f.path));
		files.sort((a, b) => (a.path < b.path ? -1 : 1));
		return json({ files });
	}

	if (p === "/api/attachments" && m === "GET") {
		const files = (await store.list()).filter((f) => isAttachmentPath(f.path) && !isExcluded(f.path));
		files.sort((a, b) => (a.path < b.path ? -1 : 1));
		return json({ files });
	}

	if (p === "/api/attachment" && m === "PUT") {
		const path = url.searchParams.get("path") || "";
		const type = attachmentType(path);
		if (!isAttachmentPath(path) || isExcluded(path) || !UPLOAD_TYPES.has(type)) throw new HttpError(400, "Not a picture path: " + String(path).slice(0, 200));
		if (request.headers.get("If-None-Match") !== "*") throw new HttpError(428, "Send If-None-Match: *");
		const bytes = new Uint8Array(await request.arrayBuffer());
		if (!bytes.length || bytes.length > MAX_UPLOAD) throw new HttpError(413, "Pictures can be up to 20 MB");
		const r = await store.write(path, bytes, null, type);
		if (!r.ok) throw new HttpError(412, "A file with that name exists", { version: r.version ?? null });
		return json({ version: r.version });
	}

	// Only the settings that say where pasted pictures go and how they're linked.
	if (p === "/api/obsidian" && m === "GET") {
		const f = await store.read(".obsidian/app.json").catch(() => null);
		let app = {};
		try { app = f ? JSON.parse(new TextDecoder().decode(f.bytes)) : {}; } catch {}
		const out = {};
		for (const k of ["attachmentFolderPath", "useMarkdownLinks", "newLinkFormat"]) if (app?.[k] !== undefined) out[k] = app[k];
		return json(out);
	}

	if (p === "/api/attachment" && m === "GET") {
		const path = url.searchParams.get("path") || "";
		if (!isAttachmentPath(path) || isExcluded(path)) throw new HttpError(400, "Not an attachment path: " + String(path).slice(0, 200));
		const f = await store.read(path);
		if (!f) throw new HttpError(404, "No such attachment");
		return new Response(f.bytes, {
			headers: {
				"Content-Type": attachmentType(path),
				ETag: `"${f.version}"`,
				"Cache-Control": "no-store",
				"X-Content-Type-Options": "nosniff",
				// An SVG opened on its own can't run scripts on this origin.
				"Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
			},
		});
	}

	if (p === "/api/files/read" && m === "POST") {
		const body = await request.json().catch(() => null);
		const paths = Array.isArray(body?.paths) ? body.paths : null;
		if (!paths || paths.length > READ_BATCH) throw new HttpError(400, `paths: 1 to ${READ_BATCH} note paths`);
		paths.forEach(checkPath);
		const files = await Promise.all(
			paths.map(async (path) => {
				const f = await store.read(path);
				return f ? { path, version: f.version, data: toBase64(f.bytes) } : { path, missing: true };
			}),
		);
		return json({ files });
	}

	if (p === "/api/file") {
		const path = url.searchParams.get("path") || "";
		checkPath(path);
		const ifMatch = unquote(request.headers.get("If-Match"));
		const create = request.headers.get("If-None-Match") === "*";

		if (m === "PUT") {
			if (!ifMatch && !create) throw new HttpError(428, "Send If-Match: <version> or If-None-Match: *");
			const bytes = new Uint8Array(await request.arrayBuffer());
			const r = await store.write(path, bytes, create ? null : ifMatch);
			if (!r.ok) throw new HttpError(412, "The note changed since you last synced", { version: r.version ?? null });
			return json({ version: r.version });
		}

		if (m === "DELETE") {
			if (!ifMatch) throw new HttpError(428, "Send If-Match: <version>");
			const r = await store.remove(path, ifMatch);
			if (!r.ok) throw new HttpError(412, "The note changed since you last synced", { version: r.version ?? null });
			return new Response(null, { status: 204 });
		}
	}
	return null;
}

// Quick capture into the Inbox note: a read and a conditional write, tried
// again if a sync wrote the note in between.
async function capture(request, store, env, isExcluded) {
	const path = env.CAPTURE_NOTE || INBOX;
	if (!isNotePath(path) || isExcluded(path)) throw new HttpError(500, "CAPTURE_NOTE isn't a note wr1t3r can write");
	const raw = (await request.text()).slice(0, 100000);
	let body;
	try { body = JSON.parse(raw); } catch { body = { text: raw }; }
	if (typeof body !== "object" || !body) body = { text: String(body) };
	let when;
	try { when = stamp(new Date(), env.TIMEZONE || "America/Chicago"); } catch { when = stamp(new Date(), "UTC"); }
	const entry = captureEntry({ title: body.title, text: body.text, url: body.url }, when);
	if (!entry) throw new HttpError(400, "Nothing to capture: send title, text or url");
	for (let i = 0; i < 4; i++) {
		const f = await store.read(path);
		const text = f ? new TextDecoder().decode(f.bytes) : null;
		const r = await store.write(path, new TextEncoder().encode(appendCapture(text, entry)), f ? f.version : null);
		if (r.ok) return { path, version: r.version };
	}
	throw new HttpError(409, "The Inbox kept changing; try again");
}

// Apple Health numbers into the day's health note: a read and a conditional
// write, tried again if a sync wrote the note in between.
async function healthPush(request, store, env, isExcluded) {
	const body = await request.json().catch(() => null);
	if (!body || typeof body !== "object") throw new HttpError(400, "Send JSON: {date, steps, active_kcal, sleep_min, weight}");
	let today;
	try { today = stamp(new Date(), env.TIMEZONE || "America/Chicago").slice(0, 10); } catch { today = stamp(new Date(), "UTC").slice(0, 10); }
	const push = readPush(body, today);
	if (!hasData(push)) return { path: null, version: null, skipped: "Nothing to log: every number was empty or zero" };
	for (let i = 0; i < 4; i++) {
		const paths = (await store.list()).map((f) => f.path).filter((p) => isNotePath(p) && !isExcluded(p));
		const { path } = healthNotePath(paths, push.day);
		if (isExcluded(path)) throw new HttpError(500, "The health note's folder is excluded");
		const f = await store.read(path);
		let text = f ? new TextDecoder().decode(f.bytes) : null;
		if (text == null) {
			const t = paths.filter((p) => /(^|\/)_templates\/Daily Health\.md$/i.test(p)).sort((a, b) => a.length - b.length)[0];
			const tf = t ? await store.read(t) : null;
			text = newHealthNote(path, push.day, tf ? new TextDecoder().decode(tf.bytes) : null);
		}
		const next = applyPush(text, push);
		if (f && next === text) return { path, version: f.version, unchanged: true };
		const r = await store.write(path, new TextEncoder().encode(next), f ? f.version : null);
		if (r.ok) return { path, version: r.version };
	}
	throw new HttpError(409, "The health note kept changing; try again");
}

// POST /api/assistant/daily: today's daily note, found or made the way the
// page makes it (its folder, from _templates/daily.md), with the lines added
// under the assistant's heading. Read and conditional write, tried again if
// a sync wrote the note in between. Never a health note: the path is always
// <daily folder>/<today>.md.
async function assistantDaily(request, store, env, isExcluded) {
	const body = await request.json().catch(() => null);
	const addition = cleanAddition(body?.text);
	if (!addition) throw new HttpError(400, "Send JSON {text}: 1 to 20000 characters");
	let day;
	try { day = stamp(new Date(), env.TIMEZONE || "America/Chicago").slice(0, 10); } catch { day = stamp(new Date(), "UTC").slice(0, 10); }
	for (let i = 0; i < 4; i++) {
		const paths = (await store.list()).map((f) => f.path).filter((p) => isNotePath(p) && !isExcluded(p));
		const tmpl = findTemplate(paths);
		const root = tmpl ? tmpl.root : paths.some((p) => p.startsWith("content/")) ? "content/" : "";
		const want = root + ownFolderIn(paths, root, DAILY_FOLDER) + day + ".md";
		const path = paths.find((p) => p.toLowerCase() === want.toLowerCase()) || want;
		if (!isNotePath(path) || isExcluded(path)) throw new HttpError(500, "Today's daily note isn't a note wr1t3r can write");
		const f = await store.read(path);
		let text = f ? new TextDecoder().decode(f.bytes) : null;
		if (text == null) {
			const tf = tmpl ? await store.read(tmpl.path) : null;
			const [y, m, d] = day.split("-").map(Number);
			text = tf ? renderTemplate(new TextDecoder().decode(tf.bytes), { title: day, date: new Date(y, m - 1, d, 12) }).text : `# ${day}\n`;
		}
		const r = await store.write(path, new TextEncoder().encode(appendToSection(text, addition, headingFrom(env.ASSISTANT_HEADING))), f ? f.version : null);
		if (r.ok) return { path, version: r.version, created: !f };
	}
	throw new HttpError(409, "Today's daily note kept changing; try again");
}

// POST /api/assistant/todo: task lines added to the end of the To Do's note
// (made if it isn't there). Read and conditional write, tried again if a
// sync wrote the note in between.
async function assistantTodo(request, store, env, isExcluded) {
	const body = await request.json().catch(() => null);
	const tasks = cleanTasks(body?.text);
	if (!tasks) throw new HttpError(400, 'Send JSON {text}: open task lines only, "- [ ] ..."');
	const path = String(env.ASSISTANT_TODO || "content/docs/To Do's.md").trim().replace(/^\/+/, "");
	if (!isNotePath(path) || isExcluded(path)) throw new HttpError(500, "ASSISTANT_TODO isn't a note wr1t3r can write");
	for (let i = 0; i < 4; i++) {
		const f = await store.read(path);
		const text = f ? new TextDecoder().decode(f.bytes) : "";
		const r = await store.write(path, new TextEncoder().encode(appendTasks(text, tasks)), f ? f.version : null);
		if (r.ok) return { path, version: r.version };
	}
	throw new HttpError(409, "The To Do's note kept changing; try again");
}

// Today, "YYYY-MM-DD", in TIMEZONE.
function assistantToday(env) {
	try { return stamp(new Date(), env.TIMEZONE || "America/Chicago").slice(0, 10); } catch { return stamp(new Date(), "UTC").slice(0, 10); }
}

// Notes whose tasks the assistant sees: every note but excluded ones, health
// notes, templates and ASSISTANT_TASKS_SKIP's folders and patterns.
function taskNotePaths(files, env, isExcluded) {
	const skip = readOnlyMatcher(env.ASSISTANT_TASKS_SKIP);
	return files.filter((f) => isNotePath(f.path) && !isExcluded(f.path) && !isHealthNote(f.path) && !skip(f.path));
}

// Reads the given notes, MAX_TASK_NOTES at most (the newest, when R2 says
// when each changed), a batch at a time. -> { notes: {path: text}, partial }
const MAX_TASK_NOTES = 800;
async function readNotes(store, files) {
	const partial = files.length > MAX_TASK_NOTES;
	const pick = partial ? [...files].sort((a, b) => (b.modified || 0) - (a.modified || 0)).slice(0, MAX_TASK_NOTES) : files;
	const notes = {};
	for (let i = 0; i < pick.length; i += 25) {
		await Promise.all(pick.slice(i, i + 25).map(async (f) => {
			const r = await store.read(f.path);
			if (r) notes[f.path] = new TextDecoder().decode(r.bytes);
		}));
	}
	return { notes, partial };
}

// GET /api/assistant/tasks: every open #crit and #todo task in the vault,
// as the Critical Tasks and To Do's lists gather them. Read only.
async function assistantTasks(store, env, isExcluded) {
	const today = assistantToday(env);
	const { notes, partial } = await readNotes(store, taskNotePaths(await store.list(), env, isExcluded));
	return { today, tasks: openTasks(notes, today), ...(partial ? { partial: true } : {}) };
}

// POST /api/assistant/done {path, text, line?}: ticks one open #crit or
// #todo task, done today. Nothing else in the note changes, and a done task
// is never unticked. Read and conditional write, tried again if a sync wrote
// the note in between.
async function assistantDone(request, store, env, isExcluded) {
	const body = await request.json().catch(() => null);
	const path = typeof body?.path === "string" ? body.path : "";
	if (!path || !isNotePath(path) || isExcluded(path) || isHealthNote(path) || readOnlyMatcher(env.ASSISTANT_TASKS_SKIP)(path)) throw new HttpError(400, "Send JSON {path, text, line?}: a task from /api/assistant/tasks");
	const line = Number.isInteger(body.line) ? body.line : null;
	const day = assistantToday(env);
	for (let i = 0; i < 4; i++) {
		const f = await store.read(path);
		if (!f) throw new HttpError(404, "No such note");
		const r = tickTask(new TextDecoder().decode(f.bytes), line, body.text, day);
		if (r.error) throw new HttpError(r.status, r.error);
		const w = await store.write(path, new TextEncoder().encode(r.text), f.version);
		if (w.ok) return { path, line: r.line, task: r.task, version: w.version };
	}
	throw new HttpError(409, "The note kept changing; try again");
}

function unquote(v) {
	if (!v) return null;
	return v.trim().replace(/^W\//, "").replace(/^"|"$/g, "") || null;
}

function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
	});
}

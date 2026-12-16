// Personal build only: a line holding brandonj.ink's mixtape shortcode,
//   {% mixtape "https://youtu.be/…", "Title", "Artist" %}
// gets the site's tape-deck player drawn under it, the way images and video
// files show under their markdown (src/images.js). The text stays as typed.
// So does every other line the site turns into the deck, when it holds
// nothing else: a playable web link (bare or [text](url)), a web audio or
// video file as ![[https://...]] or ![Title](https://...), and a YouTube,
// Vimeo or SoundCloud player pasted as an <iframe>. Files in the vault keep
// wr1t3r's own player (src/images.js), since the site only has them once the
// note is published.
// The player is the site's own /mixtape/ page in its compact embed mode, so
// it looks and plays exactly as it will in the post. The site's links-to-deck
// rules live in w3bz1n3's _config/tapeEmbed.js; tapeQuery below mirrors them,
// minus Plex web-app links, which only the site's build can sign.
// The iframe needs frame-src for the site, which vite.config.js adds to the
// personal build's _headers.

import { StateField, RangeSetBuilder } from "@codemirror/state";
import { EditorView, Decoration, WidgetType } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { webMediaElsewhere, webMediaKind } from "./images.js";

export const MIXTAPE_SITE = "https://brandonj.ink";

const LINE = /^\s*\{%-?\s*mixtape\s+(.+?)\s*-?%\}\s*$/;
const YT_LIST = /^[A-Za-z0-9_-]{10,64}$/;
const YT_VIDEO = /^[A-Za-z0-9_-]{11}$/;
const MEDIA_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|mp4|m4v|webm|mov|ogv)$/i;
// Lines the site plays on the deck without the shortcode (its
// _config/tapeEmbed.js and markdown-it-wikilinks.js).
const BARE = /^\s*(https?:\/\/\S+)\s*$/;
const LINKED = /^\s*\[([^\]\n]*)\]\(\s*<?(https?:\/\/[^\s)>]+)>?(?:\s+"[^"]*")?\s*\)\s*$/;
const WIKI_URL = /^\s*!\[\[(https?:\/\/[^\]\n|#]+)(?:\|([^\]\n]*))?\]\]\s*$/;
const IMAGE_URL = /^\s*!\[([^\]\n]*)\]\(\s*<?(https?:\/\/[^\s)>]+)>?(?:\s+"[^"]*")?\s*\)\s*$/;
const IFRAME = /^\s*(?:<p>\s*)?<iframe\s[^>]*?\bsrc="(https?:\/\/[^"]+)"[^>]*>\s*<\/iframe>(?:\s*<\/p>)?\s*$/i;
const PLAYER_HOSTS = ["youtube.com", "youtube-nocookie.com", "player.vimeo.com", "w.soundcloud.com"];
const unescape = (s) => s.replace(/&amp;/g, "&");

// The shortcode's arguments: "a", 'b', "c" -> ["a", "b", "c"].
export function shortcodeArgs(text) {
	const out = [];
	const re = /\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')\s*(,|$)/y;
	let m;
	while (re.lastIndex < text.length && (m = re.exec(text))) {
		out.push((m[1] ?? m[2]).replace(/\\(.)/g, "$1"));
		if (!m[3]) break;
	}
	return out;
}

// The deck's query string for a link ("v=…", "yt=…", "src=…"), else null.
export function tapeQuery(href, { title, artist } = {}) {
	let url;
	try { url = new URL(href.trim(), MIXTAPE_SITE); } catch { return null; }
	if (!/^https?:$/.test(url.protocol)) return null;
	const host = url.hostname.replace(/^(www|m)\./, "");
	const q = url.searchParams;
	if (url.origin === MIXTAPE_SITE && /^\/(mix)?tape\/?$/.test(url.pathname)) {
		const keep = new URLSearchParams();
		for (const k of ["t", "yt", "v", "src", "sc", "vm", "title", "artist", "tall"]) if (q.get(k)) keep.set(k, q.get(k));
		return ["t", "yt", "v", "src", "sc", "vm"].some((k) => keep.has(k)) ? keep.toString() : null;
	}
	const yt = (v, list, tall) => {
		const parts = [];
		if (v && YT_VIDEO.test(v)) parts.push(`v=${v}`);
		if (list && YT_LIST.test(list) && !list.startsWith("RD")) parts.push(`yt=${list}`);
		// a Short is portrait: the deck stands up from the start
		if (tall && parts.length) parts.push("tall=1");
		return parts.join("&") || null;
	};
	if (["youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(host)) {
		const path = /^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/.exec(url.pathname);
		const v = path && path[1] !== "videoseries" ? path[1] : q.get("v");
		return yt(v, q.get("list"), url.pathname.startsWith("/shorts/"));
	}
	if (host === "youtu.be") return yt(url.pathname.slice(1, 12), q.get("list"));
	if (["soundcloud.com", "on.soundcloud.com"].includes(host) && url.pathname.length > 1) {
		return `sc=${encodeURIComponent(`https://${host}${url.pathname.replace(/\/$/, "")}`)}`;
	}
	if (host === "w.soundcloud.com") {
		const inner = q.get("url");
		return inner && /^https:\/\/(api\.)?soundcloud\.com\/.+/.test(inner) ? `sc=${encodeURIComponent(inner)}` : null;
	}
	if (host === "vimeo.com" || host === "player.vimeo.com") {
		const m = /^\/(?:video\/)?(\d{5,12})(?:\/|$)/.exec(url.pathname);
		return m ? `vm=${m[1]}` : null;
	}
	if (MEDIA_EXT.test(url.pathname)) {
		const own = url.origin === MIXTAPE_SITE;
		let out = `src=${encodeURIComponent(own ? url.pathname + url.search : url.href)}`;
		if (title) out += `&title=${encodeURIComponent(title)}`;
		if (artist) out += `&artist=${encodeURIComponent(artist)}`;
		return out;
	}
	return null;
}

const CODE = /^(InlineCode|CodeText|FencedCode|CodeBlock|Comment)$/;
function inCode(state, pos) {
	for (let n = syntaxTree(state).resolveInner(pos, 1); n; n = n.parent) if (CODE.test(n.name)) return true;
	return false;
}

// The shortcodes in a state: [{ line (end of its line), query, href }].
export function mixtapesIn(state) {
	const out = [];
	for (let n = 1; n <= state.doc.lines; n++) {
		const line = state.doc.line(n);
		const m = line.text.includes("mixtape") && line.text.match(LINE);
		if (m) {
			const [href = "", title, artist] = shortcodeArgs(m[1]);
			out.push({ line: line.to, href, query: href ? tapeQuery(href, { title, artist }) : null });
			continue;
		}
		const t = loneTape(line.text);
		if (t?.query && !inCode(state, line.from + line.text.search(/\S/))) out.push({ line: line.to, ...t });
	}
	return out;
}

// A line the site plays on the deck: { href, query }, else null. A link the
// deck can't play stays an ordinary link, so no note is shown for it.
export function loneTape(text) {
	if (!text.includes("http")) return null;
	let m;
	if ((m = text.match(BARE))) return { href: m[1], query: tapeQuery(m[1]) };
	if ((m = text.match(WIKI_URL))) {
		const label = (m[2] || "").replace(/\|?\d+(?:x\d+)?$/, "").trim();
		return webMediaKind(m[1]) ? { href: m[1], query: tapeQuery(m[1], { title: label }) } : null;
	}
	if ((m = text.match(IMAGE_URL))) {
		const label = m[1].replace(/\|?\d+(?:x\d+)?$/, "").trim();
		return webMediaKind(m[2]) ? { href: m[2], query: tapeQuery(m[2], { title: label }) } : null;
	}
	if ((m = text.match(LINKED))) {
		const label = m[1].trim();
		const title = label && label !== m[2] && !MEDIA_EXT.test(label) ? label : "";
		return { href: m[2], query: tapeQuery(m[2], { title }) };
	}
	if ((m = text.match(IFRAME))) {
		const src = unescape(m[1]);
		let host = "";
		try { host = new URL(src).hostname.replace(/^www\./, ""); } catch { return null; }
		return PLAYER_HOSTS.includes(host) ? { href: src, query: tapeQuery(src) } : null;
	}
	return null;
}

class MixtapeWidget extends WidgetType {
	constructor(t) { super(); this.t = t; }
	eq(o) { return o.t.query === this.t.query && o.t.href === this.t.href; }
	get estimatedHeight() { return 320; }
	toDOM(view) {
		const wrap = document.createElement("div");
		wrap.className = "md-image md-mixtape";
		if (!this.t.query) {
			const note = document.createElement("span");
			note.className = "md-image-note";
			note.textContent = /plex\.(tv|direct)/i.test(this.t.href) ? "Plex links turn into the player on the site" : "The mixtape player can't play this link";
			wrap.classList.add("broken");
			wrap.append(note);
			return wrap;
		}
		const frame = document.createElement("iframe");
		frame.src = `${MIXTAPE_SITE}/mixtape/?${this.t.query}&embed=1`;
		frame.title = "Mixtape player";
		frame.loading = "lazy";
		frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
		frame.referrerPolicy = "no-referrer";
		wrap.append(frame);
		// A portrait video stands the deck up, as in the post: a Short from
		// the start, a file or Vimeo video once the deck says its shape.
		const shape = (ratio) => {
			const tall = ratio > 1.05 && ratio < 4;
			wrap.classList.toggle("md-mixtape--tall", tall);
			if (tall) wrap.style.setProperty("--ar", ratio.toFixed(4));
			else wrap.style.removeProperty("--ar");
			view.requestMeasure();
		};
		if (/(^|&)tall=1(&|$)/.test(this.t.query)) shape(16 / 9);
		wrap.tapeListener = (e) => {
			if (e.origin === MIXTAPE_SITE && e.source === frame.contentWindow && e.data?.type === "tape-shape") shape(Number(e.data.ratio));
		};
		window.addEventListener("message", wrap.tapeListener);
		return wrap;
	}
	destroy(dom) { if (dom.tapeListener) window.removeEventListener("message", dom.tapeListener); }
	// Clicks belong to the player, not the editor.
	ignoreEvent() { return true; }
}

function build(state) {
	const b = new RangeSetBuilder();
	for (const t of mixtapesIn(state)) b.add(t.line, t.line, Decoration.widget({ widget: new MixtapeWidget(t), block: true, side: 1 }));
	return b.finish();
}

// A function rather than a constant, so the product and self-host builds
// (which never call it) drop this whole module.
export function mixtapeField() {
	return [
		StateField.define({
			create: build,
			update: (deco, tr) => (tr.docChanged ? build(tr.state) : deco),
			provide: (f) => EditorView.decorations.from(f),
		}),
		// web audio and video on their own line are this field's to draw
		webMediaElsewhere.of(true),
	];
}

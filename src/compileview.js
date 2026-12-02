// The Compile dialog: settings on one side, a live preview of the book on the
// other, and a button per format. Settings are saved in the folder's binder
// (src/compile.js writeCompileSettings) when something is exported.
//
// host: {
//   folder, label,               the folder, and its name
//   parts(),                     reading order (src/scrivenings.js readingOrder)
//   text(path),                  a note's text
//   embed(name),                 the text of a note ![[embedded]] in another, or null
//   settings(),                  the saved settings (the binder's compile:)
//   saveSettings(s),             save them
//   image(name),                 a vault picture as a Blob, or null
//   saveToVault(name, text),     keep the markdown as a note
//   toast(text),
//   single,                      true when exporting one note: no binder
//                                settings, headings or separators, and no
//                                Save to vault
// }

import { compileMarkdown, compileSettings, HEADINGS, SEPARATORS, LAYOUTS } from "./compile.js";
import { isManuscript } from "./manuscript.js";
import { isScript } from "./script.js";

let open = null;

export function openCompile(host) {
	open?.close();
	// With no layout saved, notes marked cssclasses: script or manuscript pick it.
	const raw = host.settings() || {};
	const notesThat = (is) => host.parts().some((p) => p.kind === "note" && is(host.text(p.path)));
	const auto = raw.layout ? {} : { layout: notesThat(isScript) ? "script" : notesThat(isManuscript) ? "manuscript" : "book" };
	const settings = compileSettings({ ...raw, ...auto });
	const back = document.activeElement;
	const wrap = document.createElement("div");
	wrap.className = "palette compile";
	wrap.setAttribute("role", "dialog");
	wrap.setAttribute("aria-label", `${host.single ? "Export" : "Compile"} ${host.label}`);
	const box = document.createElement("div");
	box.className = "compile-box";

	const head = document.createElement("header");
	head.className = "compile-head";
	const h = document.createElement("h2");
	h.textContent = `${host.single ? "Export or print" : "Compile"} “${host.label}”`;
	const x = document.createElement("button");
	x.type = "button";
	x.className = "quiet";
	x.textContent = "×";
	x.setAttribute("aria-label", "Close");
	head.append(h, x);

	const form = document.createElement("form");
	form.className = "compile-form";
	const field = (label, input) => {
		const l = document.createElement("label");
		const span = document.createElement("span");
		span.textContent = label;
		l.append(span, input);
		form.append(l);
		return input;
	};
	const text = (value, placeholder) => Object.assign(document.createElement("input"), { type: "text", value, placeholder });
	const select = (options, value) => {
		const s = document.createElement("select");
		for (const [k, v] of Object.entries(options)) s.append(new Option(v, k, false, k === value));
		return s;
	};
	const title = field("Title", text(settings.title, "For a title page (optional)"));
	const author = field("Author", text(settings.author, "Optional"));
	const headings = select(HEADINGS, settings.headings);
	const separator = select(SEPARATORS, settings.separator);
	if (!host.single) { field("Headings", headings); field("Between notes", separator); }
	const layout = field("Layout", select(LAYOUTS, settings.layout));
	const stats = document.createElement("p");
	stats.className = "hint";
	form.append(stats);
	const actions = document.createElement("div");
	actions.className = "compile-actions";
	const button = (label, hint, run) => {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = label;
		b.title = hint;
		b.addEventListener("click", () => act(b, run));
		actions.append(b);
		return b;
	};
	form.append(actions);
	const note = document.createElement("p");
	note.className = "hint";
	note.textContent = host.single
		? "Properties, %% comments %% and block ids are left out."
		: "Notes with compile: false or status: cut are left out. Properties, %% comments %% and block ids never go in.";
	form.append(note);

	const preview = document.createElement("iframe");
	preview.className = "compile-preview";
	preview.title = "Preview";
	preview.setAttribute("sandbox", "");

	const grid = document.createElement("div");
	grid.className = "compile-grid";
	grid.append(form, preview);
	box.append(head, grid);
	wrap.append(box);
	document.body.append(wrap);

	const now = () => compileSettings({ title: title.value, author: author.value, headings: headings.value, separator: separator.value, layout: layout.value });
	const fileName = () => (now().title || host.label).replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || "Compiled";
	const md = (opts) => compileMarkdown(host.parts(), now(), host.text, { embed: host.embed, keepAll: !!host.single, ...opts });

	let exporter = null, ready = null; // ready: the module, once loaded
	const load = () => (exporter ??= import("./exporter.js").then((m) => (ready = m)));
	let images = null; // loaded once, for the rendered formats
	const pictures = async (markdown) => {
		const ex = await load();
		images ??= await ex.prepareImages(markdown, host.image);
		return images;
	};

	let timer, seq = 0;
	async function refresh() {
		const n = ++seq;
		const plain = md({});
		const words = `${plain.words.toLocaleString()} word${plain.words === 1 ? "" : "s"}`;
		stats.textContent = host.single ? words : `${plain.notes} note${plain.notes === 1 ? "" : "s"} · ${words}`;
		try {
			const ex = await load();
			const r = md({ render: true });
			const html = ex.toHTML(r.markdown, { title: fileName(), images: await pictures(r.markdown), layout: now().layout });
			if (n === seq) preview.srcdoc = html;
		} catch (e) {
			if (n === seq) preview.srcdoc = `<p style="font:14px sans-serif;padding:1em">The preview needs a connection the first time (${String(e.message).replace(/[<>&]/g, "")}).</p>`;
		}
	}
	form.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(refresh, 250); });
	form.addEventListener("submit", (e) => e.preventDefault());

	async function act(b, run) {
		const was = b.textContent;
		b.disabled = true;
		b.textContent = "Working…";
		try {
			const s = now();
			const saved = compileSettings({ ...host.settings(), ...auto });
			if (JSON.stringify(s) !== JSON.stringify(saved)) await host.saveSettings(s);
			await run();
		} catch (e) {
			host.toast("Couldn't compile: " + e.message);
		} finally {
			b.disabled = false;
			b.textContent = was;
		}
	}

	button("Markdown", "Download a .md file", async () => download(new Blob([md({}).markdown], { type: "text/markdown" }), fileName() + ".md"));
	button("HTML", "Download a web page", async () => {
		const ex = await load();
		const r = md({ render: true });
		download(new Blob([ex.toHTML(r.markdown, { title: fileName(), images: await pictures(r.markdown), layout: now().layout })], { type: "text/html" }), fileName() + ".html");
	});
	button(host.single ? "Print / PDF" : "PDF", "Print, or save as PDF from the print dialog", async () => {
		const ex = await load();
		const r = md({ render: true });
		printHTML(ex.toHTML(r.markdown, { title: fileName(), images: await pictures(r.markdown), layout: now().layout }));
	});
	button("Word", "Download a .docx file", async () => {
		const ex = await load();
		const r = md({ render: true, titlePage: false });
		const s = now();
		const blob = await ex.toDocx(r.markdown, { title: s.title, author: s.author, images: await pictures(r.markdown), layout: s.layout });
		download(blob, fileName() + ".docx");
	});
	// Share and Copy hand the text to another app (Apple Notes, mail, a
	// message) as formatted text. Both work from what the preview already
	// loaded, so the browser still sees the tap that asked for it: Safari
	// won't open the share sheet or write the clipboard after a wait.
	const formatted = async () => {
		const ex = ready || (await load());
		const r = md({ render: true, titlePage: false });
		const html = ex.toFragment(r.markdown, { images: images || (await pictures(r.markdown)), layout: now().layout });
		return { html, text: plainText(html) };
	};
	if (navigator.share) quick("Share…", "Send this to another app, like Notes, Mail or Messages", async () => {
		const { text } = await formatted();
		try {
			await navigator.share({ title: now().title || host.label, text });
		} catch (e) {
			if (e.name !== "AbortError") host.toast("Couldn't share: " + e.message);
		}
	});
	quick("Copy", "Copy as formatted text, to paste into another app", async () => {
		const got = formatted();
		try {
			if (window.ClipboardItem && navigator.clipboard?.write) {
				const blob = (key, type) => got.then((f) => new Blob([f[key]], { type }));
				await navigator.clipboard.write([new ClipboardItem({ "text/html": blob("html", "text/html"), "text/plain": blob("text", "text/plain") })]);
			} else {
				await navigator.clipboard.writeText((await got).text);
			}
			host.toast("Copied. Paste it into any app.");
		} catch (e) {
			host.toast("Couldn't copy: " + e.message);
		}
	});
	// Like button(), but straight from the tap: no settings save in between.
	function quick(label, hint, run) {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = label;
		b.title = hint;
		b.addEventListener("click", () => run());
		actions.append(b);
	}
	if (!host.single) button("Save to vault", "Keep the compiled markdown as a note in compiled", async () => host.saveToVault(fileName(), md({}).markdown));

	function close() {
		clearTimeout(timer);
		wrap.remove();
		document.removeEventListener("keydown", esc, true);
		open = null;
		back?.focus?.();
	}
	const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
	x.addEventListener("click", close);
	wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) close(); });
	document.addEventListener("keydown", esc, true);
	open = { close };
	title.focus();
	refresh();
}

// The text of rendered HTML, with blank lines between blocks, "• " or "1. "
// before list items and a link's address after its words, for apps that only
// take plain text.
export function plainText(html) {
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
	// The line breaks between tags aren't text, and the ones inside are spaces.
	const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
	const gaps = [];
	while (walk.nextNode()) {
		const t = walk.currentNode;
		if (t.parentElement.closest("pre")) continue;
		if (!t.data.trim() && /\n/.test(t.data)) gaps.push(t);
		else t.data = t.data.replace(/\s*\n\s*/g, " "); // a soft line break shows as a space
	}
	for (const t of gaps) t.remove();
	for (const a of doc.querySelectorAll("a[href]")) {
		const href = a.getAttribute("href");
		if (/^(https?|mailto):/i.test(href) && a.textContent.trim() !== href.replace(/^mailto:/i, "")) a.append(` (${href.replace(/^mailto:/i, "")})`);
	}
	for (const li of doc.querySelectorAll("li")) {
		const list = li.parentElement;
		const mark = /^[☐☑]/.test(li.textContent.trim()) ? "" : list?.tagName === "OL" ? `${[...list.children].indexOf(li) + (+list.getAttribute("start") || 1)}. ` : "• ";
		const depth = [...ancestors(li)].filter((el) => el.tagName === "LI").length;
		li.prepend("\u2003".repeat(depth) + mark);
	}
	for (const br of doc.querySelectorAll("br")) br.replaceWith("\n");
	for (const img of doc.querySelectorAll("img")) img.replaceWith(img.alt ? `[${img.alt}]` : "");
	// Paragraphs inside a list item don't add blank lines; the list does.
	for (const el of doc.querySelectorAll("li p")) el.append(el.nextElementSibling ? "\n" : "");
	for (const el of doc.querySelectorAll("li > ul, li > ol")) el.prepend("\n");
	for (const el of doc.querySelectorAll("li")) if (el.nextElementSibling) el.append("\n");
	for (const el of doc.querySelectorAll("p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,pre,table,hr,div,section,figure")) if (!el.closest("li") || !/^(P|UL|OL)$/.test(el.tagName)) el.append("\n\n");
	for (const el of doc.querySelectorAll("tr")) el.append("\n");
	for (const cell of doc.querySelectorAll("td,th")) if (cell.nextElementSibling) cell.append("\t");
	return doc.body.textContent.replace(/ +\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function* ancestors(el) {
	for (let p = el.parentElement; p; p = p.parentElement) yield p;
}

function download(blob, name) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = name;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// The browser's print dialog for the page (where "Save as PDF" is).
function printHTML(html) {
	document.querySelector("iframe.print-frame")?.remove();
	const f = document.createElement("iframe");
	f.className = "print-frame";
	f.setAttribute("aria-hidden", "true");
	Object.assign(f.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
	f.addEventListener("load", () => {
		const w = f.contentWindow;
		// Pictures first, so they're on the page.
		const imgs = [...f.contentDocument.images].filter((i) => !i.complete);
		Promise.all(imgs.map((i) => new Promise((ok) => { i.onload = i.onerror = ok; }))).then(() => { w.focus(); w.print(); });
	}, { once: true });
	f.srcdoc = html;
	document.body.append(f);
}

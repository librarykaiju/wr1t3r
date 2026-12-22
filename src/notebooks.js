// Notebook tabs (Settings > Features > Layout: Notebook tabs): the left rail
// groups wr1t3r into four workspaces over the same notes. Each feature area
// from src/features.js belongs to one notebook; a notebook with all its areas
// off disappears, except Notes, which is always there as the vault itself.
// Tab icons are Lucide (lucide.dev, ISC license), inlined as SVG.

const icon = (name, body) => `<svg class="nb-ico nb-ico-${name}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const NOTEBOOKS = [
	{
		id: "notes", label: "Notes", icon: "notepad-text",
		svg: icon("notepad-text", '<path d="M8 2v4"/><path d="M12 2v4"/><path d="M16 2v4"/><rect width="16" height="18" x="4" y="4" rx="2"/><path d="M8 10h6"/><path d="M8 14h8"/><path d="M8 18h5"/>'),
		detail: "All notes and the vault", areas: ["boards", "capture", "audio", "ocr", "website"], always: true,
	},
	{
		id: "write", label: "Write", icon: "pen-line",
		svg: icon("pen-line", '<path d="M13 21h8"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>'),
		detail: "Long-form projects, drafts and compiling", areas: ["longform"],
	},
	{
		id: "planner", label: "Planner", icon: "calendar-days",
		svg: icon("calendar-days", '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01"/><path d="M12 13h.01"/><path d="M16 13h.01"/><path d="M8 17h.01"/><path d="M12 17h.01"/><path d="M16 17h.01"/>'),
		detail: "Daily, weekly and periodic notes, tasks and calendar", areas: ["daily", "weekly", "monthly", "calendar", "reminders"],
	},
	{
		id: "journal", label: "Journal", icon: "book-open",
		svg: icon("book-open", '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>'),
		detail: "Media logs, health and food", areas: ["media", "health"],
	},
];

export const NOTEBOOK_IDS = NOTEBOOKS.map((n) => n.id);
export const notebookById = (id) => NOTEBOOKS.find((n) => n.id === id) || NOTEBOOKS[0];
export const notebookForArea = (area) => NOTEBOOKS.find((n) => n.areas.includes(area))?.id || "notes";

// features is { areaId: bool }, as featuresNow() in main.js gives it (or a
// plain map in tests). Only false turns an area off.
export function notebookAreas(id, features = {}) {
	const nb = notebookById(id);
	return nb.areas.filter((a) => features[a] !== false);
}
export function notebookAvailable(nb, features = {}) {
	return !!nb.always || nb.areas.some((a) => features[a] !== false);
}
export function visibleNotebooks(features = {}) {
	return NOTEBOOKS.filter((nb) => notebookAvailable(nb, features));
}

// A notebook's sections: its feature areas that are on, in their listed order.
export function notebookSections(id, areas, features = {}) {
	const ids = new Set(notebookAreas(id, features));
	return (areas || []).filter((a) => ids.has(a.id));
}

// Which notes a notebook's sidebar tree and Home view show. Notes is always
// everything. ctx: { binderFolders (project folders ending in "/"),
// logFolders (media log folders ending in "/") }, both from the vault.
export function noteInNotebook(id, path, ctx = {}) {
	if (id === "notes") return true;
	const lower = String(path || "").toLowerCase();
	const base = lower.split("/").pop().replace(/\.md$/i, "");
	const starts = (folders, p) => (folders || []).some((f) => p.startsWith(String(f).toLowerCase()));
	if (id === "write") return starts(ctx.binderFolders, lower);
	const isDaily = /(^|\/)_?daily\//.test(lower) && /^\d{4}[-.]\d{2}[-.]\d{2}$/.test(base);
	const isWeekly = /^\d{4}-w\d{2}$/.test(base);
	const isTaskList = /^(critical tasks|to do['’]?s?)( list)?$/.test(base);
	if (id === "planner") return isDaily || isWeekly || isTaskList;
	if (id === "journal") {
		if (starts(ctx.logFolders, lower)) return true;
		const health = /^\d{4}[-.]\d{2}[-.]\d{2} health$/.test(base) || /^(medications|nutrition database|health trends)( \d+)?$/.test(base) || /(^|\/)(health|recipes?|medications?|food)\//.test(lower);
		const journal = /(^|\/)(journals?|reviews|prompts)\//.test(lower) || /^journal prompt\b/.test(base);
		return health || journal;
	}
	return false;
}

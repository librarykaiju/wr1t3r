// Notebook tabs (Settings > Features > Layout: Notebook tabs): the left rail
// groups wr1t3r into four workspaces over the same notes. Each feature area
// from src/features.js belongs to one notebook; a notebook with all its areas
// off disappears, except Notes, which is always there as the vault itself.

export const NOTEBOOKS = [
	{ id: "notes", label: "Notes", icon: "▤", detail: "All notes and the vault", areas: ["boards", "capture", "audio", "ocr", "website"], always: true },
	{ id: "write", label: "Write", icon: "✎", detail: "Long-form projects, drafts and compiling", areas: ["longform"] },
	{ id: "planner", label: "Planner", icon: "◷", detail: "Daily, weekly and periodic notes, tasks and calendar", areas: ["daily", "weekly", "monthly", "calendar", "reminders"] },
	{ id: "journal", label: "Journal", icon: "▦", detail: "Media logs, health and food", areas: ["media", "health"] },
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

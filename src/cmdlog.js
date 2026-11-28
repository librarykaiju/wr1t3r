// The command log: what happened when commands ran, newest last, for
// Settings > Logs. Each entry is {at, level, text}: level "run" (a command
// started), "info", "notice" (a message the app showed), or "error". Kept on
// this device only (localStorage), the last MAX entries; nothing is sent
// anywhere. A private window or full storage just keeps it for the session.

const KEY = "wr1t3rCommandLog";
const MAX = 400;

let entries = null;
let store = typeof localStorage !== "undefined" ? localStorage : null;
const listeners = new Set();

function load() {
	if (entries) return entries;
	try { entries = JSON.parse(store?.getItem(KEY) || "[]"); } catch { entries = []; }
	if (!Array.isArray(entries)) entries = [];
	return entries;
}
function save() {
	try { store?.setItem(KEY, JSON.stringify(entries)); } catch {}
	for (const fn of listeners) fn();
}

// For tests: a stand-in for localStorage, and a fresh start.
export function useStore(s) { store = s; entries = null; }

export function logLine(level, text) {
	const list = load();
	list.push({ at: new Date().toISOString(), level, text: String(text ?? "").slice(0, 2000) });
	if (list.length > MAX) list.splice(0, list.length - MAX);
	save();
}
export const logRun = (label) => logLine("run", label);
export const logInfo = (text) => logLine("info", text);
export const logNotice = (text) => logLine("notice", text);
export const logError = (text, err) => logLine("error", err ? `${text}: ${errorText(err)}` : text);

// An error's message, with the HTTP status when the Worker answered with one.
export function errorText(err) {
	if (!err) return "";
	const msg = err.message || String(err);
	return err.status ? `${msg} (HTTP ${err.status})` : msg;
}

export const logEntries = () => load().slice();
export function clearLog() { entries = []; save(); }
export function onLog(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// The log as plain text, for copying: "2026-11-28 15:03:12  error  ...".
export function logText(list = load()) {
	return list.map((e) => `${e.at.replace("T", " ").slice(0, 19)}  ${e.level.padEnd(6)}  ${e.text}`).join("\n");
}

// Runs a command, writing that it started and any error it ends with
// (thrown at once or from the promise it returns). The error still goes on.
export function runLogged(label, fn) {
	logRun(label);
	try {
		const out = fn();
		if (out && typeof out.then === "function") return out.catch((err) => { logError(label, err); throw err; });
		return out;
	} catch (err) {
		logError(label, err);
		throw err;
	}
}

// wr1t3r's page: file list, editor and the sync loop. Every keystroke is
// saved to this device first (IndexedDB); syncing with the vault happens in
// the background and whenever the connection comes back.

import { createEditor } from "./editor.js";
import { personalCss, PERSONAL } from "./personal.js";
import { setupKeyboardBar } from "./kbbar.js";
import { readLog, looksLikeLogs, stampFinished, glance } from "./mediastats.js";
import { drawStats as drawLogStats } from "./mediastatsview.js";
import { DAILY_FOLDER, isoDate, renderTemplate, findTemplate } from "./daily.js";
import { builtinTemplate, writingTemplates } from "./builtintemplates.js";
import { PROJECT_KINDS, projectFiles } from "./projects.js";
import { promptFor } from "./prompts.js";
import { resolveNote, headingFor, blockFor } from "./links.js";
import { noteTags, tagHue } from "./frontmatter.js";
import { vaultChanged } from "./vault.js";
import { setLivePreview } from "./livepreview.js";
import { parseQuery, matches, snippet, isArchived, asksForArchive, archiveText } from "./search.js";
import { openPalette } from "./palette.js";
import { starterBase } from "./baseconfig.js";
import { EDIT_ACTIONS, DEFAULT_KEYS, keyName, showKey, usableKey, bindings, rebind, macAlias } from "./hotkeys.js";
import { templatesIn, insertTemplate, isTemplatePath, templatesFolder } from "./templates.js";
import { COMMANDS, setSlashExtras } from "./slash.js";
import { runCommand } from "./kbbar.js";
import { inTable } from "./table.js";
import { renameEdits, applyChanges } from "./vaultlinks.js";
import { movePlan, moveLinkEdits } from "./moves.js";
import { EditorView } from "@codemirror/view";
import { openSearchPanel } from "@codemirror/search";
import { local, meta, persist } from "./store.js";
import { resolveAttachment, attachmentURL, attachmentBlob } from "./attachments.js";
import { api, token, setToken, AuthError } from "./api.js";
import { runLogged, logNotice, logInfo, logError, logEntries, logText, clearLog, onLog } from "./cmdlog.js";
import { openStorage, registerStorage, storageKind, setStorageKind } from "./storage.js";
import { notebookCalendar, eventName, CALENDAR_FOLDER, CALENDAR_ID } from "./notecal.js";
import { repeatChoices, firstDay, plusDays, ruleText, ruleLabel, rrule, WEEKDAY_NAMES } from "./repeatrule.js";
import { googleClientId, googleTokens, googleHas, beginGoogleSignIn, finishGoogleSignIn, isGoogleReturn, forgetGoogle, googleClient, GoogleSignInEnded, CALENDAR_SCOPES } from "./google.js";
import { googleCalendar } from "./gcal.js";
import { driveStorage, DRIVE_SCOPES } from "./gdrive.js";
import { dropboxStorage, dropboxAppKey, dropboxSignedIn, forgetDropbox, beginDropboxSignIn, finishDropboxSignIn, isDropboxReturn } from "./dropbox.js";
import { nextcloudStorage, nextcloudSignedIn, nextcloudCreds, forgetNextcloud, connectNextcloud, serverAddress, nextcloudAllowsPage, webAppPasswordLinks, DEFAULT_FOLDER } from "./nextcloud.js";
import { nextcloudCalendar, connectCalendar, REMINDERS_CALENDAR } from "./caldav.js";
import { mergedCalendar, isNextcloudId, NC_PREFIX } from "./calmerge.js";
import { FEATURE_AREAS, FOLDER_SETTINGS, LAYOUTS, readSettings, writeSettings, settingsPath, commandArea, cleanFolder } from "./features.js";
import { NOTEBOOKS, notebookById, notebookForArea, visibleNotebooks, notebookSections, noteInNotebook } from "./notebooks.js";
import { isPublished, notPublishedWhy, siteOf } from "./published.js";
import { hasNeocitiesKey } from "./neocitiespublish.js";
import { USES, DEFAULT_USES, featuresFor, starterNotes, guideText, needsHomeScreen } from "./onboarding.js";
import { DEFAULT_API, licenseState, dueCheck, activateLicense, checkLicense, deactivateLicense, maskKey, cleanKey, readLicenseNote, writeLicenseNote, withDevice, withoutDevice } from "./license.js";
import { sync, conflictPath } from "./sync.js";
import { runPass, folderSupported } from "./localvaultview.js";
import { folderStorage, folderPermission, FOLDER_KEY } from "./folderstorage.js";
import { transcribeFile } from "./transcribeview.js";
import { contentHash } from "./localvault.js";
import { isNotePath, isAttachmentPath, isBoardPath, BOARD_EXT, attachmentType, conflictOf, conflictDay } from "./paths.js";
import { counts, countWords, stats, noteGoal } from "./count.js";
import * as pomo from "./pomodoro.js";
import * as agenda from "./agenda.js";
import * as toc from "./toc.js";
import { timelineChanges, eventsOn } from "./timeline.js";
import { newNoteFrontmatter, withTitleHeading } from "./frontmatter.js";
import { readTypes, writeTypes, listKeys, propertyUsage, CHOICE_TYPES, toChoices } from "./properties.js";
import { quoteFor } from "./quotes.js";
import { readTheme, themeAttr, readTones, readHeadings, readOutline, readMixtape, mixtapeVars, toHex, contrast, MIXTAPE_KEYS, MIXTAPE_DEFAULT } from "./theme.js";
import { rerunDataview } from "./dataview.js";
import { makeMediaNote, coverDialog } from "./media.js";
import { coverQuery } from "./medianote.js";
import { parseFrontmatter } from "./dvpage.js";
import { pageText, readIcon, iconElement, descriptionElement } from "./pagehead.js";
import { followingPath, readFollowing, writeFollowing, refreshDue, readFeeds, neighborsList, newSince, onSite } from "./feeds.js";
import { homePath, readPins, writePins, DAILY_KEY, pinKind, pinPath, pinTitle, pinColor, pinSize, linkFor, folderLink, viewLink, pinOpens, retargetPins, isAppFile, isSection, tileOrdinals } from "./home.js";
import { binderPath, isBinder, binderOrder, writeBinder, renameFolderEntry, cardInfo, readBinder, newFolderPath, emptyBinder } from "./binder.js";
import { reorder } from "./drag.js";
import { drawBoard, drawOutline, folderWords, stopViews } from "./folderview.js";
import { mountScrivenings, readingOrder } from "./scrivenings.js";
import { cleanNote, writeCompileSettings } from "./compile.js";
import { openCompile as openCompileDialog } from "./compileview.js";
import { setProperty } from "./bases.js";
import { noteIcon, cleanIcon, moveFolderIcons, ICON_CHOICES } from "./icons.js";
import { deleteKey } from "./propclean.js";
import { prettyOf, draggedPosition } from "./pretty.js";
import { Text } from "@codemirror/state";
import { drawHome, onMenu } from "./homeview.js";
import { setCardsHost } from "./cardsblock.js";
import { setPlannerHost, importEvents } from "./plannerview.js";
import { setWeekHost, forgetWeekEvents } from "./weekview.js";
import { setCalendarHost, forgetCalendarEvents } from "./calendarview.js";
import { marksPath, newMarks, addMark, removeMark, inkedEvent } from "./calmarks.js";
import { weekOf, weekNote, weeklyPath, noteWeek, reflectSection, hasReflect, addReflect, WEEKLY_FOLDER } from "./weekly.js";
import { ownFolderIn, oldOwnFolders } from "./build.js";
import { openPropertyCleanup } from "./propcleanview.js";
import { NEW_NOTE_KINDS, kindForTemplate, kindFolder, noteFileName, freeNotePath } from "./newnotes.js";
import { healthPathFor, MEALS, WATER, MOOD, MEDS, removeEvent, editPlannerBlock, readPlanner, itemsUnder, setWords, healthDay, healthDayOf } from "./planner.js";
import { readHabits, habitProps, habitsGlance } from "./habits.js";
import { proseWords, countsTowardWords, addWords } from "./wordlog.js";
import { parseMeds, medEntry, medReminders, newMedsNote, MEDS_NOTE, photoTarget, personMedsPath, personLogPath, inPersonFolder, medsCalendar, medEvents, MEDS_CALENDAR } from "./meds.js";
import { openFoodPanel, openTrends, journalEntries, lookbackItem } from "./plannerview.js";
import { onThisDay, period, reviewNote } from "./journal.js";
import { TASK_TAGS, itemTags, listName, tagFor } from "./tasklists.js";
import { attachmentKind } from "./attachments.js";
import { ocrOn, setOcrOn, unread, readFiles } from "./ocr.js";
import { setFocusMode } from "./focus.js";
import { lookUp } from "./lookup.js";
import { setupGrammar, setGrammar, checkNote, grammarOn, grammarAtCursor } from "./grammar.js";
import { setSpellcheck, setSmartPunctuation, setAutoClose } from "./writing.js";
import { setDoneDates, sortChecklists } from "./tasks.js";
import { menu as dropMenu } from "./basesui.js";
import { SIZES, MARGINS, readSetup, setPageSetup } from "./pagelayout.js";
import { setPageView, isPageView } from "./pageview.js";
import { setTracking, isTracking, setFinalView, isFinalView, acceptChange, rejectChange, resolveEvery, gotoChange, addComment, countChanges } from "./trackview.js";
import { setPictureHost } from "./paste.js";
import { pictureFolder, pictureName, freePath, pictureLink, pictureExt } from "./pictures.js";
import { setupToolbar } from "./toolbar.js";
import * as versions from "./history.js";
import { INBOX, captureEntry, appendCapture, stamp } from "./capture.js";
import { bookmarklet } from "./clippayload.js";
import { recordVoice } from "./recorder.js";
import { remindersIn, dueReminders } from "./reminders.js";
import { plan as remindPlan, prune as remindPrune, reminderEvent, eventIdFor, byCalendar, PER_PASS } from "./calreminders.js";
import { openHistory } from "./historyview.js";
import { openConflict } from "./conflictview.js";
import { foodFromLabel } from "./labelview.js";
import { newerBuild } from "./stale.js";

const $ = (id) => document.getElementById(id);
// path -> note, mirrors IndexedDB. version changes when a note arrives, goes,
// or is marked deleted or binary, not on every keystroke's save, so visible()
// can keep its sorted list between those.
class NoteMap extends Map {
	version = 0;
	set(path, note) {
		const cur = super.get(path);
		if (!cur || !cur.deleted !== !note?.deleted || !cur.binary !== !note?.binary) this.version++;
		return super.set(path, note);
	}
	delete(path) {
		if (super.has(path)) this.version++;
		return super.delete(path);
	}
	clear() {
		this.version++;
		super.clear();
	}
}
const notes = new NoteMap();
// Where the notebook lives (src/storage.js); the Worker unless this device picked another.
if (dropboxAppKey()) registerStorage("dropbox", () => dropboxStorage());
if (googleClientId()) registerStorage("gdrive", () => driveStorage({ call: googleClient() }));
registerStorage("nextcloud", () => nextcloudStorage());
if (folderSupported()) registerStorage("folder", () => folderStorage({ root: () => meta.get(FOLDER_KEY) }));
const DROPBOX_ONLY = !!import.meta.env.VITE_DROPBOX_ONLY;
// Turn on once Google has verified the app (wr1t3r-plans/google-verification.md).
const DRIVE_READY = false;
// The personal build's own theme (src/personal.js): its colors and its place in the
// theme menu, before Mixtape. Neither exists in the product or self-host builds.
if (personalCss) {
	document.head.append(Object.assign(document.createElement("style"), { textContent: personalCss }));
	$("themeFamilies").querySelector('option[value="mixtape"]').before(new Option("w3bz1n3", "w3bz1n3"));
}
// A self-hosted copy (VITE_SELF_HOST) has its own Dropbox app, whose folder
// is named after that app rather than wr1t3r.
const DROPBOX_FOLDER = import.meta.env.VITE_SELF_HOST ? "your Dropbox app's folder under Apps" : "Apps › wr1t3r";
// onDropbox means no Worker: the notes are in Dropbox, or (onDrive) Google
// Drive, or (onNextcloud) the person's own Nextcloud, or (onFolder) a folder
// on this computer (src/folderstorage.js).
const onDrive = storageKind() === "gdrive";
const onNextcloud = storageKind() === "nextcloud";
const onFolder = storageKind() === "folder";
const onDropbox = storageKind() === "dropbox" || onDrive || onNextcloud || onFolder;
const remote = openStorage();
const SIGNED_OUT = onFolder ? "wr1t3r lost track of your notes folder. Pick it again with My Computer." : onNextcloud ? "Your Nextcloud didn't accept wr1t3r's app password. If you revoked it, make a new one and sign in again." : onDrive ? "Google ended wr1t3r's sign-in. Sign in again." : onDropbox ? "Dropbox ended wr1t3r's sign-in. Sign in again." : "That token no longer works.";
let editor;

// ---- storage: one write chain so saves land in order ----------------------

let writing = Promise.resolve();
// fn(current|null) -> new note | null (delete) | undefined (leave), applied in
// one IndexedDB transaction (see local.update).
function change(path, fn) {
	writing = writing
		.then(() => local.update(path, fn))
		.then(({ before, after }) => {
			if (after) notes.set(path, after); else notes.delete(path);
			if (before?.text != null && after?.text !== before.text) versions.keep(path, before.text);
			return after;
		})
		.catch((e) => toast("Couldn't save on this device: " + e.message));
	return writing;
}

// ---- sync ------------------------------------------------------------------

let syncing = false, again = false, lastSynced = null, lastError = null, syncTimer;
let syncWaiters = []; // syncNow()'s, told when the next whole sync ends

function scheduleSync(ms = 2000) {
	clearTimeout(syncTimer);
	syncTimer = setTimeout(runSync, ms);
}

async function runSync() {
	if (syncing || localFolder?.running) { again = true; return; } // one at a time with the local folder's passes
	if (!navigator.onLine) { lastError = "offline"; renderStatus(); return; }
	syncing = true;
	renderStatus();
	try {
		await writing;
		const r = await sync({ local, api: remote, onNote });
		refreshAttachments();
		lastSynced = new Date();
		applyFeatures();
		if (r.downloaded || r.deleted) refreshNotebookCalendar();
		uploadReminders();
		sendCalendarReminders();
		maybeWelcome();
		offerFolderRename();
		noteLicense();
		lastError = null;
		if (sortPending && sortPending === editor.path && settingOn("sort")) sortOpenNote();
		sortPending = null;
		for (const c of r.conflicts) {
			toast(`${name(c.path)} was also changed elsewhere. Your version is saved as “${name(c.copy)}”. Open it to compare and settle the two.`, 8000);
		}
	} catch (e) {
		if (e instanceof AuthError) return signOut(SIGNED_OUT);
		lastError = e instanceof TypeError ? "offline" : e.message;
	} finally {
		syncing = false;
		renderStatus();
		renderTree();
		renderConflictBar();
		if (again) { again = false; scheduleSync(0); }
		else for (const done of syncWaiters.splice(0)) done(lastError == null);
		scheduleLocalPass(500);
	}
}

// ---- the local folder (src/localvault.js, src/localvaultview.js) ------------
// A folder on this computer that wr1t3r keeps in step with its own copy, both
// ways (Chrome and Edge only). The folder's handle and the per-file records
// live in IndexedDB; a pass runs after each sync, when the tab comes back,
// every 30 seconds, and a few seconds after typing stops.

let localFolder = null; // { handle, name, records: { notes, files }, state: "ready" | "needs-permission", lastPass, lastError, running }
let localTimer = null, localAgain = false;

function scheduleLocalPass(ms = 0) {
	if (!localFolder) return;
	clearTimeout(localTimer);
	localTimer = setTimeout(localPass, ms);
}

async function loadLocalFolder() {
	try {
		const saved = await meta.get("localFolder");
		if (!saved?.handle) return;
		const recs = saved.records || {};
		localFolder = { handle: saved.handle, name: saved.handle.name, records: { notes: new Map(recs.notes || []), files: new Map(recs.files || []) }, state: "needs-permission" };
		if ((await saved.handle.queryPermission({ mode: "readwrite" })) === "granted") localFolder.state = "ready";
	} catch {}
	renderLocalFolder();
	scheduleLocalPass(1500);
}

function saveLocalFolder() {
	if (!localFolder) return meta.set("localFolder", null).catch(() => {});
	return meta.set("localFolder", { handle: localFolder.handle, records: { notes: [...localFolder.records.notes], files: [...localFolder.records.files] } }).catch(() => {});
}

async function pickLocalFolder() {
	let handle;
	try { handle = await window.showDirectoryPicker({ id: "wr1t3r-vault", mode: "readwrite" }); } catch { return; }
	// The same folder as before keeps its records; another starts fresh.
	const same = localFolder && (await localFolder.handle.isSameEntry(handle).catch(() => false));
	localFolder = { handle, name: handle.name, records: same ? localFolder.records : { notes: new Map(), files: new Map() }, state: "ready" };
	await saveLocalFolder();
	renderLocalFolder();
	localPass();
}

async function reconnectLocalFolder() {
	if (!localFolder) return;
	if ((await localFolder.handle.requestPermission({ mode: "readwrite" }).catch(() => "denied")) === "granted") localFolder.state = "ready";
	renderLocalFolder();
	localPass();
}

async function stopLocalFolder() {
	if (!localFolder || !confirm(`Stop keeping “${localFolder.name}” in step with wr1t3r? The files stay where they are.`)) return;
	localFolder = null;
	await saveLocalFolder();
	renderLocalFolder();
}

async function localPass() {
	if (!localFolder || localFolder.state !== "ready") return;
	if (localFolder.running) { localAgain = true; return; }
	if (syncing) return; // runSync starts one when it's done
	if ((await localFolder.handle.queryPermission({ mode: "readwrite" }).catch(() => "denied")) !== "granted") { localFolder.state = "needs-permission"; renderLocalFolder(); return; }
	localFolder.running = true;
	renderLocalFolder();
	const f = localFolder;
	try {
		await writing;
		// Each note as the pass saw it: one changed since (typed in, or synced
		// in) keeps that change, and the folder's version comes in as a copy.
		const current = (path) => { const n = notes.get(path); return !n || n.deleted ? null : n.binary ? { bytes: n.bytes } : { text: path === editor.path ? editor.text() : n.text }; };
		const seen = new Map();
		const r = await runPass({
			root: f.handle, records: f.records,
			notes: () => {
				const out = new Map();
				for (const n of notes.values()) if (!n.deleted) { const c = current(n.path); out.set(n.path, c); seen.set(n.path, contentHash(c)); }
				return out;
			},
			async putNote(path, n) {
				const now = current(path);
				if ((now ? contentHash(now) : undefined) !== seen.get(path)) {
					const copy = conflictPath(path, (p) => taken(p));
					toast(`${name(path)} changed here while the folder's copy was coming in. The folder's version is saved as “${name(copy)}”.`, 8000);
					path = copy;
				}
				await change(path, (cur) => ({ path, ...(n.bytes ? { bytes: n.bytes, binary: true } : { text: n.text }), base: cur?.base ?? null, dirty: true, deleted: false }));
				if (editor.path === path) editor.replace(notes.get(path)); else editor.forget(path);
			},
			async deleteNote(path) {
				await change(path, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
				editor.forget(path);
				if (editor.path === path) closeTab(path);
			},
			conflictPath: (path) => conflictPath(path, (p) => taken(p)),
			attachments: () => (attachmentsLoaded ? attachments : null),
			fetchAttachment: (file) => attachmentBlob(file, (p) => remote.attachment(p)),
			async uploadPicture(path, blob) {
				if (!navigator.onLine) throw new Error("offline");
				const added = await remote.uploadAttachment(path, blob);
				if (!added) return null; // the vault has one by that name; it comes down next pass
				attachments = [...attachments.filter((x) => x.path !== path), added];
				meta.set("attachments", attachments).catch(() => {});
				vaultTouched();
				return added.version;
			},
			confirmFirst: async (s) => confirm(`“${f.name}” already has notes in it. Keeping it in step with wr1t3r will:\n\n`
				+ `• leave ${s.same} that match as they are\n`
				+ `• add ${s.folderOnly} that are only in the folder to the vault (and every device)\n`
				+ `• write ${s.vaultOnly} from the vault into the folder\n`
				+ `• keep both versions of ${s.differ} that differ (the folder's comes in as a “(conflict …)” copy)\n\nGo ahead?`),
			confirmDeletes: async (paths) => confirm(`${paths.length === 1 ? `“${name(paths[0])}” was` : `${paths.length} notes were`} deleted from “${f.name}”:\n\n${paths.slice(0, 12).map((p) => "• " + p).join("\n")}${paths.length > 12 ? `\n…and ${paths.length - 12} more` : ""}\n\nDelete ${paths.length === 1 ? "it" : "them"} from the vault too (on every device)? Cancel puts ${paths.length === 1 ? "it" : "them"} back in the folder.`),
			isNote: isNotePath,
			isFile: isAttachmentPath,
		});
		if (localFolder !== f) return; // stopped meanwhile
		if (r.declined) { localFolder = null; await saveLocalFolder(); renderLocalFolder(); toast(`Not using “${f.name}”. Pick an empty folder, or one you're happy to merge.`); return; }
		f.lastPass = new Date();
		f.lastError = r.errors.length ? `${r.errors.length} file${r.errors.length === 1 ? "" : "s"} couldn't be copied (will try again)` : null;
		await saveLocalFolder();
		if (r.changed) { renderTree(); renderStatus(); scheduleSync(); }
	} catch (e) {
		f.lastError = e?.message || String(e);
	} finally {
		f.running = false;
		renderLocalFolder();
		if (localAgain) { localAgain = false; scheduleLocalPass(0); }
		if (again) { again = false; scheduleSync(0); }
	}
}

function renderLocalFolder() {
	const status = $("folderStatus");
	if (!status) return;
	const show = (id, on) => { $(id).hidden = !on; };
	if (!folderSupported()) {
		status.textContent = "Needs Chrome or Edge on a computer.";
		["folderPick", "folderReconnect", "folderStop"].forEach((id) => show(id, false));
		return;
	}
	show("folderPick", true);
	$("folderPick").textContent = localFolder ? "Choose another folder…" : "Choose a folder…";
	show("folderReconnect", !!localFolder && localFolder.state === "needs-permission");
	show("folderStop", !!localFolder);
	if (!localFolder) status.textContent = "Off. Pick a folder to keep the vault there as plain files, both ways.";
	else if (localFolder.state === "needs-permission") status.textContent = `“${localFolder.name}”: the browser needs your OK again to use it.`;
	else status.textContent = `In step with “${localFolder.name}”` + (localFolder.running ? " · checking…" : localFolder.lastPass ? ` · checked ${localFolder.lastPass.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "") + (localFolder.lastError ? ` · ${localFolder.lastError}` : "");
}

function setupLocalFolder() {
	// A notebook that already lives in a folder here has nothing to copy to another.
	if (onFolder) { for (const id of ["folderHead", "folderStatus", "folderButtons", "folderHint"]) $(id).hidden = true; return; }
	$("folderPick").addEventListener("click", pickLocalFolder);
	$("folderReconnect").addEventListener("click", reconnectLocalFolder);
	$("folderStop").addEventListener("click", stopLocalFolder);
	document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") scheduleLocalPass(300); });
	window.addEventListener("focus", () => scheduleLocalPass(300));
	setInterval(() => document.visibilityState === "visible" && scheduleLocalPass(0), 30000);
	renderLocalFolder();
	if (folderSupported()) loadLocalFolder();
}

function onNote(path, note) {
	const prev = notes.get(path);
	if (prev?.text != null && note?.text !== prev.text) versions.keep(path, prev.text);
	if (note) notes.set(path, note); else notes.delete(path);
	if (editor.path !== path) return;
	if (!note || note.deleted) {
		toast(`${name(path)} was deleted elsewhere.`);
		closeTab(path);
	} else if (!note.dirty) { editor.replace(note); refreshCount(true); sortPending = path; applyTracking(); }
}

// Checklists sort (done tasks to the bottom, src/tasks.js) when a note opens
// or a sync brings in a new version of it, if Aa > Sort checklists is on. The
// sort waits for a finished sync, so the note is the vault's latest and it
// never races an edit on its way from Obsidian; it's written only when the
// order changes, and undoes like any edit.
let sortPending = null;
const sortable = (path) => !!path && /\.md$/i.test(path) && !/(^|\/)(_templates|_?clippings|_?uploads)\//i.test(path) && !dataviewVault.untrusted(path) && !isAppFile(path);
function sortOpenNote({ quiet = true } = {}) {
	const view = editor.view;
	if (!sortable(editor.path) || view.state.readOnly) return quiet || toast("This note's checklists aren't sorted.");
	const before = view.state.doc.toString(), after = sortChecklists(before);
	if (after) view.dispatch({ changes: diffChange(before, after), userEvent: "input.sort" });
	if (!quiet) toast(after ? "Done tasks moved to the bottom." : "The checklists are already in order.", 2500);
}
function sortOnOpen(path) {
	if (!settingOn("sort") || !sortable(path)) return;
	if (!syncing && !lastError && lastSynced && Date.now() - lastSynced < 60000) sortOpenNote();
	else { sortPending = path; scheduleSync(0); }
}

function pending() {
	let n = 0;
	for (const note of notes.values()) if (note.dirty) n++;
	return n;
}

function renderStatus() {
	const s = $("status");
	const n = pending();
	const waiting = n ? ` · ${n} to send` : "";
	s.classList.toggle("warn", !!lastError && lastError !== "offline");
	s.classList.toggle("synced", !syncing && !lastError && !n && !!lastSynced);
	s.removeAttribute("aria-label");
	if (syncing) s.textContent = "Syncing…";
	else if (lastError === "offline") s.textContent = "Offline" + waiting;
	else if (lastError) { s.textContent = "Sync failed" + waiting; s.title = lastError + " (tap to retry)"; return; }
	else if (n) s.textContent = `${n} to send`;
	else if (lastSynced) {
		// "Synced" drops to an icon on phones, where the bar is short of room.
		const time = lastSynced.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
		const word = document.createElement("span");
		word.className = "st-word";
		word.textContent = "Synced ";
		s.replaceChildren(word, time);
		s.setAttribute("aria-label", `Synced ${time}. Sync now`);
	}
	else s.textContent = "";
	s.title = "Sync now";
}

// ---- file list ---------------------------------------------------------------

const OPEN_KEY = "wr1t3r-open-folders";
let openFolders = new Set(readJSON(OPEN_KEY, []));

function readJSON(key, fallback) {
	try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function writeJSON(key, value) {
	try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

const name = (path) => path.split("/").pop().replace(/\.md$/i, "");

// One collator: localeCompare with options builds a new one on every call,
// which made sorting a big vault slow enough to lag typing.
const byPath = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
let order = { version: -1, paths: [] };

function visible() {
	if (order.version !== notes.version) {
		const paths = [...notes.values()].filter((n) => !n.deleted).map((n) => n.path).sort(byPath.compare);
		order = { version: notes.version, paths };
	}
	return order.paths.map((p) => notes.get(p));
}

// The same array until the vault changes, so src/links.js can index it once.
function cachedPaths(key, pick) {
	const hit = pathLists.get(key);
	if (hit && hit.version === notes.version) return hit.paths;
	const paths = visible().filter(pick).map((n) => n.path);
	pathLists.set(key, { version: notes.version, paths });
	return paths;
}
const pathLists = new Map();

function link(note, label) {
	const a = document.createElement("a");
	a.href = "#" + encodeURIComponent(note.path);
	a.textContent = label;
	withIcon(a, iconOf(note));
	a.title = note.path;
	a.classList.toggle("current", note.path === editor.path);
	a.classList.toggle("dirty", !!note.dirty);
	return a;
}

// The folder the notes live in ("content/"), or "". Notes elsewhere in the
// bucket (at the vault root, say) don't change it; they're listed beside it.
function commonFolder(list) {
	let base = list[0]?.path.includes("/") ? list[0].path.slice(0, list[0].path.indexOf("/") + 1) : "";
	if (base && list.every((n) => n.path.startsWith(base))) return base;
	return list.some((n) => n.path.startsWith("content/")) ? "content/" : "";
}

// Tells the editor other notes changed (backlinks, faded links to missing
// notes), after a pause so a burst of changes redraws once.
let vaultTimer, vaultStamp = 0;
function vaultTouched() {
	vaultStamp++;
	notebookCtxCache.version = -1;
	clearTimeout(vaultTimer);
	vaultTimer = setTimeout(() => {
		editor?.view.dispatch({ effects: vaultChanged.of(null) });
		// Home's boards and lists show other notes too.
		homeBoards?.ed.view.dispatch({ effects: vaultChanged.of(null) });
	}, 400);
	refTouched();
	folderTouched();
}

// Whether a note is archived (src/search.js), worked out again only when its text changes.
const archivedCache = new Map();
function archivedNote(n) {
	if (n.binary || !n.text) return false;
	const hit = archivedCache.get(n.path);
	if (hit && hit.text === n.text) return hit.on;
	const on = isArchived(n.text);
	archivedCache.set(n.path, { text: n.text, on });
	return on;
}

// A note's icon (src/icons.js), worked out again only when its text changes.
const iconCache = new Map();
function iconOf(n) {
	if (!n || n.binary || !n.text) return "";
	const hit = iconCache.get(n.path);
	if (hit && hit.text === n.text) return hit.icon;
	const icon = noteIcon(n.text);
	iconCache.set(n.path, { text: n.text, icon });
	return icon;
}
// A folder's icon, from the Settings note; folder is its full path ("content/Drafts/").
const folderKey = (folder) => folder.slice(commonFolder(visible()).length).replace(/\/+$/, "");
const folderIcon = (folder) => appSettings().icons[folderKey(folder)] || "";
function withIcon(el, icon) {
	if (icon) el.prepend(Object.assign(document.createElement("span"), { className: "item-icon", textContent: icon, ariaHidden: "true" }));
	return el;
}

// Archives the open note, or brings it back.
function toggleArchive() {
	const note = notes.get(editor.path);
	if (!note || note.binary) return;
	archivePaths([editor.path], !archivedNote({ ...note, text: editor.view.state.doc.toString() }));
}

// Archiving sets status: Archived (unarchiving clears it), so the notes
// leave the notes list; search still finds them.
function archivePaths(paths, on) {
	for (const p of paths) dataviewVault.write(p, (text) => archiveText(text, on, setProperty));
	const what = paths.length === 1 ? "" : ` ${paths.length} notes`;
	toast(on ? `Archived${what}: out of the notes list, but search still finds ${paths.length === 1 ? "it" : "them"} (search "archive" for all of them)` : `Back in the notes list:${what || " 1 note"}`, 3500);
}
const notesIn = (folder) => visible().filter((n) => !n.binary && n.path.startsWith(folder) && n.path.endsWith(".md")).map((n) => n.path);
function archiveFolder(folder) {
	const paths = notesIn(folder), live = paths.filter((p) => !archivedNote(notes.get(p)));
	if (!paths.length) return;
	if (!live.length) return archivePaths(paths, false);
	if (live.length > 1 && !confirm(`Archive the ${live.length} notes in “${itemLabel(folder)}”? Each gets status: Archived and leaves the notes list.`)) return;
	archivePaths(live, true);
}

function renderTree() {
	vaultTouched();
	renderFolderNav();
	renderHome();
	renderHomeSettings();
	renderTemplateSettings();
	const tree = $("tree");
	const q = $("filter").value.trim();
	tree.replaceChildren();
	// wr1t3r's own files (the Home note) are edited from Aa > Home instead, and
	// templates from Aa > Templates.
	const allList = visible().filter((n) => !isAppFile(n.path) && !isTemplatePath(n.path));
	// Search looks through the whole vault; without a query the tree is the
	// active notebook's notes (or all notes in Notes / with All notes on).
	const filterOn = !q && notebookFilterActive();
	const filterId = filterOn ? notebookNow() : null;
	const filterCtx = filterOn ? notebookContext() : null;
	const list = filterOn ? allList.filter((n) => noteInNotebook(filterId, n.path, filterCtx)) : allList;
	if (q) {
		// Words, "phrases", path:, file:, tag:/#tag and -word (src/search.js).
		// Archived notes are found too; "archive" alone lists them all first.
		const terms = parseQuery(q);
		let hits = list.filter((n) => matches(n.binary ? { path: n.path, text: "" } : n, terms, noteTags));
		if (asksForArchive(terms)) {
			const archived = list.filter(archivedNote);
			hits = [...archived, ...hits.filter((n) => !archivedNote(n))];
		}
		const base = commonFolder(list);
		for (const n of hits.slice(0, 300)) {
			const a = link(n, (n.path.startsWith(base) ? n.path.slice(base.length) : n.path).replace(/\.md$/i, ""));
			if (archivedNote(n)) {
				a.classList.add("archived");
				a.prepend(Object.assign(document.createElement("span"), { className: "archived-badge", textContent: "archived" }));
			}
			const s = n.binary ? null : snippet(n.text, terms);
			if (s) {
				a.classList.add("hit");
				const line = document.createElement("span");
				line.className = "snippet";
				const mark = document.createElement("mark");
				mark.textContent = s.match;
				line.append(s.before, mark, s.after);
				a.append(line);
			}
			tree.append(a);
		}
		// Pictures and PDFs whose text was read (src/ocr.js).
		const fileHits = readFiles(attachments, ocrIndex).filter((f) => matches(f, terms, () => []));
		for (const f of fileHits.slice(0, 100)) {
			const a = document.createElement("a");
			a.href = "#";
			a.className = "file-hit";
			a.title = f.path;
			a.append(Object.assign(document.createElement("span"), { className: "archived-badge", textContent: attachmentKind(f.path) === "pdf" ? "pdf" : "picture" }), f.path.split("/").pop());
			a.addEventListener("click", (e) => { e.preventDefault(); openAttachment(f.path); });
			const s = snippet(f.text, terms);
			if (s) {
				a.classList.add("hit");
				const line = document.createElement("span");
				line.className = "snippet";
				const mark = document.createElement("mark");
				mark.textContent = s.match;
				line.append(s.before, mark, s.after);
				a.append(line);
			}
			tree.append(a);
		}
		if (!hits.length && !fileHits.length) tree.append(Object.assign(document.createElement("div"), { className: "hint", textContent: "No matches." }));
		return;
	}
	if (!list.length) {
		const hint = allList.length ? notebookEmptyHint() : lastSynced ? "No notes yet." : "Loading your notes…";
		tree.append(Object.assign(document.createElement("div"), { className: "hint", textContent: hint }));
		return;
	}
	// Folders first, then notes, like Obsidian. Archived notes aren't listed.
	const root = { folders: new Map(), notes: [] };
	for (const n of list) {
		if (archivedNote(n)) continue;
		const parts = n.path.split("/");
		let node = root;
		for (const dir of parts.slice(0, -1)) {
			if (!node.folders.has(dir)) node.folders.set(dir, { folders: new Map(), notes: [] });
			node = node.folders.get(dir);
		}
		node.notes.push(n);
	}
	// The notes' folder ("content/") isn't shown; its contents are the top level,
	// followed by anything outside it.
	let top = root, base = "";
	const home = commonFolder(list);
	if (home) {
		top = root.folders.get(home.slice(0, -1)) || { folders: new Map(), notes: [] };
		base = home;
		root.folders.delete(home.slice(0, -1));
	}
	// Top-level folders take the theme's rainbow in turn; subfolders, their
	// notes and bookmarks of them keep that color.
	const folderColor = new Map([...top.folders.keys(), ...(top === root ? [] : root.folders.keys())].map((dir, k) => [dir, `var(--f${(k % 7) + 1})`]));
	const bookmarkShown = notebookFilterActive() ? (p) => list.some((n) => n.path === p || n.path.startsWith(p.endsWith("/") ? p : p + "/")) : null;
	drawBookmarks(tree, (p) => (p.startsWith(base) && p.slice(base.length).includes("/") ? folderColor.get(p.slice(base.length).split("/")[0]) : null), bookmarkShown);
	drawTags(tree, list);
	const paths = list.map((n) => n.path);
	const drawFolder = (into, dir, child, prefix, depth) => {
		const full = prefix + dir + "/";
		const d = document.createElement("details");
		// Subfolders keep their parent's color.
		if (!depth) d.style.setProperty("--fc", folderColor.get(dir) || "var(--mark)");
		// Open or shut as you left it; syncing and switching notes never open one.
		d.open = openFolders.has(full);
		const s = document.createElement("summary");
		s.textContent = dir;
		withIcon(s, folderIcon(full));
		itemRow(s, full);
		dropTarget(s, full, d);
		const kids = document.createElement("div");
		kids.className = "kids";
		d.append(s, kids);
		d.addEventListener("toggle", () => {
			d.open ? openFolders.add(full) : openFolders.delete(full);
			writeJSON(OPEN_KEY, [...openFolders]);
			if (d.open && !kids.childElementCount) draw(child, kids, full, depth + 1);
		});
		if (d.open) draw(child, kids, full, depth + 1);
		into.append(d);
	};
	const draw = (node, into, prefix, depth = 0) => {
		// A folder with a _Binder.md lists its notes and folders in that order
		// (the binder itself isn't listed); others show folders, then notes.
		const binder = node.notes.find((n) => isBinder(n.path) && n.path === binderPath(prefix));
		if (binder && !binder.binary) {
			const byPath = new Map(node.notes.map((n) => [n.path, n]));
			for (const it of binderOrder(prefix, paths, binder.text)) {
				if (it.kind === "folder") {
					const dir = it.path.slice(prefix.length, -1);
					if (node.folders.has(dir)) drawFolder(into, dir, node.folders.get(dir), prefix, depth);
				} else if (byPath.has(it.path)) into.append(itemRow(link(byPath.get(it.path), name(it.path)), it.path));
			}
			for (const n of node.notes) if (!/\.md$/i.test(n.path)) into.append(itemRow(link(n, name(n.path)), n.path)); // boards
			return;
		}
		for (const [dir, child] of node.folders) drawFolder(into, dir, child, prefix, depth);
		for (const n of node.notes) into.append(itemRow(link(n, name(n.path)), n.path));
	};
	dropTarget(tree, base);
	draw(top, tree, base);
	if (top !== root) draw(root, tree, "");
}

// ---- moving and deleting from the sidebar -------------------------------------
//
// Notes and folders drag onto a folder (or the empty space below the list, for
// the top level). Right-click, or a long press on a phone, opens a menu with
// Rename, Move to… and Delete.

const DRAG_TYPE = "application/x-wr1t3r-item";
let dragging = null; // the note path or folder path ("…/") being dragged

function itemRow(el, item) {
	el.draggable = true;
	el.dataset.item = item;
	el.addEventListener("dragstart", (e) => {
		dragging = item;
		e.dataTransfer.setData(DRAG_TYPE, item);
		e.dataTransfer.setData("text/plain", item);
		e.dataTransfer.effectAllowed = "move";
		e.stopPropagation();
	});
	el.addEventListener("dragend", () => { dragging = null; clearDrop(); });
	onMenu(el, (x, y) => itemMenu(item, x, y));
	return el;
}

// The outline can sit on #tree itself (a drop at the top level), and the row
// that was dragged may be redrawn before its dragend fires, so this clears
// every outline, and runs after any drag on the page ends.
function clearDrop() {
	document.querySelectorAll("#tree.drop, #tree .drop").forEach((x) => x.classList.remove("drop"));
}
document.addEventListener("dragend", () => { dragging = null; clearDrop(); });
document.addEventListener("drop", () => clearDrop());

// el takes drops into folder; a closed folder (details) opens while hovered.
function dropTarget(el, folder, details = null) {
	let openTimer;
	el.addEventListener("dragover", (e) => {
		if (!dragging || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
		e.preventDefault();
		e.stopPropagation();
		e.dataTransfer.dropEffect = "move";
		if (!el.classList.contains("drop")) {
			clearDrop();
			el.classList.add("drop");
			clearTimeout(openTimer);
			if (details && !details.open) openTimer = setTimeout(() => { details.open = true; }, 700);
		}
	});
	el.addEventListener("dragleave", (e) => {
		if (el.contains(e.relatedTarget)) return;
		el.classList.remove("drop");
		clearTimeout(openTimer);
	});
	el.addEventListener("drop", (e) => {
		const item = e.dataTransfer.getData(DRAG_TYPE);
		if (!item) return;
		e.preventDefault();
		e.stopPropagation();
		clearTimeout(openTimer);
		clearDrop();
		dragging = null;
		moveItem(item, folder);
	});
}

const folderLabel = (f) => f.replace(/^content\//, "").replace(/\/$/, "") || "the top level";
const itemLabel = (item) => (item.endsWith("/") ? item.slice(0, -1).split("/").pop() : name(item));

function itemMenu(item, x, y) {
	const isFolder = item.endsWith("/");
	showMenu([
		...(isFolder ? [
			["New note here…", () => newNote(item + "Untitled.md")],
			["New folder here…", () => newFolder(item)],
			...(featureOn("longform") ? [
				["Storyboard", () => openFolderView(item, "corkboard")],
				["Outliner", () => openFolderView(item, "outliner")],
				["Draft", () => openFolderView(item, "scrivenings")],
				["Compile…", () => openCompile(item)],
			] : []),
			...(featureOn("boards") ? [["New board…", () => newBase(item)]] : []),
		] : []),
		pinEntry(item),
		dailyEntry(item),
		...(isFolder || /\.md$/i.test(item) ? [["Icon…", () => pickIcon(item, x, y)]] : []),
		isFolder
			? [notesIn(item).length && notesIn(item).every((p) => archivedNote(notes.get(p))) ? "Unarchive folder" : "Archive folder", () => archiveFolder(item)]
			: [notes.get(item) && archivedNote(notes.get(item)) ? "Unarchive" : "Archive", () => archivePaths([item], !archivedNote(notes.get(item) || {}))],
		["Rename…", () => renameItem(item)],
		["Move to…", () => moveItemTo(item)],
		[isFolder ? "Delete folder" : "Delete", () => deleteItem(item), "danger"],
	], x, y);
}

// A small menu at (x, y). entries: [label, run, class] rows, or a DOM element
// (given close, to call when it's done).
function showMenu(entries, x, y) {
	document.querySelector(".item-menu")?.remove();
	const menu = document.createElement("div");
	menu.className = "item-menu";
	menu.setAttribute("role", "menu");
	for (const entry of entries) {
		if (typeof entry === "function") { menu.append(entry(() => close())); continue; }
		const [label, run, cls] = entry;
		const b = document.createElement("button");
		b.type = "button";
		b.setAttribute("role", "menuitem");
		b.textContent = label;
		if (cls) b.className = cls;
		b.addEventListener("click", () => { close(); run(); });
		menu.append(b);
	}
	document.body.append(menu);
	const r = menu.getBoundingClientRect();
	menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
	menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
	const away = (e) => { if (!menu.contains(e.target)) close(); };
	const esc = (e) => { if (e.key === "Escape") close(); };
	function close() {
		menu.remove();
		document.removeEventListener("pointerdown", away, true);
		document.removeEventListener("keydown", esc, true);
	}
	// Wait for the press that opened the menu to finish.
	setTimeout(() => {
		document.addEventListener("pointerdown", away, true);
		document.addEventListener("keydown", esc, true);
	});
	menu.querySelector("button")?.focus();
}

// "Icon…": a grid of emoji to pick from, a box for any other, and Remove.
function pickIcon(item, x, y) {
	const isFolder = item.endsWith("/");
	const now = isFolder ? folderIcon(item) : iconOf(notes.get(item));
	showMenu([(close) => {
		const box = document.createElement("div");
		box.className = "icon-pick";
		const set = (icon) => { close(); setItemIcon(item, icon); };
		for (const [label, row] of ICON_CHOICES) {
			const grid = document.createElement("div");
			grid.className = "icon-row";
			grid.setAttribute("aria-label", label);
			for (const e of row) {
				const b = Object.assign(document.createElement("button"), { type: "button", textContent: e, title: e });
				if (e === now) b.className = "on";
				b.addEventListener("click", () => set(e));
				grid.append(b);
			}
			box.append(grid);
		}
		const own = document.createElement("form");
		own.className = "icon-own";
		const input = Object.assign(document.createElement("input"), { type: "text", placeholder: "Or type or paste an emoji", value: now, maxLength: 12 });
		input.setAttribute("aria-label", "Icon");
		own.append(input, Object.assign(document.createElement("button"), { type: "submit", textContent: "Use" }));
		own.addEventListener("submit", (e) => {
			e.preventDefault();
			const icon = cleanIcon(input.value);
			if (!icon && input.value.trim()) return toast("That's too long for an icon: use an emoji or a symbol or two.");
			set(icon);
		});
		box.append(own);
		if (now) {
			const rm = Object.assign(document.createElement("button"), { type: "button", textContent: "Remove icon", className: "danger" });
			rm.addEventListener("click", () => set(""));
			box.append(rm);
		}
		return box;
	}], x, y);
}

// A note's icon is its icon: property; a folder's is in the Settings note.
async function setItemIcon(item, icon) {
	if (item.endsWith("/")) {
		const s = appSettings(), key = folderKey(item), icons = { ...s.icons };
		if (icon) icons[key] = icon; else delete icons[key];
		await saveSettings({ ...s, icons });
	} else await dataviewVault.write(item, (t) => (icon ? setProperty(t, "icon", icon) : deleteKey(t, "icon")));
	renderTree();
	renderTabs();
	showPath();
}

const parentFolder = (item) => {
	const q = item.endsWith("/") ? item.slice(0, -1) : item;
	return q.includes("/") ? q.slice(0, q.lastIndexOf("/") + 1) : "";
};

function renameItem(item) {
	const input = prompt(item.endsWith("/") ? "Rename folder:" : "Rename note:", itemLabel(item));
	if (input == null || input.trim() === itemLabel(item)) return;
	moveItem(item, parentFolder(item), input.trim().replace(/\.md$/i, ""));
}

// "Move to…": pick a folder from the vault's folders.
function moveItemTo(item) {
	const list = visible();
	const home = commonFolder(list);
	const folders = new Set([home]);
	for (const n of list) {
		const parts = n.path.split("/").slice(0, -1);
		for (let i = 1; i <= parts.length; i++) folders.add(parts.slice(0, i).join("/") + "/");
	}
	const here = parentFolder(item);
	const items = [...folders]
		.filter((f) => f.startsWith(home) && f !== here && !(item.endsWith("/") && f.startsWith(item)))
		.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
		.map((f) => ({ label: folderLabel(f), run: () => moveItem(item, f) }));
	openPalette({
		placeholder: `Move “${itemLabel(item)}” to…`,
		items,
		empty: (q) => ({ label: `New folder “${q}”`, detail: "create", run: () => moveItem(item, home + q.trim().replace(/^\/+|\/+$/g, "") + "/") }),
	});
}

// Moves a note or folder into folder (renaming it to newName on the way), and
// points links to it at its new place. A move is a new note plus a delete of
// the old one, as a rename is.
async function moveItem(item, folder, newName = null) {
	const list = visible();
	const paths = list.map((n) => n.path);
	const { pairs, error } = movePlan(paths, item, folder, newName);
	if (error) return toast(error);
	if (!pairs.length) return;
	if (pairs.some((p) => !isNotePath(p.to))) return toast("That isn't a usable name.");
	const was = editor.path;
	const map = await relocate(pairs, paths, null);
	const destFolder = item.endsWith("/") ? pairs[0].to.slice(0, pairs[0].to.length - (pairs[0].from.length - item.length)) : null;
	await followPins(map, paths, destFolder && item, destFolder);
	// A renamed folder keeps its place in its parent's binder.
	if (destFolder && newName != null) {
		const bp = binderPath(parentFolder(item));
		if (dataviewVault.text(bp) != null) await dataviewVault.write(bp, (t) => renameFolderEntry(t, itemLabel(item), newName));
	}
	if (destFolder) followFolderTabs(item, destFolder);
	if (destFolder) {
		const base = commonFolder(list), s = appSettings();
		const icons = moveFolderIcons(s.icons, item.slice(base.length).replace(/\/+$/, ""), destFolder.slice(base.length).replace(/\/+$/, ""));
		if (icons) await saveSettings({ ...s, icons });
	}
	if (item.endsWith("/")) {
		const dest = destFolder;
		openFolders = new Set([...openFolders].map((f) => (f.startsWith(item) ? dest + f.slice(item.length) : f)));
	}
	for (let i = folder.indexOf("/"); i >= 0; i = folder.indexOf("/", i + 1)) openFolders.add(folder.slice(0, i + 1));
	writeJSON(OPEN_KEY, [...openFolders]);
	if (was && map.has(was)) openNote(map.get(was), { tab: false });
	else renderTabs();
	renderTree();
	renderStatus();
	scheduleSync(0);
	toast(newName != null
		? `Renamed to “${newName}”.`
		: `Moved ${pairs.length === 1 && !item.endsWith("/") ? `“${name(item)}”` : `“${itemLabel(item)}” (${pairs.length} note${pairs.length === 1 ? "" : "s"})`} to ${folderLabel(folder)}.`);
	return map;
}

// Deletes a note, or every note in a folder, after asking.
async function deleteItem(item) {
	if (!item.endsWith("/")) return removeNote(item);
	const inside = visible().filter((n) => n.path.startsWith(item)).map((n) => n.path);
	if (!inside.length) return;
	if (!confirm(`Delete the folder “${itemLabel(item)}” and the ${inside.length} note${inside.length === 1 ? "" : "s"} in it? They're removed from the vault on every device.`)) return;
	for (const p of inside) {
		await change(p, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
		editor.forget(p);
	}
	bookmarks = bookmarks.filter((p) => !p.startsWith(item));
	writeJSON(BOOKMARKS_KEY, bookmarks);
	const open = (editor.path && editor.path.startsWith(item)) || (folderTab && shownFolder().startsWith(item));
	tabs = tabs.filter((p) => !p.startsWith(item) && !(isFolderTab(p) && p.slice(FOLDER_TAB.length).startsWith(item)));
	saveTabs();
	if (open) openNote(tabs.find(tabOpen) || null, { tab: false });
	else renderTabs();
	renderTree();
	renderStatus();
	scheduleSync(0);
	toast(`Deleted “${itemLabel(item)}” (${inside.length} note${inside.length === 1 ? "" : "s"}).`);
}

// Bookmarked notes, and every tag with its count, above the folders. Both
// fold, and stay folded or open on this device.
const BOOKMARKS_KEY = "wr1t3r-bookmarks";
let bookmarks = readJSON(BOOKMARKS_KEY, []);
const SECTIONS_KEY = "wr1t3r-side-sections";
const sections = readJSON(SECTIONS_KEY, { bookmarks: true, tags: false });

function sideSection(key, title, into) {
	const d = document.createElement("details");
	d.className = "side-section";
	d.open = !!sections[key];
	const sum = document.createElement("summary");
	sum.textContent = title;
	const kids = document.createElement("div");
	kids.className = "kids";
	d.append(sum, kids);
	d.addEventListener("toggle", () => { sections[key] = d.open; writeJSON(SECTIONS_KEY, sections); });
	into.append(d);
	return kids;
}

function drawBookmarks(tree, colorOf, allowed = null) {
	const marked = bookmarks.filter((p) => isOpenable(p) && (!allowed || allowed(p)));
	if (!marked.length) return;
	const kids = sideSection("bookmarks", `Bookmarks`, tree);
	for (const p of marked) {
		const a = link(notes.get(p), name(p));
		const c = colorOf(p);
		if (c) a.style.setProperty("--fc", c); // its folder's color, as in the list below
		onMenu(a, (x, y) => showMenu([pinEntry(p), dailyEntry(p), ["Remove bookmark", () => toggleBookmark(p)]], x, y));
		kids.append(a);
	}
}

function toggleBookmark(path = editor.path) {
	if (!path) return;
	bookmarks = bookmarks.includes(path) ? bookmarks.filter((p) => p !== path) : [...bookmarks, path];
	writeJSON(BOOKMARKS_KEY, bookmarks);
	renderBookmarkButton();
	renderTree();
}

function renderBookmarkButton() {
	const on = !!editor.path && bookmarks.includes(editor.path);
	const b = $("bookmark");
	b.textContent = on ? "★" : "☆";
	b.classList.toggle("on", on);
	b.setAttribute("aria-pressed", String(on));
	b.title = on ? "Remove bookmark" : "Bookmark this note";
}

// ---- Home ------------------------------------------------------------------------
//
// With no note open, Home shows the quote, today's prompt, and a grid of pinned
// tiles. The pins live in the vault (src/home.js), so every device has them.

const homeFile = () => { const list = visible(); return homePath(list.map((n) => n.path), commonFolder(list)); };

function homeText() {
	const path = homeFile(), n = notes.get(path);
	if (!n || n.deleted || n.binary) return null;
	return path === editor?.path ? editor.text() : n.text;
}

const pins = () => readPins(homeText() || "");

// Cards pinned to every daily note: the Home note's daily: list. Read on each
// edit of a daily note, so kept while the Home note's text is the same.
let dailyCache = { text: null, list: [] };
function dailyPinList() {
	const text = homeText() || "";
	if (text !== dailyCache.text) dailyCache = { text, list: readPins(text, DAILY_KEY) };
	return dailyCache.list.map((p) => ({ ...p }));
}

// ---- Notebook settings: which areas are on, and wr1t3r's own folders --------
//
// In _wr1t3r/Settings.md beside the Home note (src/features.js), so every
// device has the same ones. With no Settings note, everything is on.

const settingsFile = () => { const h = homeFile(); return settingsPath(visible().map((n) => n.path), h.slice(0, h.lastIndexOf("/") + 1)); };
let settingsCache = { text: null, value: readSettings("") };
function appSettings() {
	const path = settingsFile(), n = notes.get(path);
	const text = !n || n.deleted || n.binary ? "" : path === editor?.path ? editor.text() : n.text;
	if (text !== settingsCache.text) settingsCache = { text, value: readSettings(text) };
	return settingsCache.value;
}
// An auto area nobody's switched on or off (null) follows the notebook: the
// website is on once a note is published. Worked out in applyFeatures.
let autoWebsite = false;
const featureOn = (id) => {
	if (!id) return true;
	const v = appSettings().features[id];
	return v == null ? id === "website" && autoWebsite : v !== false;
};
const featuresNow = () => Object.fromEntries(FEATURE_AREAS.map((a) => [a.id, featureOn(a.id)]));
// One of wr1t3r's own folders (or the Inbox note), under the notes' folder:
// an older "_uploads/" while the notebook still has one (src/build.js).
let ownCache = { version: null, folders: {} };
function ownFolder(id) {
	if (ownCache.version !== notes.version) ownCache = { version: notes.version, folders: {} };
	return (ownCache.folders[id] ??= ((list) => {
		const root = commonFolder(list);
		return root + ownFolderIn(list.map((n) => n.path), root, appSettings().folders[id]);
	})(visible()));
}
// Where daily or weekly notes go under root, the same way.
const dailyFolder = (root) => ownFolderIn(visible().map((n) => n.path), root, DAILY_FOLDER);
const weeklyFolder = (root) => ownFolderIn(visible().map((n) => n.path), root, WEEKLY_FOLDER);
// Templates, wr1t3r's own files and binders start empty; any other new note
// starts with the Note template's properties, so it's ready to publish.
const startsBlank = (path) => isTemplatePath(path) || isAppFile(path) || isBinder(path);

async function saveSettings(next) {
	const path = settingsFile();
	if (dataviewVault.text(path) != null) await dataviewVault.write(path, (t) => writeSettings(t, next));
	else {
		if (!visible().length) return toast("The vault hasn't loaded yet.");
		const text = writeSettings("", next);
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		renderStatus();
		scheduleSync();
	}
	applyFeatures();
}

// ---- The first run (src/onboarding.js) ---------------------------------------
//
// After a sync that finds the notebook empty, ask what it's for once on this
// device. Start turns those areas on (and the rest off) in the Settings note,
// and can add starter notes; Skip leaves everything on.

const WELCOMED = "wr1t3r-welcomed";
function maybeWelcome() {
	if (visible().length || readRaw(WELCOMED) || !$("welcome").hidden) return;
	const box = $("welcomeUses");
	box.textContent = "";
	for (const u of USES) {
		const lab = document.createElement("label");
		const input = Object.assign(document.createElement("input"), { type: "checkbox", value: u.id, checked: DEFAULT_USES.includes(u.id) });
		const [label, detail] = (onDropbox && u.here) || [u.label, u.detail];
		lab.append(input, Object.assign(document.createElement("b"), { textContent: label }), Object.assign(document.createElement("span"), { textContent: detail }));
		box.append(lab);
	}
	$("welcomeIos").hidden = !needsHomeScreen(navigator.userAgent, matchMedia("(display-mode: standalone)").matches || navigator.standalone === true, navigator.maxTouchPoints);
	$("welcome").hidden = false;
	$("welcomeGo").focus();
}

async function finishWelcome(start) {
	storeRaw(WELCOMED, "1");
	$("welcome").hidden = true;
	if (!start || visible().length) return; // something synced in meanwhile: leave it be
	const uses = [...$("welcomeUses").querySelectorAll("input:checked")].map((i) => i.value);
	const features = featuresFor(uses);
	// The Welcome note always: it says how to use what was just switched on.
	const files = starterNotes(uses, "", { worker: !onDropbox }).filter((f) => $("welcomeStarter").checked || f.path === "Welcome.md");
	if (Object.values(features).includes(false)) files.push({ path: "_wr1t3r/Settings.md", text: writeSettings("", { ...readSettings(""), features }) });
	for (const f of files) await change(f.path, (cur) => ({ path: f.path, text: f.text, base: cur?.base ?? null, dirty: true, deleted: false }));
	applyFeatures();
	renderTree();
	renderStatus();
	scheduleSync(0);
	if (files.some((f) => f.path === "Welcome.md")) openNote("Welcome.md");
}

// "Getting started": the Welcome note if it's still there, or a new one for
// the areas that are on now.
async function openGuide() {
	const path = "Welcome.md", here = (p) => notes.get(p) && !notes.get(p).deleted;
	if (!here(path)) {
		const text = guideText(featuresNow(), { worker: !onDropbox, story: here("My Story/01 Opening.md") });
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		renderTree();
		renderStatus();
		scheduleSync();
	}
	openNote(path);
}

// ---- The license key (src/license.js) -----------------------------------------
//
// Only a build with VITE_POLAR_ORG_ID asks for one. A trial per device, then
// the key window until a key is activated; Settings > License shows it.

const env = import.meta.env || {};
const LICENSE = { org: env.VITE_POLAR_ORG_ID || "", benefit: env.VITE_POLAR_BENEFIT_ID || "", api: env.VITE_LICENSE_API || DEFAULT_API, buy: env.VITE_BUY_URL || "" };
const licensing = !!LICENSE.org;
const LICENSE_KEY = "wr1t3r-license", TRIAL_KEY = "wr1t3r-trial-start";
const savedLicense = () => readJSON(LICENSE_KEY, null);
const licenseNow = () => licenseState(savedLicense(), Number(readRaw(TRIAL_KEY)) || null);

function deviceName() {
	const ua = navigator.userAgent;
	const kind = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux|CrOS/.test(ua) ? "Linux" : "a browser";
	return "wr1t3r on " + kind;
}

function setupLicense() {
	if (!licensing) {
		document.querySelectorAll('[data-tab="license"]').forEach((el) => el.remove());
		return;
	}
	if (!readRaw(TRIAL_KEY)) storeRaw(TRIAL_KEY, String(Date.now()));
	$("licenseBuy").hidden = !LICENSE.buy;
	if (LICENSE.buy) $("licenseBuy").href = LICENSE.buy;
	$("licenseForm").addEventListener("submit", (e) => { e.preventDefault(); enterLicense(); });
	$("licenseLater").addEventListener("click", () => ($("license").hidden = true));
	$("licenseOut").addEventListener("click", () => signOut());
	const st = licenseNow();
	if (st.status === "ended") showLicense(true);
	else if (st.status === "trial" && st.daysLeft <= 3) toast(`wr1t3r's free trial ends in ${st.daysLeft} day${st.daysLeft === 1 ? "" : "s"}. Settings > License takes your key.`, 8000);
	recheckLicense();
}

// The license note (src/license.js): the key and the devices it's on, in
// _wr1t3r/License.md beside the Home note.
const licenseFile = () => homeFile().replace(/[^/]*$/, "License.md");
function licenseNote() {
	const n = notes.get(licenseFile());
	return readLicenseNote(!n || n.deleted || n.binary ? "" : n.text);
}
async function changeLicenseNote(fn) {
	if (!visible().length) return; // not loaded yet: noteLicense() catches up after the sync
	const path = licenseFile();
	await change(path, (cur) => {
		const text = cur && !cur.deleted && !cur.binary ? cur.text : null;
		const next = writeLicenseNote(text, fn(readLicenseNote(text)));
		if (next === text) return undefined;
		return { ...(cur || { path, base: null }), path, text: next, dirty: true, deleted: false };
	});
	scheduleSync();
}
// After each sync: this device goes in the license note if it isn't there,
// which also covers devices licensed before the note existed.
function noteLicense() {
	if (!licensing) return;
	const lic = savedLicense();
	// The key window went up before the notes were in: fill in the note's key now.
	if (!lic && !$("license").hidden && !$("licenseKey").value && licenseNote().key) showLicense($("license").dataset.required === "1");
	if (!lic?.instance) return;
	const note = licenseNote();
	if (note.key === lic.key && note.devices.some((d) => d.id === lic.instance)) return;
	changeLicenseNote((n) => withDevice(n, lic, deviceName()));
}

// The license note's devices, each but this one with a button that frees its
// place on the key. Works for a lost device: freeing needs only the key and
// the activation's id. freed() runs after one goes.
function licenseDevices(freed) {
	const lic = savedLicense(), note = licenseNote();
	const list = Object.assign(document.createElement("ul"), { className: "license-devices" });
	for (const d of note.devices) {
		const here = lic?.key === note.key && lic.instance === d.id;
		const li = document.createElement("li");
		li.append(Object.assign(document.createElement("span"), { textContent: d.name + (here ? " (this device)" : "") + (d.added ? ", added " + d.added : "") }));
		if (!here) {
			const b = Object.assign(document.createElement("button"), { type: "button", textContent: "Free" });
			b.addEventListener("click", async () => {
				if (!confirm(`Free ${d.name}'s place on the key? If it's still in use, it goes back to asking for the key.`)) return;
				b.disabled = true;
				try {
					await deactivateLicense({ key: note.key, instance: d.id }, LICENSE);
					await changeLicenseNote((n) => withoutDevice(n, d.id));
					freed();
				} catch (err) {
					toast(err instanceof TypeError ? "Couldn't reach Polar." : err.message);
					b.disabled = false;
				}
			});
			li.append(b);
		}
		list.append(li);
	}
	return list;
}

// The key window. required: the trial is over, so it can't be put away.
function showLicense(required = false) {
	const saved = licenseNote().key;
	if (saved && !$("licenseKey").value) $("licenseKey").value = saved;
	const where = saved ? "Your key is filled in from _wr1t3r/License.md in your notes." : "It's on your Polar purchases page, linked from your receipt email.";
	$("licenseTitle").textContent = required ? "Your free trial has ended" : "Enter your license key";
	$("licenseHint").textContent = required
		? "Your notes are safe in your own storage. To keep writing in wr1t3r, enter your license key. " + where
		: where;
	$("licenseDevices").hidden = true;
	$("licenseLater").hidden = required;
	$("licenseOut").hidden = !required;
	$("licenseError").hidden = true;
	$("license").hidden = false;
	$("license").dataset.required = required ? "1" : "";
	$("licenseKey").focus();
}

async function enterLicense() {
	const go = $("licenseGo"), err = $("licenseError");
	go.disabled = true;
	err.hidden = true;
	try {
		const lic = await activateLicense($("licenseKey").value, { ...LICENSE, name: deviceName() });
		writeJSON(LICENSE_KEY, lic);
		changeLicenseNote((n) => withDevice(n, lic, deviceName()));
		$("licenseDevices").hidden = true;
		$("licenseKey").value = "";
		$("license").hidden = true;
		toast(lic.name ? `Thanks, ${lic.name}. wr1t3r is yours.` : "Thanks. wr1t3r is yours.");
		renderLicenseSettings();
	} catch (e) {
		err.textContent = e instanceof TypeError ? "Couldn't reach Polar. Check the connection and try again." : e.message;
		err.hidden = false;
		// Full: the devices the license note knows of, to free one and try again.
		const box = $("licenseDevices");
		box.hidden = !(e.full && licenseNote().key === cleanKey($("licenseKey").value) && licenseNote().devices.length);
		if (!box.hidden) {
			err.textContent = "That key is already on as many devices as it allows. Free one you've lost or stopped using, and this device takes its place. Not listed? Email hello@wr1t3r.app.";
			box.replaceChildren(licenseDevices(() => enterLicense()));
		}
	} finally {
		go.disabled = false;
	}
}

// About once a week while online. Offline or a server hiccup changes nothing.
async function recheckLicense() {
	const lic = savedLicense();
	if (!dueCheck(lic) || !navigator.onLine) return;
	let next;
	try { next = await checkLicense(lic, LICENSE); } catch { return; }
	if (next) return writeJSON(LICENSE_KEY, next);
	storeRaw(LICENSE_KEY, null);
	changeLicenseNote((n) => withoutDevice(n, lic.instance));
	renderLicenseSettings();
	if (licenseNow().status === "ended") showLicense(true);
	toast("This device's license key is no longer active.", 8000);
}

// Settings > License.
function renderLicenseSettings() {
	const pane = document.querySelector('.set-pane[data-tab="license"]');
	if (!pane) return;
	pane.textContent = "";
	const lic = savedLicense(), st = licenseNow();
	const p = (t, cls) => Object.assign(document.createElement("p"), { textContent: t, className: cls || "" });
	const button = (t, fn) => { const b = Object.assign(document.createElement("button"), { type: "button", textContent: t }); b.addEventListener("click", fn); return b; };
	const h2 = Object.assign(document.createElement("h2"), { textContent: "This device" });
	pane.append(h2);
	if (st.status === "licensed") {
		pane.append(p(`Licensed${lic.name ? " to " + lic.name : ""}. Key ${maskKey(lic.key)}.`));
		pane.append(button("Remove from this device", async (e) => {
			if (!confirm("Remove the license from this device? You can enter the key again, here or on another device.")) return;
			e.target.disabled = true;
			try {
				await deactivateLicense(lic, LICENSE);
				storeRaw(LICENSE_KEY, null);
				await changeLicenseNote((n) => withoutDevice(n, lic.instance));
				renderLicenseSettings();
				if (licenseNow().status === "ended") showLicense(true);
			} catch (err) {
				toast(err instanceof TypeError ? "Couldn't reach Polar." : err.message);
				e.target.disabled = false;
			}
		}));
		pane.append(p("Frees this device's place on the key, so you can use it on another one.", "hint"));
	} else {
		pane.append(p(st.status === "trial" ? `Free trial: ${st.daysLeft} day${st.daysLeft === 1 ? "" : "s"} left on this device.` : "The free trial has ended on this device."));
		pane.append(button("Enter license key", () => showLicense(st.status === "ended")));
		if (LICENSE.buy) {
			const a = Object.assign(document.createElement("a"), { href: LICENSE.buy, target: "_blank", rel: "noopener", textContent: "Buy wr1t3r" });
			pane.append(Object.assign(document.createElement("p"), { className: "hint" }).appendChild(a).parentNode);
		}
	}
	const note = licenseNote();
	if (note.devices.length && (!lic || lic.key === note.key)) {
		pane.append(Object.assign(document.createElement("h2"), { textContent: "Devices on your key" }));
		pane.append(licenseDevices(() => renderLicenseSettings()));
		pane.append(p("From _wr1t3r/License.md in your notes. Free one you've lost, wiped or stopped using, so the key can go on another. Lost track of one that isn't listed? Email hello@wr1t3r.app.", "hint"));
	}
}

// Hides what belongs to areas that are off: body.no-<area> (style.css) and
// anything marked data-feature="<area>".
let featuresShown = "";
function applyFeatures() {
	const s = appSettings();
	if (s.features.website == null) autoWebsite = visible().some((n) => !n.binary && /^publish\s*:/im.test(n.text || "") && isPublished(n.path, n.text));
	const key = JSON.stringify([s, autoWebsite]);
	if (key === featuresShown) return;
	featuresShown = key;
	const calendarWasOff = document.body.classList.contains("no-calendar");
	for (const a of FEATURE_AREAS) document.body.classList.toggle("no-" + a.id, !featureOn(a.id));
	renderFeatureSettings(); // also what Search settings looks through
	if (s.features.calendar && calendarWasOff) loadAgenda();
	applyNotebook();
}

// Settings > Help's guide button, and the same one in Features.
const helpGuide = () => { openSettings(false); openGuide(); };
$("helpGuide").addEventListener("click", helpGuide);

// Settings > Features: a switch per area, and the folders.
function renderFeatureSettings() {
	const pane = document.querySelector('.set-pane[data-tab="features"]');
	const s = appSettings();
	pane.textContent = "";
	const h2 = (t) => { const h = document.createElement("h2"); h.textContent = t; return h; };
	const hint = (t) => { const p = document.createElement("p"); p.className = "hint"; p.textContent = t; return p; };
	const guide = Object.assign(document.createElement("button"), { type: "button", textContent: "Getting started guide" });
	guide.addEventListener("click", helpGuide);
	pane.append(hint("How to use each part that's on: the Welcome note, or a new one if it's gone."), guide);
	const layoutSeg = document.createElement("div");
	layoutSeg.className = "seg";
	for (const [value, label] of [["classic", "Classic"], ["notebooks", "Notebook tabs"]]) {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = label;
		b.setAttribute("aria-pressed", String((LAYOUTS.includes(s.layout) ? s.layout : "classic") === value));
		b.addEventListener("click", () => { if (appSettings().layout !== value) saveSettings({ ...appSettings(), layout: value }).then(renderFeatureSettings); });
		layoutSeg.append(b);
	}
	pane.append(h2("Layout"), layoutSeg, hint("Notebook tabs puts Notes, Write, Planner and Journal down the left, and open notes down the right. Classic leaves everything as it was; your notes stay where they are either way."));
	for (const a of FEATURE_AREAS) {
		if (onDropbox && a.id === "audio") continue; // transcripts and voice memos go through the Worker
		const [label, detail] = (onDropbox && a.here) || [a.label, a.detail];
		const seg = document.createElement("div");
		seg.className = "seg";
		seg.title = detail;
		for (const [on, label] of [[true, "On"], [false, "Off"]]) {
			const b = document.createElement("button");
			b.type = "button";
			b.textContent = label;
			b.setAttribute("aria-pressed", String(featureOn(a.id) === on));
			b.addEventListener("click", () => { if (s.features[a.id] !== on) saveSettings({ ...s, features: { ...s.features, [a.id]: on } }).then(renderFeatureSettings); });
			seg.append(b);
		}
		pane.append(h2(label), seg, hint(detail + "."));
	}
	if (onDropbox && googleClientId()) {
		const t = googleTokens();
		const btn = (words, fn) => { const b = Object.assign(document.createElement("button"), { type: "button", textContent: words }); b.addEventListener("click", fn); return b; };
		pane.append(h2("Google Calendar"), ...(pageGoogle
			? [hint(`Connected${t?.email ? " as " + t.email : ""}. The agenda, month view and Timeline show your Google calendars, and new events go there.`), btn("Disconnect Google Calendar", disconnectGoogle)]
			: [hint("Show your Google calendars in the agenda, and add events to them, instead of wr1t3r's own calendar. Events already in wr1t3r's calendar stay in its Calendar folder. Your calendar goes straight between this browser and Google."), btn("Connect Google Calendar", connectGoogleCalendar)]));
	}
	nextcloudCalendarSettings(pane, h2, hint);
	pane.append(h2("Folders"), hint("wr1t3r's own folders, inside the notes' folder. Notes already there stay where they are."));
	for (const f of FOLDER_SETTINGS) {
		const input = document.createElement("input");
		input.type = "text";
		input.value = s.folders[f.id];
		input.placeholder = f.dflt;
		input.setAttribute("aria-label", f.label);
		input.title = f.detail;
		const save = () => {
			const v = cleanFolder(f.id, input.value);
			input.value = v;
			if (v !== appSettings().folders[f.id]) saveSettings({ ...appSettings(), folders: { ...appSettings().folders, [f.id]: v } });
		};
		input.addEventListener("change", save);
		input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } });
		const row = document.createElement("div");
		row.className = "set-folder";
		const lab = document.createElement("label");
		lab.textContent = f.label;
		lab.append(input);
		row.append(lab);
		pane.append(row);
	}
	pane.append(hint("These sync to every device through _wr1t3r/Settings.md, which stays out of the notes list."));
}

// ---- Notebook tabs -------------------------------------------------------------------
//
// Settings > Features > Layout: Notebook tabs adds the vertical notebook rail
// on the left and moves the open-note tabs to a vertical strip on the right.
// Everything is still the same vault, notes and commands; Classic is one click
// away and leaves every note untouched.

const NOTEBOOK_KEY = "wr1t3r-notebook", NOTE_TABS_KEY = "wr1t3r-note-tabs-shut";
const wideNoteTabs = matchMedia("(min-width: 1180px)");
let activeNotebook = readRaw(NOTEBOOK_KEY) || "notes";
let showAllNotes = false;

const notebooksOn = () => appSettings().layout === "notebooks";
const notebookNow = () => (visibleNotebooks(featuresNow()).some((n) => n.id === activeNotebook) ? activeNotebook : "notes");
const notebookFilterActive = () => notebooksOn() && notebookNow() !== "notes" && !showAllNotes;

// What counts as a project folder or a media log folder, worked out from the
// vault: _Binder.md marks projects (Write); folders whose notes mostly have
// rating/shelf/status are media logs (Journal). Kept while the vault is unchanged.
let notebookCtxCache = { version: -1, value: null };
function notebookContext() {
	if (notebookCtxCache.version === notes.version && notebookCtxCache.value) return notebookCtxCache.value;
	const list = visible();
	// A long-form project is a folder whose _Binder.md has compile settings
	// (New project writes them); plain folders made with New folder have an
	// empty binder and stay out of Write.
	const binderFolders = [...new Set(list.filter((n) => !n.binary && isBinder(n.path) && Object.keys(readBinder(n.text || "").compile).length).map((n) => n.path.slice(0, n.path.lastIndexOf("/") + 1)))];
	const logFolders = [];
	if (featureOn("media")) {
		const dirs = new Map();
		for (const n of list) {
			if (n.binary || !/\.md$/i.test(n.path) || isAppFile(n.path) || isTemplatePath(n.path)) continue;
			const dir = n.path.slice(0, n.path.lastIndexOf("/") + 1);
			let logs = dirs.get(dir);
			if (!logs) { logs = []; dirs.set(dir, logs); }
			logs.push(logOf(n));
		}
		for (const [dir, logs] of dirs) if (looksLikeLogs(logs)) logFolders.push(dir);
	}
	notebookCtxCache = { version: notes.version, value: { list, binderFolders, logFolders } };
	return notebookCtxCache.value;
}
function noteShownInNotebook(path) {
	return !notebookFilterActive() || noteInNotebook(notebookNow(), path, notebookContext());
}
function folderShownInNotebook(folder) {
	if (!notebookFilterActive()) return true;
	const id = notebookNow(), ctx = notebookContext();
	const raw = String(folder || "").toLowerCase().replace(/^\/+/, "");
	const root = commonFolder(ctx.list).toLowerCase();
	const prefixes = [raw];
	if (root && !raw.startsWith(root)) prefixes.push(root + raw);
	return ctx.list.some((n) => !n.binary && noteInNotebook(id, n.path, ctx) && prefixes.some((pre) => n.path.toLowerCase().startsWith(pre)));
}
function notebookEmptyHint() {
	if (showAllNotes || notebookNow() === "notes") return "No notes yet.";
	const id = notebookNow();
	return id === "write" ? "No projects yet. Use New project to start one." : id === "planner" ? "No planner notes yet. Open Today or This week." : "Nothing journaled yet.";
}

async function setLayout(layout) {
	if (!LAYOUTS.includes(layout) || appSettings().layout === layout) return;
	await saveSettings({ ...appSettings(), layout });
	toast(layout === "notebooks" ? "Notebook tabs on. Notes stay where they are." : "Classic layout on. Notes stay where they are.");
}

function setNotebook(id) {
	if (!NOTEBOOKS.some((n) => n.id === id)) return;
	if (!visibleNotebooks(featuresNow()).some((n) => n.id === id)) return toast("Turn that notebook's features on under Settings > Features first.");
	activeNotebook = id;
	showAllNotes = false;
	storeRaw(NOTEBOOK_KEY, id);
	closeDateAgenda();
	applyNotebook();
	$("app").classList.remove("menu-open");
}

function notebookActions(id) {
	if (id === "write") return [
		["New project", newProject, "longform"],
		["Storyboard", () => pickFolder("corkboard"), "longform"],
		["Outliner", () => pickFolder("outliner"), "longform"],
		["Draft", () => pickFolder("scrivenings"), "longform"],
		["Compile", () => pickFolder("compile"), "longform"],
	].filter(([, , area]) => featureOn(area));
	if (id === "planner") return [
		["Today", () => openDaily(), "daily"],
		["This week", () => openWeekly(), "weekly"],
		["Month & calendar", () => openCalendar(), "monthly"],
	].filter(([, , area]) => featureOn(area));
	if (id === "journal") return [
		["Log food", logFood, "health"],
		["Open stats", () => pickFolder("stats"), "media"],
	].filter(([, , area]) => featureOn(area));
	return [];
}

function renderNotebookRail() {
	const rail = $("notebookTabs"), pick = $("notebookPickWrap");
	if (!rail || !pick) return;
	rail.replaceChildren();
	pick.replaceChildren();
	if (!notebooksOn()) return;
	const list = visibleNotebooks(featuresNow()), current = notebookNow();
	const make = (nb, cls) => {
		const b = document.createElement("button");
		b.type = "button";
		b.className = cls;
		b.dataset.nb = nb.id;
		b.setAttribute("role", "tab");
		b.setAttribute("aria-selected", String(nb.id === current));
		b.tabIndex = nb.id === current ? 0 : -1;
		b.title = nb.detail;
		const ico = document.createElement("span");
		ico.className = "ico";
		ico.setAttribute("aria-hidden", "true");
		ico.innerHTML = nb.svg;
		b.append(ico, document.createTextNode(nb.label));
		b.addEventListener("click", () => setNotebook(nb.id));
		return b;
	};
	for (const nb of list) {
		rail.append(make(nb, "nb-tab"));
		pick.append(make(nb, "nb-pick-tab"));
	}
}

function renderNotebookNav() {
	const box = $("notebookNav");
	if (!box) return;
	box.replaceChildren();
	if (!notebooksOn()) { box.hidden = true; return; }
	const nb = notebookById(notebookNow());
	if (nb.id === "notes") { box.hidden = true; return; }
	const items = notebookActions(nb.id);
	const sections = notebookSections(nb.id, FEATURE_AREAS, featuresNow());
	box.hidden = false;
	box.title = sections.length ? sections.map((a) => a.label).join(" · ") : nb.detail;
	const title = document.createElement("div");
	title.className = "notebook-nav-title";
	title.textContent = nb.label;
	const detail = document.createElement("div");
	detail.className = "notebook-nav-detail";
	detail.textContent = nb.detail;
	box.append(title, detail);
	for (const [label, run] of items) {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = label;
		b.addEventListener("click", () => { box.hidden = true; run(); });
		box.append(b);
	}
}

function renderAllNotesButton() {
	const btn = $("allNotesBtn");
	if (!btn) return;
	const show = notebooksOn() && notebookNow() !== "notes";
	btn.hidden = !show;
	if (!show) return;
	const nb = notebookById(notebookNow());
	btn.textContent = showAllNotes ? `Only ${nb.label}` : "All notes";
	btn.title = showAllNotes ? `Show only ${nb.label} notes` : "Show every note in this tab";
	btn.setAttribute("aria-pressed", String(showAllNotes));
}

function pinInNotebook(pin, paths, file) {
	if (!notebookFilterActive()) return true;
	const id = notebookNow(), k = pinKind(pin.link);
	if (k.kind === "note") { const q = pinPath(pin, paths, file); return !!q && noteShownInNotebook(q); }
	if (k.kind === "folder") return folderShownInNotebook(k.folder);
	if (k.kind === "view") return k.view === "stats" ? id === "journal" : id === "write" && folderShownInNotebook(k.folder);
	if (k.kind === "habits") return id === "planner";
	if (k.kind === "neighbors") return id === "notes";
	if (k.kind === "command") { const area = commandArea(k.command); return !area || notebookForArea(area) === id; }
	if (k.kind === "url") return id === "journal";
	return true;
}
// The Home pins shown in the active notebook, with each shown pin's index in
// the full list (for menus and dragging); section headers with nothing left
// under them are dropped.
function notebookPins(all, paths, file) {
	if (!notebookFilterActive()) return { pins: all, map: all.map((_, i) => i) };
	const pins = [], map = [], heads = [], headIdx = [];
	for (let i = 0; i < all.length; i++) {
		const p = all[i];
		if (isSection(p)) { heads.length = 0; headIdx.length = 0; heads.push(p); headIdx.push(i); continue; }
		if (!pinInNotebook(p, paths, file)) continue;
		pins.push(...heads, p);
		map.push(...headIdx, i);
		heads.length = 0;
		headIdx.length = 0;
	}
	return { pins, map };
}

function renderNotebookCrumb() {
	const crumb = $("notebookCrumb");
	if (!crumb) return;
	const on = notebooksOn();
	crumb.hidden = !on;
	crumb.replaceChildren();
	if (!on) return;
	const nb = notebookById(notebookNow());
	const part = (text, cls) => Object.assign(document.createElement("span"), { textContent: text, className: cls || "" });
	crumb.append(part(nb.label, "nb-crumb-now"));
	const cur = activeTab();
	if (cur) crumb.append(part("›", "nb-crumb-sep"), part(tabName(cur), "nb-crumb-note"));
}

function syncNoteTabsLayout() {
	const tabsEl = $("tabs"), slot = $("tabSlot"), body = $("noteTabsBody");
	if (!tabsEl || !slot || !body) return;
	// With the right column folded away the tabs go back to the header, so an
	// open note is always in reach.
	const vertical = notebooksOn() && wideNoteTabs.matches && !rightShut();
	const home = vertical ? body : slot, moved = tabsEl.parentElement !== home;
	if (vertical) {
		// Under the month, or straight in the column when the calendar is off
		// (its whole panel is hidden then).
		const strip = $("noteTabs");
		if (featureOn("calendar")) { if (strip.parentElement !== $("agenda")) $("calMonth").after(strip); }
		else if (strip.parentElement !== $("rightcol")) $("rightcol").prepend(strip);
		if (moved) body.append(tabsEl);
		tabsEl.setAttribute("aria-orientation", "vertical");
		$("noteTabs").hidden = false;
	} else {
		if (moved) slot.append(tabsEl);
		tabsEl.setAttribute("aria-orientation", "horizontal");
		$("noteTabs").hidden = true;
	}
	const shut = readRaw(NOTE_TABS_KEY) === "1";
	$("app").classList.toggle("note-tabs-shut", vertical && shut);
	const btn = $("noteTabsBtn");
	if (btn) {
		const shown = vertical && !shut;
		btn.setAttribute("aria-pressed", String(shown));
		btn.setAttribute("aria-label", shown ? "Hide open notes" : "Show open notes");
		btn.title = btn.getAttribute("aria-label");
	}
	if (moved && editor) renderTabs(); // "No open notes" shows only in the column
}

function applyNotebook() {
	const on = notebooksOn(), id = notebookNow();
	if (id !== activeNotebook) { activeNotebook = id; storeRaw(NOTEBOOK_KEY, id); }
	if (!on) { showAllNotes = false; closeDateAgenda(); }
	document.body.classList.toggle("notebook-layout", on);
	for (const nb of NOTEBOOKS) document.body.classList.toggle("nb-" + nb.id, on && nb.id === id);
	renderNotebookRail();
	renderNotebookNav();
	renderAllNotesButton();
	syncNoteTabsLayout();
	renderNotebookCrumb();
	if ($("tree")) renderTree();
}

function showNoteTabs(on) {
	if (on) closeDateAgenda();
	storeRaw(NOTE_TABS_KEY, on ? null : "1");
	if (on && rightShut()) showRight(true); // also lays the tabs out
	else syncNoteTabsLayout();
}

function setupNotebooks() {
	$("noteTabsBtn").addEventListener("click", () => showNoteTabs(rightShut() || readRaw(NOTE_TABS_KEY) === "1"));
	$("noteTabsShut").addEventListener("click", () => showNoteTabs(false));
	$("allNotesBtn").addEventListener("click", () => { showAllNotes = !showAllNotes; applyNotebook(); });
	const moveNb = (e) => {
		const box = e.currentTarget;
		const list = [...box.querySelectorAll("button[data-nb]")];
		const i = list.indexOf(document.activeElement);
		if (i < 0) return;
		const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key];
		if (to == null) return;
		e.preventDefault();
		const id = list[(to + list.length) % list.length].dataset.nb;
		setNotebook(id);
		box.querySelector(`button[data-nb="${id}"]`)?.focus();
	};
	$("notebookTabs").addEventListener("keydown", moveNb);
	$("notebookPickWrap").addEventListener("keydown", moveNb);
	wideNoteTabs.addEventListener("change", () => { syncNoteTabsLayout(); renderTabs(); });
}

// Saves the pins (or key's list) to the Home note (made the first time), like any edit.
async function savePins(list, key = "pins") {
	const path = homeFile();
	if (homeText() != null) await dataviewVault.write(path, (t) => writePins(t, list, key));
	else {
		if (!visible().length) return toast("The vault hasn't loaded yet.");
		const text = writePins("", list, key);
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		renderStatus();
		renderTree();
		scheduleSync();
	}
	renderHome(true);
	renderHomeSettings();
}

const pinTarget = (item) => (item.endsWith("/") ? { folder: item } : { path: item });
function pinIndex(item, list = pins()) {
	const paths = visible().map((n) => n.path);
	return list.findIndex((p) => pinOpens(p, pinTarget(item), paths, homeFile()));
}

// "Pin to Home" or "Unpin from Home", for a note or folder ("…/") menu.
function pinEntry(item) {
	return pinIndex(item) >= 0 ? ["Unpin from Home", () => unpinItem(item)] : ["Pin to Home", () => pinItem(item)];
}

const pinItemHome = (item) => pinItem(item);
function pinItem(item) {
	if (!item) return;
	const list = pins();
	if (pinIndex(item, list) >= 0) return toast(`“${itemLabel(item)}” is already on Home.`);
	const link = item.endsWith("/") ? folderLink(item) : linkFor(item, visible().map((n) => n.path));
	addPin({ link }, itemLabel(item));
}

const addPinHome = (pin, label) => addPin(pin, label);
function addPin(pin, label) {
	savePins([...pins(), pin]);
	toast(`Pinned “${label}” to Home.`);
}

function unpinItem(item) {
	const list = pins(), i = pinIndex(item, list);
	if (i < 0) return;
	savePins(list.filter((_, j) => j !== i));
	toast(`Unpinned “${itemLabel(item)}”.`);
}

// After notes or a folder moved: pins (Home's and daily notes') point at their new places.
async function followPins(moved, oldPaths, folderFrom = null, folderTo = null) {
	for (const [list, key] of [[pins(), "pins"], [dailyPinList(), DAILY_KEY]]) {
		if (!list.length) continue;
		const next = retargetPins(list, moved, oldPaths, visible().map((n) => n.path), homeFile(), folderFrom, folderTo);
		if (next) await savePins(next, key);
	}
}

// ---- Pinned to daily notes ---------------------------------------------------
//
// Cards that show at the top of every daily note until they're unpinned
// (src/cardsblock.js draws them). Same tiles and menu as Home.

const dailyStore = { list: () => dailyPinList(), save: (list) => savePins(list, DAILY_KEY), file: () => homeFile(), daily: true };

function dailyIndex(item, list = dailyPinList()) {
	const paths = visible().map((n) => n.path);
	return list.findIndex((p) => pinOpens(p, pinTarget(item), paths, homeFile()));
}

// "Pin to daily notes" or "Unpin from daily notes", for a note or folder menu.
function dailyEntry(item) {
	return dailyIndex(item) >= 0 ? ["Unpin from daily notes", () => unpinDaily(item)] : ["Pin to daily notes", () => pinDaily(item)];
}

function pinDaily(item) {
	if (!item) return;
	const list = dailyPinList();
	if (dailyIndex(item, list) >= 0) return toast(`“${itemLabel(item)}” is already pinned to daily notes.`);
	const link = item.endsWith("/") ? folderLink(item) : linkFor(item, visible().map((n) => n.path));
	addDailyPin({ link }, itemLabel(item));
}

function addDailyPin(pin, label) {
	dailyStore.save([...dailyPinList(), pin]);
	toast(`Pinned “${label}” to daily notes. It shows on each one until you unpin it.`);
}

function unpinDaily(item) {
	const list = dailyPinList(), i = dailyIndex(item, list);
	if (i < 0) return;
	dailyStore.save(list.filter((_, j) => j !== i));
	toast(`Unpinned “${itemLabel(item)}” from daily notes.`);
}

function goHome() {
	if (activeTab()) openNote(null, { tab: false });
	else renderHome(true);
	$("app").classList.remove("menu-open");
}

// A tile's picture: a web address as is, a vault image through the attachment
// cache (so it shows offline), or null while the list of files hasn't come.
function tileImage(ref, from) {
	if (ref.url) return ref.url;
	const path = dataviewVault.resolveAttachment(ref.name, from);
	if (!path || attachmentKind(path) !== "image") return null;
	return dataviewVault.attachmentURL(path);
}

// The Home note's banner: banner: and banner_position: in _wr1t3r/Home.md,
// drawn across the top of Home the way a note draws its own.
function homeBanner() {
	const text = homeText();
	return text == null ? null : prettyOf(Text.of(text.split("\n"))).banner;
}

// Home's banner: banner: and banner_position: in _wr1t3r/Home.md, set from
// Home itself: "Add a banner" (none yet), or Change, Reposition and Remove
// over the picture. patch: { banner, banner_position } (null removes one).
async function setHomeBanner(patch) {
	if (homeText() == null) await savePins(pins());
	await dataviewVault.write(homeFile(), (t) => {
		for (const [k, v] of Object.entries(patch)) {
			if (v == null) {
				const fm = /^(\uFEFF?---\r?\n)([\s\S]*?)(\r?\n---)/.exec(t);
				if (fm) t = fm[1] + fm[2].split(/\r?\n/).filter((l) => !new RegExp(`^${k}\\s*:`).test(l)).join("\n") + t.slice(fm[1].length + fm[2].length);
			} else t = setProperty(t, k, v);
		}
		return t;
	});
	homeKey = null;
	renderHome(true);
}

function pickHomeBanner(current) {
	const images = attachments.filter((f) => attachmentKind(f.path) === "image").map((f) => f.path);
	const nameOf = (p) => p.split("/").pop();
	openPalette({
		placeholder: images.length ? "Home banner: pick a vault image or paste a web address…" : "Home banner…",
		items: [
			{ label: "Web image…", detail: "paste an https address", run: () => {
				const u = (prompt("Image address (https://…):", /^https:/.test(current || "") ? current : "") || "").trim();
				if (!u) return;
				if (!/^https:\/\/\S+$/i.test(u)) return toast("That needs to be an https:// address.");
				setHomeBanner({ banner: u, banner_position: null });
			} },
			...(current ? [{ label: "No banner", detail: "remove it", run: () => setHomeBanner({ banner: null, banner_position: null }) }] : []),
			...images.map((p) => ({
				label: nameOf(p), detail: p.slice(0, -nameOf(p).length - 1).replace(/^content\//, ""), keywords: p,
				run: () => setHomeBanner({ banner: `[[${images.filter((q) => nameOf(q).toLowerCase() === nameOf(p).toLowerCase()).length > 1 ? p : nameOf(p)}]]`, banner_position: null }),
			})),
		],
	});
}

// Dragging the picture up or down picks the part that shows; Save writes it.
function repositionHomeBanner(box, img, start) {
	if (box.classList.contains("moving")) return;
	let pos = start, drag = null;
	box.classList.add("moving");
	const bar = document.createElement("div");
	bar.className = "home-banner-bar moving-bar";
	const hint = Object.assign(document.createElement("span"), { textContent: "Drag the picture up or down" });
	const cancel = Object.assign(document.createElement("button"), { type: "button", textContent: "Cancel" });
	const save = Object.assign(document.createElement("button"), { type: "button", textContent: "Save" });
	bar.append(hint, cancel, save);
	box.append(bar);
	const show = (p) => { img.style.objectPosition = `center ${p}%`; };
	const overflow = () => (img.naturalWidth ? img.naturalHeight * (img.clientWidth / img.naturalWidth) - img.clientHeight : 0);
	const down = (e) => { if (e.button !== 0 || e.target.closest(".home-banner-bar")) return; e.preventDefault(); drag = { y: e.clientY, from: pos, overflow: overflow() }; box.setPointerCapture?.(e.pointerId); };
	const move = (e) => { if (!drag) return; pos = draggedPosition(drag.from, e.clientY - drag.y, drag.overflow); show(pos); };
	const up = () => { drag = null; };
	const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); finish(false); } };
	function finish(keep) {
		box.removeEventListener("pointerdown", down);
		box.removeEventListener("pointermove", move);
		box.removeEventListener("pointerup", up);
		box.removeEventListener("pointercancel", up);
		document.removeEventListener("keydown", esc, true);
		bar.remove();
		box.classList.remove("moving");
		if (keep && Math.round(pos) !== Math.round(start)) setHomeBanner({ banner_position: Math.round(pos) });
		else show(start);
	}
	box.addEventListener("pointerdown", down);
	box.addEventListener("pointermove", move);
	box.addEventListener("pointerup", up);
	box.addEventListener("pointercancel", up);
	document.addEventListener("keydown", esc, true);
	cancel.addEventListener("click", () => finish(false));
	save.addEventListener("click", () => finish(true));
}

// Home's icon, title and description: icon:, title: and description: in
// _wr1t3r/Home.md's properties (src/pagehead.js). Nothing shows until one is
// set.
function homeHead() {
	const text = homeText();
	if (text == null) return null;
	const fm = parseFrontmatter(text);
	const head = { icon: pageText(fm.icon), title: pageText(fm.title), description: pageText(fm.description) };
	return head.icon || head.title || head.description ? head : null;
}

function drawHomeHead(head, file, overBanner) {
	const box = $("homeHead");
	box.replaceChildren();
	box.hidden = !head;
	if (!head) return;
	box.classList.toggle("over-banner", overBanner);
	const icon = iconElement(readIcon(head.icon), (ref) => tileImage(ref, file));
	if (icon) box.append(icon);
	if (head.title) box.append(Object.assign(document.createElement("h1"), { className: "page-title", textContent: head.title }));
	const desc = descriptionElement(head.description);
	if (desc) box.append(desc);
}

function drawHomeBanner(banner, file) {
	const box = $("homeBanner");
	const src = banner && tileImage(banner.ref, file);
	box.replaceChildren();
	box.classList.toggle("empty", !src);
	box.hidden = false;
	if (!src) {
		const add = Object.assign(document.createElement("button"), { type: "button", className: "home-banner-add", textContent: "+ Add a banner" });
		add.addEventListener("click", () => pickHomeBanner(null));
		box.append(add);
		return;
	}
	const bar = document.createElement("div");
	bar.className = "home-banner-bar";
	const btn = (text, run) => { const b = Object.assign(document.createElement("button"), { type: "button", textContent: text }); b.addEventListener("click", run); bar.append(b); };
	const img = document.createElement("img");
	img.alt = "";
	img.decoding = "async";
	img.draggable = false;
	img.referrerPolicy = "no-referrer";
	img.style.objectPosition = `center ${banner.position}%`;
	img.addEventListener("error", () => { box.hidden = true; });
	Promise.resolve(src).then((u) => { img.src = u; }, () => { box.hidden = true; });
	btn("Change", () => pickHomeBanner(banner.ref));
	btn("Reposition", () => repositionHomeBanner(box, img, banner.position));
	btn("Remove", () => setHomeBanner({ banner: null, banner_position: null }));
	box.append(img, bar);
}

let homeKey = null;
function renderHome(force = false) {
	if (!editor || editor.path) return;
	renderHomeBoards();
	renderLookback();
	maybeRefreshNeighbors();
	const allPins = pins(), paths = visible().map((n) => n.path), file = homeFile();
	const { pins: list, map: pinMap } = notebookPins(allPins, paths, file);
	// Redraw only when something a tile shows changed (a sync redraws the
	// sidebar often; the pictures would flicker).
	const banner = homeBanner(), head = homeHead();
	const key = JSON.stringify([list, banner, head, paths.length, attachments.length, notebookFilterActive(), notebookNow(), list.map((p) => {
		const k = pinKind(p.link);
		if (k.kind === "view" && k.view === "stats") return tileGlance(k.folder);
		if (k.kind === "habits") return habitsTileGlance();
		if (k.kind === "neighbors") return neighborsTileGlance();
		const q = pinPath(p, paths, file);
		return q && notes.get(q)?.text?.slice(0, 1500);
	})]);
	if (!force && key === homeKey) return;
	homeKey = key;
	drawHomeBanner(banner, file);
	drawHomeHead(head, file, !!banner);
	drawHome($("homeGrid"), {
		pins: list, homeFile: file, paths,
		text: (p) => { const n = notes.get(p); return n && !n.binary ? n.text : null; },
		image: tileImage,
		open: openPin,
		menu: (i, x, y) => tileMenu(pinMap[i] ?? i, x, y),
		add: addTile,
		glance: tileGlance,
		habits: habitsTileGlance,
		neighbors: neighborsTileGlance,
		reorder: (from, to) => {
			const next = [...allPins];
			const moved = next.splice(pinMap[from], 1)[0];
			const shown = list.filter((_, i) => i !== from);
			const before = to < shown.length ? shown[to] : null;
			const at = before ? next.indexOf(before) : next.length;
			next.splice(at < 0 ? next.length : at, 0, moved);
			savePins(next);
		},
	});
}

// On this day on Home: entries from today's date in earlier years (src/journal.js).
let lookbackKey = null;
const notesVault = { paths: () => visible().map((n) => n.path), text: (p) => { const n = notes.get(p); return n && !n.binary && !n.deleted ? n.text : null; } };
function renderLookback() {
	const box = $("homeLookback");
	if (!box) return;
	const hits = onThisDay(journalEntries(notesVault), isoDate(new Date())).slice(0, 5);
	const key = JSON.stringify(hits.map((e) => [e.path, e.title, e.snippet, e.years]));
	if (key === lookbackKey) return;
	lookbackKey = key;
	box.hidden = !hits.length;
	$("lookbackList").replaceChildren(...hits.map((e) => lookbackItem(e, () => openNote(e.path))));
}

// Mood, sleep, exercise and weight from the palette: the planner's panel, opened at
// the top of the page.
function moodTrends() {
	const view = editor.view;
	if (!view) return;
	const d = editor.path ? noteDay(editor.path.replace(/ Health\.md$/i, ".md")) : null;
	const day = d ? isoDate(d) : null;
	const anchor = { getBoundingClientRect: () => ({ left: Math.max(8, innerWidth / 2 - 280), bottom: 56 }) };
	openTrends(view, anchor, day);
}

// A weekly, monthly or year review (src/journal.js): a note in reviews/ with
// the period's numbers, entries and what was finished, then questions (or
// the notebook's own _templates/Review.md). One already written opens.
async function writeReview(kind) {
	const p = period(kind, isoDate(new Date()));
	const list = visible().filter((n) => !n.binary);
	const paths = list.map((n) => n.path);
	const tmpl = findTemplate(paths, "_templates/review.md");
	const daily = findTemplate(paths) || findTemplate(paths, JOURNAL_TEMPLATE);
	const path = (tmpl || daily)?.root ?? commonFolder(visible());
	const target = path + "reviews/" + p.name + ".md";
	const have = paths.find((q) => q.toLowerCase() === target.toLowerCase());
	if (have) return openNote(have);
	const days = new Map();
	for (const n of list) { const d = healthDayOf(n.path); if (d) days.set(d, healthDay(n.text, [])); }
	const template = tmpl ? renderTemplate(notes.get(tmpl.path).text, { title: p.name, date: new Date() }).text : null;
	const text = reviewNote(p, { notes: list, days, habits: featureOn("daily") ? sharedHabits() : [], template, today: isoDate(new Date()) });
	await change(target, (cur) => ({ path: target, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	openNote(target);
	scheduleSync();
}

// Boards under Home's tiles: the ```board blocks in _wr1t3r/Home Boards.md
// (beside Home.md, out of the notes list), shown in a live editor the way
// Scrivenings shows a note, so the boards work in full. "Add a board" picks
// the folder it shows and adds one; the note is made the first time.
let homeBoards = null; // { path, ed }
const homeBoardsPath = () => homeFile().replace(/[^/]*$/, "Home Boards.md");

function renderHomeBoards() {
	const box = $("homeBoards");
	if (!box) return;
	box.hidden = notebookFilterActive() && notebookNow() !== "journal";
	const path = homeBoardsPath(), n = notes.get(path);
	const note = n && !n.deleted && !n.binary && /```(board|base|wr1t3r-tasks)\b/i.test(n.text) ? n : null;
	if (homeBoards && (!note || homeBoards.path !== path)) { homeBoards.ed.destroy(); homeBoards = null; box.replaceChildren(); }
	if (!box.firstChild) {
		const head = document.createElement("div");
		head.className = "home-boards-head";
		const addList = Object.assign(document.createElement("button"), { type: "button", className: "home-boards-add", textContent: "+ Add a list" });
		addList.addEventListener("click", () => pickList((tag) => appendHomeBlock("```wr1t3r-tasks\nlist: " + tag + "\n```\n")));
		const add = Object.assign(document.createElement("button"), { type: "button", className: "home-boards-add", textContent: "+ Add a board" });
		add.addEventListener("click", addHomeBoard);
		head.append(Object.assign(document.createElement("h2"), { textContent: "Boards & lists" }), addList, add);
		const body = document.createElement("div");
		body.className = "home-boards-body scriv-body";
		box.append(head, body);
	}
	box.classList.toggle("empty", !note);
	if (!note) return;
	if (!homeBoards) {
		homeBoards = { path, ed: editor.section(box.querySelector(".home-boards-body"), note, { edits: (text) => onEdit(path, text), focus: () => {}, edge: () => false }) };
	} else if (!note.dirty && note.text !== homeBoards.ed.text()) homeBoards.ed.replace(note);
}

// A block added at the end of Home's boards note (made the first time).
async function appendHomeBlock(block) {
	const path = homeBoardsPath();
	await change(path, (cur) => {
		const text = cur && !cur.deleted ? cur.text.replace(/\s*$/, "\n\n") + block : block;
		return { ...(cur || { path, base: null }), path, text, dirty: true, deleted: false };
	});
	renderHomeBoards();
	requestAnimationFrame(() => $("homeBoards")?.lastElementChild?.lastElementChild?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }));
	scheduleSync();
}

// Picks a list for a new list card: the vault's lists (the tags its checkbox
// items use, the task lists first), or a new one by name. then(tag).
function pickList(then) {
	const texts = {};
	for (const n of visible()) if (!n.binary && !archivedNote(n)) texts[n.path] = n.text;
	const used = itemTags(texts);
	const tags = [...TASK_TAGS, ...used.map((x) => x.tag).filter((t) => !TASK_TAGS.includes(t))].slice(0, 30);
	const count = (t) => used.find((x) => x.tag === t)?.count || 0;
	openPalette({
		placeholder: "Which list? Pick one, or type a new list's name…",
		items: tags.map((t) => ({ label: listName(t), detail: `#${t} · ${count(t)} item${count(t) === 1 ? "" : "s"}`, keywords: t, run: () => then(t) })),
		empty: (q) => ({ label: `New list “${q.trim()}”`, detail: `#${tagFor(q)}`, run: () => { const t = tagFor(q); if (t) then(t); } }),
	});
}

// "Insert list" (/list): a list card at the cursor.
function insertList() {
	const view = editor.view;
	if (!view || !editor.path || view.state.readOnly) return;
	pickList((tag) => {
		const { state } = view, head = state.selection.main.head, line = state.doc.lineAt(head);
		const at = line.text.trim() ? line.to : line.from;
		const text = `${line.text.trim() ? "\n\n" : ""}\`\`\`wr1t3r-tasks\nlist: ${tag}\n\`\`\`\n`;
		view.dispatch({ changes: { from: at, to: at, insert: text }, selection: { anchor: at + text.length }, scrollIntoView: true });
		view.focus();
	});
}

function addHomeBoard() {
	const list = visible(), home = commonFolder(list);
	const folders = new Set();
	for (const n of list) {
		const parts = n.path.split("/").slice(0, -1);
		for (let i = 1; i <= parts.length; i++) folders.add(parts.slice(0, i).join("/") + "/");
	}
	const all = [...folders].filter((f) => f.startsWith(home) && f !== home && !isAppFile(f))
		.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
	const make = (folder) => {
		const f = folder.replace(/\/+$/, "");
		const texts = list.filter((n) => n.path.startsWith(folder) && /\.md$/i.test(n.path) && !n.binary).slice(0, 200).map((n) => n.text);
		const title = folder ? itemLabel(folder) : "Every note";
		appendHomeBlock("```board\n" + `wr1t3r:\n  title: ${JSON.stringify(title)}\n` + starterBase(f, texts).replace(/\n$/, "") + "\n```\n");
	};
	openPalette({
		placeholder: "Which notes should the board show?",
		items: [
			...all.map((f) => ({ label: folderLabel(f), detail: "folder", run: () => make(f) })),
			{ label: "Every note", detail: "vault", keywords: "all whole", run: () => make("") },
		],
	});
}

// Aa > Home: the pins as a list, each with its tile menu, plus adding a tile
// and opening the Home note itself (it isn't in the notes list).
function renderHomeSettings() {
	const box = $("homePins");
	if (!box || $("settings").hidden) return;
	const list = pins(), paths = visible().map((n) => n.path), file = homeFile();
	box.replaceChildren();
	const ordinal = tileOrdinals(list);
	list.forEach((pin, i) => {
		if (isSection(pin)) {
			const row = document.createElement("button");
			row.type = "button";
			row.className = "home-pin home-pin-section";
			row.title = "Rename, move or remove this section";
			row.textContent = String(pin.section);
			row.addEventListener("click", (e) => { e.stopPropagation(); const r = row.getBoundingClientRect(); tileMenu(i, r.left + 12, r.bottom + 2); });
			onMenu(row, (x, y) => tileMenu(i, x, y));
			box.append(row);
			return;
		}
		const k = pinKind(pin.link);
		const path = k.kind === "note" ? pinPath(pin, paths, file) : null;
		const row = document.createElement("button");
		row.type = "button";
		row.className = "home-pin";
		row.style.setProperty("--tc", pinColor(pin, ordinal[i]));
		row.title = "Change, move or unpin this tile";
		const what = { note: isBoardPath(path || k.target || "") ? "board" : "note", folder: "storyboard", view: k.view === "outliner" ? "outline" : k.view === "scrivenings" ? "draft" : k.view === "corkboard" ? "storyboard" : k.view, command: "command", url: "web page" }[k.kind];
		const nm = document.createElement("span");
		nm.textContent = pinTitle(pin, path);
		const kind = document.createElement("small");
		kind.textContent = what;
		row.append(nm, kind);
		row.addEventListener("click", (e) => { e.stopPropagation(); const r = row.getBoundingClientRect(); tileMenu(i, r.left + 12, r.bottom + 2); });
		onMenu(row, (x, y) => tileMenu(i, x, y));
		box.append(row);
	});
	if (!list.length) box.append(Object.assign(document.createElement("p"), { className: "hint", textContent: "Nothing pinned yet." }));
}

// Aa > Templates: the vault's templates (out of the notes list), each opening
// a menu to open, rename or delete it.
function renderTemplateSettings() {
	const box = $("templateList");
	if (!box || $("settings").hidden) return;
	box.replaceChildren();
	for (const t of vaultTemplates()) {
		const row = document.createElement("button");
		row.type = "button";
		row.className = "home-pin template-row";
		row.title = "Open, rename or delete this template";
		const nm = document.createElement("span");
		nm.textContent = t.name;
		row.append(nm);
		if (t.builtin) {
			row.title = "Built into wr1t3r. Make your own copy to change it";
			row.append(Object.assign(document.createElement("small"), { className: "template-tag", textContent: "built in" }));
		}
		const menu = (x, y) => showMenu(t.builtin ? [
			["Make my own copy", () => copyTemplate(t)],
		] : [
			["Open", () => { openSettings(false); openNote(t.path); }],
			["Rename…", () => renameItem(t.path)],
			["Delete", () => removeNote(t.path), "danger"],
		], x, y);
		row.addEventListener("click", (e) => { e.stopPropagation(); const r = row.getBoundingClientRect(); menu(r.left + 12, r.bottom + 2); });
		onMenu(row, menu);
		box.append(row);
	}
	if (!box.childElementCount) box.append(Object.assign(document.createElement("p"), { className: "hint", textContent: "No templates yet." }));
}

// A built-in template copied into the notebook's _templates folder, where it
// can be changed; the copy takes the built-in one's place everywhere.
async function copyTemplate(t) {
	const list = visible();
	const path = templatesFolder(list.map((n) => n.path), commonFolder(list)) + t.name + ".md";
	if (!taken(path)) await change(path, (cur) => ({ path, text: t.text, base: cur?.base ?? null, dirty: true, deleted: false }));
	openSettings(false);
	openNote(path);
	scheduleSync();
}

// A new, empty template in the folder the others are in.
function newTemplate() {
	const list = visible();
	openSettings(false);
	newNote(templatesFolder(list.map((n) => n.path), commonFolder(list)) + "Untitled.md");
}

async function editHomeNote() {
	if (homeText() == null) await savePins(pins());
	openSettings(false);
	openNote(homeFile());
}

function openPin(pin, path) {
	const k = pinKind(pin.link);
	if (k.kind === "url") return void window.open(k.url, "_blank", "noopener");
	if (k.kind === "note") return path ? openNote(path) : toast(`There's no note at “${k.target}” any more.`);
	// A pinned folder opens as a corkboard; an outliner: or scrivenings: pin as that.
	if (k.kind === "folder" || k.kind === "view") return openFolderView(k.folder, k.kind === "view" ? k.view : "corkboard");
	if (k.kind === "habits") return void openDaily();
	if (k.kind === "neighbors") return void openNeighborsView();
	const want = k.command.toLowerCase() === "open corkboard" ? "open storyboard" : k.command.toLowerCase(); // its old name
	const c = allCommands().find((x) => x.label.toLowerCase() === want);
	if (!c) return toast(`There's no command called “${k.command}”.`);
	if (c.needsNote) return toast(`“${c.label}” needs a note open.`);
	runLogged(c.label, c.run);
}

// A folder tile: the folder, opened and in view, in the notes list.
function revealFolder(folder) {
	if (!visible().some((n) => n.path.toLowerCase().startsWith(folder.toLowerCase()))) return toast(`There's no folder “${folderLabel(folder)}” any more.`);
	$("filter").value = "";
	for (let i = folder.indexOf("/"); i >= 0; i = folder.indexOf("/", i + 1)) openFolders.add(folder.slice(0, i + 1));
	writeJSON(OPEN_KEY, [...openFolders]);
	renderTree();
	showSidebar();
	const row = [...$("tree").querySelectorAll("summary")].find((s) => s.dataset.item?.toLowerCase() === folder.toLowerCase());
	if (row) {
		row.scrollIntoView({ block: "center" });
		row.classList.add("flash");
		setTimeout(() => row.classList.remove("flash"), 1200);
	}
}

// Asks for a section's name; null when cancelled or left empty.
function askSection(now = "") {
	const t = prompt("Section name:", now);
	return t == null || !t.trim() ? null : t.trim();
}

// Where tiles live: Home's pins, or a note's cards block (src/cardsblock.js).
const homeStore = { list: () => pins(), save: (list) => savePins(list), home: true };

function tileMenu(i, x, y, store = homeStore) {
	const list = store.list(), pin = list[i];
	if (!pin) return;
	const savePins = store.save; // this list's, not always Home's
	const set = (patch) => savePins(list.map((p, j) => (j === i ? clean({ ...p, ...patch }) : p)));
	const move = (to) => { const next = [...list]; next.splice(i, 1); next.splice(to, 0, pin); savePins(next); };
	const startSection = () => { const t = askSection(); if (t) savePins([...list.slice(0, i), { section: t }, ...list.slice(i)]); };
	if (isSection(pin)) {
		return showMenu([
			["Rename…", () => { const t = askSection(String(pin.section)); if (t) set({ section: t }); }],
			...(i > 0 ? [["Move earlier", () => move(i - 1)]] : []),
			...(i < list.length - 1 ? [["Move later", () => move(i + 1)]] : []),
			["Remove section (keeps its tiles)", () => savePins(list.filter((_, j) => j !== i)), "danger"],
		], x, y);
	}
	const k = pinKind(pin.link);
	const views = k.kind === "folder" || k.kind === "view"
		? [["corkboard", "Open as storyboard"], ["outliner", "Open as outline"], ["scrivenings", "Open as draft"], ...(isLogFolder(k.folder) ? [["stats", "Open as stats"]] : [])]
			.filter(([v]) => v !== (k.kind === "view" ? k.view : "corkboard"))
			.map(([v, label]) => [label, () => set({ link: v === "corkboard" ? folderLink(k.folder) : viewLink(v, k.folder) })])
		: [];
	// A stats tile draws its months as bars or a line, or its top genres as a pie.
	const charts = k.kind === "habits"
		? [["bars", "Show days as bars"], ["line", "Show days as a line"]].filter(([c]) => c !== (pin.chart || "bars")).map(([c, label]) => [label, () => set({ chart: c === "bars" ? null : c })])
		: k.kind === "view" && k.view === "stats"
		? [["bars", "Show months as bars"], ["line", "Show months as a line"], ["pie", "Show top genres as a pie"]]
			.filter(([c]) => c !== (pin.chart || "bars"))
			.map(([c, label]) => [label, () => set({ chart: c === "bars" ? null : c })])
		: [];
	showMenu([
		...views,
		...charts,
		...(views.length ? [["Show in the notes list", () => revealFolder(k.folder)]] : []),
		["Color…", () => colorMenu(pin, set, x, y)],
		["Cover…", () => pickCover(pin, set)],
		["Size…", () => sizeMenu(pin, set, x, y)],
		["Rename…", () => {
			const t = prompt("Tile name (empty for the usual one):", pin.title ?? "");
			if (t != null) set({ title: t.trim() || null });
		}],
		...(i > 0 ? [["Move earlier", () => move(i - 1)]] : []),
		...(i < list.length - 1 ? [["Move later", () => move(i + 1)]] : []),
		["Start a section here…", startSection],
		[store.home ? "Unpin" : store.daily ? "Unpin from daily notes" : "Remove card", () => savePins(list.filter((_, j) => j !== i)), "danger"],
	], x, y);
}

// Cards blocks in notes use Home's tiles, menus and picker.
setCardsHost({
	paths: () => visible().map((n) => n.path),
	text: (p) => { const n = notes.get(p); return n && !n.binary ? n.text : null; },
	image: (ref, from) => tileImage(ref, from),
	open: (pin, path) => openPin(pin, path),
	menu: (store, i, x, y) => tileMenu(i, x, y, store),
	add: (store) => addTile(store),
	glance: (folder) => tileGlance(folder),
	habits: () => habitsTileGlance(),
	neighbors: () => neighborsTileGlance(),
	daily: dailyStore,
});

// Planner blocks: the day's health note (made the way Today makes it, from
// _templates/Daily Health.md, when it isn't there yet) and calendar events.
const plannerHost = {
	async healthNote(dailyPath) {
		const path = healthPathFor(dailyPath);
		const have = visible().find((n) => n.path.toLowerCase() === path.toLowerCase());
		if (have) return have.path;
		const title = name(path), date = noteDay(dailyPath) || new Date();
		const t = findTemplate(visible().map((n) => n.path), "_templates/Daily Health.md");
		const text = t ? renderTemplate(notes.get(t.path).text, { title, date }).text
			: `---\ntitle: Daily Health\ndate: "${isoDate(date)}"\n---\n\n## Nutrition Log\n${MEALS.map((m) => `### ${m}\n- \n`).join("")}\n## ${WATER.parent}\n### ${WATER.heading}\n- \n\n## ${MOOD.heading}\n- \n`;
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		renderTree();
		scheduleSync();
		return path;
	},
	// The medicine list (src/meds.js): Medications.md beside the Nutrition
	// Database, or in the notes' folder, made when it isn't there.
	async medsNote() {
		const have = medsNotePath();
		if (have) return have;
		const db = visible().map((n) => n.path).filter((p) => /(^|\/)Nutrition Database\.md$/i.test(p)).sort((a, b) => a.length - b.length)[0];
		const path = (db ? db.slice(0, db.lastIndexOf("/") + 1) : commonFolder(visible())) + MEDS_NOTE;
		await change(path, (cur) => ({ path, text: newMedsNote(), base: cur?.base ?? null, dirty: true, deleted: false }));
		renderTree();
		scheduleSync();
		return path;
	},
	// A photo of a pill, saved where a picture pasted into the medicine list
	// would go and named after the medicine -> the embed for its line.
	async medPhoto(file, medName, list) {
		list ||= await this.medsNote();
		const base = String(medName || "").replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || "Medicine";
		return uploadPicture(new File([file], `${base} pill.${pictureExt(file.type) || "jpg"}`, { type: file.type || "image/jpeg" }), list);
	},
	// A note at path, made with text when it isn't there yet -> its path.
	async ensureNote(path, text) {
		const have = visible().find((n) => n.path.toLowerCase() === path.toLowerCase());
		if (have) return have.path;
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		renderTree();
		scheduleSync();
		return path;
	},
	// Syncs now and waits for it: true once the vault's newest notes are
	// here, false when offline, failed or slower than `ms`.
	syncNow(ms = 10000) {
		if (!navigator.onLine) return Promise.resolve(false);
		const done = new Promise((res) => syncWaiters.push(res));
		scheduleSync(0);
		return Promise.race([done, new Promise((res) => setTimeout(() => res(false), ms))]);
	},
	// This device's name for the doses it logs ("by Sam"), or null.
	myName: () => readRaw("wr1t3rMyName") || null,
	setMyName: (name) => storeRaw("wr1t3rMyName", String(name).replace(/[|\n]/g, " ").trim() || null),
	// A picture embed in the note at fromPath -> its vault path, or null.
	picturePath(embed, fromPath) {
		const target = photoTarget(embed);
		const path = target && dataviewVault.resolveAttachment(target, fromPath);
		return path && attachmentKind(path) === "image" ? path : null;
	},
	pictureURL: (path) => dataviewVault.attachmentURL(path),
	openPicture: (path) => openAttachment(path),
	// The Nutrition Database, made beside the medicine list (or in the notes'
	// folder) when it isn't there.
	nutritionNote: () => nutritionNote(),
	// The Daily template, saved from the built-in one when the vault has none,
	// so the planner's shared settings have somewhere to live.
	async dailyTemplate() {
		const t = templateFor();
		if (!t) return null;
		if (t.path) return t.path;
		const path = t.root + "_templates/Daily.md";
		await change(path, (cur) => ({ path, text: t.text, base: cur?.base ?? null, dirty: true, deleted: false }));
		scheduleSync();
		return path;
	},
	settings: (tab) => openSettings(true, tab),
	weekOn: () => featureOn("weekly"),
	openWeek: (day) => openWeekly(day),
	reflectWeek: (day) => reflectWeek(null, weekOf(day).from),
	async events(date) {
		if (!readRaw(DAILY_CAL_KEY)) {
			openSettings(true, "tasks");
			toast("Pick a calendar under Timeline calendar first.");
			return null;
		}
		return timelineEvents(date);
	},
	image: (ref, from) => tileImage(ref, from),
	open: (path) => openNote(path),
	toast: (text, ms) => toast(text, ms),
	// Live USDA search through the Worker; with no Worker or no USDA key, the
	// USDA tables shipped with the app (src/foodtable.js).
	async usda(q) {
		const here = () => import("./foodtable.js").then((t) => t.searchBundled(q));
		if (onDropbox) return here();
		try { return await api.usdaSearch(q); } catch (e) { if (e.body?.setup) return here(); throw e; }
	},
};
setPlannerHost(plannerHost);

// ---- Words written, for a words habit (src/habits.js, src/wordlog.js) -------
// Each note's text when an edit starts; a few seconds after typing stops the
// change in its prose words goes into today's tally on this device, and the
// tally into today's health note (one line per device), when a habit counts
// words. The tally is kept per device so it survives a reload.
const WORDS_KEY = "wr1t3r-words-today", DEVICE_KEY = "wr1t3r-device-id";
const wordBase = new Map();
let wordTimer = null, wordsSaved = null;

function deviceId() {
	let id = readRaw(DEVICE_KEY);
	if (!id) { id = Math.random().toString(36).slice(2, 8); storeRaw(DEVICE_KEY, id); }
	return id;
}

// The habits every day shares (the Daily template's planner block).
function sharedHabits() {
	const t = templateFor();
	const code = t && String(t.text).match(/```wr1t3r-planner[ \t]*\r?\n([\s\S]*?)\r?\n?```/)?.[1];
	return code != null ? readHabits(readPlanner(code).habits) : [];
}

// before: the note's text ahead of this edit, after: with it. Kept here
// rather than read back later, so a note renamed meanwhile still counts.
function noteWords(path, before, after) {
	if (!featureOn("daily") || !countsTowardWords(path)) return;
	const w = wordBase.get(path);
	if (w) w.after = after;
	else wordBase.set(path, { before: before ?? "", after });
	clearTimeout(wordTimer);
	wordTimer = setTimeout(tallyWords, 4000);
}

async function tallyWords() {
	const today = isoDate(new Date());
	let tally = readJSON(WORDS_KEY, null);
	for (const { before, after } of wordBase.values()) tally = addWords(tally, today, proseWords(after) - proseWords(before));
	wordBase.clear();
	if (!tally) return;
	writeJSON(WORDS_KEY, tally);
	if (JSON.stringify(tally) === wordsSaved) return;
	const habits = sharedHabits();
	if (!habits.some((h) => h.words)) return;
	const tmpl = templateFor();
	if (!tmpl) return;
	const want = (tmpl.root + dailyFolder(tmpl.root) + today + ".md").toLowerCase();
	const daily = visible().find((n) => n.path.toLowerCase() === want)?.path || tmpl.root + dailyFolder(tmpl.root) + today + ".md";
	try {
		const path = await plannerHost.healthNote(daily);
		await dataviewVault.write(path, (t) => {
			let out = setWords(t, deviceId(), tally.n);
			const d = healthDay(out, []).habits;
			for (const [k, v] of Object.entries(habitProps(habits, d, today))) out = setProperty(out, k, v);
			return out;
		});
		wordsSaved = JSON.stringify(tally);
	} catch (e) {
		console.warn("Couldn't save words written", e);
	}
}

// The app's scale is fixed: iOS Safari ignores user-scalable=no and touch-action
// on the page itself, so its pinch is stopped here (touch-action in style.css
// covers double-tap). Text size is Settings > Appearance.
for (const t of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && wordBase.size) { clearTimeout(wordTimer); tallyWords(); } });

// The Habits tile on Home (a "habits:" pin): today's count, the longest
// streak and the last two weeks, from every health note.
function habitsTileGlance() {
	if (!featureOn("daily")) return null;
	const habits = sharedHabits();
	if (!habits.length) return null;
	const days = new Map();
	for (const n of visible()) {
		const day = healthDayOf(n.path);
		if (day && !n.binary) days.set(day, healthDay(n.text, []).habits);
	}
	return habitsGlance(habits, days, isoDate(new Date()));
}

// ---- Neighbors: the sites you follow (src/feeds.js, src/neighborsview.js) -----
//
// Who you follow is _wr1t3r/Following.md, beside the Home note, so every
// device follows the same sites. What they posted is read through the feed
// relay (/api/feed, worker/feed.js) each morning and evening while wr1t3r is
// open, and kept on this device only.

const NEIGHBORS_KEY = "wr1t3r-neighbors"; // { at, feeds } from the last read
const NEIGHBORS_SEEN = "wr1t3r-neighbors-seen"; // when Neighbors was last closed
const followingFile = () => { const list = visible(); return followingPath(list.map((n) => n.path), commonFolder(list)); };
function followingText() {
	const path = followingFile(), n = notes.get(path);
	if (!n || n.deleted || n.binary) return null;
	return path === editor?.path ? editor.text() : n.text;
}
const follows = () => readFollowing(followingText() || "");

async function saveFollows(list) {
	const path = followingFile();
	if (followingText() != null) await dataviewVault.write(path, (t) => writeFollowing(t, list));
	else {
		if (!visible().length) return toast("The vault hasn't loaded yet.");
		const text = writeFollowing("", list);
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		renderStatus();
		renderTree();
		scheduleSync();
	}
	renderHome(true);
}

// One site's feed through the relay: { feed, title, site, items }.
const lookupFeed = (address) => relay("/api/feed", address);
// A site's list of sites (its blogroll, or a webring's members): { list, title, sites }.
const lookupSites = (address) => relay("/api/sites", address);
async function relay(path, address) {
	const res = await fetch(path + "?url=" + encodeURIComponent(address), { headers: token() ? { Authorization: "Bearer " + token() } : {}, cache: "no-store" });
	const type = res.headers.get("Content-Type") || "";
	// A copy of wr1t3r on GitHub Pages has no Worker to ask.
	if (!/json/i.test(type)) throw new Error("this copy of wr1t3r can't read other sites' feeds (it needs wr1t3r.app, or a copy on Cloudflare)");
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
	return data;
}

let neighborsReading = null;
function refreshNeighbors() {
	if (neighborsReading) return neighborsReading;
	neighborsReading = (async () => {
		const list = follows();
		const last = readJSON(NEIGHBORS_KEY, {});
		const { feeds, list: found } = await readFeeds(list, lookupFeed, { old: last.feeds || {}, fetchSites: lookupSites });
		writeJSON(NEIGHBORS_KEY, { at: Date.now(), feeds });
		// Feed addresses found along the way go into Following.md, onto the
		// list as it is now (it may have changed while the feeds were read).
		const feedOf = new Map(found.filter((s, i) => s !== list[i]).map((s) => [s.url, s.feed]));
		if (feedOf.size) {
			const now = follows();
			if (now.some((s) => feedOf.has(s.url) && s.feed !== feedOf.get(s.url))) await saveFollows(now.map((s) => (feedOf.has(s.url) ? { ...s, feed: feedOf.get(s.url) } : s)));
		}
		renderHome(true);
		return readJSON(NEIGHBORS_KEY, {});
	})().finally(() => { neighborsReading = null; });
	return neighborsReading;
}

// Reads the feeds when the morning or evening time has passed since the last read.
function maybeRefreshNeighbors() {
	if (neighborsReading || !follows().length || !refreshDue(readJSON(NEIGHBORS_KEY, {}).at)) return;
	refreshNeighbors().catch(() => {});
}

async function openNeighborsView(follow = "") {
	const { openNeighbors } = await import("./neighborsview.js");
	openNeighbors({
		list: follows,
		save: (list) => saveFollows(list),
		feeds: () => readJSON(NEIGHBORS_KEY, {}),
		refresh: refreshNeighbors,
		lookup: lookupFeed,
		seen: (ms) => { writeJSON(NEIGHBORS_SEEN, ms); renderHome(true); },
		me: mySite,
		reply: replyTo,
		responded: (post) => !!responseNote(post.url, true),
		addResponse,
		toast,
	}, { follow });
}

// This notebook's own website, from Export as website's settings on this device.
const mySite = () => siteOf(readJSON("wr1t3r-website", {}));

// Reply: a new note that answers post, with reply-to: its address. Publishing
// it puts the reply on this site and in its feed, where the other site's
// reader finds it.
function replyTo(post) {
	const title = ("Re " + post.title).replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
	newNote(commonFolder(visible()) + "Replies/" + title + ".md", (path) => {
		const date = new Date().toLocaleDateString("en-CA");
		// A file name can't hold the colon, so "Re: " is the title's (unless the note was named something else).
		const heading = name(path) === title ? "Re: " + post.title.replace(/\s+/g, " ").trim() : name(path);
		let text = withTitleHeading(newNoteFrontmatter(heading, date), heading);
		text = setProperty(text, "reply-to", post.url);
		toast("Set publish: true when your reply is ready; it goes out with the site's next publish.", 8000);
		return text + `\nIn reply to [${post.title.replace(/[[\]]/g, "")}](${post.url}) by ${post.name}.\n\n`;
	});
}

// The note on this site whose page is address (a published note), or, with
// hasResponse, the note that already lists address in its responses.
function responseNote(address, hasResponse = false) {
	for (const n of visible()) {
		if (n.binary || !n.text || !isPublished(n.path, n.text)) continue;
		if (hasResponse) {
			if (!n.text.includes(address)) continue;
			const r = parseFrontmatter(n.text).responses;
			if ((Array.isArray(r) ? r : [r]).some((x) => String(x ?? "").includes(address))) return n.path;
		}
	}
	return null;
}

// Shows a reply from a neighbor under the post it answers: adds it to that
// note's responses: list.
async function addResponse(post) {
	const me = mySite();
	if (!me || !onSite(post.inReplyTo, me)) throw new Error("set your site's address in Export as website first");
	const { pageFiles, relativeURL, RESPONSE_EXCERPT } = await import("./website.js");
	const published = visible().filter((n) => !n.binary && isPublished(n.path, n.text));
	const files = pageFiles(published.map((n) => n.path));
	const front = published.find((n) => /^(content\/)?(home|index)\.md$/i.test(n.path));
	const want = post.inReplyTo.replace(/[#?].*$/, "").replace(/\/$/, "/index.html");
	const at = (n) => me + relativeURL("index.html", n === front ? "index.html" : files.get(n.path));
	const note = published.find((n) => at(n) === want || at(n).replace(/\.html$/, "") === want);
	if (!note) throw new Error("that post isn't one of the notes published here any more");
	// Their first words go along, shown under the post with a link to the rest.
	const { shorten } = await import("./feedparse.js");
	const entry = `[${`${post.name}: ${post.title}`.replace(/[[\]]/g, "")}](${post.url})${post.summary ? " " + shorten(post.summary, RESPONSE_EXCERPT) : ""}`.replace(/\s*\n\s*/g, " ");
	await dataviewVault.write(note.path, (t) => {
		const now = parseFrontmatter(t).responses;
		const list = (Array.isArray(now) ? now : now ? [now] : []).map(String);
		return list.some((x) => x.includes(post.url)) ? t : setProperty(t, "responses", [...list, entry]);
	});
	toast(`It shows under “${name(note.path)}” the next time the site is published.`, 8000);
}

// The Neighbors tile on Home (a "neighbors:" pin): how many posts are new
// since Neighbors was last open, and on a big tile the latest few.
function neighborsTileGlance() {
	const list = follows();
	if (!list.length) return null;
	const posts = neighborsList(list, readJSON(NEIGHBORS_KEY, {}).feeds || {});
	return {
		done: newSince(posts, readJSON(NEIGHBORS_SEEN, 0)),
		label: "new from neighbors",
		extras: [{ n: list.length, label: list.length === 1 ? "site followed" : "sites followed" }],
		bars: [],
		items: posts.slice(0, 4).map((p) => ({ label: `${p.name}: ${p.title}`, done: false })),
	};
}

// wr1t3r opened at #follow=<a site's address> (a published page's Follow link).
function followFromHash() {
	const m = location.hash.match(/^#follow=(.+)$/);
	if (!m) return false;
	history.replaceState(null, "", location.pathname);
	let address = m[1];
	try { address = decodeURIComponent(address); } catch {}
	openNeighborsView(address);
	return true;
}

// Drops keys set to nothing, so they come out of the file.
const clean = (p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v != null && v !== ""));

// The theme's seven rainbow colors, and Auto (the tile's place in the grid).
function colorMenu(pin, set, x, y) {
	showMenu([(close) => {
		const row = document.createElement("div");
		row.className = "swatches";
		row.setAttribute("role", "group");
		row.setAttribute("aria-label", "Tile color");
		const now = Number(pin.color);
		for (const n of [0, 1, 2, 3, 4, 5, 6, 7]) {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "swatch" + (n ? "" : " auto");
			if (n) b.style.setProperty("--sw", `var(--f${n})`);
			b.setAttribute("aria-label", n ? `Color ${n}` : "Auto");
			b.title = n ? `Color ${n}` : "Auto (next in the rainbow)";
			b.setAttribute("aria-pressed", String(n ? now === n : !(now >= 1 && now <= 7)));
			b.addEventListener("click", () => { close(); set({ color: n || null }); });
			row.append(b);
		}
		return row;
	}], x, y);
}

// A tile's size: one grid cell, two wide, or two by two (src/home.js).
function sizeMenu(pin, set, x, y) {
	const now = pinSize(pin);
	showMenu([[null, "Small (1×1)"], ["2x1", "Wide (2×1)"], ["2x2", "Large (2×2)"]]
		.map(([size, label]) => [(size === now ? "✓ " : "") + label, () => set({ size })]), x, y);
}

// Cover: the note's own, none, a web image, or any image in the vault.
function pickCover(pin, set) {
	const k = pinKind(pin.link);
	const images = attachments.filter((f) => attachmentKind(f.path) === "image").map((f) => f.path);
	const nameOf = (p) => p.split("/").pop();
	const items = [
		...(k.kind === "note" ? [{ label: "Use the note's cover", detail: "cover or banner property", run: () => set({ cover: null }) }] : []),
		{ label: "No picture", detail: "color only", run: () => set({ cover: "none" }) },
		{ label: "Web image…", detail: "paste an https address", run: () => {
			const u = (prompt("Image address (https://…):", /^https:/.test(pin.cover || "") ? pin.cover : "") || "").trim();
			if (!u) return;
			if (!/^https:\/\/\S+$/i.test(u)) return toast("That needs to be an https:// address.");
			set({ cover: u });
		} },
		...images.map((p) => ({
			label: nameOf(p), detail: p.slice(0, -nameOf(p).length - 1).replace(/^content\//, ""), keywords: p,
			run: () => set({ cover: `[[${images.filter((q) => nameOf(q).toLowerCase() === nameOf(p).toLowerCase()).length > 1 ? p : nameOf(p)}]]` }),
		})),
	];
	openPalette({ placeholder: images.length ? "Tile picture: pick a vault image or an option…" : "Tile picture…", items });
}

// The + tile: pin a note, a folder, a command, or a web page (to Home, or to
// a note's cards block).
function addTile(store = homeStore) {
	if (typeof store?.list !== "function") store = homeStore;
	const list = visible(), paths = list.map((n) => n.path), home = commonFolder(list), file = store.home || store.daily ? homeFile() : editor.path;
	const have = store.list();
	const addPin = (pin, label) => {
		if (store.home) return addPinHome(pin, label);
		if (store.daily) return addDailyPin(pin, label);
		store.save([...store.list(), pin]);
		toast(`Added “${label}”.`);
	};
	const pinItem = (item) => (store.home ? pinItemHome(item) : addPin({ link: item.endsWith("/") ? folderLink(item) : linkFor(item, paths) }, itemLabel(item)));
	const pinned = (item) => have.some((p) => pinOpens(p, pinTarget(item), paths, file));
	const notesIn = list.filter((n) => !n.binary && !isAppFile(n.path)).map((n) => n.path);
	const order = [...recent.filter((p) => notesIn.includes(p)), ...notesIn.filter((p) => !recent.includes(p))];
	const folders = new Set();
	for (const p of paths) {
		const parts = p.split("/").slice(0, -1);
		for (let i = 1; i <= parts.length; i++) folders.add(parts.slice(0, i).join("/") + "/");
	}
	const webLink = (u) => {
		u = u.trim();
		if (!/^https?:\/\//i.test(u)) u = "https://" + u;
		try { new URL(u); } catch { return toast("That isn't a web address."); }
		const title = prompt("Tile name:", new URL(u).hostname.replace(/^www\./, ""));
		if (title == null) return;
		addPin(clean({ link: u, title: title.trim() || null }), title.trim() || u);
	};
	const items = [
		{ label: "Web page…", detail: "link", keywords: "url https website", run: () => { const u = prompt("Web page address:"); if (u) webLink(u); } },
		...(featureOn("daily") && !have.some((p) => pinKind(p.link).kind === "habits") ? [{ label: "Habits", detail: "today's habits and streaks", keywords: "habit streak tracker stats", run: () => addPin({ link: "habits:", title: "Habits" }, "Habits") }] : []),
		...(!have.some((p) => pinKind(p.link).kind === "neighbors") ? [{ label: "Neighbors", detail: "what the sites you follow posted", keywords: "follow feed rss atom reader blogs sites neocities friends webring", run: () => addPin({ link: "neighbors:", title: "Neighbors" }, "Neighbors") }] : []),
		{ label: "Section header…", detail: "a label over the tiles after it", keywords: "section header heading group label divider", run: () => { const t = askSection(); if (t) { store.save([...store.list(), { section: t }]); toast(`Added the section “${t}”; tiles added after it go under it.`); } } },
		...order.filter((p) => !pinned(p)).map((p) => ({ label: name(p), detail: folderOf(p) || "note", keywords: folderOf(p), run: () => pinItem(p) })),
		...[...folders].filter((f) => f !== home && f.startsWith(home) && !pinned(f) && !isAppFile(f)).sort()
			.map((f) => ({ label: folderLabel(f), detail: "folder", keywords: "folder", run: () => pinItem(f) })),
		...allCommands().filter((c) => !c.needsNote && !c.editor)
			.map((c) => ({ label: c.label, detail: "command", keywords: "command " + (c.keywords || ""), run: () => addPin({ link: "command:" + c.label }, c.label) })),
	];
	openPalette({
		placeholder: store.home ? "Pin to Home: a note, folder, command or web page…" : store.daily ? "Pin to daily notes: a note, folder, command or web page…" : "Add a card: a note, folder, command or web page…",
		items,
		empty: (q) => (/^(https?:\/\/|www\.)\S+$|^\S+\.[a-z]{2,}(\/\S*)?$/i.test(q.trim()) ? { label: `Web page “${q.trim()}”`, detail: "link", run: () => webLink(q) } : null),
	});
}

// Tags per note, kept while the note's text is the same.
const tagCache = new Map();
function tagsOfNote(n) {
	const hit = tagCache.get(n.path);
	if (hit && hit.text === n.text) return hit.tags;
	const tags = n.binary ? [] : [...new Set(noteTags(n.text).map((t) => t.toLowerCase()))];
	tagCache.set(n.path, { text: n.text, tags });
	return tags;
}

function drawTags(tree, list) {
	const counts = new Map();
	for (const n of list) for (const t of tagsOfNote(n)) counts.set(t, (counts.get(t) || 0) + 1);
	if (!counts.size) return;
	const kids = sideSection("tags", `Tags`, tree);
	kids.classList.add("tag-list");
	for (const [t, c] of [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
		const a = document.createElement("a");
		a.href = "#";
		a.className = "tag-row";
		a.style.setProperty("--fc", `var(--f${tagHue(t) + 1})`); // the tag's pill color
		a.textContent = "#" + t;
		const n = document.createElement("span");
		n.className = "count";
		n.textContent = c;
		a.append(n);
		a.addEventListener("click", (e) => { e.preventDefault(); showTag(t); });
		kids.append(a);
	}
}

// ---- notes ---------------------------------------------------------------------

// The tab shows the note's name; while you're editing it, its full path.
function showPath() {
	const input = $("path"), p = editor.path;
	input.value = !p ? "" : document.activeElement === input ? p : name(p);
	input.size = Math.max(4, input.value.length + 1);
	$("tab").hidden = !p;
	const icon = p ? iconOf(notes.get(p)) : "";
	$("tabIcon").textContent = icon;
	$("tabIcon").hidden = !icon;
}

// ---- tabs ----------------------------------------------------------------------

// Open notes, in tab order, remembered on this device. Opening a note from the
// sidebar (or New, Today, a search) gives it a tab; following a link opens it
// in the current tab, as Obsidian does.
const TABS_KEY = "wr1t3r-tabs";
const MAX_TABS = 12;
let tabs = readJSON(TABS_KEY, []);
const saveTabs = () => writeJSON(TABS_KEY, tabs);
const isOpenable = (p) => { const n = notes.get(p); return !!n && !n.deleted; };
// A tab is a note's path, or "folder:<folder>/" for a folder's corkboard,
// outliner or scrivenings.
const FOLDER_TAB = "folder:";
const isFolderTab = (p) => typeof p === "string" && p.startsWith(FOLDER_TAB);
const folderExists = (f) => { const lf = f.toLowerCase(); return visible().some((n) => n.path.toLowerCase().startsWith(lf)); };
const tabOpen = (p) => (isFolderTab(p) ? folderExists(p.slice(FOLDER_TAB.length)) : isOpenable(p));
const tabName = (p) => (isFolderTab(p) ? p.slice(FOLDER_TAB.length).replace(/\/+$/, "").split("/").pop() || "Folder" : name(p));
let folderTab = null; // the folder tab showing, or null
const activeTab = () => editor.path || folderTab;

function addTab(path, replace) {
	if (tabs.includes(path)) return;
	const at = tabs.indexOf(activeTab());
	if (replace && at >= 0) tabs[at] = path;
	else tabs.splice(at >= 0 ? at + 1 : tabs.length, 0, path);
	while (tabs.length > MAX_TABS) tabs.splice(tabs.findIndex((p) => p !== path), 1);
	saveTabs();
}

function closeTab(path) {
	const at = tabs.indexOf(path);
	if (at >= 0) { tabs.splice(at, 1); saveTabs(); }
	if (path !== activeTab()) return renderTabs();
	const next = tabs.slice(Math.max(0, at)).concat(tabs.slice(0, Math.max(0, at)).reverse()).find(tabOpen);
	openNote(next || null, { tab: false });
}

function renderTabs() {
	const strip = $("tabs"), current = $("tab");
	const shown = tabs.filter((p) => tabOpen(p) || p === activeTab());
	strip.replaceChildren();
	for (const p of shown) {
		if (p === editor.path) { strip.append(current); continue; }
		const t = document.createElement("div");
		const here = p === folderTab;
		t.className = "other" + (notes.get(p)?.dirty ? " dirty" : "") + (isFolderTab(p) ? " folder-tab" : "") + (here ? " current" : "");
		t.setAttribute("role", "tab");
		t.setAttribute("aria-selected", String(here));
		t.title = isFolderTab(p) ? folderLabel(p.slice(FOLDER_TAB.length)) : p;
		const b = document.createElement("button");
		b.type = "button";
		b.className = "name quiet";
		b.textContent = tabName(p);
		withIcon(b, isFolderTab(p) ? folderIcon(p.slice(FOLDER_TAB.length)) : iconOf(notes.get(p)));
		b.addEventListener("click", () => openNote(p, { tab: false }));
		const x = document.createElement("button");
		x.type = "button";
		x.className = "x quiet";
		x.textContent = "×";
		x.setAttribute("aria-label", `Close ${tabName(p)}`);
		x.addEventListener("click", () => closeTab(p));
		t.addEventListener("auxclick", (e) => { if (e.button === 1) { e.preventDefault(); closeTab(p); } });
		t.append(b, x);
		strip.append(t);
	}
	if (!shown.includes(editor.path)) strip.append(current);
	if (!shown.length && $("noteTabs")?.contains(strip)) strip.append(Object.assign(document.createElement("div"), { className: "note-tabs-empty", textContent: "No open notes" }));
	const pick = $("tabPick");
	$("tabPickWrap").hidden = !shown.length; // phones only (CSS): with no tab strip there, it names the note too
	$("tabCount").textContent = shown.length;
	$("noteTabsCount").textContent = shown.length ? String(shown.length) : "";
	pick.replaceChildren(...shown.map((p) => Object.assign(document.createElement("option"), { value: p, textContent: tabName(p), selected: p === activeTab() })));
	requestAnimationFrame(() => (folderTab ? strip.querySelector(".current") : current)?.scrollIntoView?.({ block: "nearest", inline: "nearest" }));
	renderNotebookCrumb();
	renderRefPick();
}

// The vault's property types ({ name: type }, chosen from a property's menu in
// the properties box), in _wr1t3r/Property Types.md beside the Home note so
// they sync like any note.
const typesFile = () => homeFile().replace(/[^/]*$/, "Property Types.md");
// Properties the rest of the vault keeps as lists count as lists too, unless
// a type was chosen for them (listKeys in src/properties.js).
let typesCache = { text: undefined, types: {} };
let listCache = { at: -1, types: {} };
function propertyTypes() {
	const text = notes.get(typesFile())?.deleted ? null : notes.get(typesFile())?.text ?? null;
	if (text !== typesCache.text) typesCache = { text, types: readTypes(text) };
	if (listCache.at !== vaultStamp) listCache = { at: vaultStamp, types: listKeys([...notes.values()].filter((n) => !n.deleted && !n.binary).map((n) => n.text)) };
	// rating and format are lists of set choices unless a type was chosen.
	return { ...listCache.types, ...CHOICE_TYPES, ...typesCache.types };
}
// Every property name and value in the vault with how many notes use it,
// for the properties box's suggestions (propertyUsage in src/properties.js).
let usageCache = { at: -1, usage: null };
function propertyUsageNow() {
	if (usageCache.at !== vaultStamp) usageCache = { at: vaultStamp, usage: propertyUsage([...notes.values()].filter((n) => !n.deleted && !n.binary).map((n) => n.text)) };
	return usageCache.usage;
}
async function setPropertyType(key, type) {
	if (propertyTypes()[key] === type) return;
	const path = typesFile();
	await change(path, (cur) => {
		const text = cur && !cur.deleted ? cur.text : null;
		return { ...(cur || { path, base: null }), path, text: writeTypes(text, { ...readTypes(text), [key]: type }), dirty: true, deleted: false };
	});
	scheduleSync();
}

// opts.replace: show it in the current tab (links); opts.tab: false to leave the tabs as they are.
// Recently opened notes, newest first, for the quick switcher.
const RECENT_KEY = "wr1t3r-recent";
let recent = readJSON(RECENT_KEY, []);

function openNote(path, { replace = false, tab = true } = {}) {
	if (isFolderTab(path)) return openFolderView(path.slice(FOLDER_TAB.length), null, { tab });
	if (folderTab) closeFolderView();
	const note = path ? notes.get(path) : null;
	if (tab && note && !note.deleted) addTab(path, replace);
	if (note && !note.deleted) { recent = [path, ...recent.filter((p) => p !== path)].slice(0, 50); writeJSON(RECENT_KEY, recent); }
	editor.open(note && !note.deleted ? note : null);
	const has = !!editor.path;
	document.querySelector("main").classList.toggle("has-note", has);
	showPath();
	$("path").disabled = !has || note.binary;
	$("delete").disabled = !has;
	renderTitle();
	if (has && location.hash !== "#" + encodeURIComponent(path)) history.replaceState(null, "", "#" + encodeURIComponent(path));
	if (!has && location.hash) history.replaceState(null, "", location.pathname);
	$("app").classList.remove("menu-open");
	renderTree();
	renderTabs();
	renderBookmarkButton();
	renderFolderNav();
	refreshCount(true);
	renderHome();
	applyTracking();
	applyPageView();
	renderConflictBar();
	if (has) sortOnOpen(path);
}

// ---- page layout -----------------------------------------------------------
// Page view and Page setup (src/pageview.js, src/pagelayout.js), per device.
// Printing and exports use the same page.
let pageSetupNow = readSetup(readJSON("wr1t3rPage", null));
setPageSetup(pageSetupNow);
const pageViewOn = () => readRaw("wr1t3rPageView") === "on";
// Page layout is a setting (Settings > Writing, off to start): off, notes
// show as usual and the toolbar has no page button; Page setup still sets
// the page printing and exports use.
function applyPageView() {
	const view = editor?.view, on = pageViewOn();
	if (view && (isPageView(view) !== on || on)) setPageView(view, on, { ...pageSetupNow, title: editor.path ? editor.path.split("/").pop().replace(/\.md$/i, "") : "" });
	$("app").classList.toggle("no-pages", !on);
	toolbarUi?.refreshPage(on);
	if ($("pageSeg")) {
		markSeg("pageSeg", on);
		$("pageSize").value = pageSetupNow.size;
		$("pageOrient").value = pageSetupNow.orient;
		$("pageMargin").value = pageSetupNow.margin;
		if (document.activeElement !== $("pageHeader")) $("pageHeader").value = pageSetupNow.header;
		if (document.activeElement !== $("pageFooter")) $("pageFooter").value = pageSetupNow.footer;
	}
}
function togglePageView(on = !pageViewOn()) {
	storeRaw("wr1t3rPageView", on ? "on" : null);
	applyPageView();
	toast(on ? "Page layout on: notes show on pages. Paper and margins are in the toolbar's page menu and Settings > Writing." : "Page layout off.", 3000);
}
function changePageSetup(patch) {
	pageSetupNow = readSetup({ ...pageSetupNow, ...patch });
	writeJSON("wr1t3rPage", pageSetupNow);
	setPageSetup(pageSetupNow);
	applyPageView();
}
function setupPageSettings() {
	for (const [k, v] of Object.entries(SIZES)) $("pageSize").append(new Option(v.label, k));
	for (const [k, v] of Object.entries(MARGINS)) $("pageMargin").append(new Option("Margins: " + v.label, k));
	$("pageSeg").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (b) togglePageView(b.dataset.on === "true");
	});
	$("pageSize").addEventListener("change", (e) => changePageSetup({ size: e.target.value }));
	$("pageOrient").addEventListener("change", (e) => changePageSetup({ orient: e.target.value }));
	$("pageMargin").addEventListener("change", (e) => changePageSetup({ margin: e.target.value }));
	let typing;
	for (const [id, key] of [["pageHeader", "header"], ["pageFooter", "footer"]]) {
		$(id).addEventListener("input", (e) => { clearTimeout(typing); typing = setTimeout(() => changePageSetup({ [key]: e.target.value }), 300); });
		$(id).addEventListener("change", (e) => { clearTimeout(typing); changePageSetup({ [key]: e.target.value }); });
	}
	applyPageView();
}
// The toolbar's Page layout menu.
function pageMenu(view, btn) {
	const r = btn.getBoundingClientRect();
	const tick = (on) => (on ? "✓ " : "\u2003");
	dropMenu([
		[tick(pageViewOn()) + "Page layout", () => togglePageView()],
		null,
		...Object.entries(SIZES).map(([k, v]) => [tick(pageSetupNow.size === k) + v.label, () => changePageSetup({ size: k })]),
		null,
		[tick(pageSetupNow.orient === "portrait") + "Portrait", () => changePageSetup({ orient: "portrait" })],
		[tick(pageSetupNow.orient === "landscape") + "Landscape", () => changePageSetup({ orient: "landscape" })],
		null,
		...Object.entries(MARGINS).map(([k, v]) => [tick(pageSetupNow.margin === k) + "Margins: " + v.label, () => changePageSetup({ margin: k })]),
		null,
		["\u2003Header and footer…", () => { openSettings(true, "writing"); $("pageHeader").focus(); }],
	], r.left, r.bottom + 4);
}

// ---- track changes ---------------------------------------------------------
// Which notes are tracking their changes (src/trackview.js), per device.
const TRACK_KEY = "wr1t3r-tracking";
let trackedNotes = new Set(readJSON(TRACK_KEY, []));
function applyTracking() {
	const on = !!editor?.path && trackedNotes.has(editor.path);
	if (editor?.view && isTracking(editor.view) !== on) setTracking(editor.view, on);
	toolbarUi?.refreshReview(on);
	refreshPublish();
}
function toggleTracking(on = !trackedNotes.has(editor.path)) {
	if (!editor.path) return;
	on ? trackedNotes.add(editor.path) : trackedNotes.delete(editor.path);
	writeJSON(TRACK_KEY, [...trackedNotes]);
	applyTracking();
	toast(on ? "Tracking changes: new text is underlined, deleted text struck through." : "Stopped tracking changes. The changes already marked stay until you accept or reject them.", 3500);
}
function reviewAll(accept) {
	const view = activeView();
	const n = resolveEvery(view, accept);
	toast(n ? `${accept ? "Accepted" : "Rejected"} ${n} change${n === 1 ? "" : "s"}.` : "No changes to review.", 2500);
}
// The toolbar's Review menu.
function reviewMenu(view, btn) {
	const r = btn.getBoundingClientRect();
	const n = countChanges(view);
	dropMenu([
		[(isTracking(view) ? "✓ " : "\u2003") + "Track changes", () => toggleTracking()],
		[(isFinalView(view) ? "✓ " : "\u2003") + "Show as final (hide changes)", () => setFinalView(view, !isFinalView(view))],
		null,
		["Next change", () => gotoChange(view, 1) || toast("No changes in this note.")],
		["Previous change", () => gotoChange(view, -1) || toast("No changes in this note.")],
		["Accept change at cursor", () => acceptChange(view) || toast("Put the cursor in a change first.")],
		["Reject change at cursor", () => rejectChange(view) || toast("Put the cursor in a change first.")],
		null,
		["New comment", () => addComment(view)],
		null,
		[`Accept all changes${n ? ` (${n})` : ""}`, () => reviewAll(true)],
		[`Reject all changes${n ? ` (${n})` : ""}`, () => reviewAll(false), "danger"],
	], r.left, r.bottom + 4);
}

// ---- a folder as a manuscript: corkboard, outliner, scrivenings -----------------
//
// A folder's tab shows it one of three ways (remembered per folder on this
// device). Its order is the folder's _Binder.md (src/binder.js); dragging a
// card or a row rewrites that list, and nothing else.

const VIEWS = ["corkboard", "outliner", "scrivenings", "stats"];
const VIEWS_KEY = "wr1t3r-folder-views";
let folderViews = readJSON(VIEWS_KEY, {});
let scriv = null; // Scrivenings, while it shows
let focusedSection = null; // { view, path }: the Scrivenings section last typed in

const viewOf = (folder) => {
	const v = VIEWS.includes(folderViews[folder]) ? folderViews[folder] : "corkboard";
	return v === "stats" && !isLogFolder(folder) ? "corkboard" : v;
};

// ---- stats: a folder of logs as charts (src/mediastats.js) --------------------

const STATS_YEAR_KEY = "wr1t3r-stats-year";
const STATS_CHART_KEY = "wr1t3r-stats-charts"; // { folder: { chart: "bars"|"line"|"pie" } }
// Each note read once per version of its text.
const logCache = new Map();
const logOf = (n) => {
	const hit = logCache.get(n.path);
	if (hit && hit.text === n.text) return hit.log;
	const log = readLog(n.path, n.text || "");
	logCache.set(n.path, { text: n.text, log });
	return log;
};
const folderLogs = (folder) => visible()
	.filter((n) => !n.binary && /\.md$/i.test(n.path) && n.path.toLowerCase().startsWith(folder.toLowerCase()) && !isAppFile(n.path) && !isTemplatePath(n.path))
	.map(logOf);
const isLogFolder = (folder) => featureOn("media") && looksLikeLogs(folderLogs(folder));
// A stats tile's numbers, on Home or in a cards block.
const tileGlance = (folder) => (featureOn("media") ? glance(folderLogs(folder), isoDate(new Date())) : null);
function statsHost(folder) {
	return {
		folder,
		logs: () => folderLogs(folder),
		year: () => readJSON(STATS_YEAR_KEY, {})[folder] || "all",
		setYear: (y) => writeJSON(STATS_YEAR_KEY, { ...readJSON(STATS_YEAR_KEY, {}), [folder]: y }),
		chart: (key) => readJSON(STATS_CHART_KEY, {})[folder]?.[key],
		setChart: (key, kind) => { const all = readJSON(STATS_CHART_KEY, {}); writeJSON(STATS_CHART_KEY, { ...all, [folder]: { ...all[folder], [key]: kind } }); },
		open: (p) => openNote(p),
	};
}
const shownFolder = () => (folderTab ? folderTab.slice(FOLDER_TAB.length) : null);
// A folder's notes and subfolders in order, for the corkboard, outliner,
// Scrivenings and Compile. Archived notes aren't shown (only a search that
// asks for them finds them); fullOrderOf keeps them, for saving the order.
const fullOrderOf = (folder) => binderOrder(folder, visible().map((n) => n.path), dataviewVault.text(binderPath(folder)));
const orderOf = (folder) => binderOrder(folder, visible().filter((n) => !archivedNote(n)).map((n) => n.path), dataviewVault.text(binderPath(folder)));

// The notes either side of the open one in its folder, in the folder's order
// (the sidebar's and the corkboard's), for the ‹ › buttons.
function folderSiblings(path) {
	if (!path || !/\.md$/i.test(path)) return null;
	const folder = path.slice(0, path.lastIndexOf("/") + 1);
	const list = orderOf(folder).filter((it) => it.kind === "note").map((it) => it.path);
	const at = list.indexOf(path);
	return at < 0 || list.length < 2 ? null : { prev: list[at - 1], next: list[at + 1], at, count: list.length };
}

function renderFolderNav() {
	const s = folderSiblings(editor?.path);
	$("folderNav").hidden = !s;
	if (!s) return;
	for (const [id, to, word, n, edge] of [["prevNote", s.prev, "Previous", s.at, "first"], ["nextNote", s.next, "Next", s.at + 2, "last"]]) {
		const b = $(id);
		b.disabled = !to;
		b.querySelector("span").textContent = to ? name(to) : "";
		b.title = to ? `${word}: ${name(to)} (${n} of ${s.count})` : `This is the ${edge} note in the folder`;
		b.setAttribute("aria-label", b.title);
	}
}

// Opens the note before (-1) or after (1) this one, in this tab.
function stepFolder(dir) {
	const s = folderSiblings(editor.path);
	const to = s && (dir < 0 ? s.prev : s.next);
	if (to) openNote(to, { replace: true });
}

// The editor commands act on: a Scrivenings section while one has been typed
// in, else the editor.
function activeView() {
	const s = focusedSection;
	return folderTab && s?.view.dom.isConnected ? s.view : editor.view;
}

// The folder as it's spelled in the vault ("content/novel/" -> "content/Novel/").
function realFolder(folder) {
	const lf = folder.toLowerCase();
	const hit = visible().find((n) => n.path.toLowerCase().startsWith(lf));
	return hit ? hit.path.slice(0, folder.length) : folder;
}

function openFolderView(folder, view = null, { tab = true, replace = false } = {}) {
	if (!folder.endsWith("/")) folder += "/";
	if (!folderExists(folder)) return toast(`There's no folder “${folderLabel(folder)}” any more.`);
	folder = realFolder(folder);
	if (view) { folderViews[folder] = view; writeJSON(VIEWS_KEY, folderViews); }
	const key = FOLDER_TAB + folder;
	if (tab) addTab(key, replace);
	if (folderTab !== key) closeFolderView();
	editor.open(null);
	folderTab = key;
	const main = document.querySelector("main");
	main.classList.remove("has-note");
	main.classList.add("has-folder");
	$("folderView").hidden = false;
	showPath();
	$("path").disabled = true;
	$("delete").disabled = true;
	renderTitle();
	if (location.hash !== "#" + encodeURIComponent(key)) history.replaceState(null, "", "#" + encodeURIComponent(key));
	$("app").classList.remove("menu-open");
	renderFolderView(true);
	renderTree();
	renderTabs();
	renderBookmarkButton();
	refreshCount(true);
}

function closeFolderView() {
	if (!folderTab) return;
	scriv?.destroy();
	scriv = null;
	stopViews();
	focusedSection = null;
	folderTab = null;
	$("fvBody").replaceChildren();
	$("folderView").hidden = true;
	document.querySelector("main").classList.remove("has-folder");
}

// After a folder moved or was renamed: its tabs and settings go with it.
function followFolderTabs(from, to) {
	const move = (f) => (f.startsWith(from) ? to + f.slice(from.length) : f);
	tabs = tabs.map((t) => (isFolderTab(t) ? FOLDER_TAB + move(t.slice(FOLDER_TAB.length)) : t));
	saveTabs();
	folderViews = Object.fromEntries(Object.entries(folderViews).map(([f, v]) => [move(f), v]));
	writeJSON(VIEWS_KEY, folderViews);
	if (folderTab && shownFolder().startsWith(from)) {
		folderTab = FOLDER_TAB + move(shownFolder());
		history.replaceState(null, "", "#" + encodeURIComponent(folderTab));
		renderFolderView(true);
	}
}

// Redraws after a sync or an edit elsewhere (after a pause), unless a card is
// being edited or dragged; Scrivenings only takes in changed text.
let folderTimer;
function folderTouched() {
	if (!folderTab) return;
	clearTimeout(folderTimer);
	folderTimer = setTimeout(() => renderFolderView(false), 300);
}

function renderFolderView(force) {
	if (!folderTab) return;
	const folder = shownFolder();
	if (!folderExists(folder)) return closeTab(folderTab);
	const view = viewOf(folder);
	const body = $("fvBody");
	const host = folderHost(folder);
	renderFolderBar(folder, view, host);
	if (view === "scrivenings") {
		const same = scriv && scriv.folder === folder;
		if (same && !force) {
			const key = scrivKey(folder);
			if (key === scriv.key || scriv.hasFocus()) return scriv.sync();
		}
		const top = same ? body.scrollTop : 0;
		scriv?.destroy();
		stopViews();
		scriv = mountScrivenings(body, scrivHost(folder));
		scriv.folder = folder;
		body.scrollTop = top;
		return;
	}
	if (scriv) { scriv.destroy(); scriv = null; focusedSection = null; }
	if (view === "stats") {
		stopViews();
		const top = body.dataset.shown === folder + view ? body.scrollTop : 0;
		drawLogStats(body, statsHost(folder));
		body.dataset.shown = folder + view;
		body.scrollTop = top;
		return;
	}
	if (!force && (document.documentElement.classList.contains("sorting") || body.contains(document.activeElement) && document.activeElement.matches("input, textarea"))) return folderTouched();
	const top = body.dataset.shown === folder + view ? body.scrollTop : 0;
	(view === "outliner" ? drawOutline : drawBoard)(body, host);
	body.dataset.shown = folder + view;
	body.scrollTop = top;
}

const scrivKey = (folder) => {
	const walk = (f) => orderOf(f).flatMap((it) => (it.kind === "folder" ? [it.path, ...walk(it.path)] : [it.path]));
	return walk(folder).join("\n");
};

function renderFolderBar(folder, view, host) {
	const crumbs = $("fvCrumbs");
	crumbs.replaceChildren();
	const root = commonFolder(visible());
	const parts = folder.slice(root.length).split("/").filter(Boolean);
	parts.forEach((part, i) => {
		const f = root + parts.slice(0, i + 1).join("/") + "/";
		if (i) crumbs.append(Object.assign(document.createElement("span"), { className: "sep", textContent: "/" }));
		const b = document.createElement("button");
		b.type = "button";
		b.className = "quiet" + (i === parts.length - 1 ? " here" : "");
		b.textContent = part;
		if (i < parts.length - 1) b.addEventListener("click", () => openFolderView(f, null, { replace: true }));
		else b.addEventListener("click", () => revealFolder(folder));
		b.title = i < parts.length - 1 ? `Show ${part}` : "Show in the notes list";
		crumbs.append(b);
	});
	$("fvStats").hidden = !isLogFolder(folder);
	for (const b of $("fvModes").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.view === view));
	const n = folderWords(folder, host);
	$("fvWords").textContent = `${fmt(n)} word${n === 1 ? "" : "s"}`;
}

function folderHost(folder) {
	return {
		folder,
		order: orderOf,
		text: (p) => dataviewVault.text(p),
		cover: cardCover,
		open: (p) => openNote(p),
		openFolder: (f) => openFolderView(f, null, { replace: true }),
		menu: cardMenu,
		reorder: saveOrder,
		moveInto,
		setProp,
		add: addCard,
	};
}

function scrivHost(folder) {
	return {
		folder,
		order: orderOf,
		note: (p) => { const n = notes.get(p); return n && !n.deleted ? n : null; },
		editor,
		edit: (p, text) => onEdit(p, text),
		open: (p) => openNote(p),
		openFolder: (f) => openFolderView(f, null, { replace: true }),
		focused: (view, path) => { focusedSection = { view, path }; },
	};
}

// A card's picture: the note's cover property (not its banner).
function cardCover(path, text) {
	if (!text || !text.startsWith("---")) return null;
	const { cover } = prettyOf(Text.of(text.split(/\r?\n/)));
	return cover ? tileImage(cover.ref, path) : null;
}

// Saves a folder's order in its _Binder.md (made the first time).
async function saveOrder(folder, items) {
	const path = binderPath(folder), paths = visible().map((n) => n.path);
	// Archived notes keep their places: each goes back in after the item it followed.
	const full = fullOrderOf(folder), shown = new Set(items.map((it) => it.path));
	for (let i = 0; i < full.length; i++) {
		if (shown.has(full[i].path)) continue;
		const after = full.slice(0, i).reverse().find((it) => shown.has(it.path));
		const at = after ? items.findIndex((it) => it.path === after.path) + 1 : 0;
		items = [...items.slice(0, at), full[i], ...items.slice(at)];
		shown.add(full[i].path);
	}
	if (dataviewVault.text(path) != null) await dataviewVault.write(path, (t) => writeBinder(t, items, paths));
	else {
		const text = writeBinder("", items, paths);
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		renderStatus();
		scheduleSync();
	}
	renderTree();
	renderFolderView(true);
}

// A card or row dropped into another folder: moved there, at that place in its order.
async function moveInto(item, folder, at) {
	const map = await moveItem(item, folder);
	if (!map) return renderFolderView(true);
	const moved = item.endsWith("/") ? folder + itemLabel(item) + "/" : map.get(item);
	const order = orderOf(folder);
	const i = order.findIndex((it) => it.path === moved);
	if (i < 0) return renderFolderView(true);
	await saveOrder(folder, reorder(order, i, Math.max(0, Math.min(at, order.length - 1))));
}

async function setProp(path, key, value) {
	await dataviewVault.write(path, (t) => setProperty(t, key, value));
	renderFolderView(true);
}

// A new note in folder, at a place in its order. It stays on the board, so
// several can be jotted down in a row.
async function addCard(folder, at) {
	const input = prompt("New note:", "Untitled");
	if (input == null || !input.trim()) return;
	const nm = input.trim().replace(/\.md$/i, "");
	const path = folder + nm + ".md";
	if (!isNotePath(path) || nm.includes("/")) return toast("That isn't a usable note name.");
	if (taken(path)) return toast(`There's already a note called “${nm}” here.`);
	const text = startsBlank(path) ? "" : newNoteFrontmatter(nm, new Date().toLocaleDateString("en-CA"));
	await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	scheduleSync();
	const order = orderOf(folder);
	const i = order.findIndex((it) => it.path === path);
	await saveOrder(folder, reorder(order, i, Math.min(at, order.length - 1)));
	toast(`Added “${nm}”.`);
}

function cardMenu(item, x, y, index, what) {
	if (what === "label") return labelMenu(item, x, y);
	const folder = shownFolder();
	if (!folder) return;
	const isFolder = item.endsWith("/");
	const order = orderOf(folder);
	const i = order.findIndex((it) => it.path === item);
	const move = (to) => saveOrder(folder, reorder(order, i, to));
	const info = isFolder ? null : cardInfo(item, dataviewVault.text(item) || "");
	showMenu([
		["Open", () => (isFolder ? openFolderView(item, null, { replace: true }) : openNote(item))],
		...(isFolder ? [] : [
			["Open in Draft", () => { openFolderView(folder, "scrivenings", { tab: false }); scriv?.show(item); }],
			["Label color…", () => labelMenu(item, x, y)],
			["Status…", () => {
				const v = prompt("Status (empty to clear):", info.status);
				if (v != null) setProp(item, "status", v.trim() || null);
			}],
		]),
		...(i > 0 ? [["Move to the top", () => move(0)], ["Move earlier", () => move(i - 1)]] : []),
		...(i >= 0 && i < order.length - 1 ? [["Move later", () => move(i + 1)], ["Move to the bottom", () => move(order.length - 1)]] : []),
		["Rename…", () => renameItem(item)],
		["Move to…", () => moveItemTo(item)],
		[isFolder ? "Delete folder" : "Delete", () => deleteItem(item), "danger"],
	], x, y);
}

// The label color: one of the theme's seven, in the note's `label` property.
function labelMenu(item, x, y) {
	const now = cardInfo(item, dataviewVault.text(item) || "").label;
	colorMenu({ color: now }, ({ color }) => setProp(item, "label", color ?? null), x, y);
}

function folderMore() {
	const folder = shownFolder();
	if (!folder) return;
	const view = viewOf(folder);
	const r = $("fvMore").getBoundingClientRect();
	const paths = visible().map((n) => n.path);
	const pinned = pins().some((p) => pinOpens(p, { folder, view }, paths, homeFile()));
	const bp = binderPath(folder);
	showMenu([
		["New note here", () => addCard(folder, orderOf(folder).length)],
		pinned
			? ["Unpin from Home", () => savePins(pins().filter((p) => !pinOpens(p, { folder, view }, paths, homeFile())))]
			: ["Pin to Home", () => addPin({ link: viewLink(view, folder) }, `${itemLabel(folder)} (${view === "scrivenings" ? "draft" : view})`)],
		[dataviewVault.text(bp) != null ? "Open the binder note" : "Save this order as a binder note", async () => {
			if (dataviewVault.text(bp) == null) await saveOrder(folder, orderOf(folder));
			openNote(bp);
		}],
		["Show in the notes list", () => revealFolder(folder)],
	], r.left, r.bottom + 4);
}

// A folder to show or compile: the open note's folder first.
function pickFolder(what) {
	if (what === "compile" && folderTab) return openCompile(shownFolder());
	const list = visible(), home = commonFolder(list);
	const folders = new Set();
	for (const n of list) {
		const parts = n.path.split("/").slice(0, -1);
		for (let i = 1; i <= parts.length; i++) folders.add(parts.slice(0, i).join("/") + "/");
	}
	const here = shownFolder() || currentFolder();
	const all = [...folders].filter((f) => f.startsWith(home) && f !== home && (what !== "stats" || isLogFolder(f)))
		.sort((a, b) => (b === here) - (a === here) || a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
	openPalette({
		placeholder: what === "compile" ? "Compile which folder?" : what === "stats" ? "Show stats for which folder of logs?" : `Show which folder as ${what === "corkboard" ? "a storyboard" : what === "outliner" ? "an outline" : "a draft"}?`,
		items: all.map((f) => ({ label: folderLabel(f), detail: "folder", run: () => (what === "compile" ? openCompile(f) : openFolderView(f, what)) })),
	});
}

// Compile: the folder's notes in order, as one file (src/compileview.js).
function openCompile(folder) {
	if (!folder.endsWith("/")) folder += "/";
	if (!folderExists(folder)) return toast(`There's no folder “${folderLabel(folder)}”.`);
	folder = realFolder(folder);
	const bp = binderPath(folder);
	const paths = () => visible().map((n) => n.path);
	openCompileDialog({
		folder,
		label: itemLabel(folder),
		parts: () => readingOrder(folder, orderOf),
		text: (p) => dataviewVault.text(p),
		embed: (name) => {
			const p = resolveNote({ note: name, heading: "", wiki: true }, bp, paths());
			const t = p && dataviewVault.text(p);
			return t == null ? null : cleanNote(t);
		},
		settings: () => readBinder(dataviewVault.text(bp) || "").compile,
		async saveSettings(s) {
			if (dataviewVault.text(bp) == null) await saveOrder(folder, orderOf(folder));
			await dataviewVault.write(bp, (t) => writeCompileSettings(t, s));
		},
		async image(name) {
			const path = dataviewVault.resolveAttachment(name, bp);
			const file = path && attachmentKind(path) === "image" && attachments.find((f) => f.path === path);
			return file ? attachmentBlob(file, (p) => remote.attachment(p)) : null;
		},
		async saveToVault(nm, text) {
			const path = ownFolder("compiled") + nm + ".md";
			if (!isNotePath(path)) return toast("That title can't be a note name.");
			if (dataviewVault.text(path) != null) {
				if (!confirm(`Replace “${nm}” in ${folderLabel(ownFolder("compiled"))} with this version?`)) return;
				await dataviewVault.write(path, () => text);
			} else {
				await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
				renderStatus();
				renderTree();
				scheduleSync();
			}
			toast(`Saved “${nm}” in ${folderLabel(ownFolder("compiled"))}.`);
		},
		toast,
	});
}

function setupFolderView() {
	$("fvModes").addEventListener("click", (e) => {
		const b = e.target.closest("button[data-view]");
		const folder = shownFolder();
		if (!b || !folder) return;
		folderViews[folder] = b.dataset.view;
		writeJSON(VIEWS_KEY, folderViews);
		renderFolderView(true);
	});
	$("fvCompile").addEventListener("click", () => shownFolder() && openCompile(shownFolder()));
	$("fvMore").addEventListener("click", (e) => { e.stopPropagation(); folderMore(); });
}

// ---- quick switcher, command palette, templates ----------------------------------

const folderOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")).replace(/^content(\/|$)/, "") : "");

// Ctrl/Cmd+O: jump to a note by name, recent ones first; Enter on a name
// that isn't a note offers to make it.
function quickSwitcher() {
	const all = visible().filter((n) => !n.binary && !isAppFile(n.path)).map((n) => n.path);
	const set = new Set(all);
	const order = [...recent.filter((p) => set.has(p) && p !== editor.path), ...all.filter((p) => !recent.includes(p))];
	openPalette({
		placeholder: "Open a note…",
		items: order.map((p) => ({ label: name(p), detail: folderOf(p), keywords: folderOf(p), run: () => openNote(p) })),
		empty: (q) => ({ label: `Create “${q}”`, detail: "new note", run: () => newNote(currentFolder() + normalise(q)) }),
	});
}

// Rendering a template (a path, or one from vaultTemplates) for a note called title.
function renderFor(tmpl, title) {
	const text = typeof tmpl === "string" ? notes.get(tmpl)?.text : tmpl.builtin ? tmpl.text : notes.get(tmpl.path)?.text;
	return renderTemplate(text || "", { title, date: new Date() }).text;
}

// The notebook's templates, then wr1t3r's writing templates it has no
// template of the same name for (those have builtin: true and no path).
function vaultTemplates() {
	const own = templatesIn(visible().map((n) => n.path));
	const names = new Set(own.map((t) => t.name.toLowerCase()));
	return [...own, ...writingTemplates().filter((t) => !names.has(t.name.toLowerCase())).map((t) => ({ ...t, path: null, builtin: true }))];
}

function templateItems(run) {
	return vaultTemplates().map((t) => ({ label: t.name, detail: t.builtin ? "built-in template" : "template", run: () => run(t) }));
}

// A new note from any template, named first: in its kind's folder for the
// templates src/newnotes.js knows (Journal, the logs...), else the current note's.
function newFromTemplate() {
	const items = templateItems((t) => {
		const kind = t.path && kindForTemplate(t.path);
		if (kind) return newKindNote(kind, { blank: true }); // a template was picked: no lookup
		newNote(currentFolder() + "Untitled.md", (path) => renderFor(t, name(path)));
	});
	if (!items.length) return toast("There's no _templates folder in the vault.");
	openPalette({ placeholder: "New note from template…", items });
}

// The template at the cursor; its properties join the note's without changing any.
function insertTemplateAt(t) {
	const view = editor.view;
	if (!editor.path || view.state.readOnly) return toast("Open a note first.");
	const text = view.state.sliceDoc();
	const changes = insertTemplate(text, renderFor(t, name(editor.path)), view.state.selection.main.head);
	const body = changes[changes.length - 1];
	view.dispatch({ changes, selection: body ? { anchor: view.state.changes(changes).mapPos(body.from, 1) } : undefined, scrollIntoView: true, userEvent: "input.template" });
	view.focus();
}

function insertFromTemplate() {
	if (!editor.path || editor.view.state.readOnly) return toast("Open a note first.");
	const items = templateItems(insertTemplateAt);
	if (!items.length) return toast("There's no _templates folder in the vault.");
	openPalette({ placeholder: "Insert template…", items });
}

// Each template in the slash menu too: /name inserts it at the cursor.
setSlashExtras(() => [
	{ label: "Transcript", detail: "of a video or audio file", keywords: "transcribe speech speakers video audio", run: () => transcribeIntoNote() },
	{ label: "Voice memo", detail: "record and transcribe here", keywords: "voice memo record microphone dictate audio speech", run: () => voiceMemo() },
	{ label: "Log food", detail: "to the day's health note", keywords: "food eat meal nutrition calories usda", run: () => logFood() },
	{ label: "Board", detail: "grid, gallery, list or kanban of notes", keywords: "base view table database properties filter", run: () => insertBoard() },
	{ label: "List", detail: "a checklist card: tasks, shopping, wishlist…", keywords: "checklist shopping wishlist tasks todo crit", run: () => insertList() },
	...(PERSONAL ? [{ label: "Mixtape", detail: "the site's tape deck player", keywords: "mixtape tape deck cassette music audio video player embed youtube soundcloud vimeo plex mp3", run: () => insertMixtape() }] : []),
	...vaultTemplates().map((t) => ({
		label: t.name, detail: "template", keywords: "template " + t.name.toLowerCase(),
		run: () => insertTemplateAt(t),
	})),
]);

// Hotkeys: Obsidian's defaults plus this device's changes (src/hotkeys.js).
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const HOTKEYS_KEY = "wr1t3r-hotkeys";
let keyChanges = readJSON(HOTKEYS_KEY, {});
// "Open corkboard" was renamed "Open storyboard": its hotkey moves with it.
if ("Open corkboard" in keyChanges) { keyChanges["Open storyboard"] ??= keyChanges["Open corkboard"]; delete keyChanges["Open corkboard"]; }
let keys = bindings(keyChanges);
let capturing = false; // while a new hotkey is being pressed

function searchNotes() {
	showSidebar();
	$("filter").focus();
	$("filter").select();
}

function toggleLivePreview() {
	const live = readRaw("wr1t3rMode") === "source";
	storeRaw("wr1t3rMode", live ? null : "source");
	applyMode(live ? "live" : "source");
}

// A transcript of a video or audio file, put in the open note at the cursor
// (src/transcribeview.js).
function transcribeIntoNote() {
	const path = editor.path;
	if (!path || editor.view.state.readOnly) return;
	// In the page while it's open: Safari ignores a click on a detached input.
	const input = Object.assign(document.createElement("input"), { type: "file", accept: "video/*,audio/*", hidden: true });
	document.body.append(input);
	window.addEventListener("focus", () => setTimeout(() => { if (!input.files?.length) input.remove(); }, 1000), { once: true });
	input.addEventListener("change", async () => {
		const file = input.files?.[0];
		input.remove();
		if (!file) return;
		const at = editor.view.state.selection.main.head;
		let md, note = null;
		try {
			md = await transcribeFile(file, api, (t) => { if (note) note.set(t); else note = toast(t, 10 * 60000); });
		} catch (e) {
			note?.close();
			toast(`Couldn't transcribe “${file.name}”: ${e.message}`, 8000);
			return;
		}
		note?.close();
		await insertTranscript(path, at, md, `the transcript of “${file.name}”`);
	});
	input.click();
}

// Puts a transcript in the note at `at`, or at its end if another note was
// opened meanwhile.
async function insertTranscript(path, at, md, what) {
	if (editor.path !== path) {
		await change(path, (cur) => (cur && !cur.deleted ? { ...cur, text: cur.text.replace(/\s*$/, "\n\n") + md, dirty: true } : cur));
		toast(`Added ${what} to the end of ${name(path)}.`, 6000);
		scheduleSync();
		return;
	}
	const view = editor.view, doc = view.state.doc, pos = Math.min(at, doc.length);
	const line = doc.lineAt(pos);
	const before = line.text.trim() ? "\n\n" : pos > 0 && doc.lineAt(Math.max(0, line.from - 1)).text.trim() ? "\n" : "";
	const where = line.text.trim() ? line.to : pos;
	view.dispatch({ changes: { from: where, insert: before + md }, selection: { anchor: where + before.length + md.length }, scrollIntoView: true });
	toast(`Added ${what}.`, 4000);
}

// ---- task reminders (src/reminders.js, worker/push.js) --------------------
// After each sync the page sends every upcoming reminder to the Worker, which
// pushes each one, when it's due, to every device that turned reminders on.
// Only a changed list is sent.
let remindersOff = false; // the Worker hasn't been given its keys yet
// Every open task's reminder from six hours ago on, and the next week's
// medicine doses not yet taken (src/meds.js), soonest first.
function upcomingReminders() {
	const now = Date.now(), list = [];
	const textOf = (n) => (n.path === editor.path ? editor.view.state.doc.toString() : n.text) || "";
	for (const n of notes.values()) {
		if (!n || n.deleted || n.binary || !/\.md$/i.test(n.path) || /(^|\/)_templates\//i.test(n.path)) continue;
		for (const r of remindersIn(n.path, textOf(n))) if (r.at > now - 6 * 3600000) list.push(r);
	}
	list.push(...upcomingDoses(now - 6 * 3600000));
	return list.sort((a, b) => a.at - b.at);
}

// The planner's shared settings: the Daily template's planner block.
function dailyPlanner() {
	const t = findTemplate(visible().map((n) => n.path));
	const code = t && String(notes.get(t.path)?.text || "").match(/```wr1t3r-planner[ \t]*\r?\n([\s\S]*?)\r?\n?```/)?.[1];
	return readPlanner(code || "");
}

// The medicine list's path: the one the Daily template's planner names, else
// the vault's Medications.md.
function medsNotePath() {
	const paths = visible().map((n) => n.path).filter((p) => /\.md$/i.test(p) && !/(^|\/)_templates\//i.test(p) && !inPersonFolder(p));
	const named = dailyPlanner().medications?.replace(/^\[\[|\]\]$/g, "").split("|")[0].replace(/\.md$/i, "").toLowerCase();
	const want = named ? (p) => p.toLowerCase() === named + ".md" || p.toLowerCase().endsWith("/" + named.split("/").pop() + ".md") : (p) => /(^|\/)Medications\.md$/i.test(p);
	return paths.filter(want).sort((a, b) => a.length - b.length)[0] || null;
}

// Whose medicines the app knows: you (the medicine list and the Health notes'
// logs) and each person the planner gives medicines to (people:), from their
// own lists and logs. [{ who, meds, takenOn(day), pathOn(day) }].
function medSources() {
	const planner = dailyPlanner();
	const textOf = (n) => (n.path === editor.path ? editor.view.state.doc.toString() : n.text) || "";
	const live = (p) => { const n = notes.get(p); return n && !n.deleted ? n : null; };
	const logged = (n) => (n ? itemsUnder(textOf(n), MEDS.heading).map((it) => medEntry(it.text)) : []);
	const out = [];
	const path = medsNotePath();
	if (path) {
		const health = new Map();
		for (const n of notes.values()) {
			const m = n && !n.deleted && n.path.match(/(?:^|\/)(\d{4}-\d{2}-\d{2}) Health\.md$/i);
			if (m) health.set(m[1], n);
		}
		out.push({ who: null, meds: parseMeds(notes.get(path)?.text || ""), takenOn: (day) => logged(health.get(day)), pathOn: (day) => health.get(day)?.path || path });
	}
	for (const who of planner.people) {
		const list = live(personMedsPath(who));
		if (list) out.push({ who, meds: parseMeds(textOf(list)), takenOn: (day) => logged(live(personLogPath(who, day))), pathOn: (day) => live(personLogPath(who, day))?.path || list.path });
	}
	return out;
}

// Reminders for doses from `from` on, unless the planner's turned them off.
function upcomingDoses(from) {
	if (!dailyPlanner().med_reminders) return [];
	return medSources().filter((s) => s.meds.some((m) => !m.asNeeded))
		.flatMap(({ who, meds, takenOn, pathOn }) => medReminders(meds, { from, days: 7, takenOn, pathOn, ...(who ? { who } : {}) }));
}

// The agenda's Medications calendars, one for you and one per person, kept in
// the app: the calendar list gets them when it loads, and their doses are
// worked out from the lists and logs each time the agenda draws, so a Take
// shows at once, offline too.
function medCalendarSources() {
	if (!featureOn("health")) return [];
	return medSources().filter((s) => s.meds.some((m) => !m.asNeeded)).map((s, i) => ({ ...s, calendar: medsCalendar(s.who, i) }));
}
function withMedCalendars(r) {
	return { ...r, calendars: [...r.calendars.filter((c) => !c.meds), ...medCalendarSources().map((s) => s.calendar)] };
}
// events (from the calendar) plus the doses in [from, from + days).
function withMedEvents(events, from, days) {
	const to = agenda.addDays(from, days);
	const doses = medCalendarSources().flatMap((s) => medEvents(s.meds, s.calendar, { from, to, takenOn: s.takenOn }));
	if (!doses.length) return events;
	return [...events.filter((e) => !e.calendar.startsWith(MEDS_CALENDAR)), ...doses].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}
async function calendarEvents(from, to, ids) {
	return withMedCalendars(await calendarDo((c) => c.events(from, to, ids)));
}

async function uploadReminders() {
	if (remindersOff || onDropbox || !navigator.onLine) return;
	const list = upcomingReminders();
	const body = JSON.stringify(list.slice(0, 1000));
	if (body === readRaw("wr1t3rRemindersSent")) return;
	try {
		await api.putReminders(list.slice(0, 1000));
		storeRaw("wr1t3rRemindersSent", body);
	} catch (e) {
		if (e.status === 501) remindersOff = true;
	}
}

// ---- reminders through Google or Nextcloud Calendar (src/calreminders.js) ----
// With a calendar picked under Settings > Reminders, this device copies the
// next two weeks of reminders into it as events with a popup, so the Calendar
// app reminds you with wr1t3r closed. Per device, like the Google connection.
const REMIND_CAL_KEY = "wr1t3r-remind-calendar"; // the calendar's id
// Medicine doses' calendar: unset for the reminders calendar, "off" for none.
const MED_CAL_KEY = "wr1t3r-med-calendar";
const REMIND_SENT_KEY = "wr1t3r-remind-sent"; // { eventId: { at, title, cal } }
let remindSending = false;

// Nextcloud or Google Calendar (the page's own connection, or the Worker's),
// never wr1t3r's notebook calendar: those events wouldn't remind anyone.
const googleSide = () => ncCal || pageGoogle || (!onDropbox && !calNotebook ? api : null);
const remindTargets = () => ({ tasks: readRaw(REMIND_CAL_KEY) || null, doses: readRaw(MED_CAL_KEY) || "" });
const calendarReminders = () => featureOn("reminders") && byCalendar([{}, { med: true }], remindTargets()).size > 0 && !!googleSide();

const gone = (e) => /\b(404|410)\b|not found|has been deleted/i.test(e?.message || "");

async function sendCalendarReminders() {
	if (remindSending || !navigator.onLine) return;
	const g = googleSide();
	let sent = remindPrune(readJSON(REMIND_SENT_KEY, {}), Date.now());
	// Tasks to the reminders calendar, doses to theirs (Settings > Reminders).
	// A calendar turned off or changed has its events still to come taken back.
	const groups = featureOn("reminders") && g ? byCalendar(upcomingReminders(), remindTargets()) : new Map();
	const add = [], remove = [];
	for (const [cal, list] of groups) {
		const p = remindPlan(list, Object.fromEntries(Object.entries(sent).filter(([, x]) => x.cal === cal)), Date.now());
		add.push(...p.add.map((r) => [cal, r]));
		remove.push(...p.remove);
	}
	add.sort((a, b) => a[1].at - b[1].at).splice(PER_PASS);
	const stale = Object.entries(sent).filter(([, x]) => !groups.has(x.cal) && x.at > Date.now()).map(([id]) => id);
	if (!g || (!add.length && !remove.length && !stale.length)) return;
	remindSending = true;
	const save = () => writeJSON(REMIND_SENT_KEY, sent);
	try {
		for (const id of [...remove, ...stale]) {
			try { await g.deleteEvent(sent[id].cal, id); } catch (e) { if (!gone(e)) throw e; }
			delete sent[id];
			save();
		}
		const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		for (const [want, r] of add) {
			const ev = reminderEvent(r, timeZone);
			// Already there: another device sent it first.
			try { await g.addEvent({ ...ev, calendarId: want }); } catch (e) { if (!/already exists|\b409\b/i.test(e?.message || "")) throw e; }
			sent[ev.id] = { at: r.at, title: r.title, cal: want };
			save();
		}
	} catch (e) {
		if (e instanceof GoogleSignInEnded) googleEnded();
		else console.warn("Couldn't send reminders to the calendar", e);
	} finally {
		remindSending = false;
	}
}

// Whether a reminder's popup is the calendar's job (so the page doesn't
// alert it a second time).
const sentToCalendar = (r) => calendarReminders() && !!readJSON(REMIND_SENT_KEY, {})[eventIdFor(r)];

const keyBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0));
const sameKey = (buf, b64) => !!buf && keyBytes(b64).every((v, i) => new Uint8Array(buf)[i] === v);

// Whether this device has a push subscription, which is what "on" means here.
async function remindersHere() {
	try {
		return !!(await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription());
	} catch {
		return false;
	}
}
// Whether this device gets pushed reminders; when it doesn't, they show while
// wr1t3r is open instead (checkAlerts).
let pushHere = false;
const markReminders = async () => { pushHere = await remindersHere(); markSeg("remSeg", pushHere); };

async function turnOnReminders() {
	// No Worker to push from: reminders come while a tab is open, and the
	// permission only lets them show while it's in the background.
	if (onDropbox) {
		if (!window.Notification) return toast("Reminders come while wr1t3r is open. This browser can't show them as notifications.", 8000);
		const ok = (await Notification.requestPermission().catch(() => "denied")) === "granted";
		return toast(ok ? "Reminders come while wr1t3r is open in a tab, as notifications when it's in the background." : "Notifications are blocked for wr1t3r. Reminders still show while it's open; allow notifications in the browser's settings for this site to get them in the background.", 10000);
	}
	if (!("serviceWorker" in navigator) || !window.PushManager || !window.Notification) {
		return toast(MAC && /iPhone|iPad/.test(navigator.userAgent) ? "On iPhone, reminders work in wr1t3r on the Home Screen: Share, Add to Home Screen, then open it from there and try again." : "This browser can't show reminders.", 12000);
	}
	try {
		if ((await Notification.requestPermission()) !== "granted") return toast("Notifications are blocked for wr1t3r. Allow them in the browser's settings for this site, then try again.", 10000);
		const key = await api.pushKey();
		const reg = await navigator.serviceWorker.ready;
		let sub = await reg.pushManager.getSubscription();
		if (sub && !sameKey(sub.options?.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
		sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
		await api.pushSubscribe(sub.toJSON(), navigator.userAgentData?.platform || navigator.platform || "");
		remindersOff = false;
		storeRaw("wr1t3rRemindersSent", null);
		await uploadReminders();
		await api.pushTest();
		toast("Reminders are on for this device. A test notification is on its way.", 6000);
	} catch (e) {
		if (e.status === 501) remindersOff = true;
		toast("Couldn't turn on reminders: " + e.message, 12000);
	}
	markReminders();
}

// Asks for batch after batch (each its own Worker run, so each gets the full
// subrequest allowance) until the backup is up to date or a batch stops
// making progress. Whatever is left, the Worker's cron carries on with.
async function backupNow() {
	const note = toast("Backing up to Google Drive…", 600000);
	let total = 0, waits = 0;
	try {
		for (let round = 0; round < 500; round++) {
			const { files, last, folder, busy } = await api.backupNow();
			// The Worker's own batch (every minute while behind) is running: wait for it.
			if (busy) {
				if (++waits > 8) return toast("A backup batch is already running. The Worker carries on every minute until it's done.", 10000);
				note.set(`Backing up to Google Drive… ${total} files copied; waiting for a batch the Worker is running.`);
				await new Promise((r) => setTimeout(r, 15000));
				continue;
			}
			total += last?.copied || 0;
			if (last?.error) return toast(`Backup stopped after ${total} files: ${last.error}`, 15000);
			if (!last?.remaining) return toast(`Backup is up to date: ${files} files in "${folder}" in Google Drive.`, 10000);
			if (!last.copied) return toast(`Copied ${total} files to "${folder}" in Google Drive; the other ${last.remaining} go in the next runs.`, 10000);
			note.set(`Backing up to Google Drive… ${total} files copied, ${last.remaining} to go.`);
		}
		toast(`Copied ${total} files; the Worker carries on with the rest every minute.`, 10000);
	} catch (e) {
		toast(e.status === 404 ? "The Drive backup isn't set up on the Worker yet (see docs/features.md, Google Drive backup)." : "Couldn't back up: " + e.message, 12000);
	} finally {
		note.close();
	}
}

async function turnOffReminders() {
	try {
		const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
		if (!sub) return toast("Reminders weren't on for this device.");
		await api.pushUnsubscribe(sub.endpoint).catch(() => {});
		await sub.unsubscribe();
		toast("Reminders are off for this device.");
	} catch (e) {
		toast("Couldn't turn off reminders: " + e.message, 8000);
	}
	markReminders();
}

// "Record a voice memo": records, transcribes, and puts the transcript in the
// open note at the cursor, or in the Inbox when no note is open.
async function voiceMemo() {
	const path = editor.path && !editor.view.state.readOnly ? editor.path : null;
	const at = path ? editor.view.state.selection.main.head : 0;
	const when = stamp();
	let file;
	try { file = await recordVoice("Voice memo " + when.replace(":", ".")); }
	catch (e) { return toast("Couldn't record: " + (e.name === "NotAllowedError" ? "wr1t3r isn't allowed to use the microphone." : e.message), 8000); }
	if (!file) return;
	let md, note = null;
	try {
		md = await transcribeFile(file, api, (t) => { if (note) note.set(t); else note = toast(t, 10 * 60000); }, { heading: `## Voice memo ${when}` });
	} catch (e) {
		note?.close();
		return toast(`Couldn't transcribe the voice memo: ${e.message}`, 8000);
	}
	note?.close();
	if (path) return insertTranscript(path, at, md, "the voice memo");
	await captureToInbox({ text: md.replace(/^## /, "") });
}

// Quick capture: the Worker adds it to the Inbox (so it can't clash with a
// copy of the Inbox this device hasn't synced yet); offline it's added here
// and syncs later.
async function captureToInbox(item) {
	if (!captureEntry(item, "x")) return toast("Nothing to capture.");
	const inbox = ownFolder("inbox");
	// The Worker writes to its own CAPTURE_NOTE, so only when that's where the Inbox is.
	if (navigator.onLine && inbox === INBOX && !onDropbox) {
		try {
			await api.capture(item);
			toast("Sent to the Inbox.", 3000);
			scheduleSync(0);
			return;
		} catch (e) {
			if (e instanceof AuthError) return signOut(SIGNED_OUT);
		}
	}
	const entry = captureEntry(item, stamp());
	await change(inbox, (cur) => ({ base: null, ...cur, path: inbox, text: appendCapture(cur && !cur.deleted ? cur.text : null, entry), dirty: true, deleted: false }));
	renderTree();
	toast("Added to the Inbox.", 3000);
	scheduleSync();
}

function captureCommand() {
	const text = prompt("Capture to the Inbox:");
	if (text?.trim()) captureToInbox({ text });
}

// The phone's share sheet (manifest share_target) opens wr1t3r with
// ?share-title=&share-text=&share-url=.
// Read as the page loads, before opening a note can rewrite the address.
const shared = new URLSearchParams(location.search);
function captureFromShare() {
	if (![...shared.keys()].some((k) => k.startsWith("share-"))) return;
	if (location.search) history.replaceState(null, "", location.pathname + location.hash);
	captureToInbox({ title: shared.get("share-title") || "", text: shared.get("share-text") || "", url: shared.get("share-url") || "" });
}

// "Log food": the planner's Food panel from anywhere, for the open daily or
// health note's day, else today. It writes to that day's health note (made
// from the template if need be), as the planner's button does.
function logFood() {
	const view = editor.view;
	if (!view) return;
	const open = editor.path ? editor.path.replace(/ Health\.md$/i, ".md") : null;
	const paths = visible().map((n) => n.path);
	let daily = open && noteDay(open) ? open : null;
	if (!daily) {
		const tmpl = findTemplate(paths) || findTemplate(paths, "_templates/Daily Health.md");
		const root = tmpl ? tmpl.root : paths.some((p) => p.startsWith("content/")) ? "content/" : "";
		daily = root + dailyFolder(root) + isoDate(new Date()) + ".md";
	}
	const have = paths.find((p) => p.toLowerCase() === daily.toLowerCase());
	if (have) daily = have;
	const r = view.scrollDOM.getBoundingClientRect();
	const anchor = { getBoundingClientRect: () => ({ left: Math.max(8, r.left + r.width / 2 - 180), bottom: r.top + 8 }) };
	openFoodPanel(view, daily, have ? notes.get(have)?.text : "", anchor);
}

// "Insert board": a ```board block at the cursor, starting as a Grid of the
// note's folder with the properties its notes use most (src/baseconfig.js).
function insertBoard() {
	const view = editor.view, path = editor.path;
	if (!view || !path || view.state.readOnly) return;
	const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
	const texts = visible().filter((n) => n.path.startsWith(folder + "/") && !n.binary).slice(0, 200).map((n) => n.text);
	const body = starterBase(folder, texts).replace(/\n$/, "");
	const { state } = view, head = state.selection.main.head, line = state.doc.lineAt(head);
	const at = line.text.trim() ? line.to : line.from;
	const before = line.text.trim() ? "\n\n" : "";
	const text = `${before}\`\`\`board\n${body}\n\`\`\`\n`;
	// The cursor goes after the block, so it draws as a board straight away.
	view.dispatch({ changes: { from: at, to: at, insert: text }, selection: { anchor: at + text.length }, scrollIntoView: true });
	view.focus();
}

// "Insert mixtape player" (personal build): brandonj.ink's tape deck
// shortcode at the cursor, on its own line. The site plays YouTube, YouTube
// Music, SoundCloud, Vimeo, Plex and plain audio/video file links in it;
// the title and artist label a bare file.
function insertMixtape() {
	const view = editor.view;
	if (!view || !editor.path || view.state.readOnly) return toast("Open a note first.");
	const url = (prompt("Link to play (YouTube, SoundCloud, Vimeo, Plex, or an mp3/mp4 file):") || "").trim();
	if (!url) return;
	const title = (prompt("Title (optional):") || "").trim();
	const artist = title ? (prompt("Artist (optional):") || "").trim() : "";
	const q = (v) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
	const args = [url, ...(title ? [title] : []), ...(artist ? [artist] : [])].map(q).join(", ");
	const { state } = view, head = state.selection.main.head, line = state.doc.lineAt(head);
	const at = line.text.trim() ? line.to : line.from;
	const text = `${line.text.trim() ? "\n\n" : ""}{% mixtape ${args} %}\n`;
	view.dispatch({ changes: { from: at, to: at, insert: text }, selection: { anchor: at + text.length }, scrollIntoView: true, userEvent: "input" });
	view.focus();
}

// Every command, for the palette and the hotkeys. editor: runs on the open
// note's editor (and only while it has the cursor, from a hotkey).
function allCommands() {
	const view = editor.view;
	const app = [
		["Open a note", quickSwitcher, "quick switcher go to find"],
		["Run a command", commandPalette, "palette"],
		["New note", () => newNote(), "create"],
		["New folder", () => newFolder(), "create directory"],
		["New note from template", newFromTemplate, "templater"],
		...NEW_NOTE_KINDS.map((k) => [k.label, () => newKindNote(k), `create template ${k.template.toLowerCase()} ${k.keywords}`]),
		["New board file", () => newBase(), "create database table grid gallery kanban view bases base"],
		["Rename .base files to .board", convertBoards, "convert boards bases obsidian extension"],
		["Rename wr1t3r's _ folders to plain names", () => renameOldFolders(true), "underscore daily weekly uploads clippings compiled docs lists folders migrate move"],
		["Clean up properties", cleanUpProperties, "yaml frontmatter properties empty rename merge delete tidy vault"],
		["Insert template", insertFromTemplate, "templater", true],
		["Open today's daily note", () => openDaily(), "today journal daily"],
		["Log food", logFood, "eat meal nutrition calories health usda planner"],
		["Import foods into the Nutrition Database", importFoods, "csv spreadsheet foods nutrition database calories import cronometer"],
		["Add this recipe to the Nutrition Database", syncRecipe, "recipe ingredients nutrition database calories per serving sync"],
		["Import recipes from Tandoor", importTandoor, "tandoor recipes export zip import cookbook nutrition database"],
		["Export recipes for Tandoor", exportForTandoor, "tandoor recipes export zip move send cookbook"],
		["Add a food from a nutrition label photo", foodFromLabelPhoto, "photo picture camera nutrition facts label scan food database calories"],
		...(featureOn("daily") ? [["Mood, sleep, exercise and weight", moodTrends, "trends chart graph health stats tracker mood sleep exercise steps weight history"]] : []),
		["Neighbors: what the sites you follow posted", () => openNeighborsView(), "follow feed rss atom reader blogs sites neocities friends webring opml"],
		["Open the calendar", () => openCalendar(), "calendar month week planner stickers pencil plans agenda"],
		["Open this week's note", () => openWeekly(), "weekly planner week ahead plan agenda periodic"],
		["Reflect on this week", () => reflectWeek(null, weekOf(isoDate(new Date())).from), "weekly review reflect recover rest journal recap"],
		["Write this week's review", () => writeReview("week"), "weekly review journal recap"],
		["Write this month's review", () => writeReview("month"), "monthly review reflect journal recap"],
		["Write this year's review", () => writeReview("year"), "yearly annual review reflect journal recap year in review"],
		["Insert board", insertBoard, "grid gallery kanban list table view properties filter database base", true],
		["Insert list", insertList, "checklist shopping wishlist tasks todo crit list card", true],
		...(PERSONAL ? [["Insert mixtape player", insertMixtape, "mixtape tape deck cassette music audio video player embed shortcode youtube soundcloud vimeo plex mp3", true]] : []),
		["Add calendar events to the timeline", pullTimeline, "pull today's events daily agenda schedule"],
		["Import calendar file (.ics)", importIcs, "ics ical icalendar import calendar events outlook apple google school"],
		["Search notes", searchNotes, "find sidebar"],
		["Bookmark this note", () => toggleBookmark(), "star pin unbookmark", true],
		[editor.path && archivedNote({ path: editor.path, text: view.state.doc.toString() }) ? "Unarchive this note" : "Archive this note", toggleArchive, "archive hide remove from list restore unarchive", true],
		["Go home", goHome, "home start pinned tiles grid"],
		["Previous note in this folder", () => stepFolder(-1), "back prev page sibling chapter", true],
		["Next note in this folder", () => stepFolder(1), "forward page sibling chapter", true],
		["Pin this note to Home", () => pinItem(editor.path), "pin home tile", true],
		["Add a tile to Home", addTile, "pin home tile folder command link"],
		[editor.path && dailyIndex(editor.path) >= 0 ? "Unpin this note from daily notes" : "Pin this note to daily notes", () => (dailyIndex(editor.path) >= 0 ? unpinDaily(editor.path) : pinDaily(editor.path)), "pin daily note card today journal travel keep", true],
		["Pin a card to daily notes", () => addTile(dailyStore), "pin daily note card today folder command link"],
		["Rename this note", () => { if ($("path").offsetParent) $("path").focus(); else renameItem(editor.path); }, "move", true],
		["Delete this note", () => removeNote(editor.path), "remove", true],
		["Close this tab", () => closeTab(editor.path), "close", true],
		["Show reference pane", () => showRef(!ref.on), "split side", true],
		["Contents", () => showToc(!tocOpen()), "outline headings toc", true],
		["Toggle left sidebar", () => showLeft(leftShut()), "notes list panel collapse hide show"],
		["Toggle right sidebar", () => showRight(rightShut()), "calendar agenda contents panel collapse hide show"],
		["Toggle focus mode", () => toggleFocus(), "distraction free typewriter zen dim writing mode"],
		["Toggle page layout", () => togglePageView(), "page view print layout pages paper margins word processor"],
		["Track changes", () => toggleTracking(), "track changes revisions review suggest edits criticmarkup", true],
		["Accept all changes", () => reviewAll(true), "track changes review revisions", true],
		["Reject all changes", () => reviewAll(false), "track changes review revisions", true],
		["Next change", () => gotoChange(activeView(), 1), "track changes review", true],
		["New comment", () => addComment(activeView()), "track changes review comment note annotation", true],
		["Look up word", () => lookUpWord(activeView()), "dictionary define definition thesaurus synonym meaning", true],
		["Toggle Live Preview", toggleLivePreview, "markdown symbols hide"],
		["Toggle readable line length", toggleLineLength, "width wide full center column"],
		["Toggle spellcheck", () => toggleSetting("spell"), "spelling spell check dictionary"],
		["Toggle grammar check", () => toggleSetting("grammar"), "grammar style languagetool proofread"],
		["Check grammar in this note", () => checkGrammar(activeView()), "grammar style languagetool proofread", true],
		["Show grammar problem at cursor", () => { if (!grammarAtCursor(activeView())) toast("No grammar underline at the cursor.", 2500); }, "grammar fix suggestion", true],
		["Toggle smart punctuation", () => toggleSetting("smart"), "curly quotes em dash ellipsis autocorrect typography"],
		["Toggle auto-close brackets", () => toggleSetting("pairs"), "parentheses brackets braces pair match closing autoclose"],
		["Toggle formatting toolbar", () => toggleSetting("toolbar"), "buttons bold italic format bar"],
		["Sort checklists", () => sortOpenNote({ quiet: false }), "tasks done checked bottom order todo", true],
		["Make pictures and PDFs searchable", searchablePictures, "ocr scan text image photo pdf search read"],
		...(ocrOn() ? [["Stop reading new pictures and PDFs", () => { setOcrOn(false); toast("New pictures and PDFs won't be read. Ones already read stay searchable."); }, "ocr off"]] : []),
		...(conflictOf(editor.path) ? [["Settle this conflict copy", () => settleConflict(editor.path), "conflict copy duplicate merge compare sync keep both", true]] : []),
		["Version history", showHistory, "versions snapshots restore undo earlier backup recover diff compare", true],
		["Export, print or share this note", () => exportNote(editor.path), "print pdf word docx html download save share copy send apple notes clipboard", true],
		["Export as website", () => exportWebsite(), "publish site web neocities github pages html zip blog garden static share"],
		["Publish to Neocities", () => exportWebsite({ now: "neocities" }), "website site web upload send update"],
		["Add this note to my website", () => setPublished(editor.path, true), "publish website site web share public", true],
		["Remove this note from my website", () => setPublished(editor.path, false), "unpublish website site web private hide", true],
		["Settings", () => openSettings($("settings").hidden), "preferences theme gear"],
		...NOTEBOOKS.map((nb) => [`Switch to the ${nb.label} notebook`, () => setNotebook(nb.id), `notebooks tabs workspace ${nb.label.toLowerCase()}`]),
		["Use the classic layout", () => setLayout("classic"), "notebooks tabs layout off revert"],
		["Use notebook tabs", () => setLayout("notebooks"), "notebooks tabs layout workspace"],
		["Getting started", openGuide, "help guide welcome tips how to tutorial manual"],
		...[...document.querySelectorAll("#setTabs [data-tab]")].map((b) => ["Settings: " + b.textContent, () => openSettings(true, b.dataset.tab), "preferences options"]),
		["Change hotkeys", editHotkeys, "keyboard shortcuts keys bindings"],
		["New project", newProject, "longform writing short story novel book essay research paper mla apa chicago script screenplay tv television comic folder start"],
		["Open storyboard", () => pickFolder("corkboard"), "corkboard scrivener index cards folder board order"],
		["Open outliner", () => pickFolder("outliner"), "scrivener outline table folder order"],
		["Open draft", () => pickFolder("scrivenings"), "scrivenings scrivener one document whole folder read draft"],
		["Import Obsidian vault", importObsidian, "obsidian vault import folder zip markdown notes move switch bring over"],
		["Import from Notion", importNotion, "notion export zip markdown csv database pages import move switch bring over"],
		["Import WordPress export", importWordPress, "wordpress blog posts pages wxr xml export import move switch bring over"],
		["Import Evernote notebooks (.enex)", importEvernote, "evernote enex notebook export import move switch bring over"],
		["Import Scrivener project", importScrivener, "scrivener scriv scrivx project novel manuscript binder rtf import move switch bring over"],
		["Import Day One journal", importDayOne, "day one dayone journal diary entries json export import move switch bring over"],
		["Import StoryGraph library", importStoryGraph, "storygraph csv export books reading goodreads import"],
		["Fill book details from Reader", fillFromReader, "reader library record summary blurb pages appeal genres subjects tbr owned books new logs import"],
		["Pull notes from Reader", pullReaderNotes, "reader highlights bookmarks audiobook ebook notes sync fetch book logs import"],
		["Pull Reader notes for this book", pullReaderNotesHere, "reader highlights bookmarks audiobook ebook notes sync fetch this book log", true],
		["Import notes from Reader", importReaderNotes, "reader highlights bookmarks audiobook ebook notes export zip book logs import"],
		["Fill book genres from subjects", fillBookGenres, "genre genres subjects books open library tags book logs"],
		["Fix HTML codes in media logs", fixMediaEntities, "html entities amp 39 apostrophe ampersand titles authors apple books cleanup media logs rename"],
		["Fill book appeal terms", fillBookAppeal, "appeal pacing pace tone mood writing style characters storyline vibes readers advisory novelist book logs backfill"],
		["Update log ratings and formats", updateRatingsAndFormats, "rating ratings stars star format audiobook comic book logs convert numbers"],
		["Open stats", () => pickFolder("stats"), "charts graphs reading year review books read storygraph goodreads ratings genres"],
		["Choose a cover for this log", chooseLogCover, "cover image poster album art change picture log book movie music game anime podcast"],
		["Fill missing music covers", fillMusicCovers, "album art cover music logs musicbrainz itunes backfill"],
		["Compile a folder", () => pickFolder("compile"), "scrivener export pdf word docx html markdown book manuscript print"],
		["Upload files", () => $("upload-input").click(), "import docx pdf"],
		["Transcribe a video or audio file", transcribeIntoNote, "transcript speech text speakers video audio mp4 mov podcast interview", true],
		["Turn on reminders on this device", turnOnReminders, "notifications push alerts remind alarm phone"],
		["Turn off reminders on this device", turnOffReminders, "notifications push alerts remind stop mute"],
		["Back up to Google Drive now", backupNow, "backup drive google copy save safety"],
		["Capture to the Inbox", captureCommand, "quick capture inbox jot idea note share"],
		["Record a voice memo", voiceMemo, "voice memo record microphone dictate audio speech transcribe"],
		["Clip a web page", () => clipPage(prompt("Web page to clip:") || ""), "save article"],
		// Lookups with no blank kind of their own (comics).
		...mediaKinds.filter((k) => k.ready && MEDIA_COMMANDS[k.kind] && !NEW_NOTE_KINDS.some((n) => n.media === k.kind)).map((k) => [`New ${MEDIA_COMMANDS[k.kind]} log`, () => newMediaNote(k), "create media lookup " + k.label.toLowerCase()]),
		["Sync now", () => runSync(), "save"],
		["Start or pause the focus timer", () => toggleTimer(), "pomodoro"],
		["Find in note", () => { view.focus(); openSearchPanel(view); }, "search replace", true],
		// One per template, so each can have its own hotkey.
		...vaultTemplates().map((t) => [`Insert template: ${t.name}`, () => insertTemplateAt(t), "templater " + t.name.toLowerCase(), true]),
	].filter(([label]) => featureOn(commandArea(label)) && !(onDropbox && NEEDS_WORKER.has(label))).map(([label, run, keywords, needsNote]) => ({ label, run, keywords, needsNote: !!needsNote }));
	const edits = [
		...COMMANDS.map((c) => ({ label: c.label, keywords: c.keywords, table: !!c.table, run: EDIT_ACTIONS[c.label] || ((v) => runCommand(v, c)) })),
		{ label: "Indent", keywords: "tab nest", run: EDIT_ACTIONS.Indent },
		{ label: "Outdent", keywords: "unindent dedent", run: EDIT_ACTIONS.Outdent },
		{ label: "Delete line", keywords: "remove cut line erase", run: EDIT_ACTIONS["Delete line"] },
	].map((c) => ({ ...c, editor: true, needsNote: true }));
	return [...app, ...edits];
}

// Commands that go through the Worker, so a Dropbox build has nothing to run.
const NEEDS_WORKER = new Set(["Transcribe a video or audio file", "Back up to Google Drive now", "Record a voice memo", "Clip a web page", "Turn off reminders on this device"]);

// Ctrl/Cmd+P: every command that can run now, with its hotkey.
function commandPalette() {
	const view = activeView();
	const has = !!editor.path, section = view !== editor.view;
	const items = allCommands()
		.filter((c) => (!c.needsNote || has || (section && c.editor)) && (!c.editor || !view.state.readOnly) && (!c.table || inTable(view.state)))
		.map((c) => ({
			label: c.label, keywords: c.keywords,
			detail: showKey(keys.byLabel[c.label], MAC) || (c.editor ? "insert" : undefined),
			run: c.editor ? () => { view.focus(); c.run(view); } : () => runLogged(c.label, c.run),
		}));
	openPalette({ placeholder: "Run a command…", items });
}

// Runs the command whose hotkey was pressed. Editing commands only act on the
// open note's text while it has the cursor.
function onHotkey(e) {
	if (capturing || e.defaultPrevented || e.isComposing) return;
	const name = keyName(e, MAC);
	if (!usableKey(name)) return;
	const label = keys.byKey.get(name) || (MAC && keys.byKey.get(macAlias(name)));
	const c = label && allCommands().find((x) => x.label === label);
	if (!c) return;
	const view = activeView();
	if (c.needsNote && !editor.path && !(c.editor && view !== editor.view)) return;
	// A note just opened from the list has the cursor but not the focus: an
	// editing key still goes to it rather than doing nothing.
	const idle = !document.activeElement || document.activeElement === document.body;
	if (c.editor && idle && editor.path && !view.state.readOnly) view.focus();
	if (c.editor && (document.activeElement !== view.contentDOM || (c.table && !inTable(view.state)))) return;
	e.preventDefault();
	e.stopPropagation();
	c.editor ? c.run(view) : runLogged(c.label, c.run);
}

// Settings > Hotkeys: pick a command, then press its new keys.
function editHotkeys() {
	openSettings(false);
	const items = allCommands().map((c) => ({
		label: c.label, keywords: c.keywords,
		detail: showKey(keys.byLabel[c.label], MAC) || "—",
		run: () => captureHotkey(c.label),
	}));
	openPalette({ placeholder: "Change a hotkey…", items });
}

function saveHotkeys(changes) {
	keyChanges = changes;
	keys = bindings(changes);
	writeJSON(HOTKEYS_KEY, changes);
	if (!$("settings").hidden) renderHotkeyTab();
}

function captureHotkey(label) {
	const back = document.activeElement;
	const wrap = document.createElement("div");
	wrap.className = "palette";
	wrap.setAttribute("role", "dialog");
	wrap.setAttribute("aria-label", `New hotkey for ${label}`);
	const box = document.createElement("div");
	box.className = "palette-box hotkey-box";
	const title = document.createElement("p");
	title.className = "hotkey-title";
	title.textContent = `Press the new keys for “${label}”`;
	const now = document.createElement("p");
	now.className = "hotkey-now";
	const current = keys.byLabel[label];
	now.textContent = current ? `Now: ${showKey(current, MAC)}` : "No hotkey yet";
	const row = document.createElement("div");
	row.className = "hotkey-actions";
	const button = (text, fn) => {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = text;
		b.addEventListener("click", fn);
		row.append(b);
		return b;
	};
	const done = (changes, note) => {
		window.removeEventListener("keydown", onKey, true);
		capturing = false;
		wrap.remove();
		if (changes) saveHotkeys(changes);
		if (note) toast(note);
		back?.focus?.();
		// Back to where the change started: the Hotkeys tab or the palette list.
		if ($("settings").hidden) editHotkeys();
	};
	const set = (key) => {
		const had = key && keys.byKey.get(key);
		const lost = had && had !== label ? ` It was on “${had}”, which now has none.` : "";
		const changes = rebind(keyChanges, label, key);
		const shown = bindings(changes).byLabel[label];
		done(changes, shown ? `“${label}” is now ${showKey(shown, MAC)}.${lost}` : `“${label}” has no hotkey now.`);
	};
	if (current) button("Remove", () => set(""));
	if ((DEFAULT_KEYS[label] || "") !== (current || "")) button(DEFAULT_KEYS[label] ? `Reset to ${showKey(DEFAULT_KEYS[label], MAC)}` : "Reset", () => set(null));
	button("Cancel", () => done(null));
	const onKey = (e) => {
		if (e.key === "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); return done(null); }
		if (e.key === "Tab" || e.key === "Enter" || e.key === " ") return; // move between and press the buttons
		const name = keyName(e, MAC);
		if (!name) return;
		e.preventDefault();
		e.stopPropagation();
		if (!usableKey(name)) {
			now.textContent = `${showKey(name, MAC)} would get in the way of typing. Hold ${MAC ? "⌘, ⌃ or ⌥" : "Ctrl or Alt"} too.`;
			return;
		}
		set(name);
	};
	box.append(title, now, row);
	wrap.append(box);
	wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) { e.preventDefault(); done(null); } });
	document.body.append(wrap);
	capturing = true;
	window.addEventListener("keydown", onKey, true);
	row.lastElementChild.focus();
}

// ---- reference pane ------------------------------------------------------------

// Another note, read-only, beside the one being edited (wide screens). Links in
// it open in the pane; Edit swaps it into the editor.
const REF_KEY = "wr1t3r-ref";
let reader = null;
let ref = readJSON(REF_KEY, { on: false, path: null });
const saveRef = () => writeJSON(REF_KEY, ref);

function showRef(on, path = ref.path) {
	if (on && (!path || !isOpenable(path))) path = [...tabs].reverse().find((p) => p !== editor.path && isOpenable(p)) || editor.path;
	// A pane opened afresh sits on the right; Edit swaps sides (editInPlace).
	ref = { on: !!on && !!path, path: path || ref.path, left: !!on && !!ref.on && !!ref.left };
	saveRef();
	layoutRef();
	$("ref").hidden = !ref.on;
	$("refBtn").setAttribute("aria-expanded", String(ref.on));
	if (ref.on) {
		reader ??= editor.reader($("refView"), followRefLink);
		reader.show(notes.get(ref.path));
	}
	renderRefPick();
}

// Edit: the pane's note becomes editable where it is. The editor and the pane
// trade sides (and sizes), so each note stays put on the screen, scrolled
// where it was; the note you were editing shows in the pane.
function editInPlace() {
	const was = editor.path, p = ref.path;
	if (!p || p === was) return;
	const topOf = (v) => v.lineBlockAtHeight(Math.max(0, v.scrollDOM.scrollTop)).from;
	const refTop = reader ? topOf(reader.view) : 0, edTop = was ? topOf(editor.view) : 0;
	ref.left = !ref.left;
	openNote(p);
	if (was) showRef(true, was);
	else layoutRef();
	const at = (v, pos) => v.dispatch({ effects: EditorView.scrollIntoView(Math.min(pos, v.state.doc.length), { y: "start" }) });
	at(editor.view, refTop);
	if (was && reader) requestAnimationFrame(() => at(reader.view, edTop));
	editor.view.focus();
}

function layoutRef() {
	$("panes").classList.toggle("ref-left", ref.on && !!ref.left);
}

function renderRefPick() {
	if (!ref.on) return;
	const pick = $("refPick");
	const list = [...new Set([ref.path, ...tabs])].filter(isOpenable);
	pick.replaceChildren(...list.map((p) => Object.assign(document.createElement("option"), { value: p, textContent: name(p), selected: p === ref.path })));
}

function followRefLink(link) {
	if (link.url || link.tag) return followLink(link);
	const path = resolveNote(link, ref.path, visible().map((n) => n.path));
	if (!path) return toast(`There's no note at “${link.note}”.`);
	if (path !== ref.path) showRef(true, path);
	const { state } = reader.view;
	const at = link.heading.startsWith("^") ? blockFor(state, link.heading) : headingFor(toc.headings(state), link.heading)?.from;
	if (at != null) reader.view.dispatch({ effects: EditorView.scrollIntoView(at, { y: "start", yMargin: 24 }) });
}

// The pane keeps up with edits and syncs (after a pause).
let refTimer;
function refTouched() {
	if (!ref.on || !reader) return;
	clearTimeout(refTimer);
	refTimer = setTimeout(() => {
		if (!isOpenable(ref.path)) return showRef(false);
		reader.show(notes.get(ref.path));
		reader.refresh();
	}, 400);
}

// The empty screen's quote of the day. Checked again whenever wr1t3r comes back
// into view, so a tab left open overnight shows the new day's quote.
// Today's writing prompt; a tap starts a note titled with it, the arrow shows another.
let promptStep = 0;
function renderPrompt() {
	$("writingPrompt").textContent = promptFor(new Date(), promptStep);
}

// A prompt as a note name: without the characters Obsidian won't allow in one.
function promptFileName(text) {
	const n = text.replace(/[*"\\/<>:|?#^\[\]]/g, "").replace(/\s+/g, " ").trim();
	return (n.length > 80 ? n.slice(0, 80).replace(/\s+\S*$/, "") : n) || "Untitled";
}

// A journal entry for a prompt: in journals/prompts/, titled "Journal Prompt:
// <the prompt>", with the rest of the frontmatter from _templates/Journal.md,
// filled in the way Templater would. Without that template, the usual new-note
// properties. File names can't hold a colon (Windows), so the file is
// "Journal Prompt - <the prompt>.md".
const JOURNAL_TEMPLATE = "_templates/journal.md";
const PROMPT_FOLDER = "journals/prompts/";
const PROMPT_PREFIX = "Journal Prompt";
function newPromptNote(question) {
	const paths = visible().map((n) => n.path);
	const tmpl = findTemplate(paths, JOURNAL_TEMPLATE);
	const folder = (tmpl ? tmpl.root : commonFolder(visible())) + PROMPT_FOLDER;
	const title = `${PROMPT_PREFIX}: ${question.replaceAll('"', "'")}`;
	newNote(folder + `${PROMPT_PREFIX} - ${promptFileName(question)}` + ".md", () => {
		const date = new Date();
		if (!tmpl) return newNoteFrontmatter(title, date.toLocaleDateString("en-CA"));
		return renderTemplate(notes.get(tmpl.path).text, { title, date }).text;
	});
}

function renderQuote() {
	const q = quoteFor();
	$("quoteText").textContent = q.text.replaceAll(" / ", "\n");
	const by = $("quoteBy");
	const cite = document.createElement("cite");
	cite.textContent = q.work;
	by.replaceChildren("— " + q.author + ", ", cite);
	renderPrompt();
}

function renderTitle() {
	const base = editor.path ? name(editor.path) + " · wr1t3r" : folderTab ? tabName(folderTab) + " · wr1t3r" : "wr1t3r";
	document.title = timer.running ? `${pomo.format(pomo.remaining(timer, Date.now()))} · ${base}` : base;
}

// Setting a log's shelf to "Finished" in the editor dates it (finished:),
// once the typing stops, so "Read" on the way to "Reading" doesn't.
const finishWatch = new Map(); // path -> { before, timer }
function watchFinished(path, before) {
	const w = finishWatch.get(path) || { before };
	clearTimeout(w.timer);
	w.timer = setTimeout(() => {
		finishWatch.delete(path);
		if (path !== editor.path || editor.view.state.readOnly) return;
		const now = editor.view.state.doc.toString();
		const out = stampFinished(w.before, now, isoDate(new Date()));
		if (out != null && out !== now) editor.view.dispatch({ changes: diffChange(now, out), userEvent: "input.finished" });
	}, 1500);
	finishWatch.set(path, w);
}

function onEdit(path, text) {
	const note = notes.get(path);
	if (!note || note.binary) return;
	const wasDirty = note.dirty;
	typed = true;
	noteWords(path, note.text, text);
	notes.set(path, { ...note, text, dirty: true });
	change(path, (cur) => (cur ? { ...cur, text, dirty: true, deleted: false } : { path, text, base: null, dirty: true, deleted: false }));
	if (/^---/.test(text)) watchFinished(path, note.text);
	if (path === editor.path && (/^---/.test(text) || /^---/.test(note.text || ""))) refreshPublish();
	if (!wasDirty) { renderStatus(); renderTree(); }
	if (path === ref.path) refTouched();
	scheduleSync();
	scheduleLocalPass(3000);
}

function currentFolder() {
	const p = editor.path;
	return p && p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "";
}

function taken(path) {
	const lower = path.toLowerCase();
	for (const n of notes.values()) if (!n.deleted && n.path.toLowerCase() === lower) return true;
	return false;
}

// Moves notes (pairs of { from, to }) and points links to them at their new
// places: folder binders always, other notes' links when ask is true, or
// when the person says so if ask is null. -> the from -> to Map.
async function relocate(pairs, paths, ask) {
	const textOf = (p) => (p === editor.path ? editor.text() : notes.get(p)?.binary ? null : notes.get(p)?.text);
	const edits = moveLinkEdits(pairs, paths, textOf);
	const moved = new Set(pairs.map((p) => p.to));
	// Folder binders (their order) always follow; other notes' links are asked about.
	const binders = edits.filter((e) => !moved.has(e.path) && isBinder(e.path));
	const others = edits.filter((e) => !moved.has(e.path) && !isBinder(e.path));
	const n = others.reduce((a, e) => a + e.count, 0);
	const update = others.length && (ask ?? confirm(`Update ${n} link${n === 1 ? "" : "s"} in ${others.length} other note${others.length === 1 ? "" : "s"} to point at the new place?`));
	for (const e of binders) {
		await change(e.path, (cur) => (cur ? { ...cur, text: e.text, dirty: true } : cur));
		editor.forget(e.path);
	}
	if (update) {
		for (const e of others) {
			await change(e.path, (cur) => (cur ? { ...cur, text: e.text, dirty: true } : cur));
			editor.forget(e.path);
		}
	}
	const own = new Map(edits.filter((e) => moved.has(e.path)).map((e) => [e.path, e.text]));
	for (const { from, to } of pairs) {
		const note = notes.get(from);
		const body = note.binary ? { bytes: note.bytes, binary: true } : { text: own.get(to) ?? textOf(from) };
		await change(to, (cur) => ({ path: to, ...body, base: cur?.base ?? null, dirty: true, deleted: false }));
		await change(from, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
		await versions.move(from, to);
		editor.forget(from);
	}
	const map = new Map(pairs.map((p) => [p.from, p.to]));
	const moveTo = (p) => map.get(p) ?? p;
	tabs = tabs.map(moveTo);
	saveTabs();
	bookmarks = bookmarks.map(moveTo);
	writeJSON(BOOKMARKS_KEY, bookmarks);
	if (ref.path && map.has(ref.path)) { ref.path = map.get(ref.path); saveRef(); }
	return map;
}

// Renames every .base board (Obsidian's name for them) to .board, after
// asking, and points links, embeds and Home pins at the new names.
async function convertBoards() {
	const paths = visible().map((n) => n.path);
	const pairs = paths.filter((p) => /\.base$/i.test(p)).map((from) => ({ from, to: from.replace(/\.base$/i, BOARD_EXT) }));
	if (!pairs.length) return toast("There are no .base files to rename.");
	const taken = new Set(paths.map((p) => p.toLowerCase()));
	const clash = pairs.find((p) => taken.has(p.to.toLowerCase()));
	if (clash) return toast(`There's already a board at “${clash.to}”.`);
	if (!confirm(`Rename ${pairs.length} .base file${pairs.length === 1 ? "" : "s"} to ${BOARD_EXT}? Links and Home pins to them follow.`)) return;
	const was = editor.path;
	const map = await relocate(pairs, paths, true);
	await followPins(map, paths);
	if (was && map.has(was)) openNote(map.get(was), { tab: false });
	else renderTabs();
	renderTree();
	renderStatus();
	scheduleSync(0);
	toast(`Renamed ${pairs.length} board${pairs.length === 1 ? "" : "s"} to ${BOARD_EXT}.`);
}

// Notebooks from before publish: true alone decided what's on the website
// keep wr1t3r's folders as "_daily/", "_docs/" and so on, or "Daily/",
// "Lists/"..., and older ones still have clippings in a top-level
// "clippings/" (src/build.js). Offered once on each device after a sync, and in
// the palette: they move to "daily/", "docs/"..., links, pins and icons
// following, as a rename does. A change of case only where notes sync to a
// place that tells "Daily" from "daily" (GitHub, not Dropbox or Drive, and no
// folder on this computer), or the move could delete what it moves.
const FOLDERS_OFFERED = "wr1t3r-plain-folders-offered-3"; // -3: clippings moved under docs/
const caseSafe = () => !onDropbox && !localFolder;
function offerFolderRename() {
	if (readRaw(FOLDERS_OFFERED) || !oldOwnFolders(visible().map((n) => n.path), commonFolder(visible()), caseSafe()).length) return;
	storeRaw(FOLDERS_OFFERED, "1");
	setTimeout(renameOldFolders, 0); // once this sync is done
}

async function renameOldFolders(fromPalette = false) {
	const root = commonFolder(visible());
	const old = oldOwnFolders(visible().map((n) => n.path), root, caseSafe());
	if (!old.length) return fromPalette && toast("wr1t3r's folders already have plain names.");
	const list = old.map((o) => `${o.from.slice(root.length, -1)} → ${o.name}`).join("\n");
	if (!confirm(`Rename or move wr1t3r's folders?\n\n${list}\n\nLinks and Home pins to the notes in them follow. Do this on one device; the others get it when they sync.`)) return;
	const s = appSettings();
	const folders = { ...s.folders };
	for (const o of old) {
		// "docs/clippings" goes into docs/ as "clippings".
		const cut = o.name.lastIndexOf("/") + 1;
		const map = await moveItem(o.from, root + o.name.slice(0, cut), o.name.slice(cut));
		if (!map) continue;
		// A folder setting that named the old folder follows it.
		for (const [id, f] of Object.entries(folders)) if (f === o.from.slice(root.length)) folders[id] = o.name + "/";
	}
	if (Object.entries(folders).some(([id, f]) => f !== s.folders[id])) await saveSettings({ ...appSettings(), folders });
}

function normalise(input) {
	let p = input.trim().replace(/^\/+/, "");
	if (!/\.(md|board|base)$/i.test(p)) p += ".md";
	return p;
}

// A new board starts as Obsidian starts a base: a table of every note.
const NEW_BASE = "views:\n  - type: table\n    name: Table\n";

async function newNote(suggestion = currentFolder() + "Untitled.md", makeText = null) {
	const input = prompt("New note (folders with /):", suggestion);
	if (input == null) return;
	const path = normalise(input);
	if (!isNotePath(path)) return toast("That isn't a usable note name.");
	if (taken(path)) return openNote([...notes.keys()].find((p) => p.toLowerCase() === path.toLowerCase() && !notes.get(p).deleted));
	// A tombstone of a deleted note with this name keeps its base, so the new
	// note replaces it in the vault.
	// New notes start with the Note template's properties, including today's
	// date, so they're ready to publish (startsBlank's aren't).
	const text = makeText ? makeText(path) : isBoardPath(path) ? NEW_BASE : startsBlank(path) ? "" : withTitleHeading(newNoteFrontmatter(name(path), new Date().toLocaleDateString("en-CA")), name(path));
	await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	openNote(path);
	// Focus goes back to the New button once the name prompt closes; take it
	// back so typing lands in the note (a space would press New again).
	requestAnimationFrame(() => editor.view.focus());
	scheduleSync();
}

// A new, empty folder: in parent (a folder path), or by default where the open
// note is. The vault holds files, not folders, so the folder is made with its
// _Binder.md (hidden in the notes list), which keeps it on every device.
async function newFolder(parent = null) {
	const base = commonFolder(visible());
	const start = parent ?? currentFolder();
	const from = start.startsWith(base) ? start.slice(base.length) : "";
	const input = prompt("New folder (subfolders with /):", from);
	if (input == null || !input.trim() || input.trim().replace(/\/+$/, "") === from.replace(/\/+$/, "")) return;
	const folder = newFolderPath(base, input);
	if (!folder) return toast("That isn't a usable folder name.");
	const lower = folder.toLowerCase();
	const there = [...notes.values()].some((n) => !n.deleted && n.path.toLowerCase().startsWith(lower));
	const path = binderPath(folder);
	if (!there) await change(path, (cur) => ({ path, text: emptyBinder(), base: cur?.base ?? null, dirty: true, deleted: false }));
	for (let i = folder.indexOf("/"); i >= 0; i = folder.indexOf("/", i + 1)) openFolders.add(folder.slice(0, i + 1));
	writeJSON(OPEN_KEY, [...openFolders]);
	renderTree();
	document.querySelector(`#tree summary[data-item="${CSS.escape(folder)}"]`)?.scrollIntoView?.({ block: "nearest" });
	toast(there ? `There's already a folder called “${itemLabel(folder)}”.` : `Made the folder “${itemLabel(folder)}”.`);
	if (!there) scheduleSync();
}

// The Properties cleanup panel (src/propcleanview.js): every note with
// properties but templates and wr1t3r's own files. Its batch writes skip the
// per-note redraw; done() redraws and syncs once.
function cleanUpProperties() {
	openPropertyCleanup({
		notes: () => Object.fromEntries(visible()
			.filter((n) => !n.binary && /\.md$/i.test(n.path) && !/(^|\/)_templates\//i.test(n.path) && !isAppFile(n.path))
			.map((n) => [n.path, n.path === editor.path ? editor.view.state.doc.toString() : n.text])),
		async write(path, fn) {
			const note = notes.get(path);
			if (!note || note.deleted || note.binary) return;
			if (path === editor.path) {
				const before = editor.view.state.doc.toString(), after = fn(before);
				if (after !== before) editor.view.dispatch({ changes: diffChange(before, after), userEvent: "input.properties" });
				return;
			}
			const after = fn(note.text);
			if (after === note.text) return;
			await change(path, (cur) => (cur ? { ...cur, text: after, dirty: true } : cur));
			editor.forget(path);
		},
		done() { renderStatus(); renderTree(); scheduleSync(); },
		open: (path) => openNote(path),
		toast: (text) => toast(text),
	});
}

// A note of one kind (src/newnotes.js): asks for its title, fills in the kind's
// template the way Templater would, and saves it in the kind's folder (numbered
// if the name's taken). The sidebar's folders are left as they are.
// A log kind with a lookup searches first; "Start blank" there (or no
// lookup, or no connection) makes it from the template.
async function newKindNote(kind, { blank = false } = {}) {
	const lookup = !blank && kind.media && navigator.onLine && mediaKinds.find((k) => k.kind === kind.media && k.ready);
	if (lookup) return newMediaNote(lookup, kind);
	const paths = visible().map((n) => n.path);
	const tmpl = templateFor(`_templates/${kind.template}.md`);
	if (!tmpl) return toast(`There's no _templates/${kind.template}.md in the vault.`);
	const title = prompt(`${kind.label.replace(/^New /, "")}: title`)?.trim();
	if (!title) return;
	const folder = kindFolder(kind, tmpl.root, mediaKinds);
	const path = freeNotePath(folder, noteFileName(title), paths);
	const text = withTitleHeading(renderTemplate(tmpl.text, { title: title.replaceAll('"', "'"), date: new Date() }).text, title);
	await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	openNote(path);
	requestAnimationFrame(() => editor.view.focus());
	scheduleSync();
}

// "New base": pick the folder it shows (the palette's first row is every
// note), then its name; it's saved in that folder as "<Folder>.board" unless
// renamed, and opens in its Grid.
function newBase(folder = null) {
	if (folder != null) return nameBase(folder);
	const list = visible(), home = commonFolder(list);
	const folders = new Set();
	for (const n of list) {
		const parts = n.path.split("/").slice(0, -1);
		for (let i = 1; i <= parts.length; i++) folders.add(parts.slice(0, i).join("/") + "/");
	}
	const here = currentFolder();
	const all = [...folders].filter((f) => f.startsWith(home) && f !== home)
		.sort((a, b) => (b === here) - (a === here) || a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
	openPalette({
		placeholder: "Which notes should the board show?",
		items: [
			{ label: "Every note", detail: "vault", keywords: "all whole", run: () => nameBase("") },
			...all.map((f) => ({ label: folderLabel(f), detail: "folder", run: () => nameBase(f) })),
		],
	});
}

async function nameBase(folder) {
	const home = folder || commonFolder(visible());
	const input = prompt("New board (folders with /):", home + (folder ? itemLabel(folder) : "Untitled") + BOARD_EXT);
	if (input == null) return;
	let path = input.trim().replace(/^\/+/, "");
	if (!isBoardPath(path)) path += BOARD_EXT;
	if (!isNotePath(path)) return toast("That isn't a usable name.");
	if (taken(path)) return openNote([...notes.keys()].find((p) => p.toLowerCase() === path.toLowerCase() && !notes.get(p).deleted));
	const text = starterBase(folder, visible().filter((n) => n.path.startsWith(folder) && /\.md$/i.test(n.path) && !n.binary).map((n) => n.text));
	await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	openNote(path);
	scheduleSync();
}

// New project (src/projects.js): pick what it is, name it, and its folder
// opens on the storyboard with starter notes from the writing templates.
function newProject() {
	const pick = (kind) => {
		if (!kind.variants) return nameProject(kind, null);
		openPalette({
			placeholder: kind.label + ": which kind?",
			items: kind.variants.map((v) => ({ label: v.label, detail: v.detail, run: () => nameProject(kind, v) })),
		});
	};
	openPalette({
		placeholder: "New project: what are you writing?",
		items: PROJECT_KINDS.map((k) => ({ label: k.label, detail: k.detail, keywords: (k.variants || []).map((v) => v.label).join(" "), run: () => pick(k) })),
	});
}

async function nameProject(kind, variant) {
	const input = prompt(`Title of the ${(variant || kind).noun}:`, "Untitled");
	if (input == null) return;
	const title = input.trim().replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").replace(/^\.+/, "").trim();
	if (!title) return toast("That isn't a usable title.");
	const list = visible();
	const folder = commonFolder(list) + title + "/";
	if (list.some((n) => n.path.toLowerCase().startsWith(folder.toLowerCase()))) return toast(`There's already a folder called “${title}”.`);
	const template = (tmpl, noteTitle) => {
		const t = templateFor("_templates/" + tmpl + ".md");
		return t ? renderTemplate(t.text, { title: noteTitle, date: new Date() }).text : null;
	};
	const files = projectFiles({ kind: kind.id, variant: variant?.id, title, folder, template, paths: list.map((n) => n.path) });
	for (const f of files) await change(f.path, (cur) => ({ path: f.path, text: f.text, base: cur?.base ?? null, dirty: true, deleted: false }));
	for (let i = folder.indexOf("/"); i >= 0; i = folder.indexOf("/", i + 1)) openFolders.add(folder.slice(0, i + 1));
	writeJSON(OPEN_KEY, [...openFolders]);
	renderTree();
	openFolderView(folder, "corkboard");
	scheduleSync();
	toast(`Made “${title}”: ${files.length - 1} notes. Notes in its Notes folder stay out of Compile.`);
}

// Today's note in daily/, from _templates/Daily.md (and its companion notes,
// like "<date> Health"), or the existing one. Made the way Obsidian would, so
// both apps produce the same file.
// A template: the notebook's own (findTemplate), else wr1t3r's built-in one
// (src/builtintemplates.js) in the notes' folder. { path, root, text } or null.
function templateFor(name = "_templates/daily.md") {
	const t = findTemplate(visible().map((n) => n.path), name);
	if (t) return { ...t, text: notes.get(t.path).text };
	const text = builtinTemplate(name);
	return text == null ? null : { path: null, root: commonFolder(visible()), text };
}

async function openDaily({ quiet = true, date = new Date() } = {}) {
	const paths = visible().map((n) => n.path);
	const tmpl = templateFor();
	if (!tmpl) return toast("There's no _templates/Daily.md in the vault.");
	const title = isoDate(date);
	const folder = tmpl.root + dailyFolder(tmpl.root);
	const path = folder + title + ".md";
	const existing = paths.find((p) => p.toLowerCase() === path.toLowerCase());
	if (existing) {
		// Made earlier, here or by Obsidian: still bring in new events.
		openNote(existing);
		return fillTimeline(existing, { quiet });
	}
	const { text, companion } = renderTemplate(tmpl.text, { title, date });
	for (const c of companion) {
		const cPath = folder + c.name + ".md";
		const t = templateFor(c.template.replace(/\.md$/i, "") + ".md");
		if (taken(cPath) || !t) continue;
		const ct = renderTemplate(t.text, { title: c.name, date }).text;
		await change(cPath, (cur) => ({ path: cPath, text: ct, base: cur?.base ?? null, dirty: true, deleted: false }));
	}
	await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	openNote(path);
	scheduleSync();
	await fillTimeline(path, { quiet });
}

// ---- The weekly note (src/weekly.js, src/weekview.js) -----------------------
// "2026-W42.md" in weekly/ beside daily/, made the first time it's opened.
async function openWeekly(day = isoDate(new Date())) {
	const tmpl = templateFor();
	const root = tmpl?.root ?? commonFolder(visible());
	const path = weeklyPath(root, day, weeklyFolder(root));
	const have = visible().find((n) => n.path.toLowerCase() === path.toLowerCase());
	if (have) { openNote(have.path); return have.path; }
	const text = weekNote(day);
	await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	renderTree();
	openNote(path);
	scheduleSync();
	return path;
}

// Reflect & recover at the end of the weekly note: the week in numbers, then
// the questions. In the open note when it's that week's; otherwise that
// week's note is opened (made if needed) and it goes there.
async function reflectWeek(view, from) {
	const list = visible().filter((n) => !n.binary);
	const days = new Map();
	for (const n of list) { const d = healthDayOf(n.path); if (d) days.set(d, healthDay(n.text, [])); }
	const section = reflectSection(from, { notes: list, days, habits: featureOn("daily") ? sharedHabits() : [], today: isoDate(new Date()) });
	if (!view || noteWeek(editor.path) !== from) {
		await openWeekly(from);
		view = editor.view;
		if (!view || noteWeek(editor.path) !== from) return;
	}
	const text = view.state.sliceDoc();
	if (hasReflect(text)) return toast("This week already has Reflect & recover.");
	const next = addReflect(text, section);
	view.dispatch({ changes: { from: 0, to: text.length, insert: next }, selection: { anchor: next.length }, scrollIntoView: true });
	view.focus();
}

setWeekHost({
	on: () => featureOn("weekly"),
	async events(from) {
		if (!featureOn("calendar") || calState === "setup" || (!navigator.onLine && !calNotebook)) return null;
		const ids = shownIds();
		const events = await rangeEvents(agenda.startOfDay(new Date(from + "T12:00")), 7);
		return events.filter((e) => e.calendar !== MEDS_CALENDAR && (!ids.size || ids.has(e.calendar)));
	},
	openDay: (day) => openDaily({ date: new Date(day + "T12:00") }),
	reflect: (view, from) => reflectWeek(view, from),
	openWeek: (day) => openWeekly(day),
});

// ---- The calendar page (src/calendarview.js, src/calmarks.js) ----------------
// _wr1t3r/Calendar.md holds the page's block; penciled-in plans and stickers
// go in a note per month in "Calendar marks/" beside it.
const calendarPage = () => homeFile().replace(/[^/]*$/, "Calendar.md");
const marksFolder = () => homeFile().replace(/[^/]*$/, "Calendar marks/");

async function openCalendar() {
	const path = calendarPage();
	const have = visible().find((n) => n.path.toLowerCase() === path.toLowerCase());
	if (!have) {
		await change(path, (cur) => ({ path, text: "```wr1t3r-calendar\n```\n", base: cur?.base ?? null, dirty: true, deleted: false }));
		scheduleSync();
	}
	openNote(have?.path ?? path);
}

async function writeMarks(day, fn) {
	const path = marksPath(marksFolder(), day);
	const have = visible().find((n) => n.path.toLowerCase() === path.toLowerCase());
	const now = have ? (have.path === editor.path ? editor.text() : have.text) : newMarks(day);
	const next = fn(now);
	if (next === now && have) return;
	await change(have?.path ?? path, (cur) => ({ path: have?.path ?? path, text: next, base: cur?.base ?? null, dirty: true, deleted: false }));
	renderTree();
	scheduleSync();
	editor.view?.dispatch({ effects: vaultChanged.of(null) });
}

// A penciled-in plan being inked: it goes once the add-event form adds it.
let inking = null;

setCalendarHost({
	on: () => featureOn("monthly"),
	async events(from, days) {
		if (!featureOn("calendar") || calState === "setup" || (!navigator.onLine && !calNotebook)) return null;
		const ids = shownIds();
		const events = await rangeEvents(agenda.startOfDay(new Date(from + "T12:00")), days);
		return events.filter((e) => e.calendar !== MEDS_CALENDAR && (!ids.size || ids.has(e.calendar)));
	},
	openDay: (day) => openDaily({ date: new Date(day + "T12:00") }),
	addEvent(day) {
		if (!featureOn("calendar")) return toast("Turn on Calendar under Settings > Features to add events.");
		openAgenda(true);
		showAddEvent(true, new Date(day + "T12:00"));
	},
	ink(mark) {
		if (!featureOn("calendar")) return toast("Turn on Calendar under Settings > Features to ink plans into it.");
		openAgenda(true);
		showAddEvent(true, new Date(mark.day + "T12:00"));
		const ev = inkedEvent(mark);
		$("evTitle").value = ev.title;
		$("evAllDay").checked = ev.allDay;
		if (!ev.allDay) { $("evStart").value = ev.startTime; $("evEnd").value = ev.endTime; evPrevStart = ev.startTime; }
		allDayFields();
		inking = mark;
	},
	mark: (day, kind, text, time) => writeMarks(day, (t) => addMark(t, day, kind, text, time)),
	unmark: (mark) => writeMarks(mark.day, (t) => removeMark(t, mark)),
	eventMenu(e, x, y) {
		const items = [];
		if (e.calendar === CALENDAR_ID && e.path) items.push([e.repeats ? "Edit series" : "Edit", () => openNote(e.path)]);
		else if (/^https:\/\/(www\.)?google\.com\//.test(e.link || "")) items.push(["Open in Google", () => window.open(e.link, "_blank", "noopener")]);
		if (eventWritable(e)) {
			if (e.repeats) items.push(["Change this one", () => changeOccurrence(e)]);
			if (items.length) items.push(null);
			if (e.repeats) for (const [label, which] of deleteChoices(e)) items.push([label, () => deleteEvent(e, null, which), "danger"]);
			else items.push(["Delete", () => askDelete(e, null), "danger"]);
		}
		if (items.length) dropMenu(items, x, y);
	},
});

// The Timeline's calendar (Settings > Daily note timeline): off until one is
// picked, per device like the other settings.
const DAILY_CAL_KEY = "wr1t3r-daily-calendar";

// `date`'s events from that calendar, or null when none is picked or they
// can't be loaded (the note is still made; a toast says why).
async function timelineEvents(date) {
	const id = readRaw(DAILY_CAL_KEY);
	if (!id) return null;
	const from = agenda.startOfDay(date);
	try {
		return eventsOn((await calendarDo((c) => c.events(from, agenda.addDays(from, 1), [id]))).events, from);
	} catch (e) {
		if (e instanceof AuthError) signOut(SIGNED_OUT);
		else toast("Couldn't load calendar events" + (e instanceof TypeError ? " while offline." : ": " + e.message));
		return null;
	}
}

// The open daily note's day (its name is YYYY-MM-DD), or null.
function noteDay(path) {
	const m = path && name(path).match(/^(\d{4})-(\d{2})-(\d{2})$/);
	return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
}

// Fill the open daily note's Timeline (or today's, made if needed) from the
// picked calendar. Events already there aren't added again.
async function pullTimeline() {
	if (!readRaw(DAILY_CAL_KEY)) {
		openSettings(true, "tasks");
		return toast("Pick a calendar under Timeline calendar first.");
	}
	if (noteDay(editor.path)) await fillTimeline(editor.path, { quiet: false });
	else await openDaily({ quiet: false });
}

// Put the picked calendar's events into the open daily note's Timeline.
// quiet (the Today button): says nothing when there's nothing to add.
async function fillTimeline(path, { quiet }) {
	const date = noteDay(path);
	if (!date || !readRaw(DAILY_CAL_KEY)) return;
	const events = await timelineEvents(date);
	if (!events || editor.path !== path) return;
	const view = editor.view;
	const where = calendarName(readRaw(DAILY_CAL_KEY));
	// A planner page keeps its Timeline in the planner block.
	const planned = importEvents(view, events);
	if (planned) {
		if (planned.added) toast(`Added ${planned.added} event${planned.added === 1 ? "" : "s"} from ${where} to the timeline.`);
		else if (!quiet) toast(events.length ? "The timeline already has every event." : `No events on ${where} ${isoDate(date) === isoDate() ? "today" : "on " + isoDate(date)}.`);
		return;
	}
	const r = timelineChanges(view.state.sliceDoc(), events);
	if (!r) return toast("This note has no Timeline heading, so no events were added.");
	if (r.changes.length) view.dispatch({ changes: r.changes, userEvent: "input.timeline" });
	if (r.added) toast(`Added ${r.added} event${r.added === 1 ? "" : "s"} from ${where} to the timeline.`);
	else if (!events.length) toast(`No events on ${where} ${isoDate(date) === isoDate() ? "today" : "on " + isoDate(date)}.`);
	else if (quiet) return;
	else if (r.changes.length) toast("No new events. Sorted the timeline by time.");
	else toast("The timeline already has every event.");
}

function calendarName(id) {
	const c = cal?.calendars?.find((x) => x.id === id);
	return c ? agenda.calendarLabel(c) : "the calendar";
}

function fillCalendarSetting() {
	fillRemindCalendar();
	const sel = $("dailyCal"), id = readRaw(DAILY_CAL_KEY) || "";
	const list = calState === "setup" ? [] : (cal?.calendars || []).filter((c) => !c.meds);
	sel.replaceChildren(new Option("Off", ""));
	for (const c of [...list].sort((a, b) => b.primary - a.primary)) sel.append(new Option(agenda.calendarLabel(c), c.id));
	// Picked before the calendar list loaded on this device: keep it.
	if (id && !list.some((c) => c.id === id)) sel.append(new Option("Picked calendar", id));
	sel.value = id;
	sel.disabled = calState === "setup";
}

// Settings > Reminders: which calendar gets the reminders (Off unless Google
// or Nextcloud Calendar is connected).
function fillRemindCalendar() {
	const sel = $("remCal"), id = readRaw(REMIND_CAL_KEY) || "";
	const google = !!googleSide() && calState !== "setup";
	for (const id of ["remCalHead", "remCalRow", "remCalHint", "medCalHead", "medCalRow", "medCalHint"]) $(id).hidden = !google;
	if (google) {
		$("remCalHead").textContent = `Reminders in ${sidesName()}`;
		$("medCalHead").textContent = `Medicine doses in ${sidesName()}`;
		$("remCalTip").textContent = ncCal ? `Tip: Settings > Features > Nextcloud Calendar can make a calendar called “${REMINDERS_CALENDAR}” for them, so the reminders keep to themselves.` : "Tip: make a calendar called “wr1t3r” in Google Calendar and pick it here, so the reminders keep to themselves.";
	}
	if (!google || document.activeElement === sel) return;
	const list = (cal?.calendars || []).filter((c) => c.writable !== false && c.id !== "notebook"); // notebook events remind no one
	sel.replaceChildren(new Option("Off", ""));
	for (const c of [...list].sort((a, b) => b.primary - a.primary)) sel.append(new Option(agenda.calendarLabel(c), c.id));
	if (id && !list.some((c) => c.id === id)) sel.append(new Option("Picked calendar", id));
	sel.value = id;
	// Medicine doses: the same calendar, one of their own, or none.
	const med = $("medCal"), mid = readRaw(MED_CAL_KEY) || "";
	if (document.activeElement === med) return;
	med.replaceChildren(new Option("Same as reminders", ""), new Option("Off", "off"));
	for (const c of [...list].sort((a, b) => b.primary - a.primary)) med.append(new Option(agenda.calendarLabel(c), c.id));
	if (mid && mid !== "off" && !list.some((c) => c.id === mid)) med.append(new Option("Picked calendar", mid));
	med.value = mid;
}

// A clicked link: web links open in a new tab, links to notes open the note
// (Back returns), and a [[link]] to a note that doesn't exist yet offers to
// create it next to this note, as Obsidian does.
function followLink(link) {
	if (link.url) return void window.open(link.url, "_blank", "noopener");
	if (link.tag) return showTag(link.tag);
	const path = resolveNote(link, editor.path, visible().map((n) => n.path));
	if (path) {
		if (path !== editor.path) {
			history.pushState(null, "", "#" + encodeURIComponent(path));
			openNote(path, { replace: true });
		}
		const { state } = editor.view;
		const at = link.heading.startsWith("^") ? blockFor(state, link.heading) : headingFor(toc.headings(state), link.heading)?.from;
		if (at != null) {
			editor.view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: "start", yMargin: 24 }) });
			editor.view.focus();
		} else if (link.heading) toast(`No ${link.heading.startsWith("^") ? "block" : "heading"} “${link.heading}” in ${name(path)}.`);
		return;
	}
	if (link.wiki) return newNote(currentFolder() + normalise(link.note));
	toast(`There's no note at “${link.note}”.`);
}

// A clicked tag: list the notes that have it, in the sidebar (opened on a phone).
function showTag(tag) {
	$("filter").value = "#" + tag;
	renderTree();
	showSidebar();
}

async function removeNote(path) {
	const note = notes.get(path);
	if (!note || !confirm(`Delete “${name(path)}”? It's removed from the vault on every device.`)) return;
	await change(path, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
	editor.forget(path);
	closeTab(path);
	renderTree();
	renderStatus();
	scheduleSync(0);
}

async function renameNote(from, input) {
	const to = normalise(input);
	if (to === from) return;
	if (!isNotePath(to)) { $("path").value = from; return toast("That isn't a usable note name."); }
	if (taken(to) && to.toLowerCase() !== from.toLowerCase()) { $("path").value = from; return toast("A note with that name already exists."); }
	const paths = visible().map((n) => n.path);
	// Links to the note in other notes (and in itself) are rewritten to the new name.
	const edits = [];
	for (const p of paths) {
		const t = p === from ? editor.text() : notes.get(p)?.text;
		if (!t || notes.get(p)?.binary || (!t.includes("[[") && !t.includes("]("))) continue;
		const ch = renameEdits(t, p, from, to, paths);
		if (ch.length) edits.push({ path: p, text: applyChanges(t, ch), count: ch.length });
	}
	const binders = edits.filter((e) => e.path !== from && isBinder(e.path));
	const others = edits.filter((e) => e.path !== from && !isBinder(e.path));
	const n = others.reduce((a, e) => a + e.count, 0);
	const update = others.length && confirm(`Update ${n} link${n === 1 ? "" : "s"} to this note in ${others.length} other note${others.length === 1 ? "" : "s"}?`);
	const text = edits.find((e) => e.path === from)?.text ?? editor.text();
	for (const e of binders) {
		await change(e.path, (cur) => (cur ? { ...cur, text: e.text, dirty: true } : cur));
		editor.forget(e.path);
	}
	if (update) {
		for (const e of others) {
			await change(e.path, (cur) => (cur ? { ...cur, text: e.text, dirty: true } : cur));
			editor.forget(e.path);
		}
	}
	// A rename is a new note plus a delete of the old one; the vault has no moves.
	await change(to, (cur) => ({ path: to, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	await change(from, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
	await versions.move(from, to);
	editor.forget(from);
	tabs = tabs.map((p) => (p === from ? to : p));
	saveTabs();
	if (ref.path === from) ref.path = to;
	await followPins(new Map([[from, to]]), paths);
	openNote(to);
	scheduleSync(0);
}

// ---- Nutrition Database (src/foodimport.js, src/recipe.js) ---------------------------

function nutritionNotePath() {
	return visible().map((n) => n.path).filter((p) => /(^|\/)Nutrition Database\.md$/i.test(p)).sort((a, b) => a.length - b.length)[0] || null;
}

async function nutritionNote() {
	const have = nutritionNotePath();
	if (have) return have;
	const fi = await import("./foodimport.js");
	const meds = medsNotePath();
	const path = (meds ? meds.slice(0, meds.lastIndexOf("/") + 1) : commonFolder(visible())) + fi.NUTRITION_NOTE;
	await change(path, (cur) => ({ path, text: fi.newNutritionNote(), base: cur?.base ?? null, dirty: true, deleted: false }));
	renderTree();
	scheduleSync();
	return path;
}

async function importFoods() {
	const file = await chooseFile(".csv,text/csv");
	if (!file) return;
	const fi = await import("./foodimport.js");
	let read;
	try { read = fi.readFoodCsv(await file.text()); } catch (e) { return toast(e.message, 8000); }
	if (!read.foods.length) return toast("That file has no foods with a name and calories.");
	if (!confirm(`Add ${read.foods.length} food${read.foods.length === 1 ? "" : "s"} to the Nutrition Database?\n\nFoods already in it (same name) stay as they are.` +
		(read.skipped ? ` ${read.skipped} row${read.skipped === 1 ? "" : "s"} with no name or calories will be left out.` : ""))) return;
	const path = await nutritionNote();
	let r = { added: 0, already: 0 };
	await dataviewVault.write(path, (t) => { r = fi.addFoods(t, read.foods); return r.text; });
	scheduleSync();
	toast(`Added ${r.added} food${r.added === 1 ? "" : "s"}` + (r.already ? `; ${r.already} ${r.already === 1 ? "was" : "were"} already there.` : "."), 6000);
}

// A food from a photo of its Nutrition Facts label (src/labelview.js), saved
// to the Nutrition Database.
async function foodFromLabelPhoto() {
	// Not imported here and now: a phone opens the camera only straight from a tap.
	const food = await foodFromLabel();
	if (!food) return;
	const fi = await import("./foodimport.js");
	const path = await nutritionNote();
	let r = { added: 0 };
	await dataviewVault.write(path, (t) => { r = fi.addFoods(t, [food]); return r.text; });
	toast(r.added ? `Added ${food.name} (${food.calories} cal per ${food.serving}) to the Nutrition Database.` : `${food.name} is already in the Nutrition Database, so it was left as it is.`, 6000);
}

// The open note as a recipe: its "## Ingredients" list, matched against the
// database, per serving of its yield: property.
async function syncRecipe() {
	const path = editor.path;
	if (!path || !editor.view) return toast("Open a recipe note first.");
	const { recipeSync, upsertRecipeRow } = await import("./recipe.js");
	const text = editor.view.state.doc.toString();
	const db = nutritionNotePath();
	if (!recipeSync(text, path, db ? notes.get(db)?.text || "" : "").ingredients) return toast("This note has no list under an \"## Ingredients\" heading.", 6000);
	const dbPath = db || await nutritionNote();
	// Ingredients the database doesn't have: the closest USDA foods, picked
	// in a dialog, go in first.
	const { pickIngredientFoods } = await import("./ingredientview.js");
	const { addFoods } = await import("./foodimport.js");
	let picked;
	try { picked = await pickIngredientFoods(text, notes.get(dbPath)?.text || ""); } catch (e) { return toast(e.message, 8000); }
	if (!picked) return;
	if (picked.foods.length) await dataviewVault.write(dbPath, (t) => addFoods(t, picked.foods).text);
	const info = recipeSync(text, path, notes.get(dbPath)?.text || "");
	let r = null;
	await dataviewVault.write(dbPath, (t) => {
		const fresh = recipeSync(text, path, t);
		r = upsertRecipeRow(t, fresh.name, fresh.row);
		return r.text;
	});
	scheduleSync();
	if (r?.error) return toast(r.error, 8000);
	toast(`${r?.action || "Kept"} “${info.name}”: ${info.per.calories} cal per serving` +
		(info.unmatched ? `. ${info.unmatched} ingredient${info.unmatched === 1 ? " isn't" : "s aren't"} in the database, so ${info.unmatched === 1 ? "it's" : "they're"} left out.` : "."), 8000);
}

// Recipes from a Tandoor export (src/tandoor.js): each one a note made from
// the vault's Recipe template, its ingredients in servings of the Nutrition
// Database's foods, and its row synced into the database as syncRecipe does.
async function importTandoor() {
	const file = await chooseFile(".zip,application/zip");
	if (!file) return;
	const td = await import("./tandoor.js");
	const { default: JSZip } = await import("jszip");
	let entries;
	try { entries = await td.readExport(await file.arrayBuffer(), JSZip); } catch (e) { return toast(e.message, 8000); }
	const all = visible().filter((n) => !n.binary && /\.md$/i.test(n.path)).map((n) => ({ path: n.path, text: n.path === editor.path ? editor.text() : n.text || "" }));
	const folder = td.recipesFolder(all, commonFolder(visible()) + "Recipes/");
	const plan = td.planImport(entries, all, folder);
	const again = plan.filter((p) => p.existing).length;
	if (!confirm(`Import ${plan.length} recipe${plan.length === 1 ? "" : "s"} from Tandoor into ${folder || "the top folder"}?` +
		(again ? `\n\n${again} ${again === 1 ? "was" : "were"} imported before; ${again === 1 ? "its note" : "their notes"} will be replaced with Tandoor's version.` : ""))) return;
	// Foods the database doesn't have: the closest USDA foods, picked in a
	// dialog, go in first, so the amounts can be worked out against them.
	const dbPath = nutritionNotePath() || await nutritionNote();
	const { pickIngredientFoods } = await import("./ingredientview.js");
	const { addFoods } = await import("./foodimport.js");
	const { parseNutrition } = await import("./planner.js");
	const { recipeSync, upsertRecipeRow } = await import("./recipe.js");
	let picked;
	try { picked = await pickIngredientFoods(td.ingredientsNote(entries), notes.get(dbPath)?.text || ""); } catch (e) { return toast(e.message, 8000); }
	if (!picked) return;
	if (picked.foods.length) await dataviewVault.write(dbPath, (t) => addFoods(t, picked.foods).text);
	const foods = parseNutrition(notes.get(dbPath)?.text || "");
	const tmpl = templatesIn(visible().map((n) => n.path)).find((t) => /^recipe( template)?$/i.test(t.name.split("/").pop()));
	let unconverted = 0, made = 0, replaced = 0;
	for (const p of plan) {
		const template = tmpl ? renderTemplate(notes.get(tmpl.path)?.text || "", { title: p.recipe?.name || "Recipe", date: new Date() }).text : null;
		const note = td.recipeNote(p, foods, template);
		unconverted += note.unconverted.length;
		// A note imported before is rewritten like any edit (through the editor
		// when it's open, so it can be undone there).
		if (p.existing && notes.get(p.path) && !notes.get(p.path).deleted) await dataviewVault.write(p.path, () => note.text);
		else {
			await change(p.path, (cur) => ({ path: p.path, text: note.text, base: cur?.base ?? null, dirty: true, deleted: false }));
			editor.forget(p.path);
		}
		await dataviewVault.write(dbPath, (t) => { const s = recipeSync(note.text, p.path, t); return s.ingredients ? upsertRecipeRow(t, s.name, s.row).text : t; });
		if (p.existing) replaced++; else made++;
	}
	renderTree();
	scheduleSync();
	if (plan.length === 1) openNote(plan[0].path);
	toast(`Imported ${made} new recipe${made === 1 ? "" : "s"}` + (replaced ? ` and updated ${replaced}` : "") + ", each added to the Nutrition Database." +
		(unconverted ? ` ${unconverted} ingredient amount${unconverted === 1 ? "" : "s"} didn't match the food's serving size; those lines say “check the servings”.` : ""), 10000);
}

// Recipe notes as a zip for Tandoor's Import page (App > Tandoor), for
// moving recipes kept here into Tandoor: one note, or all not sent yet. Each
// exported note gets tandoor_exported: so it isn't exported twice; importing
// it back from Tandoor later finds it by title and links it.
async function exportForTandoor() {
	const td = await import("./tandoor.js");
	const all = td.exportableNotes(visible().filter((n) => !n.binary && /\.md$/i.test(n.path)).map((n) => ({ path: n.path, text: n.path === editor.path ? editor.text() : n.text || "" })));
	if (!all.length) return toast("There are no recipe notes (with an “## Ingredients” list) that came from Tandoor or were exported already.", 8000);
	openPalette({
		placeholder: "Export for Tandoor…",
		items: [
			{ label: `All ${all.length} recipe note${all.length === 1 ? "" : "s"} not in Tandoor yet`, detail: "", run: () => writeTandoorExport(td, all) },
			...all.map((n) => ({ label: name(n.path), detail: folderOf(n.path), keywords: folderOf(n.path), run: () => writeTandoorExport(td, [n]) })),
		],
	});
}

async function writeTandoorExport(td, list) {
	const { default: JSZip } = await import("jszip");
	const { parseNutrition } = await import("./planner.js");
	const dbPath = nutritionNotePath();
	const foods = parseNutrition(dbPath ? notes.get(dbPath)?.text || "" : "");
	const blob = await td.buildExport(list, foods, JSZip);
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = list.length === 1 ? `${name(list[0].path)} for Tandoor.zip` : "wr1t3r recipes for Tandoor.zip";
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(a.href), 30000);
	const today = new Date().toLocaleDateString("en-CA");
	for (const n of list) await dataviewVault.write(n.path, (t) => td.setProperties(t, [["tandoor_exported", [`tandoor_exported: ${today}`]]]));
	scheduleSync();
	toast(`Saved ${list.length} recipe${list.length === 1 ? "" : "s"} for Tandoor. In Tandoor: Import > App > Tandoor, then choose the zip. Each note now has tandoor_exported: so it won't be exported again.`, 12000);
}

// ---- StoryGraph import (src/storygraph.js) -----------------------------------------

function chooseFile(accept) {
	return new Promise((resolve) => {
		const input = Object.assign(document.createElement("input"), { type: "file", accept });
		input.addEventListener("change", () => resolve(input.files[0] || null), { once: true });
		input.addEventListener("cancel", () => resolve(null), { once: true });
		input.click();
	});
}

async function importStoryGraph() {
	const file = await chooseFile(".csv,text/csv");
	if (!file) return;
	const sg = await import("./storygraph.js");
	let books;
	try { books = sg.readExport(await file.text()); } catch (e) { return toast(e.message, 8000); }
	if (!books.length) return toast("That export has no books in it.");
	const kind = NEW_NOTE_KINDS.find((k) => k.media === "book");
	const folder = kindFolder(kind, commonFolder(visible()), mediaKinds);
	const logs = visible().filter((n) => !n.binary && n.path.toLowerCase().startsWith(folder.toLowerCase()) && /\.md$/i.test(n.path)).map((n) => ({ path: n.path, text: n.text || "" }));
	const plan = sg.planImport(books, logs);
	// Existing logs missing a cover, genres and the rest are looked up too,
	// so importing again fills in what an earlier import couldn't.
	const stale = plan.update.filter((u) => sg.needsLookup(logs.find((l) => l.path === u.path).text));
	const look = navigator.onLine && plan.add.length + stale.length > 0;
	if (!confirm(`Import ${books.length} book${books.length === 1 ? "" : "s"} from StoryGraph into ${folderLabel(folder)}?\n\n` +
		`${plan.add.length} new log${plan.add.length === 1 ? "" : "s"}, and ${plan.update.length} existing log${plan.update.length === 1 ? "" : "s"} filled in where empty (nothing already written is changed).` +
		(look ? "\n\nCovers, page counts, genres and summaries for the new ones (and existing ones missing them) are then looked up on Open Library." : ""))) return;
	const today = isoDate(new Date());
	const added = [];
	for (const b of plan.add) added.push({ b, path: await addNote(folder, noteFileName(b.title), sg.bookNote(b, today)) });
	for (const { path, book } of plan.update) await dataviewVault.write(path, (t) => sg.mergeBook(t, book));
	for (const { path, book } of stale) added.push({ b: book, path });
	renderTree();
	scheduleSync();
	toast(`Imported ${plan.add.length} new and updated ${plan.update.length} book log${plan.update.length === 1 ? "" : "s"}.`, 6000);
	if (folderTab && shownFolder() === folder) renderFolderView(true);
	if (!look) return;
	// Covers and the rest, one book at a time, in the background.
	const note = toast(`Looking up covers: 0 of ${added.length}…`, 10 * 60000);
	let found = 0;
	for (let i = 0; i < added.length; i++) {
		note.set(`Looking up covers: ${i + 1} of ${added.length}…`);
		try {
			const info = await sg.lookUpBook(added[i].b);
			if (info) { found++; await dataviewVault.write(added[i].path, (t) => sg.fillBook(t, info)); }
		} catch { /* one miss doesn't stop the rest */ }
		await new Promise((r) => setTimeout(r, 350));
	}
	note.close();
	toast(`Found covers and details for ${found} of ${added.length} book${added.length === 1 ? "" : "s"}.`, 6000);
	folderTouched();
}

// ---- Reader notes (src/readernotes.js) -------------------------------------------

// Highlights and bookmarks from Reader added to the end of the matching book
// logs' "## Notes": only ones not brought over before, and nothing already in
// a log changes. Three ways in: Pull notes from Reader (every book, fetched
// through the Worker, worker/readernotes.js), Pull Reader notes for this book
// (the open log's), and Import notes from Reader (Reader's Export notes zip,
// or one book's .md). A log is found by its reader: id, else by title and
// author; when more than one could be it, a palette asks. Books with no log
// get a new one.

const plural = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const readerBookFolder = () => kindFolder(NEW_NOTE_KINDS.find((k) => k.media === "book"), commonFolder(visible()), mediaKinds);
const noteText = (path) => (path === editor.path ? editor.text() : notes.get(path)?.text || "");
const readerLogs = (folder) => visible().filter((n) => !n.binary && n.path.toLowerCase().startsWith(folder.toLowerCase()) && /\.md$/i.test(n.path))
	.map((n) => ({ path: n.path, text: noteText(n.path) }));

async function importReaderNotes() {
	const file = await chooseFile(".zip,application/zip,.md,text/markdown");
	if (!file) return;
	const rn = await import("./readernotes.js");
	let books;
	try {
		const JSZip = /\.(md|markdown|txt)$/i.test(file.name) ? null : (await import("jszip")).default;
		books = await rn.readExport(await file.arrayBuffer(), file.name, JSZip);
	} catch (e) { return toast(e.message, 8000); }
	await bringReaderNotes(rn, books);
}

// Reader's address and the notes token, for the pull from the browser: kept
// on this device, like the Nextcloud app password (src/nextcloud.js).
const READER_KEY = "wr1t3r-reader";
const READER_DEFAULT = "https://reader.brandonj.ink";
function readerSettings() {
	let v = null;
	try { v = JSON.parse(localStorage.getItem(READER_KEY) || "null"); } catch {}
	return { url: String(v?.url || READER_DEFAULT), token: String(v?.token || "") };
}
function saveReaderSettings({ url, token }) {
	const u = String(url || "").trim().replace(/\/+$/, ""), t =String(token || "").trim();
	try { u || t ? localStorage.setItem(READER_KEY, JSON.stringify({ url: u || READER_DEFAULT, token: t })) : localStorage.removeItem(READER_KEY); } catch {}
}

// Every book's notes from Reader -> [book] (as readernotes.js makes them), or
// null after saying why not. With the wr1t3r server and no token here, through
// the Worker (worker/readernotes.js, its READER_NOTES_TOKEN); otherwise
// straight from the browser with the token in Settings › Sync and files.
async function pullReaderBooks(rn, { all = false } = {}) {
	if (!navigator.onLine) { toast("Pulling from Reader needs a connection."); return null; }
	const { url, token: notesToken } = readerSettings();
	const viaWorker = !onDropbox && !notesToken;
	if (!viaWorker && !notesToken) {
		toast("Pulling from Reader needs its notes token: Settings › Sync and files › Reader notes. It's the string saved in Reader as NOTES_TOKEN.", 10000);
		openSettings(true, "sync");
		return null;
	}
	const note = toast(all ? "Asking Reader for your library…" : "Asking Reader for your notes…", 30000);
	try {
		// all: Reader's whole library, as it sent it (src/readerbooks.js reads it).
		if (viaWorker) {
			const data = await api.readerNotes({ all });
			return all ? data : rn.fromExport(data, data.reader);
		}
		const data = await rn.fetchExport(url, notesToken, undefined, { all });
		return all ? data : rn.fromExport(data, url);
	} catch (e) {
		if (e instanceof AuthError) { signOut(SIGNED_OUT); return null; }
		toast("Couldn't pull from Reader: " + (viaWorker && e.status === 404 ? "this wr1t3r's server doesn't have Pull notes from Reader yet." : e.message), 12000);
		return null;
	} finally { note.close(); }
}

async function pullReaderNotes() {
	const rn = await import("./readernotes.js");
	const books = await pullReaderBooks(rn);
	if (!books) return;
	if (!books.length) return toast("Reader has no highlights or bookmarks yet.");
	await bringReaderNotes(rn, books);
}

// The open log's book only: by its reader: id, else its title and author.
async function pullReaderNotesHere() {
	const path = editor.path, n = path && notes.get(path);
	const folder = readerBookFolder();
	if (!n || n.binary || n.deleted || !path.toLowerCase().startsWith(folder.toLowerCase())) return toast(`Open a book log (in ${folderLabel(folder)}) to pull its notes from Reader.`);
	const rn = await import("./readernotes.js");
	const books = await pullReaderBooks(rn);
	if (!books) return;
	const log = { path, text: noteText(path) };
	const plan = rn.planImport(books, [log]);
	let pick = plan.filter((p) => p.path === path);
	if (!pick.length) pick = plan.filter((p) => p.how === "ask" && p.candidates.includes(path));
	if (!pick.length) return toast("Reader has no highlights or bookmarks for a book with this log's title and author.", 8000);
	let book = pick[0].book;
	if (pick.length > 1 || pick[0].how === "ask") {
		book = await new Promise((resolve) => openPalette({
			placeholder: "Which of Reader's books is this log?",
			items: pick.map((p) => ({ label: p.book.title, detail: p.book.authors.join(", "), run: () => resolve(p.book) })),
			onCancel: () => resolve(null),
		}));
		if (!book) return;
	}
	const today = isoDate(new Date());
	let added = 0;
	await dataviewVault.write(path, (t) => {
		const r = rn.applyNotes(t, book, today);
		added = r.added;
		// Nothing new for a log already linked to the book: left as it was.
		return !added && String(parseFrontmatter(t).reader ?? "") === String(book.id) ? t : r.text;
	});
	scheduleSync();
	toast(added ? `Added ${plural(added, "new highlight or bookmark", "new highlights and bookmarks")} from Reader to the end of Notes.` : "Nothing new from Reader for this book.", 6000);
}

// What every way in shares: the plan, the confirm, any questions, the writing
// and the summary.
async function bringReaderNotes(rn, books) {
	const sg = await import("./storygraph.js");
	const folder = readerBookFolder();
	const plan = rn.planImport(books, readerLogs(folder));
	const count = (how) => plan.filter((p) => p.how === how).length;
	const found = count("linked") + count("matched"), asks = count("ask"), fresh = count("new");
	const s = plural;
	if (!confirm(`Bring in notes for ${s(plan.length, "book", "books")} from Reader?\n\n` +
		[found && `${s(found, "book has a log", "books have logs")} in ${folderLabel(folder)}.`,
			fresh && `${s(fresh, "book has", "books have")} no log, so ${fresh === 1 ? "it gets" : "each gets"} a new one.`,
			asks && `${s(asks, "book", "books")} could be more than one log; you'll be asked which.`].filter(Boolean).join(" ") +
		"\n\nNew highlights and bookmarks go at the end of each log's “## Notes”. Nothing already in a log changes, and ones brought over before aren't added again, even if you've since edited or deleted them.")) return;
	const today = isoDate(new Date());
	const choose = (p, candidates) => new Promise((resolve) => openPalette({
		placeholder: `Which log is “${p.book.title}”${p.book.authors.length ? " by " + p.book.authors.join(", ") : ""}?`,
		items: [
			...candidates.map((path) => ({ label: name(path), detail: folderOf(path), run: () => resolve(path) })),
			{ label: "Make a new log", detail: "", run: () => resolve("new") },
			{ label: "Skip this book", detail: "", run: () => resolve(null) },
		],
		onCancel: () => resolve(null),
	}));
	let updated = 0, created = 0, unchanged = 0, skipped = 0, items = 0;
	const claimed = new Set(plan.filter((p) => p.path).map((p) => p.path));
	for (const p of plan) {
		let path = p.path;
		if (p.how === "ask") {
			path = await choose(p, p.candidates.filter((c) => !claimed.has(c)));
			if (!path) { skipped++; continue; }
		}
		if (path && path !== "new" && notes.get(path) && !notes.get(path).deleted) {
			claimed.add(path);
			// Nothing new for a log that's already linked: left alone.
			if (p.how === "linked" && !rn.applyNotes(noteText(path), p.book, today).added) { unchanged++; continue; }
			let added = 0;
			await dataviewVault.write(path, (t) => { const r = rn.applyNotes(t, p.book, today); added = r.added; return r.text; });
			items += added;
			updated++;
		} else {
			const r = rn.newLog(sg.bookNote(rn.newLogBook(p.book, today), today), p.book, today);
			await addNote(folder, noteFileName(p.book.title), r.text);
			items += r.added;
			created++;
		}
	}
	renderTree();
	scheduleSync();
	toast(`From Reader: ${s(items, "new highlight or bookmark", "new highlights and bookmarks")} added. ${s(updated, "log", "logs")} updated, ${created} created, ${unchanged} with nothing new` + (skipped ? `, ${skipped} skipped` : "") + ".", 10000);
	if (folderTab && shownFolder() === folder) renderFolderView(true);
	folderTouched();
}

// Book details from Reader's library (src/readerbooks.js): every book log
// matched to one of Reader's books gets its summary, pages, appeal terms,
// subjects, genres, series, volume and format where it has none, and the
// books with no log are listed so you pick which get a new one.
async function fillFromReader() {
	const [rn, rb, sg] = await Promise.all([import("./readernotes.js"), import("./readerbooks.js"), import("./storygraph.js")]);
	const data = await pullReaderBooks(rn, { all: true });
	if (!data) return;
	const books = rb.booksFromExport(data);
	logInfo(`Reader: ${plural(books.length, "book")} in its library.`);
	if (!books.length) return toast("Reader's library is empty.");
	const folder = readerBookFolder();
	const plan = rn.planImport(books, readerLogs(folder));
	const today = isoDate(new Date());
	let filled = 0, same = 0;
	for (const p of plan.filter((x) => x.path && notes.get(x.path) && !notes.get(x.path).deleted)) {
		const r = rb.fillDetails(noteText(p.path), p.book);
		if (!r.filled.length && r.text === noteText(p.path)) { same++; continue; }
		await dataviewVault.write(p.path, (t) => rb.fillDetails(t, p.book).text);
		filled++;
		logInfo(`${p.book.title}: ${r.filled.length ? r.filled.join(", ") : "linked to Reader"}`);
	}
	const unsure = plan.filter((x) => x.how === "ask");
	for (const p of unsure) logInfo(`${p.book.title}: skipped, more than one log could be it (${p.candidates.map(name).join(", ")})`);
	const fresh = plan.filter((x) => x.how === "new").map((x) => x.book);
	let created = 0;
	if (fresh.length) {
		const pick = await pickReaderBooks(fresh, folder);
		for (const book of pick) {
			const r = rb.fillDetails(sg.bookNote(rb.newLogBook(book, today), today), book);
			await addNote(folder, noteFileName(book.title), r.text);
			created++;
			logInfo(`${book.title}: new log (${book.shelf})`);
		}
	}
	renderTree();
	scheduleSync();
	toast(`From Reader: ${plural(filled, "log")} filled in, ${created} new, ${same} already up to date` + (unsure.length ? `, ${unsure.length} skipped (see Settings › Logs)` : "") + ".", 10000);
	if (folderTab && shownFolder() === folder) renderFolderView(true);
	folderTouched();
}

// Reader's books with no log, each with a box to tick; resolves to the ones
// ticked (none ticked to begin with, so a big library makes nothing by itself).
function pickReaderBooks(books, folder) {
	return new Promise((resolve) => {
		const win = document.createElement("div");
		win.className = "settings-win welcome-win";
		win.setAttribute("role", "dialog");
		win.setAttribute("aria-modal", "true");
		const form = document.createElement("form");
		form.className = "welcome-box reader-pick";
		const h = Object.assign(document.createElement("h1"), { textContent: `${plural(books.length, "book")} in Reader with no log` });
		const hint = Object.assign(document.createElement("p"), { className: "hint", textContent: `Tick the ones to make a log for in ${folderLabel(folder)}. Each gets Reader's details, shelved as Reader has it: TBR if you haven't opened it.` });
		const all = Object.assign(document.createElement("label"), { className: "welcome-check" });
		const allBox = Object.assign(document.createElement("input"), { type: "checkbox" });
		all.append(allBox, " Select all");
		const listEl = Object.assign(document.createElement("div"), { className: "reader-pick-list" });
		const boxes = books.map((b) => {
			const row = Object.assign(document.createElement("label"), { className: "welcome-check" });
			const box = Object.assign(document.createElement("input"), { type: "checkbox" });
			const detail = [b.authors.join(", "), b.shelf].filter(Boolean).join(" · ");
			row.append(box, " ", Object.assign(document.createElement("span"), { textContent: b.title }), Object.assign(document.createElement("span"), { className: "hint", textContent: detail ? " " + detail : "" }));
			listEl.append(row);
			return box;
		});
		const go = Object.assign(document.createElement("button"), { type: "submit", textContent: "Make 0 logs", disabled: true });
		const cancel = Object.assign(document.createElement("button"), { type: "button", className: "quiet", textContent: "Skip" });
		const count = () => { const n = boxes.filter((b) => b.checked).length; go.textContent = `Make ${plural(n, "log")}`; go.disabled = !n; allBox.checked = n === boxes.length; };
		allBox.addEventListener("change", () => { boxes.forEach((b) => (b.checked = allBox.checked)); count(); });
		boxes.forEach((b) => b.addEventListener("change", count));
		const actions = Object.assign(document.createElement("div"), { className: "welcome-actions" });
		actions.append(cancel, go);
		form.append(h, hint, all, listEl, actions);
		win.append(form);
		const done = (picked) => { win.remove(); document.removeEventListener("keydown", esc, true); resolve(picked); };
		const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); done([]); } };
		document.addEventListener("keydown", esc, true);
		cancel.addEventListener("click", () => done([]));
		form.addEventListener("submit", (e) => { e.preventDefault(); done(books.filter((_, i) => boxes[i].checked)); });
		document.body.append(win);
		count();
		allBox.focus();
	});
}

// Logs' ratings as stars ("rating: 4" -> ⭐⭐⭐⭐) and book formats as the
// three choices (📖Book, 🎧Audiobook, 💬Comic), in every log folder. Values
// that aren't a whole star rating or a known format are left as they are.
async function updateRatingsAndFormats() {
	const root = commonFolder(visible());
	const folders = [...new Set(NEW_NOTE_KINDS.filter((k) => k.media).map((k) => kindFolder(k, root, mediaKinds).toLowerCase()))];
	const todo = visible().filter((n) => !n.binary && /\.md$/i.test(n.path) && folders.some((f) => n.path.toLowerCase().startsWith(f)) && toChoices(n.text || ""));
	const types = propertyTypes();
	const retype = Object.keys(CHOICE_TYPES).filter((k) => types[k] !== "list");
	if (!todo.length && !retype.length) return toast("Every log's rating and format already use the choices.");
	if (todo.length && !confirm(`Update ${todo.length} log${todo.length === 1 ? "" : "s"}?\n\nRatings from 1 to 5 become stars (4 -> ⭐⭐⭐⭐) and book formats become 📖Book, 🎧Audiobook or 💬Comic. Anything else (half stars, other formats) stays as it is.`)) return;
	for (const k of retype) await setPropertyType(k, "list");
	for (const n of todo) await dataviewVault.write(n.path, (t) => toChoices(t) ?? t);
	scheduleSync();
	toast(todo.length ? `Updated ${todo.length} log${todo.length === 1 ? "" : "s"}.` : "Rating and format are lists of choices now.", 6000);
	folderTouched();
}

// Every book log with subjects and no genres gets genres from those subjects.
async function fillBookGenres() {
	const sg = await import("./storygraph.js");
	const todo = visible().filter((n) => !n.binary && /\.md$/i.test(n.path) && sg.genresFromLog(n.text || ""));
	if (!todo.length) return toast("No book logs with subjects and an empty genre.");
	if (!confirm(`Fill in genres for ${todo.length} book log${todo.length === 1 ? "" : "s"} from their subjects?\n\nOnly logs with no genres yet are changed; subjects stay as they are.`)) return;
	for (const n of todo) await dataviewVault.write(n.path, (t) => sg.genresFromLog(t) ?? t);
	scheduleSync();
	toast(`Filled in genres for ${todo.length} book log${todo.length === 1 ? "" : "s"}.`, 6000);
	folderTouched();
}

// ---- imports from other apps (src/imports.js, and a file per app) ----------------------
// Each reads the person's own export file here in the page and hands
// writeImport notes and attachments, so they work the same on every build.

// A folder picked on this device: its files, with paths starting at the folder's name.
function chooseFolder() {
	return new Promise((resolve) => {
		const input = Object.assign(document.createElement("input"), { type: "file", webkitdirectory: true, multiple: true });
		input.addEventListener("change", () => resolve([...input.files]), { once: true });
		input.addEventListener("cancel", () => resolve(null), { once: true });
		input.click();
	});
}

function chooseFiles(accept) {
	return new Promise((resolve) => {
		const input = Object.assign(document.createElement("input"), { type: "file", accept, multiple: true });
		input.addEventListener("change", () => resolve([...input.files]), { once: true });
		input.addEventListener("cancel", () => resolve(null), { once: true });
		input.click();
	});
}

const fileEntry = (f) => ({ path: f.webkitRelativePath || f.name, size: f.size, bytes: async () => new Uint8Array(await f.arrayBuffer()) });

const picturesAndFiles = (n) => (n === 1 ? "1 picture or file" : `${n} pictures and files`);

const canPickFolders = () => "webkitdirectory" in document.createElement("input") && !/iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

// A .zip's files as entries ({ path, size, bytes() }); zips inside it (Notion
// splits big exports that way) are opened too. null if it isn't a zip.
async function zipEntries(file) {
	const { default: JSZip } = await import("jszip");
	const out = [];
	const open = async (data, depth) => {
		const zip = await JSZip.loadAsync(data);
		for (const e of Object.values(zip.files)) {
			if (e.dir) continue;
			if (/\.zip$/i.test(e.name) && depth < 2) await open(await e.async("uint8array"), depth + 1);
			else out.push({ path: e.name, size: e._data?.uncompressedSize || 0, bytes: () => e.async("uint8array") });
		}
	};
	try { await open(file, 0); } catch { return null; }
	return out;
}

const textOf = async (entry) => new TextDecoder().decode(await entry.bytes());

// HTML from an export as Markdown (src/convert.js), pictures on the web kept as links.
async function htmlConverter() {
	const convert = await import("./convert.js");
	return (html) => convert.htmlToMarkdown(new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body, { keepImages: true });
}

// Writes an import into the notebook: asks where, skips anything already
// there, saves the notes, uploads the attachments, and opens a report note.
// r: { source, name, folder (suggested, inside home; null = the top unless names clash),
//      notes: [{ path, text } | { path, bytes } | { path, board: folder of notes it shows }],
//      files: [{ path, bytes: () => bytes }], skipped, plugins, remarks, confirmNote }
// Paths are inside the folder the import goes into; from (optional) is the
// file's name in the export, for the report.
async function writeImport(r) {
	const ob = await import("./imports.js");
	const skipped = [...(r.skipped || [])];
	if (!r.notes.length && !r.files.length) return toast(`There's nothing to import in that ${r.source} export.`, 6000);
	if (r.files.length && !navigator.onLine) return toast("Importing pictures and files needs a connection.", 6000);
	if (r.files.length && !attachmentsLoaded) await refreshAttachments();
	const list = visible(), home = commonFolder(list);
	const existing = new Set([...list.map((n) => n.path), ...attachments.map((f) => f.path)].map((p) => p.toLowerCase()));
	const all = [...r.notes, ...r.files];
	const suggest = r.folder ?? (all.some((n) => existing.has((home + n.path).toLowerCase())) ? r.name : "");
	let target = prompt(`Import “${r.name}” into which folder? Leave it empty for the top of the notebook.`, suggest);
	if (target == null) return;
	target = target.trim().replace(/^\/+|\/+$/g, "");
	target = home + (target ? target + "/" : "");

	const there = (n) => existing.has((target + n.path).toLowerCase());
	for (const n of all) if (there(n)) skipped.push({ path: n.from || n.path, why: "the notebook already has a file there, so it's left as it is" });
	const notesIn = r.notes.filter((n) => !there(n)), filesIn = r.files.filter((n) => !there(n));
	const boards = notesIn.filter((n) => /\.board$/i.test(n.path)).length, tmpl = notesIn.filter((n) => n.path.startsWith("_templates/")).length;
	if (!notesIn.length && !filesIn.length) return toast(`Everything in “${r.name}” is already in ${folderLabel(target)}.`, 6000);
	const counts = [ob.plural(notesIn.length - boards - tmpl, "note"), boards && ob.plural(boards, "board"), tmpl && ob.plural(tmpl, "template"), filesIn.length && picturesAndFiles(filesIn.length)].filter(Boolean);
	if (!confirm(`Import “${r.name}” into ${folderLabel(target)}?\n\n` + counts.map((s) => "• " + s).join("\n") + "\n\n" +
		(r.confirmNote ? r.confirmNote + " " : "") + (skipped.length ? `${ob.plural(skipped.length, "other file")} can't come in. ` : "") + "A note listing what came in, and what didn't, opens when it's done.")) return;

	const note = toast(`Importing ${notesIn.length} notes…`, 60 * 60000);
	try {
		let i = 0;
		for (const n of notesIn) {
			if (++i % 50 === 0) note.set(`Importing: ${i} of ${notesIn.length} notes…`);
			const path = target + n.path;
			if (n.bytes) await change(path, () => ({ path, bytes: n.bytes, binary: true, base: null, dirty: true, deleted: false }));
			else {
				const text = n.board != null ? starterBase(target + n.board, notesIn.filter((m) => m.path.startsWith(n.board) && m.text).slice(0, 200).map((m) => m.text)) : n.text;
				await change(path, () => ({ path, text, base: null, dirty: true, deleted: false }));
			}
		}
		renderTree();
		scheduleSync();
		let files = 0;
		for (const f of filesIn) {
			note.set(`Importing: ${files + 1} of ${filesIn.length} pictures and files…`);
			const path = target + f.path;
			try {
				const bytes = await f.bytes();
				if (bytes.length > ob.MAX_FILE) { skipped.push({ path: f.from || f.path, why: "bigger than 20 MB" }); continue; }
				const added = await remote.uploadAttachment(path, new Blob([bytes], { type: attachmentType(path) }));
				if (!added) { skipped.push({ path: f.from || f.path, why: "the notebook already has a file there, so it's left as it is" }); continue; }
				attachments = [...attachments.filter((x) => x.path !== path), added];
				files++;
			} catch (e) {
				if (e instanceof AuthError) throw e;
				skipped.push({ path: f.from || f.path, why: "couldn't upload it (" + e.message + ")" });
			}
		}
		if (files) meta.set("attachments", attachments).catch(() => {});
		const written = new Set(notesIn.map((n) => n.path));
		const date = isoDate(new Date());
		const summary = ob.report({
			source: r.source, name: r.name, date, target, skipped, remarks: r.remarks,
			plugins: (r.plugins || []).filter((p) => written.has(p.path)),
			done: { notes: notesIn.length - boards - tmpl, boards, templates: tmpl, files },
		});
		const at = await addNote(target, `${r.source} import ${date}`, summary);
		note.close();
		vaultTouched();
		toast(`Imported “${r.name}”: ${ob.plural(notesIn.length, "note")}` + (files ? ` and ${picturesAndFiles(files)}` : "") + ".", 6000);
		showAdded(target, at);
	} catch (e) {
		note.close();
		if (e instanceof AuthError) return signOut(SIGNED_OUT);
		toast("The import stopped: " + e.message + ". Notes already in stay; importing again skips them.", 10000);
		renderTree();
		scheduleSync();
	}
}

// Obsidian (src/obsidianimport.js): the vault's folder, or a .zip of it.
function importObsidian() {
	const items = [
		...(canPickFolders() ? [{ label: "Choose the vault's folder", detail: "on this computer", run: () => chooseFolder().then((files) => files?.length && importVault(files.map(fileEntry))) }] : []),
		{ label: "Choose a .zip of the vault", detail: "zip the vault's folder first", run: () => chooseFile(".zip,application/zip").then(async (f) => {
			if (!f) return;
			const entries = await zipEntries(f);
			if (!entries) return toast("That isn't a .zip file wr1t3r can open.", 6000);
			importVault(entries, f.name);
		}) },
	];
	openPalette({ placeholder: "Import an Obsidian vault from…", items });
}

async function importVault(picked, zipName = "") {
	const ob = await import("./obsidianimport.js");
	const { name: vaultName, entries } = ob.vaultRoot(picked, zipName);
	const byPath = new Map(entries.map((e) => [e.path, e]));
	const json = async (p) => { try { return JSON.parse(await textOf(byPath.get(p))); } catch { return null; } };
	const paths = [...byPath.keys()];
	const templates = ob.templatesFolderOf(paths, {
		templates: byPath.has(".obsidian/templates.json") ? await json(".obsidian/templates.json") : null,
		templater: byPath.has(".obsidian/plugins/templater-obsidian/data.json") ? await json(".obsidian/plugins/templater-obsidian/data.json") : null,
	});
	const plan = ob.planVault(paths, { sizes: new Map(entries.map((e) => [e.path, e.size])), templates });
	if (!plan.notes.length && !plan.files.length) return toast("There are no notes in that folder. Pick the vault's own folder, the one with .obsidian in it.", 8000);
	const note = toast(`Reading ${plan.notes.length} notes…`, 60 * 60000);
	const texts = new Map(), raw = new Map();
	for (const n of plan.notes) {
		const bytes = await byPath.get(n.from).bytes();
		const t = ob.noteText(bytes);
		if (t == null) raw.set(n.from, bytes); else texts.set(n.from, t);
	}
	note.close();
	const edited = ob.followRenames(plan, texts);
	const notes = plan.notes.map((n) => (raw.has(n.from) ? { from: n.from, path: n.to, bytes: raw.get(n.from) } : { from: n.from, path: n.to, text: edited.get(n.to) }));
	return writeImport({
		source: "Obsidian", name: vaultName || "the vault", folder: null, notes,
		files: plan.files.map((f) => ({ from: f.from, path: f.to, bytes: byPath.get(f.from).bytes })),
		skipped: plan.skipped,
		plugins: notes.filter((n) => n.text).map((n) => ({ path: n.path, features: ob.pluginFeatures(n.text) })).filter((p) => p.features.length),
		remarks: plan.hidden ? [`Left out ${plan.hidden} file${plan.hidden === 1 ? "" : "s"} in hidden folders: Obsidian's settings (.obsidian), its trash (.trash) and the like.`] : [],
		confirmNote: "Notes come in exactly as they are, with .base files as boards. Obsidian's settings and trash stay behind.",
	});
}

// Notion (src/notionimport.js): its "Markdown & CSV" export, a .zip.
async function importNotion() {
	const f = await chooseFile(".zip,application/zip");
	if (!f) return;
	const picked = await zipEntries(f);
	if (!picked) return toast("That isn't a .zip file wr1t3r can open. In Notion, export as “Markdown & CSV” and pick the .zip it saves.", 8000);
	const [{ vaultRoot }, notion] = await Promise.all([import("./obsidianimport.js"), import("./notionimport.js")]);
	const { entries } = vaultRoot(picked);
	const byPath = new Map(entries.map((e) => [e.path, e]));
	const texts = new Map();
	for (const e of entries) if (/\.md$/i.test(e.path)) texts.set(e.path, await textOf(e));
	let r;
	try { r = notion.readNotion([...byPath.keys()], texts); } catch (e) { return toast(e.message, 8000); }
	return writeImport({
		source: "Notion", name: "Notion", folder: "Notion", ...r,
		files: r.files.map((x) => ({ ...x, bytes: byPath.get(x.from).bytes })),
		confirmNote: "Pages lose Notion's ID codes, and databases become boards.",
	});
}

// WordPress (src/wordpressimport.js): Tools > Export's .xml file.
async function importWordPress() {
	const f = await chooseFile(".xml,text/xml,application/xml");
	if (!f) return;
	const [wp, toMarkdown] = await Promise.all([import("./wordpressimport.js"), htmlConverter()]);
	let r;
	try { r = wp.readWordPress(await f.text(), toMarkdown); } catch (e) { return toast(e.message, 8000); }
	return writeImport({ source: "WordPress", folder: r.name, files: [], ...r, confirmNote: "Pictures in posts stay linked to the site." });
}

// Evernote (src/evernoteimport.js): one or more .enex files, a notebook each.
async function importEvernote() {
	const picked = await chooseFiles(".enex");
	if (!picked?.length) return;
	const [en, toMarkdown] = await Promise.all([import("./evernoteimport.js"), htmlConverter()]);
	const out = { notes: [], files: [], skipped: [], plugins: [] };
	const taken = new Set();
	const note = toast(`Reading ${picked.length} notebook${picked.length === 1 ? "" : "s"}…`, 60 * 60000);
	try {
		for (const f of picked) {
			const r = en.readEnex(await f.text(), f.name.replace(/\.enex$/i, ""), toMarkdown, taken);
			for (const k of Object.keys(out)) out[k].push(...r[k]);
		}
	} catch (e) {
		note.close();
		return toast(e.message, 8000);
	}
	note.close();
	return writeImport({
		source: "Evernote", name: picked.length === 1 ? picked[0].name.replace(/\.enex$/i, "") : "Evernote", folder: "Evernote", ...out,
		files: out.files.map((x) => ({ path: x.path, bytes: () => x.bytes })),
		confirmNote: "Each notebook gets a folder, with its pictures and attachments in an attachments folder inside it.",
	});
}

// Scrivener (src/scrivenerimport.js): the project's .scriv folder, or a .zip of it.
// On a Mac the .scriv is a package the folder picker won't open, so it's zipped first.
function importScrivener() {
	const items = [
		...(canPickFolders() ? [{ label: "Choose the project's .scriv folder", detail: "Windows; on a Mac, zip it first", run: () => chooseFolder().then((files) => files?.length && importScrivenerFrom(files.map(fileEntry))) }] : []),
		{ label: "Choose a .zip of the project", detail: "on a Mac, right-click the .scriv and pick Compress", run: () => chooseFile(".zip,application/zip").then(async (f) => {
			if (!f) return;
			const entries = await zipEntries(f);
			if (!entries) return toast("That isn't a .zip file wr1t3r can open.", 6000);
			importScrivenerFrom(entries, f.name);
		}) },
	];
	openPalette({ placeholder: "Import a Scrivener project from…", items });
}

async function importScrivenerFrom(picked, zipName = "") {
	const [{ vaultRoot }, scriv] = await Promise.all([import("./obsidianimport.js"), import("./scrivenerimport.js")]);
	const { name, entries } = vaultRoot(picked, zipName);
	const byPath = new Map(entries.map((e) => [e.path, e]));
	// RTF is read one character per byte (src/rtf.js decodes its escapes); the rest is UTF-8.
	const rtf = new TextDecoder("windows-1252"), utf8 = new TextDecoder();
	const texts = new Map();
	const wanted = entries.filter((e) => /\.(rtf|txt|scrivx|comments|xml)$/i.test(e.path) && !/(^|\/)snapshots\/|\.snapshots\//i.test(e.path));
	const note = toast(`Reading ${wanted.length} files…`, 60 * 60000);
	try {
		for (const e of wanted) texts.set(e.path, (/\.rtf$/i.test(e.path) ? rtf : utf8).decode(await e.bytes()));
	} finally {
		note.close();
	}
	let r;
	try { r = scriv.readScrivener([...byPath.keys()], (p) => texts.get(p) ?? null, name); } catch (e) { return toast(e.message, 8000); }
	return writeImport({
		source: "Scrivener", folder: r.name, ...r,
		files: r.files.map((x) => ({ path: x.path, from: x.from, bytes: x.bytes ? () => x.bytes : byPath.get(x.from).bytes })),
		confirmNote: "The binder becomes folders in the same order, ready for the storyboard, outliner and compile. Synopses, labels, status and keywords become properties.",
	});
}

// Day One (src/dayoneimport.js): its JSON export, a .zip (or just the .json).
async function importDayOne() {
	const f = await chooseFile(".zip,.json,application/zip,application/json");
	if (!f) return;
	let entries = /\.json$/i.test(f.name) ? [{ path: f.name, size: f.size, bytes: async () => new Uint8Array(await f.arrayBuffer()) }] : await zipEntries(f);
	if (!entries) return toast("That isn't a .zip file wr1t3r can open. In Day One, export as JSON and pick the .zip it saves.", 8000);
	const [{ vaultRoot }, dayone] = await Promise.all([import("./obsidianimport.js"), import("./dayoneimport.js")]);
	entries = vaultRoot(entries).entries;
	const byPath = new Map(entries.map((e) => [e.path, e]));
	const journals = entries.filter((e) => /^[^/]+\.json$/i.test(e.path));
	if (!journals.length) return toast("There's no journal in that file. In Day One, export as JSON and pick the .zip it saves.", 8000);
	const out = { notes: [], files: [], skipped: [] };
	const taken = new Set();
	try {
		for (const j of journals) {
			const name = j.path.replace(/\.json$/i, "");
			const r = dayone.readDayOne(JSON.parse(await textOf(j)), name, (p) => byPath.has(p), { base: journals.length > 1 ? name + "/" : "", taken });
			for (const k of Object.keys(out)) out[k].push(...r[k]);
		}
	} catch (e) {
		return toast(e instanceof SyntaxError ? "That journal file couldn't be read." : e.message, 8000);
	}
	return writeImport({
		source: "Day One", name: journals.length === 1 ? journals[0].path.replace(/\.json$/i, "") : "Day One", folder: "journal", ...out,
		files: out.files.map((x) => ({ ...x, bytes: byPath.get(x.from).bytes })),
		confirmNote: "Each entry becomes a note named by its date, with its photos alongside.",
	});
}

// ---- uploads -------------------------------------------------------------------

// Uploads and clippings become notes here.

// Saves a new note under folder, numbering the name if it's taken.
async function addNote(folder, noteName, text) {
	const base = folder + noteName;
	let path = base + ".md";
	for (let n = 2; taken(path); n++) path = `${base} ${n}.md`;
	await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
	return path;
}

function showAdded(folder, path) {
	// The folder and every folder above it, so the new note shows in the sidebar.
	for (let i = folder.indexOf("/"); i >= 0; i = folder.indexOf("/", i + 1)) openFolders.add(folder.slice(0, i + 1));
	writeJSON(OPEN_KEY, [...openFolders]);
	openNote(path);
	renderStatus();
	scheduleSync(0);
}

async function upload(files) {
	if (!files.length) return;
	toast(`Converting ${files.length} file${files.length === 1 ? "" : "s"}…`, 60000);
	let convert;
	try {
		convert = await import("./convert.js");
	} catch {
		return toast("The converter isn't on this device yet. Try again once you're online.");
	}
	const done = [], failed = [];
	for (const file of files) {
		try {
			const { markdown, notes } = await convert.toMarkdown(file);
			const path = await addNote(ownFolder("uploads"), convert.noteName(file.name), convert.withFrontmatter(markdown, file.name));
			done.push({ path, notes });
		} catch (e) {
			failed.push(`${file.name}: ${e.message}`);
		}
	}
	const parts = [];
	if (done.length) parts.push(`Added ${done.length} note${done.length === 1 ? "" : "s"} to ${folderLabel(ownFolder("uploads"))}.`);
	for (const d of done) if (d.notes.length) parts.push(`${name(d.path)}: ${d.notes.join(", ")}.`);
	if (failed.length) parts.push(`Couldn't convert ${failed.join("; ")}.`);
	toast(parts.join(" "), failed.length ? 10000 : 6000);
	if (done.length) showAdded(ownFolder("uploads"), done[done.length - 1].path);
}

async function clipPage(url) {
	url = (url || "").trim();
	if (!url) return;
	if (!/^https?:\/\//i.test(url)) url = "https://" + url;
	// Only the Worker can fetch another site's page; the bookmarklet carries it.
	if (onDropbox) return toast("Clip pages with the Clip to wr1t3r bookmarklet in Settings > Sync and files.", 8000);
	if (!navigator.onLine) return toast("Clipping needs a connection.");
	toast("Clipping…", 60000);
	try {
		const { clip } = await import("./clip.js");
		await saveClip(await clip(url));
	} catch (e) {
		if (e instanceof AuthError) return signOut(SIGNED_OUT);
		toast("Couldn't clip that: " + e.message, 8000);
	}
}

// A page the bookmarklet brought in (#clip-page=). Anyone can make such a
// link, so it's only saved once you say so.
async function clipCarried(payload) {
	try {
		const [{ readPayload }, { clipHtml }] = await Promise.all([import("./clippayload.js"), import("./clip.js")]);
		const page = await readPayload(payload);
		const c = clipHtml(page.html, page.url, { selection: page.selection });
		if (!confirm(`Save “${c.title}”${page.selection ? " (the selected part)" : ""} from ${new URL(page.url).hostname} to ${folderLabel(ownFolder("clippings"))}?`)) return;
		await saveClip(c);
	} catch (e) {
		toast("Couldn't clip that: " + e.message, 8000);
	}
}

// Reader's Send to wr1t3r opens wr1t3r at #news=<payload>: a story's who,
// what, when, where, why and how from Reader's AI, and its sources, made a
// draft journal post (src/newspost.js). Like a clip, anyone can make such a
// link, so it's only made once you say so.
function newsFromHash() {
	const m = location.hash.match(/^#news=(.+)$/);
	if (!m) return false;
	history.replaceState(null, "", location.pathname);
	newsPost(m[1]);
	return true;
}

async function newsPost(payload) {
	try {
		const np = await import("./newspost.js");
		const news = await np.readNews(payload);
		const outlets = [...new Set(news.sources.map((s) => s.outlet).filter(Boolean))];
		const paths = visible().map((n) => n.path);
		const tmpl = findTemplate(paths, JOURNAL_TEMPLATE);
		const folder = (tmpl ? tmpl.root : commonFolder(visible())) + "journal/";
		if (!confirm(`Make a journal post in ${folderLabel(folder)} about “${news.headline}”${outlets.length ? ` (from ${outlets.join(", ")})` : ""}?`)) return;
		const date = new Date();
		const title = news.headline.replaceAll('"', "'");
		const fm = tmpl ? renderTemplate(notes.get(tmpl.path).text, { title, date }).text : newNoteFrontmatter(title, date.toLocaleDateString("en-CA"));
		const path = await addNote(folder, np.newsFileName(news.headline), np.newsNote(news, fm));
		toast(`Made “${name(path)}”. Your commentary goes between the summary and the sources.`, 6000);
		showAdded(folder, path);
		// The cursor where the commentary goes.
		if (editor.path === path && !editor.view.state.readOnly) {
			editor.view.dispatch({ selection: { anchor: Math.min(np.commentaryAt(editor.text()), editor.view.state.doc.length) }, scrollIntoView: true });
			editor.view.focus();
		}
		scheduleSync();
	} catch (e) {
		toast("Couldn't make that post: " + e.message, 8000);
	}
}

async function saveClip(c) {
	const { noteName } = await import("./convert-text.js");
	const path = await addNote(ownFolder("clippings"), noteName(c.title), c.text);
	toast(`Clipped “${name(path)}” to ${folderLabel(ownFolder("clippings"))}.`);
	showAdded(ownFolder("clippings"), path);
}

// Media notes (src/media.js, worker/media.js): the kinds this Worker can look
// up, remembered so the commands are there offline too.
const MEDIA_KEY = "wr1t3r-media-kinds";
let mediaKinds = readJSON(MEDIA_KEY, []);
// Media lookups through the Worker, or with no Worker the same code in the
// page (src/mediahere.js).
const mediaSource = () => (onDropbox ? import("./mediahere.js").then((m) => m.mediaHere) : Promise.resolve(api));
async function loadMediaKinds() {
	try {
		mediaKinds = await (await mediaSource()).mediaKinds();
		writeJSON(MEDIA_KEY, mediaKinds);
	} catch {}
}

const MEDIA_COMMANDS = { movie: "movie/TV", anime: "anime", book: "book", music: "music", game: "game", comic: "comic", podcast: "podcast" };

// The cover picker for the open log: covers found by its title (and artist,
// author or year), the same choices a new log gets.
async function chooseLogCover() {
	const path = editor.path, n = path && notes.get(path);
	if (!n || n.binary || n.deleted) return toast("Open a log to choose its cover.");
	const q = coverQuery(path, parseFrontmatter(n.text || ""), mediaKinds);
	if (!q) return toast("Covers can be chosen for notes in the log folders (books, movies and TV, music, games, podcasts).");
	if (!navigator.onLine) return toast("Finding covers needs a connection.");
	const note = toast(`Finding covers for “${q.title}”…`, 60000);
	let covers;
	try {
		covers = await (await mediaSource()).mediaFindCovers(q.kind, q.title, q.creator, q.year);
	} catch (e) {
		if (e instanceof AuthError) return signOut(SIGNED_OUT);
		return toast("Couldn't look for covers: " + e.message, 8000);
	} finally {
		note.close();
	}
	const picked = await coverDialog(covers);
	if (picked == null) return;
	await dataviewVault.write(path, (t) => setProperty(t, "coverImage", picked));
	scheduleSync();
}

// Music logs with no cover get the first one found for their album and artist.
async function fillMusicCovers() {
	const folder = mediaKinds.find((k) => k.kind === "music")?.folder;
	if (!folder) return toast("Music lookups aren't loaded yet; try again in a moment.");
	const empty = (v) => !String((Array.isArray(v) ? v[0] : v) ?? "").trim();
	const todo = visible().filter((n) => !n.binary && /\.md$/i.test(n.path) && n.path.toLowerCase().startsWith(folder.toLowerCase().replace(/\/*$/, "/")))
		.map((n) => ({ path: n.path, q: coverQuery(n.path, parseFrontmatter(n.text || ""), mediaKinds), props: parseFrontmatter(n.text || "") }))
		.filter((x) => x.q && empty(x.props.coverImage) && empty(x.props.cover));
	if (!todo.length) return toast("Every music log has a cover.");
	if (!navigator.onLine) return toast("Finding covers needs a connection.");
	if (!confirm(`Look up covers for ${todo.length} music log${todo.length === 1 ? "" : "s"} with none?\n\nEach gets the first cover found for its album and artist (MusicBrainz, Cover Art Archive, then iTunes). Choose a cover for this log changes one you don't like.`)) return;
	const source = await mediaSource();
	const note = toast(`Finding covers: 0 of ${todo.length}…`, 10 * 60000);
	const missed = [];
	try {
		for (let i = 0; i < todo.length; i++) {
			note.set(`Finding covers: ${i + 1} of ${todo.length}…`);
			const { path, q } = todo[i];
			try {
				const [cover] = await source.mediaFindCovers("music", q.title, q.creator, q.year);
				if (cover) await dataviewVault.write(path, (t) => setProperty(t, "coverImage", cover));
				else missed.push(q.title);
			} catch (e) {
				if (e instanceof AuthError) return signOut(SIGNED_OUT);
				missed.push(q.title);
			}
		}
	} finally {
		note.close();
	}
	scheduleSync();
	const found = todo.length - missed.length;
	toast(`Found covers for ${found} of ${todo.length} music log${todo.length === 1 ? "" : "s"}.` + (missed.length ? ` None found for: ${missed.slice(0, 6).join(", ")}${missed.length > 6 ? "…" : ""}` : ""), 10000);
	folderTouched();
}

// Every book log with no appeal terms gets them from the Worker's model
// (src/appealfill.js, worker/appeal.js). A book the model doesn't know stays empty.
async function fillBookAppeal() {
	if (onDropbox) return toast("Appeal terms come from the wr1t3r server, which this notebook doesn't use.");
	const folder = mediaKinds.find((k) => k.kind === "book")?.folder;
	if (!folder) return toast("Book lookups aren't loaded yet; try again in a moment.");
	const { appealRequest, withAppeal } = await import("./appealfill.js");
	const inFolder = (p) => p.toLowerCase().startsWith(folder.toLowerCase().replace(/\/*$/, "/"));
	const todo = visible().filter((n) => !n.binary && /\.md$/i.test(n.path) && inFolder(n.path))
		.map((n) => ({ path: n.path, book: appealRequest(n.text || "") })).filter((x) => x.book);
	logInfo(`Book folder: ${folder}. ${todo.length} log${todo.length === 1 ? "" : "s"} with a title, an author and no appeal terms.`);
	if (!todo.length) return toast("Every book log has appeal terms.");
	if (!navigator.onLine) return toast("Appeal terms need a connection.");
	if (!confirm(`Look up appeal terms for ${todo.length} book log${todo.length === 1 ? "" : "s"} with none?\n\nPacing, tone, writing style, characters and storyline, picked by a model from a fixed list of readers' advisory terms. A book it doesn't know is left empty. Logs with any of these already filled in are skipped.`)) return;
	const note = toast(`Appeal terms: 0 of ${todo.length}…`, 30 * 60000);
	const missed = [];
	try {
		for (let i = 0; i < todo.length; i++) {
			note.set(`Appeal terms: ${i + 1} of ${todo.length}…`);
			const { path, book } = todo[i];
			try {
				const { appeal, model, reason } = await api.mediaAppeal(book);
				if (appeal) {
					await dataviewVault.write(path, (t) => withAppeal(t, appeal));
					logInfo(`${book.title}: ${Object.entries(appeal).map(([k, v]) => `${k} ${v.join(", ")}`).join("; ")} (${model})`);
				} else {
					missed.push(book.title);
					logInfo(`${book.title}: no terms (${reason || `${model} didn't know this book`})`);
				}
			} catch (e) {
				if (e instanceof AuthError) return signOut(SIGNED_OUT);
				logError(book.title, e);
				// No model on the Worker (501) or its Anthropic key was refused (503):
				// every other book would fail the same way.
				if (e.status === 501 || e.status === 503) return toast(e.message, 15000);
				missed.push(book.title);
			}
		}
	} finally {
		note.close();
	}
	scheduleSync();
	const found = todo.length - missed.length;
	toast(`Added appeal terms to ${found} of ${todo.length} book log${todo.length === 1 ? "" : "s"}.` + (missed.length ? ` None for: ${missed.slice(0, 6).join(", ")}${missed.length > 6 ? "…" : ""}` : ""), 10000);
	folderTouched();
}

// Media logs whose properties have HTML codes from a bookstore ("A Winter&#39;s
// Promise") get the real characters back, and a file named from the title is
// renamed to match, with links to it updated (src/entityfix.js).
async function fixMediaEntities() {
	const folders = [...new Set(mediaKinds.map((k) => k.folder).filter(Boolean))].map((f) => f.toLowerCase().replace(/\/*$/, "/"));
	if (!folders.length) return toast("Media lookups aren't loaded yet; try again in a moment.");
	const { fixEntities, fixedPath } = await import("./entityfix.js");
	const todo = visible().filter((n) => !n.binary && /\.md$/i.test(n.path) && folders.some((f) => n.path.toLowerCase().startsWith(f)))
		.map((n) => ({ path: n.path, fix: fixEntities(n.text || "") })).filter((x) => x.fix);
	logInfo(`Media folders: ${folders.join(", ")}. ${todo.length} log${todo.length === 1 ? "" : "s"} with HTML codes in their properties.`);
	if (!todo.length) return toast("No media log has HTML codes in its properties.");
	if (!confirm(`Fix HTML codes (like &#39; and &amp;) in ${todo.length} media log${todo.length === 1 ? "" : "s"}?\n\nTheir properties get the real characters back, and a file named from its title is renamed to match, with links to it updated.`)) return;
	const paths = visible().map((n) => n.path), moved = new Map();
	let renamed = 0;
	for (const { path, fix } of todo) {
		await dataviewVault.write(path, () => fix.text);
		const to = fixedPath(path, fix.title.before, fix.title.after);
		if (!to || path === editor.path || (taken(to) && to.toLowerCase() !== path.toLowerCase())) {
			logInfo(`${fix.title.after || path}: properties fixed${to ? ` (not renamed: ${path === editor.path ? "it's open" : "that name is taken"})` : ""}`);
			continue;
		}
		for (const p of visible().map((n) => n.path)) {
			const n = notes.get(p), t = n?.text;
			if (!t || n.binary || p === path || (!t.includes("[[") && !t.includes("]("))) continue;
			const ch = renameEdits(t, p, path, to, paths);
			if (ch.length) await dataviewVault.write(p, (cur) => applyChanges(cur, renameEdits(cur, p, path, to, paths)));
		}
		const text = notes.get(path).text;
		await change(to, (cur) => ({ path: to, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		await change(path, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
		await versions.move(path, to);
		tabs = tabs.map((p) => (p === path ? to : p));
		moved.set(path, to);
		renamed++;
		logInfo(`${fix.title.after}: properties fixed, renamed to ${to.slice(to.lastIndexOf("/") + 1)}`);
	}
	if (moved.size) { saveTabs(); await followPins(moved, paths); }
	renderTree();
	scheduleSync();
	toast(`Fixed HTML codes in ${todo.length} media log${todo.length === 1 ? "" : "s"}${renamed ? `, ${renamed} renamed to match` : ""}.`, 10000);
	folderTouched();
}

// kind: the new-note kind this was started from, so "Start blank" can make
// that kind's note from its template instead.
async function newMediaNote(k, kind = null) {
	if (!navigator.onLine) return toast("Media lookups need a connection.");
	let progress = null;
	try {
		const made = await makeMediaNote(k, await mediaSource(), (text) => {
			if (text) progress ? progress.set(text) : (progress = toast(text, 60000));
			else { progress?.close(); progress = null; }
		}, { blank: kind ? `Start a blank ${kind.label.replace(/^New /, "")}` : null });
		if (!made) return;
		if (made.blank) return newKindNote(kind, { blank: true });
		const path = await addNote(made.folder, made.name, withTitleHeading(made.text, made.name));
		toast(`Made “${name(path)}”.`);
		showAdded(made.folder, path);
	} catch (e) {
		if (e instanceof AuthError) return signOut(SIGNED_OUT);
		toast("Couldn't make that note: " + e.message, 8000);
	} finally {
		progress?.close();
	}
}

// The bookmarklet (Settings > Sync and files) opens wr1t3r at
// #clip-page=<the page>. Older ones on the Worker build send #clip=<address>.
function clipFromHash() {
	const m = location.hash.match(/^#clip(-page)?=(.+)$/);
	if (!m) return false;
	history.replaceState(null, "", location.pathname);
	if (m[1]) clipCarried(m[2]);
	else clipPage(decodeURIComponent(m[2]));
	return true;
}

// ---- small things ----------------------------------------------------------------

// Notices (messages, calendar reminders, the focus timer) stack in one corner,
// above the last sync time, newest at the bottom; each goes after ms or with
// its ×. The same text again just stays up longer. Returns { set, close }.
const MAX_NOTICES = 4;
function toast(text, ms = 4000, title = "") {
	logNotice(title ? `${title}: ${text}` : text);
	const list = $("noticeList");
	let el = [...list.children].find((n) => n.dataset.text === title + "\n" + text);
	if (!el) {
		el = document.createElement("div");
		el.className = "notice";
		const body = document.createElement("div");
		body.className = "notice-text";
		const x = document.createElement("button");
		x.type = "button";
		x.className = "notice-x";
		x.setAttribute("aria-label", "Dismiss");
		x.textContent = "×";
		x.addEventListener("click", () => close());
		el.append(body, x);
		list.append(el);
		while (list.children.length > MAX_NOTICES) list.firstElementChild.remove();
	}
	const set = (t) => {
		el.dataset.text = title + "\n" + t;
		const body = el.querySelector(".notice-text");
		body.textContent = "";
		if (title) body.append(Object.assign(document.createElement("strong"), { textContent: title }), document.createElement("br"));
		body.append(t);
	};
	const close = () => { clearTimeout(el.timer); el.remove(); };
	set(text);
	clearTimeout(el.timer);
	el.timer = setTimeout(close, ms);
	return { set, close };
}

async function signOut(message) {
	if (pending() && !confirm(`${pending()} change(s) haven't reached the vault yet and will be lost. Sign out anyway?`)) return;
	setToken("");
	forgetDropbox();
	forgetNextcloud();
	writeJSON(NC_CAL_KEY, null); // the calendar's own Nextcloud sign-in too
	if (onDrive) await forgetGoogle();
	if (onFolder) await meta.set(FOLDER_KEY, null).catch(() => {});
	setStorageKind("worker");
	await local.clear();
	if (message) sessionStorage.setItem("wr1t3r-msg", message);
	location.replace(location.pathname);
}

// ---- display settings (same choices and storage keys style as Reader) -----------

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
let fontSize = clamp(Number(readRaw("wr1t3rFontSize")) || 19, 14, 30);

function readRaw(key) {
	try { return localStorage.getItem(key); } catch { return null; }
}
function storeRaw(key, value) {
	try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch {}
}

function applyTheme() {
	const root = document.documentElement;
	const { family, mode } = readTheme(readRaw("wr1t3rThemeFamily"), readRaw("wr1t3rTheme"));
	const attr = themeAttr(family, mode, matchMedia("(prefers-color-scheme: dark)").matches);
	if (attr) root.setAttribute("data-theme", attr); else root.removeAttribute("data-theme");
	const tones = readTones(readRaw("wr1t3rColors"));
	if (tones === "rainbow") root.removeAttribute("data-colors"); else root.setAttribute("data-colors", tones);
	const headings = readHeadings(readRaw("wr1t3rHeadings"));
	if (headings === "level") root.setAttribute("data-headings", "level"); else root.removeAttribute("data-headings");
	const outline = readOutline(readRaw("wr1t3rOutline"));
	if (outline === "bold") root.setAttribute("data-outline", "bold"); else root.removeAttribute("data-outline");
	const mx = readMixtape(readRaw("wr1t3rMixtape"));
	for (const [k, v] of Object.entries(mixtapeVars(mx))) family === "mixtape" ? root.style.setProperty(k, v) : root.style.removeProperty(k);
	$("mixtapeBox").hidden = family !== "mixtape";
	for (const k of MIXTAPE_KEYS) $("mx-" + k).value = mx[k];
	const ratio = contrast(mx.bg, mx.fg);
	$("mxWarn").hidden = ratio >= 4.5;
	$("mxWarn").textContent = `The text is hard to read on this background (contrast ${ratio.toFixed(1)} to 1; aim for 4.5 or more).`;
	document.querySelectorAll("#colorTones button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tones === tones)));
	document.querySelectorAll("#headingTones button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.headings === headings)));
	document.querySelectorAll("#outlineTones button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.outline === outline)));
	rerunDataview();
	$("themeFamilies").value = family;
	document.querySelectorAll("#themes button").forEach((b) => {
		// Monokai and SynthWave '84 are dark only, Mixtape whatever its
		// background is.
		const oneMode = family === "monokai" || family === "synthwave" || family === "mixtape";
		b.setAttribute("aria-pressed", String(!oneMode && b.dataset.theme === mode));
		b.disabled = oneMode;
	});
	// index.html has a light and a dark one for the first draw; once a theme
	// is applied both follow it.
	const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
	for (const meta of document.querySelectorAll("meta[name=theme-color]")) meta.content = bg;
}

// The editor's font (Settings > Appearance), per device.
const FONTS = {
	serif: "var(--serif)",
	sans: "var(--sans)",
	mono: "var(--mono)",
	georgia: "OpenMoji, Georgia, serif",
	palatino: 'OpenMoji, "Palatino Linotype", Palatino, "Book Antiqua", serif',
	garamond: 'OpenMoji, Garamond, "EB Garamond", "Adobe Garamond Pro", serif',
	humanist: 'OpenMoji, Optima, Candara, "Avenir Next", "Noto Sans", sans-serif',
	typewriter: 'OpenMoji, "Courier Prime", "American Typewriter", "Courier New", Courier, monospace',
};
const FONT_NAMES = { serif: "Serif", sans: "Sans", mono: "Mono", georgia: "Georgia", palatino: "Palatino", garamond: "Garamond", humanist: "Humanist sans", typewriter: "Typewriter" };
let fontName = "serif", toolbarUi = null;
function applyFont(name) {
	const key = FONTS[name] ? name : "serif";
	fontName = key;
	document.documentElement.style.setProperty("--editor-font", FONTS[key]);
	$("fontPick").value = key;
	toolbarUi?.refreshType();
	editor?.view.requestMeasure();
}

function applySize(px) {
	fontSize = clamp(px, 14, 30);
	document.documentElement.style.setProperty("--editor-size", fontSize + "px");
	$("sizeVal").textContent = fontSize;
	toolbarUi?.refreshType();
	editor?.view.requestMeasure();
}

// The font and size, from the toolbar or Settings, kept per device.
function setFont(name) { applyFont(name); storeRaw("wr1t3rFont", fontName === "serif" ? null : fontName); }
function setSize(px) { applySize(px); storeRaw("wr1t3rFontSize", fontSize); }

// Live Preview hides markdown symbols off the cursor line. It's on unless
// "Always show" was picked on this device (wr1t3rMode = "source").
function applyMode(mode) {
	const live = mode !== "source";
	setLivePreview(editor?.view, live);
	document.querySelectorAll("#modes button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.mode === "live") === live)));
}

// Readable line length (on unless turned off): lines stop at 720px and the note
// is centered on the screen. Off, lines run the full width of the note column.
function applyLineLength(full) {
	$("app").classList.toggle("full-lines", full);
	document.querySelectorAll("#lineLength button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.lines === "full") === full)));
	editor?.view.requestMeasure();
}
// Focus mode (src/focus.js): side columns, toolbar and header fold away, the
// typing line stays centred and other paragraphs dim. Per device.
function toggleFocus(on = !$("app").classList.contains("focus-mode")) {
	$("app").classList.toggle("focus-mode", on);
	$("focusExit").hidden = !on;
	storeRaw("wr1t3rFocus", on ? "on" : null);
	setFocusMode(editor?.view, on);
	editor?.view.requestMeasure();
	if (on) editor?.view.focus();
}

function checkGrammar(view) {
	if (!view) return;
	if (!grammarOn()) { storeSetting("grammar", true); applySetting("grammar", true); }
	toast(checkNote(view) ? "Checking grammar… underlines appear paragraph by paragraph." : "Nothing to check in this note.", 3000);
}

let grammarWarned = false;
function grammarTrouble(e) {
	if (grammarWarned) return;
	grammarWarned = true;
	toast(navigator.onLine || onDropbox ? "Grammar check: " + e.message : "Grammar check needs a connection.", 4000);
	setTimeout(() => (grammarWarned = false), 60000);
}

function lookUpWord(view) {
	if (!view) return;
	// With no Worker, the page asks the dictionary services itself (src/define.js).
	lookUp(view, (w) => (onDropbox ? import("./define.js").then((d) => d.defineHere(w)) : api.define(w)), (t) => toast(t, 3000));
}

function toggleLineLength() {
	const full = !$("app").classList.contains("full-lines");
	storeRaw("wr1t3rLines", full ? "full" : null);
	applyLineLength(full);
}

// On/off typing settings, per device (on unless turned off, or off unless
// turned on when marked offByDefault): spellcheck, smart punctuation, the
// formatting toolbar, grammar check...
const ON_OFF = {
	spell: { key: "wr1t3rSpell", apply: (on) => setSpellcheck(activeView(), on) },
	smart: { key: "wr1t3rSmart", apply: (on) => setSmartPunctuation(on) },
	pairs: { key: "wr1t3rAutoClose", apply: (on) => setAutoClose(on) },
	toolbar: { key: "wr1t3rToolbar", apply: (on) => $("app").classList.toggle("no-toolbar", !on) },
	done: { key: "wr1t3rDoneDates", apply: (on) => setDoneDates(on) },
	sort: { key: "wr1t3rSortChecklists", apply: () => {} },
	grammar: { key: "wr1t3rGrammar", offByDefault: true, apply: (on) => setGrammar(activeView(), on) },
};
const settingOn = (name) => (ON_OFF[name].offByDefault ? readRaw(ON_OFF[name].key) === "on" : readRaw(ON_OFF[name].key) !== "off");
const storeSetting = (name, on) => storeRaw(ON_OFF[name].key, ON_OFF[name].offByDefault ? (on ? "on" : null) : (on ? null : "off"));
function applySetting(name, on) {
	ON_OFF[name].apply(on);
	document.querySelectorAll(`[data-setting="${name}"] button`).forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.on === "true") === on)));
}
function toggleSetting(name) {
	const on = !settingOn(name);
	storeSetting(name, on);
	applySetting(name, on);
	toast(`${{ spell: "Spellcheck", smart: "Smart punctuation", pairs: "Auto-close brackets", toolbar: "Formatting toolbar", done: "Task done dates", sort: "Sorting checklists when a note opens", grammar: "Grammar check" }[name]} ${on ? "on" : "off"}`, 2000);
}

// The settings window: tabs down the side (a list to pick from on phones),
// one pane of settings at a time, and a search box that shows matching rows
// from every pane. The last tab is remembered per device.
const SET_TAB_KEY = "wr1t3rSettingsTab";
const narrowSettings = matchMedia("(max-width: 699px)");
let settingsBack = null;

function openSettings(on, tab) {
	if (on && !$("agenda").hidden) openAgenda(false);
	const was = !$("settings").hidden;
	$("settings").hidden = !on;
	$("settingsBtn").setAttribute("aria-expanded", String(on));
	if (!on) {
		if (was) { $("setSearch").value = ""; searchSettings(""); settingsBack?.focus?.(); }
		return;
	}
	if (!was) settingsBack = document.activeElement;
	fillCalendarSetting();
	if (!cal?.calendars && calState !== "setup") loadAgenda();
	showSettingsTab(tab || readRaw(SET_TAB_KEY) || "look", !tab && narrowSettings.matches);
	// Phones skip this so the keyboard doesn't cover the list.
	if (!narrowSettings.matches) (tab ? $("setTabs").querySelector(`[aria-selected="true"]`) : $("setSearch")).focus({ preventScroll: true });
}

// Shows one pane; onPhoneList keeps the phone layout on the tab list.
function showSettingsTab(tab, onPhoneList = false) {
	const pane = document.querySelector(`.set-pane[data-tab="${tab}"]`) || document.querySelector(".set-pane");
	tab = pane.dataset.tab;
	storeRaw(SET_TAB_KEY, tab === "look" ? null : tab);
	document.querySelectorAll(".set-pane").forEach((p) => (p.hidden = p !== pane));
	document.querySelectorAll("#setTabs [data-tab]").forEach((b) => {
		b.setAttribute("aria-selected", String(b.dataset.tab === tab));
		b.tabIndex = b.dataset.tab === tab ? 0 : -1;
	});
	$("setTitle").textContent = pane.dataset.title;
	$("settings").classList.toggle("pane-open", !onPhoneList);
	if (tab === "home") renderHomeSettings();
	if (tab === "templates") renderTemplateSettings();
	if (tab === "features") renderFeatureSettings();
	if (tab === "license") renderLicenseSettings();
	if (tab === "hotkeys") renderHotkeyTab();
	if (tab === "logs") renderLogTab();
	if (tab === "sync") {
		$("setSynced").textContent = $("status").title || $("status").textContent || "Not yet this session";
		$("setStorage").textContent = onFolder ? folderPlace() : onNextcloud ? nextcloudPlace() : onDrive ? "Notes are kept in your Google Drive, in the wr1t3r folder. wr1t3r only sees files it put there itself, so add notes and pictures with Upload." : onDropbox ? `Notes are kept in your Dropbox, in ${DROPBOX_FOLDER}.` : "";
	}
	if (tab === "writing") $("setDayGoal").value = Number(readRaw("wr1t3rDayGoal")) || "";
	if (tab === "focus") markSeg("focusSeg", $("app").classList.contains("focus-mode"));
	if (tab === "sync") markSeg("ocrSeg", ocrOn());
	if (tab === "sync") { const r = readerSettings(); $("readerUrl").value = r.url === READER_DEFAULT ? "" : r.url; $("readerToken").value = r.token; }
	if (tab === "tasks") markReminders();
	$("settings").querySelector(".set-main").scrollTop = 0;
}

const markSeg = (id, on) => $(id).querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.on === "true") === on)));

// Search: every pane shows, with only the rows (a heading and what follows
// it) whose words match.
function settingRows(pane) {
	const rows = [];
	for (const el of pane.children) {
		if (el.tagName === "H2" || !rows.length) rows.push([]);
		rows[rows.length - 1].push(el);
	}
	return rows;
}
function searchSettings(q) {
	q = q.trim().toLowerCase();
	const box = $("settings");
	box.classList.toggle("searching", !!q);
	let any = false;
	for (const pane of document.querySelectorAll(".set-pane")) {
		let shown = 0;
		if (pane.dataset.tab === "hotkeys") {
			// The commands whose names match, ready to change.
			$("hotkeyFilter").value = q;
			renderHotkeyTab();
			shown = q ? $("hotkeyList").childElementCount : 1;
			pane.classList.toggle("set-hit", !!q && shown > 0);
			if (q) pane.hidden = !shown;
			if (q && shown) any = true;
			continue;
		}
		for (const row of settingRows(pane)) {
			const words = (pane.dataset.title + " " + row.map((el) => el.textContent + " " + (el.title || "") + " " + (el.getAttribute("aria-label") || "")).join(" ")).toLowerCase();
			const hit = !q || q.split(/\s+/).every((w) => words.includes(w));
			row.forEach((el) => el.classList.toggle("set-miss", !hit));
			if (hit) shown++;
		}
		pane.classList.toggle("set-hit", !!q && shown > 0);
		if (q) pane.hidden = !shown;
		if (q && shown) any = true;
	}
	if (q) { box.classList.add("pane-open"); $("setTitle").textContent = any ? "Search" : "Nothing matches"; }
	else showSettingsTab(readRaw(SET_TAB_KEY) || "look", narrowSettings.matches && !box.classList.contains("pane-open"));
}

function renderHotkeyTab() {
	const list = $("hotkeyList");
	const q = $("hotkeyFilter").value.trim().toLowerCase();
	list.replaceChildren();
	for (const c of allCommands()) {
		if (q && !(c.label + " " + (c.keywords || "")).toLowerCase().includes(q)) continue;
		const b = document.createElement("button");
		b.type = "button";
		b.className = "hotkey-row";
		const name = document.createElement("span");
		name.textContent = c.label;
		const key = document.createElement("kbd");
		key.textContent = showKey(keys.byLabel[c.label], MAC) || "—";
		b.append(name, key);
		b.addEventListener("click", () => captureHotkey(c.label));
		list.append(b);
	}
}

// Settings > Logs: what commands did, newest first (src/cmdlog.js).
let logTabWired = false;
function renderLogTab() {
	if (!logTabWired) {
		logTabWired = true;
		$("logCopy").addEventListener("click", async () => {
			try { await navigator.clipboard.writeText(logText()); toast("Copied the log."); } catch { toast("Couldn't copy; select the text instead."); }
		});
		$("logClear").addEventListener("click", () => { clearLog(); });
		onLog(() => { if (!$("settings").hidden && !document.querySelector('.set-pane[data-tab="logs"]').hidden) renderLogTab(); });
	}
	const list = $("logList");
	const all = logEntries().reverse();
	list.replaceChildren();
	if (!all.length) list.append(Object.assign(document.createElement("p"), { className: "hint", textContent: "Nothing yet. Run a command and what happens shows up here." }));
	for (const e of all) {
		const row = document.createElement("div");
		row.className = `log-row log-${e.level}`;
		const when = document.createElement("time");
		when.dateTime = e.at;
		const d = new Date(e.at);
		when.textContent = d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
		const level = document.createElement("span");
		level.className = "log-level";
		level.textContent = { run: "ran", info: "info", notice: "shown", error: "error" }[e.level] || e.level;
		const text = document.createElement("span");
		text.className = "log-text";
		text.textContent = e.text;
		row.append(when, level, text);
		list.append(row);
	}
}

function setupSettings() {
	applyTheme();
	applySize(fontSize);
	applyFont(readRaw("wr1t3rFont"));
	// Auto follows the system, so the theme and browser bar color follow it too.
	matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme());
	$("themeFamilies").addEventListener("change", (e) => {
		const family = e.target.value;
		const { mode } = readTheme(readRaw("wr1t3rThemeFamily"), readRaw("wr1t3rTheme"));
		// Mixtape's first time starts from the theme on screen.
		if (family === "mixtape" && !readRaw("wr1t3rMixtape")) {
			const cs = getComputedStyle(document.documentElement);
			const now = (name, k) => toHex(cs.getPropertyValue(name)) || MIXTAPE_DEFAULT[k];
			storeRaw("wr1t3rMixtape", JSON.stringify({ bg: now("--bg", "bg"), fg: now("--fg", "fg"), accent: now("--accent", "accent"), second: now("--f2", "second") }));
		}
		storeRaw("wr1t3rThemeFamily", family === "default" ? null : family);
		storeRaw("wr1t3rTheme", mode === "auto" ? null : mode);
		applyTheme();
	});
	$("mixtapeBox").addEventListener("input", (e) => {
		const k = e.target.id?.replace(/^mx-/, "");
		if (!MIXTAPE_KEYS.includes(k)) return;
		storeRaw("wr1t3rMixtape", JSON.stringify({ ...readMixtape(readRaw("wr1t3rMixtape")), [k]: e.target.value }));
		applyTheme();
	});
	$("colorTones").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		storeRaw("wr1t3rColors", b.dataset.tones === "rainbow" ? null : b.dataset.tones);
		applyTheme();
	});
	$("headingTones").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		storeRaw("wr1t3rHeadings", b.dataset.headings === "level" ? "level" : null);
		applyTheme();
	});
	$("outlineTones").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		storeRaw("wr1t3rOutline", b.dataset.outline === "bold" ? "bold" : null);
		applyTheme();
	});
	$("settingsBtn").addEventListener("click", (e) => { e.stopPropagation(); openSettings($("settings").hidden); });
	$("themes").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		storeRaw("wr1t3rTheme", b.dataset.theme === "auto" ? null : b.dataset.theme);
		applyTheme();
	});
	applyMode(readRaw("wr1t3rMode"));
	$("modes").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		storeRaw("wr1t3rMode", b.dataset.mode === "source" ? "source" : null);
		applyMode(b.dataset.mode);
	});
	applyLineLength(readRaw("wr1t3rLines") === "full");
	$("lineLength").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		storeRaw("wr1t3rLines", b.dataset.lines === "full" ? "full" : null);
		applyLineLength(b.dataset.lines === "full");
	});
	// Which Aa sections are unfolded, per device (Appearance until changed).
	$("setTabs").addEventListener("click", (e) => {
		const b = e.target.closest("[data-tab]");
		if (!b) return;
		$("setSearch").value = "";
		$("settings").classList.remove("searching");
		searchSettings("");
		showSettingsTab(b.dataset.tab);
	});
	$("setTabs").addEventListener("keydown", (e) => {
		const tabs = [...$("setTabs").querySelectorAll("[data-tab]")];
		const i = tabs.indexOf(document.activeElement);
		const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
		if (i < 0 || to == null) return;
		e.preventDefault();
		const t = tabs[(to + tabs.length) % tabs.length];
		t.focus();
		showSettingsTab(t.dataset.tab);
	});
	$("setSearch").addEventListener("input", (e) => searchSettings(e.target.value));
	$("setBack").addEventListener("click", () => { $("setSearch").value = ""; searchSettings(""); $("settings").classList.remove("pane-open"); });
	$("setClose").addEventListener("click", () => openSettings(false));
	$("setCloseNav").addEventListener("click", () => openSettings(false));
	$("hotkeyFilter").addEventListener("input", renderHotkeyTab);
	const saveReader = () => saveReaderSettings({ url: $("readerUrl").value, token: $("readerToken").value });
	$("readerUrl").addEventListener("change", saveReader);
	$("readerToken").addEventListener("change", saveReader);
	$("setDayGoal").addEventListener("change", (e) => { const n = Math.max(0, Math.round(Number(e.target.value) || 0)); storeRaw("wr1t3rDayGoal", n ? String(n) : null); drawStats(); });
	$("focusSeg").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		const on = b.dataset.on === "true";
		if (on) openSettings(false);
		toggleFocus(on);
		markSeg("focusSeg", on);
	});
	$("ocrSeg").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		if (b.dataset.on === "true") searchablePictures();
		else { setOcrOn(false); toast("New pictures and PDFs won't be read. Ones already read stay searchable."); }
		markSeg("ocrSeg", ocrOn());
	});
	$("remSeg").addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b || b.getAttribute("aria-pressed") === "true") return;
		if (b.dataset.on === "true") turnOnReminders();
		else turnOffReminders();
	});
	$("setSignOut").addEventListener("click", () => signOut());
	for (const name of Object.keys(ON_OFF)) {
		applySetting(name, settingOn(name));
		document.querySelector(`[data-setting="${name}"]`)?.addEventListener("click", (e) => {
			const b = e.target.closest("button");
			if (!b) return;
			storeSetting(name, b.dataset.on === "true");
			applySetting(name, b.dataset.on === "true");
		});
	}
	$("homeAdd").addEventListener("click", (e) => { e.stopPropagation(); addTile(); });
	$("templateAdd").addEventListener("click", (e) => { e.stopPropagation(); newTemplate(); });
	$("homeEdit").addEventListener("click", editHomeNote);
	$("dailyCal").addEventListener("change", (e) => storeRaw(DAILY_CAL_KEY, e.target.value || null));
	$("remCal").addEventListener("change", async (e) => {
		storeRaw(REMIND_CAL_KEY, e.target.value || null);
		await sendCalendarReminders();
		toast(e.target.value ? "Reminders for the next two weeks are going into that calendar; its app reminds you even with wr1t3r closed." : "Reminders stopped going to the calendar, and the ones still to come were taken out.", 8000);
	});
	$("medCal").addEventListener("change", async (e) => {
		storeRaw(MED_CAL_KEY, e.target.value || null);
		await sendCalendarReminders();
		const v = e.target.value;
		toast(v === "off" ? "Medicine doses stopped going to the calendar, and the ones still to come were taken out." : v ? "Medicine doses for the next two weeks are going into that calendar, with a popup at each one." : "Medicine doses go to the reminders calendar again.", 8000);
	});
	$("smaller").addEventListener("click", () => setSize(fontSize - 1));
	$("fontPick").addEventListener("change", (e) => setFont(e.target.value));
	$("larger").addEventListener("click", () => setSize(fontSize + 1));
	document.addEventListener("click", (e) => {
		// A menu item removes itself before this runs; menus and the palette
		// opened from Aa > Home keep the panel open.
		if (!$("settings").hidden && e.target.isConnected && (e.target === $("settings") || !e.target.closest("#settings, #settingsBtn, .item-menu, .palette, .toast"))) openSettings(false);
	});
	document.addEventListener("keydown", (e) => {
		if (e.key !== "Escape" || $("settings").hidden || document.querySelector(".palette, .item-menu")) return;
		if ($("setSearch").value) { $("setSearch").value = ""; searchSettings(""); }
		else openSettings(false);
	});
}

// ---- word count ----------------------------------------------------------------------

let countMode = readRaw("wr1t3rCount") === "chars" ? "chars" : "words";
let countTimer, typed = false, lastWords = null; // lastWords: {path, words}, for the words-written tally
const fmt = (n) => n.toLocaleString();

// Counting a long note on every keystroke would lag, so it waits for a pause.
// fresh: a different note or a synced version was loaded, so any change in
// the count isn't writing.
function refreshCount(fresh = false) {
	clearTimeout(countTimer);
	if (fresh) { typed = false; lastWords = null; }
	countTimer = setTimeout(renderCount, fresh ? 0 : 250);
}

function renderCount() {
	const b = $("count");
	if (!editor.path) { b.textContent = ""; lastWords = null; return; }
	const all = counts(editor.text());
	if (typed && lastWords?.path === editor.path) {
		if (timer.running && timer.phase === "work") {
			written += all.words - lastWords.words;
			saveTimer();
		}
		addToday(all.words - lastWords.words);
	}
	typed = false;
	lastWords = { path: editor.path, words: all.words };
	renderToc();
	const sel = editor.selected();
	const unit = countMode === "chars" ? "character" : "word";
	const total = countMode === "chars" ? all.chars : all.words;
	const part = sel ? (countMode === "chars" ? [...sel.replace(/\r?\n/g, "")].length : countWords(sel)) : null;
	const goal = noteGoal(editor.text());
	b.textContent = part != null
		? `${fmt(part)} of ${fmt(total)} ${unit}s`
		: goal && countMode === "words"
			? `${fmt(total)} / ${fmt(goal)} words`
			: `${fmt(total)} ${unit}${total === 1 ? "" : "s"}`;
	b.classList.toggle("has-goal", !!goal);
	b.style.setProperty("--goal-p", goal ? Math.min(100, Math.round((all.words / goal) * 100)) + "%" : "0%");
	if (!$("statsPanel").hidden) drawStats();
}

// Words written today on this device (added minus deleted while typing), and
// the day's goal: the "session" in Writing goals.
function today() {
	const day = new Date().toDateString();
	let t = null;
	try { t = JSON.parse(readRaw("wr1t3rToday") || "null"); } catch {}
	return t?.day === day ? t : { day, words: 0 };
}
function addToday(n) {
	if (!n) return;
	const t = today();
	const goal = Number(readRaw("wr1t3rDayGoal")) || 0;
	const before = t.words;
	t.words += n;
	storeRaw("wr1t3rToday", JSON.stringify(t));
	if (goal && before < goal && t.words >= goal) toast(`Today's goal reached: ${fmt(t.words)} words.`, 6000);
}

// The word count's panel: document stats and the two goals.
function drawStats() {
	const box = $("statsPanel");
	const s = stats(editor.text());
	const goal = noteGoal(editor.text());
	const t = today();
	const dayGoal = Number(readRaw("wr1t3rDayGoal")) || 0;
	const row = (k, v) => `<div class="st-row"><span>${k}</span><b>${v}</b></div>`;
	const bar = (n, of) => of ? `<div class="st-bar"><i style="width:${Math.min(100, Math.round((n / of) * 100))}%"></i></div>` : "";
	box.innerHTML = `<h2>This note</h2>`
		+ row("Words", fmt(s.words)) + row("Characters", fmt(s.chars)) + row("Sentences", fmt(s.sentences))
		+ row("Words per sentence", s.perSentence) + row("Paragraphs", fmt(s.paragraphs)) + row("Reading time", s.minutes ? `${s.minutes} min` : "–")
		+ `<h2>Goals</h2>`
		+ `<label class="st-goal">Words for this note <input id="goalNote" type="number" min="0" step="100" placeholder="none" value="${goal || ""}"></label>` + bar(s.words, goal)
		+ `<label class="st-goal">Words today <input id="goalDay" type="number" min="0" step="100" placeholder="none" value="${dayGoal || ""}"></label>`
		+ `<div class="st-row"><span>Written today</span><b>${fmt(Math.max(0, t.words))}${dayGoal ? " of " + fmt(dayGoal) : ""}</b></div>` + bar(Math.max(0, t.words), dayGoal)
		+ `<button id="countSwitch" type="button" class="quiet st-switch">Show ${countMode === "chars" ? "words" : "characters"} in the bar</button>`;
	const keep = (id, fn) => {
		const i = $(id);
		const save = () => { const n = Math.max(0, Math.round(Number(i.value) || 0)); fn(n || null); };
		i.addEventListener("change", save);
		i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); i.blur(); } });
	};
	keep("goalNote", (n) => {
		if (!editor.path || n === noteGoal(editor.text())) return;
		dataviewVault.write(editor.path, (text) => setProperty(text, "goal", n));
	});
	keep("goalDay", (n) => { storeRaw("wr1t3rDayGoal", n ? String(n) : null); drawStats(); });
	$("countSwitch").addEventListener("click", () => {
		countMode = countMode === "words" ? "chars" : "words";
		storeRaw("wr1t3rCount", countMode === "chars" ? "chars" : null);
		renderCount();
	});
}
function showStats(on) {
	const box = $("statsPanel");
	box.hidden = !on;
	$("count").setAttribute("aria-expanded", String(on));
	if (!on) return;
	const r = $("count").getBoundingClientRect();
	box.style.bottom = Math.round(innerHeight - r.top + 6) + "px";
	box.style.right = Math.max(8, Math.round(innerWidth - r.right)) + "px";
	drawStats();
}

// ---- table of contents ----------------------------------------------------------------

const TOC_KEY = "wr1t3rToc";
const wide = matchMedia("(min-width: 1180px)");
let tocItems = [], tocCollapsed = new Set(), tocScrollQueued = false;

function tocOpen() { return !$("toc").hidden; }

function openToc(on) {
	$("toc").hidden = !on;
	$("tocBtn").setAttribute("aria-expanded", String(on));
	// Remembered only on wide screens, where it stays in the right column.
	if (wide.matches) storeRaw(TOC_KEY, on ? "1" : null);
	if (on) { openSettings(false); openAgenda(false); renderToc(); }
}

// Opening Contents by hand in the right column folds the agenda above it, so
// the outline has the room.
function showToc(on) {
	openToc(on);
	if (on && wide.matches && !agendaFolded()) foldAgenda(true);
}

function renderToc() {
	if (!tocOpen() || !editor.path) return;
	tocItems = toc.outline(toc.headings(editor.view.state));
	const list = $("tocList");
	list.textContent = "";
	$("tocEmpty").hidden = tocItems.length > 0;
	tocItems.forEach((h, i) => {
		if (toc.hidden(tocItems, i, tocCollapsed)) return;
		const li = document.createElement("li");
		li.className = "lvl" + h.depth;
		li.dataset.i = i;
		li.style.paddingLeft = h.depth * 14 + "px";
		const fold = document.createElement("button");
		fold.type = "button";
		fold.className = "fold";
		if (h.hasKids) {
			const shut = tocCollapsed.has(toc.key(h));
			fold.textContent = "▾";
			fold.classList.toggle("shut", shut);
			fold.setAttribute("aria-label", (shut ? "Show" : "Hide") + " the parts under " + h.text);
			fold.setAttribute("aria-expanded", String(!shut));
			fold.addEventListener("click", () => {
				shut ? tocCollapsed.delete(toc.key(h)) : tocCollapsed.add(toc.key(h));
				renderToc();
			});
		} else fold.tabIndex = -1;
		const go = document.createElement("button");
		go.type = "button";
		go.className = "go";
		go.textContent = h.text;
		go.addEventListener("click", () => jumpTo(h.from));
		li.append(fold, go);
		list.append(li);
	});
	markActive();
}

function jumpTo(pos) {
	const { view } = editor;
	view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "start", yMargin: 16 }) });
	view.focus();
	if (!wide.matches) openToc(false);
}

// The heading you're reading: the last one above the top of the screen (or
// the cursor's, if you're typing). Plus how far down the note you are.
function markActive(fromScroll = false) {
	if (!tocOpen() || !editor.path) return;
	const { view } = editor;
	const sd = view.scrollDOM;
	const top = view.lineBlockAtHeight(sd.getBoundingClientRect().top - view.documentTop + 8).from;
	const pos = view.hasFocus && !fromScroll ? view.state.selection.main.head : top;
	const active = toc.activeIndex(tocItems, pos);
	let shown = active;
	while (shown > -1 && toc.hidden(tocItems, shown, tocCollapsed)) shown = tocItems[shown].parent;
	for (const li of $("tocList").children) li.classList.toggle("active", Number(li.dataset.i) === shown);
	$("tocList").querySelector("li.active")?.scrollIntoView({ block: "nearest" });
	const max = sd.scrollHeight - sd.clientHeight;
	$("tocProgress").textContent = max > 0 ? Math.round((sd.scrollTop / max) * 100) + "%" : "";
}

function setupToc() {
	$("tocBtn").addEventListener("click", (e) => {
		e.stopPropagation();
		if (wide.matches && rightShut()) { showRight(true); showToc(true); } else showToc(!tocOpen());
	});
	$("tocClose").addEventListener("click", () => openToc(false));
	$("tocTop").addEventListener("click", () => jumpTo(0));
	editor.view.scrollDOM.addEventListener("scroll", () => {
		if (tocScrollQueued || !tocOpen()) return;
		tocScrollQueued = true;
		requestAnimationFrame(() => { tocScrollQueued = false; markActive(true); });
	}, { passive: true });
	document.addEventListener("click", (e) => {
		if (tocOpen() && !wide.matches && e.target.isConnected && !e.target.closest("#toc, #tocBtn")) openToc(false);
	});
	document.addEventListener("keydown", (e) => { if (e.key === "Escape" && tocOpen() && !wide.matches) openToc(false); });
	wide.addEventListener("change", () => { openToc(wide.matches && readRaw(TOC_KEY) === "1"); });
	if (wide.matches && readRaw(TOC_KEY) === "1") openToc(true);
}

// ---- pomodoro timer --------------------------------------------------------------------

const TIMER_KEY = "wr1t3rPomodoro";
let lengths = {
	work: clamp(Number(readRaw("wr1t3rFocusMin")) || 25, pomo.WORK_RANGE[0], pomo.WORK_RANGE[1]),
	brk: clamp(Number(readRaw("wr1t3rBreakMin")) || 5, pomo.BREAK_RANGE[0], pomo.BREAK_RANGE[1]),
};
const savedTimer = readJSON(TIMER_KEY, null);
let timer = pomo.restore(savedTimer, lengths);
let written = Number(savedTimer?.written) || 0; // words written in this focus block
let ticker, audio;

function saveTimer() {
	writeJSON(TIMER_KEY, { ...timer, written });
}

function renderTimer() {
	const b = $("pomo");
	const left = pomo.format(pomo.remaining(timer, Date.now()));
	const label = timer.phase === "work" ? "focus" : "break";
	b.textContent = `${timer.running ? "❚❚" : "▶\uFE0E"} ${left} ${label}`;
	b.setAttribute("aria-label", `${timer.running ? "Pause" : "Start"} ${label} timer, ${left} left`);
	b.classList.toggle("running", timer.running);
	const fresh = !timer.running && timer.left === pomo.minutes(lengths, timer.phase);
	$("pomoReset").hidden = fresh && timer.phase === "work";
	renderTitle();
}

function tickTimer() {
	const { state, ended } = pomo.tick(timer, lengths, Date.now());
	if (ended) {
		timer = state;
		timerDone(ended);
		written = 0;
		saveTimer();
		clearInterval(ticker);
	}
	renderTimer();
}

function runTicker() {
	clearInterval(ticker);
	if (timer.running) ticker = setInterval(tickTimer, 1000);
}

function toggleTimer() {
	unlockSound();
	askToNotify();
	if (timer.running) timer = pomo.pause(timer, Date.now());
	else {
		if (timer.phase === "work" && timer.left === pomo.minutes(lengths, "work")) written = 0;
		timer = pomo.start(timer, Date.now());
		// Starting a focus block goes into focus mode; Esc leaves it and the timer keeps going.
		if (timer.phase === "work" && editor?.path && !$("app").classList.contains("focus-mode")) toggleFocus(true);
	}
	saveTimer();
	runTicker();
	renderTimer();
}

function resetTimer() {
	timer = pomo.idle(lengths);
	written = 0;
	saveTimer();
	runTicker();
	renderTimer();
}

function timerDone(phase) {
	const words = phase === "work" && written > 0 ? ` You wrote ${fmt(written)} word${written === 1 ? "" : "s"}.` : "";
	const text = phase === "work"
		? `Focus block done.${words} Tap ▶\uFE0E for a ${lengths.brk}-minute break.`
		: "Break's over. Tap ▶\uFE0E to start the next focus block.";
	alertUser(phase === "work" ? "Focus block done" : "Break's over", text);
	$("pomo").classList.add("done");
	setTimeout(() => $("pomo").classList.remove("done"), 15000);
}

// Toast, chime and buzz; and a system notification when wr1t3r isn't in front.
function alertUser(title, text) {
	toast(text, 15000, title);
	chime();
	navigator.vibrate?.([200, 100, 200]);
	if (document.visibilityState !== "visible" && window.Notification?.permission === "granted") {
		try { new Notification(title, { body: text, icon: "/icon-180.png" }); } catch {}
	}
}

// Browsers only allow sound after a tap, so the first tap readies it.
function unlockSound() {
	try {
		audio ??= new (window.AudioContext || window.webkitAudioContext)();
		if (audio.state === "suspended") audio.resume();
	} catch {}
}

function chime() {
	if (!audio) return;
	try {
		const t = audio.currentTime;
		[0, 0.35, 0.7].forEach((d, i) => {
			const osc = audio.createOscillator(), gain = audio.createGain();
			osc.frequency.value = i === 2 ? 880 : 660;
			gain.gain.setValueAtTime(0.0001, t + d);
			gain.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02);
			gain.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.3);
			osc.connect(gain).connect(audio.destination);
			osc.start(t + d);
			osc.stop(t + d + 0.32);
		});
	} catch {}
}

// Ask once, on the first Start, so an alert can show while another tab or
// app is in front. On iPhone this only exists when wr1t3r is on the Home Screen.
function askToNotify() {
	if (window.Notification?.permission === "default" && !readRaw("wr1t3rAskedNotify")) {
		storeRaw("wr1t3rAskedNotify", "1");
		Notification.requestPermission().catch(() => {});
	}
}

function setLength(kind, step) {
	const [lo, hi, by] = kind === "work" ? pomo.WORK_RANGE : pomo.BREAK_RANGE;
	const before = lengths;
	lengths = { ...lengths, [kind]: clamp(lengths[kind] + step * by, lo, hi) };
	storeRaw(kind === "work" ? "wr1t3rFocusMin" : "wr1t3rBreakMin", lengths[kind]);
	timer = pomo.resize(timer, before, lengths);
	saveTimer();
	renderLengths();
	renderTimer();
}

function renderLengths() {
	$("workVal").textContent = lengths.work + " min";
	$("breakVal").textContent = lengths.brk + " min";
}

function setupFocusTools() {
	$("count").addEventListener("click", () => showStats($("statsPanel").hidden));
	document.addEventListener("pointerdown", (e) => { if (!$("statsPanel").hidden && !e.target.closest("#statsPanel, #count")) showStats(false); });
	document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("statsPanel").hidden) showStats(false); });
	$("pomo").addEventListener("click", toggleTimer);
	$("pomoReset").addEventListener("click", resetTimer);
	$("workLess").addEventListener("click", () => setLength("work", -1));
	$("workMore").addEventListener("click", () => setLength("work", 1));
	$("breakLess").addEventListener("click", () => setLength("brk", -1));
	$("breakMore").addEventListener("click", () => setLength("brk", 1));
	// Timers stop while the phone is locked; catch up as soon as it's back.
	document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && tickTimer());
	renderLengths();
	tickTimer();
	runTicker();
}

// ---- agenda (Google Calendar, or the notebook's own) ------------------------------------

// Google Calendar goes through the Worker. With no Worker (Dropbox), or a
// Worker without Google set up, events are notes in _wr1t3r/Calendar/
// (src/notecal.js), which answer the same calls -- unless this device has
// connected Google Calendar itself (src/google.js, src/gcal.js).
const pageGoogleOn = () => onDropbox && !!googleClientId() && googleHas(CALENDAR_SCOPES);
let pageGoogle = pageGoogleOn() ? googleCalendar(googleClient()) : null;
let calNotebook = onDropbox && !pageGoogle;
// Nextcloud Calendar (src/caldav.js), connected under Settings > Features on
// this device: its own sign-in, or {same: true} for the notebook's Nextcloud.
// Its calendars show next to Google's (or the notebook's), ids prefixed "nc:"
// (src/calmerge.js). ncCal is the two together, or null when not connected.
const NC_CAL_KEY = "wr1t3r-nextcloud-calendar";
const ncCalCreds = () => { const c = readJSON(NC_CAL_KEY, null); return c?.same ? (onNextcloud ? nextcloudCreds() : null) : c; };
// A refused app password disconnects only the calendar, never the notebook.
const guardNextcloud = (c) => Object.fromEntries(Object.entries(c).map(([k, f]) => [k, async (...a) => {
	try { return await f(...a); } catch (e) {
		if (!(e instanceof AuthError)) throw e;
		nextcloudCalendarEnded();
		throw new Error("Nextcloud didn't accept the app password. Connect Nextcloud Calendar again in Settings > Features.");
	}
}]));
let ncWarned = false;
const makeNcCal = () => (ncCalCreds()?.password ? mergedCalendar({
	runBase: baseCalendarDo,
	extra: guardNextcloud(nextcloudCalendar({ creds: ncCalCreds })),
	extraFirst: () => calNotebook,
	onExtraError(e) {
		console.warn("Nextcloud Calendar", e);
		if (!ncWarned && ncCal && navigator.onLine) { ncWarned = true; toast("Couldn't reach Nextcloud Calendar: " + e.message, 8000); }
	},
	warn(e) {
		if (e instanceof AuthError) signOut(SIGNED_OUT);
		else console.warn("Calendar", e);
	},
}) : null);
let ncCal = makeNcCal();
// The calendar an event or form goes to, as the person knows it.
const providerName = (id) => (isNextcloudId(id) ? "Nextcloud Calendar" : calNotebook ? "wr1t3r's calendar" : "Google Calendar");
// Where reminders can go, for Settings > Reminders.
const sidesName = () => (ncCal && !calNotebook ? "Google or Nextcloud Calendar" : ncCal ? "Nextcloud Calendar" : "Google Calendar");
// Before both showed together, Nextcloud's ids had no prefix.
if (ncCal && readRaw(REMIND_CAL_KEY) === "wr1t3r-reminders") {
	storeRaw(REMIND_CAL_KEY, NC_PREFIX + "wr1t3r-reminders");
	const sent = readJSON(REMIND_SENT_KEY, {});
	for (const x of Object.values(sent)) if (x.cal === "wr1t3r-reminders") x.cal = NC_PREFIX + x.cal;
	writeJSON(REMIND_SENT_KEY, sent);
}
const calFolder = () => { const h = homeFile(); return h.slice(0, h.lastIndexOf("/") + 1) + CALENDAR_FOLDER; };
const noteCal = notebookCalendar({
	folder: calFolder,
	notes: () => visible().filter((n) => !n.binary),
	create: (folder, noteName, text) => dataviewVault.create(folder, noteName, () => text, { open: false }),
	write: (path, fn) => dataviewVault.write(path, fn),
	async remove(path) {
		await change(path, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
		renderStatus();
		renderTree();
		scheduleSync();
	},
});
async function calendarDo(fn) {
	return ncCal ? fn(ncCal) : baseCalendarDo(fn);
}
// Google (the page's or the Worker's), or the notebook's own calendar.
async function baseCalendarDo(fn) {
	if (pageGoogle) {
		try { return await fn(pageGoogle); } catch (e) { if (e instanceof GoogleSignInEnded) googleEnded(); throw e; }
	}
	if (!calNotebook) {
		try { return await fn(api); } catch (e) { if (!e.body?.setup) throw e; calNotebook = true; }
	}
	return fn(noteCal);
}
// Google turned down the sign-in (revoked, or 7 days old while wr1t3r's Google
// app is in testing): back to the built-in calendar until it's connected again.
function googleEnded() {
	pageGoogle = null;
	calNotebook = true;
	cal = null; monthData = null; pickData = null;
	toast("Google Calendar needs connecting again: Settings > Features.", 10000);
	loadAgenda(true);
}

function connectGoogleCalendar() {
	beginGoogleSignIn({ scopes: CALENDAR_SCOPES, redirectUri: location.origin + "/" }).catch((e) => toast("Couldn't start Google sign-in: " + e.message, 8000));
}

async function disconnectGoogle() {
	if (!confirm("Disconnect Google Calendar on this device? The agenda goes back to wr1t3r's own calendar. Nothing in Google Calendar changes.")) return;
	await forgetGoogle();
	pageGoogle = null;
	calNotebook = true;
	cal = null; monthData = null; pickData = null;
	writeJSON(FILTER_KEY, null);
	renderFeatureSettings();
	loadAgenda(true);
}

// Nextcloud turned down the calendar's app password (revoked or deleted).
function nextcloudCalendarEnded() {
	if (!ncCal) return;
	writeJSON(NC_CAL_KEY, null);
	resetCalendarSource();
	toast("Nextcloud Calendar needs connecting again: Settings > Features.", 10000);
}

// After Nextcloud Calendar is connected or not: everything shown is fetched again.
function resetCalendarSource() {
	ncCal = makeNcCal();
	ncWarned = false;
	cal = null; monthData = null; pickData = null;
	writeJSON(FILTER_KEY, null);
	// Reminders picked into a Nextcloud calendar stop with it.
	if (!ncCal) for (const k of [REMIND_CAL_KEY, MED_CAL_KEY]) if (isNextcloudId(readRaw(k))) storeRaw(k, null);
	renderFeatureSettings();
	loadAgenda(true);
}

async function disconnectNextcloudCalendar() {
	if (!confirm("Disconnect Nextcloud Calendar on this device? Nothing in Nextcloud changes.")) return;
	writeJSON(NC_CAL_KEY, null);
	resetCalendarSource();
}

// Settings > Features > Nextcloud Calendar: connect (the notebook's own
// Nextcloud in one tap, or any Nextcloud with an app password), make a
// reminders calendar, or disconnect.
function nextcloudCalendarSettings(pane, h2, hint) {
	const btn = (words, fn) => { const b = Object.assign(document.createElement("button"), { type: "button", textContent: words }); b.addEventListener("click", fn); return b; };
	pane.append(h2("Nextcloud Calendar"));
	const c = ncCal && ncCalCreds();
	if (c) {
		const host = (() => { try { return new URL(c.server).host; } catch { return c.server; } })();
		pane.append(hint(`Connected to ${host} as ${c.user}. The agenda, month view and Timeline show your Nextcloud calendars next to the others, and the add-event form can put events in any of them. A phone that syncs them (DAVx5 on Android, or iPhone's own Calendar) shows the events and their alerts.`));
		const has = (cal?.calendars || []).some((x) => x.name === REMINDERS_CALENDAR);
		if (!has) {
			const make = btn(`Make a “${REMINDERS_CALENDAR}” calendar`, async () => {
				make.disabled = true;
				try {
					const id = await calendarDo((k) => k.addCalendar(REMINDERS_CALENDAR));
					storeRaw(REMIND_CAL_KEY, id);
					await loadAgenda(true);
					sendCalendarReminders();
					toast(`Made “${REMINDERS_CALENDAR}”. Reminders for the next two weeks go there, with an alert at each; turn it on in your phone's calendar app.`, 10000);
				} catch (e) {
					make.disabled = false;
					toast("Couldn't make it: " + e.message, 8000);
				}
				renderFeatureSettings();
			});
			pane.append(make, hint("A calendar of its own for reminders (timed tasks and medicine doses), picked under Settings > Reminders."));
		}
		pane.append(btn("Disconnect Nextcloud Calendar", disconnectNextcloudCalendar));
		return;
	}
	if (onNextcloud) {
		pane.append(hint("Show your Nextcloud calendars in the agenda next to wr1t3r's own, and add events to them. It uses the Nextcloud you keep your notes on."),
			btn("Use Nextcloud Calendar", () => { writeJSON(NC_CAL_KEY, { same: true }); resetCalendarSource(); }));
		return;
	}
	pane.append(hint(`Show your Nextcloud calendars in the agenda next to your others, add events to them, and send reminders there so your phone rings them, with your notes kept where they are. Needs an app password (Nextcloud: your picture › Personal settings › Security) and ${location.origin} added to the WebAppPassword app's allowed origins.`));
	const field = (label, type, attrs = {}) => {
		const input = Object.assign(document.createElement("input"), { type, spellcheck: false, autocapitalize: "off", ...attrs });
		const lab = document.createElement("label");
		lab.textContent = label;
		lab.append(input);
		const row = document.createElement("div");
		row.className = "set-folder";
		row.append(lab);
		pane.append(row);
		return input;
	};
	const server = field("Nextcloud address", "text", { placeholder: "cloud.example.com", inputMode: "url" });
	const user = field("Username", "text", { autocomplete: "username" });
	const password = field("App password", "password", { autocomplete: "current-password" });
	const err = hint("");
	err.setAttribute("role", "alert");
	const help = Object.assign(document.createElement("div"), { className: "nc-help", hidden: true });
	help.setAttribute("role", "alert");
	let stopHelp = () => {};
	const connect = async () => {
		err.textContent = "";
		stopHelp();
		help.hidden = true;
		go.disabled = true;
		try {
			const creds = await connectCalendar({ server: server.value, user: user.value, password: password.value });
			writeJSON(NC_CAL_KEY, creds);
			resetCalendarSource();
		} catch (e) {
			go.disabled = false;
			if (e.reason === "blocked") stopHelp = showNextcloudHelp(help, server.value, () => help.isConnected && connect());
			else err.textContent = e.message;
		}
	};
	const go = btn("Connect Nextcloud Calendar", connect);
	server.addEventListener("input", () => { stopHelp(); help.hidden = true; });
	pane.append(go, err, help);
}

// After a sync brings in event notes from another device.
function refreshNotebookCalendar() {
	if (!calNotebook || !featureOn("calendar")) return;
	monthData = null; pickData = null;
	loadAgenda(true);
}

const AGENDA_KEY = "wr1t3rAgenda", ALERTED_KEY = "wr1t3rAlertedAt", FILTER_KEY = "wr1t3rCalShow";
let cal = readJSON(AGENDA_KEY, null); // {at, events} -- the last agenda, for offline
let calState = "ok"; // ok | setup | error | offline
let calError = "", calLoading = false, openEvent = null;

// Which calendars the agenda shows: your own pick (the chips in the panel),
// or until you make one, the calendars ticked in Google Calendar.
function shownIds() {
	const picked = readJSON(FILTER_KEY, null);
	if (Array.isArray(picked)) return new Set(picked);
	return new Set((cal?.calendars || []).filter((c) => c.shown).map((c) => c.id));
}

function visibleEvents() {
	const ids = shownIds();
	return withMedEvents(cal?.events || [], agenda.startOfDay(new Date()), agenda.DAYS).filter((e) => ids.has(e.calendar));
}

// A Medications calendar that's new on this device starts shown, even when
// you've picked which calendars show; after that, its chip decides.
const MED_CALS_SEEN_KEY = "wr1t3rMedCalsSeen";
function showNewMedCalendars(calendars, picked) {
	const seen = readJSON(MED_CALS_SEEN_KEY, []);
	const fresh = calendars.filter((c) => c.meds && !seen.includes(c.id)).map((c) => c.id);
	if (!fresh.length) return;
	writeJSON(MED_CALS_SEEN_KEY, [...seen, ...fresh]);
	writeJSON(FILTER_KEY, [...new Set([...picked, ...fresh])]);
}

function toggleCalendar(id) {
	const ids = shownIds();
	ids.has(id) ? ids.delete(id) : ids.add(id);
	writeJSON(FILTER_KEY, [...ids]);
	renderAgenda();
	loadMonth();
	loadPick();
	if (ids.has(id) && !cal?.fetched?.includes(id)) loadAgenda(true);
}

// The month calendar above the agenda, on desktop. It loads the six weeks it
// shows; picking a day moves the agenda list to start there (loaded on its
// own, since the header's next event and reminders stay on today).
const desk = matchMedia("(min-width: 900px)");
let monthShown = agenda.startOfMonth(new Date());
let monthData = null; // { key, events }
let agendaFrom = null; // the day the list starts on; null for today
let pickData = null; // { key, events } for the list when it doesn't start today

// In Notebook layout's right column the agenda is hidden by default and the
// open notes sit under the calendar. Clicking a date opens the agenda there;
// its × button (or clicking outside) brings the open notes back.
const dateAgendaOpen = () => $("agenda")?.classList.contains("agenda-date");
function closeDateAgenda() {
	const box = $("agenda");
	if (!box || !box.classList.contains("agenda-date")) return;
	box.classList.remove("agenda-date");
	agendaFrom = null;
	showAddEvent(false);
	renderMonth();
}

const idsKey = () => [...shownIds()].sort().join(",");

async function rangeEvents(from, days) {
	const picked = readJSON(FILTER_KEY, null);
	const r = await calendarEvents(from, agenda.addDays(from, days), Array.isArray(picked) ? picked : null);
	return r.events;
}

async function loadMonth() {
	if (!desk.matches || $("agenda").hidden || calState === "setup" || (!navigator.onLine && !calNotebook)) return;
	const key = agenda.dayKey(monthShown) + "|" + idsKey();
	if (monthData?.key === key && Date.now() - monthData.at < 5 * 60000) return;
	try {
		const events = await rangeEvents(agenda.gridStart(monthShown), agenda.GRID_DAYS);
		if (key === agenda.dayKey(monthShown) + "|" + idsKey()) { monthData = { key, events, at: Date.now() }; renderMonth(); }
	} catch {}
}

async function loadPick() {
	if (!agendaFrom) return;
	const key = agenda.dayKey(agendaFrom) + "|" + idsKey();
	if (pickData?.key === key) return;
	try {
		const events = await rangeEvents(agendaFrom, agenda.DAYS);
		if (agendaFrom && key === agenda.dayKey(agendaFrom) + "|" + idsKey()) { pickData = { key, events }; renderAgenda(); }
	} catch {}
}

function monthEvents() {
	const ids = shownIds();
	return withMedEvents(monthData?.events || [], agenda.gridStart(monthShown), agenda.GRID_DAYS).filter((e) => ids.has(e.calendar));
}

function renderMonth() {
	const box = $("calMonth");
	box.hidden = !desk.matches || calState === "setup" || $("agenda").hidden;
	if (box.hidden) return;
	$("monthTitle").textContent = monthShown.toLocaleDateString([], { month: "long", year: "numeric" });
	const grid = $("monthGrid");
	grid.textContent = "";
	const today = agenda.dayKey(new Date());
	const picked = agenda.dayKey(agendaFrom || new Date());
	const days = agenda.monthGrid(monthShown);
	const byKey = new Map(agenda.byDay(monthData ? monthEvents() : [], days[0], agenda.GRID_DAYS).map((d) => [d.key, d.events]));
	for (let i = 0; i < 7; i++) {
		const w = document.createElement("span");
		w.className = "wd";
		w.textContent = days[i].toLocaleDateString([], { weekday: "narrow" });
		grid.append(w);
	}
	for (const date of days) {
		const key = agenda.dayKey(date);
		const events = byKey.get(key) || [];
		const b = document.createElement("button");
		b.type = "button";
		b.className = "md";
		b.classList.toggle("out", date.getMonth() !== monthShown.getMonth());
		b.classList.toggle("today", key === today);
		b.classList.toggle("picked", key === picked);
		b.setAttribute("aria-label", date.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) + (monthData ? `, ${events.length || "no"} event${events.length === 1 ? "" : "s"}` : ""));
		const n = document.createElement("span");
		n.textContent = date.getDate();
		const dots = document.createElement("span");
		dots.className = "dots";
		for (const e of events.slice(0, 3)) {
			const d = document.createElement("i");
			if (/^#[0-9a-f]{3,8}$/i.test(e.color)) d.style.background = e.color;
			dots.append(d);
		}
		b.append(n, dots);
		b.addEventListener("click", () => pickDay(date, monthData ? events.length === 0 : false));
		grid.append(b);
	}
}

// A day picked on the month calendar: the list starts there, and an empty day
// opens the new-event form for it.
function pickDay(date, empty) {
	const today = agenda.startOfDay(new Date());
	agendaFrom = date.getTime() === today.getTime() ? null : date;
	if (date.getMonth() !== monthShown.getMonth()) { monthShown = agenda.startOfMonth(date); loadMonth(); }
	if (wide.matches && agendaFolded()) foldAgenda(false);
	if (wide.matches && notebooksOn()) $("agenda").classList.add("agenda-date");
	renderAgenda();
	loadPick();
	$("agendaList").scrollIntoView?.({ block: "nearest" });
	if (empty) showAddEvent(true, date);
}

function showMonth(n) {
	monthShown = n === 0 ? agenda.startOfMonth(new Date()) : agenda.addMonths(monthShown, n);
	if (n === 0) agendaFrom = null;
	renderAgenda();
	loadMonth();
}

async function loadAgenda(force = false) {
	if ((calLoading && !force) || !featureOn("calendar")) return;
	if (!navigator.onLine && !calNotebook) { calState = "offline"; renderAgenda(); return; }
	calLoading = true;
	const from = agenda.startOfDay(new Date());
	try {
		const picked = readJSON(FILTER_KEY, null);
		const r = await calendarEvents(from, agenda.addDays(from, agenda.DAYS), Array.isArray(picked) ? picked : null);
		if (Array.isArray(picked)) showNewMedCalendars(r.calendars, picked);
		const fetched = Array.isArray(picked) ? picked : r.calendars.filter((c) => c.shown).map((c) => c.id);
		cal = { at: Date.now(), events: r.events, calendars: r.calendars, fetched };
		writeJSON(AGENDA_KEY, cal);
		calState = "ok";
		if (force || !monthData || Date.now() - monthData.at > 5 * 60000) { monthData = monthData && { ...monthData, at: 0 }; pickData = null; loadMonth(); loadPick(); }
	} catch (e) {
		if (e instanceof AuthError) return signOut(SIGNED_OUT);
		calState = e.body?.setup ? "setup" : e instanceof TypeError ? "offline" : "error";
		calError = e.message;
	} finally {
		calLoading = false;
		renderAgenda();
	}
}

function renderAgenda() {
	if (!$("settings").hidden && document.activeElement !== $("dailyCal")) fillCalendarSetting();
	const now = new Date();
	const events = visibleEvents();
	// The header's next event leaves doses out: they come every few hours, and
	// their reminders cover them.
	const next = agenda.nextEvent(events.filter((e) => !e.calendar.startsWith(MEDS_CALENDAR)), now);
	$("calNext").textContent = next && agenda.startOfDay(new Date(next.start)).getTime() === agenda.startOfDay(now).getTime()
		? `${new Date(next.start).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} ${next.title}` : "";
	$("addEventBtn").hidden = calState === "setup";
	const note = $("agendaNote");
	if (calState === "setup") note.textContent = "Google Calendar isn't connected yet. The “Google Calendar” section of docs/features.md has the steps.";
	else if (calState === "offline") note.textContent = cal ? `Offline. Showing the agenda from ${new Date(cal.at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}.` : "Offline.";
	else if (calState === "error") note.textContent = "Couldn't load the agenda: " + calError;
	else note.textContent = "";
	if ($("agenda").hidden) return;

	renderFilters();
	renderMonth();
	const list = $("agendaList");
	list.textContent = "";
	if (calState === "setup") return;
	if (cal?.calendars?.length && !shownIds().size) {
		const p = document.createElement("p");
		p.className = "hint";
		p.textContent = "No calendars picked. Tap one above to show it.";
		list.append(p);
		return;
	}
	let shown = events, from = now;
	if (agendaFrom) {
		from = agendaFrom;
		const key = agenda.dayKey(agendaFrom) + "|" + idsKey();
		if (pickData?.key !== key) {
			const p = document.createElement("p");
			p.className = "hint";
			p.textContent = navigator.onLine ? "Loading…" : "Offline. Only the coming week is kept for offline use.";
			list.append(p);
			return;
		}
		const ids = shownIds();
		shown = withMedEvents(pickData.events, agendaFrom, agenda.DAYS).filter((e) => ids.has(e.calendar));
	}
	for (const day of agenda.byDay(shown, from)) {
		const sec = document.createElement("section");
		sec.className = "day";
		const h = document.createElement("h3");
		h.textContent = agenda.dayLabel(day.date, now);
		sec.append(h);
		if (!day.events.length) {
			const p = document.createElement("p");
			p.className = "none";
			p.textContent = "Nothing scheduled";
			sec.append(p);
		}
		for (const e of day.events) sec.append(eventRow(e, now));
		list.append(sec);
	}
}

function renderFilters() {
	const box = $("calFilters");
	box.textContent = "";
	const list = calState === "setup" ? [] : cal?.calendars || [];
	if (list.length < 2) return;
	const ids = shownIds();
	for (const c of [...list].sort((a, b) => b.primary - a.primary)) {
		const b = document.createElement("button");
		b.type = "button";
		b.setAttribute("aria-pressed", String(ids.has(c.id)));
		const dot = document.createElement("span");
		dot.className = "dot";
		if (/^#[0-9a-f]{3,8}$/i.test(c.color)) dot.style.background = c.color;
		const name = document.createElement("span");
		name.textContent = agenda.calendarLabel(c);
		b.append(dot, name);
		b.addEventListener("click", () => toggleCalendar(c.id));
		box.append(b);
	}
}

function eventRow(e, now) {
	const key = e.calendar + "/" + e.id;
	const row = document.createElement("div");
	row.className = "ev";
	row.classList.toggle("past", !e.allDay && new Date(e.end) < now);
	row.classList.toggle("open", openEvent === key);
	const b = document.createElement("button");
	b.type = "button";
	b.setAttribute("aria-expanded", String(openEvent === key));
	if (/^#[0-9a-f]{3,8}$/i.test(e.color)) row.style.setProperty("--c", e.color);
	const when = document.createElement("span");
	when.className = "when";
	when.textContent = agenda.timeLabel(e) + (e.location ? " · " + e.location : "") + (e.repeats ? " · ↻" : "");
	if (e.repeats) when.title = "Repeats";
	const title = document.createElement("span");
	title.className = "title";
	title.textContent = e.title;
	b.append(when, title);
	b.addEventListener("click", () => { openEvent = openEvent === key ? null : key; renderAgenda(); });
	row.append(b);
	if (openEvent === key) {
		const acts = document.createElement("div");
		acts.className = "acts";
		const ins = document.createElement("button");
		ins.type = "button";
		ins.textContent = "Insert in note";
		ins.disabled = !editor.path || notes.get(editor.path)?.binary;
		ins.addEventListener("click", () => { editor.insert(agenda.noteLine(e)); openAgenda(false); });
		acts.append(ins);
		if (/^https:\/\/(www\.)?google\.com\//.test(e.link)) {
			const a = document.createElement("a");
			a.href = e.link;
			a.target = "_blank";
			a.rel = "noopener";
			a.textContent = "Open in Google";
			acts.append(a);
		}
		if (e.calendar === CALENDAR_ID && e.path) {
			const open = document.createElement("button");
			open.type = "button";
			open.textContent = e.repeats ? "Edit series" : "Edit";
			open.title = "Open the event's note: its title, times and repeat are its properties";
			open.addEventListener("click", () => { openAgenda(false); openNote(e.path); });
			acts.append(open);
		}
		if (e.repeats && eventWritable(e)) {
			const one = document.createElement("button");
			one.type = "button";
			one.textContent = "Change this one";
			one.title = "Make this day a one-off you can change; the rest of the series stays";
			one.addEventListener("click", () => changeOccurrence(e));
			acts.append(one);
		}
		if (eventWritable(e)) {
			const del = document.createElement("button");
			del.type = "button";
			del.className = "danger";
			del.textContent = "Delete";
			del.addEventListener("click", (ev) => askDelete(e, del, ev));
			acts.append(del);
		}
		row.append(acts);
	}
	return row;
}

const eventWritable = (e) => !!cal?.calendars?.find((c) => c.id === e.calendar)?.writable;

// What can go of a repeating event: this one always; this and the ones after
// it on the notebook's and Nextcloud's calendars (Google needs its own app
// for that); every one where the series is known.
function deleteChoices(e) {
	const google = e.calendar !== CALENDAR_ID && !isNextcloudId(e.calendar);
	return [
		["Delete this one", "one"],
		!google && ["Delete this and the ones after", "following"],
		(!google || e.series) && ["Delete every one", "all"],
	].filter(Boolean);
}

// Delete: a one-off asks first; a repeating one asks which.
function askDelete(e, button, ev) {
	if (!e.repeats) {
		if (!confirm(`Delete “${e.title}” (${agenda.timeLabel(e)})${calNotebook && !isNextcloudId(e.calendar) ? "" : " from " + providerName(e.calendar)}?`)) return;
		return deleteEvent(e, button, "one");
	}
	const r = button.getBoundingClientRect();
	dropMenu(deleteChoices(e).map(([label, which]) => [label, () => deleteEvent(e, button, which), which === "one" ? "" : "danger"]), ev?.clientX || r.left, ev?.clientY || r.bottom);
}

// Deletes an event from the calendar: one occurrence of a repeating one,
// that one and the later ones, or all of them; and its line from that day's
// planner Timeline when it was brought in there.
async function deleteEvent(e, button, which = "one") {
	if (!navigator.onLine && !calNotebook) return toast("Deleting an event needs a connection.");
	if (which !== "one" && !confirm(which === "all" ? `Delete every “${e.title}”?` : `Delete “${e.title}” from ${agenda.eventStart(e).toLocaleDateString([], { month: "short", day: "numeric" })} on?`)) return;
	if (button) button.disabled = true;
	try {
		const google = e.calendar !== CALENDAR_ID && !isNextcloudId(e.calendar);
		await calendarDo((c) => c.deleteEvent(e.calendar, google && which === "all" ? e.series : e.id, which));
	} catch (err) {
		if (button) button.disabled = false;
		if (err instanceof AuthError) return signOut(SIGNED_OUT);
		return toast("Couldn't delete it: " + err.message, 8000);
	}
	openEvent = null;
	forgetCalendarEvents();
	forgetWeekEvents();
	if (which !== "one") {
		cal = cal && { ...cal, at: 0 };
		monthData = null; pickData = null;
		await loadAgenda(true);
		return toast(which === "all" ? `Deleted every “${e.title}”.` : `Deleted “${e.title}” from ${agenda.eventStart(e).toLocaleDateString([], { month: "short", day: "numeric" })} on.`);
	}
	const gone = (list) => list.filter((x) => !(x.calendar === e.calendar && x.id === e.id));
	if (cal?.events) { cal = { ...cal, events: gone(cal.events) }; writeJSON(AGENDA_KEY, cal); }
	if (pickData) pickData = { ...pickData, events: gone(pickData.events) };
	if (monthData) monthData = { ...monthData, events: gone(monthData.events) };
	renderAgenda();
	// The day's Timeline, if the event was imported into it.
	const day = e.allDay ? e.start : agenda.dayKey(new Date(e.start));
	const daily = visible().find((n) => !n.binary && new RegExp(`(^|/)${day}\\.md$`).test(n.path) && /```wr1t3r-planner/.test(n.text));
	let fromTimeline = false;
	if (daily) {
		await dataviewVault.write(daily.path, (t) => {
			const next = editPlannerBlock(t, (c) => { const r = removeEvent(c.timeline, e); fromTimeline = r.removed > 0; return { ...c, timeline: r.timeline }; });
			return fromTimeline && next != null ? next : t;
		});
	}
	toast(`Deleted “${e.title}”` + (fromTimeline ? ` and took it off ${day}'s Timeline.` : "."));
}

// "Change this one": the add-event form filled in from one occurrence, as a
// one-off; once it's added, that day comes off the series.
let detaching = null;
function changeOccurrence(e) {
	openAgenda(true);
	const start = agenda.eventStart(e);
	showAddEvent(true, start);
	const hm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
	$("evTitle").value = e.title;
	$("evLocation").value = e.location || "";
	$("evAllDay").checked = e.allDay;
	if (e.allDay) $("evEndDate").value = agenda.dayKey(agenda.addDays(agenda.eventStart({ allDay: true, start: e.end }), -1));
	else { $("evStart").value = hm(start); $("evEnd").value = hm(new Date(e.end)); evPrevStart = $("evStart").value; }
	if ([...$("evCalendar").options].some((o) => o.value === e.calendar)) $("evCalendar").value = e.calendar;
	allDayFields();
	formTarget();
	$("evRepeat").value = "";
	repeatFields();
	$("addEvent").querySelector("[type=submit]").textContent = "Change this one";
	detaching = e;
}

// ---- three columns ------------------------------------------------------------------
// On a wide screen the page is notes list | note | calendar, agenda and
// contents. Either side column folds away (remembered per device), and so does
// the agenda list under the month calendar. Narrower screens keep the sidebar
// and the pop-over agenda and contents; phones keep the sliding menu.
const LEFT_KEY = "wr1t3r-left-shut", RIGHT_KEY = "wr1t3r-right-shut", AGENDA_FOLD_KEY = "wr1t3r-agenda-folded";
const leftShut = () => readRaw(LEFT_KEY) === "1";
const rightShut = () => readRaw(RIGHT_KEY) === "1";
const agendaFolded = () => readRaw(AGENDA_FOLD_KEY) === "1";

function showLeft(on) { storeRaw(LEFT_KEY, on ? null : "1"); layoutColumns(); }
function showRight(on) { if (!on) closeDateAgenda(); storeRaw(RIGHT_KEY, on ? null : "1"); layoutColumns(); }
function foldAgenda(on) {
	storeRaw(AGENDA_FOLD_KEY, on ? "1" : null);
	layoutColumns();
	if (!on) renderAgenda();
}

// The notes list, wherever it lives: the phone menu, or the left column.
function showSidebar() {
	$("app").classList.add("menu-open");
	if (leftShut()) showLeft(true);
}

function layoutColumns() {
	const app = $("app"), col = $("rightcol"), cols = wide.matches;
	if (cols && $("agenda").parentElement !== col) $("rightFoot").before($("agenda"), $("toc"));
	if (!cols && $("agenda").parentElement === col) $("notices").before($("toc"), $("agenda"));
	app.classList.toggle("cols", cols);
	app.classList.toggle("left-shut", leftShut());
	app.classList.toggle("right-shut", cols && rightShut());
	app.classList.toggle("agenda-folded", cols && agendaFolded());
	// The sync time and Contents sit in the right column's footer while it
	// shows, else in the note's bar, the sync time at its right end across
	// from the focus timer (floating over the note, it covered text on phones).
	if (cols && !rightShut()) {
		if ($("status").parentElement !== $("rightFoot")) $("rightFoot").append($("tocBtn"), $("status"));
	} else if ($("status").parentElement !== $("bar")) {
		$("count").before($("tocBtn"));
		$("count").after($("status"));
	}
	const label = (btn, on, what) => {
		btn.setAttribute("aria-pressed", String(on));
		btn.setAttribute("aria-label", (on ? "Hide " : "Show ") + what);
		btn.title = (on ? "Hide " : "Show ") + what;
	};
	label($("leftBtn"), !leftShut(), "the notes list");
	label($("rightBtn"), !rightShut(), "the calendar column");
	const fold = $("agendaFold");
	fold.setAttribute("aria-expanded", String(!agendaFolded()));
	fold.setAttribute("aria-label", agendaFolded() ? "Show the agenda" : "Hide the agenda");
	fold.title = fold.getAttribute("aria-label");
	syncNoteTabsLayout();
	if (cols) openAgenda(true);
	else if (!$("agenda").hidden) openAgenda(false);
}

function setupColumns() {
	$("leftBtn").addEventListener("click", () => showLeft(leftShut()));
	$("rightBtn").addEventListener("click", () => showRight(rightShut()));
	$("agendaFold").addEventListener("click", () => foldAgenda(!agendaFolded()));
	wide.addEventListener("change", layoutColumns);
	layoutColumns();
}

function openAgenda(on) {
	if (!on && wide.matches) return; // in the right column it stays
	$("agenda").hidden = !on;
	$("calBtn").setAttribute("aria-expanded", String(on));
	if (on) {
		if (!wide.matches) { openSettings(false); $("toc").hidden = true; }
		renderAgenda();
		loadMonth();
		if (!cal || Date.now() - cal.at > 60000) loadAgenda();
	} else {
		openEvent = null;
		showAddEvent(false);
	}
}

function showAddEvent(on, day = null) {
	inking = null;
	detaching = null;
	$("addEvent").hidden = !on;
	$("evError").textContent = "";
	if (!on) return;
	if (wide.matches && agendaFolded()) foldAgenda(false);
	const now = new Date();
	const start = new Date(Math.ceil(now.getTime() / 1800000) * 1800000); // next half hour
	const hm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
	$("addEvent").reset();
	fillCalendars();
	$("evDate").value = agenda.dayKey(day || start);
	$("evStart").value = hm(start);
	$("evEnd").value = hm(new Date(start.getTime() + 3600000));
	evPrevStart = $("evStart").value;
	$("evEnds").value = "";
	$("evEvery").value = "1";
	fillRepeats(true);
	allDayFields();
	formTarget();
	$("evTitle").focus();
}

// Whether the picked calendar is the notebook's own (else Google's or Nextcloud's).
const toNotebook = (id) => !isNextcloudId(id) && calNotebook && (!id || id === CALENDAR_ID);
const toGoogle = (id) => !isNextcloudId(id) && !toNotebook(id);
// The submit button for the calendar picked in the form.
function formTarget() {
	const id = $("evCalendar").value;
	$("addEvent").querySelector("[type=submit]").textContent = detaching ? "Change this one" : toNotebook(id) ? "Add event" : "Add to " + providerName(id);
}

// ---- Repeats in the add-event form (src/repeatrule.js) ----
// The choices follow the date (every week on Tuesday, the second Tuesday...);
// Custom… takes every N days, weeks, months or years, the weekdays, and which
// day of the month. Ends: never, on a day, or after so many times.
function fillRepeats(reset = false) {
	const sel = $("evRepeat"), day = $("evDate").value, keep = reset ? "" : sel.value;
	const choices = repeatChoices(day);
	sel.textContent = "";
	sel.append(new Option("Never", ""));
	for (const c of choices) sel.append(new Option(c.label, c.value));
	sel.append(new Option("Custom…", "custom"));
	sel.value = [...sel.options].some((o) => o.value === keep) ? keep : keep.startsWith("monthly") ? "monthly" : "";
	const way = $("evMonthWay"), wayKeep = way.value;
	way.textContent = "";
	for (const c of choices.filter((c) => c.value.startsWith("monthly"))) way.append(new Option(c.label.replace(/^Every month /, ""), c.value));
	way.value = [...way.options].some((o) => o.value === wayKeep) ? wayKeep : "monthly";
	const wd = day ? new Date(day + "T12:00").getDay() : 1;
	const box = $("evDaysRow");
	box.textContent = "";
	for (const d of [1, 2, 3, 4, 5, 6, 0]) {
		const b = document.createElement("button");
		b.type = "button";
		b.className = "ev-day";
		b.textContent = WEEKDAY_NAMES[d].slice(0, 2);
		b.title = WEEKDAY_NAMES[d];
		b.dataset.day = d;
		b.setAttribute("aria-pressed", String(d === wd));
		b.addEventListener("click", () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")));
		box.append(b);
	}
	repeatFields();
}
function repeatFields() {
	const v = $("evRepeat").value, unit = $("evUnit").value, ends = $("evEnds").value;
	$("evCustomRow").hidden = v !== "custom";
	$("evMonthWay").hidden = v !== "custom" || unit !== "monthly";
	$("evDaysRow").hidden = v !== "custom" || unit !== "weekly";
	$("evEndsRow").hidden = !v;
	$("evUntil").hidden = ends !== "until";
	$("evCount").hidden = $("evCountWord").hidden = ends !== "times";
	if (ends === "until" && !$("evUntil").value && $("evDate").value) $("evUntil").value = plusDays($("evDate").value, 90);
}
// The rule picked in the form, or null for Never.
function formRule() {
	const v = $("evRepeat").value, day = $("evDate").value;
	if (!v) return null;
	const choices = repeatChoices(day);
	if (v !== "custom") return choices.find((c) => c.value === v)?.rule || null;
	const freq = $("evUnit").value;
	const interval = Math.min(99, Math.max(1, parseInt($("evEvery").value, 10) || 1));
	const base = freq === "monthly" ? choices.find((c) => c.value === $("evMonthWay").value)?.rule : null;
	const days = freq === "weekly" ? [...$("evDaysRow").querySelectorAll("[aria-pressed=true]")].map((b) => Number(b.dataset.day)).sort((a, b) => a - b) : [];
	return { freq, interval, days, nth: base?.nth || 0, weekday: base?.weekday || 0 };
}

// An .ics file's events, into the notebook's calendar or the Google or
// Nextcloud calendar picked in the form (src/ics.js).
async function importIcs() {
	const file = await chooseFile(".ics,text/calendar");
	if (!file) return;
	const ics = await import("./ics.js");
	let events;
	try { events = ics.readIcs(await file.text()); } catch (e) { return toast("Couldn't read that calendar file: " + e.message, 8000); }
	if (!events.length) return toast("That file has no events in it.");
	const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
	if (calNotebook && !isNextcloudId($("evCalendar").value)) {
		const folder = calFolder();
		const uid = (t) => { const m = /^uid:\s*(.+?)\s*$/m.exec(t || ""); if (!m) return ""; try { return m[1].startsWith('"') ? JSON.parse(m[1]) : m[1]; } catch { return m[1]; } };
		const existing = new Set(visible().filter((n) => !n.binary && n.path.toLowerCase().startsWith(folder.toLowerCase())).map((n) => uid(n.text)).filter(Boolean));
		const plan = ics.planIcs(events, existing);
		const notes = [
			plan.past && `${plural(plan.past, "event")} already over ${plan.past === 1 ? "is" : "are"} left out.`,
			plan.already && `${plural(plan.already, "event")} ${plan.already === 1 ? "was" : "were"} imported before and ${plan.already === 1 ? "is" : "are"} left as ${plan.already === 1 ? "it is" : "they are"}.`,
			plan.simplified && `${plural(plan.simplified, "event")} repeat${plan.simplified === 1 ? "s" : ""} in a way this calendar can't (every other week, the second Tuesday...), so only the first date comes in.`,
		].filter(Boolean);
		if (!plan.add.length) return toast(notes.join(" ") || "Nothing to import.", 8000);
		const count = new Set(plan.add.map((a) => a.event)).size; // a Mon/Wed/Fri event is one event in three notes
		if (!confirm(`Add ${plural(count, "event")} to the calendar?` + (notes.length ? "\n\n" + notes.join("\n") : ""))) return;
		for (const a of plan.add) await dataviewVault.create(folder, eventName({ title: a.event.title, start: a.part.start }), () => a.text, { open: false });
		renderTree();
		scheduleSync();
		refreshNotebookCalendar();
		toast(`Added ${plural(count, "event")} to the calendar.`, 6000);
		return;
	}
	const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const plan = ics.planGoogle(events, timeZone);
	const calendarId = $("evCalendar").value || "";
	const calName = $("evCalendar").selectedOptions[0]?.textContent || providerName(calendarId);
	if (!plan.add.length) return toast(`Nothing to import: ${plural(plan.past, "event")} already over.`, 8000);
	if (!confirm(`Add ${plural(plan.add.length, "event")} to ${calName}?` + (plan.past ? `\n\n${plural(plan.past, "event")} already over ${plan.past === 1 ? "is" : "are"} left out.` : "") + (isNextcloudId(calendarId) ? "\n\nEvents already there from this file are kept, not doubled." : "\n\nEvents Google already has from this file are updated, not doubled."))) return;
	const note = toast(`Importing: 0 of ${plan.add.length}…`, 10 * 60000);
	let imported = 0;
	const failed = [];
	try {
		for (let i = 0; i < plan.add.length; i += 40) {
			const r = await calendarDo((c) => c.importEvents(calendarId, plan.add.slice(i, i + 40)));
			imported += r.imported;
			failed.push(...r.failed);
			note.set(`Importing: ${Math.min(i + 40, plan.add.length)} of ${plan.add.length}…`);
		}
	} catch (e) {
		failed.push({ title: "", error: e.message });
	} finally {
		note.close();
	}
	loadAgenda(true);
	toast(`Imported ${plural(imported, "event")} to ${calName}.` + (failed.length ? ` ${plural(failed.length, "event")} didn't go in: ${failed.slice(0, 3).map((f) => (f.title ? f.title + ": " : "") + f.error).join("; ")}` : ""), 10000);
}

let evPrevStart = ""; // the start time the end was last set from

// Calendars you can add to, main one first; the last one used is picked.
function fillCalendars() {
	const list = (cal?.calendars || []).filter((c) => c.writable).sort((a, b) => b.primary - a.primary);
	const sel = $("evCalendar");
	sel.textContent = "";
	for (const c of list) sel.append(new Option(c.primary && agenda.calendarLabel(c) !== "Main" ? `${agenda.calendarLabel(c)} (main)` : agenda.calendarLabel(c), c.id));
	const last = readRaw("wr1t3rEventCal");
	if (list.some((c) => c.id === last)) sel.value = last;
	$("evCalendarRow").hidden = list.length < 2;
	pickColor("");
}

// Swatches: the calendar's own color (the default), then Google's event colors.
let eventColor = "";
function pickColor(id) {
	eventColor = id;
	const box = $("evColors");
	const calColor = cal?.calendars?.find((c) => c.id === ($("evCalendar").value || cal.calendars.find((x) => x.primary)?.id))?.color;
	box.textContent = "";
	const swatch = (value, color, label) => {
		const b = document.createElement("button");
		b.type = "button";
		b.setAttribute("role", "radio");
		b.setAttribute("aria-checked", String(value === id));
		b.setAttribute("aria-label", label);
		b.title = label;
		if (/^#[0-9a-f]{3,8}$/i.test(color || "")) b.style.setProperty("--sw", color);
		b.addEventListener("click", () => pickColor(value));
		return b;
	};
	const def = swatch("", calColor, "Calendar color");
	def.classList.add("cal");
	box.append(def);
	for (const [value, [label, color]] of Object.entries(agenda.EVENT_COLORS)) box.append(swatch(value, color, label));
}

function allDayFields() {
	const all = $("evAllDay").checked;
	$("evTimes").hidden = all;
	$("evStart").required = $("evEnd").required = !all;
	$("evEndDate").hidden = !all;
	if (all && !$("evEndDate").value) $("evEndDate").value = $("evDate").value;
}

async function addEvent(e) {
	e.preventDefault();
	if (!navigator.onLine && !calNotebook) { $("evError").textContent = "Adding events needs a connection."; return; }
	const all = $("evAllDay").checked;
	if (all && $("evEndDate").value && $("evEndDate").value < $("evDate").value) { $("evError").textContent = "The last day is before the first."; return; }
	const calendarId = $("evCalendar").value;
	// A repeat starts on the first day its rule falls on (the next Monday,
	// the next second Tuesday), and the end moves with it.
	const rule = formRule();
	let date = $("evDate").value, endDate = $("evEndDate").value;
	if (rule) {
		if (rule.freq === "weekly" && $("evRepeat").value === "custom" && !rule.days.length) { $("evError").textContent = "Pick at least one day of the week."; return; }
		const first = firstDay(rule, date);
		if (first !== date) {
			const by = Math.round((new Date(first + "T12:00") - new Date(date + "T12:00")) / 864e5);
			if (endDate) endDate = plusDays(endDate, by);
			date = first;
		}
	}
	const ends = rule ? $("evEnds").value : "";
	const until = ends === "until" ? $("evUntil").value : "";
	const times = ends === "times" ? Math.min(999, Math.max(1, parseInt($("evCount").value, 10) || 1)) : 0;
	if (ends === "until" && (!until || until < date)) { $("evError").textContent = "The repeat's last day is before its first."; return; }
	const submit = $("addEvent").querySelector("[type=submit]");
	submit.disabled = true;
	try {
		const body = agenda.formEvent({
			title: $("evTitle").value, allDay: all, date, endDate,
			startTime: $("evStart").value, endTime: $("evEnd").value, reminder: $("evReminder").value, location: $("evLocation").value,
			colorId: eventColor,
		}, Intl.DateTimeFormat().resolvedOptions().timeZone);
		if (calendarId) { body.calendarId = calendarId; storeRaw("wr1t3rEventCal", calendarId); }
		if (rule && toGoogle(calendarId)) body.recurrence = [rrule(rule, { until, times, allDay: all })];
		else if (rule) Object.assign(body, { repeat: ruleText(rule), until, times });
		await calendarDo((c) => c.addEvent(body));
		const inked = inking, detached = detaching;
		showAddEvent(false);
		if (inked) await writeMarks(inked.day, (t) => removeMark(t, inked));
		if (detached) {
			try { await calendarDo((c) => c.deleteEvent(detached.calendar, detached.id, "one")); }
			catch (err) { toast(`Added the changed one, but couldn't take ${agenda.eventStart(detached).toLocaleDateString([], { month: "short", day: "numeric" })} off the series: ${err.message}`, 8000); }
		}
		forgetCalendarEvents();
		forgetWeekEvents();
		const where = cal?.calendars?.find((c) => c.id === calendarId);
		const repeats = rule ? ` ${ruleLabel(rule, { until, times })}, from ${new Date(date + "T12:00").toLocaleDateString([], { month: "short", day: "numeric" })}.` : "";
		toast((calNotebook && !isNextcloudId(calendarId) ? `Added “${body.title}”.` : `Added “${body.title}” to ${where && !where.primary ? agenda.calendarLabel(where) : providerName(calendarId)}.`) + repeats, repeats ? 6000 : undefined);
		cal = cal && { ...cal, at: 0 };
		monthData = null; pickData = null;
		await loadAgenda();
	} catch (err) {
		if (err instanceof AuthError) return signOut(SIGNED_OUT);
		$("evError").textContent = "Couldn't add it: " + err.message;
	} finally {
		submit.disabled = false;
	}
}

// Calendar alerts while wr1t3r is open (Google's own app handles them when it
// isn't), and task reminders on a device that doesn't get them pushed.
function checkAlerts() {
	const events = cal ? visibleEvents() : null;
	const now = Date.now();
	const since = Number(readRaw(ALERTED_KEY)) || now;
	storeRaw(ALERTED_KEY, now);
	if (!pushHere && featureOn("reminders")) for (const r of dueReminders(upcomingReminders(), since, now)) if (!sentToCalendar(r)) alertUser("Reminder", r.title);
	if (!events) return;
	for (const due of agenda.dueAlerts(events, since, now)) alertUser(due.event.title, agenda.alertText(due));
}

function setupAgenda() {
	$("calBtn").addEventListener("click", (e) => {
		e.stopPropagation();
		unlockSound();
		askToNotify();
		// In the right column: show/hide the column (and the agenda in Classic).
		if (wide.matches) {
			if (notebooksOn()) { showRight(rightShut()); return; }
			if (rightShut() || agendaFolded()) { storeRaw(RIGHT_KEY, null); foldAgenda(false); } else foldAgenda(true);
			return;
		}
		openAgenda($("agenda").hidden);
	});
	$("monthPrev").addEventListener("click", () => showMonth(-1));
	$("monthNext").addEventListener("click", () => showMonth(1));
	$("monthToday").addEventListener("click", () => showMonth(0));
	desk.addEventListener("change", () => { renderAgenda(); loadMonth(); });
	$("addEventBtn").addEventListener("click", () => showAddEvent($("addEvent").hidden));
	$("agendaClose").addEventListener("click", closeDateAgenda);
	$("calPageBtn").addEventListener("click", () => { if (!wide.matches) openAgenda(false); openCalendar(); });
	$("evImport").addEventListener("click", importIcs);
	$("evCancel").addEventListener("click", () => showAddEvent(false));
	$("evAllDay").addEventListener("change", allDayFields);
	// Events are hour blocks: moving the start moves the end with it (keeping
	// a length you set); the end can still be changed on its own.
	$("evStart").addEventListener("change", () => {
		$("evEnd").value = agenda.endAfterStart($("evStart").value, evPrevStart, $("evEnd").value);
		evPrevStart = $("evStart").value;
	});
	$("evCalendar").addEventListener("change", () => { pickColor(eventColor); formTarget(); });
	$("evDate").addEventListener("change", () => { if ($("evEndDate").value < $("evDate").value) $("evEndDate").value = $("evDate").value; fillRepeats(); });
	for (const id of ["evRepeat", "evUnit", "evEnds"]) $(id).addEventListener("change", repeatFields);
	$("addEvent").addEventListener("submit", addEvent);
	document.addEventListener("click", (e) => {
		// The list redraws on each tap, so a tapped row may already be gone.
		if (!e.target.isConnected) return;
		if (notebooksOn() && wide.matches && dateAgendaOpen() && !e.target.closest("#agenda, #calBtn")) { closeDateAgenda(); return; }
		if (!$("agenda").hidden && !e.target.closest("#agenda, #calBtn")) openAgenda(false);
	});
	document.addEventListener("keydown", (e) => {
		if (e.key !== "Escape") return;
		if (notebooksOn() && wide.matches && dateAgendaOpen()) { closeDateAgenda(); return; }
		if (!$("agenda").hidden) openAgenda(false);
	});
	document.addEventListener("pointerdown", unlockSound, { once: true });
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState !== "visible") return;
		checkAlerts();
		if (!cal || Date.now() - cal.at > 5 * 60000) loadAgenda();
	});
	window.addEventListener("online", () => loadAgenda());
	setInterval(checkAlerts, 20000);
	setInterval(() => document.visibilityState === "visible" && loadAgenda(), 10 * 60000);
	setInterval(renderAgenda, 60000); // "past" styling and the next-event label
	renderAgenda();
	// Knowing first whether push covers this device, so nothing alerts twice.
	markReminders().finally(checkAlerts);
	loadAgenda();
	// No Worker, no push: reminders come while wr1t3r is open.
	if (onDropbox) {
		$("remSeg").hidden = true;
		$("remHint").textContent = "Tasks with a ⏰ time notify you while wr1t3r is open, in any tab. To be reminded with it closed, connect Nextcloud or Google Calendar (Settings > Features) and pick a calendar here.";
	}
}

// ---- start -------------------------------------------------------------------------

function showLogin(message = "") {
	applyTheme();
	$("login").hidden = false;
	$("login-error").textContent = message;
	$("dropboxStart").hidden = !dropboxAppKey();
	// The product build (VITE_DROPBOX_ONLY) has no Worker to sign in to.
	if (DROPBOX_ONLY && dropboxAppKey()) {
		$("tokenLogin").remove();
		$("dropboxLead").textContent = "Your notes stay in your own storage. They never pass through anyone else's server.";
		$("dropboxLead").hidden = false;
		// Google Drive waits on Google's review of the app; until then its button says Coming soon.
		if (DRIVE_READY && googleClientId()) {
			$("driveStart").disabled = false;
			$("driveSoon").hidden = true;
			$("driveStart").onclick = () => {
				setStorageKind("gdrive");
				beginGoogleSignIn({ scopes: DRIVE_SCOPES, redirectUri: location.origin + "/" }).catch((err) => {
					setStorageKind("worker");
					$("login-error").textContent = "Couldn't start Google sign-in: " + err.message;
				});
			};
		}
	} else {
		$("moreLogin").hidden = false;
		$("token").focus();
	}
	setupNextcloudLogin();
	if (folderSupported()) {
		$("localStart").disabled = false;
		$("localSoon").hidden = true;
		$("localStart").onclick = pickFolderNotebook;
	} else $("localSoon").textContent = "Needs Chrome or Edge on a computer";
	$("dropboxStart").onclick = () => {
		setStorageKind("dropbox");
		beginDropboxSignIn({ redirectUri: location.origin + location.pathname }).catch((err) => {
			setStorageKind("worker");
			$("login-error").textContent = "Couldn't start Dropbox sign-in: " + err.message;
		});
	};
	$("login").onsubmit = async (e) => {
		e.preventDefault();
		setToken($("token").value.trim());
		try {
			await remote.check();
			$("login").hidden = true;
			start();
		} catch (err) {
			setToken("");
			$("login-error").textContent = err instanceof AuthError ? "That token didn't work." : "Couldn't reach wr1t3r: " + err.message;
		}
	};
}

// ---- "My Computer": the notebook in a folder on this computer (src/folderstorage.js)

let notebookFolderName = "";

function folderPlace() {
	return `Notes are kept on this computer, in the “${notebookFolderName || "notes"}” folder you picked, as plain files. Edits made there with other apps come in on the next sync. Back the folder up as you would any other.`;
}

// Picking the folder from the start page. A fresh page then opens the notebook there.
async function pickFolderNotebook() {
	$("login-error").textContent = "";
	let handle;
	try {
		handle = await window.showDirectoryPicker({ id: "wr1t3r-notebook", mode: "readwrite", startIn: "documents" });
	} catch (e) {
		if (e?.name !== "AbortError") $("login-error").textContent = "Couldn't open that folder: " + e.message;
		return;
	}
	if ((await folderPermission(handle, true)) !== "granted") { $("login-error").textContent = "wr1t3r needs your OK to save in that folder."; return; }
	await meta.set(FOLDER_KEY, handle);
	setStorageKind("folder");
	location.replace(location.pathname);
}

// Opening the page with the notebook on this computer. The browser may want
// an OK again after the tab was closed (unless "Allow on every visit" was
// picked), and asking needs a click, so the start page offers one.
async function openFolderNotebook() {
	const handle = await meta.get(FOLDER_KEY).catch(() => null);
	if (!handle) {
		setStorageKind("worker");
		sessionStorage.setItem("wr1t3r-msg", SIGNED_OUT);
		return location.replace(location.pathname);
	}
	notebookFolderName = handle.name;
	if ((await folderPermission(handle)) === "granted") return start();
	showLogin();
	for (const el of [document.querySelector(".login-choices"), $("moreLogin"), $("dropboxLead")]) el.hidden = true;
	$("folderReopenText").textContent = `Your notes are in the “${handle.name}” folder on this computer. Your browser wants your OK to open it again.`;
	$("folderReopen").hidden = false;
	$("folderReopenGo").focus();
	$("folderReopenGo").onclick = async () => {
		if ((await folderPermission(handle, true)) !== "granted") { $("login-error").textContent = "wr1t3r can't open your notes without that OK."; return; }
		$("login").hidden = true;
		start();
	};
	$("folderReopenOther").onclick = () => signOut();
}

// Settings > Sync and files, for a notebook on Nextcloud.
function nextcloudPlace() {
	const c = nextcloudCreds() || {};
	return `Notes are kept on your Nextcloud at ${c.server}, in the ${c.folder || DEFAULT_FOLDER} folder. Files you add there from Nextcloud's own apps show up here on the next sync, and Nextcloud keeps earlier versions of every note.`;
}

// The one-time setting a Nextcloud needs before this page may talk to it
// (WebAppPassword with this page's address), filled into box: links into
// that server's app store and admin settings, a copy button, and a quiet
// check every few seconds, with no password, that calls onAllowed once the
// setting is saved. Returns a function that stops the checking.
function showNextcloudHelp(box, server, onAllowed) {
	const s = serverAddress(server);
	const links = webAppPasswordLinks(s);
	const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
	const link = (href, words) => el("a", { href, textContent: words, target: "_blank", rel: "noopener" });
	const copy = el("button", { type: "button", textContent: "Copy", className: "nc-copy" });
	copy.addEventListener("click", async () => {
		try { await navigator.clipboard.writeText(location.origin); copy.textContent = "Copied"; } catch { copy.textContent = "Select it and copy"; }
		setTimeout(() => (copy.textContent = "Copy"), 2500);
	});
	const status = el("p", { className: "nc-wait", textContent: "wr1t3r connects by itself once that's saved." });
	box.replaceChildren(
		el("p", {}, el("strong", { textContent: "Your Nextcloud needs one setting." }), ` wr1t3r couldn't get an answer it's allowed to read from ${s || "that address"}. If the address is right, whoever runs it (on your own server, that's you) makes this one-time setting:`),
		el("ol", {},
			el("li", {}, links ? link(links.install, "Install WebAppPassword") : "Install WebAppPassword", " from your Nextcloud's apps, signed in as an admin."),
			el("li", {}, links ? link(links.settings, "Open its settings") : "Open Administration settings › WebAppPassword", ", add ", el("code", { textContent: location.origin }), " ", copy, " to the allowed WebDAV/CalDAV origins, and press Save.")),
		status,
		el("p", {}, "Can't install apps on your Nextcloud? Your admin can add the same permission in the web server instead. ", link("https://wr1t3r.app/help.html#nextcloud", "Help with Nextcloud")),
	);
	box.hidden = false;
	box.scrollIntoView({ block: "nearest" });
	let stopped = false;
	const until = Date.now() + 15 * 60000;
	const check = async () => {
		if (stopped) return;
		if (Date.now() > until) { status.textContent = "Saved the setting? Press Connect again."; return; }
		if (document.visibilityState === "visible" && (await nextcloudAllowsPage(s))) {
			if (stopped) return;
			stopped = true;
			status.textContent = "Your Nextcloud allows wr1t3r now. Connecting…";
			onAllowed();
			return;
		}
		setTimeout(check, 4000);
	};
	setTimeout(check, 4000);
	return () => { stopped = true; };
}

// Signing in to a notebook on the person's own Nextcloud: address, username
// and an app password, checked before anything is kept (src/nextcloud.js).
function setupNextcloudLogin() {
	const open = () => {
		if (!$("ncForm").hidden) { $("ncForm").hidden = true; $("ncStart").setAttribute("aria-expanded", "false"); return; }
		$("ncForm").hidden = false;
		$("ncStart").setAttribute("aria-expanded", "true");
		if ($("token")) $("token").required = false; // Enter here mustn't ask for a Worker token
		$("ncServer").focus();
	};
	$("ncStart").onclick = open;
	const passLink = () => {
		const s = serverAddress($("ncServer").value);
		$("ncPassLink").hidden = !s;
		if (s) $("ncPassLink").href = s + "/index.php/settings/user/security";
	};
	let stopHelp = () => {};
	$("ncServer").oninput = () => { passLink(); stopHelp(); $("ncHelp").hidden = true; };
	const connect = async () => {
		$("login-error").textContent = "";
		stopHelp();
		$("ncHelp").hidden = true;
		$("ncConnect").disabled = true;
		$("ncConnect").textContent = "Connecting…";
		try {
			await connectNextcloud({ server: $("ncServer").value, user: $("ncUser").value, password: $("ncPass").value, folder: $("ncFolder").value });
			setStorageKind("nextcloud");
			// A fresh page, so storage and everything that depends on it is Nextcloud's.
			location.replace(location.pathname);
		} catch (err) {
			$("ncConnect").disabled = false;
			$("ncConnect").textContent = "Connect";
			if (err.reason === "blocked") stopHelp = showNextcloudHelp($("ncHelp"), $("ncServer").value, connect);
			else $("login-error").textContent = err.message;
		}
	};
	$("ncConnect").onclick = connect;
	$("ncForm").addEventListener("keydown", (e) => {
		if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); connect(); }
	});
}

let refreshKeyboardBar = null;

// Vault attachments (images, PDFs, audio, video): the list, kept for offline
// use; the files themselves are fetched when shown (src/attachments.js).
let attachments = [];
let attachmentsLoaded = false;
async function loadAttachments() {
	try { attachments = (await meta.get("attachments")) || []; } catch {}
	try { ocrIndex = (await meta.get("ocr")) || {}; } catch {}
	if (attachments.length) { attachmentsLoaded = true; vaultTouched(); renderHome(); }
}
async function refreshAttachments() {
	try {
		const list = await remote.attachments();
		const changed = JSON.stringify(list) !== JSON.stringify(attachments);
		attachments = list;
		attachmentsLoaded = true;
		if (changed) { meta.set("attachments", list).catch(() => {}); vaultTouched(); renderHome(); }
	} catch {}
	if (ocrOn()) readPictures({ quiet: true, max: 10 });
}

// Searchable pictures and PDFs (src/ocr.js, worker/ocr.js): the Worker has
// Claude read each one once; search looks through the text. With no Worker,
// or one without the Anthropic key, this device reads them (src/localocr.js).
let ocrIndex = {};
let ocrBusy = false;
let ocrHere = onDropbox;
async function readHere(f) {
	const { readText } = await import("./localocr.js");
	const text = await readText(await remote.attachment(f.path), attachmentType(f.path));
	return { path: f.path, version: f.version, text };
}
async function readPictures({ quiet = false, max = Infinity } = {}) {
	if (ocrBusy || !navigator.onLine) return;
	ocrBusy = true;
	let note = null, done = 0, failed = 0;
	try {
		if (!ocrHere) ocrIndex = { ...ocrIndex, ...(await api.ocrIndex()) };
		const todo = unread(attachments, ocrIndex).slice(0, max);
		if (!todo.length) { if (!quiet) toast("Every picture and PDF is searchable already."); return; }
		if (!quiet) note = toast(`Reading ${todo.length} pictures and PDFs…`, 600000);
		for (const f of todo) {
			try {
				let r;
				try {
					r = ocrHere ? await readHere(f) : await api.ocr(f.path);
				} catch (e) {
					if (!(e.status === 501 && e.body?.setup)) throw e;
					ocrHere = true; // the Worker has no Anthropic key
					r = await readHere(f);
				}
				ocrIndex = { ...ocrIndex, [r.path]: { version: r.version, text: r.text } };
				done++;
			} catch (e) {
				failed++;
				if (e.status === 501) { setOcrOn(false); toast(e.message, 8000); break; }
			}
			note?.set(`Reading pictures and PDFs: ${done + failed} of ${todo.length}`);
		}
		meta.set("ocr", ocrIndex).catch(() => {});
		if ($("filter").value.trim()) renderTree();
		note?.close();
		if (!quiet) toast(`Read ${done} ${done === 1 ? "file" : "files"}; search finds their text now.` + (failed ? ` ${failed} couldn't be read.` : ""), 6000);
	} catch (e) {
		note?.close();
		if (!quiet) toast("Couldn't read pictures: " + e.message, 6000);
	} finally {
		ocrBusy = false;
	}
}
function searchablePictures() {
	if (!navigator.onLine) return toast("Reading pictures needs a connection.");
	const n = unread(attachments, ocrIndex).length;
	if (n > 20 && !confirm(ocrHere
		? `Read the text in ${n} pictures and PDFs on this device? It can take a while, and the first time downloads about 7 MB. New ones are read as they're added.`
		: `Send ${n} pictures and PDFs to Claude to read their text? Each costs a little on your Anthropic account. New ones are read as they're added.`)) return;
	setOcrOn(true);
	readPictures();
}
async function openAttachment(path) {
	const w = window.open("", "_blank");
	try {
		const url = await dataviewVault.attachmentURL(path);
		if (w) w.location = url; else location.href = url;
	} catch (e) {
		w?.close();
		toast("Couldn't open it: " + e.message);
	}
}

// Pictures pasted or dropped into a note (src/paste.js): saved in the vault
// where Obsidian's settings say, and linked the way Obsidian would link them.
let obsidianApp = null;
async function uploadPicture(file, notePath) {
	if (!navigator.onLine) { toast("Adding a picture needs a connection."); throw new Error("offline"); }
	if (file.size > 20 * 1024 * 1024) { toast("Pictures can be up to 20 MB."); throw new Error("too big"); }
	obsidianApp ??= await api.obsidian().catch(() => ({}));
	const from = notePath || commonFolder(visible()) + "x.md";
	const folder = pictureFolder(obsidianApp.attachmentFolderPath, from);
	const taken = () => [...attachments.map((f) => f.path), ...notes.keys()];
	try {
		for (let tries = 0; tries < 3; tries++) {
			const path = freePath(folder + pictureName(file), taken());
			const added = await remote.uploadAttachment(path, file);
			if (!added) { attachments.push({ path, version: "", size: 0 }); continue; } // taken on the vault, not here yet
			attachments = [...attachments.filter((f) => f.path !== path), added];
			meta.set("attachments", attachments).catch(() => {});
			vaultTouched();
			return pictureLink(path, from, obsidianApp, attachments.map((f) => f.path));
		}
		throw new Error("no free name");
	} catch (e) {
		toast("Couldn't add the picture: " + e.message);
		throw e;
	}
}

// Export or print one note: the Compile dialog with just that note.
// Export as website (src/website.js): every note marked publish: true, as a
// zip of web pages. Runs in the page, so it's the same on every build.
async function exportWebsite(opts) {
	if (!attachmentsLoaded) await refreshAttachments();
	const { openWebsite } = await import("./websiteview.js");
	openWebsite({
		notes: () => visible().filter((n) => !n.binary).map((n) => ({ path: n.path, text: dataviewVault.text(n.path) ?? n.text ?? "" })),
		attachments: () => attachments.map((f) => f.path),
		blob(path) {
			const file = attachments.find((f) => f.path === path);
			if (!file) throw new Error("not found");
			return attachmentBlob(file, (p) => remote.attachment(p));
		},
		theme: () => ({ ...readTheme(readRaw("wr1t3rThemeFamily"), readRaw("wr1t3rTheme")), tones: readTones(readRaw("wr1t3rColors")), headings: readHeadings(readRaw("wr1t3rHeadings")), mixtape: mixtapeVars(readMixtape(readRaw("wr1t3rMixtape"))) }),
		font: () => FONTS[fontName] && fontName !== "serif" ? FONTS[fontName] : "",
		following: follows,
		sites: lookupSites,
		async saveNote(path, text) {
			if (dataviewVault.text(path) != null) await dataviewVault.write(path, () => text);
			else {
				if (!visible().length) throw new Error("the notebook hasn't loaded yet");
				await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
				renderStatus();
				renderTree();
				scheduleSync();
			}
		},
		worker: (path, init = {}) => fetch(path, { ...init, headers: { ...(init.headers || {}), ...(token() ? { Authorization: "Bearer " + token() } : {}) } }),
		toast,
	}, opts);
}

async function setPublished(path, on) {
	if (!path) return;
	await dataviewVault.write(path, (t) => setProperty(t, "publish", on));
	refreshPublish();
	const why = on && notPublishedWhy(path, dataviewVault.text(path));
	toast(why ? "Marked publish: true, but it won't be on the site. " + why : on ? "Added. It goes online the next time you publish or export the site (the globe, then Export as website)." : "This note won't be on the website. If it's online now, delete its page from your host after the next export.", why ? 8000 : 4000);
}

// The toolbar's globe: whether this note is on the website, and the site.
function refreshPublish() {
	const path = editor?.path;
	toolbarUi?.refreshPublish(!!path && isPublished(path, path === editor.path ? editor.text() : ""));
}

function publishMenu(view, btn) {
	const path = editor.path;
	const on = !!path && isPublished(path, editor.text());
	const b = btn.getBoundingClientRect();
	const status = () => Object.assign(document.createElement("p"), { className: "menu-note", textContent: !path ? "No note open." : on ? "This note is on your website." : "This note isn't on your website." });
	showMenu([
		status,
		...(path && !view.state.readOnly ? [[on ? "Remove from my website" : "Add to my website", () => setPublished(path, !on)]] : []),
		// One click, once Export as website has remembered a Neocities key here.
		...(hasNeocitiesKey() ? [["Publish to Neocities", () => exportWebsite({ now: "neocities" })]] : []),
		["Export as website…", () => exportWebsite()],
	], b.left, b.bottom + 4);
}

function exportNote(path) {
	const note = path && notes.get(path);
	if (!note || note.deleted || note.binary) return;
	let settings = {};
	openCompileDialog({
		single: true,
		folder: path,
		label: name(path),
		parts: () => [{ kind: "note", path, depth: 0 }],
		text: (p) => (p === path && editor.path === path ? editor.text() : dataviewVault.text(p)),
		embed: (nm) => {
			const p = resolveNote({ note: nm, heading: "", wiki: true }, path, visible().map((n) => n.path));
			const t = p && dataviewVault.text(p);
			return t == null ? null : cleanNote(t);
		},
		settings: () => ({ headings: "none", ...settings }),
		async saveSettings(s) { settings = s; },
		async image(nm) {
			const p = dataviewVault.resolveAttachment(nm, path);
			const file = p && attachmentKind(p) === "image" && attachments.find((f) => f.path === p);
			return file ? attachmentBlob(file, (q) => remote.attachment(q)) : null;
		},
		toast,
	});
}

// Version history of the open note (src/history.js, src/historyview.js).
// Restoring goes through the editor, so Undo brings the newer text back, and
// the text being replaced is kept as a copy first.
function showHistory() {
	const path = editor.path, view = editor.view;
	if (!path || notes.get(path)?.binary) return;
	openHistory({
		path,
		name: name(path),
		current: () => view.state.doc.toString(),
		copies: () => versions.copies(path),
		async restore(text) {
			if (editor.path !== path || view.state.readOnly) return toast("Open the note to restore it.");
			const before = view.state.doc.toString();
			await versions.keep(path, before, { force: true });
			if (text !== before) view.dispatch({ changes: diffChange(before, text), userEvent: "input.restore", scrollIntoView: true });
			toast("Restored. Undo brings back the newer text.", 4000);
		},
	});
}

// Conflict copies (src/conflict.js, src/conflictview.js). A note open that is
// "Note (conflict DATE).md" gets a bar saying so, whose button compares it
// with the note and settles the two: the note keeps one version or every
// line of both, and the copy is deleted. The note's text changes through the
// editor, so Undo (and Version history) bring the old text back.
function renderConflictBar() {
	const bar = $("conflictBar");
	const copy = editor?.path, orig = conflictOf(copy);
	const o = orig ? notes.get(orig) : null;
	if (!o || o.deleted || o.binary || notes.get(copy)?.binary) { bar.hidden = true; return; }
	const open = document.createElement("button");
	open.type = "button";
	open.className = "props-btn props-primary";
	open.textContent = "Compare and settle…";
	open.addEventListener("click", () => settleConflict(copy));
	const text = document.createElement("span");
	text.textContent = `This is a conflict copy of “${name(orig)}”: it changed in two places before they synced, so both versions were kept. Its tasks don't show in task lists.`;
	bar.replaceChildren(text, open);
	bar.hidden = false;
}

function settleConflict(copy) {
	const orig = conflictOf(copy), o = orig ? notes.get(orig) : null, c = notes.get(copy);
	if (!o || o.deleted || !c || c.deleted) return toast("The note this was copied from is gone. Rename this one to keep it.", 4000);
	if (o.binary || c.binary) return;
	const textOf = (p) => (p === editor.path ? editor.text() : notes.get(p).text);
	const dropCopy = async () => {
		await change(copy, (cur) => (cur?.base ? { ...cur, deleted: true, dirty: true } : null));
		editor.forget(copy);
		closeTab(copy);
		renderTree();
		renderStatus();
		scheduleSync(0);
	};
	const settle = async (text, done) => {
		openNote(orig);
		const view = editor.view;
		if (editor.path !== orig || view.state.readOnly) return toast("Couldn't open the note to change it.");
		const before = view.state.doc.toString();
		if (text != null && text !== before) {
			await versions.keep(orig, before, { force: true });
			view.dispatch({ changes: diffChange(before, text), userEvent: "input.restore", scrollIntoView: true });
		}
		await dropCopy();
		toast(done, 5000);
	};
	openConflict({
		name: name(copy),
		original: name(orig),
		day: conflictDay(copy),
		originalText: () => textOf(orig),
		copyText: () => textOf(copy),
		keepOriginal: () => settle(null, `Kept “${name(orig)}” and deleted the copy.`),
		useCopy: () => settle(textOf(copy), `“${name(orig)}” now has the copy's text. Undo brings its old text back.`),
		merge: (text) => settle(text, `“${name(orig)}” now has the lines from both. Give it a look; Undo brings its old text back.`),
	});
}

// The smallest single change that turns a into b.
function diffChange(a, b) {
	let from = 0;
	while (from < a.length && from < b.length && a[from] === b[from]) from++;
	let ea = a.length, eb = b.length;
	while (ea > from && eb > from && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
	return { from, to: ea, insert: b.slice(from, eb) };
}

// What dataviewjs blocks (src/dataview.js) may read: notes on this device, and
// public web pages through the Worker, as the clipper fetches them.
const dataviewVault = {
	// Where new task list notes go (Settings > Features > Folders).
	listsFolder: () => ownFolder("lists"),
	// Text from outside the notebook, whose dataviewjs blocks never run.
	untrusted: (path) => ["clippings", "uploads"].some((id) => path.toLowerCase().startsWith(ownFolder(id).toLowerCase())),
	paths: () => cachedPaths("notes", (n) => !n.binary && !isBoardPath(n.path)),
	files: () => cachedPaths("files", (n) => !n.binary),
	// A base changing a note's property: the open note through the editor (so
	// it can be undone there), others saved and synced like any edit.
	async write(path, change1) {
		const note = notes.get(path);
		if (!note || note.deleted || note.binary) return;
		// Moving a log to a done shelf (a board lane, say) dates it.
		const fn = (t) => { const a = change1(t); return stampFinished(t, a, isoDate(new Date())) ?? a; };
		if (path === editor.path) {
			const before = editor.view.state.doc.toString(), after = fn(before); // "\n" breaks, as CodeMirror counts them
			if (after !== before) editor.view.dispatch({ changes: diffChange(before, after), userEvent: "input.base" });
			return;
		}
		const after = fn(note.text);
		if (after === note.text) return;
		await change(path, (cur) => (cur ? { ...cur, text: after, dirty: true } : cur));
		editor.forget(path);
		renderStatus();
		renderTree();
		scheduleSync();
	},
	text: (path) => { const n = notes.get(path); return n && !n.deleted && !n.binary ? n.text : null; },
	// The vault's property types (src/properties.js), kept in _wr1t3r/Property Types.md.
	propertyTypes: () => propertyTypes(),
	propertyUsage: () => propertyUsageNow(),
	setPropertyType: (key, type) => setPropertyType(key, type),
	// A base's "+ New": the note's text as New note would start it.
	newNoteText: (path) => (startsBlank(path) ? "" : withTitleHeading(newNoteFrontmatter(name(path), new Date().toLocaleDateString("en-CA")), name(path))),
	// ...then saved (numbered if the name's taken) and opened.
	// open: false (a task list's new note) saves it without leaving the note you're in.
	async create(folder, noteName, makeText, { open = true } = {}) {
		let path = folder + noteName + ".md";
		for (let n = 2; taken(path); n++) path = `${folder}${noteName} ${n}.md`;
		const text = makeText(path);
		await change(path, (cur) => ({ path, text, base: cur?.base ?? null, dirty: true, deleted: false }));
		if (open) showAdded(folder, path);
		else { renderStatus(); renderTree(); scheduleSync(); }
		return path;
	},
	attachments: () => attachments,
	attachmentsLoaded: () => attachmentsLoaded,
	resolveAttachment: (name, from) => resolveAttachment(name, from, attachments.map((f) => f.path)),
	attachmentURL(path) {
		const file = attachments.find((f) => f.path === path);
		return file ? attachmentURL(file, (p) => remote.attachment(p)) : Promise.reject(new Error("No such attachment"));
	},
	async fetch(url) {
		const res = await fetch("/api/fetch?url=" + encodeURIComponent(url), { headers: { Authorization: "Bearer " + token() }, cache: "no-store" });
		if (res.ok) return { status: 200, text: await res.text() };
		const err = (await res.json().catch(() => ({}))).error || "";
		return { status: Number((err.match(/answered (\d{3})/) || [])[1]) || res.status, text: err };
	},
};

async function start() {
	$("app").hidden = false;
	if (!licensing) setupLicense(); // takes the License tab out before Settings sees it
	editor = createEditor($("editor"), { onChange: onEdit, onUpdate: () => { refreshCount(); refreshKeyboardBar?.(); }, onLink: followLink, vault: dataviewVault });
	setupSettings();
	setupFocusTools();
	setupAgenda();
	setupToc();
	setupColumns();
	setupNotebooks();
	refreshKeyboardBar = setupKeyboardBar($("app"), activeView);
	// With no Worker, Harper checks on this device (src/localgrammar.js).
	setupGrammar(onDropbox ? (text) => import("./localgrammar.js").then((g) => g.checkHere(text)) : (text) => api.grammar(text), grammarTrouble);
	if (onDropbox) document.querySelector('[data-setting="grammar"]').title = "Underline grammar problems in paragraphs you edit. Checked on this device; the first time downloads the checker";
	toolbarUi = setupToolbar($("toolbar"), activeView, {
		print: () => exportNote(editor.path), lookUp: (view) => lookUpWord(view),
		type: { fonts: Object.keys(FONTS).map((k) => [k, FONT_NAMES[k], FONTS[k]]), font: () => fontName, setFont, size: () => fontSize, setSize },
		review: reviewMenu,
		page: pageMenu,
		publish: publishMenu,
	});
	applyTracking();
	setupPageSettings();
	if (readRaw("wr1t3rFocus") === "on") toggleFocus(true);
	$("focusExit").addEventListener("click", () => toggleFocus(false));
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && $("app").classList.contains("focus-mode") && ![...document.querySelectorAll(".pop:not([hidden]), .settings-win:not([hidden]) .set-box, .item-menu, .lookup-pop, .palette")].some((el) => el.offsetParent)) toggleFocus(false);
	});
	setPictureHost({ upload: uploadPicture });
	setupFolderView();
	setupLocalFolder();
	if (onDropbox) $("ocrSeg").title = "Reads the text in pictures and PDFs on this device, so search finds them";
	renderQuote();
	$("writingPrompt").addEventListener("click", () => newPromptNote($("writingPrompt").textContent));
	$("promptNext").addEventListener("click", () => { promptStep++; renderPrompt(); });
	document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && renderQuote());
	for (const n of await local.all()) notes.set(n.path, n);
	applyFeatures();
	const googleMsg = sessionStorage.getItem("wr1t3r-google-msg");
	if (googleMsg) { sessionStorage.removeItem("wr1t3r-google-msg"); toast(googleMsg, 8000); }
	loadAttachments();
	loadMediaKinds();
	persist();

	$("filter").addEventListener("input", renderTree);
	$("new").addEventListener("click", () => newNote());
	$("newFolder").addEventListener("click", () => newFolder());
	$("project").addEventListener("click", newProject);
	$("today").addEventListener("click", () => openDaily());
	// Keep this in step with ACCEPT in src/convert.js. It's set here, not
	// imported, because Safari only opens the picker straight from the tap.
	$("upload-input").accept = ".md,.markdown,.txt,.html,.htm,.docx,.pdf";
	$("upload").addEventListener("click", () => $("upload-input").click());
	// Clip asks for an address, which only the Worker can fetch; the
	// bookmarklet carries the page itself, so it works on every build.
	if (onDropbox) $("clip").hidden = true;
	$("clip").addEventListener("click", () => clipPage(prompt("Web page to clip:") || ""));
	$("bookmarklet").href = bookmarklet(location.origin);
	$("bookmarklet").addEventListener("click", (e) => { e.preventDefault(); toast("Drag it to your bookmarks bar, or tap Copy."); });
	$("copyBookmarklet").addEventListener("click", () => navigator.clipboard.writeText(bookmarklet(location.origin)).then(() => toast("Copied. Bookmark any page, then edit the bookmark and paste this over its address."), () => toast("Couldn't copy it.")));
	$("upload-input").addEventListener("change", (e) => {
		const files = [...e.target.files];
		e.target.value = "";
		upload(files);
	});
	// Fetch the converters in the background so uploads work offline later.
	(window.requestIdleCallback || setTimeout)(() => navigator.onLine && import("./convert.js").then((m) => m.warm()).catch(() => {}));
	$("status").addEventListener("click", () => runSync());
	$("delete").addEventListener("click", () => editor.path && removeNote(editor.path));
	$("shareBtn").addEventListener("click", () => editor.path && exportNote(editor.path));
	$("signout").addEventListener("click", () => signOut());
	$("menu").addEventListener("click", () => $("app").classList.toggle("menu-open"));
	$("scrim").addEventListener("click", () => $("app").classList.remove("menu-open"));
	$("path").addEventListener("keydown", (e) => {
		if (e.key === "Enter") { e.preventDefault(); renameNote(editor.path, $("path").value); $("path").blur(); }
		if (e.key === "Escape") { $("path").value = editor.path; $("path").blur(); }
		if (e.key !== "Enter" && e.key !== "Escape") requestAnimationFrame(() => { $("path").size = Math.max(4, $("path").value.length + 1); });
	});
	$("path").addEventListener("blur", showPath);
	$("path").addEventListener("focus", () => { showPath(); $("path").select(); });
	$("closeNote").addEventListener("click", () => activeTab() ? closeTab(activeTab()) : openNote(null));
	$("closeTabBtn").addEventListener("click", () => activeTab() && closeTab(activeTab()));
	$("tabPick").addEventListener("change", () => openNote($("tabPick").value, { tab: false }));
	$("refBtn").addEventListener("click", () => showRef(!ref.on));
	$("refClose").addEventListener("click", () => showRef(false));
	$("refPick").addEventListener("change", () => showRef(true, $("refPick").value));
	$("refOpen").addEventListener("click", editInPlace);
	$("tree").addEventListener("click", (e) => {
		const a = e.target.closest("a");
		if (!a) return;
		e.preventDefault();
		// Folders stay open behind the note: only their own arrow shuts them.
		openNote(decodeURIComponent(a.hash.slice(1)));
	});
	window.addEventListener("hashchange", () => {
		if (clipFromHash() || newsFromHash() || followFromHash()) return;
		const p = decodeURIComponent(location.hash.slice(1));
		if (p && p !== activeTab()) openNote(p);
	});
	window.addEventListener("online", () => runSync());
	window.addEventListener("offline", () => { lastError = "offline"; renderStatus(); });
	// Back to the tab, or to the window from another app (say, after dropping
	// files into Dropbox): check for changes, at most every 10 seconds.
	let lastLook = 0;
	const lookAgain = () => {
		if (document.visibilityState !== "visible" || Date.now() - lastLook < 10000) return;
		lastLook = Date.now();
		runSync();
	};
	document.addEventListener("visibilitychange", lookAgain);
	window.addEventListener("focus", lookAgain);
	document.addEventListener("keydown", onHotkey, true); // ahead of the editor's own keys
	$("bookmark").addEventListener("click", () => toggleBookmark());
	$("homeBtn").addEventListener("click", goHome);
	$("prevNote").addEventListener("click", () => stepFolder(-1));
	$("nextNote").addEventListener("click", () => stepFolder(1));
	$("palette").addEventListener("click", () => commandPalette());
	$("welcomeForm").addEventListener("submit", (e) => { e.preventDefault(); finishWelcome(true); });
	$("welcomeSkip").addEventListener("click", () => finishWelcome(false));
	setInterval(() => document.visibilityState === "visible" && runSync(), 60000);
	// Neighbors' morning and evening read, for a wr1t3r left open across one.
	setInterval(() => document.visibilityState === "visible" && maybeRefreshNeighbors(), 15 * 60000);

	if (!clipFromHash() && !newsFromHash() && !followFromHash()) openNote(decodeURIComponent(location.hash.slice(1)) || tabs.find(tabOpen) || null);
	if (ref.on) showRef(true);
	renderStatus();
	runSync();
	captureFromShare();
	if (licensing) setupLicense();
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
	navigator.serviceWorker.register("/sw.js").catch(() => {});
}

// A lazy part of the app failed to load. Usually a deploy since this page was
// opened (src/stale.js): offer a reload, since a home-screen app has no button
// for it. Callers still get the error.
let staleShown = false;
async function offerUpdate(text, ms) {
	if (staleShown || !(await newerBuild())) return;
	staleShown = true;
	const msg = document.createElement("span");
	const reload = Object.assign(document.createElement("button"), { type: "button", textContent: "Reload" });
	reload.addEventListener("click", () => location.reload());
	msg.append(text + " ", reload);
	toast(msg, ms, "Update ready");
}
window.addEventListener("vite:preloadError", () => offerUpdate("wr1t3r was updated since this page was opened. Reload to finish loading it.", 60000));

// The same check, unasked: coming back to wr1t3r (an iPhone can keep a
// home-screen app's page for days), at most every 30 minutes. Notes are
// already saved on this device, so reloading loses nothing.
let lastUpdateLook = Date.now();
document.addEventListener("visibilitychange", () => {
	if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - lastUpdateLook < 30 * 60000) return;
	lastUpdateLook = Date.now();
	offerUpdate("A new version of wr1t3r is ready.", 15000);
});

if (isGoogleReturn(location.href)) {
	// Back from connecting Google: keep the tokens, then load the page fresh.
	finishGoogleSignIn({ url: location.href })
		.then(() => { if (googleHas(CALENDAR_SCOPES)) sessionStorage.setItem("wr1t3r-google-msg", "Google Calendar is connected."); })
		.catch((err) => {
			// Signing in to keep notes in Drive: back to the sign-in screen.
			if (onDrive) { setStorageKind("worker"); sessionStorage.setItem("wr1t3r-msg", "Couldn't sign in with Google: " + err.message); }
			else sessionStorage.setItem("wr1t3r-google-msg", "Couldn't connect Google: " + err.message);
		})
		.finally(() => location.replace(location.pathname));
} else if (isDropboxReturn(location.href)) {
	finishDropboxSignIn({ url: location.href })
		.then(() => { history.replaceState(null, "", location.pathname); start(); })
		.catch((err) => {
			// Back to the token sign-in, on a fresh page so storage is the Worker again.
			setStorageKind("worker");
			sessionStorage.setItem("wr1t3r-msg", err.message);
			location.replace(location.pathname);
		});
} else if (onFolder) openFolderNotebook();
else if (onNextcloud ? nextcloudSignedIn() : onDrive ? googleHas(DRIVE_SCOPES) : onDropbox ? dropboxSignedIn() : token()) start();
else {
	const msg = sessionStorage.getItem("wr1t3r-msg") || "";
	sessionStorage.removeItem("wr1t3r-msg");
	showLogin(msg);
}

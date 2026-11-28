import { test } from "node:test";
import assert from "node:assert/strict";
import { useStore, logRun, logInfo, logError, logEntries, logText, clearLog, runLogged, errorText } from "../src/cmdlog.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test("entries in order, kept on the device, and cleared", () => {
	const s = memory();
	useStore(s);
	logRun("Fill book appeal terms");
	logInfo("Dune: pacing Slow-building");
	logError("Gone Girl", Object.assign(new Error("The Anthropic API answered 401: invalid x-api-key"), { status: 502 }));
	assert.deepEqual(logEntries().map((e) => e.level), ["run", "info", "error"]);
	assert.match(logEntries()[2].text, /^Gone Girl: The Anthropic API answered 401: invalid x-api-key \(HTTP 502\)$/);
	useStore(s);
	assert.equal(logEntries().length, 3, "read back from storage");
	assert.match(logText(), /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d  run     Fill book appeal terms\n/);
	clearLog();
	assert.deepEqual(logEntries(), []);
});

test("at most 400 entries, the oldest dropped", () => {
	useStore(memory());
	for (let i = 0; i < 410; i++) logInfo(`line ${i}`);
	const all = logEntries();
	assert.equal(all.length, 400);
	assert.equal(all[0].text, "line 10");
});

test("no storage at all still logs for the session", () => {
	useStore({ getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
	logInfo("x");
	assert.equal(logEntries().length, 1);
});

test("a command's start and its error, thrown or from its promise", async () => {
	useStore(memory());
	assert.equal(runLogged("Sync", () => 5), 5);
	assert.throws(() => runLogged("Boom", () => { throw new Error("bad"); }), /bad/);
	await assert.rejects(runLogged("Later", async () => { throw new Error("worse"); }), /worse/);
	assert.deepEqual(logEntries().map((e) => `${e.level} ${e.text}`), ["run Sync", "run Boom", "error Boom: bad", "run Later", "error Later: worse"]);
	assert.equal(errorText(null), "");
});

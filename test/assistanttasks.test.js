import { test } from "node:test";
import assert from "node:assert/strict";
import { openTasks, tickTask, isHealthNote } from "../src/assistanttasks.js";

test("openTasks: open #crit and #todo tasks from every note, crit first", () => {
	const notes = {
		"content/docs/To Do's.md": "- [ ] buy filter #todo\n- [x] done one #todo ✅ 2026-12-29\n- [ ] untagged\n",
		"content/projects/roof.md": "# Roof\n- [ ] call roofer #crit\n- [ ] gutters #todo 📅 2026-12-30\n- [ ] later #todo 📅 2027-02-01\n",
		"content/_templates/daily.md": "- [ ] template #todo\n",
	};
	const t = openTasks(notes, "2026-12-30");
	assert.deepEqual(t.map((x) => [x.text, x.list]), [
		["gutters #todo 📅 2026-12-30", "crit"],
		["later #todo 📅 2027-02-01", "crit"],
		["call roofer #crit", "crit"],
		["buy filter #todo", "todo"],
	]);
	assert.equal(t.find((x) => x.text.startsWith("call")).path, "content/projects/roof.md");
	assert.equal(t.find((x) => x.text.startsWith("call")).line, 1);
});

test("tickTask ticks one open tagged task, stamped with the day, and changes nothing else", () => {
	const note = "# Roof\r\n- [ ] call roofer #crit\r\n- [ ] plain task\r\nnotes\r\n";
	const r = tickTask(note, 1, "call roofer #crit", "2026-12-30");
	assert.equal(r.text, "# Roof\r\n- [x] call roofer #crit ✅ 2026-12-30\r\n- [ ] plain task\r\nnotes\r\n");
	assert.equal(r.line, 1);
	assert.equal(tickTask(note, 7, "call roofer #crit", "2026-12-30").line, 1, "found by its words when the line moved");
	assert.equal(tickTask(r.text, 1, "call roofer #crit ✅ 2026-12-30", "2026-12-30").status, 409, "already done");
	assert.equal(tickTask(note, 2, "plain task", "2026-12-30").status, 400, "only list tasks");
	assert.equal(tickTask(note, null, "nope #crit", "2026-12-30").status, 404);
	assert.equal(tickTask("- [ ] a #todo\n- [ ] a #todo\n", null, "a #todo", "2026-12-30").status, 409, "ambiguous without a line");
	assert.equal(tickTask("- [ ] a #todo\n- [ ] a #todo\n", 1, "a #todo", "2026-12-30").text, "- [ ] a #todo\n- [x] a #todo ✅ 2026-12-30\n");
	assert.equal(tickTask(note, 1, "", "2026-12-30").status, 400);
});

test("isHealthNote", () => {
	assert.ok(isHealthNote("content/daily/2026-12-30 Health.md"));
	assert.ok(!isHealthNote("content/daily/2026-12-30.md"));
	assert.ok(!isHealthNote("content/notes/Healthy eating.md"));
});

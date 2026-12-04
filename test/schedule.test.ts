// Tests for the schedule logic, run on a computer: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  browseStart,
  parseEstimate,
  progress,
  toBlock,
  whereNow,
  type Block,
} from "../src/schedule.ts";

const DAY = "2026-12-04";
const at = (hhmm: string) => Date.parse(`${DAY}T${hhmm}:00.000-05:00`);
const iso = (hhmm: string) => `${DAY}T${hhmm}:00.000-05:00`;

function block(id: string, from: string, to: string, done = false): Block {
  return { id, title: id, start: at(from), end: at(to), done };
}

const day = [
  block("email", "08:00", "08:30", true),
  block("deck", "08:30", "10:00"),
  block("review", "10:00", "11:00"),
  block("lunch", "12:00", "12:30"),
];

test("estimates read from numbers and labels", () => {
  assert.equal(parseEstimate(45), 45);
  assert.equal(parseEstimate("⏱️ 30min"), 30);
  assert.equal(parseEstimate("⏱️ 1h"), 60);
  assert.equal(parseEstimate("1.5 hours"), 90);
  assert.equal(parseEstimate("⏱️ 3h+"), 180);
  assert.equal(parseEstimate("Not Planned"), null);
  assert.equal(parseEstimate(null), null);
});

test("all-day dates are not time blocks", () => {
  assert.equal(toBlock("a", "A", false, DAY, null, 30), null);
  assert.equal(toBlock("a", "A", false, null, null, 30), null);
});

test("a block without an end lasts its estimate, else 30 minutes", () => {
  assert.equal(toBlock("a", "A", false, iso("13:00"), null, 60)!.end, at("14:00"));
  assert.equal(toBlock("a", "A", false, iso("13:00"), null, null)!.end, at("13:30"));
  assert.equal(toBlock("a", "A", false, iso("13:00"), iso("13:45"), 60)!.end, at("13:45"));
});

test("UTC and offset times are the same moment", () => {
  const a = toBlock("a", "A", false, "2026-12-04T18:00:00.000Z", null, null)!;
  const b = toBlock("b", "B", false, iso("13:00"), null, null)!;
  assert.equal(a.start, b.start);
});

test("inside an undone block: focus on it", () => {
  const n = whereNow(day, at("09:15"));
  assert.equal(n.kind, "focus");
  assert.equal(n.kind === "focus" && n.block.id, "deck");
});

test("a done block is skipped", () => {
  // 08:10 is inside "email", but it's done, so the screen points at what's next.
  const n = whereNow(day, at("08:10"));
  assert.equal(n.kind, "free");
  assert.equal(n.kind === "free" && n.next.id, "deck");
});

test("after an undone block ends, it is running over until the next one starts", () => {
  const n = whereNow(day, at("11:20"));
  assert.equal(n.kind, "over");
  assert.equal(n.kind === "over" && n.block.id, "review");
  assert.equal(n.kind === "over" && n.next?.id, "lunch");
});

test("running over stops after an hour", () => {
  const n = whereNow(day, at("12:45"));
  assert.equal(n.kind, "over"); // lunch ended 12:30
  const later = whereNow(day, at("13:31"));
  assert.equal(later.kind, "clear");
});

test("between blocks with nothing overdue: free until the next", () => {
  const tidy = day.map((b) => ({ ...b, done: b.id !== "lunch" }));
  const n = whereNow(tidy, at("11:20"));
  assert.equal(n.kind, "free");
  assert.equal(n.kind === "free" && n.next.id, "lunch");
});

test("no blocks at all", () => {
  assert.equal(whereNow([], at("09:00")).kind, "empty");
});

test("progress counts done blocks", () => {
  assert.deepEqual(progress(day), { done: 1, total: 4 });
});

test("browsing starts at the block on now, or the next one", () => {
  assert.equal(browseStart(day, at("09:15")), 1);
  assert.equal(browseStart(day, at("11:20")), 3);
  assert.equal(browseStart(day, at("18:00")), 3);
});

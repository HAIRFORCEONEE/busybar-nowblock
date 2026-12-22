// Tests for the schedule and timer logic, run on a computer: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accuracy,
  browseStart,
  daySummary,
  phaseProgress,
  roundOrigin,
  roundsCycle,
  roundsLabel,
  togglePause,
  workClock,
  workOrigin,
  worked,
  estimateEnd,
  estimateReached,
  minutes,
  nextTask,
  parseEstimate,
  phaseChanged,
  progress,
  session,
  toBlock,
  type Block,
} from "../src/schedule.ts";

const DAY = "2026-12-04";
const at = (hhmm: string) => Date.parse(`${DAY}T${hhmm}:00.000-05:00`);
const iso = (hhmm: string) => `${DAY}T${hhmm}:00.000-05:00`;
const MIN = 60 * 1000;

function block(id: string, from: string, done = false, estimate: number | null = 30): Block {
  return { id, title: id, start: at(from), end: null, estimate, done };
}

const day = [
  block("email", "08:00", true),
  block("deck", "08:30"),
  block("review", "10:00"),
  block("lunch", "12:00"),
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

test("all-day dates are not tasks for the timer", () => {
  assert.equal(toBlock("a", "A", false, DAY, null, 30), null);
  assert.equal(toBlock("a", "A", false, null, null, 30), null);
});

test("a task keeps its end only when it is after the start", () => {
  assert.equal(toBlock("a", "A", false, iso("13:00"), iso("13:45"), 60)!.end, at("13:45"));
  assert.equal(toBlock("a", "A", false, iso("13:00"), null, 60)!.end, null);
  assert.equal(toBlock("a", "A", false, iso("13:00"), iso("12:00"), 60)!.end, null);
});

test("UTC and offset times are the same moment", () => {
  const a = toBlock("a", "A", false, "2026-12-04T18:00:00.000Z", null, null)!;
  const b = toBlock("b", "B", false, iso("13:00"), null, null)!;
  assert.equal(a.start, b.start);
});

test("next task: first undone one in the day's order, whatever the clock says", () => {
  assert.equal(nextTask(day, null)!.id, "deck");
  // The plan said 8:30, but it's not done yet: still next, even at noon.
  assert.equal(nextTask(day, null)!.id, "deck");
  assert.equal(nextTask(day, "deck")!.id, "review");
  assert.equal(nextTask(day.map((b) => ({ ...b, done: true })), null), null);
});

test("progress counts done tasks", () => {
  assert.deepEqual(progress(day), { done: 1, total: 4 });
});

test("a session alternates 25 minutes of work and 5 of rest", () => {
  const s = at("09:03");
  assert.deepEqual(session(s, at("09:03"), 25, 5), { phase: "work", phaseStart: s, rounds: 0, phaseEnd: at("09:28") });
  assert.deepEqual(session(s, at("09:27"), 25, 5), { phase: "work", phaseStart: s, rounds: 0, phaseEnd: at("09:28") });
  assert.deepEqual(session(s, at("09:28"), 25, 5), { phase: "rest", phaseStart: at("09:28"), rounds: 1, phaseEnd: at("09:33") });
  assert.deepEqual(session(s, at("09:33"), 25, 5), { phase: "work", phaseStart: at("09:33"), rounds: 1, phaseEnd: at("09:58") });
  assert.deepEqual(session(s, at("10:00"), 25, 5), { phase: "rest", phaseStart: at("09:58"), rounds: 2, phaseEnd: at("10:03") });
});

test("with rests off, work goes on with no rounds", () => {
  assert.deepEqual(session(at("09:00"), at("11:00"), 25, 0), { phase: "work", phaseStart: at("09:00"), rounds: 0, phaseEnd: null });
});

test("phase changes are noticed between two ticks", () => {
  const s = at("09:00");
  assert.equal(phaseChanged(s, at("09:24"), at("09:25"), 25, 5), true); // work to rest
  assert.equal(phaseChanged(s, at("09:25"), at("09:29"), 25, 5), false);
  assert.equal(phaseChanged(s, at("09:29"), at("09:30"), 25, 5), true); // rest to work
  assert.equal(phaseChanged(s, at("09:29"), at("09:30"), 25, 0), false);
});

test("the estimate counts from the real start", () => {
  const end = estimateEnd(at("09:03"), 60);
  assert.equal(end, at("10:03"));
  assert.equal(estimateReached(at("10:02"), at("10:03"), end), true);
  assert.equal(estimateReached(at("10:03"), at("10:04"), end), false);
  assert.equal(estimateEnd(at("09:03"), null), null);
});

test("minutes fit the tiny font", () => {
  assert.equal(minutes(45 * MIN), "45m");
  assert.equal(minutes(44 * MIN + 1), "45m");
  assert.equal(minutes(65 * MIN), "1h05");
  assert.equal(minutes(120 * MIN), "2h");
  assert.equal(minutes(-5), "0m");
});

test("browsing starts at the active task, else the next undone one", () => {
  assert.equal(browseStart(day, "review"), 2);
  assert.equal(browseStart(day, null), 1);
  assert.equal(browseStart([], null), 0);
});

test("a session can run in fractions of a minute (the demo's fast rounds)", () => {
  const s = at("09:00");
  assert.equal(session(s, s + 61 * 1000, 1, 1 / 3).phase, "rest");
  assert.equal(session(s, s + 81 * 1000, 1, 1 / 3).phase, "work");
});

test("progress through a phase", () => {
  const s = session(at("09:00"), at("09:10"), 20, 5);
  assert.equal(phaseProgress(s, at("09:10")), 0.5);
  assert.equal(phaseProgress(session(at("09:00"), at("09:10"), 20, 0), at("09:10")), 0);
});

test("the day summary adds real time and compares it with the estimates", () => {
  const blocks: Block[] = [
    { id: "a", title: "a", start: at("08:00"), end: at("08:40"), estimate: 30, done: true },
    { id: "b", title: "b", start: at("09:00"), end: at("10:00"), estimate: null, done: true },
    { id: "c", title: "c", start: at("10:00"), end: null, estimate: 60, done: false },
    { id: "d", title: "d", start: at("12:00"), end: null, estimate: 30, done: false },
  ];
  const s = daySummary(blocks, { id: "c", started: at("10:00") }, at("10:20"));
  assert.equal(s.done, 2);
  assert.equal(s.spent, (40 + 60 + 20) * MIN);
  assert.equal(s.estimated, 30 * MIN);
  assert.equal(accuracy(s), 133);
  assert.equal(accuracy(daySummary([], null, at("10:00"))), null);
});

test("a pause stops the task's clock and is left out of the time worked", () => {
  let a = { id: "a", started: at("09:00") };
  a = togglePause(a, at("09:10")); // pause at 10 minutes
  assert.equal(workClock(a, at("09:30")), at("09:10"));
  assert.equal(worked(a, at("09:30")), 10 * MIN);
  a = togglePause(a, at("09:30")); // resume after 20 minutes away
  assert.equal(workOrigin(a), at("09:20"));
  assert.equal(worked(a, at("09:45")), 25 * MIN);
  // The round goes on where it stopped: 25 minutes worked, so the rest starts now.
  assert.equal(session(workOrigin(a), at("09:45"), 25, 5).phase, "rest");
});

test("rounds cycle: default first, then 25/5, 50/10, off, no repeats", () => {
  assert.deepEqual(roundsCycle({ work: 25, rest: 5 }), [
    { work: 25, rest: 5 },
    { work: 50, rest: 10 },
    { work: 0, rest: 0 },
  ]);
  assert.deepEqual(roundsCycle({ work: 45, rest: 15 }).map(roundsLabel), ["45/15", "25/5", "50/10", "Rounds off"]);
  assert.deepEqual(roundsCycle({ work: 25, rest: 0 }).map(roundsLabel), ["Rounds off", "25/5", "50/10"]);
});

test("rounds restart from the moment they change, and survive a pause", () => {
  const a = { id: "x", started: 0, roundsAfter: 10 * MIN };
  assert.equal(roundOrigin(a), 10 * MIN);
  const paused = togglePause(togglePause(a, 12 * MIN), 15 * MIN);
  assert.equal(paused.roundsAfter, 10 * MIN);
  // 3 minutes of pause move the rounds later by the same.
  assert.equal(roundOrigin(paused), 13 * MIN);
});

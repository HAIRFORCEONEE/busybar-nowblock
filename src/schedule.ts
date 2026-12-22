// The day's tasks and the work timer: which task is next, where a focus session stands, how far through the
// estimate you are. Pure functions with no device calls, so they can be tested on a computer (see test/).
//
// The time blocks in Notion set the order of the day. The real times come from the bar: Start writes when you
// began a task, OK writes when you finished it.

/** One task with a time block, as the app needs it. */
export interface Block {
  /** Notion page id. */
  id: string;
  /** Task name, already cleaned to printable ASCII. */
  title: string;
  /** Block start, Unix ms. Once a task is started from the bar, the moment it was started. */
  start: number;
  /** Block end, Unix ms, or null when the task has a start time only. */
  end: number | null;
  /** Estimated minutes, or null when there is no estimate. */
  estimate: number | null;
  done: boolean;
}

/** The task being worked on, while the app is open. */
export interface Active {
  id: string;
  /** When Start was pressed, Unix ms. */
  started: number;
  /** Time spent paused so far, ms (pauses that have ended). */
  paused?: number;
  /** When the current pause began, Unix ms, or null/absent when not paused. */
  pausedAt?: number | null;
  /** Time worked before the pomodoro rounds began, ms: set when the rounds are changed during the task. */
  roundsAfter?: number;
}

/**
 * The task's own clock leaves pauses out. Its origin is the start moved later by the pauses so far, and while
 * paused it stands still at the moment the pause began. Rounds, rests and the estimate all run on this clock.
 */
export function workOrigin(a: Active): number {
  return a.started + (a.paused ?? 0);
}

/** Where the pomodoro rounds start on the task's clock: at Start, or when they were last changed. */
export function roundOrigin(a: Active): number {
  return workOrigin(a) + (a.roundsAfter ?? 0);
}

/** The moment on the task's clock: now, or when the pause began while paused. */
export function workClock(a: Active, now: number): number {
  return a.pausedAt ?? now;
}

/** Time actually worked on the task, pauses left out, ms. */
export function worked(a: Active, now: number): number {
  return Math.max(0, workClock(a, now) - workOrigin(a));
}

/** The task with a pause begun at `now`, or ended at `now` (its length added to the pauses). */
export function togglePause(a: Active, now: number): Active {
  const base = { id: a.id, started: a.started, roundsAfter: a.roundsAfter };
  if (a.pausedAt) return { ...base, paused: (a.paused ?? 0) + Math.max(0, now - a.pausedAt), pausedAt: null };
  return { ...base, paused: a.paused ?? 0, pausedAt: now };
}

/** Where a work session stands. */
export interface Session {
  phase: "work" | "rest";
  /** When the current phase began, Unix ms. */
  phaseStart: number;
  /** Work rounds finished so far in this session. */
  rounds: number;
  /** When the current phase ends, Unix ms; null when rests are off and work goes on until the task is done. */
  phaseEnd: number | null;
}

const MINUTE = 60 * 1000;

/**
 * Minutes from an estimate such as 45, "30min", "⏱️ 1h", "1.5 h" or "2 hours". Null when nothing can be read.
 * "3h+" reads as 3 h.
 */
export function parseEstimate(value: unknown): number | null {
  if (typeof value === "number" && isFinite(value) && value > 0) return value;
  if (typeof value !== "string") return null;
  const m = /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/i.exec(value);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return m[2].charAt(0).toLowerCase() === "h" ? n * 60 : n;
}

/** Builds a task from a Notion date. Returns null for all-day dates (no time of day) and anything unreadable. */
export function toBlock(
  id: string,
  title: string,
  done: boolean,
  start: string | null | undefined,
  end: string | null | undefined,
  estimate: number | null,
): Block | null {
  // "2026-12-04" is an all-day date; time blocks always carry a "T".
  if (!start || start.indexOf("T") < 0) return null;
  const s = Date.parse(start);
  if (!isFinite(s)) return null;
  const e = end ? Date.parse(end) : NaN;
  return { id, title, start: s, end: isFinite(e) && e > s ? e : null, estimate, done };
}

/** Sorts tasks by start, then end, in place, and returns them. */
export function sortBlocks(blocks: Block[]): Block[] {
  return blocks.sort((a, b) => a.start - b.start || (a.end ?? a.start) - (b.end ?? b.start));
}

/** The next task to start: the first one in the day's order that isn't done and isn't the active one. */
export function nextTask(blocks: Block[], activeId: string | null): Block | null {
  for (const b of blocks) if (!b.done && b.id !== activeId) return b;
  return null;
}

/** How many of today's tasks are done. */
export function progress(blocks: Block[]): { done: number; total: number } {
  let done = 0;
  for (const b of blocks) if (b.done) done++;
  return { done, total: blocks.length };
}

/**
 * Where a session started at `started` stands at `now`: work rounds of `workMin` and rests of `restMin`, repeating.
 * With `restMin` 0 there are no rests and no rounds.
 */
export function session(started: number, now: number, workMin: number, restMin: number): Session {
  if (restMin <= 0 || workMin <= 0) return { phase: "work", phaseStart: started, rounds: 0, phaseEnd: null };
  const work = workMin * MINUTE;
  const cycle = work + restMin * MINUTE;
  const elapsed = Math.max(0, now - started);
  const round = Math.floor(elapsed / cycle);
  const roundStart = started + round * cycle;
  return elapsed - round * cycle < work
    ? { phase: "work", phaseStart: roundStart, rounds: round, phaseEnd: roundStart + work }
    : { phase: "rest", phaseStart: roundStart + work, rounds: round + 1, phaseEnd: roundStart + cycle };
}

/** How far through its phase a session is at `now`, 0 to 1; 0 when the phase has no end. */
export function phaseProgress(s: Session, now: number): number {
  if (s.phaseEnd === null || s.phaseEnd <= s.phaseStart) return 0;
  return Math.max(0, Math.min(1, (now - s.phaseStart) / (s.phaseEnd - s.phaseStart)));
}

/** The day so far: real time on finished tasks (plus the one on now), and what was estimated for them. */
export interface DaySummary {
  /** Tasks finished today. */
  done: number;
  /** Time spent, ms: start to end of each finished task, plus the active task so far. */
  spent: number;
  /** Estimates of the finished tasks that have one, ms. */
  estimated: number;
  /** Time spent on just those finished tasks that have an estimate, ms, to compare with `estimated`. */
  spentEstimated: number;
}

export function daySummary(blocks: Block[], active: Active | null, now: number): DaySummary {
  const out: DaySummary = { done: 0, spent: 0, estimated: 0, spentEstimated: 0 };
  for (const b of blocks) {
    if (b.done && b.end !== null) {
      const t = b.end - b.start;
      out.done++;
      out.spent += t;
      if (b.estimate !== null) {
        out.estimated += b.estimate * MINUTE;
        out.spentEstimated += t;
      }
    } else if (b.done) {
      out.done++;
    } else if (active && b.id === active.id) {
      out.spent += worked(active, now);
    }
  }
  return out;
}

/** Real time as a share of the estimate, in whole percent ("112" = took 12% longer), or null without estimates. */
export function accuracy(s: DaySummary): number | null {
  return s.estimated > 0 ? Math.round((s.spentEstimated / s.estimated) * 100) : null;
}

/** Pomodoro rounds: work and rest minutes; rest 0 means off. */
export interface Rounds {
  work: number;
  rest: number;
}

/** What holding OK cycles through: the default from settings first, then the usual pairs, then off. No repeats. */
export function roundsCycle(dflt: Rounds): Rounds[] {
  const all: Rounds[] = [dflt, { work: 25, rest: 5 }, { work: 50, rest: 10 }, { work: 0, rest: 0 }];
  const out: Rounds[] = [];
  for (const r of all) {
    const off = r.rest <= 0 || r.work <= 0;
    if (!out.some((o) => (off ? o.rest <= 0 || o.work <= 0 : o.work === r.work && o.rest === r.rest))) out.push(off ? { work: 0, rest: 0 } : r);
  }
  return out;
}

/** "25/5", or "Rounds off". */
export function roundsLabel(r: Rounds): string {
  return r.rest > 0 && r.work > 0 ? `${fmt(r.work)}/${fmt(r.rest)}` : "Rounds off";
}

const fmt = (m: number) => (m >= 1 ? String(Math.round(m)) : `${Math.round(m * 60)}s`);

/** When the estimate runs out for a task started at `started`, or null without an estimate. */
export function estimateEnd(started: number, estimate: number | null): number | null {
  return estimate === null ? null : started + estimate * MINUTE;
}

/**
 * Minutes as the bar's tiny font can show them: "45m", "1h05", "2h". `ms` is rounded up to the next minute,
 * so a countdown never shows "0m" while time is still left.
 */
export function minutes(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / MINUTE));
  if (total < 60) return `${total}m`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h}h` : `${h}h${m < 10 ? "0" : ""}${m}`;
}

/** Index of the task to show first when browsing with the wheel: the active one, else the next, else the first. */
export function browseStart(blocks: Block[], activeId: string | null): number {
  if (activeId) {
    const i = blocks.findIndex((b) => b.id === activeId);
    if (i >= 0) return i;
  }
  const i = blocks.findIndex((b) => !b.done);
  return i >= 0 ? i : 0;
}

/** Local midnight at the start of the day that contains `now`, and the one after it, Unix ms. */
export function dayBounds(now: number): { from: number; to: number } {
  const d = new Date(now);
  const from = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return { from, to };
}

/** Whether a session moved from work to rest or back between `before` and `now`. */
export function phaseChanged(started: number, before: number, now: number, workMin: number, restMin: number): boolean {
  if (before < started) return false;
  const a = session(started, before, workMin, restMin);
  const b = session(started, now, workMin, restMin);
  return a.phaseEnd !== null && a.phaseEnd !== b.phaseEnd;
}

/** Whether the estimate ran out between `before` and `now`. */
export function estimateReached(before: number, now: number, end: number | null): boolean {
  return end !== null && end > before && end <= now;
}

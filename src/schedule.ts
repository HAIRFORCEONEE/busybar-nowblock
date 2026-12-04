// The day's plan: which block is on now, what comes next, how far through the day you are.
// Pure functions with no device calls, so they can be tested on a computer (see test/).

/** One task with a time block, as the app needs it. */
export interface Block {
  /** Notion page id. */
  id: string;
  /** Task name, already cleaned to printable ASCII. */
  title: string;
  /** Block start, Unix ms. */
  start: number;
  /** Block end, Unix ms. */
  end: number;
  done: boolean;
}

/** What the screen shows at a given moment. */
export type Now =
  | { kind: "focus"; block: Block } // inside a block that isn't done
  | { kind: "over"; block: Block; next?: Block } // a block ended a little ago and isn't done
  | { kind: "free"; next: Block } // between blocks, something is still coming
  | { kind: "clear" } // every block today is done or past
  | { kind: "empty" }; // no time blocks today

/** A finished block counts as running over for this long after its end, unless the next block starts first. */
export const OVERRUN_WINDOW_MS = 60 * 60 * 1000;

/** Block length when a task has a start but no end and no estimate. */
export const DEFAULT_BLOCK_MIN = 30;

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

/**
 * Builds a block from a Notion date range. Returns null for all-day dates (no time of day) and anything unreadable.
 * Without an end, the block lasts the estimate, or DEFAULT_BLOCK_MIN.
 */
export function toBlock(
  id: string,
  title: string,
  done: boolean,
  start: string | null | undefined,
  end: string | null | undefined,
  estimateMin: number | null,
): Block | null {
  // "2026-12-04" is an all-day date; time blocks always carry a "T".
  if (!start || start.indexOf("T") < 0) return null;
  const s = Date.parse(start);
  if (!isFinite(s)) return null;
  let e = end ? Date.parse(end) : NaN;
  if (!isFinite(e) || e <= s) e = s + (estimateMin ?? DEFAULT_BLOCK_MIN) * MINUTE;
  return { id, title, start: s, end: e, done };
}

/** Sorts blocks by start, then end, in place, and returns them. */
export function sortBlocks(blocks: Block[]): Block[] {
  return blocks.sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Where the day stands at `now`. `blocks` must be sorted. */
export function whereNow(blocks: Block[], now: number): Now {
  if (blocks.length === 0) return { kind: "empty" };

  let next: Block | undefined;
  for (const b of blocks) {
    if (b.done) continue;
    if (b.start <= now && now < b.end) return { kind: "focus", block: b };
    if (b.start > now && !next) next = b;
  }

  // Nothing on right now: the most recent block that ended undone is running over,
  // for a while, as long as the next block hasn't started.
  let over: Block | undefined;
  for (const b of blocks) {
    if (!b.done && b.end <= now && now - b.end < OVERRUN_WINDOW_MS && (!over || b.end >= over.end)) over = b;
  }
  if (over) return { kind: "over", block: over, next };

  if (next) return { kind: "free", next };
  return { kind: "clear" };
}

/** How many of today's blocks are done. */
export function progress(blocks: Block[]): { done: number; total: number } {
  let done = 0;
  for (const b of blocks) if (b.done) done++;
  return { done, total: blocks.length };
}

/** Index of the block to show first when browsing with the wheel: the current one, else the next, else the last. */
export function browseStart(blocks: Block[], now: number): number {
  for (let i = 0; i < blocks.length; i++) if (blocks[i].end > now) return i;
  return Math.max(0, blocks.length - 1);
}

/** Local midnight at the start of the day that contains `now`, and the one after it, Unix ms. */
export function dayBounds(now: number): { from: number; to: number } {
  const d = new Date(now);
  const from = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return { from, to };
}

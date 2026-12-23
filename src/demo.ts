// Demo mode: a sample day kept in memory, used when no Notion token or database is set.
//
// HyperFocus's real data lives in Notion, so trying it needs a Notion connection. The demo lets anyone see the whole
// flow at once (Start, work rounds and rests, OK) on the bar or in BUSY Bar Emulator. Nothing is sent anywhere and
// nothing is saved: the sample day starts over at every launch.

import type { Block } from "./schedule";
import type { TaskSource } from "./notion";

const MINUTE = 60 * 1000;

/** The sample day: start time (minutes after midnight), name, estimate in minutes, done. */
// Estimates are minutes, short like the demo's sped-up rounds, so going over an estimate shows too.
const SAMPLE: [number, string, number, boolean][] = [
  [8 * 60, "Morning review", 2, true],
  [8 * 60 + 30, "Write the project outline", 2, false],
  [10 * 60, "Review notes with the team", 1, false],
  [12 * 60, "Lunch", 1, false],
  [13 * 60, "Build the slide deck", 3, false],
  [15 * 60, "Workout", 2, false],
  [19 * 60 + 30, "Read for 30 minutes", 1, false],
];

export class Demo implements TaskSource {
  private day = -1;
  private blocks: Block[] = [];

  /** The sample day for the day starting at `from`, made fresh the first time it is asked for. */
  async today(from: number, _to: number): Promise<Block[]> {
    if (from !== this.day) {
      this.day = from;
      this.blocks = SAMPLE.map(([at, title, estimate, done], i) => ({
        id: `demo-${i + 1}`,
        title,
        start: from + at * MINUTE,
        // Morning review is done already: it took 3 minutes against its 2, so the day summary has something to show.
        end: from + (at + (done ? estimate + 1 : estimate)) * MINUTE,
        estimate,
        done,
      }));
    }
    // Copies, as Notion would send: the app changes its own and tells the source with update().
    return this.blocks.map((b) => ({ ...b }));
  }

  async task(id: string): Promise<Block | null> {
    const b = this.blocks.find((x) => x.id === id);
    return b ? { ...b } : null;
  }

  async update(id: string, change: { times?: { start: number; end: number | null }; done?: boolean }): Promise<void> {
    const b = this.blocks.find((x) => x.id === id);
    if (!b) return;
    if (change.times) {
      b.start = change.times.start;
      b.end = change.times.end;
    }
    if (change.done !== undefined) b.done = change.done;
  }

  canUndo(): boolean {
    return true;
  }
}

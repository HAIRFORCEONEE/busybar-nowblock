// What each screen shows, as display elements. The front screen (72×16) is for you; the back screen
// (160×80, one grey) faces the room. Every element has a fixed id, so a redraw replaces it in place.

import { accuracy, minutes, phaseProgress, type Block, type DaySummary, type Session } from "./schedule";
import { clock, stamp } from "./text";

type Element = Record<string, unknown> & { id: string };

export const GREEN = "#3DDC84FF";
export const AMBER = "#FFB000FF";
export const RED = "#FF5A4AFF";
export const WHITE = "#FFFFFFFF";
export const GREY = "#FFFFFF80";
const BLACK = "#000000FF";
/** The progress bar's colours: softer than the countdown's, so the digits above stay easy to read. */
const BAR_REST = "#FFB00073";
/** The pomodoro bar's empty track. */
const BAR_TRACK = "#FFFFFF33";
/** The bottom line sits a pixel high, leaving a dark row between it and the progress bar on the last row. */
const BOTTOM = 7;
/** The pulse that opens a flash: rounded boxes growing out from the centre. */
const PULSE = [
  [12, 4],
  [30, 8],
  [50, 12],
  [66, 16],
];

/** Short message that briefly replaces the bottom line, e.g. "Done!". */
export interface Toast {
  text: string;
  color: string;
  /** Fill the whole front screen with the colour for a moment, e.g. when a task is done. */
  flash?: boolean;
  /** While the flash opens: which step of the pulse growing out from the centre, or null once it fills the screen. */
  frame?: number | null;
}

/** Where the day stands, apart from browsing. */
export type Live =
  | {
      kind: "working";
      block: Block;
      /** Origin of the task's own clock (the start, moved later by pauses). */
      started: number;
      /** The moment on the task's clock: now, or when the pause began. */
      now: number;
      /** When the current pause began, or null. */
      pausedAt: number | null;
      session: Session;
      estimateEnd: number | null;
    }
  | { kind: "ready"; next: Block }
  | { kind: "clear"; summary: DaySummary } // every task today is done
  | { kind: "empty" }; // no timed tasks today

export type View =
  | { mode: "message"; title: string; line: string; color: string }
  | { mode: "live"; live: Live; done: number; total: number; demo: boolean }
  | { mode: "browse"; block: Block; index: number; total: number; active: boolean; live: Live }
  | { mode: "summary"; summary: DaySummary; live: Live; demo: boolean };

export interface DrawOptions {
  at: number;
  hour12: boolean;
  backScreen: "status" | "task" | "off";
  toast: Toast | null;
}

// ---------- Front ----------

/** Top line: the task name, scrolling when it is wider than the screen. */
function top(text: string, color: string): Element {
  return {
    id: "top",
    type: "text",
    x: 0,
    y: 0,
    text,
    font: "small",
    color,
    width: 72,
    scroll_rate: 1200,
    scroll_start_delay: 3000,
    scroll_repeat_delay: 2500,
  };
}

/** Bottom-left: a countdown or count-up that ticks on the bar by itself, no redraws needed. */
function countdown(to: number, color: string, direction: "time_left" | "time_since" = "time_left", x = 0): Element {
  // Its own id: the bar won't turn an element of one type into another, so text and countdown never share one.
  return { id: "count", type: "countdown", x, y: BOTTOM, timestamp: stamp(to), direction, show_hours: "when_non_zero", color };
}

/** Width the "+" takes in front of a count-up over the estimate. */
const PLUS_W = 6;

/** The "+" in front of the time over the estimate. */
function plus(color: string): Element {
  return { id: "plus", type: "text", x: 0, y: BOTTOM, text: "+", font: "small", color };
}

function left(text: string, color: string): Element {
  return { id: "left", type: "text", x: 0, y: BOTTOM, text, font: "small", color };
}

/** Bottom-right: a small tag such as "45m", "+12m", "REST" or "4/9". */
function right(text: string, color: string): Element {
  return { id: "right", type: "text", x: 72, y: BOTTOM + 2, align: "top_right", text, font: "tiny", color };
}

/** A thin bar along the bottom edge that fills through the current work round or rest. */
function bar(progress: number, color: string): Element[] {
  // Steps of 2 pixels: the bar moves often enough to watch, and the screen is redrawn no more than that.
  const w = Math.floor((progress * 72) / 2) * 2;
  return w >= 2 ? [{ id: "bar", type: "rectangle", x: 0, y: 15, width: w, height: 1, fill: "solid", fill_colors: [color], border_width: 0 }] : [];
}

/** Width of the pomodoro's bar under its countdown, bottom right. */
const MINI_W = 26;

/** The pomodoro round's countdown, bottom right: minutes and seconds to the next rest, or back to work. */
function roundCount(to: number, color: string): Element {
  return { id: "rcount", type: "countdown", x: 72, y: BOTTOM, align: "top_right", timestamp: stamp(to), direction: "time_left", show_hours: "when_non_zero", color };
}

/** The pomodoro's bar under its countdown: a dim track, filling through the round. */
function miniBar(progress: number, color: string, track: string): Element[] {
  const els: Element[] = [
    { id: "rtrack", type: "rectangle", x: 72 - MINI_W, y: 15, width: MINI_W, height: 1, fill: "solid", fill_colors: [track], border_width: 0 },
  ];
  // Steps of 2 pixels, as the redraws come.
  const w = Math.floor((progress * MINI_W) / 2) * 2;
  if (w >= 2) {
    els.push({ id: "rfill", type: "rectangle", x: 72 - MINI_W, y: 15, width: w, height: 1, fill: "solid", fill_colors: [color], border_width: 0, z_index: 1 });
  }
  return els;
}

/** "4h10", the day's real time; "112%" against the estimates, coloured by how close it came. */
function summaryTags(s: DaySummary): { spent: string; acc: Element | null } {
  const a = accuracy(s);
  const color = a === null ? GREY : a <= 110 ? GREEN : a <= 150 ? AMBER : RED;
  return { spent: minutes(s.spent), acc: a === null ? null : right(`${a}%`, color) };
}

function front(view: View, o: DrawOptions): Element[] {
  if (view.mode === "message") return [top(view.title, WHITE), left(view.line, view.color)];

  if (view.mode === "summary") {
    // The card after the last task: real time today against the estimates.
    const t = summaryTags(view.summary);
    const els = [top(`Today: ${view.summary.done} done`, WHITE), left(`${t.spent} spent`, WHITE)];
    if (t.acc) els.push(t.acc);
    else if (view.demo) els.push(right("DEMO", AMBER));
    return els;
  }

  if (view.mode === "browse") {
    const b = view.block;
    const when = clock(b.start, o.hour12) + (b.estimate !== null ? ` ${minutes(b.estimate * 60 * 1000)}` : "");
    return [
      top(b.title, b.done ? GREY : WHITE),
      view.active ? left("Working", GREEN) : left(when, WHITE),
      b.done ? right("DONE", GREEN) : view.active ? right("NOW", GREEN) : right(`${view.index + 1}/${view.total}`, GREY),
    ];
  }

  const n = view.live;
  const count = right(`${view.done}/${view.total}`, GREY);
  switch (n.kind) {
    case "working": {
      const s = n.session;
      if (n.pausedAt !== null) {
        // Paused: the clock stands still; the count-up shows how long you've been away.
        return [top(n.block.title, GREY), countdown(n.pausedAt, AMBER, "time_since"), right("PAUSE", AMBER), ...bar(phaseProgress(s, n.now), GREY)];
      }
      // The big clock is the task's: its estimate counting down, then "+" and the time over it counting up. Without
      // an estimate it counts up from Start. The small tag and the bar are the pomodoro round's.
      const over = n.estimateEnd !== null && n.estimateEnd <= n.now;
      const big: Element[] =
        n.estimateEnd === null
          ? [countdown(n.started, GREEN, "time_since")]
          : over
            ? [plus(RED), countdown(n.estimateEnd, RED, "time_since", PLUS_W)]
            : [countdown(n.estimateEnd, GREEN)];
      if (s.phaseEnd === null) return [top(n.block.title, WHITE), ...big, count];
      // Bottom right, a small pomodoro timer like BUSY's own: the round's minutes and seconds over a short bar.
      const rest = s.phase === "rest";
      return [
        top(n.block.title, rest ? GREY : WHITE),
        ...big,
        roundCount(s.phaseEnd, rest ? AMBER : WHITE),
        ...miniBar(phaseProgress(s, n.now), rest ? AMBER : WHITE, rest ? BAR_REST : BAR_TRACK),
      ];
    }
    case "ready": {
      // In demo mode the tag says so, where the estimate would be: the tasks are samples, not the user's.
      const est = view.demo
        ? right("DEMO", AMBER)
        : n.next.estimate !== null
          ? right(minutes(n.next.estimate * 60 * 1000), GREY)
          : count;
      return [top(`Next: ${n.next.title}`, WHITE), left("Press Start", GREEN), est];
    }
    case "clear": {
      // Everything's done: how long it really took, and how that compares with the estimates.
      const t = summaryTags(n.summary);
      return [top("All done today", GREEN), left(`${t.spent} spent`, WHITE)].concat(
        t.acc ? [t.acc] : view.demo ? [right("DEMO", AMBER)] : [],
      );
    }
    case "empty":
      return [top("No tasks today", WHITE), left("Plan in Notion", GREY)];
  }
}

// ---------- Back ----------

/**
 * With nothing of its own on the back screen, the bar mirrors the front one there. A blank line keeps it dark
 * when the back screen is off or there is nothing to say yet.
 */
const BLANK: Element[] = [{ id: "b_status", type: "text", display: "back", x: 72, y: 40, align: "center", text: " ", font: "small" }];

function back(view: View, o: DrawOptions): Element[] {
  if (o.backScreen === "off" || view.mode === "message") return BLANK;

  // Browsing changes only the front screen: the room still sees what you're doing.
  const n = view.live;
  let status = "FREE";
  let line = "for today";
  let task = "";
  let progress: number | null = null;
  let rounds = 0;
  if (n.kind === "working") {
    task = n.block.title;
    if (n.session.phaseEnd !== null) progress = phaseProgress(n.session, n.now);
    rounds = n.session.rounds;
    if (n.pausedAt !== null) {
      status = "PAUSED";
      line = `since ${clock(n.pausedAt, o.hour12, true)}`;
    } else if (n.session.phase === "rest") {
      status = "BREAK";
      line = `back at ${clock(n.session.phaseEnd!, o.hour12, true)}`;
    } else {
      status = "FOCUS";
      line = n.session.phaseEnd !== null ? `break at ${clock(n.session.phaseEnd, o.hour12, true)}` : "working";
    }
  } else if (n.kind === "ready") {
    line = "between tasks";
  } else if (n.kind === "clear" && n.summary.spent > 0) {
    line = `${minutes(n.summary.spent)} on tasks today`;
  }

  // The status icons take the right edge of the back screen, so text centres on the space left of them.
  const els: Element[] = [
    { id: "b_status", type: "text", display: "back", x: 72, y: 26, align: "center", text: status, font: "extra_large" },
    { id: "b_line", type: "text", display: "back", x: 72, y: 52, align: "center", text: line, font: "normal" },
  ];
  // A bar that fills through the round, and a dot for each round finished: readable from across the room.
  if (progress !== null) {
    const w = Math.round(progress * 128);
    els.push({ id: "b_frame", type: "rectangle", display: "back", x: 8, y: 61, width: 132, height: 6, border_width: 1, border_color: WHITE });
    if (w > 0) {
      els.push({ id: "b_fill", type: "rectangle", display: "back", x: 10, y: 63, width: w, height: 2, fill: "solid", fill_colors: [WHITE], border_width: 0 });
    }
    // With the task name on the back screen, its line takes the dots' place.
    for (let i = 0; o.backScreen !== "task" && i < Math.min(rounds, 8); i++) {
      els.push({ id: `b_dot${i}`, type: "rectangle", display: "back", x: 74 - Math.min(rounds, 8) * 4 + i * 8, y: 70, width: 4, height: 4, fill: "solid", fill_colors: [WHITE], border_width: 0 });
    }
  }
  if (o.backScreen === "task" && task) {
    els.push({
      id: "b_task",
      type: "text",
      display: "back",
      x: 72,
      y: progress !== null ? 75 : 70,
      align: "center",
      width: 140,
      text: task,
      font: "small",
      scroll_rate: 1200,
      scroll_start_delay: 3000,
      scroll_repeat_delay: 2500,
    });
  }
  return els;
}

/** All elements for this moment. A toast takes the bottom-left of the front screen. */
export function elements(view: View, o: DrawOptions): Element[] {
  let f = front(view, o);
  if (o.toast?.flash && o.toast.frame !== null && o.toast.frame !== undefined && o.toast.frame < PULSE.length) {
    // The pulse: a rounded box grows out from the centre, a step per frame.
    const [w, h] = PULSE[o.toast.frame];
    f = [
      { id: "flash", type: "rectangle", x: 36, y: 8, align: "center", width: w, height: h, radius: Math.min(3, h / 2), fill: "solid", fill_colors: [o.toast.color], border_width: 0, z_index: 1 },
    ];
  } else if (o.toast?.flash) {
    // Then the whole front screen lights up, with the message on it in black.
    f = [
      { id: "flash", type: "rectangle", x: 0, y: 0, width: 72, height: 16, fill: "solid", fill_colors: [o.toast.color], border_width: 0, z_index: 1 },
      { id: "flash_t", type: "text", x: 36, y: 8, align: "center", text: o.toast.text, font: "small", color: BLACK, z_index: 2 },
    ];
  } else if (o.toast) {
    f = f.filter((e) => e.id !== "left" && e.id !== "count");
    f.push(left(o.toast.text, o.toast.color));
  }
  return f.concat(back(view, o));
}

// What each screen shows, as display elements. The front screen (72×16) is for you; the back screen
// (160×80, one grey) faces the room. Every element has a fixed id, so a redraw replaces it in place.

import { minutes, type Block, type Session } from "./schedule";
import { clock, stamp } from "./text";

type Element = Record<string, unknown> & { id: string };

export const GREEN = "#3DDC84FF";
export const AMBER = "#FFB000FF";
export const RED = "#FF5A4AFF";
export const WHITE = "#FFFFFFFF";
export const GREY = "#FFFFFF80";

/** Short message that briefly replaces the bottom line, e.g. "Done!". */
export interface Toast {
  text: string;
  color: string;
}

/** Where the day stands, apart from browsing. */
export type Live =
  | { kind: "working"; block: Block; started: number; session: Session; estimateEnd: number | null }
  | { kind: "ready"; next: Block }
  | { kind: "clear" } // every task today is done
  | { kind: "empty" }; // no timed tasks today

export type View =
  | { mode: "message"; title: string; line: string; color: string }
  | { mode: "live"; live: Live; done: number; total: number; demo: boolean }
  | { mode: "browse"; block: Block; index: number; total: number; active: boolean; live: Live };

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
function countdown(to: number, color: string, direction: "time_left" | "time_since" = "time_left"): Element {
  // Its own id: the bar won't turn an element of one type into another, so text and countdown never share one.
  return { id: "count", type: "countdown", x: 0, y: 8, timestamp: stamp(to), direction, show_hours: "when_non_zero", color };
}

function left(text: string, color: string): Element {
  return { id: "left", type: "text", x: 0, y: 8, text, font: "small", color };
}

/** Bottom-right: a small tag such as "45m", "+12m", "REST" or "4/9". */
function right(text: string, color: string): Element {
  return { id: "right", type: "text", x: 72, y: 10, align: "top_right", text, font: "tiny", color };
}

/** Time left on the estimate, or how far over it, at `at`. */
function estimateTag(estimateEnd: number | null, at: number, fallback: Element): Element {
  if (estimateEnd === null) return fallback;
  return estimateEnd > at ? right(minutes(estimateEnd - at), GREY) : right(`+${minutes(at - estimateEnd)}`, RED);
}

function front(view: View, o: DrawOptions): Element[] {
  if (view.mode === "message") return [top(view.title, WHITE), left(view.line, view.color)];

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
      if (s.phase === "rest") return [top(n.block.title, GREY), countdown(s.phaseEnd!, AMBER), right("REST", AMBER)];
      // The round's countdown; with rests off, the estimate's, or time since Start without one.
      const clockEl =
        s.phaseEnd !== null
          ? countdown(s.phaseEnd, GREEN)
          : n.estimateEnd !== null && n.estimateEnd > o.at
            ? countdown(n.estimateEnd, GREEN)
            : countdown(n.started, n.estimateEnd !== null ? RED : GREEN, "time_since");
      return [top(n.block.title, WHITE), clockEl, estimateTag(n.estimateEnd, o.at, count)];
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
    case "clear":
      return [top("All done today", GREEN), left(`${view.done}/${view.total} tasks`, GREY)].concat(
        view.demo ? [right("DEMO", AMBER)] : [],
      );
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
  if (n.kind === "working") {
    task = n.block.title;
    if (n.session.phase === "rest") {
      status = "BREAK";
      line = `back at ${clock(n.session.phaseEnd!, o.hour12, true)}`;
    } else {
      status = "FOCUS";
      line = n.session.phaseEnd !== null ? `break at ${clock(n.session.phaseEnd, o.hour12, true)}` : "working";
    }
  } else if (n.kind === "ready") {
    line = "between tasks";
  }

  // The status icons take the right edge of the back screen, so text centres on the space left of them.
  const els: Element[] = [
    { id: "b_status", type: "text", display: "back", x: 72, y: 26, align: "center", text: status, font: "extra_large" },
    { id: "b_line", type: "text", display: "back", x: 72, y: 52, align: "center", text: line, font: "normal" },
  ];
  if (o.backScreen === "task" && task) {
    els.push({
      id: "b_task",
      type: "text",
      display: "back",
      x: 72,
      y: 70,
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
  if (o.toast) {
    f = f.filter((e) => e.id !== "left" && e.id !== "count");
    f.push(left(o.toast.text, o.toast.color));
  }
  return f.concat(back(view, o));
}

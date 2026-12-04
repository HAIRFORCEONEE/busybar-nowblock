// What each screen shows, as display elements. The front screen (72×16) is for you; the back screen
// (160×80, one grey) faces the room. Every element has a fixed id, so a redraw replaces it in place.

import type { Block, Now } from "./schedule";
import { clock, span, stamp } from "./text";

type Element = Record<string, unknown> & { id: string };

export const GREEN = "#3DDC84FF";
export const AMBER = "#FFB000FF";
export const RED = "#FF5A4AFF";
export const WHITE = "#FFFFFFFF";
export const GREY = "#FFFFFF80";

/** The last few minutes of a block show in amber. */
const WRAP_UP_MS = 5 * 60 * 1000;

/** Short message that briefly replaces the bottom line, e.g. "Done!". */
export interface Toast {
  text: string;
  color: string;
}

export type View =
  | { mode: "message"; title: string; line: string; color: string }
  | { mode: "live"; now: Now; done: number; total: number }
  | { mode: "browse"; block: Block; index: number; total: number; now: Now };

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

/** Bottom-left: a countdown that ticks on the bar by itself, no redraws needed. */
function countdown(to: number, color: string, direction: "time_left" | "time_since" = "time_left"): Element {
  // Its own id: the bar won't turn an element of one type into another, so text and countdown never share one.
  return { id: "count", type: "countdown", x: 0, y: 8, timestamp: stamp(to), direction, show_hours: "when_non_zero", color };
}

function left(text: string, color: string): Element {
  return { id: "left", type: "text", x: 0, y: 8, text, font: "small", color };
}

/** Bottom-right: a small tag such as "4/9", "2:30" or "OVER". */
function right(text: string, color: string): Element {
  return { id: "right", type: "text", x: 72, y: 10, align: "top_right", text, font: "tiny", color };
}

function front(view: View, o: DrawOptions): Element[] {
  if (view.mode === "message") return [top(view.title, WHITE), left(view.line, view.color)];

  if (view.mode === "browse") {
    const b = view.block;
    return [
      top(b.title, b.done ? GREY : WHITE),
      left(span(b.start, b.end, o.hour12), WHITE),
      b.done ? right("DONE", GREEN) : right(`${view.index + 1}/${view.total}`, GREY),
    ];
  }

  const n = view.now;
  const count = right(`${view.done}/${view.total}`, GREY);
  switch (n.kind) {
    case "focus": {
      const color = n.block.end - o.at <= WRAP_UP_MS ? AMBER : GREEN;
      return [top(n.block.title, WHITE), countdown(n.block.end, color), count];
    }
    case "over":
      return [top(n.block.title, AMBER), countdown(n.block.end, RED, "time_since"), right("OVER", RED)];
    case "free":
      return [top(`Next: ${n.next.title}`, GREY), countdown(n.next.start, WHITE), right(clock(n.next.start, o.hour12), GREY)];
    case "clear":
      // No blocks left today. Only call it "all done" when they really are.
      return view.done === view.total
        ? [top("All done today", GREEN), left(`${view.done}/${view.total} blocks`, GREY)]
        : [top("No more blocks", WHITE), left(`${view.done}/${view.total} done`, GREY)];
    case "empty":
      return [top("No blocks today", WHITE), left("Plan in Notion", GREY)];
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

  // Browsing changes only the front screen: the room still sees where you are now.
  const n = view.now;
  let status = "FREE";
  let line = "";
  let task = "";
  if (n.kind === "focus") {
    status = "FOCUS";
    line = `until ${clock(n.block.end, o.hour12, true)}`;
    task = n.block.title;
  } else if (n.kind === "over") {
    status = "FOCUS";
    line = "wrapping up";
    task = n.block.title;
  } else if (n.kind === "free") {
    line = `next at ${clock(n.next.start, o.hour12, true)}`;
  } else {
    line = "for today";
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

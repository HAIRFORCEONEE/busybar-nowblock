// Now Block: your Notion time blocks on BUSY Bar.
//
// Front screen: the task you should be on now and a countdown to the end of its block.
// Back screen: FOCUS or FREE for the people around you.
//   Scroll wheel   browse today's blocks
//   OK             mark the shown task done (press again to undo)
//   Start / Pause  refresh from Notion now
//   Back           leave browsing, or quit

import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { isFailure, Notion } from "./notion";
import { browseStart, dayBounds, progress, whereNow, type Block } from "./schedule";
import { AMBER, elements, GREEN, GREY, RED, type Toast, type View } from "./screens";
import { DEFAULTS, loadSettings, type Settings } from "./settings";

const APP = manifest.id;
const MINUTE = 60 * 1000;
/** Browsing returns to the live view after this long without input. */
const BROWSE_IDLE_MS = 10 * 1000;
const TOAST_MS = 2500;
const CHIME = "shared/sounds/calendar_reminder_ends.snd";

// ---------- State ----------

let settings: Settings = DEFAULTS;
let notion: Notion | null = null;
/** Today's blocks, sorted by start. */
let blocks: Block[] = [];
let loaded = false;
/** Day the blocks belong to: its local midnight, Unix ms. */
let day = 0;
/** Why the last refresh failed, short enough for the screen; null when it worked. */
let problem: string | null = null;
/** Index into blocks while browsing with the wheel, else null. */
let browsing: number | null = null;
let toast: Toast | null = null;
/** Last time the minute tick ran, to find blocks that ended since. */
let lastTick = Date.now();
let stopped = false;

const timers: Record<"tick" | "refresh" | "browse" | "toast", ReturnType<typeof setTimeout> | undefined> = {
  tick: undefined,
  refresh: undefined,
  browse: undefined,
  toast: undefined,
};

function setTimer(name: keyof typeof timers, fn: () => void, ms: number): void {
  if (timers[name] !== undefined) clearTimeout(timers[name]);
  timers[name] = setTimeout(() => {
    timers[name] = undefined;
    if (!stopped) fn();
  }, ms);
}

function clearTimers(): void {
  for (const name in timers) {
    const t = timers[name as keyof typeof timers];
    if (t !== undefined) clearTimeout(t);
    timers[name as keyof typeof timers] = undefined;
  }
}

const report = (err: unknown) =>
  console.error(`${APP}: ${isFailure(err) ? err.detail : err instanceof Error ? err.message : String(err)}`);

// ---------- Screen ----------

function view(at: number): View {
  if (!settings.notion.token || !settings.notion.databaseId) {
    return { mode: "message", title: "Now Block", line: "Open Setup", color: AMBER };
  }
  if (!loaded) {
    return problem
      ? { mode: "message", title: "Now Block", line: problem, color: RED }
      : { mode: "message", title: "Now Block", line: "Loading...", color: GREY };
  }
  const now = whereNow(blocks, at);
  if (browsing !== null && blocks[browsing]) {
    return { mode: "browse", block: blocks[browsing], index: browsing, total: blocks.length, now };
  }
  const p = progress(blocks);
  return { mode: "live", now, done: p.done, total: p.total };
}

let drawing = false; // a frame is on its way
let dirty = false; // something changed while it was
let shown = ""; // the last frame sent, to skip identical ones
let shownIds: string[] = [];

/** Sends the current frame, one request at a time; changes made meanwhile go out in the next one. */
function draw(): void {
  if (stopped) return;
  if (drawing) {
    dirty = true;
    return;
  }
  const at = Date.now();
  const els = elements(view(at), {
    at,
    hour12: settings.hour12,
    backScreen: settings.backScreen,
    toast,
  });
  const next = JSON.stringify(els);
  if (next === shown) return;

  drawing = true;
  dirty = false;
  const ids = els.map((e) => e.id);
  const gone = shownIds.filter((id) => ids.indexOf(id) < 0);

  void (async () => {
    try {
      // Elements that are no longer part of the frame (a toast's slot, the back screen when browsing) go first.
      if (gone.length) await device.DisplayClear({ application_name: APP, element_ids: gone });
      await device.DisplayDraw({ application_name: APP, priority: 50, elements: els as never });
      shown = next;
      shownIds = ids;
    } catch (err) {
      report(err);
    } finally {
      drawing = false;
      if (dirty) draw();
    }
  })();
}

function showToast(text: string, color: string): void {
  toast = { text, color };
  draw();
  setTimer("toast", () => {
    toast = null;
    draw();
  }, TOAST_MS);
}

function chime(): void {
  if (!settings.chime) return;
  device.AudioPlay({ application_name: APP, stock_path: CHIME } as never).catch(report);
}

// ---------- Data ----------

let failures = 0;
let refreshing = false;

async function refresh(): Promise<void> {
  // One request at a time: a refresh asked for while one runs is covered by it.
  if (!notion || stopped || refreshing) return;
  refreshing = true;
  const now = Date.now();
  const { from, to } = dayBounds(now);
  try {
    const fresh = await notion.today(from, to);
    // Keep the wheel on the same task if it moved in the list.
    const browsed = browsing !== null ? blocks[browsing]?.id : undefined;
    blocks = fresh;
    day = from;
    loaded = true;
    problem = null;
    failures = 0;
    if (browsed !== undefined) {
      const i = blocks.findIndex((b) => b.id === browsed);
      browsing = i >= 0 ? i : null;
    }
    setTimer("refresh", () => void refresh(), settings.refreshMinutes * MINUTE);
  } catch (err) {
    report(err);
    problem = isFailure(err) ? err.short : "Error";
    failures++;
    // Back off: 1, 2, 4… minutes, never longer than the normal refresh.
    const wait = Math.min(Math.pow(2, failures - 1), settings.refreshMinutes) * MINUTE;
    setTimer("refresh", () => void refresh(), wait);
    // With data already on screen, keep showing it and say so briefly.
    if (loaded) showToast(problem, RED);
  } finally {
    refreshing = false;
  }
  draw();
}

// ---------- Clock ----------

/** Runs on every minute: chimes for blocks that just ended, rolls over at midnight, and redraws. */
function tick(): void {
  const now = Date.now();
  for (const b of blocks) {
    if (!b.done && b.end > lastTick && b.end <= now) {
      chime();
      break;
    }
  }
  lastTick = now;
  if (loaded && dayBounds(now).from !== day) void refresh();
  draw();
  // The next whole minute: Notion times are whole minutes, so nothing changes in between.
  setTimer("tick", tick, MINUTE - (now % MINUTE) + 50);
}

// ---------- Input ----------

/** The task just ticked off, while its "Done!" is on screen: OK again undoes it. */
let justToggled: Block | null = null;

/** The task OK acts on: the one being browsed, the one just ticked off, else the one on now or running over. */
function target(): Block | null {
  if (browsing !== null) return blocks[browsing] ?? null;
  if (justToggled && toast) return justToggled;
  const n = whereNow(blocks, Date.now());
  return n.kind === "focus" || n.kind === "over" ? n.block : null;
}

async function toggleDone(): Promise<void> {
  const b = target();
  if (!notion || !b) {
    showToast("Nothing on", GREY);
    return;
  }
  const done = !b.done;
  if (!done && !notion.canUndo()) {
    showToast("Already done", GREY);
    return;
  }
  // Show it at once; put it back if Notion says no.
  b.done = done;
  showToast(done ? "Done!" : "Undone", done ? GREEN : AMBER);
  justToggled = done ? b : null;
  try {
    await notion.setDone(b.id, done);
  } catch (err) {
    report(err);
    b.done = !done;
    showToast(isFailure(err) ? err.short : "Failed", RED);
  }
}

function browse(delta: number): void {
  if (!loaded || blocks.length === 0) return;
  browsing =
    browsing === null
      ? browseStart(blocks, Date.now())
      : Math.max(0, Math.min(blocks.length - 1, browsing + delta));
  draw();
  setTimer("browse", stopBrowsing, BROWSE_IDLE_MS);
}

function stopBrowsing(): void {
  browsing = null;
  draw();
}

// ---------- App ----------

function main(): void {
  draw();

  const quit = () => {
    stopped = true;
    clearTimers();
    // Removing the last listener closes the app. Do it after this handler returns.
    setTimeout(unbind, 0);
  };

  const unbind = listen("input", (event) => {
    if (stopped) return;
    if (event.key === "encoder") {
      browse(event.delta);
      return;
    }
    if (event.action !== "short") return;
    if (event.key === "ok") {
      if (browsing !== null) setTimer("browse", stopBrowsing, BROWSE_IDLE_MS);
      void toggleDone();
    } else if (event.key === "start") {
      if (!notion) return;
      showToast("Refreshing", GREY);
      void refresh();
    } else if (event.key === "back") {
      if (browsing !== null) {
        if (timers.browse !== undefined) clearTimeout(timers.browse);
        timers.browse = undefined;
        stopBrowsing();
      } else {
        quit();
      }
    }
  });

  void (async () => {
    try {
      settings = await loadSettings(APP);
    } catch (err) {
      report(err);
    }
    if (stopped) return;
    if (settings.notion.token && settings.notion.databaseId) {
      notion = new Notion(settings.notion);
      await refresh();
    }
    tick();
  })();
}

main();

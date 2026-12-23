// HyperFocus: your Notion tasks on BUSY Bar, with a work timer that logs real start and end times.
//
// The time blocks in Notion set the order of the day. Start begins the next task: the bar writes the time to
// Notion and runs work rounds and rests (25 and 5 minutes by default). OK finishes it: the bar writes the end
// time and ticks it off. Rest counts toward the task's time.
//
// With no Notion token or database set, a sample day in memory stands in for Notion (demo mode, src/demo.ts),
// so the app can be tried without a Notion connection.
//
// Front screen: the task, the round's countdown, and time left on the estimate.
// Back screen: FOCUS, BREAK or FREE for the people around you.
//   Scroll wheel        browse today's tasks
//   Start / Pause       start the next task, or the one you browsed to (press again at once to cancel);
//                       while working, pause and carry on
//   Start / Pause, hold refresh from Notion
//   OK                  finish the task (press again at once to undo); on a browsed task, tick it off
//   Back                leave browsing, or quit

import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { Demo } from "./demo";
import { isFailure, Notion, type TaskSource } from "./notion";
import {
  browseStart,
  dayBounds,
  daySummary,
  estimateEnd,
  estimateReached,
  minutes,
  nextTask,
  phaseChanged,
  progress,
  roundOrigin,
  roundsCycle,
  roundsLabel,
  session,
  togglePause,
  workClock,
  workOrigin,
  worked,
  type Active,
  type Block,
  type Rounds,
} from "./schedule";
import { AMBER, elements, GREEN, GREY, RED, type Live, type Toast, type View } from "./screens";
import { DEFAULTS, loadSettings, type Settings } from "./settings";

const APP = manifest.id;
const MINUTE = 60 * 1000;
/** Browsing returns to the live view after this long without input. */
const BROWSE_IDLE_MS = 10 * 1000;
const TOAST_MS = 3000;
/** The pulse that opens a flash: frames, and time per frame. */
const PULSE_FRAMES = 4;
const PULSE_STEP_MS = 80;
/** How long the full flash holds before its message moves to the bottom line. */
const FLASH_HOLD_MS = 900;
const CHIME = "shared/sounds/calendar_reminder_ends.snd";
/** Where versions before 1.0.3 kept the task being worked on. Cleared at launch. */
const ACTIVE_KEY = "active";
/** Demo mode's work round and rest: 1 minute and 20 seconds. */
const DEMO_WORK_MIN = 1;
const DEMO_REST_MIN = 1 / 3;

// ---------- State ----------

let settings: Settings = DEFAULTS;
let notion: TaskSource | null = null;
/**
 * Demo mode: no Notion token or database is set, so a sample day kept in memory stands in for Notion.
 * Trying HyperFocus for real needs a Notion connection; the demo shows the whole flow without one.
 */
let demo = false;
/** Today's timed tasks, in the day's order. */
let blocks: Block[] = [];
let loaded = false;
/** Day the tasks belong to: its local midnight, Unix ms. */
let day = 0;
/** Why the last refresh failed, short enough for the screen; null when it worked. */
let problem: string | null = null;
/** The task being worked on, or null. */
let active: Active | null = null;
/** Index into blocks while browsing with the wheel, else null. */
let browsing: number | null = null;
let toast: Toast | null = null;
/** Last time the clock ran, to notice rests and estimates that came up since. */
let lastTick = Date.now();
let stopped = false;

/** What pressing the same button again, while its toast shows, takes back. */
type Undo =
  | { kind: "start"; block: Block; was: { start: number; end: number | null }; prev: Active | null }
  | { kind: "done"; block: Block; was: { end: number | null }; active: Active | null };
let undo: Undo | null = null;

const timers: Record<"tick" | "refresh" | "browse" | "toast" | "pulse", ReturnType<typeof setTimeout> | undefined> = {
  pulse: undefined,
  tick: undefined,
  refresh: undefined,
  browse: undefined,
  toast: undefined,
};

function setTimer(name: keyof typeof timers, fn: () => void, ms: number): void {
  if (timers[name] !== undefined) clearTimeout(timers[name]);
  timers[name] = undefined;
  // After quit, nothing may keep the app alive.
  if (stopped) return;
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

// ---------- The task being worked on ----------

/**
 * Sets the task being worked on. It lives only while the app is open: opening HyperFocus never picks a task back up,
 * so a timer runs only after Start is pressed on the bar, and only Start and OK write times to Notion.
 */
function setActive(a: Active | null): void {
  if (sameActive(active, a)) return;
  active = a;
}

const sameActive = (a: Active | null, b: Active | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.id === b.id &&
    a.started === b.started &&
    (a.paused ?? 0) === (b.paused ?? 0) &&
    (a.pausedAt ?? null) === (b.pausedAt ?? null) &&
    (a.roundsAfter ?? 0) === (b.roundsAfter ?? 0));

const find = (id: string | undefined) => (id === undefined ? undefined : blocks.find((b) => b.id === id));

// ---------- Screen ----------

function live(at: number): Live {
  const b = active ? find(active.id) : undefined;
  if (active && b) {
    // Everything runs on the task's own clock, which stands still while paused.
    const origin = workOrigin(active);
    const clockAt = workClock(active, at);
    return {
      kind: "working",
      block: b,
      started: origin,
      now: clockAt,
      pausedAt: active.pausedAt ?? null,
      session: session(roundOrigin(active), clockAt, settings.workMinutes, settings.restMinutes),
      estimateEnd: estimateEnd(origin, b.estimate),
    };
  }
  const next = nextTask(blocks, null);
  if (next) return { kind: "ready", next };
  return blocks.length ? { kind: "clear", summary: daySummary(blocks, active, at) } : { kind: "empty" };
}

/** False until the settings have been read: until then the screen says "Loading...". */
let ready = false;

function view(at: number): View {
  if (!ready) return { mode: "message", title: "HyperFocus", line: "Loading...", color: GREY };
  if (!loaded) {
    return problem
      ? { mode: "message", title: "HyperFocus", line: problem, color: RED }
      : { mode: "message", title: "HyperFocus", line: "Loading...", color: GREY };
  }
  const l = live(at);
  // One step past the last task: the day so far.
  if (browsing !== null && browsing >= blocks.length) {
    return { mode: "summary", summary: daySummary(blocks, active, at), live: l, demo };
  }
  if (browsing !== null && blocks[browsing]) {
    const b = blocks[browsing];
    return { mode: "browse", block: b, index: browsing, total: blocks.length, active: active?.id === b.id, live: l };
  }
  const p = progress(blocks);
  return { mode: "live", live: l, done: p.done, total: p.total, demo };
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
  const els = elements(view(at), { at, hour12: settings.hour12, backScreen: settings.backScreen, toast });
  const next = JSON.stringify(els);
  if (next === shown) return;

  drawing = true;
  dirty = false;
  const ids = els.map((e) => e.id);
  const gone = shownIds.filter((id) => ids.indexOf(id) < 0);

  void (async () => {
    try {
      // Elements that are no longer part of the frame (a toast's slot, a countdown) go first.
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

function showToast(text: string, color: string, keepUndo = false, flash = false): void {
  toast = { text, color, flash, frame: flash ? 0 : null };
  if (!keepUndo) undo = null;
  draw();
  if (flash) {
    const t = toast;
    setTimer("pulse", () => pulse(t), PULSE_STEP_MS);
  }
  setTimer("toast", () => {
    toast = null;
    undo = null;
    draw();
  }, TOAST_MS);
}

/**
 * Plays a flash: the pulse grows out over a few frames, the full screen with the message holds a moment, then the
 * message carries on in the bottom-left like any toast. One short burst of redraws, only after a button press.
 */
function pulse(t: Toast): void {
  if (toast !== t) return;
  if (t.frame !== null && t.frame !== undefined) {
    t.frame = t.frame + 1 >= PULSE_FRAMES ? null : t.frame + 1;
    draw();
    setTimer("pulse", () => pulse(t), t.frame === null ? FLASH_HOLD_MS : PULSE_STEP_MS);
    return;
  }
  t.flash = false;
  draw();
}

function chime(): void {
  if (!settings.chime) return;
  device.AudioPlay({ application_name: APP, stock_path: CHIME } as never).catch(report);
}

// ---------- Data ----------

let failures = 0;
let refreshing = false;
/** Writes to Notion still on their way. A refresh waits for them, so it can't bring back what they change. */
let writes = 0;
/** Counts every write asked for, so a refresh can tell that one started while it was reading. */
let writeSeq = 0;

async function refresh(): Promise<void> {
  // One request at a time: a refresh asked for while one runs is covered by it.
  if (!notion || stopped || refreshing) return;
  if (writes > 0) {
    setTimer("refresh", () => void refresh(), 3000);
    return;
  }
  refreshing = true;
  const now = Date.now();
  const { from, to } = dayBounds(now);
  const seq = writeSeq;
  try {
    const fresh = await notion.today(from, to);
    if (stopped) return;
    // A start or finish pressed while this was reading: what Notion sent is already out of date.
    if (writeSeq !== seq || writes > 0) {
      setTimer("refresh", () => void refresh(), 3000);
      return;
    }
    // A task started before midnight isn't among today's: keep working on it.
    if (active && active.started < from && !fresh.some((b) => b.id === active!.id)) {
      const held = find(active.id) ?? (await notion.task(active.id).catch(() => null));
      if (stopped) return;
      if (held && !held.done) fresh.unshift(held);
    }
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
    // A task finished or removed in Notion stops being worked on.
    if (active) {
      const b = find(active.id);
      if (!b || b.done) setActive(null);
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
    if (loaded) showToast(problem, RED, true);
  } finally {
    refreshing = false;
  }
  if (!stopped) draw();
}

/** Runs Notion writes one after another, in the order they were asked for. */
let queue: Promise<void> = Promise.resolve();

function write(job: () => Promise<void>, onFail: () => void): void {
  writes++;
  writeSeq++;
  queue = queue
    .then(job)
    .catch((err) => {
      report(err);
      if (stopped) return;
      onFail();
      showToast(isFailure(err) ? err.short : "Not saved", RED);
    })
    .then(() => {
      writes--;
    });
}

// ---------- Clock ----------

/** Runs on every minute and at every rest and estimate: chimes for what came up, rolls over at midnight, redraws. */
function tick(): void {
  const now = Date.now();
  if (active) {
    const b = find(active.id);
    const origin = workOrigin(active);
    const est = b ? estimateEnd(origin, b.estimate) : null;
    // While paused the task's clock stands still, so nothing comes up.
    const before = Math.max(lastTick, origin);
    const after = workClock(active, now);
    if (
      after > before &&
      (phaseChanged(roundOrigin(active), before, after, settings.workMinutes, settings.restMinutes) ||
        estimateReached(before, after, est))
    ) {
      chime();
    }
  }
  lastTick = now;
  // A new day: read it, unless a failed refresh is already backing off.
  if (loaded && dayBounds(now).from !== day && failures === 0) void refresh();
  draw();
  setTimer("tick", tick, untilNextTick(now));
}

/** Time to the next whole minute, or to the next rest, estimate or step of the progress bar if one comes sooner. */
function untilNextTick(now: number): number {
  let next = now + MINUTE - (now % MINUTE);
  if (active && !active.pausedAt) {
    const origin = workOrigin(active);
    const s = session(roundOrigin(active), now, settings.workMinutes, settings.restMinutes);
    if (s.phaseEnd !== null && s.phaseEnd > now) {
      next = Math.min(next, s.phaseEnd);
      // The front bar moves in 36 steps per phase; never redraw more often than every 2 seconds.
      const step = Math.max(2000, (s.phaseEnd - s.phaseStart) / 36);
      next = Math.min(next, s.phaseStart + Math.ceil((now + 1 - s.phaseStart) / step) * step);
    }
    const b = find(active.id);
    const est = b ? estimateEnd(origin, b.estimate) : null;
    if (est !== null && est > now) next = Math.min(next, est);
  }
  return next - now + 50;
}

/** Re-aims the clock after the active task changes. */
function restartClock(): void {
  lastTick = Date.now();
  setTimer("tick", tick, untilNextTick(lastTick));
}

// ---------- Actions ----------

/** Start / Pause: start the next task, or the browsed one. Pressed again while "Started" shows, cancels it. */
function start(): void {
  if (!notion || !loaded) return;
  if (undo?.kind === "start" && toast) {
    cancelStart(undo);
    return;
  }
  if (browsing !== null && browsing >= blocks.length) {
    showToast("Day summary", GREY);
    return;
  }
  const n = notion;
  // While working, Start / Pause pauses the task, or carries on after a pause.
  if (browsing === null && active) {
    pause();
    return;
  }
  const target = browsing !== null ? blocks[browsing] : nextTask(blocks, null);
  if (!target) {
    showToast("Nothing left", GREY);
    return;
  }
  if (active?.id === target.id) {
    pause();
    return;
  }
  if (target.done) {
    showToast("Already done", GREY);
    return;
  }

  const now = Date.now();
  const prev = active;
  const prevBlock = prev ? find(prev.id) : undefined;
  const was = { start: target.start, end: target.end };

  // The task you were on ends where its work did: pauses are left out of its time.
  const prevEnd = prev ? prev.started + worked(prev, now) : now;
  // Show it at once; put it back if Notion says no.
  if (prevBlock) prevBlock.end = prevEnd;
  target.start = now;
  target.end = null;
  setActive({ id: target.id, started: now });
  browsing = null;
  restartClock();
  showToast("Started", GREEN, false, true);
  undo = { kind: "start", block: target, was, prev };

  write(
    async () => {
      // Switching tasks: the one you were on gets its end time, but isn't ticked off.
      if (prev && prevBlock) await n.update(prevBlock.id, { times: { start: prev.started, end: prevEnd } });
      await n.update(target.id, { times: { start: now, end: null } });
    },
    () => {
      // Roll back only if nothing has been started or finished since; otherwise read Notion again.
      if (active?.id !== target.id || active.started !== now) return void refresh();
      target.start = was.start;
      target.end = was.end;
      if (prevBlock) prevBlock.end = null;
      setActive(prev);
      restartClock();
    },
  );
}

/** Pauses the task being worked on, or ends its pause. Nothing goes to Notion: the pause shows in the end time. */
function pause(): void {
  if (!active) return;
  const now = Date.now();
  setActive(togglePause(active, now));
  restartClock();
  if (active.pausedAt) showToast("Paused", AMBER, false, true);
  else showToast("Back to it", GREEN, false, true);
}

// ---------- Pomodoro rounds ----------

/** Where the rounds chosen by holding OK are kept, with the settings default they were chosen against. */
const ROUNDS_KEY = "rounds";
/** What holding OK cycles through; set once the settings are read. */
let cycle: Rounds[] = [];

const sameRounds = (a: Rounds, b: Rounds) =>
  (a.rest <= 0 || a.work <= 0) && (b.rest <= 0 || b.work <= 0) ? true : a.work === b.work && a.rest === b.rest;

/** The rounds chosen on the bar last time, if the default in settings hasn't changed since. */
function loadRounds(dflt: Rounds): Rounds | null {
  try {
    const raw = localStorage.getItem(ROUNDS_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { pick: Rounds; dflt: Rounds };
    if (!v.pick || !v.dflt || !sameRounds(v.dflt, dflt)) return null;
    return cycle.find((r) => sameRounds(r, v.pick)) ?? null;
  } catch {
    return null;
  }
}

/** Holding OK: the next rounds in the cycle. A task being worked on starts a new work round from now. */
function changeRounds(): void {
  if (!ready || cycle.length === 0) return;
  const cur: Rounds = { work: settings.workMinutes, rest: settings.restMinutes };
  const i = cycle.findIndex((r) => sameRounds(r, cur));
  const next = cycle[(i + 1) % cycle.length];
  settings.workMinutes = next.work;
  settings.restMinutes = next.rest;
  const now = Date.now();
  if (active) setActive({ ...active, roundsAfter: worked(active, now) });
  if (!demo) {
    try {
      // Written only on a change, like every write to flash.
      if (sameRounds(next, cycle[0])) localStorage.removeItem(ROUNDS_KEY);
      else localStorage.setItem(ROUNDS_KEY, JSON.stringify({ pick: next, dflt: cycle[0] }));
    } catch (err) {
      report(err);
    }
  }
  restartClock();
  showToast(roundsLabel(next), next.rest > 0 ? GREEN : GREY);
}

function cancelStart(u: Extract<Undo, { kind: "start" }>): void {
  const n = notion!;
  const b = u.block;
  const startedAt = b.start;
  const prevBlock = u.prev ? find(u.prev.id) : undefined;
  b.start = u.was.start;
  b.end = u.was.end;
  if (prevBlock) prevBlock.end = null;
  setActive(u.prev);
  restartClock();
  showToast("Cancelled", AMBER);
  write(
    async () => {
      await n.update(b.id, { times: { start: u.was.start, end: u.was.end } });
      if (u.prev && prevBlock) await n.update(prevBlock.id, { times: { start: u.prev.started, end: null } });
    },
    () => {
      if (!sameActive(active, u.prev)) return void refresh();
      b.start = startedAt;
      b.end = null;
      setActive({ id: b.id, started: startedAt });
      restartClock();
    },
  );
}

/** OK: finish the active task, or tick off the browsed one. Pressed again while "Done!" shows, undoes it. */
function finish(): void {
  if (!notion || !loaded) return;
  if (undo?.kind === "done" && toast) {
    undoDone(undo);
    return;
  }
  if (browsing !== null && browsing >= blocks.length) {
    showToast("Day summary", GREY);
    return;
  }
  const n = notion;
  const target = browsing !== null ? blocks[browsing] : active ? find(active.id) : undefined;
  if (!target) {
    showToast(loaded && nextTask(blocks, null) ? "Start first" : "Nothing on", GREY);
    return;
  }

  // A browsed task that's already done: OK unticks it (checkboxes only). Its times stay as they are.
  if (target.done) {
    if (!n.canUndo()) {
      showToast("Already done", GREY);
      return;
    }
    target.done = false;
    showToast("Undone", AMBER);
    write(() => n.update(target.id, { done: false }), () => (target.done = true));
    return;
  }

  const now = Date.now();
  const wasActive = active?.id === target.id ? active : null;
  const was = { end: target.end };
  // The end goes where the work ended: start plus the time worked, pauses left out.
  const spent = wasActive ? worked(wasActive, now) : 0;
  const end = wasActive ? wasActive.started + spent : now;
  target.done = true;
  if (wasActive) {
    target.end = end;
    setActive(null);
    restartClock();
  }
  if (browsing !== null) setTimer("browse", stopBrowsing, BROWSE_IDLE_MS);
  showToast(wasActive ? `Done! ${minutes(spent)}` : "Done!", GREEN, false, true);
  undo = { kind: "done", block: target, was, active: wasActive };

  write(
    () =>
      n.update(target.id, wasActive ? { times: { start: wasActive.started, end }, done: true } : { done: true }),
    () => {
      if (wasActive && active !== null) return void refresh();
      target.done = false;
      target.end = was.end;
      if (wasActive) {
        setActive(wasActive);
        restartClock();
      }
    },
  );
}

function undoDone(u: Extract<Undo, { kind: "done" }>): void {
  const n = notion!;
  if (!n.canUndo()) {
    showToast("Can't undo", GREY);
    return;
  }
  const b = u.block;
  const endedAt = b.end;
  b.done = false;
  b.end = u.was.end;
  // A task that was being worked on goes back to being worked on, with its clock where it was.
  if (u.active) {
    setActive(u.active);
    restartClock();
  }
  showToast("Undone", AMBER);
  write(
    () => n.update(b.id, u.active ? { times: { start: u.active.started, end: null }, done: false } : { done: false }),
    () => {
      if (u.active && !sameActive(active, u.active)) return void refresh();
      b.done = true;
      b.end = endedAt;
      if (u.active) {
        setActive(null);
        restartClock();
      }
    },
  );
}

function browse(delta: number): void {
  if (!loaded || blocks.length === 0) return;
  // Undo is for the button just pressed, on the task just shown: scrolling moves on from it.
  undo = null;
  browsing =
    browsing === null
      ? browseStart(blocks, active?.id ?? null)
      : Math.max(0, Math.min(blocks.length, browsing + delta)); // blocks.length: the day summary
  draw();
  setTimer("browse", stopBrowsing, BROWSE_IDLE_MS);
}

function stopBrowsing(): void {
  browsing = null;
  draw();
}

// ---------- App ----------

function main(): void {
  // Earlier versions kept the running task on the bar between launches. Clear it so it can't come back.
  try {
    localStorage.removeItem(ACTIVE_KEY);
  } catch (err) {
    report(err);
  }
  active = null;
  draw();

  const quit = () => {
    stopped = true;
    clearTimers();
    // Removing the last listener closes the app. Do it after this handler returns.
    setTimeout(unbind, 0);
  };

  // Buttons pressed down while this app was open. The press that opens HyperFocus from the bar's app list goes to the
  // launcher, but its release can reach the app as a Start tap: a tap only counts if the app saw it go down.
  const down = { ok: false, start: false, back: false };

  const unbind = listen("input", (event) => {
    if (stopped) return;
    if (event.key === "encoder") {
      browse(event.delta);
      return;
    }
    if (event.action === "press") {
      down[event.key] = true;
      return;
    }
    if (event.action !== "short" && event.action !== "long") return;
    if (!down[event.key]) return;
    // One press, one tap or hold: the next needs a new press.
    down[event.key] = false;
    if (event.key === "ok" && event.action === "long") {
      changeRounds();
      return;
    }
    if (event.key === "start" && event.action === "long") {
      if (!notion) return;
      showToast("Refreshing", GREY);
      void refresh();
      return;
    }
    if (event.action !== "short") return;
    if (event.key === "ok") {
      finish();
    } else if (event.key === "start") {
      start();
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
    ready = true;
    if (stopped) return;
    draw();
    if (settings.notion.token && settings.notion.databaseId) {
      notion = new Notion(settings.notion);
    } else {
      // No Notion set up: run the sample day. It isn't saved, so neither is the task being worked on.
      demo = true;
      notion = new Demo();
      active = null;
      // Sped up, so a whole round with its rest and chimes fits in under 2 minutes.
      settings.workMinutes = DEMO_WORK_MIN;
      settings.restMinutes = DEMO_REST_MIN;
      showToast("Demo: fast", AMBER, true);
    }
    // Holding OK cycles the rounds, starting from the default in settings; a pick from last time comes back.
    cycle = roundsCycle({ work: settings.workMinutes, rest: settings.restMinutes });
    const picked = demo ? null : loadRounds(cycle[0]);
    if (picked) {
      settings.workMinutes = picked.work;
      settings.restMinutes = picked.rest;
    }
    await refresh();
    if (stopped) return;
    tick();
  })();
}

main();

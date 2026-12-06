// A small Notion API client: reads today's time-blocked tasks from one database and ticks them off.
// Docs: https://developers.notion.com/reference

import { NOTION_API } from "./config";
import { toAscii } from "./text";
import { parseEstimate, sortBlocks, toBlock, type Block } from "./schedule";

const NOTION_VERSION = "2022-06-28";
/**
 * Tasks per request. Each Notion page is over a kilobyte of JSON even with only four properties,
 * so small pages keep the bar's memory use flat. Up to PAGE_SIZE × MAX_PAGES tasks a day.
 */
const PAGE_SIZE = 10;
const MAX_PAGES = 6;

export interface NotionConfig {
  token: string;
  databaseId: string;
  dateProp: string;
  doneProp: string;
  /** Optional: a number, select, text or formula property with an estimate such as "30min". */
  estimateProp: string;
  /** For a status or select Done property: the option that means done. */
  doneValue: string;
}

/** A failed call, with a message short enough for the bar's screen. */
export interface NotionFailure {
  short: string;
  detail: string;
}

/** The database's properties the app uses, found once per launch. */
interface Schema {
  titleName: string;
  doneType: "checkbox" | "status" | "select";
  hasEstimate: boolean;
  ids: string[];
}

type Json = Record<string, any>;

function fail(short: string, detail: string): NotionFailure {
  return { short, detail };
}

export function isFailure(err: unknown): err is NotionFailure {
  return typeof err === "object" && err !== null && "short" in err && "detail" in err;
}

/**
 * The 32-character database id from an id or a link. In a link like
 * notion.so/Tasks-41ce72cef6c98208a9c201d812c5b71d?v=…, the part after "?" is a view, not the database.
 */
export function parseDatabaseId(input: string): string | null {
  const path = input.split("?")[0].split("#")[0].replace(/-/g, "");
  const all = path.match(/[0-9a-fA-F]{32}/g);
  return all ? all[all.length - 1].toLowerCase() : null;
}

/** Where the day's tasks come from and go to: Notion, or the in-memory sample day of demo mode. */
export interface TaskSource {
  /** Today's timed tasks, sorted. `from` and `to` are local midnights, Unix ms. */
  today(from: number, to: number): Promise<Block[]>;
  /** One task by its id, or null. */
  task(id: string): Promise<Block | null>;
  /** Writes a task's times and/or done state. */
  update(id: string, change: { times?: { start: number; end: number | null }; done?: boolean }): Promise<void>;
  /** Whether done can be undone. */
  canUndo(): boolean;
}

export class Notion implements TaskSource {
  private schema: Schema | null = null;
  private readonly cfg: NotionConfig;

  constructor(cfg: NotionConfig) {
    this.cfg = cfg;
  }

  private async call(method: string, path: string, body?: unknown): Promise<Json> {
    let res: Response;
    try {
      const init: RequestInit = {
        method,
        headers: {
          Authorization: `Bearer ${this.cfg.token}`,
          "Notion-Version": NOTION_VERSION,
          "Content-Type": "application/json",
        },
      };
      // Only set a body when there is one: the bar's fetch would send `undefined` as text.
      if (body !== undefined) init.body = JSON.stringify(body);
      res = await fetch(NOTION_API + path, init);
    } catch (err) {
      throw fail("Offline", `fetch failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (res.ok) return (await res.json()) as Json;

    let code = "";
    let message = "";
    try {
      const e = (await res.json()) as Json;
      code = String(e.code ?? "");
      message = String(e.message ?? "");
    } catch {
      // A body that isn't JSON: the status says enough.
    }
    const detail = `HTTP ${res.status} ${code} ${message}`;
    if (res.status === 401) throw fail("Check token", detail);
    if (res.status === 404) throw fail("Share DB", detail);
    if (res.status === 429) throw fail("Busy, wait", detail);
    if (res.status === 400) throw fail("Check setup", detail);
    throw fail(`Notion ${res.status}`, detail);
  }

  /** Finds the properties named in the settings and checks their types. */
  private async loadSchema(): Promise<Schema> {
    const db = await this.call("GET", `/databases/${this.cfg.databaseId}`);
    const props = (db.properties ?? {}) as Record<string, Json>;
    let titleName = "";
    let titleId = "";
    for (const name in props) {
      if (props[name].type === "title") {
        titleName = name;
        titleId = props[name].id;
      }
    }
    const date = props[this.cfg.dateProp];
    const done = props[this.cfg.doneProp];
    const est = this.cfg.estimateProp ? props[this.cfg.estimateProp] : undefined;
    if (!date || date.type !== "date") throw fail("Date prop?", `no date property "${this.cfg.dateProp}"`);
    if (!done || (done.type !== "checkbox" && done.type !== "status" && done.type !== "select")) {
      throw fail("Done prop?", `no checkbox, status or select property "${this.cfg.doneProp}"`);
    }
    const ids = [titleId, date.id, done.id];
    if (est) ids.push(est.id);
    // The schema response can be large; keep only these few strings.
    return { titleName, doneType: done.type, hasEstimate: !!est, ids };
  }

  /** Today's time blocks, sorted. `from` and `to` are local midnights, Unix ms. */
  async today(from: number, to: number): Promise<Block[]> {
    if (!this.schema) this.schema = await this.loadSchema();
    const s = this.schema;

    // Ask only for the properties the app shows: Notion pages carry many more, and memory on the bar is small.
    const only = s.ids.map((id) => `filter_properties=${encodeURIComponent(decodeURIComponent(id))}`).join("&");
    const blocks: Block[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await this.call("POST", `/databases/${this.cfg.databaseId}/query?${only}`, {
        filter: {
          and: [
            { property: this.cfg.dateProp, date: { on_or_after: new Date(from).toISOString() } },
            { property: this.cfg.dateProp, date: { before: new Date(to).toISOString() } },
          ],
        },
        sorts: [{ property: this.cfg.dateProp, direction: "ascending" }],
        page_size: PAGE_SIZE,
        start_cursor: cursor,
      });
      for (const row of (res.results ?? []) as Json[]) {
        const b = this.toBlock(row, s);
        // Notion filters by date already; this also keeps out anything a time zone mix-up lets through.
        if (b && b.start >= from && b.start < to) blocks.push(b);
      }
      if (!res.has_more || !res.next_cursor) break;
      cursor = res.next_cursor;
    }
    return sortBlocks(blocks);
  }

  /** One task by its page id, e.g. one started before midnight; null if it isn't a timed task any more. */
  async task(pageId: string): Promise<Block | null> {
    if (!this.schema) this.schema = await this.loadSchema();
    const s = this.schema;
    const only = s.ids.map((id) => `filter_properties=${encodeURIComponent(decodeURIComponent(id))}`).join("&");
    const row = await this.call("GET", `/pages/${pageId}?${only}`);
    return row.archived || row.in_trash ? null : this.toBlock(row, s);
  }

  private toBlock(row: Json, s: Schema): Block | null {
    const p = (row.properties ?? {}) as Record<string, Json>;
    const title = toAscii(((p[s.titleName]?.title ?? []) as Json[]).map((t) => t.plain_text ?? "").join("")) || "Untitled";
    const date = p[this.cfg.dateProp]?.date;
    const done = this.readDone(p[this.cfg.doneProp]);
    const estimate = s.hasEstimate ? parseEstimate(readValue(p[this.cfg.estimateProp])) : null;
    return toBlock(String(row.id), title, done, date?.start, date?.end, estimate);
  }

  private readDone(prop: Json | undefined): boolean {
    if (!prop) return false;
    if (prop.type === "checkbox") return prop.checkbox === true;
    const name = prop.status?.name ?? prop.select?.name ?? "";
    return name === this.cfg.doneValue;
  }

  /** Whether undo works: a checkbox can be unticked, a status can't be put back without knowing what it was. */
  canUndo(): boolean {
    return this.schema?.doneType === "checkbox";
  }

  /**
   * Writes a task's times and/or done state in one request.
   * `times` sets the date property: a start, and an end or null for a start time only.
   * `done` false works for checkboxes only: a status or select can't be put back without knowing what it was.
   */
  async update(pageId: string, change: { times?: { start: number; end: number | null }; done?: boolean }): Promise<void> {
    if (!this.schema) this.schema = await this.loadSchema();
    const props: Json = {};
    if (change.times) {
      props[this.cfg.dateProp] = {
        date: {
          start: new Date(change.times.start).toISOString(),
          end: change.times.end === null ? null : new Date(change.times.end).toISOString(),
        },
      };
    }
    if (change.done !== undefined) {
      const type = this.schema.doneType;
      if (type === "checkbox") props[this.cfg.doneProp] = { checkbox: change.done };
      else if (!change.done) throw fail("Can't undo", "a status or select can't be reset from the bar");
      else if (type === "status") props[this.cfg.doneProp] = { status: { name: this.cfg.doneValue } };
      else props[this.cfg.doneProp] = { select: { name: this.cfg.doneValue } };
    }
    // The response is the whole page; read it and let it go.
    await this.call("PATCH", `/pages/${pageId}`, { properties: props });
  }
}

/** The plain value of a number, select, text or formula property. */
function readValue(prop: Json | undefined): unknown {
  if (!prop) return null;
  switch (prop.type) {
    case "number":
      return prop.number;
    case "select":
      return prop.select?.name ?? null;
    case "status":
      return prop.status?.name ?? null;
    case "rich_text":
      return ((prop.rich_text ?? []) as Json[]).map((t) => t.plain_text ?? "").join("");
    case "formula":
      return prop.formula?.string ?? prop.formula?.number ?? null;
    default:
      return null;
  }
}

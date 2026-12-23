// A stand-in for the Notion API, to try HyperFocus in BUSY Bar Emulator without a Notion account.
// See test/README.md. Token: ntn_test_token. Database: 0123456789abcdef0123456789abcdef.
import http from "node:http";
const PORT = Number(process.env.PORT || 8700);
const log = [];
const dbId = "0123456789abcdef0123456789abcdef";
const props = {
  Name: { id: "title", name: "Name", type: "title" },
  Date: { id: "Dt%3Aa", name: "Date", type: "date" },
  Done: { id: "Dn%3Ab", name: "Done", type: "checkbox" },
  Time: { id: "Tm%3Ac", name: "Time", type: "select" },
  Priority: { id: "Pr%3Ad", name: "Priority", type: "select" },
};
// Tasks are built relative to a "day" (YYYY-MM-DD, UTC offset -05:00 US Eastern in winter).
let tasks = [];
function setDay(day, off = "-05:00") {
  const t = (h, m) => `${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000${off}`;
  tasks = [
    { id: "p1", name: "\u{1F4E7} Clear the inbox", start: t(8, 0), end: t(8, 30), done: true, time: "⏱️ 30min" },
    { id: "p2", name: "Write the project outline", start: t(8, 30), end: t(10, 0), done: false, time: "⏱️ 2h" },
    { id: "p3", name: "Review notes with the team", start: t(10, 0), end: t(11, 0), done: false, time: "⏱️ 1h" },
    { id: "p4", name: "Lunch", start: t(12, 0), end: t(12, 30), done: false, time: "⏱️ 30min" },
    { id: "p5", name: "Build the slide deck", start: t(13, 0), end: null, done: false, time: "⏱️ 1h" },
    { id: "p6", name: "Expense report", start: t(15, 0), end: t(15, 30), done: false, time: "⏱️ 30min" },
    { id: "p7", name: "All-day: weekly review", start: day, end: null, done: false, time: "⏱️ 1h" },
  ];
}
setDay(process.env.DAY || "2026-12-04");
const page = (t) => ({
  object: "page", id: t.id, url: "https://www.notion.so/" + t.id,
  // A real page carries a lot more than this; padding keeps the mock's size honest.
  created_time: "2026-12-01T14:03:00.000Z", last_edited_time: "2026-12-04T13:59:00.000Z", archived: false, in_trash: false,
  is_locked: false, public_url: null, request_id: "8f2c7c1e-9a51-4d3b-9e0f-2b1f3c4d5e6f",
  parent: { type: "database_id", database_id: "01234567-89ab-cdef-0123-456789abcdef" },
  icon: null, cover: null, created_by: { object: "user", id: "u".repeat(36) }, last_edited_by: { object: "user", id: "u".repeat(36) },
  properties: {
    Name: { id: "title", type: "title", title: [{ type: "text", text: { content: t.name, link: null }, annotations: { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: "default" }, plain_text: t.name, href: null }] },
    Date: { id: "Dt%3Aa", type: "date", date: { start: t.start, end: t.end, time_zone: null } },
    Done: { id: "Dn%3Ab", type: "checkbox", checkbox: t.done },
    Time: { id: "Tm%3Ac", type: "select", select: { id: "x", name: t.time, color: "default" } },
  },
});
function body(req) { return new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); }); }
http.createServer(async (req, res) => {
  const b = await body(req);
  const entry = { method: req.method, url: req.url, auth: req.headers.authorization, ver: req.headers["notion-version"], body: b };
  log.push(entry); console.log(JSON.stringify(entry));
  const send = (code, obj) => { const s = JSON.stringify(obj); res.writeHead(code, { "content-type": "application/json" }); res.end(s); };
  if (req.url.startsWith("/_mock/day")) { setDay(new URL(req.url, "http://x").searchParams.get("d")); return send(200, { ok: true }); }
  if (req.url.startsWith("/_mock/many")) {
    const n = Number(new URL(req.url, "http://x").searchParams.get("n") || 25); const day = tasks[0].start.slice(0, 10);
    tasks = Array.from({ length: n }, (_, i) => { const m = 6 * 60 + i * 30; const f = (x) => `${day}T${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}:00.000-05:00`;
      return { id: "m" + i, name: `\u{1F4CC} [Career] Task number ${i} with a fairly long realistic name for testing`, start: f(m), end: f(m + 30), done: i % 3 === 0, time: "\u23F1\uFE0F 30min" }; });
    return send(200, { n: tasks.length });
  }
  if (req.url.startsWith("/_mock/state")) return send(200, tasks);
  if (req.url.startsWith("/_mock/fail")) { globalThis.failNext = Number(new URL(req.url, "http://x").searchParams.get("n") || 1); return send(200, {}); }
  if (globalThis.failNext > 0) { globalThis.failNext--; return send(503, { object: "error", status: 503, code: "service_unavailable", message: "mock outage" }); }
  if (req.headers.authorization !== "Bearer ntn_test_token") return send(401, { object: "error", status: 401, code: "unauthorized", message: "API token is invalid." });
  let m;
  if (req.method === "GET" && (m = req.url.match(/^\/v1\/databases\/([0-9a-f-]+)$/))) {
    if (m[1].replace(/-/g, "") !== dbId) return send(404, { object: "error", status: 404, code: "object_not_found", message: "Could not find database" });
    return send(200, { object: "database", id: dbId, title: [{ plain_text: "Tasks" }], properties: props });
  }
  if (req.method === "POST" && (m = req.url.match(/^\/v1\/databases\/([0-9a-f-]+)\/query/))) {
    const q = JSON.parse(b || "{}");
    const f = q.filter?.and || [];
    const lo = Date.parse(f.find((x) => x.date?.on_or_after)?.date.on_or_after);
    const hi = Date.parse(f.find((x) => x.date?.before)?.date.before);
    const rows = tasks.filter((t) => { const s = Date.parse(t.start.length === 10 ? t.start + "T00:00:00Z" : t.start); return s >= lo - 14 * 3600e3 && s < hi; })
      .sort((a, b) => a.start.localeCompare(b.start));
    const at = q.start_cursor ? Number(q.start_cursor) : 0; const size = q.page_size || 100;
    const slice = rows.slice(at, at + size); const more = at + size < rows.length;
    return send(200, { object: "list", results: slice.map(page), has_more: more, next_cursor: more ? String(at + size) : null, type: "page_or_database", page_or_database: {}, request_id: "x" });
  }
  if (req.method === "GET" && (m = req.url.match(/^\/v1\/pages\/([\w-]+)(\?|$)/))) {
    const t = tasks.find((x) => x.id === m[1]); if (!t) return send(404, { object: "error", status: 404, code: "object_not_found", message: "no page" });
    return send(200, page(t));
  }
  if (req.method === "PATCH" && (m = req.url.match(/^\/v1\/pages\/([\w-]+)$/))) {
    const t = tasks.find((x) => x.id === m[1]); if (!t) return send(404, { object: "error", status: 404, code: "object_not_found", message: "no page" });
    const p = JSON.parse(b).properties; if (p.Done) t.done = p.Done.checkbox;
    if (p.Date) { t.start = p.Date.date.start; t.end = p.Date.date.end; }
    console.log("PATCH", t.name, JSON.stringify(p));
    return send(200, page(t));
  }
  send(404, { object: "error", status: 404, code: "invalid_request_url", message: "Invalid request URL." });
}).listen(PORT, "127.0.0.1", () => console.log("mock on", PORT));

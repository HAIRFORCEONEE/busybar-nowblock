// Text helpers: the bar's fonts are bitmap ASCII, so task names and times are made to fit them.

/**
 * Printable ASCII only: emoji and other symbols are dropped, curly quotes and dashes become plain ones,
 * and runs of spaces collapse. "📧 Inbox zero – Teams" becomes "Inbox zero - Teams".
 */
export function toAscii(text: string, maxLength = 80): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 32 && c < 127) out += text.charAt(i);
    else if (c === 0x2018 || c === 0x2019) out += "'";
    else if (c === 0x201c || c === 0x201d) out += '"';
    else if (c === 0x2013 || c === 0x2014) out += "-";
    else if (c === 0x2026) out += "...";
    else if (c === 0x00a0 || c === 9 || c === 10) out += " ";
  }
  out = out.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  return out.length > maxLength ? out.slice(0, maxLength - 3) + "..." : out;
}

const pad2 = (n: number) => (n < 10 ? "0" : "") + n;

/** Clock time of a Unix ms moment in the bar's time zone: "2:30" / "14:30", or "2:30 PM" with `suffix`. */
export function clock(ms: number, hour12: boolean, suffix = false): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = pad2(d.getMinutes());
  if (!hour12) return `${pad2(h)}:${m}`;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return suffix ? `${h12}:${m} ${h < 12 ? "AM" : "PM"}` : `${h12}:${m}`;
}

/** "2:30-3:00" */
export function span(start: number, end: number, hour12: boolean): string {
  return `${clock(start, hour12)}-${clock(end, hour12)}`;
}

/** Seconds-based Unix timestamp as a string, as countdown elements want it. */
export function stamp(ms: number): string {
  return String(Math.floor(ms / 1000));
}

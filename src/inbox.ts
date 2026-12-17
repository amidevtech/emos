import { check, inbox as legacyInbox, stamp, uid, type Entry } from "./model";
import { bullet } from "./rapid-log";

type Span = {
  from: number;
  to: number;
  line: number;
  raw: string;
  text: string;
  section: string;
  legacy?: Entry;
};
export type IndexRow = { id: string; at: string; key: string; line: number };
export type InboxIndex = { path: string; rows: IndexRow[] };
export type SourceEntry = Entry & Span;
export async function digest(text: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

// Keep exact offsets into the original file. Never find a card by substring.
export function scanInbox(raw: string): Span[] {
  const lines = raw.split("\n");
  const spans: Span[] = [];
  let offset = 0,
    section = "",
    fence = "",
    comment = "",
    front = false;
  let block: { from: number; line: number; indent: number } | undefined;
  let to = 0,
    blank = false;
  function flush() {
    if (!block) return;
    const slice = raw.slice(block.from, to);
    const text = slice.replace(/\r\n/g, "\n").trim();
    const item = bullet.exec(text);
    if (text && (!item || item[4]?.trim()))
      spans.push({
        from: block.from,
        to,
        line: block.line,
        raw: slice,
        text,
        section,
      });
    block = undefined;
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.replace(/\r$/, "");
    const from = offset;
    offset += lines[i]!.length + 1;
    if (
      !i &&
      /^\uFEFF?---\s*$/.test(line) &&
      lines.slice(1).some((l) => /^(?:---|\.\.\.)\s*$/.test(l))
    ) {
      front = true;
      continue;
    }
    if (front) {
      if (/^(?:---|\.\.\.)\s*$/.test(line)) front = false;
      continue;
    }
    if (comment) {
      if (line.includes(comment)) comment = "";
      continue;
    }
    if (fence) {
      if (line.trim().startsWith(fence) && /^(\x60+|~+)$/.test(line.trim()))
        fence = "";
      continue;
    }
    const mark = /^\s*(\x60{3,}|~{3,})/.exec(line)?.[1];
    if (mark) {
      flush();
      fence = mark;
      continue;
    }
    if (/^<!-- emos:entry /.test(line)) {
      flush();
      const first = i;
      while (
        i + 1 < lines.length &&
        !/^<!-- emos:end -->\r?$/.test(lines[i]!)
      ) {
        i++;
        offset += lines[i]!.length + 1;
      }
      const end = offset - 1 - (lines[i]!.endsWith("\r") ? 1 : 0);
      const slice = raw.slice(from, end);
      const legacy = legacyInbox(slice).items[0];
      check(
        legacy && legacy.raw === slice,
        "Check the legacy inbox markers near line " + (first + 1),
      );
      spans.push({
        from,
        to: end,
        line: first,
        raw: slice,
        text: legacy.text,
        section,
        legacy,
      });
      continue;
    }
    if (/^\s*(?:<!--|%%)/.test(line)) {
      flush();
      const start = line.trimStart();
      const end = start.startsWith("%%") ? "%%" : "-->";
      if (!start.slice(2).includes(end)) comment = end;
      continue;
    }
    const heading = /^ {0,3}#{1,6}(?:[ \t]+(.*)|$)/.exec(line);
    if (heading) {
      flush();
      section = (heading[1] ?? "").replace(/\s+#+\s*$/, "").trim();
      if (section === "Inbox Brain Dump") section = "";
      continue;
    }
    if (!line.trim()) {
      blank = true;
      continue;
    }
    if (/^ {0,3}(?:-{3,}|_{3,}|\*{3,})\s*$/.test(line)) {
      flush();
      continue;
    }
    const m = bullet.exec(line);
    const indent = (m?.[1] ?? "").replace(/\t/g, "    ").length;
    if (
      block &&
      ((m && indent <= block.indent) ||
        (blank && (!m || indent <= block.indent)))
    )
      flush();
    blank = false;
    if (!block) block = { from, line: i, indent };
    to = from + line.length;
  }
  flush();
  return spans;
}
export function cleanLegacy(raw: string, spans: Span[]) {
  let output = raw;
  const newline = raw.includes("\r\n") ? "\r\n" : "\n";
  for (const span of [...spans].reverse()) {
    if (!span.legacy) continue;
    const body = span.legacy.text.replace(/\r?\n/g, newline);
    check(
      !/^<!-- emos:/m.test(body),
      "Review literal EMOS comments before converting",
    );
    output = output.slice(0, span.from) + body + output.slice(span.to);
  }
  // Old releases left blank lines after removing individual cards.
  if (spans.length && spans.every((x) => x.legacy))
    output = output.replace(
      /^(# Inbox Brain Dump)(?:\r?\n){3,}/,
      "$1" + newline + newline,
    );
  return output;
}

export async function indexInbox(
  raw: string,
  previous: IndexRow[],
  at = stamp(),
) {
  const spans = scanInbox(raw);
  const keys = await Promise.all(
    spans.map((x) => digest(x.text.replace(/\r\n/g, "\n").trim())),
  );
  const candidates = new Map<string, IndexRow[]>();
  const reserved = new Set(spans.map((x) => x.legacy?.id).filter(Boolean));
  const used = new Set<string>();
  for (const old of previous) {
    if (reserved.has(old.id)) continue;
    const queue = candidates.get(old.key) ?? [];
    queue.push(old);
    candidates.set(old.key, queue);
  }
  // Match moved lines first, then edits at the same position. Identical
  // bullets consume different IDs, in document order.
  const matched = spans.map((span, i) => {
    const old = span.legacy ?? candidates.get(keys[i]!)?.shift();
    if (old) {
      check(!used.has(old.id), "Duplicate inbox ID");
      used.add(old.id);
    }
    return old;
  });
  const items: SourceEntry[] = [];
  const rows: IndexRow[] = [];
  for (const [i, span] of spans.entries()) {
    const old =
      matched[i] ??
      (spans.length === previous.length &&
      previous[i]?.line === span.line &&
      !used.has(previous[i].id)
        ? previous[i]
        : undefined);
    const row = {
      key: keys[i]!,
      line: span.line,
      id: old?.id ?? uid(),
      at: old?.at ?? at,
    };
    used.add(row.id);
    rows.push(row);
    items.push({ ...span, id: row.id, at: row.at });
  }
  return { items, rows };
}
export function withoutEntry(raw: string, e: Entry) {
  const from = e.from,
    to = e.to;
  check(
    from !== undefined && to !== undefined && raw.slice(from, to) === e.raw,
    "Inbox changed. Review the entry again.",
  );
  const end = to + (raw.startsWith("\r\n", to) ? 2 : raw[to] === "\n" ? 1 : 0);
  return raw.slice(0, from) + raw.slice(end);
}

import { readTaskMetadata, taskMetadataLines } from "./task-metadata";
import type { Detail } from "./planning";
import type { LogTask } from "./rapid-log";
export const groups = ["Do first", "Schedule", "Delegate", "Don't do"];
export const lanes = [
  "todo",
  "delegated",
  "calendar",
  "doing",
  "pending",
  "done",
];
const labels = ["TODO", "Delegated", "Calendar", "Doing", "Pending", "Done"];
// Built-in IDs match the original Markdown tag indices, independent of display order.
export type Lane = number | string;
export type Column = { id: Lane; name: string };
export const todo = { id: 0, name: labels[0]! };
export const done = { id: 5, name: labels[5]! };
export const defaultColumns: Column[] = labels.slice(1, 5).map((name, i) => ({
  id: i + 1,
  name,
}));
const customLane = /^column-[a-f0-9]{32}$/;
export function isMiddleLane(id: Lane) {
  return typeof id === "string"
    ? customLane.test(id)
    : Number.isInteger(id) && id > 0 && id < done.id;
}
export const uid = () => crypto.randomUUID() as string;
export function check(
  value: unknown,
  msg = "Invalid EMOS data",
): asserts value {
  if (!value) throw new Error(msg);
}
const pad = (n: number) => String(Math.abs(n)).padStart(2, "0");
export function stamp(d = new Date()) {
  const z = -d.getTimezoneOffset();
  return (
    d.getFullYear() +
    "-" +
    pad(d.getMonth() + 1) +
    "-" +
    pad(d.getDate()) +
    "T" +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes()) +
    ":" +
    pad(d.getSeconds()) +
    (z < 0 ? "-" : "+") +
    pad(Math.trunc(z / 60)) +
    ":" +
    pad(z % 60)
  );
}
export function week(at: string) {
  const d = new Date(at.slice(0, 10) + "T00:00:00Z");
  check(Number.isFinite(d.getTime()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear();
  return (
    y +
    "-W" +
    pad(1 + Math.floor((d.getTime() - Date.UTC(y, 0, 1)) / 604800000))
  );
}
export type Entry = {
  from?: number;
  to?: number;
  line?: number;
  section?: string;
  id: string;
  at: string;
  text: string;
  raw: string;
};
export function entry(text: string, id = uid(), at = stamp()) {
  check(text.trim(), "Enter some text");
  return (
    "<!-- emos:entry v=1 id=" +
    id +
    " at=" +
    at +
    " -->\n" +
    text.trim().replace(/^(?=\\*<!-- emos:)/gm, "\\") +
    "\n<!-- emos:end -->"
  );
}
export function inbox(raw: string) {
  const items: Entry[] = [];
  const rest = raw
    .replace(
      /^<!-- emos:entry v=1 id=([\w-]+) at=([0-9T:+.-]+) -->\r?\n([\s\S]*?)\r?\n<!-- emos:end -->\r?$/gm,
      (block: string, id: string, at: string, body: string) => {
        check(
          !items.some((x) => x.id === id) &&
            !/^<!-- emos:/m.test(body) &&
            Number.isFinite(Date.parse(at)),
          "Invalid inbox entry or duplicate ID",
        );
        items.push({
          id,
          at,
          text: body.replace(/^\\(?=\\*<!-- emos:)/gm, ""),
          raw: block,
        });
        return "";
      },
    )
    .replace(/^<!-- emos:pending [A-Za-z0-9+/=]+ -->\r?$/gm, "")
    .replace(/^# Inbox Brain Dump\r?$/m, "")
    .trim();
  check(!/^<!-- emos:/m.test(rest), "Invalid inbox marker");
  return { items, rest };
}
export const start = "<!-- emos:tasks v=1 -->",
  end = "<!-- emos:tasks-end -->";
export type Task = {
  id: string;
  title: string;
  lane: Lane;
  done: boolean;
  line: number;
  detail?: Detail;
};
export type Project = {
  single?: boolean;
  completed?: string;
  id: string;
  path: string;
  raw: string;
  title: string;
  note: string;
  q: number;
  rank: number;
  created?: string;
  area?: string;
  closed: boolean;
  tasks: Task[];
  first: number;
  last: number;
};
export function taskLine(
  title: string,
  id = uid(),
  lane: Lane = 0,
  done = false,
) {
  check(
    title.trim() && !/[\r\n]/.test(title) && (lane === 0 || isMiddleLane(lane)),
    "Invalid task text or status",
  );
  return (
    "- [" +
    (done ? "x" : " ") +
    "] " +
    title.trim() +
    " #emos/" +
    (typeof lane === "string" ? lane : lanes[lane]) +
    " ^emos-" +
    id
  );
}
export function createProject(
  e: Entry,
  title: string,
  note: string,
  q: number,
  rank: number,
  tasks: (string | (LogTask & { lane?: Lane; detail?: Detail }))[],
) {
  check(title.trim() && !/[\r\n]/.test(title), "Enter a title");
  return [
    "---",
    "emos_schema: 2",
    'emos_id: "' + e.id + '"',
    'emos_created: "' + e.at + '"',
    "emos_state: active",
    "emos_quadrant: q" + (q + 1),
    "emos_rank: " + rank,
    "---",
    "",
    "# " + title.trim(),
    "",
    "## Notes",
    "",
    note,
    "",
    "## Tasks",
    "",
    ...tasks.flatMap((t) =>
      typeof t === "string" ? [taskLine(t)] : [
        taskLine(t.title, uid(), t.lane, t.done),
        ...taskMetadataLines(t.detail),
      ],
    ),
    "",
  ].join("\n");
}
export function visible(lines: string[]) {
  let fence = "";
  return lines.map((l) => {
    const mark = /^ {0,3}(\x60{3,}|~{3,})/.exec(l)?.[1];
    if (fence) {
      if (mark && mark.startsWith(fence) && l.trim() === mark) fence = "";
      return "";
    }
    if (mark) {
      fence = mark;
      return "";
    }
    return l;
  });
}
export function parse(
  path: string,
  raw: string,
  yaml: (s: string) => Record<string, unknown>,
): Project {
  const head = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw);
  check(head, "Missing YAML frontmatter");
  const f = yaml(head[1]!);
  check(
    typeof f.emos_schema === "number" && [1, 2].includes(f.emos_schema),
    "Unsupported project schema. Open the file in read-only mode or update EMOS.",
  );
  const id = f.emos_id,
    q = Number(String(f.emos_quadrant).slice(1)) - 1,
    rank = f.emos_rank;
  check(
    typeof id === "string" &&
      /^[\w-]+$/.test(id) &&
      (f.emos_area == null ||
        (typeof f.emos_area === "string" && /^(?:[\w-]+|\[\[[^\]\r\n]+\]\])$/.test(f.emos_area))) &&
      (f.emos_schema === 1 || f.emos_schema === 2) &&
      /^q[1-4]$/.test(String(f.emos_quadrant)) &&
      typeof rank === "number" &&
      Number.isSafeInteger(rank) &&
      ["active", "done"].includes(String(f.emos_state)),
    "Invalid EMOS properties",
  );
  const lines = visible(raw.split(/\r?\n/));
  const { first, last } = projectTasks(lines);
  const h = lines.findIndex(
    (l, i) =>
      i < first && l.startsWith("# ") && i >= head[0].split("\n").length - 1,
  );
  check(h >= 0, "Missing level-one heading");
  const note = raw
    .split(/\r?\n/)
    .slice(h + 1, first)
    .join("\n")
    .trim()
    .replace(/^## (?:Notes|Notatka)\s*/, "")
    .replace(/## (?:Tasks|Zadania)$/, "")
    .trim();
  const tasks: Task[] = [];
  for (let i = first + 1; i < last; i++) {
    const l = lines[i]!;
    if (!/^[-*+] \[/.test(l)) continue;
    const m = /^[-*+] \[([ xX])\] (.+?)(?: #emos\/([\w-]+) \^emos-([\w-]+))?$/.exec(
      l,
    );
    check(m, "Unsupported task at line " + (i + 1));
    const tag = m[3] ?? "todo";
    const lane = customLane.test(tag) ? tag : lanes.indexOf(tag);
    check(
      (lane === 0 || isMiddleLane(lane)) &&
        !/(?:^|\s)(#emos\/|\^emos-)/.test(m[2]!) &&
        (!m[4] || !tasks.some((t) => t.id === m[4])),
      "Check the status or ID at line " + (i + 1),
    );
    const metadata = readTaskMetadata(lines, i + 1);
    tasks.push({
      detail: metadata.detail,
      title: m[2]!,
      id: m[4] ?? "",
      lane,
      done: m[1] !== " ",
      line: i,
    });
    i = metadata.end - 1;
  }
  return {
    id,
    path,
    raw,
    q,
    rank,
    title: lines[h]!.slice(2),
    created:
      typeof f.emos_created === "string"
        ? f.emos_created.slice(0, 10)
        : undefined,
    area: typeof f.emos_area === "string" ? f.emos_area : "",
    closed: f.emos_state === "done",
    first,
    last,
    tasks,
    note,
  };
}
export function linesOf(raw: string, fn: (lines: string[]) => void) {
  const lines = raw.split(/\r?\n/);
  fn(lines);
  return lines.join(raw.includes("\r\n") ? "\r\n" : "\n");
}
export function fields(raw: string, changes: Record<string, string | null>) {
  return linesOf(raw, (lines) => {
    for (const [key, val] of Object.entries(changes)) {
      const stop = lines.indexOf("---", 1);
      const i = lines.findIndex((l, n) => n < stop && l.startsWith(key + ":"));
      check(
        stop > 0 &&
          (i > 0 ||
            key === "emos_closed" ||
            key === "emos_area" ||
            key === "emos_area_link"),
        "Check the YAML properties",
      );
      if (i < 0) {
        if (val !== null) lines.splice(stop, 0, key + ": " + val);
      } else if (val === null) lines.splice(i, 1);
      else {
        const match =
          /^([\w_]+:\s*)(?:"[^"]*"|'[^']*'|[^\s#]+)(\s*(?:#.*)?)$/.exec(
            lines[i]!,
          );
        check(match, "Unsupported YAML syntax");
        lines[i] = match[1]! + val + match[2]!;
      }
    }
  });
}
const weeklyHeading = "## Inbox Brain Dump";
const dayHeading = /^### (\d{4}-\d\d-\d\d)\s*$/;

export function weeklyBullet(text: string) {
  const lines = text
    .replace(/^(?:[ \t]*\r?\n)+|(?:\r?\n[ \t]*)+$/g, "")
    .split(/\r?\n/);
  check(lines[0]?.trim(), "Empty weekly entry");
  if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[0]!)) return lines.join("\n");
  return lines
    .map((line, i) => (i === 0 ? "- " + line : line ? "  " + line : ""))
    .join("\n");
}

function insertDay(lines: string[], date: string, bullet: string) {
  const view = visible(lines);
  let section = view.indexOf(weeklyHeading);
  if (section < 0) {
    while (lines.length && !lines[lines.length - 1]?.trim()) lines.pop();
    if (lines.length) lines.push("");
    section = lines.length;
    lines.push(weeklyHeading, "");
  }
  let at = section + 1;
  let found = false;
  for (; at < lines.length; at++) {
    const line = view[at] ?? "";
    if (/^#{1,2}\s/.test(line)) break;
    if (!/^###\s/.test(line)) continue;
    const day = dayHeading.exec(line)?.[1];
    if (found || (day && day > date)) break;
    found = day === date;
  }
  while (at > section + 1 && !lines[at - 1]!.trim()) at--;
  const block = found ? [] : ["", "### " + date, ""];
  block.push(...bullet.split("\n"));
  if (at === lines.length || lines[at]!.trim()) block.push("");
  lines.splice(at, 0, ...block);
}

export function migrateWeekly(raw: string) {
  return linesOf(raw, (lines) => {
    const view = visible(lines);
    const start = "<!-- emos:weekly -->",
      end = "<!-- emos:weekly-end -->";
    const first = view.indexOf(start),
      last = view.indexOf(end);
    if (first < 0 && last < 0) return;
    check(
      first >= 0 &&
        last > first &&
        view.lastIndexOf(start) === first &&
        view.lastIndexOf(end) === last,
      "Invalid weekly note section",
    );
    const entries: { date: string; body: string[] }[] = [];
    for (let i = first + 1; i < last; i++) {
      const match =
        /^\*\*(\d{4}-\d\d-\d\d) · \d\d:\d\d\*\* \^emos-[\w-]+\s*$/.exec(
          view[i]!,
        );
      if (match) entries.push({ date: match[1]!, body: [] });
      else if (entries.length)
        entries[entries.length - 1]!.body.push(lines[i]!);
      else check(!lines[i]!.trim(), "Unexpected weekly note content");
    }
    const removeGap = lines[first - 1] === "" && lines[last + 1] === "";
    lines.splice(first, last - first + 1 + Number(removeGap));
    for (const entry of entries)
      insertDay(lines, entry.date, weeklyBullet(entry.body.join("\n")));
  });
}

export function weekly(raw: string, e: Entry) {
  check(
    !e.text.includes("<!-- emos:weekly") && !raw.includes("^emos-" + e.id),
    "Weekly entry conflict",
  );
  return linesOf(migrateWeekly(raw || "# " + week(e.at) + "\n"), (lines) => {
    insertDay(lines, e.at.slice(0, 10), weeklyBullet(e.text));
  });
}
export const order = (a: Project, b: Project) =>
  a.q - b.q || a.rank - b.rank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
export function position(list: Project[], at: number) {
  const l = list[at - 1]?.rank,
    r = list[at]?.rank;
  const n =
    l === undefined
      ? r === undefined
        ? 1024
        : r - 1024
      : r === undefined
        ? l + 1024
        : Math.floor(l / 2 + r / 2);
  return Number.isSafeInteger(n) &&
    (l === undefined || l < n) &&
    (r === undefined || n < r)
    ? n
    : null;
}
export const complete = (p: Project) =>
  p.tasks.length > 0 && p.tasks.every((t) => t.done);
export function justFinished(old: Project, p: Project) {
  return (
    !old.closed &&
    !p.closed &&
    complete(p) &&
    old.tasks.some(
      (t) =>
        !t.done &&
        p.tasks.some((x) => (t.id ? x.id === t.id : x.title === t.title)),
    )
  );
}
function projectTasks(view: string[]) {
  const headings = view.flatMap((line, index) =>
    /^## (Tasks|Zadania)[ \t]*$/.test(line) ? [index] : [],
  );
  check(headings.length <= 1, "Expected one ## Tasks section");
  if (headings.length) {
    const first = headings[0]!;
    const next = view.findIndex((line, index) => index > first && /^#{1,2}[ \t]/.test(line));
    return { first, last: next < 0 ? view.length : next };
  }
  const first = view.indexOf(start), last = view.indexOf(end);
  check(first > 0 && last > first && first === view.lastIndexOf(start) &&
    last === view.lastIndexOf(end), "Missing ## Tasks section");
  return { first, last };
}

export function removeProjectTaskMarkers(raw: string) {
  return linesOf(raw, (lines) => {
    const view = visible(lines);
    const { first, last } = projectTasks(view);
    if (view[first] === start) return;
    for (let i = last - 1; i > first; i--)
      if (view[i] === start || view[i] === end) lines.splice(i, 1);
  });
}

export function noteRange(lines: string[]) {
  const view = visible(lines);
  const headings = view.flatMap((l, i) =>
    /^## (Notes|Notatka)\s*$/.test(l) ? [i] : [],
  );
  check(
    headings.length === 1,
    "Check project file: expected one ## Notes or ## Notatka before Tasks",
  );
  const first = headings[0]!;
  let last = first + 1;
  while (
    last < lines.length &&
    !/^#{1,2}\s/.test(view[last]!) &&
    view[last] !== start
  )
    last++;
  const tasks = projectTasks(view);
  check(
    first < tasks.first && last <= tasks.first,
    "Check Notes and Tasks order",
  );
  return { first, last };
}
export function projectNote(raw: string, date: string, text: string) {
  return linesOf(raw, (lines) => {
    const { first, last } = noteRange(lines);
    const part = lines.slice(first, last);
    check(
      visible(part).filter((x) => x.trim() === "### " + date).length < 2,
      "Duplicate date in Notes",
    );
    part[0] = weeklyHeading;
    insertDay(part, date, weeklyBullet(text));
    lines.splice(first + 1, last - first - 1, ...part.slice(1));
  });
}

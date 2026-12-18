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
};
export type Project = {
  id: string;
  path: string;
  raw: string;
  title: string;
  note: string;
  q: number;
  rank: number;
  created?: string;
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
  tasks: (string | LogTask)[],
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
    start,
    ...tasks.map((t) =>
      typeof t === "string" ? taskLine(t) : taskLine(t.title, uid(), 0, t.done),
    ),
    end,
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
      (f.emos_schema === 1 || f.emos_schema === 2) &&
      /^q[1-4]$/.test(String(f.emos_quadrant)) &&
      typeof rank === "number" &&
      Number.isSafeInteger(rank) &&
      ["active", "done"].includes(String(f.emos_state)),
    "Invalid EMOS properties",
  );
  const lines = visible(raw.split(/\r?\n/));
  const first = lines.indexOf(start),
    last = lines.indexOf(end);
  check(
    first > 0 &&
      last > first &&
      first === lines.lastIndexOf(start) &&
      last === lines.lastIndexOf(end),
    "Check the task section markers",
  );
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
    if (!l.trim()) continue;
    const m = /^- \[([ xX])\] (.+?)(?: #emos\/([\w-]+) \^emos-([\w-]+))?$/.exec(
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
    tasks.push({
      title: m[2]!,
      id: m[4] ?? "",
      lane,
      done: m[1] !== " ",
      line: i,
    });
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
        stop > 0 && (i > 0 || key === "emos_closed"),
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
export function weekly(raw: string, e: Entry) {
  const a = "<!-- emos:weekly -->",
    b = "<!-- emos:weekly-end -->";
  return linesOf(raw || "# " + week(e.at) + "\n", (lines) => {
    const v = visible(lines),
      i = v.indexOf(a),
      j = v.indexOf(b);
    const chunk = [
      "**" +
        e.at.slice(0, 10) +
        " · " +
        e.at.slice(11, 16) +
        "** ^emos-" +
        e.id,
      "",
      ...e.text.split(/\r?\n/),
      "",
    ];
    check(
      !e.text.includes("<!-- emos:weekly") && !raw.includes("^emos-" + e.id),
      "Weekly entry conflict",
    );
    if (i < 0 && j < 0)
      lines.push(
        "",
        ...(v.filter((x) => x.startsWith("## ")).pop() === "## Inbox Brain Dump"
          ? []
          : ["## Inbox Brain Dump", ""]),
        a,
        ...chunk,
        b,
        "",
      );
    else {
      check(
        i >= 0 && j > i && v.lastIndexOf(a) === i && v.lastIndexOf(b) === j,
        "Invalid weekly note section",
      );
      lines.splice(j, 0, ...chunk);
    }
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

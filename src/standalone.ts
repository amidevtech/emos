import { readTaskMetadata, taskMetadataLines } from "./task-metadata";
import type { Detail } from "./planning";
import { check, taskLine, lanes, isMiddleLane, type Project } from "./model";

export const emptyTasks = "# Tasks\n\n## Active\n\n## Completed\n";
type Metadata = {
  id: string;
  q: number;
  rank?: number;
  area: string;
  at: string;
  completed?: string;
};
const headerPattern = /^<!-- emos:single (.+) -->$/;
function header(meta: Metadata) {
  return "<!-- emos:single " + JSON.stringify(meta) + " -->";
}
export function setSingleOrder(line: string, q: number, rank: number) {
  const match = headerPattern.exec(line);
  check(match, "Missing standalone task metadata");
  return header({ ...(JSON.parse(match[1]!) as Metadata), q, rank });
}
export function clearSingleArea(line: string) {
  const match = headerPattern.exec(line);
  check(match, "Missing standalone task metadata");
  return header({ ...(JSON.parse(match[1]!) as Metadata), area: "" });
}
// Preserve the previous line-based order before inserting or removing blocks.
function blockLines(raw: string) {
  return raw.split(/\r?\n/).map((line, index) => {
    const match = headerPattern.exec(line);
    if (!match) return line;
    const meta = JSON.parse(match[1]!) as Metadata;
    return meta.rank === undefined ? header({ ...meta, rank: index }) : line;
  });
}
export function taskBlock(meta: Metadata, row: string, note: string, detail?: Detail) {
  return [
    header(meta),
    meta.completed
      ? row.replace(" #emos/", " ✅ " + meta.completed + " #emos/")
      : row,
    ...taskMetadataLines(detail),
    ...(note ? note.split(/\r?\n/).map((line) => "  " + line) : []),
  ].join("\n");
}
export function insertBlock(raw: string, block: string, completed: boolean) {
  const section = completed ? "## Completed" : "## Active";
  const lines = blockLines(raw);
  const index = lines.indexOf(section);
  check(
    index >= 0 && lines.lastIndexOf(section) === index,
    "Missing or duplicate " + section,
  );
  lines.splice(index + 1, 0, "", block);
  return lines.join("\n");
}
export function readSingles(path: string, raw: string): Project[] {
  const lines = raw.split(/\r?\n/),
    items: Project[] = [];
  for (let first = 0; first < lines.length; first++) {
    if (!lines[first]!.startsWith("<!-- emos:single ")) continue;
    const header = headerPattern.exec(lines[first]!);
    check(header, "Invalid task metadata");
    const meta = JSON.parse(header[1]!) as Metadata;
    const line = first + 1;
    const m = /^- \[([ xX])\] (.+) #emos\/([\w-]+) \^emos-([\w-]+)$/.exec(
      lines[line] ?? "",
    );
    check(
      m &&
        /^[\w-]+$/.test(meta.id) &&
        (meta.rank === undefined || Number.isSafeInteger(meta.rank)) &&
        Number.isInteger(meta.q) &&
        meta.q >= 0 &&
        meta.q < 4,
      "Invalid standalone task",
    );
    const n = lanes.indexOf(m[3]!);
    const lane = n < 0 ? m[3]! : n;
    check(lane === 0 || isMiddleLane(lane), "Invalid task status");
    const metadata = readTaskMetadata(lines, line + 1);
    let last = metadata.end;
    while (lines[last]?.startsWith("  ")) last++;
    const task = {
      id: m[4]!,
      detail: metadata.detail,
      title: m[2]!.replace(/ ✅ \d{4}-\d{2}-\d{2}$/, ""),
      done: m[1] !== " ",
      line,
      lane,
    };
    items.push({
      id: meta.id,
      path,
      raw,
      title: task.title,
      q: meta.q,
      area: meta.area,
      created: meta.at,
      completed: meta.completed,
      single: true,
      closed: task.done,
      rank: meta.rank ?? first,
      first,
      last,
      tasks: [task],
      note: lines
        .slice(metadata.end, last)
        .map((l) => l.slice(2))
        .join("\n"),
    });
    first = last - 1;
  }
  return items;
}
export function stripBlock(p: Project) {
  const lines = blockLines(p.raw);
  const start =
    p.first > 0 && lines[p.first - 1] === "" ? p.first - 1 : p.first;
  lines.splice(start, p.last - start);
  return lines.join("\n");
}
export function renderSingle(p: Project, completed = p.completed) {
  const t = p.tasks[0]!;
  return taskBlock(
    {
      id: p.id,
      q: p.q,
      rank: p.rank,
      area: p.area || "",
      at: p.created!,
      completed,
    },
    taskLine(t.title, t.id, t.lane, t.done),
    p.note,
    t.detail,
  );
}

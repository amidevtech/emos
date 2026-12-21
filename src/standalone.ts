import { check, taskLine, lanes, isMiddleLane, type Project } from "./model";

export const emptyTasks = "# Tasks\n\n## Active\n\n## Completed\n";
type Metadata = {
  id: string;
  q: number;
  area: string;
  at: string;
  completed?: string;
};
export function taskBlock(meta: Metadata, row: string, note: string) {
  return [
    "<!-- emos:single " + JSON.stringify(meta) + " -->",
    meta.completed
      ? row.replace(" #emos/", " ✅ " + meta.completed + " #emos/")
      : row,
    ...(note ? note.split(/\r?\n/).map((line) => "  " + line) : []),
  ].join("\n");
}
export function insertBlock(raw: string, block: string, completed: boolean) {
  const section = completed ? "## Completed" : "## Active";
  const lines = raw.split(/\r?\n/);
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
    const header = /^<!-- emos:single (.+) -->$/.exec(lines[first]!);
    check(header, "Invalid task metadata");
    const meta = JSON.parse(header[1]!) as Metadata;
    const line = first + 1;
    const m = /^- \[([ xX])\] (.+) #emos\/([\w-]+) \^emos-([\w-]+)$/.exec(
      lines[line] ?? "",
    );
    check(
      m &&
        /^[\w-]+$/.test(meta.id) &&
        Number.isInteger(meta.q) &&
        meta.q >= 0 &&
        meta.q < 4,
      "Invalid standalone task",
    );
    const n = lanes.indexOf(m[3]!);
    const lane = n < 0 ? m[3]! : n;
    check(lane === 0 || isMiddleLane(lane), "Invalid task status");
    let last = line + 1;
    while (lines[last]?.startsWith("  ")) last++;
    const task = {
      id: m[4]!,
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
      rank: first,
      first,
      last,
      tasks: [task],
      note: lines
        .slice(line + 1, last)
        .map((l) => l.slice(2))
        .join("\n"),
    });
    first = last - 1;
  }
  return items;
}
export function stripBlock(p: Project) {
  const lines = p.raw.split(/\r?\n/);
  const start =
    p.first > 0 && lines[p.first - 1] === "" ? p.first - 1 : p.first;
  lines.splice(start, p.last - start);
  return lines.join("\n");
}
export function renderSingle(p: Project, completed = p.completed) {
  const t = p.tasks[0]!;
  return taskBlock(
    { id: p.id, q: p.q, area: p.area || "", at: p.created!, completed },
    taskLine(t.title, t.id, t.lane, t.done),
    p.note,
  );
}

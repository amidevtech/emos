import type { Detail } from "./planning";
import { linesOf, type Project, type Task } from "./model";

const labels = {
  area: "Area",
  owner: "Owner",
  reason: "Waiting for",
  since: "Since",
  follow: "Follow up",
  contacts: "Contacts",
  booking: "Reservation",
  start: "Start",
  end: "End",
  url: "Event",
} as const;

export function readTaskMetadata(lines: string[], start: number) {
  const values: Record<string, unknown> = {};
  let end = start;
  for (; end < lines.length; end++) {
    const match = /^ {2,}- ([^:]+): (.*)$/.exec(lines[end]!);
    const key =
      match &&
      Object.entries(labels).find(([, label]) => label === (match[1] === "Area ID" ? "Area" : match[1]))?.[0];
    if (!match || !key) break;
    const value = match[2]!;
    if (key === "area" && value === "Unassigned") values[key] = null;
    else if (key === "contacts") values[key] = value.split(/,\s*/);
    else if (value.startsWith('"')) {
      try {
        const decoded: unknown = JSON.parse(value);
        values[key] = typeof decoded === "string" ? decoded : value;
      } catch {
        values[key] = value;
      }
    } else values[key] = value;
  }
  return { detail: end > start ? (values as Detail) : undefined, end };
}

export function taskMetadataLines(detail: Detail | undefined) {
  if (!detail) return [];
  return (Object.keys(labels) as (keyof Detail)[]).flatMap((key) => {
    const value = detail[key];
    if (value === null) return ["  - Area: Unassigned"];
    if (value === "" && (key === "owner" || key === "reason" || key === "follow"))
      return ["  - " + labels[key] + ': ""'];
    if (!value?.length) return [];
    const text = Array.isArray(value) ? value.join(", ") : value;
    const encoded =
      /[\r\n]/.test(text) || text.startsWith('"') ? JSON.stringify(text) : text;
    return ["  - " + labels[key] + ": " + encoded];
  });
}

export function writeTaskMetadata(p: Project, t: Task, detail: Detail) {
  return linesOf(p.raw, (lines) => {
    const start = t.line + 1;
    const { end } = readTaskMetadata(lines, start);
    lines.splice(start, end - start, ...taskMetadataLines(detail));
  });
}

import { check, visible } from "./model";
import {
  validDay,
  type Item,
  type Plan,
  type Planning,
  type Result,
} from "./planning";

const planned = "Planned tasks";
const history = "Planning history";
const changes = "Schedule changes";
const review = "Weekly review";
const events = "Task history";
const itemColumns = [
  "Task ID",
  "Project ID",
  "Title",
  "Area ID",
  "Selected at",
  "Big rock",
];
const resultColumns = [
  "At",
  "Status",
  "Title",
  "Area",
  "Priority",
  "Planned week",
  "Event ID",
  "Task ID",
  "Project ID",
  "Area ID",
  "Big rock",
];

function sections(raw: string) {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const parts = [{ name: "", lines: [] as string[] }];
  const headings = visible(lines);
  for (const [index, line] of lines.entries()) {
    const heading = /^## (.+)$/.exec(headings[index]!);
    if (heading) parts.push({ name: heading[1]!, lines: [line] });
    else parts.at(-1)!.lines.push(line);
  }
  return parts;
}

function section(raw: string, name: string) {
  const matches = sections(raw).filter((part) => part.name === name);
  check(matches.length <= 1, "Duplicate section: " + name);
  return matches[0]?.lines.slice(1);
}

function cell(value: string) {
  return value
    .replace(/[&|<>\r\n\\]/g, (c) => "&#" + c.charCodeAt(0) + ";")
    .replace(/^ +| +$/g, (spaces) => "&#32;".repeat(spaces.length));
}

function table(columns: string[], rows: string[][]) {
  const row = (cells: string[]) => "| " + cells.map(cell).join(" | ") + " |";
  return [row(columns), row(columns.map(() => "---")), ...rows.map(row)].join(
    "\n",
  );
}

function rows(raw: string, name: string, columns: string[]) {
  const lines = section(raw, name)?.filter((line) => line.trim());
  if (!lines) return [];
  const [header, separator] = table(columns, []).split("\n");
  check(
    lines[0] === header && lines[1] === separator,
    "Invalid table in " + name,
  );
  return lines.slice(2).map((line) => {
    const fields = line.split("|");
    check(
      fields.length === columns.length + 2 && !fields[0] && !fields.at(-1),
      "Invalid row in " + name,
    );
    return fields
      .slice(1, -1)
      .map((v) =>
        v
          .trim()
          .replace(/&#(10|13|32|38|60|62|92|124);/g, (_, n: string) =>
            String.fromCharCode(Number(n)),
          ),
      );
  });
}

function flag(value: boolean | undefined) {
  return value === undefined ? "" : value ? "Yes" : "No";
}

function readFlag(value: string) {
  check(
    value === "" || value === "Yes" || value === "No",
    "Expected Yes or No",
  );
  return value === "" ? undefined : value === "Yes";
}

function itemFields(i: Item) {
  return [
    i.taskId,
    i.projectId,
    i.title ?? "",
    i.areaAtSelection,
    i.at,
    flag(i.bigRock),
  ];
}

function readItem(fields: string[], day = ""): Item {
  const [taskId, projectId, title, areaAtSelection, at, big] = fields as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const bigRock = readFlag(big);
  return {
    taskId,
    projectId,
    ...(title ? { title } : {}),
    areaAtSelection,
    at,
    day,
    ...(bigRock === undefined ? {} : { bigRock }),
  };
}

function resultFields(e: Result) {
  return [
    e.at,
    e.done ? "Completed" : "Reopened",
    e.title,
    e.label,
    "Q" + (e.q + 1),
    e.planned,
    e.id,
    e.task,
    e.project,
    e.area,
    flag(e.big),
  ];
}

function readResult(fields: string[]): Result {
  const [
    at,
    status,
    title,
    label,
    priority,
    planned,
    id,
    task,
    project,
    area,
    marked,
  ] = fields as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  check(
    status === "Completed" || status === "Reopened",
    "Invalid task history status",
  );
  check(/^Q[1-4]$/.test(priority), "Invalid task history priority");
  const big = readFlag(marked);
  return {
    at,
    done: status === "Completed",
    title,
    label,
    q: Number(priority[1]) - 1,
    planned,
    id,
    task,
    project,
    area,
    ...(big === undefined ? {} : { big }),
  };
}

const taskLine =
  /^- \[\[([^|\]]*?)#\^emos-([\w-]+)(?:\|([^\]]*))?\]\](?:[ \t]+.*)?$/;

export function readPlanningMarkdown(api: Planning, key: string, raw: string) {
  if (key.startsWith("events/")) {
    check(section(raw, events), "Missing Task history section");
    return { events: rows(raw, events, resultColumns).map(readResult) };
  }
  const lines = section(raw, planned);
  check(lines, "Missing Planned tasks section");
  const snapshots = new Map(
    rows(raw, history, itemColumns).map((r) => [r[0], readItem(r)]),
  );
  const items: Item[] = [];
  let day: string | undefined;
  for (const [index, line] of visible(lines).entries()) {
    if (line.startsWith("### ")) {
      const heading = line.slice(4).trim();
      day =
        heading === "Any day"
          ? ""
          : /(?:^|, )(\d{4}-\d\d-\d\d)$/.exec(heading)?.[1];
      check(
        day !== undefined && (!day || validDay(day)),
        "Invalid day heading: " + heading,
      );
      continue;
    }
    if (!line.startsWith("- [[")) continue;
    const link = taskLine.exec(line);
    check(
      link && day !== undefined,
      "Invalid planned task at line " + (index + 1) + " of " + planned,
    );
    const [, path, taskId, alias] = link;
    const snapshot = snapshots.get(taskId);
    const candidates = api.s.workItems.filter((p) =>
      p.tasks.some((t) => t.id === taskId),
    );
    const project =
      candidates.find((p) => p.path === path || p.path === path + ".md") ??
      (candidates.length === 1 ? candidates[0] : undefined);
    const task = project?.tasks.find((t) => t.id === taskId);
    items.push({
      ...(snapshot ?? {
        taskId: taskId!,
        at: "",
        areaAtSelection: project && task ? api.effective(project, task) : "",
      }),
      projectId: project?.id ?? snapshot?.projectId ?? taskId!,
      title: snapshot?.title ?? task?.title ?? (alias || taskId!),
      day,
    });
  }
  const pairs = (name: string, columns: string[]) =>
    Object.fromEntries(
      rows(raw, name, columns).map(([id, value]) => [id!, value!] as const),
    );
  const closed = section(raw, "Week closure")
    ?.find((line) => line.startsWith("Closed at: "))
    ?.slice(11);
  return {
    week: key.slice(6),
    items,
    skipped: pairs("Skipped areas", ["Area ID", "Reason"]),
    deferred: pairs("Deferred projects", ["Project ID", "Reason"]),
    changes: rows(raw, changes, [
      "Changed at",
      "Destination",
      "Previous day",
      ...itemColumns,
    ]).map(([at, to, day, ...fields]) => ({
      at: at!,
      to: to!,
      item: readItem(fields, day),
    })),
    ...(closed ? { closed } : {}),
    ...(section(raw, review)
      ? {
          report: { results: rows(raw, review, resultColumns).map(readResult) },
        }
      : {}),
    ...(section(raw, "Original plan")
      ? {
          baseline: rows(raw, "Original plan", ["Day", ...itemColumns]).map(
            ([day, ...fields]) => readItem(fields, day),
          ),
        }
      : {}),
    ...(section(raw, "Priority snapshot")
      ? {
          matrix: Object.fromEntries(
            rows(raw, "Priority snapshot", [
              "ID",
              "Title",
              "Quadrant",
              "Rank",
            ]).map(
              ([id, title, q, rank]) =>
                [
                  id!,
                  { title: title!, q: Number(q), rank: Number(rank) },
                ] as const,
            ),
          ),
        }
      : {}),
    ...(section(raw, "Resolved items")
      ? { resolved: pairs("Resolved items", ["ID", "Resolution"]) }
      : {}),
  } satisfies Plan;
}

export function planningMarkdown(
  api: Planning,
  key: string,
  data: object,
  before: string,
  legacyLinks: Map<string, string> = new Map(),
) {
  const blocks = new Map<string, string>();
  const add = (
    name: string,
    columns: string[],
    records: string[][],
    empty = false,
  ) => {
    if (records.length || empty) blocks.set(name, table(columns, records));
  };
  const id = key.slice(key.indexOf("/") + 1);
  const isWeek = key.startsWith("weeks/");
  if (isWeek) {
    const plan = data as Plan;
    const oldLinks = new Map<string, string>();
    const prose: string[] = [];
    const previous = section(before, planned) ?? [];
    const active = visible(previous);
    for (const [index, line] of previous.entries()) {
      const match = taskLine.exec(active[index]!);
      if (match) oldLinks.set(match[2]!, line);
      else if (
        line.trim() &&
        !active[index]!.startsWith("### ") &&
        line !== "No planned tasks."
      )
        prose.push(line);
    }
    const list: string[] = [];
    let day: string | undefined;
    for (const item of plan.items) {
      if (day !== item.day) {
        day = item.day;
        const heading = day
          ? new Intl.DateTimeFormat("en", {
              weekday: "long",
              timeZone: "UTC",
            }).format(new Date(day)) +
            ", " +
            day
          : "Any day";
        list.push("### " + heading, "");
      }
      const p = api.s.workItems.find(
        (project) => project.id === item.projectId,
      );
      const path = p?.path.slice(0, -3) ?? "Missing task";
      const title = (item.title || item.taskId).replace(/[\]|\r\n]/g, " ");
      list.push(
        oldLinks.get(item.taskId) ??
          (!p ? legacyLinks.get(item.taskId) : undefined) ??
          "- [[" + path + "#^emos-" + item.taskId + "|" + title + "]]",
        "",
      );
    }
    blocks.set(planned, list.join("\n").trimEnd() || "No planned tasks.");
    add(history, itemColumns, plan.items.map(itemFields));
    add("Skipped areas", ["Area ID", "Reason"], Object.entries(plan.skipped));
    add(
      "Deferred projects",
      ["Project ID", "Reason"],
      Object.entries(plan.deferred),
    );
    add(
      changes,
      ["Changed at", "Destination", "Previous day", ...itemColumns],
      plan.changes.map((c) => [c.at, c.to, c.item.day, ...itemFields(c.item)]),
    );
    if (plan.closed) blocks.set("Week closure", "Closed at: " + plan.closed);
    if (plan.report)
      add(review, resultColumns, plan.report.results.map(resultFields), true);
    if (plan.baseline)
      add(
        "Original plan",
        ["Day", ...itemColumns],
        plan.baseline.map((i) => [i.day, ...itemFields(i)]),
        true,
      );
    if (plan.matrix)
      add(
        "Priority snapshot",
        ["ID", "Title", "Quadrant", "Rank"],
        Object.entries(plan.matrix).map(([k, v]) => [
          k,
          v.title,
          String(v.q),
          String(v.rank),
        ]),
        true,
      );
    if (plan.resolved)
      add(
        "Resolved items",
        ["ID", "Resolution"],
        Object.entries(plan.resolved),
        true,
      );
    if (prose.length) blocks.set("Planning notes", prose.join("\n"));
  } else {
    add(
      events,
      resultColumns,
      (data as { events: Result[] }).events.map(resultFields),
      true,
    );
  }
  const managed = isWeek
    ? [
        planned,
        history,
        "Skipped areas",
        "Deferred projects",
        changes,
        "Week closure",
        review,
        "Original plan",
        "Priority snapshot",
        "Resolved items",
      ]
    : [events];
  const body = sections(before);
  const intro = body.shift()!.lines.join("\n").trimEnd();
  const notes = body
    .filter((part) => !managed.includes(part.name))
    .map((part) => part.lines.join("\n").trimEnd());
  return (
    [
      intro || "# " + (isWeek ? "Week " : "Task history for ") + id,
      ...[...blocks].map(([name, text]) => "## " + name + "\n\n" + text),
      ...notes,
    ].join("\n\n") + "\n"
  );
}

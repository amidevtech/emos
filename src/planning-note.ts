import { parseYaml, stringifyYaml } from "obsidian";
import { check } from "./model";
import { planningMarkdown, readPlanningMarkdown } from "./planning-markdown";
import type { Detail, Plan, Planning, Result } from "./planning";

const start = "<!-- emos:planning -->";
const end = "<!-- emos:planning-end -->";
const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function readLegacy(raw: string) {
  const match = frontmatter.exec(raw);
  check(match, "Missing planning note properties");
  const props = parseYaml(match[1]!) as Record<string, unknown>;
  check(props?.emos_type === "planning", "Expected an EMOS planning note");
  return props;
}

function renderSummary(api: Planning, key: string, data: object) {
  const [kind, id = ""] = key.split("/");
  const projects = new Map(api.s.workItems.map((p) => [p.id, p]));
  const taskLink = (pid: string, tid: string, title?: string) => {
    const p = projects.get(pid);
    const task = p?.tasks.find((t) => t.id === tid);
    const name = title || task?.title || tid;
    return p && task
      ? "[[" +
          p.path.slice(0, -3) +
          "#^emos-" +
          tid +
          "|" +
          name.replace(/[\]|\r\n]/g, " ") +
          "]]"
      : name;
  };
  const lines: string[] = [];
  const results = (entries: Result[]) => {
    for (const e of entries)
      lines.push(
        "- " +
          [
            e.at,
            e.done ? "Completed" : "Reopened",
            e.label,
            "Q" + (e.q + 1),
            taskLink(e.project, e.task, e.title),
            e.planned && "Planned " + e.planned,
          ]
            .filter(Boolean)
            .join(" · "),
      );
  };
  if (kind === "weeks") {
    const plan = data as Plan;
    lines.push(
      "# Week " + id,
      "",
      plan.closed ? "Closed · " + plan.closed : "Open week",
      "",
      "## Planned tasks",
      "",
    );
    for (const i of plan.items)
      lines.push(
        "- " +
          [
            i.day || "Any day",
            api.label(i.areaAtSelection),
            taskLink(i.projectId, i.taskId, i.title),
          ].join(" · "),
      );
    if (!plan.items.length) lines.push("No planned tasks.");
    if (plan.changes.length) {
      lines.push("", "## Schedule changes", "");
      for (const c of plan.changes)
        lines.push(
          "- " +
            c.at +
            " · " +
            taskLink(c.item.projectId, c.item.taskId, c.item.title) +
            " → " +
            c.to,
        );
    }
    if (plan.report) {
      lines.push("", "## Weekly review", "");
      results(plan.report.results);
      if (!plan.report.results.length) lines.push("No completed tasks.");
    }
  } else if (kind === "events") {
    lines.push("# Task history · " + id, "");
    results((data as { events: Result[] }).events);
  } else {
    lines.push("# Task details · " + (projects.get(id)?.title || id));
    for (const [tid, d] of Object.entries(
      (data as { tasks: Record<string, Detail> }).tasks,
    )) {
      lines.push("", "## " + taskLink(id, tid), "");
      if (d.area !== undefined)
        lines.push("- Area: " + api.label(d.area || ""));
      for (const [label, value] of [
        ["Owner", d.owner],
        ["Waiting for", d.reason],
        ["Since", d.since],
        ["Follow up", d.follow],
        ["Reservation", d.booking],
        ["Start", d.start],
        ["End", d.end],
        ["Event", d.url],
        ["Contacts", d.contacts?.join(", ")],
      ])
        if (value) lines.push("- " + label + ": " + value);
    }
  }
  return lines
    .join("\n")
    .replaceAll(start, "&lt;!-- emos:planning --&gt;")
    .replaceAll(end, "&lt;!-- emos:planning-end --&gt;");
}

// Identify hand edits to the generated text, including after a cold start.
function summaryFingerprint(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

export function readPlanningNote(api: Planning, key: string, raw: string) {
  if (frontmatter.test(raw)) {
    const data = readLegacy(raw);
    check(data.schema === 1, "Unsupported planning schema");
    return data;
  }
  return readPlanningMarkdown(api, key, raw);
}

export function planningNote(
  api: Planning,
  key: string,
  data: object,
  before: string | null,
) {
  if (key.startsWith("tasks/")) return legacyTaskNote(api, key, data, before);
  const match = before && frontmatter.exec(before);
  if (!match) return planningMarkdown(api, key, data, before ?? "");
  const legacy = readLegacy(before);
  const fields = key.startsWith("weeks/")
    ? [
        "week",
        "items",
        "skipped",
        "deferred",
        "changes",
        "matrix",
        "resolved",
        "baseline",
        "closed",
        "report",
      ]
    : ["events"];
  const custom = Object.keys(legacy).filter(
    (name) =>
      name !== "schema" && name !== "emos_type" && !fields.includes(name),
  );
  check(
    !custom.length,
    "Move custom planning properties into the note before converting: " +
      custom.join(", "),
  );
  const body = before.slice(match[0].length);
  const markers = [
    ...body.matchAll(/^<!-- emos:planning(?: ([0-9a-f]{1,8}))? -->\r?$/gm),
  ];
  const opening = markers[0];
  const b = body.indexOf(end);
  check(
    opening &&
      markers.length === 1 &&
      b > opening.index &&
      b === body.lastIndexOf(end),
    "Check the generated section markers in the planning note",
  );
  const previous = body
    .slice(opening.index + opening[0].length, b)
    .replace(/\r\n/g, "\n")
    .replace(/^\n|\n$/g, "");
  const edited = opening[1]
    ? summaryFingerprint(previous) !== opening[1]
    : previous !== renderSummary(api, key, legacy);
  const notes = edited
    ? "\n\n## Previous planning text\n\n" +
      previous
        .split("\n")
        .map((line) => "> " + line)
        .join("\n") +
      "\n"
    : "";
  const legacyLinks = new Map<string, string>();
  if (key.startsWith("weeks/")) {
    const list =
      previous.split("\n## Planned tasks\n")[1]?.split("\n## ")[0] ?? "";
    for (const match of list.matchAll(
      /(\[\[[^\]\n]+#\^emos-([\w-]+)(?:\|[^\]\n]*)?\]\])/g,
    ))
      legacyLinks.set(match[2]!, "- " + match[1]);
  }
  return planningMarkdown(
    api,
    key,
    data,
    body.slice(0, opening.index) + body.slice(b + end.length) + notes,
    legacyLinks,
  );
}

function legacyTaskNote(
  api: Planning,
  key: string,
  data: object,
  before: string | null,
) {
  const content = renderSummary(api, key, data);
  const marker = start.replace(
    " -->",
    " " + summaryFingerprint(content) + " -->",
  );
  const block = [marker, content, end].join("\n");
  const props = {
    ...(before === null ? {} : readLegacy(before)),
    schema: 1,
    ...data,
    emos_type: "planning",
  };
  const head = "---\n" + stringifyYaml(props).trimEnd() + "\n---\n";
  if (before === null) return head + "\n" + block + "\n";
  const body = before.slice(frontmatter.exec(before)?.[0].length ?? 0);
  const markers = [
    ...body.matchAll(/^<!-- emos:planning(?: ([0-9a-f]{1,8}))? -->\r?$/gm),
  ];
  const opening = markers[0];
  const b = body.indexOf(end);
  check(
    opening &&
      markers.length === 1 &&
      b > opening.index &&
      b === body.lastIndexOf(end),
    "Check the generated section markers in the planning note",
  );
  const previous = body
    .slice(opening.index + opening[0].length, b)
    .replace(/\r\n/g, "\n")
    .replace(/^\n|\n$/g, "");
  const edited = opening[1]
    ? summaryFingerprint(previous) !== opening[1]
    : previous !== renderSummary(api, key, readLegacy(before));
  const preserved = edited
    ? "\n\n## Previous planning text\n\n" + previous + "\n"
    : "";
  return (
    head +
    body.slice(0, opening.index) +
    block +
    body.slice(b + end.length) +
    preserved
  );
}

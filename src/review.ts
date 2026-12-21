import type { Store } from "./store";
import { check, stamp, week } from "./model";
import { shift, type Planning, type Plan, type Result } from "./planning";
import { btn, ask } from "./forms";
import { taskList } from "./planning-tasks";

export type Report = { results: Result[] };
export function report(api: Planning, start: string): Report {
  return { results: api.results(start, shift(start, 6)) };
}
export function review(
  el: HTMLElement,
  s: Store,
  start: string,
  plan: Plan,
  filter = "",
) {
  const original = s.plan.raw.get(s.plan.path("weeks/" + plan.week)) ?? null;
  const r = plan.report ?? report(s.plan, start);
  el.createEl("h3", { text: plan.closed ? "Closed week" : "Week review" });
  if (plan.closed) {
    const groups = new Map<string, Result[]>();
    for (const result of r.results) {
      if (
        ![result.title, result.label]
          .join(" ")
          .toLowerCase()
          .includes(filter.toLowerCase())
      )
        continue;
      const entries = groups.get(result.label) ?? [];
      entries.push(result);
      groups.set(result.label, entries);
    }
    for (const [label, entries] of groups) {
      el.createEl("h4", { text: label });
      for (const result of entries)
        el.createEl("p", { text: "✓ " + result.title });
    }
    if (!groups.size) el.createEl("p", { text: "No completed tasks." });
  } else {
    for (const group of s.plan.weekGroups(plan.week, filter)) {
      if (!group.planned.length) continue;
      const section = el.createDiv("emos-week-area");
      section.createEl("h3", { text: group.name });
      section.createEl("h4", { text: "Completed" });
      taskList(
        section,
        s,
        group.planned.filter((x) => x.t.done),
        plan.week,
        "No completed tasks.",
      );
      section.createEl("h4", { text: "Unfinished" });
      taskList(
        section,
        s,
        group.planned.filter((x) => !x.t.done),
        plan.week,
        "All planned tasks completed.",
        true,
      );
    }
    for (const item of plan.items) {
      if (
        !s.workItems.some(
          (p) =>
            p.id === item.projectId &&
            p.tasks.some((t) => t.id === item.taskId),
        )
      )
        btn(
          el,
          "Remove missing reference · " + (item.title || item.taskId),
          () =>
            s.action(async () => {
              if (await ask(s.app, "Remove this missing task from the week?"))
                await s.plan.save(
                  {
                    ...plan,
                    items: plan.items.filter((i) => i.taskId !== item.taskId),
                  },
                  original,
                );
            }),
        );
    }
    btn(el, "Close week", () =>
      s.action(async () => {
        check(
          !plan.items.some(
            (i) =>
              !s.workItems.some(
                (p) =>
                  p.id === i.projectId &&
                  p.tasks.some((t) => t.id === i.taskId && t.done),
              ),
          ),
          "Move or remove unfinished tasks first",
        );
        if (await ask(s.app, "Close " + week(start) + "?"))
          await s.plan.save(
            { ...plan, closed: stamp(), report: report(s.plan, start) },
            original,
          );
      }),
    );
  }
  btn(el, "Archive completed standalone tasks", () =>
    s.action(() => s.archiveTasks()),
  );
  btn(el, "Preview export", () =>
    s.action(async () => {
      const path = s.c.weeks + "/" + plan.week + ".md";
      const before = await s.read(path),
        title = "## EMOS Review · " + plan.week;
      check(!before?.includes(title), "Review already exported");
      const text = [
        title,
        "",
        ...r.results.map((e) => "- [x] " + e.label + " · " + e.title),
      ].join("\n");
      if (await ask(s.app, path + "\n\n" + text)) {
        s.guard();
        const nl = before?.includes("\r\n") ? "\r\n" : "\n";
        await s.write({
          path,
          before,
          after:
            (before ? before + nl + nl : "") + text.replace(/\n/g, nl) + nl,
        });
      }
    }),
  );
}

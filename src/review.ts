import type { Store } from "./store";
import { check, stamp, week } from "./model";
import { shift, today, type Planning, type Plan, type Result } from "./planning";
import { btn, ask, closing, delegationDialog, taskDialog } from "./forms";
import { taskList } from "./planning-tasks";

export type Report = { results: Result[] };
export function report(api: Planning, start: string): Report {
  return { results: api.results(start, shift(start, 6)) };
}
export function attention(s: Store, day: string) {
  const waiting = s.kanbanItems.flatMap((p) =>
    p.tasks.filter((t) => s.plan.waiting(t) && !s.plan.detail(p, t).follow)
      .map((t) => ({ p, t })),
  );
  const projects = s.active.filter((p) => p.tasks.every((t) => t.done));
  const threshold = shift(day, -3);
  const oldInbox = s.items.reduce((summary, item) => {
    const date = item.at.slice(0, 10);
    if (date >= threshold) return summary;
    return {
      count: summary.count + 1,
      oldest: !summary.oldest || date < summary.oldest ? date : summary.oldest,
    };
  }, { count: 0, oldest: "" });
  return { waiting, projects, oldInbox };
}

function attentionSection(el: HTMLElement, s: Store, inbox: () => void) {
  const box = el.createDiv("emos-week-area");
  box.createEl("h3", { text: "Needs attention" });
  const { waiting, projects, oldInbox } = attention(s, today());
  if (!waiting.length && !projects.length && !oldInbox.count) {
    box.createEl("p", { text: "Nothing needs attention." });
    return;
  }
  if (waiting.length) {
    box.createEl("h4", { text: "Waiting without follow-up" });
    for (const { p, t } of waiting) {
      const row = box.createDiv("emos-tools");
      row.createSpan({ text: t.title + (p.single ? "" : " · " + p.title) });
      btn(row, "Set follow-up", () => delegationDialog(s, p, t)).ariaLabel =
        "Set follow-up for " + t.title;
    }
  }
  if (projects.length) {
    box.createEl("h4", { text: "Projects without a next action" });
    for (const p of projects) {
      const row = box.createDiv("emos-tools");
      row.createSpan({ text: p.title });
      btn(row, "Add task", () => taskDialog(s, p)).ariaLabel = "Add task to " + p.title;
      btn(row, "Close project", () => closing(s, p)).ariaLabel = "Close project " + p.title;
    }
  }
  if (oldInbox.count) {
    const row = box.createDiv("emos-tools");
    row.createSpan({ text: "Inbox older than 3 days · " + oldInbox.count + " · oldest " + oldInbox.oldest });
    btn(row, "Open Structured Inbox", inbox);
  }
}

export function checkWeekFinished(s: Store, plan: Plan) {
  const projects = new Map(s.workItems.map((p) => [p.id, p]));
  check(!plan.items.some((i) =>
    !projects.get(i.projectId)?.tasks.some((t) => t.id === i.taskId && t.done)),
    "Move or remove unfinished tasks first");
}

export function review(
  el: HTMLElement,
  s: Store,
  start: string,
  plan: Plan,
  filter: string,
  inbox: () => void,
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
    attentionSection(el, s, inbox);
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
    const carry = btn(el, "Carry over unfinished to next week", () =>
      s.action(async () => {
        const current = s.plan.get(plan.week);
        if (current.closed) return;
        const count = s.plan.unfinished(current).length;
        if (!count) return;
        const next = week(shift(start, 7));
        check(!s.plan.get(next).closed, "Next week " + next + " is closed");
        if (await ask(s.app, "Move " + count + (count === 1 ? " task" : " tasks") + " to " + next + "?"))
          await s.plan.carryOver(current.week);
      }),
    );
    carry.disabled = !s.plan.unfinished(plan).length;
    btn(el, "Close week", () =>
      s.action(async () => {
        checkWeekFinished(s, plan);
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

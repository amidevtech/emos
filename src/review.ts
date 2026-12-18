import type { Store } from "./store";
import { check, stamp, week, complete } from "./model";
import { shift, cycle, type Planning, type Plan } from "./planning";
import { btn, ask, closing } from "./forms";

export type Score = {
  id: string;
  name: string;
  goal: number;
  chosen: number;
  done: number;
  total: number;
  status: string;
};
export function scores(api: Planning, start: string): Score[] {
  const w = week(start),
    plan = api.get(w);
  if (plan.report) return plan.report.rows;
  const end = shift(start, 6),
    done = api.results(start, end);
  const ids = new Set([
    ...api.areas.map((a) => a.id),
    ...plan.items.map((i) => i.areaAtSelection),
    ...done.map((e) => e.area),
    ...Object.keys(plan.skipped),
  ]);
  return [...ids].map((id) => {
    const a = api.areas.find((x) => x.id === id),
      range = a && cycle(a, start);
    const chosen = plan.items.filter(
      (i) => i.areaAtSelection === id && i.bigRock,
    ).length;
    const all = done.filter((e) => e.area === id),
      stars = all.filter((e) => e.big).length;
    const goal = range?.count ?? 0;
    const skip = Object.prototype.hasOwnProperty.call(plan.skipped, id);
    const progress = range
      ? api
          .results(range.start, range.end < end ? range.end : end)
          .filter((e) => e.area === id && e.big).length
      : stars;
    const status = skip
      ? "Skipped " + plan.skipped[id]
      : a && a.pause >= start
        ? "Paused"
        : !api.weeks.has(w) && !done.length
          ? "No data"
          : !goal
            ? "No target"
            : range && range.end > end
              ? "Cycle in progress · " + progress
              : progress >= goal
                ? "Met"
                : progress
                  ? "Partial"
                  : all.length
                    ? "Only ordinary tasks"
                    : "No progress";
    return {
      id,
      name: all[0]?.label || api.label(id),
      goal,
      chosen,
      done: stars,
      total: all.length,
      status,
    };
  });
}
export function report(api: Planning, start: string) {
  const results = api.results(start, shift(start, 6));
  return {
    rows: scores(api, start),
    results,
    quadrants: [0, 1, 2, 3].map((q) => results.filter((e) => e.q === q).length),
  };
}
export function review(el: HTMLElement, s: Store, start: string, plan: Plan) {
  const api = s.plan,
    r = plan.report ?? report(api, start);
  const base = plan.baseline,
    added = plan.items.filter((i) => !base?.some((b) => b.taskId === i.taskId));
  el.createDiv({
    cls: "emos-summary",
    text: [
      plan.closed ? "Closed " + plan.closed.slice(0, 10) : "Review",
      base
        ? "Baseline " + base.length + " · Added " + added.length
        : "Draft plan",
      "Removed " + plan.changes.filter((x) => x.to === "backlog").length,
      "Moved " + plan.changes.filter((x) => x.to !== "backlog").length,
      ...r.quadrants.map((n, i) => "Q" + (i + 1) + " · " + n),
    ].join(" / "),
  });
  const table = el.createEl("table"),
    head = table.createEl("tr");
  for (const text of [
    "Area",
    "Target",
    "Plan ★",
    "Done ★",
    "All done",
    "Outcome",
  ])
    head.createEl("th", { text });
  for (const x of r.rows) {
    const row = table.createEl("tr");
    for (const v of [x.name, x.goal, x.chosen, x.done, x.total, x.status])
      row.createEl("td", { text: String(v) });
  }
  for (const e of r.results)
    el.createDiv({
      text: [
        e.big ? "★" : "✓",
        e.label,
        "Q" + (e.q + 1),
        e.title,
        e.planned === plan.week ? "" : "Outside plan",
      ].join(" · "),
    });
  for (const change of plan.changes)
    el.createEl("p", {
      text:
        change.at.slice(0, 10) +
        " · " +
        (change.item.title ?? change.item.taskId) +
        " → " +
        change.to,
    });
  const history = el.createEl("details");
  history.createEl("summary", { text: "Last eight weeks" });
  const weeks = Array.from({ length: 8 }, (_, n) => shift(start, -7 * n));
  const entries = weeks.map((d) => scores(api, d));
  for (const id of new Set(entries.flat().map((x) => x.id))) {
    const line = history.createEl("details");
    line.createEl("summary", {
      text: r.rows.find((x) => x.id === id)?.name ?? api.label(id),
    });
    entries.forEach((list, i) => {
      const x = list.find((y) => y.id === id);
      line.createDiv({
        text:
          week(weeks[i]!) +
          " · " +
          (x
            ? x.status + " · ★ " + x.done + " / " + x.total + " total"
            : "No data"),
      });
    });
  }
  const tools = el.createDiv("emos-tools");
  if (!plan.closed) {
    const open = s.active.filter((p) => !p.tasks.some((t) => !t.done));
    for (const p of open)
      btn(
        el,
        p.title + (complete(p) ? " · Close?" : " · No next action"),
        () => (complete(p) ? closing(s, p) : s.inspect(p)),
      );
    btn(tools, "Close review", () =>
      s.action(async () => {
        check(
          !plan.items.some(
            (i) =>
              !s.workItems
                .find((p) => p.id === i.projectId)
                ?.tasks.some((t) => t.id === i.taskId && t.done),
          ),
          "Move or return unfinished commitments first",
        );
        if (await ask(s.app, "Freeze this week's report?"))
          await api.save({
            ...plan,
            closed: stamp(),
            report: r,
            matrix: Object.fromEntries(
              s.workItems
                .filter((p) => !p.closed)
                .map((p) => [p.id, { title: p.title, q: p.q, rank: p.rank }]),
            ),
          });
      }),
    );
  }
  btn(tools, "Archive completed standalone tasks", () =>
    s.action(() => s.archiveTasks()),
  );
  btn(tools, "Preview export", () =>
    s.action(async () => {
      const path = s.c.weeks + "/" + plan.week + ".md",
        before = await s.read(path),
        title = "## EMOS Review · " + plan.week;
      check(!before?.includes(title), "Review already exported");
      const text = [
        title,
        "",
        ...r.rows.map(
          (x) =>
            "- " +
            x.name +
            " · ★ " +
            x.done +
            "/" +
            x.goal +
            " · " +
            x.total +
            " total · " +
            x.status,
        ),
        r.quadrants.map((n, q) => "Q" + (q + 1) + " · " + n).join(" / "),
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

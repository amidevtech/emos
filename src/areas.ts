import { cycle, area, template, today, shift, type Area } from "./planning";
import { caption, ask, btn, dialog, submit, select, areaSelect } from "./forms";
import { check, uid, type Project } from "./model";
import type { Store, Write } from "./store";
export function field(
  el: HTMLElement,
  name: string,
  value = "",
  type = "text",
) {
  const l = el.createEl("label", { text: name });
  const input = l.createEl("input", { type });
  input.value = value;
  return input;
}
export function assignAreas(s: Store, p?: Project) {
  const m = dialog(s.app, "Assign area"),
    el = m.contentEl,
    choice = areaSelect(s, el, p?.area);
  el.createEl("small", {
    text: "Select the projects to update. You can review changes before applying them.",
  });
  const list = p ? [p] : s.active;
  const rows = list.map((x) => ({
    x,
    box: field(
      el,
      x.title + " · " + s.plan.label(x.area || ""),
      "",
      "checkbox",
    ),
  }));
  for (const r of rows) r.box.checked = !!p;
  submit(m, s, "Preview", async () => {
    const selected = rows.filter((r) => r.box.checked).map((r) => r.x);
    check(selected.length, "Select projects");
    if (
      await ask(
        s.app,
        selected
          .map((x) => x.title + " → " + s.plan.label(choice.value))
          .join("\n"),
      )
    )
      await s.plan.assign(selected, choice.value);
  });
}
export function areaSettings(parent: HTMLElement, s: Store) {
  const el = parent.createDiv("emos-areas");
  const header = el.createDiv("emos-area-header");
  header.createEl("h3", { text: "Areas" });
  el.createEl("p", {
    text: "An area groups work by project or responsibility. Tasks inherit their project’s area unless you choose another one.",
  });
  const bar = el.createDiv("emos-tools"),
    search = field(bar, "Find area", "", "search"),
    rows = el.createDiv("emos-area-list"),
    footer = el.createDiv("emos-tools");
  search.placeholder = "Name, abbreviation or group";

  const edit = (old?: Area) => {
    const a = old ?? area(""),
      g = a.goals.at(-1)!,
      m = dialog(s.app, old ? "Edit area" : "New area"),
      body = m.contentEl;
    const name = field(body, "Area name", a.name),
      identity = body.createDiv("emos-pair"),
      code = field(identity, "Abbreviation", a.code),
      group = field(identity, "Group", a.group);
    body.createEl("strong", { text: "Key task goal" });
    body.createEl("small", {
      text: "Set a target for key tasks. Use 0 for no minimum.",
    });
    const targets = body.createDiv("emos-pair"),
      goal = field(targets, "Target", String(g.count), "number"),
      period = select(
        targets,
        ["Weekly", "Fortnightly", "Monthly"],
        [7, 14, 0].indexOf(g.period),
      ),
      dates = body.createDiv("emos-pair"),
      anchor = field(dates, "First Monday of cycle", g.anchor, "date"),
      from = field(
        dates,
        "Goal effective from",
        old
          ? g.period
            ? shift(cycle(a, today()).end, 1)
            : shift(today().slice(0, 8) + "01", 32).slice(0, 8) + "01"
          : g.from,
        "date",
      ),
      alerts = body.createDiv("emos-pair"),
      pause = field(alerts, "Pause through", a.pause, "date"),
      stale = field(alerts, "Days without progress", String(a.stale), "number");
    caption(period, "Goal period");
    name.placeholder = "Project or responsibility";
    group.placeholder = "Optional";
    code.placeholder = "Optional";
    body.createEl("small", {
      text: "Set days without progress to 0 to turn off warnings.",
    });
    submit(m, s, "Save area", async () => {
      const next = {
        ...a,
        name: name.value.trim(),
        code: code.value.trim(),
        group: group.value.trim(),
        pause: pause.value,
        stale: Number(stale.value),
      };
      const count = Number(goal.value),
        days = [7, 14, 0][period.selectedIndex]!;
      if (
        !old ||
        count !== g.count ||
        days !== g.period ||
        anchor.value !== g.anchor
      )
        next.goals = [
          ...a.goals.filter((x) => old && x.from < from.value),
          { count, period: days, anchor: anchor.value, from: from.value },
        ];
      const list = s.plan.areas;
      check(!old || list.includes(old), "Area changed");
      await save(
        old ? list.map((x) => (x === old ? next : x)) : [...list, next],
      );
    });
  };
  async function save(list: Area[]) {
    await s.plan.saveAreas(list);
    draw();
  }
  btn(header, "+ Add area", () => edit(), "mod-cta");
  const preview = (label: string, make: () => Area[]) =>
    btn(footer, label, () => {
      const items = make();
      s.action(async () => {
        if (
          await ask(
            s.app,
            "Add these areas to your existing list?\n\n" +
              items
                .map(
                  (x) =>
                    x.group +
                    " · " +
                    x.name +
                    " · " +
                    x.code +
                    (x.goals[0]!.count
                      ? " · ★ " +
                        x.goals[0]!.count +
                        " every " +
                        x.goals[0]!.period +
                        " days"
                      : " · No minimum"),
                )
                .join("\n"),
          )
        )
          await save([...s.plan.areas, ...items]);
      });
    });
  preview("Preview starter roles", () => [
    area("Project A", "PA", "Projects"),
    area("Responsibility B", "RB", "Responsibilities"),
  ]);
  preview("Preview Dev template", template);
  btn(bar, "Assign projects", () => assignAreas(s));
  btn(footer, "Restore assignments", () =>
    s.action(async () => {
      const raw = await s.read(s.data.areaBackup ?? "");
      check(raw, "No backup");
      const writes = (JSON.parse(raw) as Write[])
        .filter((w) => w.before && s.files.get(w.path)?.raw === w.after)
        .map((w) => ({ path: w.path, before: w.after, after: w.before! }));
      check(writes.length, "No unchanged projects");
      if (
        await ask(
          s.app,
          "Restore unchanged files?\n" + writes.map((w) => w.path).join("\n"),
        )
      )
        await s.start({ operation: uid(), writes });
    }),
  );
  function draw() {
    rows.empty();
    const list = s.plan.areas;
    list.forEach((a, i) => {
      if (
        ![a.name, a.code, a.group]
          .join(" ")
          .toLowerCase()
          .includes(search.value.toLowerCase())
      )
        return;
      const line = rows.createDiv("emos-area-line"),
        info = btn(line, "", () => edit(a), "emos-area-info");
      info.title = "Edit " + a.name;
      info.createSpan({
        cls: "emos-area-code",
        text: a.code || a.name.slice(0, 2).toUpperCase(),
      });
      const description = info.createSpan();
      description.createEl("strong", { text: a.name });
      const g = cycle(a, today());
      description.createEl("small", {
        text: [
          a.group,
          a.archived
            ? "Archived"
            : a.pause >= today()
              ? "Paused"
              : g.count
                ? "★ " +
                  g.count +
                  " per " +
                  (shift(g.start, 14) <= g.end
                    ? "month"
                    : shift(g.start, 6) === g.end
                      ? "week"
                      : "fortnight")
                : "No minimum",
        ]
          .filter(Boolean)
          .join(" · "),
      });
      const row = line.createDiv("emos-tools");
      btn(row, "Edit", () => edit(a));
      for (const offset of [-1, 1]) {
        const move = btn(row, offset < 0 ? "↑" : "↓", () =>
          s.action(async () => {
            const next = list.slice();
            next.splice(i, 1);
            next.splice(i + offset, 0, a);
            await save(next);
          }),
        );
        move.disabled = !list[i + offset];
        move.title = move.ariaLabel =
          "Move " + a.name + (offset < 0 ? " up" : " down");
      }
      btn(row, a.archived ? "Restore" : "Archive", () =>
        s.action(async () => {
          const n = s.active.filter((p) => p.area === a.id).length;
          if (
            a.archived ||
            (await ask(
              s.app,
              "Archive " +
                a.name +
                "? Keep links to " +
                n +
                " active projects and " +
                [...s.plan.weeks.values()]
                  .filter((w) => !w.closed)
                  .flatMap((w) => w.items)
                  .filter((i) => i.areaAtSelection === a.id).length +
                " planned tasks. Use Assign projects to reassign first.",
            ))
          )
            await save(
              list.map((x) => (x === a ? { ...a, archived: !a.archived } : x)),
            );
        }),
      );
      if (!s.plan.used(a.id))
        btn(row, "Delete", () =>
          s.action(async () => {
            if (
              !s.plan.used(a.id) &&
              (await ask(s.app, "Delete " + a.name + "?"))
            )
              await save(list.filter((x) => x !== a));
          }),
        );
    });
    if (!rows.childElementCount)
      rows.createEl("p", {
        text: list.length
          ? "No matching areas."
          : "Add your first area or preview the starter roles below.",
      });
  }
  search.oninput = draw;
  draw();
}

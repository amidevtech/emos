import { cycle, area, template, today, shift, type Area } from "./planning";
import { ask, btn, dialog, submit, select, areaSelect } from "./forms";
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
export function areaSettings(el: HTMLElement, s: Store) {
  el.createEl("h3", { text: "Areas" });
  const search = field(el, "Find area", "", "search"),
    bar = el.createDiv("emos-tools"),
    rows = el.createDiv();
  const edit = (old?: Area) => {
    const a = old ?? area(""),
      g = a.goals.at(-1)!,
      m = dialog(s.app, "Area"),
      body = m.contentEl;
    const name = field(body, "Name", a.name),
      code = field(body, "Abbreviation", a.code),
      group = field(body, "Group", a.group),
      goal = field(body, "Big Rocks", String(g.count), "number"),
      period = select(
        body,
        ["Weekly", "Fortnightly", "Monthly"],
        [7, 14, 0].indexOf(g.period),
      ),
      anchor = field(body, "Cycle Monday", g.anchor, "date"),
      from = field(
        body,
        "Goal effective from",
        old
          ? g.period
            ? shift(cycle(a, today()).end, 1)
            : shift(today().slice(0, 8) + "01", 32).slice(0, 8) + "01"
          : g.from,
        "date",
      ),
      pause = field(body, "Pause through", a.pause, "date"),
      stale = field(body, "Warn after days", String(a.stale), "number");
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
  btn(bar, "Add area", () => edit());
  btn(bar, "Preview Dev template", () => {
    const items = template();
    s.action(async () => {
      if (
        await ask(
          s.app,
          items
            .map(
              (x) =>
                x.group +
                " · " +
                x.name +
                " · " +
                x.code +
                " ★ " +
                x.goals[0]!.count +
                " / " +
                x.goals[0]!.period +
                " days",
            )
            .join("\n"),
        )
      )
        await save([...s.plan.areas, ...items]);
    });
  });
  btn(bar, "Assign projects", () => assignAreas(s));
  btn(bar, "Restore assignments", () =>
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
      const row = rows.createDiv("emos-tools");
      btn(
        row,
        [a.group, s.plan.label(a.id), a.code].filter(Boolean).join(" · "),
        () => edit(a),
      );
      for (const offset of [-1, 1])
        btn(row, offset < 0 ? "↑" : "↓", () =>
          s.action(async () => {
            const next = list.slice();
            next.splice(i, 1);
            next.splice(i + offset, 0, a);
            await save(next);
          }),
        ).disabled = !list[i + offset];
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
  }
  search.oninput = draw;
  draw();
}

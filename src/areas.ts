import { open as openNote } from "./forms";
import { area, managerRoles, managerStarter, type Area } from "./planning";
import { ask, btn, dialog, submit, areaSelect } from "./forms";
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
  search.placeholder = "Name or abbreviation";

  const edit = (old?: Area) => {
    const a = old ?? area(""),
      m = dialog(s.app, old ? "Edit area" : "New area"),
      body = m.contentEl;
    const name = field(body, "Area name", a.name),
      code = field(body, "Abbreviation (two letters)", a.code);
    submit(m, s, "Save area", async () => {
      const next = {
        ...a,
        name: name.value.trim(),
        code: code.value.trim(),
      };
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
                .map((x) => [x.name, x.code].filter(Boolean).join(" · "))
                .join("\n"),
          )
        )
          await save([...s.plan.areas, ...items]);
      });
    });
  preview("Preview starter roles", () => [
    area("Project A", "PA"),
    area("Responsibility B", "RB"),
  ]);
  btn(footer, "Engineering Manager Starter", () =>
    s.action(async () => {
      const confirmed = await ask(
        s.app,
        "Add missing areas to your weekly plan?\n\n" +
          managerRoles
            .map((role) => role.code + " · " + role.name + " · " + role.focus)
            .join("\n"),
      );
      if (confirmed) {
        const missing = managerStarter(s.plan.areas);
        if (missing.length) await save([...s.plan.areas, ...missing]);
      }
    }),
  );
  btn(bar, "Assign projects", () => assignAreas(s));
  btn(footer, "Restore assignments", () =>
    s.action(async () => {
      const raw = await s.read(s.data.areaBackup ?? "");
      check(raw, "No backup");
      const writes = (JSON.parse(raw) as Write[])
        .filter(
          (w) =>
            w.before &&
            (s.files.get(w.path)?.raw ?? s.plan.raw.get(w.path)) === w.after,
        )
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
        ![a.name, a.code]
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
      if (a.archived) description.createEl("small", { text: "Archived" });
      const row = line.createDiv("emos-tools");
      const note = s.plan.notePath(a.id);
      if (note) btn(row, "Open note", () => openNote(s, note));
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

import { review } from "./review";
import { field } from "./areas";
import type { Store } from "./store";
import { caption, select, ask, btn, dialog, submit, taskDialog } from "./forms";
import { keys, moveFocus } from "./keyboard";
import { week, type Project, type Task } from "./model";
import { today, monday, shift, cycle, fitsPeriod } from "./planning";
export class PlanState {
  day = monday(today());
  drill = false;
  limit = 80;
  project = "";
  mode = "Week";
  area = "*";
  decisions = false;
  collapsed = new Set<string>();
}
export function planControls(
  card: HTMLElement,
  s: Store,
  p: Project,
  t: Task,
  w: string,
) {
  const api = s.plan,
    old = api.find(t.id)[0],
    prev = old?.items.find((i) => i.taskId === t.id),
    item = old?.week === w ? prev : undefined;
  const tools = card.createDiv("emos-tools");
  if (old && old.week !== w)
    tools.createEl("small", { text: (prev?.bigRock ? "★ " : "") + old.week });
  function run(key: string, day = "") {
    if (!t.id) {
      void ask(s.app, "Assign task ID first?").then((ok) => {
        if (ok) taskDialog(s, p, t);
      });
      return;
    }
    s.action(async () => {
      const dest = day ? week(day) : w;
      const remove = key === "w" && !!item;
      if (
        remove &&
        (item?.bigRock || item?.day) &&
        !(await ask(s.app, "Remove week, day and Big Rock?"))
      )
        return;
      let bigRock = prev?.bigRock ?? false;
      if (old && old.week !== dest) {
        if (
          !(await ask(
            s.app,
            "Move " + (prev?.day || old.week) + " → " + (day || dest) + "?",
          ))
        )
          return;
        if (bigRock && key !== "b")
          bigRock = await ask(s.app, "Keep Big Rock?");
      }
      if (key === "b") bigRock = !item?.bigRock;
      await api.choose(
        p,
        t,
        dest,
        remove
          ? null
          : {
              day:
                key === "clear"
                  ? ""
                  : key === "t" && prev?.day === today()
                    ? ""
                    : day || (dest === w ? item?.day : "") || "",
              bigRock,
            },
      );
    });
  }
  const wAction = () => run("w");
  btn(tools, item ? "✓ " + w : "W", wAction).ariaLabel = "Toggle week " + w;
  const star = () => run("b");
  btn(tools, item?.bigRock ? "★" : "☆", star).ariaLabel = "Big rock";
  const now = () => run("t", today());
  const details = () => {
    const m = dialog(s.app, t.title),
      el = m.contentEl;
    const input = field(el, "Planned day", prev?.day || today(), "date");
    btn(el, "Set day", () => {
      if (input.value) {
        m.close();
        run("p", input.value);
      }
    });
    if (prev && old) {
      btn(el, "Leave in " + old.week, () => {
        m.close();
        s.action(() =>
          api.choose(p, t, old.week, { day: "", bigRock: prev.bigRock }),
        );
      });
      btn(el, "Return to backlog", () => {
        m.close();
        s.action(async () => {
          if (await ask(s.app, "Remove week, day and Big Rock?"))
            await api.choose(p, t, old.week, null);
        });
      });
    }
    input.focus();
  };
  btn(tools, prev?.day || "T", now).ariaLabel = "Toggle today";
  btn(tools, "P", details, "emos-plan-open").ariaLabel = "Planning details";
  const d = api.detail(p, t);
  if (api.role(t) === "Calendar") {
    const date = d.booking || "",
      past =
        date &&
        (date < today() ||
          (date === today() &&
            d.end &&
            d.end < new Date().toTimeString().slice(0, 5)));
    btn(
      tools,
      [
        past ? "Past · Outlook" : "Outlook",
        date || "Missing date",
        d.start,
        d.end,
      ]
        .filter(Boolean)
        .join(" · "),
      () => {
        if (!t.id) return taskDialog(s, p, t);
        const m = dialog(s.app, "Outlook · local reservation"),
          el = m.contentEl;
        const booking = field(el, "Day", date, "date"),
          start = field(el, "Start", d.start, "time"),
          end = field(el, "End", d.end, "time"),
          url = field(el, "Event link", d.url, "url");
        submit(m, s, "Save", () =>
          api.setDetail(p, t, {
            ...d,
            booking: booking.value,
            start: start.value,
            end: end.value,
            url: url.value.trim(),
          }),
        );
      },
    );
    if (d.url)
      tools.createEl("a", {
        text: "Open event ↗",
        href: d.url,
        attr: { target: "_blank", rel: "noopener" },
      });
  }
  function follow() {
    if (!t.id || !api.waiting(t)) {
      taskDialog(s, p, t);
      return;
    }
    const m = dialog(s.app, "Follow up · " + t.title),
      el = m.contentEl;
    const owner = field(el, "Person or [[link]]", d.owner),
      reason = field(el, "Waiting for", d.reason),
      since = field(el, "Since", d.since || today(), "date"),
      date = field(el, "Follow up", d.follow, "date");
    const save = (log: boolean) =>
      api.setDetail(p, t, {
        ...d,
        owner: owner.value.trim(),
        since: since.value,
        reason: reason.value,
        follow: date.value,
        contacts: log ? [...(d.contacts ?? []), today()] : d.contacts,
      });
    submit(m, s, "Save", () => save(false));
    btn(el, "Log contact and clear reminder", () => {
      date.value = "";
      s.action(async () => {
        await save(true);
        m.close();
      });
    });
    btn(el, "Log contact and reschedule", () =>
      s.action(async () => {
        await save(true);
        m.close();
      }),
    );
    date.focus();
  }
  if (api.waiting(t))
    btn(
      tools,
      [api.due(p, t) ? "Contact" : "F", d.owner, d.reason, d.follow]
        .filter(Boolean)
        .join(" · "),
      follow,
    );
  for (const button of Array.from(tools.querySelectorAll("button")))
    if (button.ariaLabel) button.title = button.ariaLabel;
  keys(card, { f: follow, w: wAction, b: star, t: now, p: details });
}
export function planningView(
  root: HTMLElement,
  s: Store,
  state: PlanState,
  draw: () => void,
  go: (mode: number, id?: string) => void,
  filter: string,
) {
  const api = s.plan,
    daily = state.mode === "Today",
    w = week(daily ? today() : state.day),
    plan = api.get(w),
    projects = s.active,
    items = new Map(plan.items.map((i) => [i.taskId, i]));
  const host = root.parentElement!;
  const match = (...v: string[]) =>
    v.join(" ").toLowerCase().includes(filter.toLowerCase());
  const el = root.createDiv("emos-plan"),
    bar = el.createDiv("emos-tools");
  for (const mode of ["Week", "Today", "Review"])
    btn(
      bar,
      mode,
      () => {
        state.mode = mode;
        state.project = "";
        state.drill = false;
        draw();
      },
      mode === state.mode ? "mod-cta" : "",
    );
  bar.createEl("strong", { text: daily ? today() : w });
  if (!daily)
    for (const n of [-7, 0, 7])
      btn(bar, n === 0 ? "Current" : n < 0 ? "‹" : "›", () => {
        state.day = n ? shift(state.day, n) : monday(today());
        draw();
      });
  btn(bar, "Matrix ↗", () => go(1));
  for (const key of s.data.uncertain ?? []) {
    const [pid, tid] = key.split(":"),
      p = s.projects.find((x) => x.id === pid),
      t = p?.tasks.find((x) => x.id === tid);
    if (p && t)
      btn(
        el,
        "Confirm " +
          (t.done ? "completion" : "reopening") +
          " date · " +
          t.title,
        () => {
          const m = dialog(s.app, "Task changed while offline"),
            day = field(m.contentEl, "Actual date", today(), "date");
          submit(m, s, "Confirm", () => s.confirmDate(p, t, day.value));
        },
      );
  }
  const reviewing = state.mode === "Review";
  if (reviewing || plan.closed) {
    review(el, s, daily ? monday(today()) : state.day, plan);
    if (plan.closed) return;
  }
  const indexed = new Map(s.projects.map((p) => [p.id, p]));
  for (const item of plan.items) {
    const p = indexed.get(item.projectId);
    if (!p?.tasks.some((t) => t.id === item.taskId))
      btn(el, "Check missing reference · " + item.taskId, () => {
        if (p) s.inspect(p);
        else go(1);
      });
  }
  const tasks = projects.flatMap((p) =>
    p.tasks
      .filter((t) => !t.done)
      .map((t) => ({ p, t, id: api.effective(p, t), item: items.get(t.id) })),
  );
  const inWeek = (d?: string) => !!d && week(d) === w;
  const contacts = tasks.filter(
    (x) => api.waiting(x.t) && inWeek(api.detail(x.p, x.t).follow),
  ).length;
  const reservations = tasks.filter((x) =>
    inWeek(api.booking(x.p, x.t)),
  ).length;
  const lastReview = [...api.weeks.values()]
    .filter((x) => x.week < w && x.closed && x.matrix)
    .sort((a, b) => b.week.localeCompare(a.week))[0];
  if (lastReview?.matrix && !daily) {
    const changes = projects.filter((p) => {
      const before = lastReview.matrix?.[p.id];
      return !before || before.q !== p.q || before.rank !== p.rank;
    });
    const panel = el.createEl("details");
    panel.createEl("summary", {
      text: "Matrix changes since " + lastReview.week + " · " + changes.length,
    });
    for (const p of changes)
      btn(panel, "Q" + (p.q + 1) + " · " + p.title, () => go(1, p.id));
  }
  const selected = tasks.filter((x) => x.item);
  if (!daily && !plan.baseline)
    btn(bar, "Confirm plan", () =>
      s.action(() => api.save({ ...plan, baseline: plan.items })),
    );
  const rocks = selected.filter((x) => x.item?.bigRock);
  const urgent = projects.filter(
    (p) =>
      p.q === 0 &&
      !Object.prototype.hasOwnProperty.call(plan.deferred, p.id) &&
      !plan.resolved?.[p.id] &&
      !plan.items.some((i) => i.projectId === p.id),
  );
  const overview = el.createDiv("emos-overview");
  for (const [label, value] of [
    ["Planned", selected.length],
    ["Big Rocks", rocks.length],
    ["Other tasks", selected.length - rocks.length],
    ["Contacts", contacts],
    ["Reservations", reservations],
    ["Q1 undecided", urgent.length],
  ] as const) {
    const stat = overview.createDiv();
    stat.createEl("small", { text: label });
    stat.createEl("strong", { text: String(value) });
  }
  const mix = el.createDiv("emos-mix");
  mix.createSpan({ text: "Planned by quadrant" });
  for (const q of [0, 1, 2, 3]) {
    const n = selected.filter((x) => x.p.q === q).length;
    const chip = mix.createSpan({ text: "Q" + (q + 1) + " · " + n });
    chip.style.setProperty("--emos", s.c.colors[q]!);
  }
  if (!selected.some((x) => x.p.q === 1))
    mix.createEl("small", { text: "No important, non-urgent tasks planned" });
  function reason(id: string, area: boolean) {
    const m = dialog(s.app, area ? "Skip area this week" : "Defer Q1"),
      input = m.contentEl.createEl("input", {
        placeholder: "Reason (optional)",
      });
    caption(input, "Reason (optional)");
    input.placeholder = "What led to this decision?";
    const k = area ? "skipped" : "deferred";
    submit(m, s, "Confirm", () =>
      api.save({ ...plan, [k]: { ...plan[k], [id]: input.value } }),
    );
  }
  for (const p of urgent) {
    const row = el.createDiv("emos-tools");
    btn(row, "Q1 · " + p.title, () => {
      state.area = "*";
      state.project = p.id;
      state.mode = "Week";
      state.day = daily ? monday(today()) : state.day;
      state.drill = true;
      draw();
      host
        .querySelector<HTMLElement>('[data-project="' + p.id + '"] button')
        ?.focus();
    });
    btn(row, "+ Task", () => taskDialog(s, p));
    if (p.tasks.some((t) => !t.done))
      btn(row, "Delegate / Outlook", () => {
        const m = dialog(s.app, p.title),
          list = p.tasks.filter((t) => !t.done),
          el = m.contentEl;
        const choice = select(
          el,
          list.map((t) => t.title),
        );
        caption(choice, "Task");
        btn(el, "Edit status", () => {
          m.close();
          taskDialog(s, p, list[choice.selectedIndex]);
        });
        submit(m, s, "Confirm handoff or reservation", async () => {
          const t = list[choice.selectedIndex]!;
          s.guard(p);
          const text =
            api.booking(p, t) || (api.waiting(t) ? api.detail(p, t).owner : "");
          if (!text) {
            m.close();
            state.mode = "Week";
            state.project = p.id;
            state.area = "*";
            state.drill = true;
            draw();
            host
              .querySelector<HTMLElement>(
                '[data-emos-task="' + t.id + '"] .emos-title',
              )
              ?.focus();
            return;
          }
          await api.save({
            ...plan,
            resolved: { ...plan.resolved, [p.id]: t.title + " · " + text },
          });
        });
      });
    btn(row, "Matrix", () => go(1, p.id));
    btn(row, "Defer", () => reason(p.id, false));
  }
  for (const [id, value] of Object.entries(plan.resolved ?? {}))
    btn(el, "✓ " + value + " ↩", () =>
      s.action(async () => {
        const resolved = { ...plan.resolved };
        delete resolved[id];
        await api.save({ ...plan, resolved });
      }),
    );
  for (const [id, why] of Object.entries(plan.deferred))
    btn(
      el,
      "Deferred · " +
        (projects.find((p) => p.id === id)?.title ?? id) +
        " " +
        why +
        " ↩",
      () =>
        s.action(async () => {
          const deferred = { ...plan.deferred };
          delete deferred[id];
          await api.save({ ...plan, deferred });
        }),
    );
  const layout = el.createDiv("emos-layout"),
    nav = layout.createDiv("emos-roles"),
    body = layout.createDiv("emos-agenda");
  const back = () => {
    state.drill = false;
    layout.removeClass("emos-drill");
    nav.querySelector<HTMLElement>(".mod-cta")?.focus();
  };
  if (state.drill || reviewing) layout.addClass("emos-drill");
  keys(body, { Escape: back });
  function role(id: string, name: string, parent: HTMLElement = nav) {
    const row = parent.createDiv();
    row.dataset.emosId = "role-" + id;
    return btn(
      row,
      name,
      () => {
        state.area = id;
        state.project = "";
        state.drill = true;
        state.limit = 80;
        draw();
        const next = host.querySelector(".emos-layout");
        next?.addClass("emos-drill");
        const agenda = next?.querySelector(".emos-agenda");
        (
          agenda?.querySelector<HTMLElement>("button:not(.emos-back-areas)") ??
          agenda?.querySelector<HTMLElement>("button")
        )?.focus();
      },
      state.area === id ? "mod-cta" : "",
    );
  }
  if (api.areas.length && !daily) {
    role("*", "All areas");
    btn(nav, state.decisions ? "Show all" : "Needs decision", () => {
      state.decisions = !state.decisions;
      draw();
    });
    const outstanding = api.openRocks();
    const groups = new Map<string, HTMLElement>();
    for (const a of api.areas) {
      const count = selected.filter((x) => x.id === a.id).length,
        skip = Object.prototype.hasOwnProperty.call(plan.skipped, a.id),
        pause = a.pause >= state.day;
      if (
        !match(a.name, a.group, a.code) &&
        !tasks.some((x) => x.id === a.id && match(x.t.title, x.p.title))
      )
        continue;
      if (
        (a.archived && !count) ||
        (state.decisions && (skip || pause || count))
      )
        continue;
      if (!groups.has(a.group)) {
        const group = nav.createEl("details");
        group.open = !state.collapsed.has(a.group);
        group.ontoggle = () => {
          if (group.isConnected) {
            if (group.open) state.collapsed.delete(a.group);
            else state.collapsed.add(a.group);
          }
        };
        group.createEl("summary", { text: a.group || "Areas" });
        groups.set(a.group, group);
      }
      const ranges = [cycle(a, state.day)],
        end = cycle(a, shift(state.day, 6));
      if (end.start !== ranges[0]!.start) ranges.push(end);
      const last = api
        .results(a.since, today())
        .filter((e) => e.area === a.id && e.big)
        .at(-1);
      const base = last?.at.slice(0, 10) || a.since;
      const progress = ranges
        .map((r) => {
          const done = api
            .results(r.start, r.end)
            .filter((e) => e.big && e.area === a.id).length;
          const open = outstanding.filter(
            (x) => x.area === a.id && fitsPeriod(x, r),
          ).length;
          return (
            (ranges.length > 1 ? r.start + " " : "") +
            "★ " +
            done +
            " done + " +
            open +
            " open" +
            (r.count
              ? " / " +
                r.count +
                " · " +
                Math.max(0, r.count - done - open) +
                " left"
              : "")
          );
        })
        .join(" · ");
      const button = role(a.id, "", groups.get(a.group));
      button.addClass("emos-role-card");
      const heading = button.createSpan({ cls: "emos-role-heading" });
      heading.createEl("strong", { text: a.name });
      heading.createSpan({
        text: pause
          ? "Paused"
          : skip
            ? "Skipped"
            : count
              ? count + " planned"
              : "Undecided",
      });
      button.createSpan({
        cls: "emos-role-progress",
        text: progress + (ranges.length > 1 ? " · Set day" : ""),
      });
      button.createEl("small", {
        text: (last ? "Last Big Rock · " : "Tracking since ") + base,
      });
      if (!pause && a.stale && shift(base, a.stale) <= today())
        button.createSpan({ text: "Needs attention" });
      if (count > selected.length / 2)
        button.createSpan({
          text: count + " of " + selected.length + " planned tasks",
        });
    }
    role("", "Unassigned");
  } else {
    nav.hide();
    layout.addClass("emos-drill");
    if (!api.areas.length) state.area = "*";
  }
  const title = body.createDiv("emos-tools");
  if (!daily && api.areas.length)
    btn(title, "‹ Areas", back, "emos-back-areas");
  if (state.project)
    btn(title, "All projects", () => {
      state.project = "";
      draw();
    });
  if (!daily && state.area !== "*") {
    title.createEl("strong", { text: api.label(state.area) });
    if (
      state.area &&
      !plan.items.some((i) => i.areaAtSelection === state.area) &&
      !selected.some((x) => x.id === state.area)
    ) {
      if (Object.prototype.hasOwnProperty.call(plan.skipped, state.area))
        btn(title, "Undo skip · " + plan.skipped[state.area], () =>
          s.action(async () => {
            const skipped = { ...plan.skipped };
            delete skipped[state.area];
            await api.save({ ...plan, skipped });
          }),
        );
      else btn(title, "Skip week", () => reason(state.area, true));
    }
    for (const p of projects.filter(
      (p) => api.effective(p) === state.area && !p.tasks.some((t) => !t.done),
    ))
      btn(title, "+ " + p.title, () => taskDialog(s, p));
    btn(title, "Inbox ↗", () => go(0));
  }
  const byTask = new Map(
    [...api.weeks.values()]
      .filter((z) => !z.closed)
      .flatMap((z) =>
        z.items.map((i) => [i.taskId, { ...i, w: z.week }] as const),
      ),
  );
  function section(x: (typeof tasks)[number]) {
    const i = byTask.get(x.t.id);
    if (
      !reviewing &&
      i &&
      (i.w < w || (i.day && i.day < (daily ? today() : state.day)))
    )
      return "Overdue";
    if (reviewing)
      return x.item ? "This week" : api.waiting(x.t) ? "Waiting" : "";
    if (!daily)
      return x.item ? "This week" : api.waiting(x.t) ? "Waiting" : "Backlog";
    const booking = api.booking(x.p, x.t);
    if (booking && booking < today()) return "Overdue";
    if (booking === today() || api.due(x.p, x.t) || i?.day === today())
      return "Today";
    if (!api.waiting(x.t) && x.item?.bigRock && !i?.day)
      return "Suggested Big Rocks";
    return x.item ? "This week" : "";
  }
  for (const planned of daily
    ? ["Overdue", "Today", "Suggested Big Rocks", "This week"]
    : reviewing
      ? ["This week", "Waiting"]
      : ["Overdue", "This week", "Backlog", "Waiting"]) {
    const list = tasks.filter(
      (x) =>
        (!state.project || state.project === x.p.id) &&
        section(x) === planned &&
        (daily || state.area === "*" || state.area === x.id) &&
        match(x.p.title, x.t.title, api.label(x.id)),
    );
    const sectionTitle = body.createEl("h4", { text: planned });
    sectionTitle.createSpan({ text: String(list.length) });
    for (const { p, t, id } of list.slice(0, state.limit)) {
      const card = body.createDiv("emos-action");
      card.dataset.project = p.id;
      card.dataset.emosTask = t.id || p.id + ":" + t.line;
      card.style.setProperty("--emos", s.c.colors[p.q]!);
      const main = card.createDiv();
      main.createEl("small", {
        text: [
          "Q" + (p.q + 1),
          "Area · " + api.label(id, true),
          "Project · " + p.title,
          s.columnFor(t).name,
        ].join(" · "),
      });
      if (planned === "Suggested Big Rocks") {
        const a = api.areas.find((x) => x.id === id),
          r = a && cycle(a, today());
        const results = a
          ? api.results(a.since, today()).filter((e) => e.area === id && e.big)
          : [];
        main.createDiv({
          text:
            "★ Selected for this week · " +
            api.label(id) +
            (a && r
              ? " · " +
                results.filter((e) => e.at.slice(0, 10) >= r.start).length +
                "/" +
                r.count +
                " · " +
                (results.length
                  ? "Last ★ " + results.at(-1)!.at.slice(0, 10)
                  : "Tracking since " + a.since)
              : ""),
        });
      }
      if (
        [...api.weeks.values()].filter((z) =>
          z.changes.some(
            (c) =>
              c.item.taskId === t.id && c.item.bigRock && c.to !== "backlog",
          ),
        ).length >= 2
      )
        main.createDiv({ text: "Moved repeatedly · Split or replan" });

      btn(main, t.title, () => taskDialog(s, p, t), "emos-title");
      const done = () => s.action(() => s.task(p, t.title, t, 5));
      btn(card, "✓", done).ariaLabel = "Complete " + t.title;
      keys(card, {
        x: done,
        ArrowDown: () => moveFocus(body, "[data-emos-task]", 1),
        ArrowUp: () => moveFocus(body, "[data-emos-task]", -1),
      });
      if (reviewing && items.has(t.id)) {
        const i = items.get(t.id)!;
        btn(card, "Next week", () =>
          s.action(async () => {
            const bigRock = i.bigRock && (await ask(s.app, "Keep Big Rock?"));
            await api.choose(p, t, week(shift(state.day, 7)), {
              day: "",
              bigRock,
            });
          }),
        );
      }
      planControls(card, s, p, t, w);
    }
    if (list.length > state.limit)
      btn(body, "Show more · " + (list.length - state.limit), () => {
        const t = list[state.limit]!.t;
        state.limit += 80;
        draw();
        host
          .querySelector<HTMLElement>('[data-emos-task="' + t.id + '"] button')
          ?.focus();
      });
  }
}

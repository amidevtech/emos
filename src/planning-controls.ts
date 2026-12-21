import { field } from "./areas";
import type { Store } from "./store";
import { ask, btn, dialog, submit, taskDialog } from "./forms";
import { keys } from "./keyboard";
import { week, type Project, type Task } from "./model";
import { today, weekStart, shift } from "./planning";
function editDay(
  s: Store,
  t: Task,
  w: string,
  day: string,
  save: (day: string) => Promise<void>,
) {
  const m = dialog(s.app, t.title);
  const input = field(m.contentEl, "Planned day", day, "date");
  input.min = weekStart(w);
  input.max = shift(input.min, 6);
  submit(m, s, "Save", () => save(input.value));
  input.focus();
}

export function taskPlanning(el: HTMLElement, s: Store, p: Project, t: Task) {
  const group = el.createEl("fieldset", { cls: "emos-task-planning" });
  group.createEl("legend", { text: "Planning" });
  if (!t.id) {
    group.createEl("small", { text: "Assign an ID and save to plan this task." });
    return;
  }
  const actions = group.createDiv("emos-tools");
  function render(): HTMLButtonElement {
    actions.empty();
    const [plan] = s.plan.find(t.id);
    const item = plan?.items.find((i) => i.taskId === t.id);
    const w = plan?.week ?? week(today());
    const closed = Boolean(s.plan.get(w).closed);
    const membership = btn(
      actions,
      item ? "Remove from week" : "Add to week",
      () => {
        membership.disabled = day.disabled = true;
        s.action(async () => {
          try {
            await s.plan.choose(p, t, w, item ? null : { day: "" });
          } finally {
            const updated = render();
            if (updated.isConnected) updated.focus();
          }
        });
      },
    );
    const day = btn(actions, item?.day || "Set day", () =>
      editDay(s, t, w, item?.day ?? "", async (value) => {
        await s.plan.choose(p, t, w, { day: value });
        render();
      }),
    );
    if (item?.day) day.ariaLabel = "Edit planned day " + item.day;
    membership.disabled = day.disabled = closed;
    return membership;
  }
  render();
}

export function planControls(
  card: HTMLElement,
  s: Store,
  p: Project,
  t: Task,
  w: string,
  { compact = false, showWeekActions = true } = {},
) {
  const api = s.plan,
    old = api.find(t.id)[0],
    prev = old?.items.find((i) => i.taskId === t.id),
    item = old?.week === w ? prev : undefined;
  const actions = card.createDiv("emos-tools");
  if (showWeekActions && old && old.week !== w)
    actions.createEl("small", { text: "Planned · " + old.week });
  async function choose(day: string, remove = false) {
    if (!t.id) {
      taskDialog(s, p, t);
      return;
    }
    const dest = day ? week(day) : w;
    if (
      old &&
      old.week !== dest &&
      !(await ask(s.app, "Move " + old.week + " → " + dest + "?"))
    )
      return;
    await api.choose(p, t, dest, remove ? null : { day });
  }
  const wAction = () => s.action(() => choose(item?.day || "", !!item));
  if (showWeekActions)
    btn(actions, item ? "Remove from week" : "Add to week", wAction);
  let tools = actions;
  if (compact) {
    const menu = actions.createEl("details", { cls: "emos-week-options" });
    menu.createEl("summary", {
      text: "More",
      attr: { "aria-label": "More actions for " + t.title },
    });
    tools = menu.createDiv("emos-tools");
  }
  const now = () =>
    s.action(() => choose(prev?.day === today() ? "" : today()));
  const details = () => editDay(s, t, w, item?.day ?? "", choose);
  if (showWeekActions)
    btn(tools, item?.day || "Set day", details, "emos-plan-open");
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
  if (!actions.childElementCount) actions.remove();
  keys(card, {
    f: follow,
    w: showWeekActions ? wAction : undefined,
    t: showWeekActions ? now : undefined,
    p: showWeekActions ? details : undefined,
  });
}

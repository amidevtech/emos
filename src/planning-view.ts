import { drop } from "./drag";
import { review } from "./review";
import { field } from "./areas";
import type { Store } from "./store";
import { ask, btn, dialog, open, submit } from "./forms";
import { week } from "./model";
import { today, monday, shift } from "./planning";
import { taskList } from "./planning-tasks";
import { todayView } from "./today-view";
export class PlanState {
  day = monday(today());
  mode = "Week";
}
export function planningView(
  root: HTMLElement,
  s: Store,
  state: PlanState,
  draw: () => void,
  go: (mode: number, id?: string) => void,
  filter: string,
) {
  const daily = state.mode === "Today";
  const start = daily ? monday(today()) : monday(state.day);
  const w = week(start),
    plan = s.plan.get(w);
  const el = root.createDiv("emos-plan"),
    bar = el.createDiv("emos-tools");
  for (const mode of ["Week", "Today", "Review"])
    btn(
      bar,
      mode,
      () => {
        state.mode = mode;
        draw();
      },
      mode === state.mode ? "mod-cta" : "",
    );
  bar.createEl("strong", {
    text: daily ? today() : start + " – " + shift(start, 6),
  });
  if (!daily)
    for (const n of [-7, 0, 7])
      btn(bar, n === 0 ? "Current week" : n < 0 ? "‹" : "›", () => {
        state.day = n ? shift(start, n) : monday(today());
        draw();
      });
  btn(bar, "Open week plan note", () =>
    s.action(async () => {
      const path = s.plan.path("weeks/" + w);
      if (!s.file(path)) await s.plan.save(s.plan.get(w));
      open(s, path);
    }),
  );
  btn(bar, "Matrix ↗", () => go(1));
  for (const key of s.data.uncertain ?? []) {
    const [pid, tid] = key.split(":");
    const p = s.workItems.find((x) => x.id === pid),
      t = p?.tasks.find((x) => x.id === tid);
    if (p && t)
      btn(el, "Confirm change date · " + t.title, () => {
        const m = dialog(s.app, "Task changed while offline");
        const day = field(m.contentEl, "Actual date", today(), "date");
        submit(m, s, "Confirm", () => s.confirmDate(p, t, day.value));
      });
  }
  if (daily) {
    todayView(el, s, filter);
    return;
  }
  if (state.mode === "Review" || plan.closed) {
    review(el, s, start, plan, filter, () => go(0));
    return;
  }
  for (const item of plan.items) {
    const p = s.workItems.find((p) => p.id === item.projectId);
    if (!p?.tasks.some((t) => t.id === item.taskId))
      btn(el, "Missing task · " + (item.title || item.taskId), () =>
        p ? s.inspect(p) : go(1),
      );
  }
  const board = el.createDiv("emos-week-board");
  for (const group of s.plan.weekGroups(w, filter, true)) {
    const section = board.createDiv("emos-week-area");
    section.createEl("h3", { text: group.name });
    const lanes = section.createDiv("emos-week-lanes");
    for (const planned of [false, true]) {
      const lane = lanes.createDiv("emos-week-lane");
      if (planned) lane.addClass("emos-week-selected");
      lane.createEl("h4", {
        text: planned ? "Planned this week" : "Available tasks",
      });
      taskList(
        lane,
        s,
        planned ? group.planned : group.available,
        w,
        planned
          ? "Drop here to plan for this week"
          : "Drop here to return to available tasks",
      );
      drop(
        lane,
        s,
        ({ p, t }) => {
          if (!p || !t?.id || t.done || p.closed) return false;
          const sameArea = s.plan.effective(p, t) === group.id;
          if (!p.single && !sameArea) return false;
          if (
            !sameArea &&
            group.id &&
            !s.plan.areas.some((a) => a.id === group.id && !a.archived)
          )
            return false;
          const selected = s.plan.find(t.id)[0]?.week === w;
          return !sameArea || planned !== selected;
        },
        ({ p, t }) =>
          s.action(async () => {
            if (!p || !t) return;
            const previous = s.plan.find(t.id)[0];
            const fromOtherWeek = previous && previous.week !== w;
            if (
              planned &&
              fromOtherWeek &&
              !(await ask(s.app, "Move " + previous.week + " → " + w + "?"))
            )
              return;
            // A task available here may already be scheduled in a different week.
            const dest = !planned && fromOtherWeek ? previous.week : w;
            const keep = planned || !!fromOtherWeek;
            const day =
              previous?.week === dest
                ? previous.items.find((i) => i.taskId === t.id)?.day
                : "";
            await s.plan.choose(
              p,
              t,
              dest,
              keep ? { day: day || "" } : null,
              group.id,
            );
          }),
      );
    }
  }
}

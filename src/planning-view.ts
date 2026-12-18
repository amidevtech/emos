import { review } from "./review";
import { field } from "./areas";
import type { Store } from "./store";
import { btn, dialog, submit } from "./forms";
import { week } from "./model";
import { today, monday, shift } from "./planning";
import { taskList } from "./planning-tasks";
import { todayView } from "./today-view";
export class PlanState {
  day = monday(today());
  mode = "Week";
  expanded = new Set<string>();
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
  if (state.mode === "Review" || plan.closed) {
    review(el, s, start, plan, filter);
    return;
  }
  if (daily) {
    todayView(el, s, filter);
    return;
  }
  for (const item of plan.items) {
    const p = s.workItems.find((p) => p.id === item.projectId);
    if (!p?.tasks.some((t) => t.id === item.taskId))
      btn(el, "Missing task · " + (item.title || item.taskId), () =>
        p ? s.inspect(p) : go(1),
      );
  }
  for (const group of s.plan.weekGroups(w, filter)) {
    const section = el.createDiv("emos-week-area");
    section.createEl("h3", { text: group.name });
    section.createEl("h4", { text: "Planned this week" });
    taskList(section, s, group.planned, w, "No tasks planned this week.");
    const candidates = section.createEl("details");
    candidates.open = state.expanded.has(group.id);
    candidates.ontoggle = () => {
      if (candidates.open) state.expanded.add(group.id);
      else state.expanded.delete(group.id);
    };
    candidates.createEl("summary", { text: "Choose tasks" });
    // Render candidates on demand so the week remains quick to open.
    let rendered = false;
    const render = () => {
      if (rendered || !candidates.open) return;
      rendered = true;
      taskList(candidates, s, group.available, w, "No available tasks.");
    };
    candidates.addEventListener("toggle", render);
    render();
  }
}

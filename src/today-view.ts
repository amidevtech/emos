import type { Store } from "./store";
import { today } from "./planning";
import { week } from "./model";
import { taskList } from "./planning-tasks";
export function todayView(el: HTMLElement, s: Store, filter: string) {
  const day = today(),
    w = week(day);
  const tasks = s.plan
    .weekGroups(w, filter)
    .flatMap((g) => [...g.planned, ...g.available])
    .filter((x) => !x.t.done);
  const scheduled = (x: (typeof tasks)[number]) => {
    const plan = s.plan.find(x.t.id)[0];
    return plan?.items.find((i) => i.taskId === x.t.id)?.day || "";
  };
  const due = tasks.filter(
    (x) =>
      scheduled(x) === day ||
      s.plan.booking(x.p, x.t) === day ||
      s.plan.due(x.p, x.t),
  );
  const overdue = tasks.filter(
    (x) =>
      !due.includes(x) &&
      [scheduled(x), s.plan.booking(x.p, x.t)].some((d) => d && d < day),
  );
  el.createEl("h3", { text: "Today" });
  taskList(el, s, due, w, "No tasks scheduled for today.");
  el.createEl("h3", { text: "Overdue" });
  taskList(el, s, overdue, w, "No overdue tasks.");
}

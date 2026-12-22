import type { Store } from "./store";
import { today, type PlannedTask } from "./planning";
import { order, week } from "./model";
import { taskList } from "./planning-tasks";
import { personIn, readPeople } from "./people";

export function todaySections(s: Store, day: string, filter = "") {
  const followUps: PlannedTask[] = [], scheduled: PlannedTask[] = [],
    overdue: PlannedTask[] = [], doing: PlannedTask[] = [];
  const query = filter.toLowerCase();
  const people = query ? readPeople(s) : [];
  for (const p of s.kanbanItems)
    for (const t of p.tasks) {
      if (t.done) continue;
      const { owner, reason, follow } = s.plan.detail(p, t);
      if (query && ![
        p.title, t.title, s.plan.label(s.plan.effective(p, t)),
        owner && personIn(s, owner, p.path, people).label, reason, follow,
      ].join(" ").toLowerCase().includes(query)) continue;

      const item = s.plan.find(t.id)[0]?.items.find((i) => i.taskId === t.id);
      const task = { p, t, item };
      if (s.plan.due(p, t, day)) followUps.push(task);
      else if (item?.day === day) scheduled.push(task);
      else if (item?.day && item.day < day) overdue.push(task);
      else if (s.plan.role(t) === "Doing") doing.push(task);
    }
  followUps.sort((a, b) =>
    s.plan.detail(a.p, a.t).follow!.localeCompare(s.plan.detail(b.p, b.t).follow!) ||
    order(a.p, b.p),
  );
  return [
    { title: "Follow-ups due", tasks: followUps, empty: "" },
    { title: "Today", tasks: scheduled, empty: "No tasks scheduled for today." },
    { title: "Overdue", tasks: overdue, empty: "No overdue tasks." },
    { title: "In progress", tasks: doing, empty: "" },
  ];
}

export function todayView(el: HTMLElement, s: Store, filter: string) {
  const day = today();
  for (const { title, tasks, empty } of todaySections(s, day, filter)) {
    if (!tasks.length && !empty) continue;
    el.createEl("h3", { text: title });
    taskList(el, s, tasks, week(day), empty, false, title === "Follow-ups due");
  }
}

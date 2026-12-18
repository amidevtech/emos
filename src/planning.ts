import {
  check,
  stamp,
  uid,
  week,
  fields,
  type Project,
  type Task,
} from "./model";
import type { Store, Write } from "./store";
export const today = () => stamp().slice(0, 10);
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export function monday(d: string) {
  return shift(d, -((new Date(d).getUTCDay() + 6) % 7));
}
export const validDay = (d: string) =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  shift(d, 0) === d;
export type Goal = {
  from: string;
  count: number;
  period: number;
  anchor: string;
};
export type Area = {
  id: string;
  name: string;
  code: string;
  goals: Goal[];
  since: string;
  pause: string;
  stale: number;
  archived?: boolean;
};
export type Detail = {
  area?: string;
  booking?: string;
  start?: string;
  end?: string;
  url?: string;
  owner?: string;
  since?: string;
  reason?: string;
  follow?: string;
  contacts?: string[];
};
function validateDetail(d: Detail) {
  check([d.since, d.follow, d.booking].every((x) => !x || validDay(x)));
  check(
    [d.start, d.end].every((x) => !x || /^([01]\d|2[0-3]):[0-5]\d$/.test(x)) &&
      (!d.end || (!!d.start && d.end > d.start)) &&
      (!d.start || d.booking),
    "Check reservation date and hours",
  );
  check(!d.url || /^https:\/\/[^/\s]+/i.test(d.url), "Use an HTTPS event link");
}
export const area = (name: string, code = "", count = 0, period = 7): Area => ({
  id: uid(),
  name,
  code,
  since: today(),
  pause: "",
  stale: 0,
  goals: [{ from: monday(today()), count, period, anchor: monday(today()) }],
});
export function template() {
  return [
    area("FCM", "FCM", 2),
    area("OMTC Migracja do FCM", "OMTC", 1),
    area("PT-Link", "PTL", 1, 14),
    area("CRA", "CRA", 1),
    area("Security Leader", "SEC", 1),
    area("RTE", "RTE", 1, 14),
    area("People Leadership", "PPL", 2),
    area("Personal Development", "DEV", 1, 14),
  ];
}
const safe = (v: string) => typeof v === "string" && /^[\w-]+$/.test(v);
function unique(list: string[]) {
  check(
    new Set(list).size === list.length,
    "Duplicate ID, name or abbreviation",
  );
}
export function validateAreas(list: Area[]) {
  unique(list.map((a) => a.id));
  unique(list.map((a) => a.name.trim().toLowerCase()));
  unique(list.map((a) => a.code.trim().toLowerCase()).filter(Boolean));
  for (const a of list) {
    check(
      safe(a.id) &&
        a.name.trim() &&
        validDay(a.since) &&
        (!a.pause || validDay(a.pause)) &&
        Number.isSafeInteger(a.stale) &&
        a.stale >= 0 &&
        a.goals.length,
      "Check area name and dates",
    );
    for (const g of a.goals)
      check(
        validDay(g.from) &&
          validDay(g.anchor) &&
          monday(g.anchor) === g.anchor &&
          [7, 14, 0].includes(g.period) &&
          Number.isSafeInteger(g.count) &&
          g.count >= 0,
        "Check goal and Monday anchor",
      );
  }
}
export function weekStart(w: string) {
  const jan4 = w.slice(0, 4) + "-01-04";
  check(/^\d{4}-W\d{2}$/.test(w) && validDay(jan4), "Invalid ISO week");
  const day = shift(monday(jan4), (Number(w.slice(-2)) - 1) * 7);
  check(week(day) === w, "Invalid ISO week");
  return day;
}
export function fitsPeriod(
  x: { day: string; week: string },
  r: { start: string; end: string },
) {
  if (x.day) return x.day >= r.start && x.day <= r.end;
  const monday = weekStart(x.week);
  return monday >= r.start && shift(monday, 6) <= r.end;
}
export function planPath(root: string, path: string) {
  return (
    path.startsWith(root + "/") &&
    /^(areas|tasks\/[\w-]+|(?:weeks|events)\/\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3]))\.json$/.test(
      path.slice(root.length + 1),
    )
  );
}
type Details = Record<string, Detail>;
export type Item = {
  projectId: string;
  taskId: string;
  title?: string;
  areaAtSelection: string;
  bigRock: boolean;
  day: string;
  at: string;
};
export type Plan = {
  week: string;
  items: Item[];
  skipped: Record<string, string>;
  deferred: Record<string, string>;
  changes: { item: Item; to: string; at: string }[];
  matrix?: Record<string, { title: string; q: number; rank: number }>;
  resolved?: Record<string, string>;
  baseline?: Item[];
  closed?: string;
  report?: ReturnType<typeof import("./review").report>;
};
export type Result = {
  id: string;
  task: string;
  project: string;
  title: string;
  area: string;
  label: string;
  q: number;
  at: string;
  planned: string;
  big: boolean;
  done: boolean;
};
export function cycle(a: Area, d: string) {
  const g = a.goals.filter((x) => x.from <= d).at(-1);
  const period = g?.period ?? 7;
  const start =
    period === 0
      ? d.slice(0, 8) + "01"
      : period === 7
        ? monday(d)
        : shift(
            g!.anchor,
            14 *
              Math.floor((Date.parse(d) - Date.parse(g!.anchor)) / 1209600000),
          );
  const end = period
    ? shift(start, period - 1)
    : shift(shift(start, 32).slice(0, 8) + "01", -1);
  return { start, end, count: g?.count ?? 0 };
}
export class Planning {
  constructor(public s: Store) {}
  raw = new Map<string, string>();
  details = new Map<string, Details>();
  areas: Area[] = [];
  revision = 0;
  events = new Map<string, Result[]>();
  openRocks() {
    const outstanding = new Map<
      string,
      { area: string; day: string; week: string }
    >();
    const active = new Map(this.s.active.map((p) => [p.id, p]));
    for (const plan of this.weeks.values())
      if (!plan.closed)
        for (const item of plan.items) {
          if (!item.bigRock) continue;
          const p = active.get(item.projectId),
            t = p?.tasks.find((x) => x.id === item.taskId);
          if (p && t && !t.done)
            outstanding.set(t.id, {
              area: this.effective(p, t),
              day: item.day,
              week: plan.week,
            });
        }
    return [...outstanding.values()];
  }
  results(start: string, end: string) {
    const last = new Map<string, Result>();
    for (const [, events] of [...this.events].sort(([x], [y]) =>
      x.localeCompare(y),
    ))
      for (const e of events) {
        const date = e.at.slice(0, 10);
        if (date < start) continue;
        if (date > end && this.get(week(end)).closed) continue;
        if (!e.done) last.delete(e.task);
        else if (date <= end) last.set(e.task, e);
      }
    return [...last.values()].sort((a, b) => a.at.localeCompare(b.at));
  }
  completionWrites(old: Project, p: Project, at = stamp()) {
    const writes: Write[] = [];
    const before = new Map(old.tasks.map((t) => [t.id, t.done]));
    const w = week(at),
      events = [...(this.events.get(w) ?? [])];
    const n = events.length;
    for (const t of p.tasks) {
      if (!t.id || !before.has(t.id) || before.get(t.id) === t.done) continue;
      const area = this.effective(p, t),
        plan = this.find(t.id)[0],
        item = plan?.items.find((i) => i.taskId === t.id);
      events.push({
        id: uid(),
        task: t.id,
        project: p.id,
        title: t.title,
        area,
        label: this.label(area),
        q: p.q,
        at,
        planned: plan?.week ?? "",
        big: !!item?.bigRock,
        done: t.done,
      });
    }
    const details = { ...this.details.get(p.id) };
    let changed = false;
    for (const t of p.tasks) {
      const d = details[t.id];
      if (t.done && d?.follow) {
        details[t.id] = { ...d, follow: "" };
        changed = true;
      }
    }
    if (changed) writes.push(this.write("tasks/" + p.id, { tasks: details }));
    if (events.length !== n) writes.push(this.write("events/" + w, { events }));
    return writes;
  }
  weeks = new Map<string, Plan>();
  get(w: string): Plan {
    return (
      this.weeks.get(w) ?? {
        week: w,
        items: [],
        skipped: {},
        deferred: {},
        changes: [],
      }
    );
  }
  async save(plan: Plan) {
    check(!this.get(plan.week).closed, "Closed review");
    await this.s.start({
      operation: uid(),
      writes: [this.write("weeks/" + plan.week, plan)],
    });
  }
  private index?: Map<string, Plan[]>;
  find(id: string) {
    if (!this.index) {
      this.index = new Map();
      for (const x of this.weeks.values())
        if (!x.closed)
          for (const i of x.items) {
            const plans = this.index.get(i.taskId) ?? [];
            plans.push(x);
            this.index.set(i.taskId, plans);
          }
    }
    return this.index.get(id) ?? [];
  }
  async choose(
    p: Project,
    t: Task,
    w: string,
    item: Pick<Item, "day" | "bigRock"> | null,
  ) {
    this.s.guard(p);
    check(
      ![...this.s.errors.keys()].some((path) =>
        path.startsWith(this.path("weeks/").slice(0, -5)),
      ),
      "Resolve week file errors first",
    );
    check(t.id && p.tasks.includes(t) && !t.done && !p.closed);
    const plan = this.get(w),
      existing = this.find(t.id);
    check(
      !plan.closed && existing.length <= 1,
      "Check duplicate or closed plan",
    );
    const old = existing[0],
      prev = old?.items.find((i) => i.taskId === t.id);
    check(!prev || prev.projectId === p.id);
    check(
      !item?.day || (validDay(item.day) && week(item.day) === w),
      "Day outside week",
    );
    const writes: Write[] = [],
      at = stamp();
    if (item) {
      const id = this.effective(p, t),
        skipped = { ...plan.skipped };
      delete skipped[id];
      const items = plan.items.filter((i) => i.taskId !== t.id);
      items.push({
        ...item,
        projectId: p.id,
        taskId: t.id,
        at,
        title: t.title,
        areaAtSelection: id,
      });
      const deferred = { ...plan.deferred };
      delete deferred[p.id];
      writes.push(
        this.write("weeks/" + w, { ...plan, items, skipped, deferred }),
      );
    }
    if (old && prev && (!item || old.week !== w)) {
      check(item || old.week === w);
      writes.push(
        this.write("weeks/" + old.week, {
          ...old,
          items: old.items.filter((i) => i !== prev),
          changes: [
            ...old.changes,
            { item: prev, at, to: item ? w : "backlog" },
          ],
        }),
      );
    }
    if (writes.length) await this.s.start({ operation: uid(), writes });
  }
  path(key: string) {
    return this.s.c.planning + "/" + key + ".json";
  }
  matches(path: string) {
    return planPath(this.s.c.planning, path);
  }
  ingest(path: string, raw: string | null) {
    const key = path.slice(this.s.c.planning.length + 1, -5);
    if (key.startsWith("weeks/") || key.startsWith("events/"))
      weekStart(key.slice(-8));
    if (raw !== null && raw === this.raw.get(key)) return;
    this.index = undefined;
    this.revision++;
    if (raw === null) {
      this.raw.delete(key);
      if (key.startsWith("events/")) this.events.delete(key.slice(7));
      if (key.startsWith("weeks/")) this.weeks.delete(key.slice(6));
      if (key === "areas") this.areas = [];
      if (key.startsWith("tasks/")) this.details.delete(key.slice(6));
      return;
    }
    const d = JSON.parse(raw) as {
      schema: number;
      events: Result[];
      areas: Area[];
      tasks: Details;
    };
    check(d.schema === 1, "Unsupported planning schema");
    if (key === "areas") {
      validateAreas(d.areas);
      // Older files may still contain the removed group field.
      this.areas = d.areas.map((area: Area & { group?: string }) => {
        const current = { ...area };
        delete current.group;
        return current;
      });
    }
    if (key.startsWith("tasks/")) {
      for (const [id, v] of Object.entries(d.tasks)) {
        validateDetail(v);
        check(safe(id) && (!v.area || safe(v.area)));
      }
      this.details.set(key.slice(6), d.tasks);
    }
    if (key.startsWith("weeks/")) {
      const plan = JSON.parse(raw) as Plan;
      check(
        plan.week === key.slice(6) &&
          plan.deferred &&
          plan.skipped &&
          Array.isArray(plan.changes),
      );
      check(
        !plan.closed ||
          (plan.report &&
            Array.isArray(plan.report.rows) &&
            Array.isArray(plan.report.results) &&
            Array.isArray(plan.report.quadrants)),
        "Invalid frozen report",
      );
      check(
        plan.changes.every(
          (x) => safe(x.item.taskId) && validDay(x.at.slice(0, 10)),
        ) &&
          (!plan.baseline || Array.isArray(plan.baseline)),
      );
      unique(plan.items.map((i) => i.taskId));
      for (const i of plan.items)
        check(
          safe(i.taskId) &&
            safe(i.projectId) &&
            (!i.areaAtSelection || safe(i.areaAtSelection)) &&
            (!i.day || (validDay(i.day) && week(i.day) === plan.week)) &&
            typeof i.bigRock === "boolean",
        );
      this.weeks.set(plan.week, plan);
    }
    if (key.startsWith("events/")) {
      unique(d.events.map((e) => e.id));
      for (const e of d.events)
        check(
          safe(e.task) &&
            safe(e.project) &&
            validDay(e.at.slice(0, 10)) &&
            week(e.at) === key.slice(7),
        );
      this.events.set(key.slice(7), d.events);
    }
    this.raw.set(key, raw);
  }
  write(key: string, data: object): Write {
    const path = this.path(key);
    if (key.startsWith("weeks/") || key.startsWith("events/"))
      weekStart(key.slice(-8));
    check(!this.s.errors.has(path) && this.matches(path), "Check " + path);
    return {
      path,
      before: this.raw.get(key) ?? null,
      after: JSON.stringify({ schema: 1, ...data }, null, 2) + "\n",
    };
  }
  async saveAreas(areas: Area[]) {
    validateAreas(areas);
    await this.s.start({
      operation: uid(),
      writes: [this.write("areas", { areas })],
    });
  }
  role(t: Task) {
    return this.s.c.roles[this.s.columnFor(t).id];
  }
  waiting(t: Task) {
    return !t.done && ["Delegated", "Pending"].includes(this.role(t) ?? "");
  }
  booking(p: Project, t: Task) {
    return this.role(t) === "Calendar" ? this.detail(p, t).booking || "" : "";
  }
  due(p: Project, t: Task) {
    const d = this.detail(p, t);
    return this.waiting(t) && !!d.follow && d.follow <= today();
  }
  detail(p: Project, t: Task): Detail {
    return this.details.get(p.id)?.[t.id] ?? {};
  }
  async setDetail(p: Project, t: Task, d: Detail) {
    this.s.guard(p);
    check(t.id && p.tasks.includes(t));
    validateDetail(d);
    const tasks = { ...this.details.get(p.id) };
    if (Object.values(d).some(Boolean)) tasks[t.id] = d;
    else delete tasks[t.id];
    await this.s.start({
      operation: uid(),
      writes: [this.write("tasks/" + p.id, { tasks })],
    });
  }
  effective(p: Project, t?: Task) {
    return (t && this.detail(p, t).area) || p.area || "";
  }
  label(id: string, short = false) {
    const a = this.areas.find((x) => x.id === id);
    return a
      ? ((short && a.code) || a.name) + (a.archived ? " (archived)" : "")
      : id
        ? "Unknown · " + id
        : "Unassigned";
  }
  used(id: string) {
    return (
      [...this.s.files.values()].some((p) => p.area === id) ||
      [...this.raw].some(
        ([k, r]) => k !== "areas" && r.includes(JSON.stringify(id)),
      )
    );
  }
  async assign(list: Project[], id: string) {
    const writes = list
      .filter((p) => p.area !== id)
      .map((p) => {
        this.s.guard(p);
        return {
          path: p.path,
          before: p.raw,
          after: fields(p.raw, { emos_area: id ? JSON.stringify(id) : null }),
        };
      });
    if (!writes.length) return;
    if (writes.length > 1) {
      const path = "EMOS/Backups/" + uid() + "/areas.json",
        data = JSON.stringify(writes);
      await this.s.ensure(path);
      await this.s.vault.create(path, data);
      check((await this.s.read(path)) === data);
      this.s.data.areaBackup = path;
    }
    await this.s.start({ operation: uid(), writes });
  }
}

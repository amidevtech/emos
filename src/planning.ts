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
  group: string;
  goals: Goal[];
  since: string;
  pause: string;
  stale: number;
  archived?: boolean;
};
export type Detail = { area?: string };
export const area = (
  name: string,
  code = "",
  group = "",
  count = 0,
  period = 7,
): Area => ({
  id: uid(),
  name,
  code,
  group,
  since: today(),
  pause: "",
  stale: 0,
  goals: [{ from: monday(today()), count, period, anchor: monday(today()) }],
});
export function template() {
  return [
    area("FCM", "FCM", "Delivery", 2),
    area("OMTC Migracja do FCM", "OMTC", "Delivery", 1),
    area("PT-Link", "PTL", "Delivery", 1, 14),
    area("CRA", "CRA", "Delivery", 1),
    area("Security Leader", "SEC", "Leadership", 1),
    area("RTE", "RTE", "Leadership", 1, 14),
    area("People Leadership", "PPL", "Leadership", 2),
    area("Personal Development", "DEV", "Growth", 1, 14),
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
        typeof a.group === "string" &&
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
  baseline?: Item[];
  closed?: string;
};
export class Planning {
  constructor(public s: Store) {}
  raw = new Map<string, string>();
  details = new Map<string, Details>();
  areas: Area[] = [];
  revision = 0;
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
  find(id: string) {
    return [...this.weeks.values()].filter(
      (x) => !x.closed && x.items.some((i) => i.taskId === id),
    );
  }
  async choose(
    p: Project,
    t: Task,
    w: string,
    item: Pick<Item, "day" | "bigRock"> | null,
  ) {
    this.s.guard(p);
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
        areaAtSelection: id,
      });
      writes.push(this.write("weeks/" + w, { ...plan, items, skipped }));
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
    this.revision++;
    if (raw === null) {
      this.raw.delete(key);
      if (key.startsWith("weeks/")) this.weeks.delete(key.slice(6));
      if (key === "areas") this.areas = [];
      this.details.delete(key.slice(6));
      return;
    }
    const d = JSON.parse(raw) as {
      schema: number;
      areas: Area[];
      tasks: Details;
    };
    check(d.schema === 1, "Unsupported planning schema");
    if (key === "areas") {
      validateAreas(d.areas);
      this.areas = d.areas;
    }
    if (key.startsWith("tasks/")) {
      for (const [id, v] of Object.entries(d.tasks))
        check(safe(id) && (!v.area || safe(v.area)));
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
      unique(plan.items.map((i) => i.taskId));
      for (const i of plan.items)
        check(
          safe(i.taskId) &&
            safe(i.projectId) &&
            (!i.day || (validDay(i.day) && week(i.day) === plan.week)) &&
            typeof i.bigRock === "boolean",
        );
      this.weeks.set(plan.week, plan);
    }
    this.raw.set(key, raw);
  }
  write(key: string, data: object): Write {
    const path = this.path(key);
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
  detail(p: Project, t: Task): Detail {
    return this.details.get(p.id)?.[t.id] ?? {};
  }
  async setDetail(p: Project, t: Task, d: Detail) {
    this.s.guard(p);
    check(t.id && p.tasks.includes(t));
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

import { parseYaml, stringifyYaml } from "obsidian";
import {
  check,
  stamp,
  uid,
  week,
  visible,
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
export function areaFilePath(folder: string, path: string) {
  return (
    path.startsWith(folder + "/") &&
    /^(?:(?:index|area-[\w-]+)\.json|[^/.][^/]*\.md)$/.test(
      path.slice(folder.length + 1),
    )
  );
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
  private legacyAreas: Area[] = [];
  private areaFiles = new Map<string, Area>();
  private areaOrder?: string[];
  private notes = new Map<string, { area: Area; order: number }>();
  private legacy() {
    return this.areaOrder
      ? this.areaOrder.map((id) => {
          const a = this.areaFiles.get(id);
          check(a, "Missing legacy area " + id);
          return a;
        })
      : this.legacyAreas;
  }
  get areas() {
    const notes = [...this.notes.values()]
      .sort(
        (a, b) => a.order - b.order || a.area.name.localeCompare(b.area.name),
      )
      .map((n) => n.area);
    return [
      ...notes,
      ...this.legacy().filter((a) => !notes.some((n) => n.id === a.id)),
    ];
  }
  get needsAreaMigration() {
    return !!(this.areaOrder?.length || this.legacyAreas.length);
  }
  notePath(id: string) {
    return [...this.notes].find(([, n]) => n.area.id === id)?.[0];
  }
  projectAreaFields(id: string) {
    const path = this.notePath(id);
    return {
      emos_area: id ? JSON.stringify(id) : null,
      emos_area_link: path
        ? JSON.stringify("[[" + path.slice(0, -3) + "]]")
        : null,
    };
  }
  revision = 0;
  events = new Map<string, Result[]>();
  openRocks() {
    const outstanding = new Map<
      string,
      { area: string; day: string; week: string }
    >();
    const active = new Map(
      this.s.workItems.filter((p) => !p.closed).map((p) => [p.id, p]),
    );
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
    return (
      planPath(this.s.c.planning, path) ||
      areaFilePath(this.s.c.areasFolder, path)
    );
  }
  async loadFile(path: string, raw: string | null) {
    if (raw && path.endsWith(".md")) {
      const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
      const props = fm
        ? (parseYaml(fm[1]!) as Record<string, unknown> | null)
        : null;
      if (props?.emos_type === "area" && props.emos_id == null) {
        const after = raw.replace(
          /^(---\r?\n)/,
          (_, line: string) => line + "emos_id: " + uid() + line.slice(3),
        );
        await this.s.write({ path, before: raw, after });
        return;
      }
    }
    this.ingest(path, raw);
  }
  ingest(path: string, raw: string | null) {
    if (areaFilePath(this.s.c.areasFolder, path)) {
      if (path.endsWith(".md")) {
        this.notes.delete(path);
        this.raw.delete(path);
        this.revision++;
        if (!raw) return;
        const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
        if (!fm) return;
        const f = parseYaml(fm[1]!) as Record<string, unknown>;
        if (f?.emos_type !== "area") return;
        check(
          f.emos_name == null || typeof f.emos_name === "string",
          "Invalid area name",
        );
        const name = f.emos_name ?? path.split("/").at(-1)!.slice(0, -3);
        const a = area(name);
        Object.assign(a, {
          id: f.emos_id,
          code: f.emos_code ?? "",
          goals: f.emos_goals ?? a.goals,
          since: f.emos_since ?? today(),
          pause: f.emos_pause ?? "",
          stale: f.emos_stale ?? 0,
        });
        if (f.emos_archived) a.archived = true;
        validateAreas([a]);
        this.notes.set(path, {
          area: a,
          order: Number(f.emos_order ?? Number.MAX_SAFE_INTEGER),
        });
        this.raw.set(path, raw);
        return;
      }
      const name = path.slice(this.s.c.areasFolder.length + 1, -5);
      if (raw === null) {
        this.raw.delete(path);
        if (name === "index") this.areaOrder = undefined;
        else this.areaFiles.delete(name.slice(5));
      } else {
        const data = JSON.parse(raw) as {
          schema: number;
          order?: string[];
          area?: Area;
        };
        check(data.schema === 1);
        if (name === "index") {
          check(Array.isArray(data.order) && data.order.every(safe));
          unique(data.order);
          this.areaOrder = data.order;
        } else {
          check(
            data.area && data.area.id === name.slice(5),
            "Area ID must match its filename",
          );
          validateAreas([data.area]);
          this.areaFiles.set(data.area.id, data.area);
        }
        this.raw.set(path, raw);
      }
      this.revision++;
      return;
    }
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
      if (key === "areas") this.legacyAreas = [];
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
      this.legacyAreas = ("migratedToNotes" in d ? [] : d.areas).map(
        (area: Area & { group?: string }) => {
          const current = { ...area };
          delete current.group;
          return current;
        },
      );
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
    check(
      ![...this.s.errors.keys()].some((path) =>
        areaFilePath(this.s.c.areasFolder, path),
      ),
      "Resolve Area file errors first",
    );
    const writes: Write[] = [],
      reserved = new Set<string>(),
      destinations = new Map<string, string>();
    for (const [order, a] of areas.entries()) {
      const stem =
        a.name
          .replace(/[\\/:*?"<>|#[\]^]/g, " ")
          .trim()
          .replace(/^[.]+|[. ]+$/g, "") || "Area";
      let path = this.notePath(a.id);
      if (!path) {
        path = this.s.c.areasFolder + "/" + stem + ".md";
        if (this.s.file(path) || reserved.has(path.toLowerCase()))
          path = path.slice(0, -3) + "-" + a.id + ".md";
      }
      reserved.add(path.toLowerCase());
      destinations.set(a.id, path);
      const before = this.raw.get(path) ?? null;
      const old = this.notes.get(path);
      if (
        old &&
        old.order === order &&
        JSON.stringify(old.area) === JSON.stringify(a)
      )
        continue;
      const fm =
        before && /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(before);
      const props = fm ? (parseYaml(fm[1]!) as Record<string, unknown>) : {};
      const metadata = {
        ...props,
        emos_type: "area",
        emos_id: a.id,
        emos_name: a.name,
        emos_order: order,
        emos_code: a.code,
        emos_since: a.since,
        emos_goals: a.goals,
        emos_pause: a.pause,
        emos_stale: a.stale,
        emos_archived: !!a.archived,
      };
      const after =
        "---\n" +
        stringifyYaml(metadata).trimEnd() +
        "\n---\n" +
        (fm ? before.slice(fm[0].length) : "\n# " + a.name + "\n");
      writes.push({ path, before, after });
    }
    for (const [path, n] of this.notes)
      if (!areas.some((a) => a.id === n.area.id))
        writes.push({
          path,
          before: this.raw.get(path)!,
          after: "",
          removeArea: true,
        });
    if (this.needsAreaMigration) {
      for (const p of this.s.projects) {
        const path = p.area && destinations.get(p.area);
        if (path)
          writes.push({
            path: p.path,
            before: p.raw,
            after: fields(p.raw, {
              emos_area_link: JSON.stringify("[[" + path.slice(0, -3) + "]]"),
            }),
          });
      }
    }
    if (this.legacyAreas.length)
      writes.push(
        this.write("areas", { areas: this.legacyAreas, migratedToNotes: true }),
      );
    if (this.areaOrder?.length) {
      const path = this.s.c.areasFolder + "/index.json";
      writes.push({
        path,
        before: this.raw.get(path)!,
        after: JSON.stringify({ schema: 1, order: [] }),
      });
    }
    if (writes.length) await this.s.start({ operation: uid(), writes });
  }
  async copyAreasTo(folder: string) {
    if (this.needsAreaMigration) await this.saveAreas(this.areas);
    const files = [...this.raw]
      .filter(([path]) => this.notes.has(path))
      .map(([path, content]) => ({
        source: path,
        path: folder + path.slice(this.s.c.areasFolder.length),
        content,
      }));
    for (const { source, path, content } of files) {
      check(
        (await this.s.read(source)) === content,
        "Area files changed. Rebuild index and retry.",
      );
      const existing = await this.s.read(path);
      check(
        existing === null || existing === content,
        "Area file already exists at " + path,
      );
    }
    for (const { path, content } of files) {
      if ((await this.s.read(path)) === null) {
        await this.s.ensure(path);
        await this.s.vault.create(path, content);
      }
      check((await this.s.read(path)) === content, "Could not verify " + path);
    }
    const writes: Write[] = [];
    for (const project of this.s.projects) {
      const source = project.area && this.notePath(project.area);
      if (!source) continue;
      const link = folder + source.slice(this.s.c.areasFolder.length, -3);
      const after = fields(project.raw, {
        emos_area_link: JSON.stringify("[[" + link + "]]"),
      });
      if (after !== project.raw)
        writes.push({ path: project.path, before: project.raw, after });
    }
    if (writes.length) await this.s.start({ operation: uid(), writes });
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
      this.s.workItems.some((p) => p.area === id) ||
      [...this.raw].some(
        ([k, r]) =>
          k !== "areas" &&
          !areaFilePath(this.s.c.areasFolder, k) &&
          r.includes(JSON.stringify(id)),
      )
    );
  }
  areaProjectWrites(changes: { project: Project; area: string }[]): Write[] {
    const affected = new Set(
      changes.flatMap((c) => [c.project.area || "", c.area]).filter(Boolean),
    );
    const projects = new Map(
      this.s.projects.map((p) => [
        p.id,
        { path: p.path, title: p.title, area: p.area || "" },
      ]),
    );
    for (const { project, area } of changes)
      projects.set(project.id, {
        path: project.path,
        title: project.title,
        area,
      });
    const writes: Write[] = [];
    for (const id of affected) {
      const path = this.notePath(id);
      check(path, "Area note missing: " + id);
      const before = this.raw.get(path);
      check(
        before !== undefined && !this.s.errors.has(path),
        "Area note needs review: " + path,
      );
      const nl = before.includes("\r\n") ? "\r\n" : "\n";
      const lines = before.split(/\r?\n/),
        start = "<!-- emos:projects -->",
        end = "<!-- emos:projects-end -->";
      const open = lines.indexOf(start),
        close = lines.indexOf(end);
      check(
        (open < 0 && close < 0) ||
          (open >= 0 &&
            close > open &&
            open === lines.lastIndexOf(start) &&
            close === lines.lastIndexOf(end)),
        "Check project list markers in " + path,
      );
      const links = [...projects.values()]
        .filter((p) => p.area === id)
        .map(
          (p) =>
            "- [[" +
            p.path.slice(0, -3) +
            "|" +
            p.title.replace(/[\]|\n]/g, " ") +
            "]]",
        );
      if (open >= 0) lines.splice(open, close - open + 1, start, ...links, end);
      else {
        const headings = visible(lines).flatMap((line, i) =>
          /^## Projects\s*$/.test(line) ? [i] : [],
        );
        check(headings.length <= 1, "Multiple Projects sections in " + path);
        if (headings.length) {
          let pos = headings[0]! + 1;
          while (pos < lines.length && !/^#{1,2}\s/.test(visible(lines)[pos]!))
            pos++;
          while (pos > headings[0]! + 1 && !lines[pos - 1]!.trim()) pos--;
          lines.splice(pos, 0, "", start, ...links, end, "");
        } else {
          while (lines.length && !lines.at(-1)?.trim()) lines.pop();
          lines.push("", "## Projects", "", start, ...links, end, "");
        }
      }
      const after = lines.join(nl);
      if (after !== before) writes.push({ path, before, after });
    }
    return writes;
  }
  async assign(list: Project[], id: string) {
    const writes: Write[] = list
      .filter((p) => p.area !== id)
      .map((p) => {
        this.s.guard(p);
        return {
          path: p.path,
          before: p.raw,
          after: fields(p.raw, this.projectAreaFields(id)),
        };
      });
    if (!writes.length) return;
    writes.push(
      ...this.areaProjectWrites(
        list
          .filter((p) => p.area !== id)
          .map((project) => ({ project, area: id })),
      ),
    );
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

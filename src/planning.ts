import { clearSingleArea } from "./standalone";
import { writeTaskMetadata } from "./task-metadata";
import { planningNote, readPlanningNote } from "./planning-note";
import { parseYaml, stringifyYaml } from "obsidian";
import {
  check,
  stamp,
  taskLine,
  uid,
  week,
  visible,
  fields,
  linesOf,
  type Project,
  type Task,
} from "./model";
import type { Store, Write } from "./store";
export const today = () => stamp().slice(0, 10);
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export function addWorkingDays(day: string, n: number): string {
  const step = Math.sign(n);
  for (let remaining = Math.abs(n); remaining > 0;) {
    day = shift(day, step);
    const weekday = new Date(day).getUTCDay();
    if (weekday !== 0 && weekday !== 6) remaining--;
  }
  return day;
}
export function monday(d: string) {
  return shift(d, -((new Date(d).getUTCDay() + 6) % 7));
}
export const validDay = (d: string) =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  shift(d, 0) === d;
export type Area = {
  id: string;
  name: string;
  code: string;
  archived?: boolean;
};
export type Detail = {
  // Empty legacy values inherit the project area. Null explicitly clears it.
  area?: string | null;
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
function record(value: unknown) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validateDetail(d: Detail) {
  check(
    record(d) &&
      [
        d.owner,
        d.reason,
        d.since,
        d.follow,
        d.booking,
        d.start,
        d.end,
        d.url,
      ].every((v) => v === undefined || typeof v === "string"),
    "Invalid task details",
  );
  check(
    d.contacts === undefined ||
      (Array.isArray(d.contacts) &&
        d.contacts.every((v) => typeof v === "string" && validDay(v))),
    "Invalid contact history",
  );
  check([d.since, d.follow, d.booking].every((x) => !x || validDay(x)));
  check(
    [d.start, d.end].every((x) => !x || /^([01]\d|2[0-3]):[0-5]\d$/.test(x)) &&
      (!d.end || (!!d.start && d.end > d.start)) &&
      (!d.start || d.booking),
    "Check reservation date and hours",
  );
  check(!d.url || /^https:\/\/[^/\s]+/i.test(d.url), "Use an HTTPS event link");
}
export const area = (name: string, code = ""): Area => ({
  id: uid(),
  name,
  code,
});
export const managerRoles = [
  {
    name: "Delivery",
    code: "DL",
    focus: "Product outcomes and delivery commitments",
  },
  {
    name: "People",
    code: "PE",
    focus: "Coaching, feedback and team development",
  },
  {
    name: "Org Change",
    code: "OC",
    focus: "Processes and how teams work together",
  },
  {
    name: "Self Development",
    code: "SD",
    focus: "Sharpen the saw through learning, reflection and renewal",
  },
];
export function managerStarter(existing: Area[] = []) {
  const names = new Set(existing.map((a) => a.name.trim().toLowerCase()));
  const codes = new Set(existing.map((a) => a.code.trim().toLowerCase()));
  return managerRoles
    .filter((role) => !names.has(role.name.toLowerCase()))
    .map((role) =>
      area(role.name, codes.has(role.code.toLowerCase()) ? "" : role.code),
    );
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
  for (const a of list)
    check(safe(a.id) && a.name.trim(), "Check area name and ID");
}

export function weekStart(w: string) {
  const jan4 = w.slice(0, 4) + "-01-04";
  check(/^\d{4}-W\d{2}$/.test(w) && validDay(jan4), "Invalid ISO week");
  const day = shift(monday(jan4), (Number(w.slice(-2)) - 1) * 7);
  check(week(day) === w, "Invalid ISO week");
  return day;
}
export function areaFilePath(folder: string, path: string) {
  return (
    path.startsWith(folder + "/") &&
    /^(?:[^/.][^/]*\.md)$/.test(path.slice(folder.length + 1))
  );
}
export function planPath(root: string, path: string) {
  return (
    path.startsWith(root + "/") &&
    /^(?:tasks\/[\w-]+|(?:weeks|events)\/\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3]))\.md$/.test(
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
  bigRock?: boolean;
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
  big?: boolean;
  done: boolean;
};
function validResult(e: Result) {
  return (
    record(e) &&
    safe(e.id) &&
    safe(e.task) &&
    safe(e.project) &&
    typeof e.done === "boolean" &&
    typeof e.title === "string" &&
    typeof e.label === "string" &&
    typeof e.at === "string" &&
    validDay(e.at.slice(0, 10)) &&
    Number.isInteger(e.q) &&
    e.q >= 0 &&
    e.q < 4
  );
}
export type PlannedTask = { p: Project; t: Task; item?: Item };
export type WeekGroup = {
  id: string;
  name: string;
  planned: PlannedTask[];
  available: PlannedTask[];
};
export class Planning {
  constructor(public s: Store) {}
  raw = new Map<string, string>();
  private details = new Map<string, Details>();
  private notes = new Map<string, { area: Area; order: number }>();
  get areas() {
    return [...this.notes.values()]
      .sort(
        (a, b) => a.order - b.order || a.area.name.localeCompare(b.area.name),
      )
      .map((n) => n.area);
  }
  notePath(id: string) {
    return [...this.notes].find(([, n]) => n.area.id === id)?.[0];
  }
  areaReference(id: string) {
    const path = this.notePath(id);
    return path ? "[[" + path.slice(0, -3) + "]]" : id;
  }
  resolveArea(reference?: string, source = "") {
    if (!reference?.startsWith("[[")) return reference || "";
    const link = reference.slice(2, -2).split("|")[0]!;
    const path =
      this.s.app.metadataCache?.getFirstLinkpathDest(link, source)?.path ??
      (link.endsWith(".md") ? link : link + ".md");
    return this.notes.get(path)?.area.id ?? "";
  }
  projectAreaFields(id: string) {
    return {
      emos_area: id ? JSON.stringify(this.areaReference(id)) : null,
      emos_area_link: null,
    };
  }
  async migrateAreaLinks(folder = this.s.c.areasFolder) {
    this.s.guard();
    const writes = new Map<string, Write>();
    const getLink = (id: string) => {
      const path = this.notePath(id);
      return path && "[[" + folder + path.slice(this.s.c.areasFolder.length, -3) + "]]";
    };
    for (const p of [...this.s.workItems].sort((a, b) => b.first - a.first)) {
      let after = writes.get(p.path)?.after ?? p.raw;
      if (p.single) {
        const t = p.tasks[0]!;
        const detail = this.detail(p, t);
        const area = this.effective(p, t);
        const link = area ? getLink(area) : undefined;
        if (area && !link) continue;
        if (link || p.area || detail.area === null) {
          after = writeTaskMetadata({ ...p, raw: after }, t, {
            ...detail, area: link ?? detail.area,
          });
          after = linesOf(after, (lines) => {
            lines[p.first] = clearSingleArea(lines[p.first]!);
          });
        }
      } else if (p.area) {
        const link = getLink(p.area);
        if (!link) continue;
        after = fields(after, { emos_area: JSON.stringify(link), emos_area_link: null });
      }
      if (after !== p.raw) writes.set(p.path, { path: p.path, before: p.raw, after });
    }
    if (writes.size) await this.s.start({ operation: uid(), writes: [...writes.values()] });
    return writes.size;
  }
  revision = 0;
  events = new Map<string, Result[]>();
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
        plan = this.find(t.id)[0];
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
        done: t.done,
      });
    }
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
  async save(plan: Plan, expected?: string | null) {
    if (expected !== undefined)
      check(
        (this.raw.get(this.path("weeks/" + plan.week)) ?? null) === expected,
        "Week changed. Reopen the review and try again.",
      );
    if (plan.closed)
      check(
        ![...this.s.errors.keys()].some((path) =>
          path.startsWith(this.s.c.planning + "/events/"),
        ),
        "Resolve task history errors before closing a week.",
      );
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
  weekGroups(w: string, filter = "", showEmpty = false): WeekGroup[] {
    const selected = new Map(this.get(w).items.map((i) => [i.taskId, i]));
    const groups = new Map<string, WeekGroup>();
    const add = (id: string) => {
      let group = groups.get(id);
      if (!group) {
        group = { id, name: this.label(id), planned: [], available: [] };
        groups.set(id, group);
      }
      return group;
    };
    for (const a of this.areas) if (!a.archived) add(a.id);
    for (const p of this.s.workItems)
      for (const t of p.tasks) {
        const item = selected.get(t.id);
        if (!item && (p.closed || t.done)) continue;
        const id = this.effective(p, t);
        const text = [p.title, t.title, this.label(id)].join(" ").toLowerCase();
        if (!text.includes(filter.toLowerCase())) continue;
        const group = add(id);
        (item ? group.planned : group.available).push({ p, t, item });
      }
    if (showEmpty || !filter) add("");
    return [...groups.values()].filter(
      (g) => showEmpty || !filter || g.planned.length || g.available.length,
    );
  }
  unfinished(plan: Plan) {
    const projects = new Map(this.s.workItems.map((p) => [p.id, p]));
    return plan.items.flatMap((item) => {
      const p = projects.get(item.projectId);
      const t = p?.tasks.find((task) => task.id === item.taskId);
      return p && t && !t.done ? [{ p, t, item }] : [];
    });
  }
  async carryOver(w: string) {
    this.s.guard();
    check(
      ![...this.s.errors.keys()].some((path) =>
        path.startsWith(this.s.c.planning + "/weeks/"),
      ),
      "Resolve week file errors first",
    );
    const source = this.get(w);
    const nextWeek = week(shift(weekStart(w), 7));
    const target = this.get(nextWeek);
    check(!source.closed, "This week is closed");
    check(!target.closed, "Next week " + nextWeek + " is closed");
    const moved = this.unfinished(source);
    if (!moved.length) return;
    const ids = new Set(moved.map(({ item }) => item.taskId));
    check(ids.size === moved.length && moved.every(({ t }) => this.find(t.id).length === 1),
      "Resolve duplicate weekly commitments first");
    const at = stamp();
    const skipped = { ...target.skipped }, deferred = { ...target.deferred };
    const items = moved.map(({ p, t, item }) => {
      const areaAtSelection = this.effective(p, t);
      delete skipped[areaAtSelection];
      delete deferred[p.id];
      return { ...item, at, title: t.title, day: "", areaAtSelection };
    });
    await this.s.start({
      operation: uid(),
      writes: [
        this.write("weeks/" + nextWeek, {
          ...target, items: [...target.items, ...items], skipped, deferred,
        }),
        this.write("weeks/" + w, {
          ...source,
          items: source.items.filter((item) => !ids.has(item.taskId)),
          changes: [...source.changes, ...moved.map(({ item }) => ({ item, at, to: nextWeek }))],
        }),
      ],
    });
  }
  async choose(
    p: Project,
    t: Task,
    w: string,
    item: Pick<Item, "day"> | null,
    targetArea?: string,
  ) {
    this.s.guard(p);
    check(
      ![...this.s.errors.keys()].some((path) =>
        path.startsWith(this.s.c.planning + "/weeks/"),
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
    const currentArea = this.effective(p, t);
    check(p.single || targetArea === undefined || targetArea === currentArea, "Change the project area to move its tasks");
    const id = targetArea ?? currentArea;
    if (id !== currentArea) {
      check(
        !id || this.areas.some((a) => a.id === id && !a.archived),
        "Choose an active area",
      );
      const detail = { ...this.detail(p, t) };
      if (id !== (p.area || "")) detail.area = id ? this.areaReference(id) : null;
      else delete detail.area;
      writes.push({ path: p.path, before: p.raw, after: writeTaskMetadata(p, t, detail) });
    }
    if (item) {
      const skipped = { ...plan.skipped };
      delete skipped[id];
      const selection = {
        day: item.day,
        projectId: p.id,
        taskId: t.id,
        at,
        title: t.title,
        areaAtSelection: id,
      };
      const items = plan.items.some((i) => i.taskId === t.id)
        ? plan.items.map((i) => i.taskId === t.id ? { ...i, day: item.day } : i)
        : [...plan.items, selection];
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
    return this.s.c.planning + "/" + key + ".md";
  }
  matches(path: string) {
    return (
      planPath(this.s.c.planning, path) ||
      areaFilePath(this.s.c.areasFolder, path)
    );
  }
  async loadFile(path: string, raw: string | null) {
    if (
      raw &&
      areaFilePath(this.s.c.areasFolder, path) &&
      path.endsWith(".md")
    ) {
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
    if (!planPath(this.s.c.planning, path)) return;
    const key = path.slice(this.s.c.planning.length + 1, -3);
    if (key.startsWith("weeks/") || key.startsWith("events/"))
      weekStart(key.slice(-8));
    if (raw !== null && raw === this.raw.get(path)) return;
    this.index = undefined;
    this.revision++;
    if (raw === null) {
      this.raw.delete(path);
      if (key.startsWith("events/")) this.events.delete(key.slice(7));
      if (key.startsWith("weeks/")) this.weeks.delete(key.slice(6));
      if (key.startsWith("tasks/")) this.details.delete(key.slice(6));
      return;
    }
    const d = readPlanningNote(this, key, raw) as {
      events: Result[];
      tasks: Details;
    };
    if (key.startsWith("tasks/")) {
      check(record(d.tasks), "Invalid task detail map");
      for (const [id, v] of Object.entries(d.tasks)) {
        validateDetail(v);
        check(safe(id) && (!v.area || safe(v.area)));
      }
      this.details.set(key.slice(6), d.tasks);
    }
    if (key.startsWith("weeks/")) {
      const plan = d as unknown as Plan;
      check(
        plan.week === key.slice(6) &&
          record(plan.deferred) &&
          record(plan.skipped) &&
          Array.isArray(plan.items) &&
          Array.isArray(plan.changes),
      );
      check(
        !plan.closed ||
          (typeof plan.closed === "string" &&
            plan.report &&
            Array.isArray(plan.report.results) &&
            plan.report.results.every(validResult)),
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
            (i.bigRock === undefined || typeof i.bigRock === "boolean"),
        );
      this.weeks.set(plan.week, plan);
    }
    if (key.startsWith("events/")) {
      check(
        Array.isArray(d.events) && d.events.every(validResult),
        "Invalid completion history",
      );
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
    this.raw.set(path, raw);
  }
  write(key: string, data: object): Write {
    const path = this.path(key);
    if (key.startsWith("weeks/") || key.startsWith("events/"))
      weekStart(key.slice(-8));
    check(!this.s.errors.has(path) && this.matches(path), "Check " + path);
    const before = this.raw.get(path) ?? null;
    return {
      path,
      before,
      after: planningNote(this, key, data, before),
    };
  }
  async saveAreas(areas: Area[]) {
    validateAreas(areas);
    const previousCodes = new Map(this.areas.map((a) => [a.id, a.code]));
    for (const a of areas)
      check(
        !a.code ||
          previousCodes.get(a.id) === a.code ||
          /^\p{L}{2}$/u.test(a.code),
        "Use two letters for the area abbreviation, or leave it empty.",
      );

    check(
      ![...this.s.errors.keys()].some((path) =>
        areaFilePath(this.s.c.areasFolder, path),
      ),
      "Resolve Area file errors first",
    );
    const writes: Write[] = [],
      reserved = new Set<string>();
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
    if (writes.length) await this.s.start({ operation: uid(), writes });
  }
  async copyAreasTo(folder: string) {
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
    await this.migrateAreaLinks(folder);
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
  due(p: Project, t: Task, day = today()) {
    const d = this.detail(p, t);
    return this.waiting(t) && !!d.follow && d.follow <= day;
  }
  async migrateTaskDetails() {
    this.s.guard();
    const prefix = this.s.c.planning + "/tasks/";
    check(
      ![...this.s.errors.keys()].some((path) => path.startsWith(prefix)),
      "Resolve legacy task file errors first",
    );
    const projects = new Map(this.s.workItems.map((p) => [p.id, p]));
    const targets = new Map<string, { p: Project; t: Task; detail: Detail }[]>();
    const sources = [...this.details].map(([id, details]) => {
      const path = this.path("tasks/" + id);
      const p = projects.get(id);
      for (const [taskId, detail] of Object.entries(details)) {
        const t = p?.tasks.find((task) => task.id === taskId);
        check(p && t, "No matching task for " + taskId + " in " + path);
        const rows = targets.get(p.path) ?? [];
        const merged = { ...detail, ...t.detail };
        if (!p.single) delete merged.area;
        rows.push({ p, t, detail: merged });
        targets.set(p.path, rows);
      }
      return { path, raw: this.raw.get(path) };
    });
    if (!sources.length) return 0;
    for (const { path, raw } of sources)
      check(raw && await this.s.read(path) === raw, "File changed. Check " + path);
    const writes: Write[] = [];
    for (const [path, rows] of targets) {
      rows.sort((a, b) => b.t.line - a.t.line);
      const before = rows[0]!.p.raw;
      let after = before;
      for (const { p, t, detail } of rows)
        after = writeTaskMetadata({ ...p, raw: after }, t, detail);
      if (before !== after) writes.push({ path, before, after });
    }
    if (writes.length) await this.s.start({ operation: uid(), writes });

    const backup = "EMOS/Backups/" + uid() + "/planning-task-details/";
    for (const { path, raw } of sources) {
      const file = this.s.file(path);
      check(file && await this.s.read(path) === raw, "File changed. Check " + path);
      const destination = backup + path.slice(prefix.length);
      await this.s.ensure(destination);
      await this.s.vault.rename(file, destination);
      await this.s.refresh(path);
    }
    this.s.emit();
    return sources.length;
  }
  detail(p: Project, t: Task): Detail {
    return t.detail ?? this.details.get(p.id)?.[t.id] ?? {};
  }
  async setDetail(p: Project, t: Task, d: Detail) {
    this.s.guard(p);
    check(p.tasks.includes(t) && (t.id || !p.single));
    validateDetail(d);
    const detail = { ...d };
    const legacy = this.details.get(p.id)?.[t.id];
    // An empty value shadows the older file until the legacy details are migrated.
    for (const key of ["owner", "reason", "follow"] as const)
      if (legacy?.[key] && !detail[key]) detail[key] = "";
    if (!p.single) delete detail.area;
    else if (detail.area) detail.area = this.areaReference(this.resolveArea(detail.area, p.path) || detail.area);
    const raw = t.id ? p.raw : linesOf(p.raw, (lines) => {
      lines[t.line] = taskLine(t.title, uid(), t.lane, t.done);
    });
    const after = writeTaskMetadata({ ...p, raw }, t, detail);
    if (after !== p.raw)
      await this.s.start({ operation: uid(), writes: [{ path: p.path, before: p.raw, after }] });
  }
  effective(p: Project, t?: Task) {
    const override = p.single && t ? this.detail(p, t).area : undefined;
    return override === null ? "" : this.resolveArea(override ?? p.area, p.path);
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
          !areaFilePath(this.s.c.areasFolder, k) &&
          (this.s.errors.has(k) ||
            JSON.stringify(readPlanningNote(this, k.slice(this.s.c.planning.length + 1, -3), r)).includes(JSON.stringify(id))),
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

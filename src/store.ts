import { appendPersonLog } from "./person-log";
import { taskMetadataLines, writeTaskMetadata } from "./task-metadata";
import {
  indexInbox,
  scanInbox,
  digest,
  withoutEntry,
  cleanLegacy,
  type InboxIndex,
} from "./inbox";
import {
  emptyTasks,
  insertBlock,
  taskBlock,
  readSingles,
  renderSingle,
  stripBlock,
  setSingleOrder,
} from "./standalone";
import { ownerFromText, ownerValue, readPeople } from "./people";
import { outline, taskInput, type LogTask } from "./rapid-log";
import { addWorkingDays, areaFilePath, validDay, today, Planning, type Detail } from "./planning";
import { Repository } from "./repository";
import {
  resumeJournal,
  removeMarker,
  markerPattern,
  type Journal,
} from "./recovery";
import { App, Notice, TFile, TFolder, normalizePath } from "obsidian";
import {
  check,
  todo,
  done,
  defaultColumns,
  isMiddleLane,
  type Lane,
  createProject,
  removeProjectTaskMarkers,
  fields,
  justFinished,
  linesOf,
  order,
  position,
  stamp,
  taskLine,
  uid,
  week,
  weekly,
  weeklyBullet,
  projectNote,
  type Project,
  type Entry,
  type Task,
} from "./model";
export const defaults = {
  inbox: "EMOS/Inbox.md",
  projects: "EMOS/Projects",
  weeks: "EMOS/Weeks",
  planning: "EMOS/Planning",
  areasFolder: "EMOS/Areas",
  people: "EMOS/People",
  promptDelegation: true,
  compact: false,
  columns: defaultColumns,
  roles: { 1: "Delegated", 2: "Calendar", 3: "Doing", 4: "Pending" } as Record<
    string,
    string
  >,
  colors: ["#2fc55b", "#679cf2", "#ff6565", "#b9b9b9"],
};
export type Config = typeof defaults;
export type Write = {
  path: string;
  before: string | null;
  after: string;
  removeArea?: true;
  retireProject?: string;
  personLog?: true;
};

export type Data = {
  inboxIndex?: InboxIndex;
  config: Config;
  oneOnOne?: Record<string, string>;
  pending?: Journal;
  migration?: string;
  backup?: string;
  areaBackup?: string;
  observed?: Record<string, boolean>;
  uncertain?: string[];
};
export function validate(c: Config) {
  check(
    ![c.inbox, c.projects, c.weeks, c.planning, c.areasFolder].some(
      (path) => (path + "/").startsWith(c.people + "/") ||
        (c.people + "/").startsWith(path + "/"),
    ),
    "Use a separate location for the people folder",
  );
  const names = new Set([todo.name.toLowerCase(), done.name.toLowerCase()]);
  const ids = new Set<Lane>();
  for (const { id, name } of c.columns) {
    check(isMiddleLane(id) && !ids.has(id), "Invalid column ID");
    const key = name.trim().toLowerCase();
    check(
      key && !names.has(key),
      "Give each Kanban column a unique, non-empty name",
    );
    names.add(key);
    ids.add(id);
  }
  for (const path of [c.inbox, c.projects, c.weeks, c.planning, c.areasFolder, c.people])
    check(
      path &&
        normalizePath(path) === path &&
        !path.split("/").some((s) => s.startsWith(".") || !s) &&
        !/[\\:*?"<>|]/.test(path),
      "Invalid vault path",
    );
  check(
    ![c.inbox, c.weeks, c.projects, c.planning].some(
      (x) =>
        (x + "/").startsWith(c.areasFolder + "/") ||
        (c.areasFolder + "/").startsWith(x + "/"),
    ) &&
      ![c.inbox, c.weeks, c.projects].some(
        (x) =>
          (x + "/").startsWith(c.planning + "/") ||
          (c.planning + "/").startsWith(x + "/"),
      ) &&
      c.inbox.endsWith(".md") &&
      ![c.weeks, c.inbox].some((x) => (x + "/").startsWith(c.projects + "/")) &&
      !c.inbox.startsWith(c.weeks + "/") &&
      !c.projects.startsWith(c.weeks + "/"),
    "Use separate locations for the inbox, projects and weekly notes",
  );
}
export class Store extends Repository {
  plan = new Planning(this);
  files = new Map<string, Project>();
  errors = new Map<string, string>();
  items: Entry[] = [];

  orphanMarkers: string[] = [];
  chain = Promise.resolve();
  ready = false;

  listeners = new Set<() => void>();
  review: (writes: Write[]) => Promise<boolean> = async () => false;
  openNote: (entry?: Entry, quick?: boolean) => void = () => {};
  inspect: (p: Project, toggle?: boolean) => void = () => {};
  finish: (p: Project) => void = () => {};
  constructor(
    app: App,
    public data: Data,
    public save: () => Promise<void>,
  ) {
    super(app);
  }
  get c() {
    return this.data.config;
  }

  get columns() {
    return [todo, ...this.c.columns, done];
  }
  columnFor(task: Task) {
    if (task.done) return done;
    return this.c.columns.find((c) => c.id === task.lane) ?? todo;
  }

  private singles = new Map<string, Project[]>();
  override decode(path: string, raw: string) {
    const project = super.decode(path, raw);
    const reference = project.area;
    const planning = this.plan;
    return {
      ...project,
      get area() {
        return planning.resolveArea(reference, path);
      },
    };
  }
  get tasksPath() {
    return this.c.projects + "/@Tasks.md";
  }
  isTaskFile(path: string) {
    return (
      path === this.tasksPath ||
      (path.startsWith(this.c.projects + "/Completed/Tasks/") &&
        /^\d{4}-\d{2}\.md$/.test(
          path.slice((this.c.projects + "/Completed/Tasks/").length),
        ))
    );
  }
  get projects() {
    return this.workItems.filter((p) => !p.single);
  }
  get workItems() {
    const all = [
      ...this.files.values(),
      ...Array.from(this.singles.values()).flat(),
    ];
    const counts = new Map<string, number>();
    const ids = (p: Project) => [
      p.id,
      ...p.tasks.map((t) => t.id).filter(Boolean),
    ];
    for (const p of all)
      for (const id of ids(p)) counts.set(id, (counts.get(id) ?? 0) + 1);
    return all
      .filter((p) => ids(p).every((id) => counts.get(id) === 1))
      .sort(order);
  }
  get kanbanItems() {
    return this.workItems.filter((p) =>
      p.single ? p.path === this.tasksPath : !p.closed,
    );
  }
  get active() {
    return this.projects.filter((p) => !p.closed);
  }
  emit() {
    if (this.alive) for (const f of this.listeners) f();
  }
  run<T>(fn: () => Promise<T>) {
    const result = this.chain.then(async () => {
      check(this.alive);
      return await fn();
    });
    this.chain = result.then(() => {}, () => {});
    return result;
  }
  action(fn: () => Promise<void>) {
    void this.run(fn).catch((e: unknown) => {
      new Notice(String(e), 8000);
      this.emit();
    });
  }
  relevant(path: string) {
    return (
      this.plan.matches(path) ||
      path === this.c.inbox ||
      (path.startsWith(this.c.projects + "/") && path.endsWith(".md"))
    );
  }
  private observe(p: Project, offline: boolean) {
    const observed = (this.data.observed ??= {}),
      uncertain = new Set(this.data.uncertain);
    let changed = false;
    for (const t of p.tasks) {
      if (!t.id) continue;
      const key = p.id + ":" + t.id,
        prior = observed[key];
      if (prior === t.done) continue;
      if (offline && typeof prior === "boolean") uncertain.add(key);
      else uncertain.delete(key);
      observed[key] = t.done;
      changed = true;
    }
    if (changed) this.data.uncertain = [...uncertain];
    return changed;
  }
  async confirmDate(p: Project, t: Task, day: string) {
    this.guard(p);
    const key = p.id + ":" + t.id;
    check(
      this.data.uncertain?.includes(key) &&
        p.tasks.includes(t) &&
        validDay(day) &&
        day <= today(),
      "Check date and task",
    );
    const old = {
      ...p,
      tasks: p.tasks.map((x) => (x === t ? { ...x, done: !x.done } : x)),
    };
    const writes = this.plan.completionWrites(old, p, day + stamp().slice(10));
    await this.start({ operation: uid(), writes, confirmed: key });
  }
  private lastInbox: string | null | undefined;
  async refresh(path: string) {
    if (!this.relevant(path)) return;
    const old = this.files.get(path);
    this.errors.delete(path);
    try {
      const raw = await this.read(path);
      if (this.isTaskFile(path)) {
        const previous = this.singles.get(path) ?? [];
        if (previous.length && previous[0]!.raw === raw) return;
        this.singles.delete(path);
        if (raw !== null) {
          check(
            !/^emos_schema:/m.test(raw),
            "Reserved task file contains a project",
          );
          const next = readSingles(path, raw);
          this.singles.set(path, next);
          if (path === this.tasksPath && this.ready && !this.data.pending) {
            for (const p of next) {
              const old = previous.find((x) => x.id === p.id);
              if (!old || old.closed === p.closed) continue;
              const current = this.singles
                .get(path)
                ?.find((x) => x.id === p.id);
              check(current, "Task changed during update");
              const day = current.closed ? today() : undefined;
              const normalized = { ...current, completed: day };
              await this.start({
                operation: uid(),
                writes: [
                  {
                    path,
                    before: current.raw,
                    after: insertBlock(
                      stripBlock(current),
                      renderSingle(normalized),
                      current.closed,
                    ),
                  },
                  ...this.plan.completionWrites(old, current),
                ],
              });
            }
          }
        }
        return;
      }
      if (this.plan.matches(path)) return await this.plan.loadFile(path, raw);
      if (path === this.c.inbox) {
        this.lastInbox = raw;
        const saved = this.data.inboxIndex;
        const previous = saved?.path === path ? saved.rows : [];
        const pending = this.data.pending;
        const removed =
          pending?.cleanHash && pending.cleanHash === (await digest(raw ?? ""))
            ? pending.source?.id
            : undefined;
        const { items, rows } = await indexInbox(
          raw ?? "",
          previous.filter((row) => row.id !== removed),
        );
        const next = { path, rows };
        this.items = items;
        if (JSON.stringify(saved) !== JSON.stringify(next)) {
          this.data.inboxIndex = next;
          try {
            await this.save();
          } catch (err) {
            this.data.inboxIndex = saved;
            throw err;
          }
        }
        this.orphanMarkers = (raw?.match(markerPattern) ?? [])
          .map((x) => x.trim())
          .filter((x) => x !== this.data.pending?.marker);
        return;
      }
      if (raw === null || (!old && !/^emos_(?:id|schema):/m.test(raw))) {
        this.files.delete(path);
        return;
      }
      if (old?.raw === raw) return;
      const p = this.decode(path, raw);
      this.files.set(path, p);
      if (old && old.id === p.id && this.ready) {
        try {
          if (!this.data.pending) {
            const writes = this.plan.completionWrites(old, p);
            if (writes.length) await this.start({ operation: uid(), writes });
          }
        } catch (e) {
          this.errors.set(path, "Could not record completion: " + String(e));
        }
      }
      if (this.ready && this.observe(p, false) && !this.data.pending)
        await this.save();
      if (old && old.id === p.id && justFinished(old, p) && this.alive)
        this.finish(p);
    } catch (e) {
      this.files.delete(path);
      this.errors.set(path, String(e));
      if (path === this.c.inbox) {
        this.items = [];
      }
    }
  }
  async refreshBatch(paths: string[]) {
    let changed = false;
    for (const path of paths) {
      const revision = this.plan.revision,
        previous = this.files.get(path),
        oldError = this.errors.get(path),
        oldInbox = this.lastInbox;
      await this.refresh(path);
      changed ||=
        this.isTaskFile(path) ||
        revision !== this.plan.revision ||
        previous !== this.files.get(path) ||
        this.errors.get(path) !== oldError ||
        oldInbox !== this.lastInbox;
    }
    if (changed) {
      if (paths.some((path) => path !== this.c.inbox)) await this.organize();
      this.emit();
    }
  }
  async rebuild() {
    validate(this.c);
    this.ready = false;
    this.files.clear();
    this.singles.clear();
    this.plan = new Planning(this);
    this.errors.clear();
    await this.refresh(this.c.inbox);
    const dir = this.vault.getFolderByPath(this.c.projects);
    const paths: string[] = [];
    const walk = (folder: TFolder) => {
      for (const f of folder.children)
        if (f instanceof TFolder) walk(f);
        else if (f instanceof TFile && f.extension === "md") paths.push(f.path);
    };
    if (dir) walk(dir);
    for (const f of this.vault.getFiles?.() ?? [])
      if (this.plan.matches(f.path) && !paths.includes(f.path))
        paths.push(f.path);
    const areas: string[] = [], projects: string[] = [], planning: string[] = [];
    for (const path of paths) {
      if (areaFilePath(this.c.areasFolder, path)) areas.push(path);
      else if (this.plan.matches(path)) planning.push(path);
      else projects.push(path);
    }
    for (const group of [areas, projects, planning])
      for (let i = 0; i < group.length; i += 20)
        await Promise.all(group.slice(i, i + 20).map((p) => this.refresh(p)));
    let changed = false;
    for (const p of this.projects)
      if (
        this.observe(
          p,
          !this.data.pending?.writes.some((w) => w.path === p.path),
        )
      )
        changed = true;
    if (changed) await this.save();
    this.ready = true;
    await this.organize();
    this.emit();
  }
  async changeInbox(fn: (raw: string) => string) {
    validate(this.c);
    const path = this.c.inbox,
      before = await this.read(path);
    const after = fn(before ?? "");
    scanInbox(after);
    if (after !== before) await this.write({ path, before, after });
    this.emit();
  }
  async capture(text: string) {
    check(text.trim(), "Enter a note or task");
    await this.changeInbox((raw) => {
      const nl = raw.includes("\r\n") ? "\r\n" : "\n";
      return (
        raw +
        (raw ? (raw.endsWith("\n") ? nl : nl + nl) : "") +
        text.trim().replace(/\r?\n/g, nl) +
        nl
      );
    });
  }
  async convertLegacy() {
    if (this.data.pending || this.orphanMarkers.length) return;
    const raw = await this.read(this.c.inbox);
    if (!raw?.includes("<!-- emos:entry ")) return;
    const spans = scanInbox(raw);
    const clean = cleanLegacy(raw, spans);
    if (clean === raw) return;
    const original = spans.map((x) => x.text.trim());
    const converted = scanInbox(clean).map((x) => x.text.trim());
    check(
      JSON.stringify(original) === JSON.stringify(converted),
      "Legacy entries contain multiple blocks. Split them in Structured Inbox or review the original note.",
    );
    const backup = "EMOS/Backups/" + uid() + "/inbox-original.txt";
    await this.ensure(backup);
    await this.vault.create(backup, raw);
    check((await this.read(backup)) === raw, "Could not verify inbox backup");
    await this.changeInbox((current) => {
      check(current === raw, "Inbox changed. Try again.");
      return clean;
    });
    new Notice("Inbox converted to plain Markdown. Backup saved to " + backup);
  }
  async checkSource(e: Entry) {
    const raw = await this.read(this.c.inbox);
    check(
      raw !== null &&
        raw === this.lastInbox &&
        this.items.some(
          (x) => x.id === e.id && x.from === e.from && x.raw === e.raw,
        ),
      "Inbox changed. Review the entry again.",
    );
    return raw;
  }
  async edit(e: Entry, text: string) {
    this.guard();
    check(text.trim(), "Enter a note or task");
    const original = await this.checkSource(e);
    await this.changeInbox((raw) => {
      check(
        raw === original && e.from !== undefined && e.to !== undefined,
        "Inbox changed",
      );
      return (
        raw.slice(0, e.from) +
        text.trim().replace(/\r?\n/g, raw.includes("\r\n") ? "\r\n" : "\n") +
        raw.slice(e.to)
      );
    });
  }
  guard(p?: Project) {
    check(
      this.ready && !this.data.pending && !this.orphanMarkers.length,
      "Wait for indexing or resolve the pending operation first",
    );
    if (p)
      check(
        this.workItems.includes(p),
        "Project changed or has a duplicate ID",
      );
  }
  async update(p: Project, after: string) {
    this.guard(p);
    this.decode(p.path, after);
    await this.write({ path: p.path, before: p.raw, after });
    this.emit();
  }
  private projectPath(
    base: string,
    date: string,
    closed: boolean,
    source?: string,
  ) {
    const root = this.c.projects + "/",
      archive = root + "Completed/";
    const names = new Set<string>(["@tasks.md"]);
    const key = (name: string) => name.normalize("NFC").toLowerCase();
    for (const dir of [root, archive]) {
      for (const file of this.vault.getFolderByPath(dir.slice(0, -1))
        ?.children ?? []) {
        if (file.path !== source) names.add(key(file.name));
      }
    }
    const enc = new TextEncoder();
    for (let i = 0; ; i++) {
      const suffix = (i ? " - " + date + (i > 1 ? " - " + i : "") : "") + ".md";
      let stem = Array.from(base).slice(0, 250).join("");
      while (enc.encode(stem + suffix).length > 250)
        stem = Array.from(stem).slice(0, -1).join("");
      const name = stem + suffix;
      if (
        !names.has(key(name)) &&
        ![root, archive].some(
          (dir) =>
            dir + name !== source &&
            this.vault.getAbstractFileByPath(dir + name),
        )
      )
        return (closed ? archive : root) + name;
    }
  }
  // Restrict automatic moves to the two managed directories. A custom
  // filename stays intact unless it ends in this project's old ID suffix.
  private async organize() {
    if (
      !this.ready ||
      this.data.pending ||
      this.orphanMarkers.length ||
      !this.alive
    )
      return;
    const root = this.c.projects + "/",
      archive = root + "Completed/";
    const errors: string[] = [];
    for (const p of this.projects.sort(
      (a, b) =>
        (a.created ?? "").localeCompare(b.created ?? "") ||
        a.path.localeCompare(b.path),
    )) {
      const dir = p.path.slice(0, p.path.lastIndexOf("/") + 1);
      if (dir !== root && dir !== archive) continue;
      const old = p.path.slice(dir.length, -3);
      const suffix = " - " + p.id.slice(0, 8);
      const base = old.endsWith(suffix)
        ? old.slice(0, -suffix.length).trimEnd()
        : old;
      if (base === old && dir === (p.closed ? archive : root)) continue;
      try {
        const date =
          p.created && /^\d{4}-\d\d-\d\d$/.test(p.created)
            ? p.created
            : stamp().slice(0, 10);
        const dest = this.projectPath(
          base || "Project",
          date,
          p.closed,
          p.path,
        );
        await this.ensure(dest);
        const file = this.file(p.path);
        check(
          file &&
            (await this.read(p.path)) === p.raw &&
            this.alive &&
            file.path === p.path &&
            !this.vault.getAbstractFileByPath(dest),
          "Project or destination changed",
        );
        await this.app.fileManager.renameFile(file, dest);
        await this.refresh(p.path);
        await this.refresh(dest);
        check(this.files.get(dest)?.id === p.id, "Cannot verify moved project");
      } catch (err) {
        errors.push(p.path + " · " + String(err));
      }
    }
    if (errors.length)
      new Notice(
        "Could not organize project files. Use Rebuild index to retry.\n" +
          errors.join("\n"),
        10000,
      );
  }
  async close(p: Project) {
    check(
      p.closed || !p.tasks.some((t) => !t.done),
      "Complete all open tasks first",
    );
    await this.update(
      p,
      fields(p.raw, {
        emos_state: p.closed ? "active" : "done",
        emos_closed: p.closed ? null : '"' + stamp() + '"',
      }),
    );
    await this.organize();
    this.emit();
  }
  async task(
    p: Project,
    title: string,
    t?: Task,
    lane: Lane = 0,
    areaOverride?: string | null,
  ) {
    const nextTask = t && { ...t, lane, done: lane === done.id };
    const detail = t && { ...this.plan.detail(p, t) };
    const clearFollow = !!(
      t && nextTask && detail?.follow &&
      (nextTask.done || (this.plan.waiting(t) && !this.plan.waiting(nextTask)))
    );
    if (detail && clearFollow) delete detail.follow;
    if (p.single && detail && areaOverride !== undefined) {
      if (areaOverride === "") delete detail.area;
      else detail.area = areaOverride && this.plan.areaReference(areaOverride);
    }
    if (p.single) {
      this.guard(p);
      check(t && p.path === this.tasksPath && p.tasks.includes(t));
      const finished = lane === done.id;
      const next = {
        ...p,
        closed: finished,
        completed: finished ? p.completed || today() : undefined,
        tasks: [
          { ...t, detail, title, lane: finished ? t.lane : lane, done: finished },
        ],
      };
      const after = insertBlock(stripBlock(p), renderSingle(next), finished);
      await this.start({
        operation: uid(),
        writes: [
          { path: p.path, before: p.raw, after },
          ...this.plan.completionWrites(p, next),
        ],
      });
      return;
    }
    check(!p.closed);
    const row = taskLine(
      title,
      t?.id || uid(),
      lane === done.id ? t?.lane : lane,
      lane === done.id,
    );
    let after = linesOf(p.raw, (l) => {
      if (t) l[t.line] = row;
      else l.splice(p.last, 0, row);
    });
    if (t && detail && (detail.area !== undefined || clearFollow)) {
      delete detail.area;
      after = writeTaskMetadata({ ...p, raw: after }, t, detail);
    }
    if (t && t.done !== (lane === done.id)) {
      this.guard(p);
      const next = this.decode(p.path, after);
      const old = t.id
        ? p
        : {
            ...p,
            tasks: p.tasks.map((x) =>
              x === t
                ? { ...x, id: next.tasks.find((y) => y.line === t.line)!.id }
                : x,
            ),
          };
      await this.start({
        operation: uid(),
        writes: [
          { path: p.path, before: p.raw, after: removeProjectTaskMarkers(after) },
          ...this.plan.completionWrites(old, next),
        ],
      });
    } else await this.update(p, removeProjectTaskMarkers(after));
  }
  private quadrantItems(q: number) {
    return this.workItems.filter((p) => !p.closed && p.q === q);
  }
  private orderWrites(changes: { item: Project; q: number; rank: number }[]) {
    const writes: Write[] = [];
    const singles = new Map<number, { q: number; rank: number }>();
    let taskFile: Project | undefined;
    for (const { item, q, rank } of changes) {
      if (item.single) {
        check(item.path === this.tasksPath);
        taskFile = item;
        singles.set(item.first, { q, rank });
      } else {
        writes.push({
          path: item.path,
          before: item.raw,
          after: fields(item.raw, {
            emos_quadrant: "q" + (q + 1),
            emos_rank: String(rank),
          }),
        });
      }
    }
    if (taskFile) {
      writes.push({
        path: taskFile.path,
        before: taskFile.raw,
        after: linesOf(taskFile.raw, (lines) => {
          for (const [line, { q, rank }] of singles)
            lines[line] = setSingleOrder(lines[line]!, q, rank);
        }),
      });
    }
    return writes;
  }
  async move(p: Project, q: number, index: number) {
    this.guard(p);
    check(!p.closed);
    const list = this.quadrantItems(q).filter((x) => x !== p);
    check(
      index >= 0 && index <= list.length && q >= 0 && q < 4,
      "Invalid drop position",
    );
    for (const neighbour of [list[index - 1], list[index]]) {
      if (neighbour)
        check(
          neighbour.raw === (await this.read(neighbour.path)),
          "Project order changed. Try moving the card again.",
        );
    }
    const rank = position(list, index);
    if (rank !== null) {
      await this.write(this.orderWrites([{ item: p, q, rank }])[0]!);
      this.emit();
      return;
    }
    list.splice(index, 0, p);
    const writes = this.orderWrites(
      list.map((item, i) => ({ item, q, rank: (i + 1) * 1024 })),
    );
    if (!(await this.review(writes))) return;
    const backup = "EMOS/Backups/" + uid() + "/order.json";
    await this.ensure(backup);
    await this.vault.create(backup, JSON.stringify(writes, null, 2));
    this.data.backup = backup;
    await this.start({ writes });
  }
  async convertTask(p: Project) {
    this.guard(p);
    check(
      !p.closed && p.tasks.length === 1 && p.tasks[0]!.id,
      "Choose an open item with one identified task",
    );
    const t = p.tasks[0]!;
    if (p.single) {
      const base =
        p.title
          .replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, " ")
          .trim()
          .replace(/^[. ]+|[. ]+$/g, "") || "Project";
      const path = this.projectPath(base, today(), false);
      const e = { id: p.id, at: p.created || stamp() } as Entry;
      const title = this.relocate(p.title, path, p.path);
      const area = this.plan.effective(p, t);
      const detail = { ...this.plan.detail(p, t) };
      delete detail.area;
      let after = createProject(
        e,
        title,
        this.relocate(p.note, path, p.path),
        p.q,
        p.rank,
        [],
      );
      const last = this.decode(path, after).last;
      after = linesOf(after, (l) =>
        l.splice(last, 0, taskLine(title, t.id, t.lane, t.done), ...taskMetadataLines(detail)),
      );
      if (area) after = fields(after, this.plan.projectAreaFields(area));
      await this.start({
        operation: uid(),
        writes: [
          { path, before: null, after },
          { path: p.path, before: p.raw, after: stripBlock(p) },
          ...this.plan.areaProjectWrites([
            { project: this.decode(path, after), area },
          ]),
        ],
      });
    } else {
      const path = this.tasksPath,
        before = await this.read(path);
      check(!this.errors.has(path), "Check standalone task file");
      const note = [p.title !== t.title ? p.title : "", p.note]
        .filter(Boolean)
        .join("\n");
      const detail = { ...this.plan.detail(p, t) };
      if (p.area) detail.area = this.plan.areaReference(p.area);
      else delete detail.area;
      const block = renderSingle(
        {
          ...p,
          area: "",
          created: p.created || today(),
          note: this.relocate(note, path, p.path),
          tasks: [{ ...t, detail, title: this.relocate(t.title, path, p.path) }],
        },
        t.done ? today() : undefined,
      );
      await this.start({
        operation: uid(),
        writes: [
          {
            path,
            before,
            after: insertBlock(before ?? emptyTasks, block, t.done),
          },
          ...this.plan.areaProjectWrites([{ project: p, area: "" }]),
          { path: p.path, before: p.raw, after: "", retireProject: p.id },
        ],
      });
    }
  }
  async archiveTasks() {
    this.guard();
    const before = await this.read(this.tasksPath);
    if (!before) return;
    const items = readSingles(this.tasksPath, before)
      .filter((p) => p.closed)
      .reverse();
    if (!items.length) return;
    const months = new Map<string, Write>();
    let after = before;
    for (const p of items) {
      check(
        this.workItems.some(
          (x) => x.id === p.id && x.path === p.path && x.raw === before,
        ),
        "Task changed or has a duplicate ID",
      );
      const day = p.completed || today();
      check(validDay(day), "Invalid completion date");
      const path =
        this.c.projects + "/Completed/Tasks/" + day.slice(0, 7) + ".md";
      let w = months.get(path);
      if (!w) {
        const raw = await this.read(path);
        w = {
          path,
          before: raw,
          after: raw ?? "# Tasks · " + day.slice(0, 7) + "\n\n## Completed\n",
        };
        months.set(path, w);
      }
      const t = p.tasks[0]!;
      const moved = {
        ...p,
        note: this.relocate(p.note, path, p.path),
        tasks: [{ ...t, title: this.relocate(t.title, path, p.path) }],
      };
      w.after = insertBlock(w.after, renderSingle(moved, day), true);
      after = stripBlock({ ...p, raw: after });
    }
    await this.start({
      operation: uid(),
      writes: [...months.values(), { path: this.tasksPath, before, after }],
    });
  }
  orderChanges(change: Write) {
    check(change.before);
    if (!this.isTaskFile(change.path))
      return [
        {
          before: this.decode(change.path, change.before),
          after: this.decode(change.path, change.after),
        },
      ];
    const next = new Map(
      readSingles(change.path, change.after).map((p) => [p.id, p]),
    );
    return readSingles(change.path, change.before).flatMap((before) => {
      const after = next.get(before.id);
      check(after);
      return before.rank !== after.rank || before.q !== after.q
        ? [{ before, after }]
        : [];
    });
  }
  async restore() {
    this.guard();
    const path = this.data.backup;
    check(
      path &&
        /^EMOS\/(?:Kopie|Backups)\/[\w-]+\/(?:kolejnosc|order)\.json$/.test(
          path,
        ),
    );
    const data = await this.read(path);
    check(data, "Backup not found");
    const changes = JSON.parse(data) as Write[];
    const current = new Map(this.workItems.map((p) => [p.id, p]));
    const writes = this.orderWrites(
      changes.flatMap((change) =>
        this.orderChanges(change).map(({ before }) => {
          const item = current.get(before.id);
          check(item, "Matrix item not found: " + before.title);
          return { item, q: before.q, rank: before.rank };
        }),
      ),
    );
    if (await this.review(writes)) await this.start({ writes });
  }
  async logOneOnOne(path: string, agenda: string) {
    this.guard();
    check(path.startsWith(this.c.people + "/") && path.endsWith(".md"), "Choose a person note");
    const before = await this.read(path);
    check(before !== null, "Person note not found");
    await this.start({
      operation: uid(),
      writes: [{ path, before, after: appendPersonLog(before, agenda), personLog: true }],
    });
  }
  async start(j: Journal) {
    this.guard();
    if (j.source) {
      const raw = await this.checkSource(j.source);
      j.inboxPath = this.c.inbox;
      j.sourceHash = await digest(raw);
      j.cleanHash = await digest(withoutEntry(raw, j.source));
    }
    this.data.pending = j;
    try {
      await this.save();
    } catch (e) {
      delete this.data.pending;
      throw e;
    }
    await resumeJournal(this, false);
  }
  async resume() {
    await resumeJournal(this);
  }
  async discard() {
    const marker = this.data.pending?.marker;
    if (marker) await this.changeInbox((text) => removeMarker(text, marker));
    await this.refresh(this.c.inbox);
    await this.clear();
  }
  async clear() {
    const j = this.data.pending;
    delete this.data.pending;
    try {
      await this.save();
    } catch (err) {
      this.data.pending = j;
      throw err;
    }
    this.emit();
  }
  private routeTask(
    task: LogTask, path: string, day: string, people: ReturnType<typeof readPeople>,
    fields?: { owner: string; follow?: string },
  ) {
    const token = ownerFromText(task.title);
    const value = fields?.owner ?? token;
    const owner = value?.trim() ? ownerValue(this, value, this.c.inbox, path, people) : undefined;
    const lane = owner && !task.done
      ? this.c.columns.find((c) => this.c.roles[c.id] === "Delegated")?.id ?? todo.id
      : todo.id;
    const follow = owner && !task.done
      ? (fields?.follow ?? addWorkingDays(day, 3)) || undefined
      : undefined;
    check(!follow || validDay(follow), "Enter a valid follow-up date");
    const detail: Detail | undefined = owner
      ? { owner, since: task.done ? undefined : day, follow }
      : undefined;
    return {
      ...task,
      title: token ? task.title : this.relocate(task.title, path),
      lane, detail,
    };
  }
  async route(
    e: Entry,
    kind: string,
    title: string,
    q: number,
    tasks: string[],
    target?: Project,
    area = "",
    delegation?: { owner: string; follow?: string },
  ) {
    this.guard(target);
    const current = this.items.find((x) => x.id === e.id && x.raw === e.raw);
    check(current, "Inbox entry changed");
    e = current;
    await this.checkSource(e);
    check(
      ![...this.files.values()].some(
        (p) => p.id === e.id || p.tasks.some((t) => t.id === e.id),
      ),
      "This entry already has a project or task",
    );
    const log = outline(e.text);
    const group =
      log.tasks.length > 0 && (kind === "project" || kind === "add");
    let note = group ? log.note : log.body;
    if (log.title !== title || (group && target)) {
      note = [log.title, note].filter(Boolean).join("\n");
    }
    const selected = tasks.map(taskInput);
    if (group)
      check(
        selected.length,
        "Keep at least one task, or move this entry as a single task.",
      );
    const day = today();
    const people = kind === "week" || kind === "note" ? [] : readPeople(this);
    const initialTasks = (path: string) => selected.map((task) => this.routeTask(task, path, day, people));
    const singleTask = (path: string) => this.routeTask({ title, done: log.done }, path, day, people, delegation);
    let path: string, before: string | null, after: string;
    let weeklyItem: string | undefined;
    if (kind === "single" && !target) {
      path = this.tasksPath;
      before = await this.read(path);
      check(
        !this.errors.has(path) &&
          !this.workItems.some((p) => p.tasks.some((t) => t.id === e.id)),
        "Check standalone task file",
      );
      const task = singleTask(path);
      const block = taskBlock(
        {
          id: uid(),
          q,
          rank: position(this.quadrantItems(q), 0) ?? Number.MIN_SAFE_INTEGER,
          area: "",
          at: e.at,
          completed: log.done ? today() : undefined,
        },
        taskLine(task.title, e.id, task.lane, log.done),
        this.relocate(note, path),
        { ...task.detail, ...(area ? { area: this.plan.areaReference(area) } : {}) },
      );
      after = insertBlock(before ?? emptyTasks, block, log.done);
      readSingles(path, after);
    } else if (kind === "week") {
      path = this.c.weeks + "/" + week(e.at) + ".md";
      before = await this.read(path);
      const text = this.relocate(e.text, path);
      weeklyItem = weeklyBullet(text);
      after = weekly(before ?? "", { ...e, text });
    } else if (kind === "note") {
      check(target && !target.closed);
      path = target.path;
      before = target.raw;
      const text = this.relocate(e.text, path);
      weeklyItem = weeklyBullet(text);
      after = projectNote(before, e.at.slice(0, 10), text);
    } else if (target) {
      check(!target.closed);
      path = target.path;
      before = target.raw;
      note = this.relocate(note, path);
      after = linesOf(before, (l) => {
        const incoming = group ? initialTasks(path) : [singleTask(path)];
        const rows = incoming.flatMap((t, i) => [
          taskLine(t.title, i === 0 ? e.id : uid(), t.lane, t.done),
          ...taskMetadataLines(t.detail),
        ]);
        l.splice(target.last, 0, ...rows);
        const heading = Math.max(
          l.lastIndexOf("## Tasks", target.first),
          l.lastIndexOf("## Zadania", target.first),
        );
        l.splice(
          heading >= 0 ? heading : target.first,
          0,
          "**" + e.at + "** [[#^emos-" + e.id + "|Task]]",
          ...note.split(/\r?\n/),
          "",
        );
      });
    } else {
      const base =
        title
          .replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, " ")
          .replace(/\s+/g, " ")
          .trim()
          .replace(/^[.\s]+/, "")
          .trim()
          .replace(/\.+$/, "") || "Project";
      path = this.projectPath(base, stamp().slice(0, 10), false);
      before = null;
      const list = this.quadrantItems(q);
      title = this.relocate(title, path);
      note = this.relocate(note, path);
      after = createProject(
        e,
        title,
        note,
        q,
        position(list, list.length) ?? Number.MAX_SAFE_INTEGER,
        initialTasks(path),
      );
    }
    if (area && !target && kind !== "week" && kind !== "single")
      after = fields(after, this.plan.projectAreaFields(area));
    if (kind !== "week" && path !== this.tasksPath) this.decode(path, after);
    if (target && path === target.path && kind !== "week")
      after = removeProjectTaskMarkers(after);
    await this.start({
      source: e,
      weeklyItem,
      noteProject: kind === "note" ? target?.id : undefined,
      operation: uid(),
      writes: [
        { path, before, after },
        ...(area && !target && kind !== "week" && kind !== "single"
          ? this.plan.areaProjectWrites([
              { project: this.decode(path, after), area },
            ])
          : []),
      ],
    });
    if (typeof createFragment === "undefined") return;
    const link = createFragment();
    link.createEl("a", { text: "Open " + path }).onclick = () => {
      void this.app.workspace.openLinkText(
        path +
          (kind === "week" || kind === "note"
            ? "#" + e.at.slice(0, 10)
            : target || kind === "single"
              ? "#^emos-" + e.id
              : ""),
        this.c.inbox,
        "tab",
      );
    };
    new Notice(link, 5000);
  }
}

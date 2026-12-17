import { splitLog, outline, taskInput } from "./rapid-log";
import { Repository } from "./repository";
import {
  makeMarker,
  resumeJournal,
  removeMarker,
  markerPattern,
  type Journal,
} from "./recovery";
import { App, Notice, TFile, TFolder, normalizePath } from "obsidian";
import {
  check,
  createProject,
  entry,
  fields,
  inbox,
  justFinished,
  linesOf,
  order,
  position,
  stamp,
  taskLine,
  uid,
  week,
  weekly,
  type Project,
  type Entry,
  type Task,
} from "./model";
export const defaults = {
  inbox: "EMOS/Inbox.md",
  projects: "EMOS/Projects",
  weeks: "EMOS/Weeks",
  colors: ["#2fc55b", "#679cf2", "#ff6565", "#b9b9b9"],
};
export type Config = typeof defaults;
export type Write = { path: string; before: string | null; after: string };

export type Data = {
  config: Config;
  pending?: Journal;
  migration?: string;
  backup?: string;
};
export function validate(c: Config) {
  for (const path of [c.inbox, c.projects, c.weeks])
    check(
      path &&
        normalizePath(path) === path &&
        !path.split("/").some((s) => s.startsWith(".") || !s) &&
        !/[\\:*?"<>|]/.test(path),
      "Invalid vault path",
    );
  check(
    c.inbox.endsWith(".md") &&
      ![c.weeks, c.inbox].some((x) => (x + "/").startsWith(c.projects + "/")) &&
      !c.inbox.startsWith(c.weeks + "/") &&
      !c.projects.startsWith(c.weeks + "/"),
    "Use separate locations for the inbox, projects and weekly notes",
  );
}
export class Store extends Repository {
  files = new Map<string, Project>();
  errors = new Map<string, string>();
  items: Entry[] = [];
  rest = "";
  orphanMarkers: string[] = [];
  chain = Promise.resolve();
  ready = false;

  listeners = new Set<() => void>();
  review: (writes: Write[]) => Promise<boolean> = async () => false;
  inspect: (p: Project) => void = () => {};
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

  get projects() {
    const counts = new Map<string, number>();
    const ids = (p: Project) => [
      p.id,
      ...p.tasks.map((t) => t.id).filter(Boolean),
    ];
    for (const p of this.files.values())
      for (const id of ids(p)) counts.set(id, (counts.get(id) ?? 0) + 1);
    return [...this.files.values()]
      .filter((p) => ids(p).every((id) => counts.get(id) === 1))
      .sort(order);
  }
  get active() {
    return this.projects.filter((p) => !p.closed);
  }
  emit() {
    if (this.alive) for (const f of this.listeners) f();
  }
  run(fn: () => Promise<void>) {
    const result = this.chain.then(async () => {
      check(this.alive);
      await fn();
    });
    this.chain = result.catch(() => {});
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
      path === this.c.inbox ||
      (path.startsWith(this.c.projects + "/") && path.endsWith(".md"))
    );
  }
  private lastInbox: string | null | undefined;
  async refresh(path: string) {
    if (!this.relevant(path)) return;
    const old = this.files.get(path);
    this.errors.delete(path);
    try {
      const raw = await this.read(path);
      if (path === this.c.inbox) {
        this.lastInbox = raw;
        const parsed = inbox(raw ?? "");
        this.items = parsed.items;
        this.rest = parsed.rest;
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
      if (old && old.id === p.id && justFinished(old, p) && this.alive)
        this.finish(p);
    } catch (e) {
      this.files.delete(path);
      this.errors.set(path, String(e));
      if (path === this.c.inbox) {
        this.items = [];
        this.rest = "";
      }
    }
  }
  async refreshBatch(paths: string[]) {
    let changed = false;
    for (const path of paths) {
      const previous = this.files.get(path),
        oldError = this.errors.get(path),
        oldInbox = this.lastInbox;
      await this.refresh(path);
      changed ||=
        previous !== this.files.get(path) ||
        this.errors.get(path) !== oldError ||
        oldInbox !== this.lastInbox;
    }
    if (changed) this.emit();
  }
  async rebuild() {
    validate(this.c);
    this.ready = false;
    this.files.clear();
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
    for (let i = 0; i < paths.length; i += 20)
      await Promise.all(paths.slice(i, i + 20).map((p) => this.refresh(p)));
    this.ready = true;
    this.emit();
  }
  async changeInbox(fn: (raw: string) => string) {
    validate(this.c);
    const path = this.c.inbox,
      before = await this.read(path),
      raw = before ?? "# Inbox Brain Dump\n";
    inbox(raw);
    const after = fn(raw);
    inbox(after);
    await this.write({ path, before, after });
    this.emit();
  }
  private blocks(text: string, raw: string) {
    const parts = splitLog(text);
    check(parts.length, "Enter a note or task");
    const at = stamp();
    const newline = raw.includes("\r\n") ? "\r\n" : "\n";
    return parts
      .map((part) => entry(part, uid(), at))
      .join("\n\n")
      .replace(/\n/g, newline);
  }
  async capture(text: string) {
    await this.changeInbox((raw) => {
      const newline = raw.includes("\r\n") ? "\r\n" : "\n";
      return (
        raw +
        (raw.endsWith("\n") ? newline : newline + newline) +
        this.blocks(text, raw) +
        newline
      );
    });
  }
  async importText(text: string) {
    check(text.trim() && this.rest.includes(text), "Select unrecognized text");
    await this.changeInbox((raw) => {
      check(raw.split(text).length === 2, "Select a unique passage");
      const before = inbox(raw).items;
      const next = raw.replace(
        text,
        () => "\n" + this.blocks(text, raw) + "\n",
      );
      const after = inbox(next).items;
      check(
        before.every((e) => after.some((x) => x.raw === e.raw)) &&
          after.length === before.length + splitLog(text).length,
        "Cannot replace this selection safely",
      );
      return next;
    });
  }
  async edit(e: Entry, text: string) {
    check(this.data.pending?.source?.id !== e.id);
    await this.changeInbox((raw) => {
      check(raw.includes(e.raw), "Entry changed");
      const parts = splitLog(text);
      check(parts.length, "Enter a note or task");
      const newline = raw.includes("\r\n") ? "\r\n" : "\n";
      const blocks = parts
        .map((part, i) => entry(part, i ? uid() : e.id, e.at))
        .join("\n\n")
        .replace(/\n/g, newline);
      return raw.replace(
        e.raw,
        () => blocks + (e.raw.endsWith("\r") ? "\r" : ""),
      );
    });
  }
  guard(p?: Project) {
    check(
      this.ready && !this.data.pending && !this.orphanMarkers.length,
      "Wait for indexing or resolve the pending operation first",
    );
    if (p)
      check(this.projects.includes(p), "Project changed or has a duplicate ID");
  }
  async update(p: Project, after: string) {
    this.guard(p);
    this.decode(p.path, after);
    await this.write({ path: p.path, before: p.raw, after });
    this.emit();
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
  }
  async task(p: Project, title: string, t?: Task, lane = 0) {
    check(!p.closed);
    const row = taskLine(
      title,
      t?.id || uid(),
      lane === 5 ? t?.lane : lane,
      lane === 5,
    );
    await this.update(
      p,
      linesOf(p.raw, (l) => {
        if (t) l[t.line] = row;
        else l.splice(p.last, 0, row);
      }),
    );
  }
  async move(p: Project, q: number, index: number) {
    this.guard(p);
    const list = this.active.filter((x) => x !== p && x.q === q);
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
    if (rank !== null)
      return this.update(
        p,
        fields(p.raw, {
          emos_quadrant: "q" + (q + 1),
          emos_rank: String(rank),
        }),
      );
    list.splice(index, 0, p);
    const writes = list.map((x, i) => ({
      path: x.path,
      before: x.raw,
      after: fields(x.raw, {
        emos_quadrant: "q" + (q + 1),
        emos_rank: String((i + 1) * 1024),
      }),
    }));
    if (!(await this.review(writes))) return;
    const backup = "EMOS/Backups/" + uid() + "/order.json";
    await this.ensure(backup);
    await this.vault.create(backup, JSON.stringify(writes, null, 2));
    this.data.backup = backup;
    await this.start({ writes });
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
    const writes: Write[] = [];
    for (const change of changes) {
      const p = this.projects.find((x) => x.path === change.path);
      check(p && change.before, "Project not found " + change.path);
      const original = this.decode(p.path, change.before);
      check(original.id === p.id);
      writes.push({
        path: p.path,
        before: p.raw,
        after: fields(p.raw, {
          emos_quadrant: "q" + (original.q + 1),
          emos_rank: String(original.rank),
        }),
      });
    }
    if (await this.review(writes)) await this.start({ writes });
  }
  async start(j: Journal) {
    this.guard();
    if (j.source) j.marker = await makeMarker(j.source, j.writes[0]!);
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
  async route(
    e: Entry,
    kind: string,
    title: string,
    q: number,
    tasks: string[],
    target?: Project,
  ) {
    this.guard(target);
    const source = await this.read(this.c.inbox);
    check(
      source && inbox(source).items.some((x) => x.raw === e.raw),
      "Inbox entry changed",
    );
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
    const relocateTasks = (destination: string) =>
      selected.map((t) => ({
        ...t,
        title: this.relocate(t.title, destination),
      }));
    let path: string, before: string | null, after: string;
    if (kind === "week") {
      path = this.c.weeks + "/" + week(e.at) + ".md";
      before = await this.read(path);
      after = weekly(before ?? "", { ...e, text: this.relocate(e.text, path) });
    } else if (target) {
      check(!target.closed);
      path = target.path;
      before = target.raw;
      title = this.relocate(title, path);
      note = this.relocate(note, path);
      after = linesOf(before, (l) => {
        const incoming = group
          ? relocateTasks(path)
          : [{ title, done: log.done }];
        const rows = incoming.map((t, i) =>
          taskLine(t.title, i === 0 ? e.id : uid(), 0, t.done),
        );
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
        this.c.projects +
        "/" +
        (title
          .replace(/[\\/:*?"<>|#^[\]]/g, " ")
          .replace(/^\.+/, "")
          .trim()
          .slice(0, 70) || "Project") +
        " - " +
        e.id.slice(0, 8);
      path = base + ".md";
      for (let i = 2; this.file(path); i++) path = base + "-" + i + ".md";
      before = null;
      const list = this.active.filter((p) => p.q === q);
      title = this.relocate(title, path);
      note = this.relocate(note, path);
      after = createProject(
        e,
        title,
        note,
        q,
        position(list, list.length) ?? Number.MAX_SAFE_INTEGER,
        kind === "single" ? [{ title, done: log.done }] : relocateTasks(path),
      );
    }
    if (kind !== "week") this.decode(path, after);
    await this.start({ source: e, writes: [{ path, before, after }] });
    if (typeof createFragment === "undefined") return;
    const link = createFragment();
    link.createEl("a", { text: "Open " + path }).onclick = () => {
      void this.app.workspace.openLinkText(
        path + (kind === "week" || target ? "#^emos-" + e.id : ""),
        this.c.inbox,
        "tab",
      );
    };
    new Notice(link, 5000);
  }
}

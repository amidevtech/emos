import { outline, splitLog } from "./rapid-log";
import { recoveryBanner } from "./recovery-ui";
import { ItemView, WorkspaceLeaf, setIcon } from "obsidian";
import {
  groups,
  done as doneColumn,
  week,
  complete,
  type Lane,
  type Task,
  type Entry,
  type Project,
} from "./model";
import { Store } from "./store";
import { btn, open, closing, taskDialog, route } from "./forms";
import { drag, drop, type Drag } from "./drag";
export const names = ["Structured Inbox", "Matrix", "Kanban", "Closed"];
export const types = [
  "emos-inbox",
  "emos-matrix",
  "emos-kanban",
  "emos-closed",
];
export function navigation(
  bar: HTMLElement,
  s: Store,
  mode: number,
  go: (mode: number) => void,
  inbox: (quick: boolean) => void,
) {
  const tab = (
    label: string,
    icon: string,
    index: number,
    click: () => void,
  ) => {
    const button = btn(bar, "", click, index === mode ? "mod-cta" : "");
    const glyph = button.createSpan({ attr: { "aria-hidden": "true" } });
    setIcon(glyph, icon);
    button.createSpan({ text: label });
    return button;
  };
  tab("Inbox", "inbox", -1, () => inbox(false));
  const icons = ["list-tree", "layout-grid", "columns-3", "archive"];
  names.forEach((name, i) => {
    const button = tab(name, icons[i]!, i, () => go(i));
    if (i === 0)
      button.createSpan({ cls: "emos-count", text: String(s.items.length) });
  });
  btn(bar, "+ Quick capture", () => inbox(true), "emos-capture");
}
export class Board extends ItemView {
  filter = "";
  skip = 0;
  private rows = new WeakMap<Project, HTMLElement>();

  constructor(
    leaf: WorkspaceLeaf,
    public s: Store,
    public mode: number,
    public go: (n: number, id?: string) => void,
    private inbox: (board: Board, quick: boolean) => void,
  ) {
    super(leaf);
  }
  getViewType() {
    return types[this.mode]!;
  }
  getDisplayText() {
    return "EMOS · " + names[this.mode];
  }
  getIcon() {
    return "layout-dashboard";
  }
  async onOpen() {
    this.s.listeners.add(this.draw);
    this.draw();
  }
  async onClose() {
    this.s.listeners.delete(this.draw);
  }
  focusProject(id: string) {
    const node = this.contentEl.querySelector<HTMLElement>(
      '[data-emos-id="' + id + '"]',
    );
    node?.scrollIntoView({ block: "nearest" });
    node?.querySelector("button")?.focus();
  }
  draw = () => {
    const el = this.contentEl,
      s = this.s;

    const old = el.querySelector(".emos-scroll");
    const focus = el.ownerDocument.activeElement;
    const focusedCard =
      focus && el.contains(focus)
        ? focus.closest<HTMLElement>(
            "[data-emos-id],[data-emos-entry],[data-emos-task]",
          )
        : null;
    const focusId = focusedCard?.dataset.emosId;
    const entryId = focusedCard?.dataset.emosEntry;
    const taskId = focusedCard?.dataset.emosTask;
    const position = focusedCard
      ? Array.from(focusedCard.querySelectorAll("button,input,select")).indexOf(
          focus!,
        )
      : -1;
    const top = old?.scrollTop ?? 0,
      left = old?.scrollLeft ?? 0;
    el.empty();
    el.addClass("emos-root");
    const bar = el.createDiv("emos-bar");
    navigation(bar, s, this.mode, this.go, (quick) => this.inbox(this, quick));
    const search = bar.createEl("input", {
      placeholder: "Search…",
      type: "search",
    });
    search.value = this.filter;
    search.oninput = () => {
      this.filter = search.value;
      this.draw();
      const next = el.querySelector("input");
      next?.focus();
      next?.setSelectionRange(this.filter.length, this.filter.length);
    };
    const area = el.createDiv("emos-scroll");
    recoveryBanner(s, area);
    for (const [path, msg] of s.errors)
      btn(area, path + " · " + msg, () => open(s, path), "emos-warn");
    const projects = s.projects;
    const valid = new Set(projects);
    for (const p of s.files.values())
      if (!valid.has(p))
        btn(
          area,
          "Duplicate ID · " + p.path,
          () => open(s, p.path),
          "emos-warn",
        );
    const match = (text: string) =>
      text.toLowerCase().includes(this.filter.toLowerCase());
    if (this.mode === 1 && this.filter)
      area.createDiv({ text: "Clear search to reorder projects." });
    const list = projects.filter(
      (p) =>
        p.closed === (this.mode === 3) &&
        match([p.title, p.note, ...p.tasks.map((t) => t.title)].join(" ")),
    );
    if (!s.ready) area.createDiv({ text: "Loading…" });
    else if (!this.mode)
      this.showInbox(
        area,
        s.items.filter((e) => match((e.section ?? "") + " " + e.text)),
      );
    else if (this.mode === 1) this.matrix(area, list);
    else this.kanban(area, list);
    area.scrollTop = top;
    area.scrollLeft = left;
    if (position >= 0) {
      const key = focusId ? "id" : entryId ? "entry" : "task";
      const card = area.querySelector<HTMLElement>(
        "[data-emos-" + key + '="' + (focusId ?? entryId ?? taskId) + '"]',
      );
      card
        ?.querySelectorAll<HTMLElement>("button,input,select")
        ?.[position]?.focus({ preventScroll: true });
    }
  };
  showInbox(area: HTMLElement, entries: Entry[]) {
    const s = this.s,
      box = area.createDiv("emos-inbox");
    box.createEl("h2", { text: names[0] });
    if (!entries.length)
      box.createDiv({
        cls: "emos-empty",
        text: this.filter ? "No matching entries." : "Your inbox is clear.",
      });
    const hasProjects = s.active.length > 0;
    const focusNext = (i: number) => {
      const cards = this.contentEl.querySelectorAll<HTMLElement>(
        ".emos-inbox .emos-card",
      );
      const next = cards[Math.min(i, cards.length - 1)];
      const action =
        next?.querySelector("button") ??
        this.contentEl.querySelector<HTMLElement>(".emos-capture");
      action?.focus();
    };
    let section = "";
    const offset = this.skip % Math.max(1, entries.length);
    for (const [i, e] of [
      ...entries.slice(offset),
      ...entries.slice(0, offset),
    ].entries()) {
      if (section !== e.section) {
        section = e.section ?? "";
        if (section) box.createEl("h3", { text: section, cls: "emos-section" });
      }
      const card = box.createDiv("emos-card");
      card.dataset.emosEntry = e.id;
      const log = outline(e.text);
      drag(card, s, { e });
      card.createEl("small", {
        text: e.at.slice(0, 16).replace("T", " ") + " · " + week(e.at),
      });
      if (log.kind === "project")
        card.createEl("small", {
          cls: "emos-log-kind",
          text:
            "Project · " +
            log.tasks.length +
            (log.tasks.length === 1 ? " task" : " tasks"),
        });
      else if (log.kind !== "plain")
        card.createEl("small", {
          cls: "emos-log-kind",
          text:
            log.kind === "task"
              ? log.done
                ? "Completed task"
                : "Task"
              : "Note",
        });
      card.createDiv({ text: e.text, cls: "emos-text" });
      const bar = card.createDiv("emos-bar");
      const count = splitLog(e.text).length;
      if (count > 1) {
        btn(
          bar,
          "Split into " + count + " entries",
          () =>
            s.action(async () => {
              await s.edit(e, e.text);
              focusNext(i);
            }),
          "mod-cta",
        );
      }
      btn(
        bar,
        "Send to matrix",
        () => route(s, e, "new", -1, () => focusNext(i)),
        log.kind === "task" || log.kind === "project" ? "mod-cta" : "",
      );
      btn(
        bar,
        "Send to weekly note",
        () => route(s, e, "week", -1, () => focusNext(i)),
        log.kind === "note" ? "mod-cta" : "",
      );
      if (hasProjects)
        btn(bar, "Add to project", () =>
          route(s, e, "add", -1, () => focusNext(i)),
        );
      btn(bar, "Edit", () => s.openNote(e));
      btn(bar, "Skip", () => {
        this.skip = entries.indexOf(e) + 1;
        this.draw();
        focusNext(0);
      });
    }
  }
  topic(card: HTMLElement, p: Project) {
    card.dataset.emosId = p.id;
    card.style.setProperty("--emos", this.s.c.colors[p.q]!);
    const done = p.tasks.filter((t) => t.done).length;
    const meta = card.createEl("small", { cls: "emos-progress" });
    meta.createSpan({ cls: "emos-priority", text: "Q" + (p.q + 1) });
    if (p.tasks.length) {
      const track = meta.createSpan({ cls: "emos-track" });
      track.style.setProperty(
        "--progress",
        (100 * done) / p.tasks.length + "%",
      );
    }
    meta.createSpan({ text: done + "/" + p.tasks.length });
    if (p.closed && done < p.tasks.length)
      meta.createSpan({ text: "Open tasks" });
    const inspect = () => this.s.inspect(p, this.mode === 1);
    const title = btn(card, p.title, inspect, "emos-title");
    if (this.mode === 1) {
      let pending: number | undefined;
      title.title = "Click for Kanban · Double-click or Shift+Enter for notes";
      title.onclick = (event) => {
        window.clearTimeout(pending);
        if (event.detail === 0)
          return event.shiftKey ? inspect() : this.go(2, p.id);
        // Give the second click time to arrive before switching tabs.
        if (event.detail === 1)
          pending = window.setTimeout(() => {
            if (card.isConnected) this.go(2, p.id);
          }, 400);
      };
      card.ondblclick = (event) => {
        if (
          event.target instanceof Element &&
          event.target.closest("button:not(.emos-title), .emos-handle")
        )
          return;
        window.clearTimeout(pending);
        inspect();
      };
    }
    if (p.closed || complete(p))
      btn(card, p.closed ? "Reopen" : "Close project", () =>
        closing(this.s, p),
      );
  }
  matrix(area: HTMLElement, list: Project[]) {
    const grid = area.createDiv("emos-grid"),
      s = this.s;
    groups.forEach((name, q) => {
      const col = grid.createDiv("emos-group");
      col.style.setProperty("--emos", s.c.colors[q]!);
      const items = list.filter((p) => p.q === q);
      const heading = col.createEl("h3");
      heading.createSpan({ cls: "emos-priority", text: "Q" + (q + 1) });
      heading.createSpan({ text: name });
      heading.createSpan({ cls: "emos-count", text: String(items.length) });
      col.createEl("small", {
        text:
          (q < 2 ? "Important" : "Less important") +
          " · " +
          (q % 2 ? "Less urgent" : "Urgent"),
      });
      const move = (p: Project, to: number, index: number) =>
        s.action(async () => {
          await s.move(p, to, index);
          this.focusProject(p.id);
        });
      const accept = (d: Drag) => !this.filter && !d.t;
      drop(col, s, accept, (d) => {
        if (d.e) route(s, d.e, "new", q);
        else if (d.p) move(d.p, q, items.filter((x) => x !== d.p).length);
      });
      items.forEach((p, i) => {
        const card = col.createDiv("emos-card");
        card.createEl("small", { cls: "emos-rank", text: String(i + 1) });
        this.topic(card, p);
        if (this.filter) return;
        drag(card, s, { p });
        drop(
          card,
          s,
          accept,
          (d, below) => {
            if (d.e) return route(s, d.e, "new", q);
            if (d.p && d.p !== p)
              move(
                d.p,
                q,
                items.filter((x) => x !== d.p).indexOf(p) + Number(below),
              );
          },
          true,
        );
      });
    });
  }
  kanban(area: HTMLElement, list: Project[]) {
    const s = this.s;
    if (!list.length) {
      area.createDiv({ text: "No projects in this view." });
      return;
    }
    const table = area.createDiv("emos-table");
    const columns = s.columns;
    table.style.setProperty("--emos-columns", String(columns.length));
    const head = table.createDiv("emos-row emos-head");
    for (const text of ["Topics", ...columns.map((c) => c.name)])
      head.createDiv({ text });
    for (const p of list) {
      const cached = this.rows.get(p);
      if (cached) {
        table.appendChild(cached);
        continue;
      }
      const row = table.createDiv("emos-row");
      this.rows.set(p, row);
      row.style.setProperty("--emos", s.c.colors[p.q]!);
      const topic = row.createDiv("emos-topic");
      this.topic(topic, p);
      btn(
        topic,
        "Expand or collapse",
        () =>
          row.toggleClass("emos-collapsed", !row.hasClass("emos-collapsed")),
        "emos-collapse",
      );
      if (!p.closed) {
        btn(topic, p.tasks.length ? "+ Task" : "+ First task", () =>
          taskDialog(s, p),
        );
        btn(topic, "Matrix ↗", () => this.go(1, p.id));
      }
      const byColumn = new Map<Lane, Task[]>();
      for (const task of p.tasks) {
        const id = s.columnFor(task).id;
        const tasks = byColumn.get(id) ?? [];
        tasks.push(task);
        byColumn.set(id, tasks);
      }
      columns.forEach(({ name, id }) => {
        const cell = row.createDiv("emos-cell");
        cell.dataset.label = name;
        if (!p.closed)
          drop(
            cell,
            s,
            (d) => d.p === p && !!d.t,
            (d) => s.action(() => s.task(p, d.t!.title, d.t, id)),
          );
        for (const t of byColumn.get(id) ?? []) {
          const card = cell.createDiv("emos-task");
          if (p.closed) {
            card.setText(t.title);
            continue;
          }
          if (t.id) card.dataset.emosTask = t.id;
          drag(card, s, { p, t });
          const cb = card.createEl("input", { type: "checkbox" });
          cb.checked = t.done;
          cb.ariaLabel = "Complete " + t.title;
          cb.onchange = () => {
            cb.checked = t.done;
            s.action(() =>
              s.task(p, t.title, t, t.done ? t.lane : doneColumn.id),
            );
          };
          btn(
            card,
            (t.id ? "" : "Assign ID · ") + t.title,
            () => taskDialog(s, p, t),
            "emos-title",
          );
        }
      });
    }
  }
}

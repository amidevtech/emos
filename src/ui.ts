import { Composer } from "./composer";
import { outline, splitLog } from "./rapid-log";
import { recoveryBanner } from "./recovery-ui";
import { ItemView, WorkspaceLeaf } from "obsidian";
import {
  groups,
  labels,
  week,
  complete,
  type Entry,
  type Project,
} from "./model";
import { Store } from "./store";
import {
  btn,
  open,
  dialog,
  submit,
  closing,
  select,
  taskDialog,
  route,
} from "./forms";
import { drag, drop, type Drag } from "./drag";
export const names = ["Inbox", "Matrix", "Kanban", "Closed"];
export const types = [
  "emos-inbox",
  "emos-matrix",
  "emos-kanban",
  "emos-closed",
];
export class Board extends ItemView {
  private composer?: Composer;
  private focusPending = false;
  private edits = new Map<string, { entry: Entry; text: string }>();
  focusLog() {
    if (!this.composer) {
      this.focusPending = true;
      return;
    }
    this.composer.focus();
  }
  filter = "";
  skip = 0;
  private rows = new WeakMap<Project, HTMLElement>();

  constructor(
    leaf: WorkspaceLeaf,
    public s: Store,
    public mode: number,
    public go: (n: number, id?: string, focus?: boolean) => void,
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
    const typing = this.composer?.active;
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
    names.forEach((n, i) =>
      btn(
        bar,
        n + (i === 0 ? " " + s.items.length : ""),
        () => this.go(i),
        i === this.mode ? "mod-cta" : "",
      ),
    );
    if (this.mode !== 0)
      btn(
        bar,
        "+ Quick capture",
        () => this.go(0, undefined, true),
        "emos-capture",
      );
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
        s.items.filter((e) => match(e.text)),
      );
    else if (this.mode === 1) this.matrix(area, list);
    else this.kanban(area, list);
    area.scrollTop = top;
    area.scrollLeft = left;
    if (this.composer && this.focusPending) {
      this.focusPending = false;
      this.focusLog();
    } else if (typing) this.composer?.focus(false);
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
    box.createEl("h2", { text: names[0] + " Brain Dump" });
    if (!this.composer)
      this.composer = new Composer(s, box, () => {
        this.skip = 0;
        this.filter = "";
        this.draw();
      });
    else this.composer.mount(box);
    if (s.rest)
      btn(
        box,
        "Import unrecognized text",
        () => {
          const m = dialog(s.app, "Select text to import");
          const a = m.contentEl.createEl("textarea");
          a.value = s.rest;
          a.readOnly = true;
          btn(m.contentEl, "Open Inbox", () => open(s, s.c.inbox));
          submit(m, s, "Import selection", () =>
            s.importText(a.value.slice(a.selectionStart, a.selectionEnd)),
          );
        },
        "emos-warn",
      );
    if (!entries.length && !s.rest)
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
      if (action) action.focus();
      else this.focusLog();
    };
    const offset = this.skip % Math.max(1, entries.length);
    for (const [i, e] of [
      ...entries.slice(offset),
      ...entries.slice(0, offset),
    ].entries()) {
      const card = box.createDiv("emos-card");
      card.dataset.emosEntry = e.id;
      const edit = this.edits.get(e.id);
      if (edit) {
        const field = card.createEl("textarea", {
          cls: "emos-log-input",
          attr: {
            "aria-label": "Edit entry",
            rows: String(
              Math.min(12, Math.max(3, edit.text.split("\n").length)),
            ),
          },
        });
        field.value = edit.text;
        field.oninput = () => {
          edit.text = field.value;
        };
        const buttons = card.createDiv("emos-bar");
        const save = btn(
          buttons,
          "Save changes",
          () => {
            if (save.disabled) return;
            save.disabled = true;
            field.readOnly = true;
            s.action(async () => {
              try {
                await s.edit(edit.entry, edit.text);
                this.edits.delete(e.id);
                this.draw();
                focusNext(i);
              } finally {
                save.disabled = false;
                field.readOnly = false;
              }
            });
          },
          "mod-cta",
        );
        const cancel = btn(buttons, "Cancel", () => {
          this.edits.delete(e.id);
          this.draw();
          focusNext(i);
        });
        field.onkeydown = (ev) => {
          if (ev.key === "Escape") cancel.click();
          if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
            ev.preventDefault();
            save.click();
          }
        };
        continue;
      }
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
      btn(bar, "Edit", () => {
        this.edits.set(e.id, { entry: e, text: e.text });
        this.draw();
        const field = this.contentEl.querySelector<HTMLTextAreaElement>(
          '[data-emos-entry="' + e.id + '"] textarea',
        );
        field?.focus();
        field?.setSelectionRange(e.text.length, e.text.length);
      });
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
    card.createEl("small", {
      text:
        "Q" +
        (p.q + 1) +
        " · " +
        done +
        "/" +
        p.tasks.length +
        (p.closed && done < p.tasks.length ? " · Open tasks" : ""),
    });
    btn(
      card,
      p.title,
      () => (this.mode === 1 ? this.go(2, p.id) : this.s.inspect(p)),
      "emos-title",
    );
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
      col.createEl("h3", {
        text: "Q" + (q + 1) + " · " + name + "  (" + items.length + ")",
      });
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
        card.createEl("small", { text: String(i + 1) + " · " });
        this.topic(card, p);
        btn(card, "Notes", () => s.inspect(p)).ariaLabel =
          "Project notes: " + p.title;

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
        const controls = card.createDiv("emos-bar");
        if (i > 0) {
          btn(controls, "↑ Up", () => move(p, q, i - 1));
          btn(controls, "Move to top", () => move(p, q, 0));
        }
        if (i < items.length - 1) {
          btn(controls, "↓ Down", () => move(p, q, i + 1));
          btn(controls, "Move to bottom", () => move(p, q, items.length - 1));
        }
        const choice = select(controls, groups, q);
        choice.ariaLabel = "Move to quadrant";
        choice.onchange = () =>
          move(
            p,
            choice.selectedIndex,
            list.filter((x) => x.q === choice.selectedIndex).length,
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
    const head = table.createDiv("emos-row emos-head");
    for (const text of ["Topics", ...labels]) head.createDiv({ text });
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
      labels.forEach((name, i) => {
        const cell = row.createDiv("emos-cell");
        cell.dataset.label = name;
        if (!p.closed)
          drop(
            cell,
            s,
            (d) => d.p === p && !!d.t,
            (d) => s.action(() => s.task(p, d.t!.title, d.t, i)),
          );
        for (const t of p.tasks.filter((x) => (x.done ? 5 : x.lane) === i)) {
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
            s.action(() => s.task(p, t.title, t, t.done ? t.lane : 5));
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

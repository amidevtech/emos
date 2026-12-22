import { oneOnOneDialog } from "./one-on-one";
import { knownPeople, personIn, readPeople } from "./people";
import { delegationMeta, followStyle } from "./delegation";
import {
  focusControl,
  keys,
  moveFocus,
  shortcuts,
  toolbarKeys,
} from "./keyboard";
import { today } from "./planning";
import { planningView, PlanState } from "./planning-view";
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
import { areaSelect } from "./forms";
import { btn, open, closing, taskDialog, route, delegationDialog, moveTaskFromCard } from "./forms";
import { drag, drop, type Drag } from "./drag";
export const names = [
  "Structured Inbox",
  "Matrix",
  "Kanban",
  "Closed",
  "Planning",
];
export const types = [
  "emos-inbox",
  "emos-matrix",
  "emos-kanban",
  "emos-closed",
  "emos-planning",
];
export function navigation(
  bar: HTMLElement,
  s: Store,
  mode: number,
  go: (mode: number) => void,
  inbox: (quick: boolean) => void,
) {
  bar.setAttribute("role", "navigation");
  bar.ariaLabel = "EMOS";
  const tab = (
    label: string,
    icon: string,
    index: number,
    click: () => void,
  ) => {
    const button = btn(bar, "", click, index === mode ? "mod-cta" : "");
    if (index === mode) button.setAttribute("aria-current", "page");
    const glyph = button.createSpan({ attr: { "aria-hidden": "true" } });
    setIcon(glyph, icon);
    button.createSpan({ text: label });
    return button;
  };
  tab("Inbox", "inbox", -1, () => inbox(false));
  const icons = [
    "list-tree",
    "layout-grid",
    "columns-3",
    "archive",
    "calendar-range",
  ];
  [0, 1, 4, 2, 3].forEach((i) => {
    const name = names[i]!;
    const button = tab(name, icons[i]!, i, () => go(i));
    if (i === 0)
      button.createSpan({ cls: "emos-count", text: String(s.items.length) });
  });
  btn(bar, "+ Quick capture", () => inbox(true), "emos-capture");
}
export class Board extends ItemView {
  selectedTask = "";
  state = new PlanState();
  person = "";
  scopeFilter = 0;
  areaId = "*";
  revision = "";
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
    const el = this.contentEl;
    el.addEventListener("focusin", (ev) => {
      this.selectedTask =
        (ev.target as HTMLElement).closest<HTMLElement>("[data-emos-task]")
          ?.dataset.emosTask ?? "";
    });
    const move = (step: number) =>
      moveFocus(
        el,
        "[data-emos-entry],[data-emos-id],.emos-plan [data-emos-task]",
        step,
      );
    keys(el, {
      "?": () => shortcuts(this.app),
      "/": () => {
        const input = el.querySelector<HTMLInputElement>("input[type=search]");
        input?.focus();
        input?.select();
      },
      Escape: () => this.focusNavigation(),
      i: () => this.inbox(this, false),
      q: () => this.inbox(this, true),
      j: () => move(1),
      k: () => move(-1),
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      Home: () => this.focusFirst(),
      End: () => this.focusFirst(true),
    });
  }
  focusNavigation() {
    focusControl(
      this.contentEl.querySelector<HTMLElement>("[aria-current=page]"),
    );
  }
  focusFirst(last = false) {
    const cards = this.contentEl.querySelectorAll<HTMLElement>(
      "[data-emos-entry],[data-emos-id],.emos-plan [data-emos-task]",
    );
    const card = cards[last ? cards.length - 1 : 0];
    if (card) focusControl(card.querySelector("button"));
    else this.focusNavigation();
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
    if (node) focusControl(node.querySelector("button"));
    else this.focusFirst();
  }
  draw = () => {
    const el = this.contentEl,
      s = this.s;

    const old = el.querySelector(".emos-scroll");
    const focus = el.ownerDocument.activeElement;
    const oldBar = el.querySelector(".emos-bar");
    const toolbarIndex =
      oldBar && oldBar.contains(focus)
        ? Array.from(oldBar.querySelectorAll("button,input")).indexOf(focus!)
        : -1;
    const focusedCard =
      focus && el.contains(focus)
        ? focus.closest<HTMLElement>(
            "[data-emos-id],[data-emos-entry],[data-emos-task]",
          )
        : null;
    const focusId = focusedCard?.dataset.emosId;
    const entryId = focusedCard?.dataset.emosEntry;
    const taskId = focusedCard?.dataset.emosTask;
    const taskPosition = taskId
      ? Array.from(el.querySelectorAll("[data-emos-task]")).indexOf(focusedCard)
      : -1;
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
    toolbarKeys(bar);
    const search = bar.createEl("input", {
      placeholder: "Search…",
      type: "search",
    });
    search.ariaLabel = "Search " + names[this.mode];
    search.value = this.filter;
    search.onkeydown = (ev) => {
      if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (!["Enter", "ArrowDown", "Escape"].includes(ev.key)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Escape") {
        this.filter = "";
        this.draw();
      }
      this.focusFirst();
    };
    search.oninput = (event) => {
      if ("isComposing" in event && event.isComposing) return;
      const start = search.selectionStart;
      const end = search.selectionEnd;
      this.filter = search.value;
      this.draw();
      el.querySelector<HTMLInputElement>(
        "input[type=search]",
      )?.setSelectionRange(start, end);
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
    const index = this.mode === 2 ? readPeople(s) : [];
    const people = this.mode === 2 ? knownPeople(s, index) : [];
    if (this.mode === 2 && !people.some((p) => p.key === this.person)) this.person = "";
    const rev = [
      JSON.stringify(index),
      today(),
      this.person,
      this.scopeFilter,
      this.areaId,
      s.plan.revision,
      this.filter,
    ].join(":");
    if (rev !== this.revision) {
      this.rows = new WeakMap();
      this.revision = rev;
    }
    if (
      (this.mode === 1 || this.mode === 2) &&
      (this.mode === 2 || s.plan.areas.length || this.areaId !== "*")
    ) {
      const tools = area.createDiv("emos-tools"),
        v = areaSelect(s, tools, this.areaId, true);
      if (this.mode === 2) {
        const f = tools.createEl("select");
        f.ariaLabel = "Kanban filter";
        for (const text of ["All", "This week", "Today", "Waiting"])
          f.createEl("option", { text });
        const person = tools.createEl("select");
        person.ariaLabel = "Person";
        person.createEl("option", { text: "Everyone", value: "" });
        for (const { key, label } of people)
          person.createEl("option", { text: label, value: key });
        person.value = this.person;
        if (this.person) btn(tools, "1:1 prep", () => oneOnOneDialog(s, this.person));
        person.onchange = () => {
          this.person = person.value;
          this.draw();
          this.contentEl.querySelector<HTMLSelectElement>('select[aria-label="Person"]')?.focus();
        };
        f.selectedIndex = this.scopeFilter;
        f.onchange = () => {
          this.scopeFilter = f.selectedIndex;
          this.draw();
          this.focusFirst();
        };
      }
      v.onchange = () => {
        this.areaId = v.value;
        this.draw();
        this.focusFirst();
      };
      btn(tools, "Clear filters", () => {
        this.person = "";
        this.scopeFilter = 0;
        this.areaId = "*";
        this.filter = "";
        this.draw();
        this.focusFirst();
      });
    }
    if (this.mode === 1 && (this.filter || this.areaId !== "*"))
      area.createDiv({ text: "Clear filters to reorder cards." });
    const items =
      this.mode === 2
        ? s.kanbanItems
        : this.mode === 1
          ? s.workItems
          : projects;
    const list = items.filter(
      (p) =>
        (this.mode !== 1 ||
          this.areaId === "*" ||
          this.areaId ===
            (p.single ? s.plan.effective(p, p.tasks[0]) : p.area || "")) &&
        (this.mode === 2 || p.closed === (this.mode === 3)) &&
        match([p.title, p.note, ...p.tasks.map((t) => t.title)].join(" ")),
    );
    if (!s.ready) area.createDiv({ text: "Loading…" });
    else if (!this.mode)
      this.showInbox(
        area,
        s.items.filter((e) => match((e.section ?? "") + " " + e.text)),
      );
    else if (this.mode === 1) this.matrix(area, list);
    else if (this.mode === 4)
      planningView(area, s, this.state, this.draw, this.go, this.filter);
    else this.kanban(area, list, index);
    area.scrollTop = top;
    area.scrollLeft = left;
    if (toolbarIndex >= 0) {
      const controls = bar.querySelectorAll<HTMLElement>("button,input");
      controls[toolbarIndex]?.focus({ preventScroll: true });
    }
    if (position >= 0) {
      const key = focusId ? "id" : entryId ? "entry" : "task";
      const card = area.querySelector<HTMLElement>(
        "[data-emos-" + key + '="' + (focusId ?? entryId ?? taskId) + '"]',
      );
      const control = card?.querySelectorAll<HTMLElement>(
        "button,input,select",
      )[position];
      const remaining = area.querySelectorAll<HTMLElement>("[data-emos-task]");
      if (control) focusControl(control);
      else if (taskPosition >= 0 && remaining.length)
        focusControl(
          remaining[
            Math.min(taskPosition, remaining.length - 1)
          ]?.querySelector<HTMLElement>(".emos-title"),
        );
      else if (!area.querySelector("[data-emos-id],[data-emos-task]"))
        focusControl(area.querySelector<HTMLElement>("select,button"));
      else this.focusFirst();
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
      card.setAttribute("role", "group");
      card.ariaLabel = e.text;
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
      const send = (kind: string, q = -1) =>
        route(s, e, kind, q, () => focusNext(i));
      const add = hasProjects ? () => send("add") : undefined;
      const edit = () => s.openNote(e);
      const skip = () => {
        this.skip = entries.indexOf(e) + 1;
        this.draw();
        focusNext(0);
      };
      btn(
        bar,
        "Send to matrix",
        () => send("new"),
        log.kind === "task" || log.kind === "project" ? "mod-cta" : "",
      );
      btn(
        bar,
        "Send to weekly note",
        () => send("week"),
        log.kind === "note" ? "mod-cta" : "",
      );
      if (add) btn(bar, "Add to project", add);
      btn(bar, "Edit", edit);
      btn(bar, "Skip", skip);
      keys(card, {
        t: () => send("new"),
        w: () => send("week"),
        a: add,
        e: edit,
        s: skip,
        "1": () => send("new", 0),
        "2": () => send("new", 1),
        "3": () => send("new", 2),
        "4": () => send("new", 3),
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
    if (p.area)
      meta.createSpan({
        text: this.s.plan.label(p.area, true),
        attr: { "aria-label": this.s.plan.label(p.area) },
      });
    const title = btn(card, p.title, inspect, "emos-title");
    keys(this.mode === 1 ? card : card.parentElement!, {
      n: inspect,
      o: () => open(this.s, p.path),
      a: p.closed ? undefined : () => taskDialog(this.s, p),
      c: p.closed ? undefined : () => closing(this.s, p),
      r: p.closed ? () => closing(this.s, p) : undefined,
      m: this.mode === 2 ? () => this.go(1, p.id) : undefined,
    });
    if (this.mode === 1) {
      keys(title, { "Shift+Enter": inspect });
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
      const accept = (d: Drag) => !this.filter && this.areaId === "*" && !d.t;
      drop(col, s, accept, (d) => {
        if (d.e) route(s, d.e, "new", q);
        else if (d.p) move(d.p, q, items.filter((x) => x !== d.p).length);
      });
      items.forEach((p, i) => {
        const card = col.createDiv("emos-card");
        card.createEl("small", { cls: "emos-rank", text: String(i + 1) });
        if (p.single) {
          card.dataset.emosId = p.id;
          const t = p.tasks[0]!;
          btn(
            card,
            t.title,
            () =>
              void s.app.workspace.openLinkText(
                p.path + "#^emos-" + t.id,
                p.path,
              ),
            "emos-title",
          );
          btn(card, "Done", () => s.action(() => s.task(p, t.title, t, 5)));
          btn(card, "Edit", () => taskDialog(s, p, t));
          btn(card, "Convert to project", () =>
            s.action(() => s.convertTask(p)),
          );
        } else this.topic(card, p);
        if (this.filter || this.areaId !== "*") return;
        const reorder = (to: number) => {
          if (to >= 0 && to < items.length && to !== i) move(p, q, to);
        };
        const transfer = (to: number) => {
          if (to !== q) move(p, to, list.filter((x) => x.q === to).length);
        };
        keys(card, {
          "Shift+ArrowUp": () => reorder(i - 1),
          "Shift+ArrowDown": () => reorder(i + 1),
          "Shift+Home": () => reorder(0),
          "Shift+End": () => reorder(items.length - 1),
          "1": () => transfer(0),
          "2": () => transfer(1),
          "3": () => transfer(2),
          "4": () => transfer(3),
        });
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
  kanban(area: HTMLElement, list: Project[], index: ReturnType<typeof readPeople>) {
    const s = this.s;
    if (!list.length) {
      area.createDiv({ text: "No items in this view." });
      return;
    }
    const choices = new Map(
      s.plan.get(week(today())).items.map((i) => [i.taskId, i]),
    );
    const matches = (p: Project, t: Task) =>
      (this.areaId === "*" || s.plan.effective(p, t) === this.areaId) &&
      (!this.person || this.person === personIn(s, s.plan.detail(p, t).owner ?? "", p.path, index).key) &&
      (!this.scopeFilter ||
        (!t.done &&
          (this.scopeFilter === 1
            ? choices.has(t.id)
            : this.scopeFilter === 3
              ? s.plan.waiting(t)
              : choices.get(t.id)?.day === today())));
    const table = area.createDiv(
      s.c.compact ? "emos-table emos-compact" : "emos-table",
    );
    const columns = s.columns;
    table.style.setProperty("--emos-columns", String(columns.length));
    const head = table.createDiv("emos-row emos-head");
    for (const text of ["Topics", ...columns.map((c) => c.name)])
      head.createDiv({ text });
    for (const p of list) {
      if (
        (this.person || this.scopeFilter || this.areaId !== "*") &&
        !p.tasks.some((t) => matches(p, t))
      )
        continue;
      const cached = this.rows.get(p);
      if (cached) {
        table.appendChild(cached);
        continue;
      }
      const row = table.createDiv("emos-row");
      this.rows.set(p, row);
      row.style.setProperty("--emos", s.c.colors[p.q]!);
      const topic = row.createDiv("emos-topic");
      const editable = !p.closed || !!p.single;
      if (p.single) {
        topic.dataset.emosId = p.id;
        topic.createSpan({ cls: "emos-priority", text: "Q" + (p.q + 1) });
        btn(
          topic,
          "Standalone task",
          () =>
            void s.app.workspace.openLinkText(
              p.path + "#^emos-" + p.tasks[0]!.id,
              p.path,
            ),
        );
      } else this.topic(topic, p);
      if (s.c.compact) {
        topic.createEl("small", {
          text: p.tasks.filter((t) => t.done).length + " done",
        });
        if (p.tasks.length === 1 && p.tasks[0]!.title === p.title)
          row.addClass("emos-single");
      }
      if (editable) {
        const across = (step: number) => {
          if (
            row.hasClass("emos-collapsed") &&
            topic.querySelector<HTMLElement>(".emos-collapse")?.isShown()
          )
            row.removeClass("emos-collapsed");
          moveFocus(row, ".emos-topic,.emos-task", step);
        };
        keys(row, { ArrowLeft: () => across(-1), ArrowRight: () => across(1) });
      }
      btn(
        topic,
        s.c.compact ? "↕" : "Expand or collapse",
        () =>
          row.toggleClass("emos-collapsed", !row.hasClass("emos-collapsed")),
        "emos-collapse",
      ).ariaLabel = "Expand or collapse " + p.title;
      if (!p.closed) {
        if (!p.single)
          btn(topic, p.tasks.length ? "+ Task" : "+ First task", () =>
            taskDialog(s, p),
          );
        btn(topic, "Matrix ↗", () => this.go(1, p.id));
      }
      const byColumn = new Map<Lane, Task[]>();
      for (const task of p.tasks) {
        if (!matches(p, task)) continue;
        const id = s.columnFor(task).id;
        const tasks = byColumn.get(id) ?? [];
        tasks.push(task);
        byColumn.set(id, tasks);
      }
      columns.forEach(({ name, id }) => {
        const cell = row.createDiv("emos-cell");
        cell.dataset.label = name;
        if (editable)
          drop(
            cell,
            s,
            (d) => d.p === p && !!d.t,
            (d) => {
              const key = d.t!.id || p.id + ":" + d.t!.line;
              const origin = row.querySelector<HTMLElement>('[data-emos-task="' + key + '"]');
              moveTaskFromCard(s, p, d.t!, id, origin);
            },
          );
        for (const t of byColumn.get(id) ?? []) {
          const card = cell.createDiv("emos-task");
          if (!editable) {
            card.setText(t.title);
            continue;
          }
          card.dataset.emosTask = t.id || p.id + ":" + t.line;
          card.setAttribute("role", "group");
          card.ariaLabel = p.title + " · " + name;
          drag(card, s, { p, t });
          const cb = card.createEl("input", { type: "checkbox" });
          cb.checked = t.done;
          cb.ariaLabel = "Complete " + t.title;
          const changeColumn = (step: number) => {
            const next = columns[columns.findIndex((c) => c.id === id) + step];
            if (next) moveTaskFromCard(s, p, t, next.id);
          };
          keys(card, {
            "Shift+ArrowLeft": () => changeColumn(-1),
            "Shift+ArrowRight": () => changeColumn(1),
            x: () => cb.click(),
            f: t.done || p.closed ? undefined : () => delegationDialog(s, p, t),
          });
          cb.onchange = () => {
            cb.checked = t.done;
            s.action(() =>
              s.task(p, t.title, t, t.done ? t.lane : doneColumn.id),
            );
          };
          btn(
            card,
            (t.id ? "" : "Assign ID · ") +
              t.title +
              (p.single && s.plan.detail(p, t).area
                ? " · " + s.plan.label(s.plan.effective(p, t), true)
                : ""),
            () => taskDialog(s, p, t),
            "emos-title",
          );
          const meta = delegationMeta(s, p, t, index);
          if (meta.length) card.createEl("small", {
            cls: "emos-delegation-meta " + followStyle(s.plan.detail(p, t).follow),
            text: meta.join(" · "),
          });
        }
      });
    }
  }
}

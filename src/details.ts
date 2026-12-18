import {
  Component,
  ItemView,
  MarkdownRenderer,
  WorkspaceLeaf,
  type ViewStateResult,
} from "obsidian";
import { keys, moveFocus, shortcuts } from "./keyboard";
import { assignAreas } from "./areas";
import { projectNote, stamp } from "./model";
import { caption, dialog, submit } from "./forms";
import { btn, closing, open, taskDialog } from "./forms";
import { groups } from "./model";
import type { Store } from "./store";

export const detailType = "emos-project";
export async function showDetails(
  s: Store,
  id: string,
  toggle = false,
  back?: () => void,
) {
  const w = s.app.workspace;
  const leaf =
    w.getLeavesOfType(detailType)[0] ??
    w.getRightLeaf(false) ??
    w.getLeaf("tab");
  if (
    toggle &&
    leaf.view instanceof Details &&
    leaf.view.getState().id === id &&
    leaf.view.contentEl.isShown()
  ) {
    if (leaf.getRoot() === w.rightSplit) {
      if (!w.rightSplit.collapsed) {
        w.rightSplit.collapse();
        return;
      }
    } else {
      leaf.detach();
      return;
    }
  }
  await leaf.setViewState({ type: detailType, state: { id }, active: true });
  await w.revealLeaf(leaf);
  if (leaf.view instanceof Details) {
    leaf.view.back = back;
    leaf.view.contentEl.querySelector("button")?.focus();
  }
}
export class Details extends ItemView {
  back?: () => void;
  private id = "";
  private preview?: Component;
  constructor(
    leaf: WorkspaceLeaf,
    private s: Store,
    private go: (mode: number, id: string) => void,
  ) {
    super(leaf);
    const step = (direction: number) =>
      moveFocus(this.contentEl, "button.emos-detail-task", direction);
    keys(this.contentEl, {
      "?": () => shortcuts(this.app),
      j: () => step(1),
      k: () => step(-1),
      ArrowDown: () => step(1),
      ArrowUp: () => step(-1),
      Escape: () => {
        if (this.leaf.getRoot() === this.app.workspace.rightSplit)
          this.app.workspace.rightSplit.collapse();
        if (this.back) this.back();
        else
          this.go(
            this.s.projects.find((p) => p.id === this.id)?.closed ? 3 : 2,
            this.id,
          );
      },
    });
  }
  getViewType() {
    return detailType;
  }
  getDisplayText() {
    return "EMOS · " + "Project";
  }
  getIcon() {
    return "notebook-text";
  }
  getState() {
    return { id: this.id };
  }
  async setState(state: Record<string, unknown>, result: ViewStateResult) {
    this.id = typeof state?.id === "string" ? state.id : "";
    await super.setState(state, result);
    this.draw();
  }
  async onOpen() {
    this.s.listeners.add(this.draw);
    this.draw();
  }
  async onClose() {
    this.s.listeners.delete(this.draw);
    this.preview?.unload();
    this.back = undefined;
  }
  draw = () => {
    this.preview?.unload();
    const el = this.contentEl;
    const index = Array.from(el.querySelectorAll("button")).indexOf(
      el.ownerDocument.activeElement as HTMLButtonElement,
    );
    el.empty();
    el.addClass("emos-detail");
    const p = this.s.projects.find((p) => p.id === this.id);
    if (!p) {
      el.createDiv({
        text: this.s.ready
          ? "Select a project to see its details."
          : "Loading…",
      });
      return;
    }
    el.style.setProperty("--emos", this.s.c.colors[p.q]!);
    el.createEl("h3", { text: p.title });
    el.createEl("small", {
      text:
        "Q" +
        (p.q + 1) +
        " · " +
        groups[p.q] +
        " · " +
        p.tasks.filter((t) => t.done).length +
        "/" +
        p.tasks.length,
    });
    const actions = el.createDiv("emos-bar");
    if (!p.closed)
      btn(actions, "Area · " + this.s.plan.label(p.area || ""), () =>
        assignAreas(this.s, p),
      );
    btn(actions, "Open file", () => open(this.s, p.path));
    if (!p.closed) btn(actions, "Matrix", () => this.go(1, p.id));
    btn(actions, p.closed ? "Closed" : "Kanban", () =>
      this.go(p.closed ? 3 : 2, p.id),
    );
    el.createEl("h4", { text: "Notes" });
    const preview = (this.preview = new Component());
    preview.load();
    void MarkdownRenderer.render(
      this.app,
      p.note || "No project notes yet",
      el.createDiv(),
      p.path,
      preview,
    );
    el.createEl("h4", { text: "Tasks" });
    for (const task of p.tasks) {
      const text = this.s.columnFor(task).name + " · " + task.title;
      if (p.closed) el.createDiv({ text });
      else btn(el, text, () => taskDialog(this.s, p, task), "emos-detail-task");
    }
    const footer = el.createDiv("emos-bar");
    if (!p.closed)
      btn(footer, "Add note", () => {
        const m = dialog(this.s.app, p.title + " · Notes"),
          text = m.contentEl.createEl("textarea");
        caption(text, "Project note");
        submit(m, this.s, "Add note", () =>
          this.s.update(
            p,
            projectNote(p.raw, stamp().slice(0, 10), text.value),
          ),
        );
        text.focus();
      });
    if (!p.closed && p.tasks.length === 1 && p.tasks[0]?.id)
      btn(footer, "Move to @Tasks", () => {
        const m = dialog(this.s.app, "Move the task and notes to @Tasks?");
        m.contentEl.createEl("p", {
          text: "The original project file will move to the trash.",
        });
        submit(m, this.s, "Move task", () => this.s.convertTask(p));
      });
    if (!p.closed) btn(footer, "Add task", () => taskDialog(this.s, p));
    btn(footer, p.closed ? "Reopen" : "Close project", () =>
      closing(this.s, p),
    );
    if (index >= 0)
      el.querySelectorAll("button")[index]?.focus({ preventScroll: true });
  };
}

import { App, Modal, Notice } from "obsidian";
import {
  groups,
  labels,
  week,
  complete,
  check,
  type Project,
  type Entry,
  type Task,
} from "./model";
import type { Store } from "./store";
export function btn(
  el: HTMLElement,
  text: string,
  click: () => void,
  cls = "",
) {
  const b = el.createEl("button", { text, cls });
  b.onclick = click;
  return b;
}
export function select(el: HTMLElement, items: string[], value = 0) {
  const s = el.createEl("select");
  items.forEach((text, i) => s.createEl("option", { text, value: String(i) }));
  s.selectedIndex = value;
  return s;
}
export function dialog(app: App, title: string) {
  const m = new Modal(app);
  m.setTitle(title);
  m.contentEl.addClass("emos-form");
  m.open();
  return m;
}
export function submit(
  m: Modal,
  s: Store,
  label: string,
  fn: () => Promise<void>,
  again?: () => void,
) {
  const b = btn(
    m.contentEl,
    label,
    () => {
      if (b.disabled) return;
      b.disabled = true;
      void s
        .run(fn)
        .then(() => {
          if (again) again();
          else m.close();
        })
        .catch((e: unknown) => {
          new Notice(String(e), 8000);
          s.emit();
          if (s.data.pending && !again) m.close();
        })
        .finally(() => (b.disabled = false));
    },
    "mod-cta",
  );
  return b;
}
export function ask(app: App, question: string) {
  return new Promise<boolean>((resolve) => {
    const prompt = dialog(app, "Confirmation");
    prompt.contentEl.createDiv({ cls: "emos-text", text: question });
    prompt.onClose = () => resolve(false);
    btn(prompt.contentEl, "Cancel", () => prompt.close());
    btn(
      prompt.contentEl,
      "Confirm",
      () => {
        resolve(true);
        prompt.close();
      },
      "mod-cta",
    );
  });
}
export function capture(s: Store, e?: Entry) {
  const m = dialog(s.app, e ? "Edit entry" : "Inbox Brain Dump");
  const a = m.contentEl.createEl("textarea", {
    placeholder: "What's on your mind?",
  });
  a.value = e?.text ?? "";
  const save = submit(
    m,
    s,
    e ? "Save changes" : "Save and add another",
    async () => {
      const text = a.value;
      a.readOnly = true;
      try {
        if (e) await s.edit(e, text);
        else await s.capture(text);
      } finally {
        a.readOnly = false;
      }
    },
    e
      ? undefined
      : () => {
          a.value = "";
          a.focus();
          new Notice("Entry saved", 1100);
        },
  );
  m.contentEl.createEl("small", {
    text: "Enter to save · Shift+Enter for a new line · Esc to close",
  });
  a.onkeydown = (ev) => {
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      save.click();
    }
  };
  a.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      if (!a.value.trim() || a.value === e?.text) m.close();
      else
        void ask(s.app, "Discard unsaved changes?").then((ok) => {
          if (ok) m.close();
          else a.focus();
        });
    }
  });
  a.focus();
}
export function closing(s: Store, p: Project) {
  const m = dialog(s.app, p.closed ? "Reopen project?" : "Close project?");
  m.contentEl.createEl("strong", { text: p.title });
  if (!p.closed && p.tasks.some((t) => !t.done)) {
    m.contentEl.createDiv({
      text: "Open tasks: " + p.tasks.filter((t) => !t.done).length,
    });
    btn(m.contentEl, "Show tasks", () => {
      m.close();
      s.inspect(p);
    });
    return;
  }
  if (complete(p) && !p.closed)
    m.contentEl.createDiv({
      text: "All tasks complete (" + p.tasks.length + ").",
    });
  submit(m, s, p.closed ? "Reopen" : "Close project", () => s.close(p));
  btn(m.contentEl, "Later", () => m.close());
}
export function open(s: Store, path: string) {
  const file = s.file(path);
  if (file) void s.app.workspace.getLeaf("tab").openFile(file);
  else new Notice("File not found");
}
export function taskDialog(s: Store, p: Project, t?: Task) {
  const m = dialog(s.app, p.title);
  const input = m.contentEl.createEl("input", { placeholder: "Task title" });
  input.value = t?.title ?? "";
  input.ariaLabel = "Task title";
  const stage = t ? select(m.contentEl, labels, t.done ? 5 : t.lane) : null;
  if (stage) stage.ariaLabel = "Task status";
  const b = submit(
    m,
    s,
    t ? (t.id ? "Save" : "Assign ID and save") : "Add to TODO",
    () => s.task(p, input.value, t, stage?.selectedIndex ?? 0),
  );
  input.onkeydown = (e) => {
    if (e.key === "Enter") b.click();
  };
  input.focus();
}
export function route(
  s: Store,
  e: Entry,
  kind: string,
  q = -1,
  after?: () => void,
) {
  const m = dialog(
    s.app,
    kind === "week"
      ? "Send to weekly note"
      : kind === "add"
        ? "Add to project"
        : "Send to matrix",
  );
  const el = m.contentEl;
  el.createDiv({ cls: "emos-text", text: e.text });
  const projectList = s.active;
  const actions = kind === "new" ? select(el, ["Task", "Project"]) : null;
  const title = el.createEl("input", { placeholder: "Title" });
  title.value = e.text.split(/\r?\n/)[0]!.replace(/^- (?:\[ \] )?/, "");
  const choice = select(
    el,
    kind === "add"
      ? projectList.map((p) => p.title + " · " + p.id.slice(0, 6))
      : groups,
    q < 0 ? 0 : q,
  );
  title.ariaLabel = "Title";
  choice.ariaLabel = kind === "add" ? "Project" : "Quadrant";
  if (actions) actions.ariaLabel = "Entry type";
  const tasks = el.createEl("textarea", {
    placeholder: "Initial tasks, one per line (optional)",
  });
  tasks.hide();
  if (actions)
    actions.onchange = () => tasks.toggle(actions.selectedIndex === 1);
  if (kind === "week") {
    title.hide();
    choice.hide();
    el.createEl("strong", { text: s.c.weeks + "/" + week(e.at) + ".md" });
  }
  submit(m, s, "Move", async () => {
    const target =
      kind === "add" ? projectList[choice.selectedIndex] : undefined;
    check(kind !== "add" || target, "Select a project");
    await s.route(
      e,
      actions ? (actions.selectedIndex ? "project" : "single") : kind,
      title.value.trim(),
      choice.selectedIndex,
      tasks.value
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean),
      target,
    );
    if (after) window.requestAnimationFrame(after);
  });
}

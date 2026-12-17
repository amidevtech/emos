import { Notice, Platform } from "obsidian";
import { btn } from "./forms";
import { listEdit, splitLog, type ListAction } from "./rapid-log";
import type { Store } from "./store";

const key = "emos.rapid-log.draft";
export class Composer {
  private readonly root: HTMLElement;
  private readonly input: HTMLTextAreaElement;
  private readonly save: HTMLButtonElement;
  private readonly status: HTMLElement;
  private busy = false;
  private persisted = true;
  private lastSaved = 0;
  constructor(
    private store: Store,
    parent: HTMLElement,
    private saved: () => void,
  ) {
    this.root = parent.createDiv("emos-composer");
    const bar = this.root.createDiv("emos-bar");
    const action = (label: string, op: ListAction) => {
      const button = btn(bar, label, () => this.apply(op));
      button.onmousedown = (e) => e.preventDefault();
    };
    action("Bullet", "note");
    action("Checkbox", "task");
    action("Indent", "indent");
    action("Outdent", "outdent");
    this.status = bar.createEl("small", { attr: { "aria-live": "polite" } });
    this.input = this.root.createEl("textarea", {
      cls: "emos-log-input",
      attr: { rows: "6", "aria-label": "Rapid log" },
      placeholder:
        "- Project name\n  - A note for later\n  - [ ] First task\n- [ ] Another task",
    });
    const footer = this.root.createDiv("emos-bar");
    const mod = Platform.isMacOS ? "⌘" : "Ctrl+";
    footer.createEl("small", {
      text:
        "Enter continues a list · Tab indents · Shift+Tab outdents · " +
        mod +
        "Enter saves",
    });
    this.save = btn(footer, "Add to inbox", () => this.commit(), "mod-cta");
    const a = this.input;
    a.value = this.readDraft();
    a.setSelectionRange(a.value.length, a.value.length);
    a.oninput = () => {
      this.lastSaved = 0;
      this.changed();
    };
    a.onkeydown = (e) => {
      if (e.isComposing || this.busy) return;
      if (e.key === "Escape") {
        a.blur();
        return;
      }
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        e.stopPropagation();
        this.commit();
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
        if (this.apply("continue")) e.preventDefault();
      }
      if (e.key === "Tab" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const line = a.value.slice(0, a.selectionStart).split("\n").pop()!;
        if (a.selectionEnd !== a.selectionStart || /^\s*[-+*]\s/.test(line)) {
          if (this.apply(e.shiftKey ? "outdent" : "indent")) e.preventDefault();
        }
      }
    };
    this.update();
  }
  private readDraft() {
    try {
      const value: unknown = this.store.app.loadLocalStorage(key);
      return typeof value === "string" ? value : "";
    } catch {
      this.persisted = false;
      return "";
    }
  }
  mount(parent: HTMLElement) {
    parent.appendChild(this.root);
  }
  get active() {
    return this.input.ownerDocument.activeElement === this.input;
  }
  focus(scroll = true) {
    if (scroll) this.root.scrollIntoView({ block: "nearest" });
    this.input.focus({ preventScroll: true });
  }
  private update() {
    const count = splitLog(this.input.value).length;
    this.status.setText(
      this.busy
        ? "Saving…"
        : !this.persisted
          ? "Local draft unavailable"
          : count
            ? count + (count === 1 ? " entry" : " entries") + " · Draft"
            : this.lastSaved
              ? this.lastSaved +
                (this.lastSaved === 1 ? " entry added" : " entries added")
              : "",
    );
    this.save.disabled = this.busy || count === 0;
    this.input.readOnly = this.busy;
  }
  private changed() {
    try {
      this.store.app.saveLocalStorage(key, this.input.value || null);
      this.persisted = true;
    } catch {
      this.persisted = false;
    }
    this.update();
  }
  private apply(action: ListAction) {
    if (this.busy) return false;
    const a = this.input;
    const start = a.selectionStart,
      end = a.selectionEnd;
    const edit = listEdit(a.value, start, end, action);
    if (!edit || a.value.slice(edit.from, edit.to) === edit.text) return false;
    const offset = edit.text.length - (edit.to - edit.from);
    a.setRangeText(edit.text, edit.from, edit.to, "end");
    if (start === end) {
      const pos =
        action === "continue"
          ? edit.from + edit.text.length
          : Math.max(edit.from, start + offset);
      a.setSelectionRange(pos, pos);
    } else a.setSelectionRange(edit.from, edit.from + edit.text.length);
    this.focus(false);
    this.changed();
    return true;
  }
  private commit() {
    if (this.busy || this.save.disabled) return;
    const text = this.input.value;
    this.busy = true;
    this.update();
    void this.store
      .run(async () => {
        await this.store.capture(text);
      })
      .then(() => {
        this.lastSaved = splitLog(text).length;
        this.input.value = "";
        if (!this.persisted || this.readDraft() === text) this.changed();
        this.saved();
      })
      .catch((err: unknown) => new Notice(String(err), 7000))
      .finally(() => {
        this.busy = false;
        this.update();
        this.focus();
      });
  }
}

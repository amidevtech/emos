import type { App } from "obsidian";
import { btn, dialog } from "./forms";

type Bindings = Record<string, (() => void) | undefined>;

// Bind only inside the owning view. Leave editor, IME and app shortcuts alone.
export function keys(element: HTMLElement, bindings: Bindings) {
  element.addEventListener("keydown", (ev) => {
    if (
      ev.defaultPrevented ||
      ev.isComposing ||
      ev.metaKey ||
      ev.ctrlKey ||
      ev.altKey
    )
      return;
    const target = ev.target as HTMLElement;
    if (
      target.isContentEditable ||
      target.closest("textarea,select,input:not([type=checkbox]),a")
    )
      return;
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    const name = ev.shiftKey && key !== "?" ? "Shift+" + key : key;
    if (!Object.prototype.hasOwnProperty.call(bindings, name)) return;
    const action = bindings[name];
    if (!action) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (!ev.repeat || /^(Arrow\w+|j|k)$/.test(name)) action();
  });
}

export function focusControl(control?: HTMLElement | null) {
  if (!control?.isConnected) return;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export function moveFocus(
  container: HTMLElement,
  selector: string,
  step: number,
) {
  const active = container.ownerDocument.activeElement;
  const items = Array.from(container.querySelectorAll<HTMLElement>(selector));
  const row = active?.closest(".emos-row");
  const index = items.findIndex(
    (item) =>
      item.contains(active) ||
      (row !== container &&
        item.hasAttribute("data-emos-id") &&
        row?.contains(item)),
  );
  const next = index < 0 ? (step < 0 ? items.length - 1 : 0) : index + step;
  const item = items[next];
  if (item)
    focusControl(
      item.matches("button")
        ? item
        : item.querySelector<HTMLElement>(".emos-title,button"),
    );
}

export function toolbarKeys(bar: HTMLElement) {
  keys(bar, {
    ArrowLeft: () => moveFocus(bar, "button", -1),
    ArrowRight: () => moveFocus(bar, "button", 1),
  });
}

export function shortcuts(app: App) {
  const m = dialog(app, "Keyboard shortcuts");
  const help = m.contentEl.createDiv("emos-keys");
  const sections = [
    [
      "Planning",
      ["W", "Add to / remove from week"],
      ["T / P", "Today / schedule"],
      ["F", "Follow up in Delegated or Pending"],
      ["X", "Complete"],
    ],
    [
      "Boards",
      ["↑ ↓ / K J", "Previous / next entry or project"],
      ["Home / End", "First / last"],
      ["/", "Search · Enter for results · Esc to clear"],
      ["Esc", "Focus navigation · ← → to switch buttons"],
      [
        "In the editor",
        "Use the Focus navigation command to reach the toolbar",
      ],
      ["I / Q", "Inbox / quick capture"],
      ["?", "Keyboard shortcuts"],
    ],
    [
      "Structured Inbox",
      ["1–4 / T", "Choose quadrant / send to matrix"],
      ["W / A", "Weekly note / add to project"],
      ["E / S", "Edit / skip"],
    ],
    [
      "Matrix",
      ["1–4", "Move to another quadrant (clear search first)"],
      ["Shift + ↑ ↓", "Move up / down"],
      ["Shift + Home / End", "Move to first / last position"],
      ["Enter", "Show in Kanban"],
      ["Shift + Enter", "Toggle project notes"],
    ],
    [
      "Kanban",
      ["← →", "Project and tasks in a row"],
      ["Shift + ← →", "Move task between columns"],
      ["X", "Complete / restore task"],
      ["F", "Follow up in Delegated or Pending"],
      ["Enter", "Project details / edit task"],
      ["M", "Show in matrix"],
    ],
    [
      "Projects",
      ["N / O", "Notes / open file"],
      ["A", "Add task"],
      ["C / R", "Close / reopen with confirmation"],
      ["Esc in details", "Return to board"],
    ],
    [
      "Forms",
      ["Tab / Shift + Tab", "Next / previous control"],
      ["Enter", "Submit from a title field or activate a button"],
      ["Ctrl or ⌘ + Enter", "Submit task, transfer or project action"],
      ["Esc", "Cancel"],
    ],
  ] as const;
  for (const [heading, ...rows] of sections) {
    help.createEl("h4", { text: heading });
    for (const [key, description] of rows) {
      help.createEl("kbd", { text: key });
      help.createSpan({ text: description });
    }
  }
  btn(m.contentEl, "Close", () => m.close());
  m.contentEl.tabIndex = 0;
  m.contentEl.focus();
}

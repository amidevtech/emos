import { MarkdownView, Notice, type Plugin, type View } from "obsidian";
import { check, type Entry } from "./model";
import type { Store } from "./store";
import { ask } from "./forms";

function views(s: Store) {
  return s.app.workspace
    .getLeavesOfType("markdown")
    .map((l) => l.view)
    .filter(
      (v): v is MarkdownView =>
        v instanceof MarkdownView && v.file?.path === s.c.inbox,
    );
}
export async function syncInbox(s: Store) {
  const editors = views(s).filter((v) => v.getMode() === "source");
  const active = editors[0];
  if (active) {
    const text = active.editor.getValue();
    check(
      editors.every((v) => v.editor.getValue() === text),
      "Inbox tabs disagree. Save your changes first.",
    );
    await active.save();
    check(
      (await s.read(s.c.inbox))?.replace(/\r\n/g, "\n") ===
        text.replace(/\r\n/g, "\n"),
      "Waiting for Inbox to save. Try again.",
    );
  }
  await s.refreshBatch([s.c.inbox]);
}
export async function openInbox(
  s: Store,
  entry?: Entry,
  quick = false,
  target?: View | "new-tab",
) {
  const w = s.app.workspace;
  if (!s.file(s.c.inbox)) {
    check(!entry && !s.data.pending, "Inbox is missing");
    await s.changeInbox(() => "");
  }
  await syncInbox(s);
  if (s.ready && !s.errors.has(s.c.inbox)) {
    try {
      await s.convertLegacy();
    } catch (err) {
      new Notice("Inbox conversion paused. " + String(err), 8000);
    }
  }
  const current = entry ? s.items.find((x) => x.id === entry.id) : undefined;
  check(!entry || current, "Entry changed. Reopen Structured Inbox.");
  // A new EMOS tab must not take over a standalone Inbox editor.
  const leaf =
    target === "new-tab"
      ? w.getLeaf("tab")
      : (target?.leaf ?? views(s)[0]?.leaf ?? w.getLeaf("tab"));
  if (target && target !== "new-tab")
    check(
      leaf.view === target &&
        (!(target instanceof MarkdownView) || target.file?.path === s.c.inbox),
      "The EMOS tab changed. Open Inbox again.",
    );
  if (!(leaf.view instanceof MarkdownView) || leaf.view.getMode() !== "source")
    await leaf.setViewState({
      type: "markdown",
      active: true,
      state: { file: s.c.inbox, mode: "source" },
    });
  await w.revealLeaf(leaf);
  const view = leaf.view;
  check(
    view instanceof MarkdownView && view.file?.path === s.c.inbox,
    "Could not open the Inbox editor",
  );
  const editor = view.editor;
  if (current?.line !== undefined || quick) {
    let line =
      current?.line !== undefined
        ? current.line + (current.raw.startsWith("<!-- emos:entry ") ? 1 : 0)
        : editor.lastLine();
    if (quick && current?.line === undefined) {
      // Reuse the first blank line after the last entry, even in an empty Inbox.
      while (
        line > 0 &&
        !editor.getLine(line).trim() &&
        !editor.getLine(line - 1).trim()
      )
        line--;
    }
    const pos = { line, ch: editor.getLine(line).length };
    editor.setCursor(pos);
    editor.scrollIntoView({ from: pos, to: pos }, !quick);
  }
  editor.focus();
  return view;
}
export function registerInbox(
  plugin: Plugin,
  s: Store,
  structured: () => void,
  openBoardInbox: (quick: boolean) => void,
) {
  s.openNote = (entry, quick) =>
    s.action(async () => {
      await openInbox(s, entry, quick);
    });
  plugin.addCommand({
    id: "open-inbox",
    name: "Open inbox",
    callback: () => openBoardInbox(false),
  });
  plugin.addCommand({
    id: "capture",
    name: "Quick capture",
    callback: () => openBoardInbox(true),
  });
  plugin.addRibbonIcon("notebook-pen", "Open inbox", () => s.openNote());
  const draftKey = "emos.rapid-log.draft";
  plugin.addCommand({
    id: "recover-inbox-draft",
    name: "Recover previous inbox draft",
    checkCallback: (checking) => {
      const text: unknown = s.app.loadLocalStorage(draftKey);
      if (typeof text !== "string" || !text.trim()) return false;
      if (!checking)
        s.action(async () => {
          if (!(await ask(s.app, "Append this draft to Inbox?\n\n" + text)))
            return;
          await syncInbox(s);
          await s.capture(text);
          if (s.app.loadLocalStorage(draftKey) === text)
            s.app.saveLocalStorage(draftKey, null);
        });
      return true;
    },
  });
  const actions = new Map<MarkdownView, HTMLElement>();
  const update = () => {
    const current = views(s);
    for (const [view, el] of actions) {
      if (!current.includes(view) || !el.isConnected) {
        el.remove();
        actions.delete(view);
      }
    }
    for (const view of current)
      if (!actions.has(view)) {
        const action = view.addAction(
          "list-tree",
          "Open Structured Inbox",
          structured,
        );
        actions.set(view, action);
      }
  };
  plugin.registerEvent(s.app.workspace.on("file-open", update));
  plugin.registerEvent(s.app.workspace.on("layout-change", update));
  plugin.registerEvent(s.app.workspace.on("active-leaf-change", update));
  s.app.workspace.onLayoutReady(() => {
    if (s.alive) update();
  });
  plugin.register(() => {
    for (const el of actions.values()) el.remove();
    actions.clear();
  });
}
